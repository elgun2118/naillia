import type { PulmonologyCase } from '../data/pulmonologyCategories';
import type { Language } from '../types/medsim';
import {
  evaluatePulmonologySimulation,
  type PulmAiOverrides,
  type PulmScoreEvaluation,
  type PulmSimulationSubmission,
} from './pulmonologyScoring';

export type PulmEvalSource = 'gemini' | 'partial_fallback' | 'local_fallback';
export type PulmEvalErrorKind = 'timeout' | 'rate_limit' | 'network' | 'http';

export interface PulmEvalNoticeInfo {
  kind: PulmEvalErrorKind | 'mixed';
  message: { az: string; tr: string };
}

export interface PulmEvalAttemptResult {
  ok: true;
  evaluation: PulmScoreEvaluation;
  evalSource: PulmEvalSource;
  aiDiagnosis: PulmAiOverrides['aiDiagnosis'];
  aiTreatment: PulmAiOverrides['aiTreatment'];
  notice: PulmEvalNoticeInfo | null;
}

export interface PulmEvalFailureResult {
  ok: false;
  errorMessage: string;
}

export type PulmEvalOutcome = PulmEvalAttemptResult | PulmEvalFailureResult;

export const PULM_EVAL_TIMEOUT_MS = 20_000;

interface SingleFetchResult<T> {
  ok: true;
  data: T;
}

interface SingleFetchError {
  ok: false;
  kind: PulmEvalErrorKind;
  status?: number;
}

/**
 * Performs ONE bounded HTTP POST with AbortController timeout.
 * Never retries 429 or timeout infinitely.
 */
export async function postJsonWithTimeout<T>(
  url: string,
  body: Record<string, unknown>,
  options: { timeoutMs?: number; fetchFn?: typeof fetch } = {},
): Promise<SingleFetchResult<T> | SingleFetchError> {
  const timeoutMs = options.timeoutMs ?? PULM_EVAL_TIMEOUT_MS;
  const fetchImpl = options.fetchFn ?? fetch;
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      return {
        ok: false,
        kind: res.status === 429 ? 'rate_limit' : 'http',
        status: res.status,
      };
    }

    const data = (await res.json()) as T;
    return { ok: true, data };
  } catch (err) {
    if (timedOut || (err instanceof Error && err.name === 'AbortError')) {
      return { ok: false, kind: 'timeout' };
    }
    return { ok: false, kind: 'network' };
  } finally {
    clearTimeout(timer);
  }
}

function buildFallbackNotice(kinds: PulmEvalErrorKind[]): PulmEvalNoticeInfo {
  const unique = Array.from(new Set(kinds));
  const primary: PulmEvalErrorKind | 'mixed' = unique.length === 1 ? unique[0] : 'mixed';

  if (primary === 'rate_limit') {
    return {
      kind: 'rate_limit',
      message: {
        az: 'Gemini AI sorğu limiti müvəqqəti dolub (429). Qiymətləndirmə yalnız yoxlanmış lokal qaydalar və cavab açarı ilə aparıldı; cavablarınız qorunub.',
        tr: 'Gemini AI istek limiti geçici olarak doldu (429). Değerlendirme yalnızca doğrulanmış yerel kurallar ve cevap anahtarıyla yapıldı; yanıtlarınız korundu.',
      },
    };
  }
  if (primary === 'timeout') {
    return {
      kind: 'timeout',
      message: {
        az: 'Gemini AI cavabı vaxtında alınmadı (timeout). Sorğu dayandırıldı və qiymətləndirmə lokal deterministik mühərriklə aparıldı; cavablarınız qorunub.',
        tr: 'Gemini AI yanıtı zamanında alınamadı (zaman aşımı). İstek durduruldu ve değerlendirme yerel deterministik motorla yapıldı; yanıtlarınız korundu.',
      },
    };
  }
  return {
    kind: primary,
    message: {
      az: 'Gemini AI xidmətinə qoşulmaq mümkün olmadı. Qiymətləndirmə yalnız lokal deterministik qaydalarla aparıldı; cavablarınız qorunub və yenidən AI ilə yoxlaya bilərsiniz.',
      tr: 'Gemini AI servisine bağlanılamadı. Değerlendirme yalnızca yerel deterministik kurallarla yapıldı; yanıtlarınız korundu ve tekrar AI ile kontrol edebilirsiniz.',
    },
  };
}

/**
 * Evaluates a Pulmonology simulation using Gemini endpoints with client-side AbortController
 * timeout and strict single-attempt fallback to the deterministic Pulmonology scoring engine.
 *
 * Guarantees:
 * - Never retries 429/timeout infinitely.
 * - Never fabricates AI feedback or grants free full marks on fallback.
 * - Always reports exact `evalSource` ('gemini' | 'partial_fallback' | 'local_fallback').
 * - If local deterministic evaluation itself throws, returns `{ ok: false }` instead of faking success.
 */
