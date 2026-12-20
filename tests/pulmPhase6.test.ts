import assert from 'node:assert/strict';
import { PULMONOLOGY_CASES, type PulmonologyCase } from '../src/data/pulmonologyCases';
import {
  PULMONOLOGY_STORAGE_KEYS,
  createDefaultPulmonologyProgress,
  filterPulmonologyCases,
  loadPulmonologyProgress,
  updatePulmonologyFilters,
} from '../src/data/pulmonologySelection';
import {
  getBlindChiefComplaint,
  getBlindGeneralCondition,
  getBlindInitialSummary,
  getNeutralCaseBadge,
} from '../src/utils/pulmonologyBlind';
import {
  evaluatePulmWithFallback,
  postJsonWithTimeout,
} from '../src/utils/pulmonologyEvalClient';
import { evaluatePulmonologySimulation } from '../src/utils/pulmonologyScoring';

// Simple in-memory localStorage polyfill for Node test runner
const memStore = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  get length() {
    return memStore.size;
  },
  clear() {
    memStore.clear();
  },
  getItem(k: string) {
    return memStore.has(k) ? memStore.get(k)! : null;
  },
  key(i: number) {
    return Array.from(memStore.keys())[i] ?? null;
  },
  removeItem(k: string) {
    memStore.delete(k);
  },
  setItem(k: string, v: string) {
    memStore.set(k, String(v));
  },
} as Storage;

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL  ${name}`);
    console.error(err);
  }
}

const LEAK_PATTERNS: RegExp[] = [
  /\bafb\b/i,
  /genexpert/i,
  /\bmtb\b/i,
  /\bctpa\b/i,
  /rv\/lv/i,
  /berlin\s+(meyar|kriter)/i,
  /\bards\b/i,
  /\bhfnc\b/i,
  /intub|entüb/i,
  /kardiogen\s+ağciyər\s+ödemi|kardiyojenik\s+akciğer\s+ödemi/i,
  /anti-?gm-?csf/i,
  /\bdrenaj\b|\btorakosentez\b|\btoraks\s+tüpü\b/i,
  /\bp\/f\b|pao2|paco2|fev1|fvc|dlco/i,
  /\bd-?dimer\b|\bbnp\b|\bnt-?probnp\b|\btroponin\b/i,
  /\bmdr-?tb\b|\brifampisin\b|\bizoniazid\b|\bheparin\b|\bamiodaron\b/i,
  /\bsarkoidoz\b|\bmezotelyoma\b|\bpnevmotoraks\b|\bpnömotoraks\b/i,
  /\bpnevmoniya\b|\bpnömoni\b|\bemboliya\b|\bembolisi\b/i,
  /\bkarsinoma\b|\bkarsinom\b|\bkarsinoid\b/i,
  /\bbromşektazi|\bbronşektazi|\bbronşiyolit|\bbronxiolit/i,
  /\bvərəm\b|\btüberküloz\b/i,
  /\bsilikoz\b|\basbestoz\b|\bberillioz\b/i,
  /\bhidatid\b|\bexinokok|\bekinokok/i,
  /\balveol\s+protein/i,
  /\blangerhans\b|\blam\b/i,
  /\bhamman-rich|\bwegene?r|\bgpa\b|\begpa\b|\bchurg-strauss/i,
  /\bcovıd|covid-?19|\bplevrit\b|\bampiyem\b|\bempiyema\b/i,
  /\bxilotoraks|\bşilotoraks|\bhemotoraks|\bhidropnevmotoraks/i,
  /\bstatus\s+astmati|\bstatus\s+asthmati/i,
];

function findLeaksInText(text: string): string[] {
  return LEAK_PATTERNS.filter((re) => re.test(text)).map((re) => re.source);
}

function getById(id: string): PulmonologyCase {
  const found = PULMONOLOGY_CASES.find((c) => c.patientId === id);
  assert.ok(found, `Missing case ${id}`);
  return found;
}

async function run() {
  // 1. All 100 cases blind initial summary & chief complaint leak audit (AZ + TR)
  await test('All 100 cases: getBlindChiefComplaint has zero diagnostic/test/treatment leaks (AZ & TR)', () => {
    const leaks: string[] = [];
    for (const c of PULMONOLOGY_CASES) {
      for (const lang of ['az', 'tr'] as const) {
        const cc = getBlindChiefComplaint(c, lang);
        const hits = findLeaksInText(cc);
        if (hits.length > 0) {
          leaks.push(`${c.patientId}[${lang}] chiefComplaint="${cc}" hits=${hits.join(',')}`);
        }
        if (c.answerKey.icd10 && cc.toLowerCase().includes(c.answerKey.icd10.toLowerCase())) {
          leaks.push(`${c.patientId}[${lang}] chiefComplaint contains ICD10 ${c.answerKey.icd10}`);
        }
      }
    }
    assert.deepEqual(leaks, [], `Leaks found:\n${leaks.join('\n')}`);
  });

  await test('All 100 cases: getBlindInitialSummary has zero diagnostic/test/treatment leaks (AZ & TR)', () => {
    const leaks: string[] = [];
    for (const c of PULMONOLOGY_CASES) {
      for (const lang of ['az', 'tr'] as const) {
        const summary = getBlindInitialSummary(c, lang);
        assert.ok(summary.length > 20, `Too short summary for ${c.patientId}[${lang}]`);
        const hits = findLeaksInText(summary);
        if (hits.length > 0) {
          leaks.push(`${c.patientId}[${lang}] summary="${summary}" hits=${hits.join(',')}`);
        }
        if (c.answerKey.icd10 && summary.toLowerCase().includes(c.answerKey.icd10.toLowerCase())) {
          leaks.push(`${c.patientId}[${lang}] summary contains ICD10 ${c.answerKey.icd10}`);
        }
      }
    }
    assert.deepEqual(leaks, [], `Leaks found:\n${leaks.join('\n')}`);
  });

  await test('All 100 cases: getBlindGeneralCondition contains zero diagnostic/test/treatment leaks (AZ & TR)', () => {
    const leaks: string[] = [];
    for (const c of PULMONOLOGY_CASES) {
      for (const lang of ['az', 'tr'] as const) {
        const cond = getBlindGeneralCondition(c, lang);
        const hits = findLeaksInText(cond);
        if (hits.length > 0) {
          leaks.push(`${c.patientId}[${lang}] generalCondition="${cond}" hits=${hits.join(',')}`);
        }
      }
    }
    assert.deepEqual(leaks, [], `generalCondition leaks:\n${leaks.join('\n')}`);
  });

  // 2. Explicit regression checks for the 6 named Phase 5 cases
  await test('Explicit regression: PM-070, PM-088, PM-089, PM-091, PM-093, PM-038 do not leak', () => {
    const targets: Record<string, string[]> = {
      'PM-070': ['afb', 'genexpert', 'mtb', 'vərəm', 'tüberküloz'],
      'PM-088': ['hfnc', 'tip i', 'tip 1'],
      'PM-089': ['berlin', 'ards'],
      'PM-091': ['kardiogen', 'kardiyojenik', 'ödem'],
      'PM-093': ['intubasiya', 'entübasyon'],
      'PM-038': ['ctpa', 'rv/lv', '1.3'],
    };
    for (const [id, forbidden] of Object.entries(targets)) {
      const c = getById(id);
      for (const lang of ['az', 'tr'] as const) {
        const blindText = `${getBlindChiefComplaint(c, lang)} ${getBlindInitialSummary(c, lang)}`.toLowerCase();
        for (const token of forbidden) {
          assert.ok(
            !blindText.includes(token),
            `${id}[${lang}] still leaked "${token}" in blind presentation: ${blindText}`,
          );
        }
      }
    }
  });

  await test('Neutral Exam mode badge hides category labels', () => {
    assert.equal(getNeutralCaseBadge('PM-070', 'az'), 'Klinik hal · PM-070');
    assert.equal(getNeutralCaseBadge('PM-070', 'tr'), 'Klinik olgu · PM-070');
  });

  // 3. Filter reset regression: 70-90 -> "Hamısı (1-100)" -> reload
  await test('Range reset: custom 70–90 (21) -> all (100) clears customRange and persists across reload', () => {
    memStore.clear();
    let progress = createDefaultPulmonologyProgress();

    // Apply custom range 70-90
    const mockStorage = globalThis.localStorage;
    progress = updatePulmonologyFilters(
      progress,
      {
        selectedRange: 'custom',
        customRange: { start: 70, end: 90 },
      },
      mockStorage,
    );
    const r21 = filterPulmonologyCases(
      PULMONOLOGY_CASES,
      {
        categoryId: progress.selectedCategory,
        difficulty: progress.selectedDifficulty,
        rangePreset: progress.selectedRange,
        customRange: progress.customRange,
        emergencyOnly: progress.emergencyOnly,
        unsolvedOnly: progress.unsolvedOnly,
      },
      progress.completedCases,
    );
    assert.equal(r21.length, 21);

    // Click "Hamısı (1-100)"
    progress = updatePulmonologyFilters(
      progress,
      {
        selectedRange: 'all',
        customRange: null,
      },
      mockStorage,
    );
    assert.equal(progress.selectedRange, 'all');
    assert.equal(progress.customRange, null);

    const r100 = filterPulmonologyCases(
      PULMONOLOGY_CASES,
      {
        categoryId: progress.selectedCategory,
        difficulty: progress.selectedDifficulty,
        rangePreset: progress.selectedRange,
        customRange: progress.customRange,
        emergencyOnly: progress.emergencyOnly,
        unsolvedOnly: progress.unsolvedOnly,
      },
      progress.completedCases,
    );
    assert.equal(r100.length, 100);

    // Simulate persisted reload
    const savedRaw = memStore.get(PULMONOLOGY_STORAGE_KEYS.filters);
    assert.ok(savedRaw, 'Filters should be saved to localStorage');
    const parsed = JSON.parse(savedRaw!);
    assert.equal(parsed.selectedRange, 'all');
    assert.equal(parsed.customRange, null);

    const reloaded = loadPulmonologyProgress(mockStorage);
    assert.equal(reloaded.selectedRange, 'all');
    assert.equal(reloaded.customRange, null);

    // Also verify stale customRange is ignored when rangePreset === 'all'
    const rStale = filterPulmonologyCases(
      PULMONOLOGY_CASES,
      {
        categoryId: 'all',
        difficulty: 'all',
        rangePreset: 'all',
        customRange: { start: 70, end: 90 },
        emergencyOnly: false,
        unsolvedOnly: false,
      },
      [],
    );
    assert.equal(rStale.length, 100);
  });

  // 4. Evaluation timeout, 429 single-attempt, partial fallback, deterministic score fidelity
  const sampleCase = getById('PM-070');
  const sampleSubmission = {
    coveredDomains: ['hpi'],
    questionCount: 1,
    examinedSystems: ['lung_auscultation' as const],
    orderedLabs: [] as string[],
    orderedInstrumentals: [] as string[],
    interpretationNotes: '',
    differentialList: [] as string[],
    primaryDiagnosis: 'Ağciyər vərəmi',
    immediateActions: 'İzolyasiya',
    medications: '',
    interventions: '',
    monitoringPlan: '',
  };

  await test('evaluatePulmWithFallback: 200 OK on both endpoints -> evalSource === gemini', async () => {
    let calls = 0;
    const mockFetch: typeof fetch = async (input) => {
      calls += 1;
      const url = String(input);
      if (url.includes('evaluate-diagnosis')) {
        return new Response(
          JSON.stringify({
            isPrimaryCorrect: true,
            finalDiagnosisScore: 22,
            differentialScore: 5,
            interpretationScore: 4,
            summary: 'ok',
            diagnosticErrors: [],
            missedOpportunities: [],
            strengths: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          treatmentScore: 18,
          safetyPenalty: 0,
          feedback: 'ok',
          treatmentErrors: [],
          criticalSafetyErrors: [],
          strengths: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res = await evaluatePulmWithFallback({
      pulmCase: sampleCase,
      submission: sampleSubmission,
      lang: 'az',
      fetchFn: mockFetch,
    });
    assert.equal(calls, 2);
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.evalSource, 'gemini');
      assert.equal(res.notice, null);
    }
  });

  await test('evaluatePulmWithFallback: 429 makes strictly 1 attempt per endpoint and falls back honestly', async () => {
    let calls = 0;
    const mockFetch: typeof fetch = async () => {
      calls += 1;
      return new Response(JSON.stringify({ error: 'Rate limit' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const res = await evaluatePulmWithFallback({
      pulmCase: sampleCase,
      submission: sampleSubmission,
      lang: 'az',
      fetchFn: mockFetch,
    });
    assert.equal(calls, 2, 'Must NOT retry on 429');
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.evalSource, 'local_fallback');
      assert.equal(res.notice?.kind, 'rate_limit');
      assert.equal(res.aiDiagnosis, null);
      assert.equal(res.aiTreatment, null);
      // Score must exactly match local deterministic engine (no fabricated/inflated marks)
      const expected = evaluatePulmonologySimulation(sampleCase, sampleSubmission, 'az');
      assert.equal(res.evaluation.total, expected.total);
    }
  });

  await test('evaluatePulmWithFallback: AbortController timeout aborts hung fetch and returns localized fallback', async () => {
    let aborted = false;
    const mockFetch: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          aborted = true;
          const err = new Error('The operation was aborted.');
          err.name = 'AbortError';
          reject(err);
        });
      });

    const start = Date.now();
    const res = await evaluatePulmWithFallback({
      pulmCase: sampleCase,
      submission: sampleSubmission,
      lang: 'tr',
      timeoutMs: 60,
      fetchFn: mockFetch,
    });
    const elapsed = Date.now() - start;

    assert.equal(aborted, true, 'AbortController signal must fire');
    assert.ok(elapsed < 1000, `Timeout took too long: ${elapsed}ms`);
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.evalSource, 'local_fallback');
      assert.equal(res.notice?.kind, 'timeout');
      assert.match(res.notice!.message.tr, /zaman aşımı/i);
    }
  });

  await test('evaluatePulmWithFallback: partial failure (one 200, one 429) -> partial_fallback', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('evaluate-diagnosis')) {
        return new Response(
          JSON.stringify({
            isPrimaryCorrect: true,
            finalDiagnosisScore: 20,
            differentialScore: 4,
            interpretationScore: 2,
            summary: 'ok',
            diagnosticErrors: [],
            missedOpportunities: [],
            strengths: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ error: 'Rate limit' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const res = await evaluatePulmWithFallback({
      pulmCase: sampleCase,
      submission: sampleSubmission,
      lang: 'az',
      fetchFn: mockFetch,
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.evalSource, 'partial_fallback');
      assert.ok(res.aiDiagnosis !== null);
      assert.equal(res.aiTreatment, null);
      assert.equal(res.notice?.kind, 'rate_limit');
    }
  });

  await test('postJsonWithTimeout: handles network error without throwing', async () => {
    const res = await postJsonWithTimeout('/api/evaluate-diagnosis', {}, {
      fetchFn: async () => {
        throw new TypeError('Failed to fetch');
      },
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.kind, 'network');
    }
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

void run();