export async function evaluatePulmWithFallback(params: {
  pulmCase: PulmonologyCase;
  submission: PulmSimulationSubmission;
  lang: Language;
  existingAiDiag?: PulmAiOverrides['aiDiagnosis'];
  existingAiTx?: PulmAiOverrides['aiTreatment'];
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}): Promise<PulmEvalOutcome> {
  const { pulmCase, submission, lang } = params;
  const timeoutMs = params.timeoutMs ?? PULM_EVAL_TIMEOUT_MS;
  const fetchFn = params.fetchFn ?? fetch;

  let diagResult: PulmAiOverrides['aiDiagnosis'] = params.existingAiDiag ?? null;
  let txResult: PulmAiOverrides['aiTreatment'] = params.existingAiTx ?? null;

  const needDiag = !diagResult && Boolean(submission.primaryDiagnosis.trim());
  const needTx =
    !txResult &&
    Boolean(
      submission.immediateActions.trim() ||
        submission.medications.trim() ||
        submission.interventions.trim(),
    );

  let aiSucceeded = 0;
  let aiRequested = 0;
  const errorKinds: PulmEvalErrorKind[] = [];

  const tasks: Promise<void>[] = [];

  if (needDiag) {
    aiRequested += 1;
    tasks.push(
      postJsonWithTimeout<NonNullable<PulmAiOverrides['aiDiagnosis']>>(
        '/api/evaluate-diagnosis',
        {
          language: lang,
          answerKey: {
            primaryDiagnosis: pulmCase.answerKey.primaryDiagnosis[lang],
            icd10: pulmCase.answerKey.icd10,
            differentials: pulmCase.answerKey.differentials[lang],
            diagnosticCriteria: pulmCase.answerKey.diagnosticCriteria[lang],
            keyFindings: pulmCase.answerKey.keyFindings[lang],
            explanation: pulmCase.answerKey.explanation[lang],
          },
          submission: {
            primaryDiagnosis: submission.primaryDiagnosis,
            differentials: submission.differentialList,
            interpretationNotes: submission.interpretationNotes,
          },
        },
        { timeoutMs, fetchFn },
      ).then((r) => {
        if (r.ok && r.data && typeof r.data.finalDiagnosisScore === 'number') {
          diagResult = r.data;
          aiSucceeded += 1;
        } else if (!r.ok) {
          errorKinds.push(r.kind);
        } else {
          errorKinds.push('http');
        }
      }),
    );
  } else if (diagResult) {
    aiRequested += 1;
    aiSucceeded += 1;
  }

  if (needTx) {
    aiRequested += 1;
    tasks.push(
      postJsonWithTimeout<NonNullable<PulmAiOverrides['aiTreatment']>>(
        '/api/evaluate-treatment',
        {
          language: lang,
          referencePlan: {
            immediateActions: pulmCase.referencePlan.immediateActions[lang],
            medications: pulmCase.referencePlan.medications[lang],
            interventions: pulmCase.referencePlan.interventions[lang],
            monitoring: pulmCase.referencePlan.monitoring[lang],
            contraindications: pulmCase.referencePlan.contraindications[lang],
            criticalErrors: pulmCase.referencePlan.criticalErrors[lang],
            disposition: pulmCase.referencePlan.disposition[lang],
            evaluationCriteria: pulmCase.evaluationCriteria[lang],
          },
          submission: {
            immediateActions: submission.immediateActions,
            medications: submission.medications,
            interventions: submission.interventions,
            monitoringPlan: submission.monitoringPlan,
          },
        },
        { timeoutMs, fetchFn },
      ).then((r) => {
        if (r.ok && r.data && typeof r.data.treatmentScore === 'number') {
          txResult = r.data;
          aiSucceeded += 1;
        } else if (!r.ok) {
          errorKinds.push(r.kind);
        } else {
          errorKinds.push('http');
        }
      }),
    );
  } else if (txResult) {
    aiRequested += 1;
    aiSucceeded += 1;
  }

  await Promise.all(tasks);

  let evalSource: PulmEvalSource;
  if (aiRequested === 0 || aiSucceeded === 0) {
    evalSource = 'local_fallback';
  } else if (aiSucceeded < aiRequested) {
    evalSource = 'partial_fallback';
  } else {
    evalSource = 'gemini';
  }

  const notice = errorKinds.length > 0 ? buildFallbackNotice(errorKinds) : null;

  try {
    const evaluation = evaluatePulmonologySimulation(pulmCase, submission, lang, {
      aiDiagnosis: diagResult,
      aiTreatment: txResult,
    });
    return {
      ok: true,
      evaluation,
      evalSource,
      aiDiagnosis: diagResult,
      aiTreatment: txResult,
      notice,
    };
  } catch (err) {
    return {
      ok: false,
      errorMessage:
        lang === 'tr'
          ? 'Değerlendirme hesaplanamadı. Yanıtlarınız korundu; lütfen tekrar deneyin.'
          : 'Qiymətləndirmə hesablana bilmədi. Cavablarınız qorunub; zəhmət olmasa yenidən cəhd edin.',
    };
  }
}
