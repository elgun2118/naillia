import {
  PULM_INSTRUMENTAL_CATALOG,
  PULM_LAB_CATALOG,
  type PulmExamSystem,
  type PulmInstrumentalItem,
  type PulmLabItem,
  type PulmonologyCase,
} from '../data/pulmonologyCategories';
import type { Language, ScoreBreakdown } from '../types/medsim';

export type PulmScoreCategoryKey =
  | 'anamnesis'
  | 'physicalExam'
  | 'diagnostics'
  | 'interpretation'
  | 'differential'
  | 'primaryDiagnosis'
  | 'treatment'
  | 'emergencySafety';

export const PULM_SCORE_LIMITS: Readonly<Record<PulmScoreCategoryKey, number>> = Object.freeze({
  anamnesis: 15,
  physicalExam: 10,
  diagnostics: 15,
  interpretation: 10,
  differential: 10,
  primaryDiagnosis: 15,
  treatment: 15,
  emergencySafety: 10,
});

export const PULM_TOTAL_MAX = 100;

export const PULM_SCORE_LABELS: Record<PulmScoreCategoryKey, { az: string; tr: string }> = {
  anamnesis: { az: 'Anamnez toplama', tr: 'Anamnez alma' },
  physicalExam: { az: 'Fiziki müayinə', tr: 'Fizik muayene' },
  diagnostics: { az: 'Diaqnostik test seçimi', tr: 'Tanısal test seçimi' },
  interpretation: { az: 'Nəticələrin interpretasiyası', tr: 'Sonuçların yorumlanması' },
  differential: { az: 'Diferensial diaqnoz', tr: 'Ayırıcı tanı' },
  primaryDiagnosis: { az: 'Əsas diaqnoz', tr: 'Kesin / ana tanı' },
  treatment: { az: 'Müalicə planı', tr: 'Tedavi planı' },
  emergencySafety: { az: 'Təcili müdaxilə və təhlükəsizlik', tr: 'Acil müdahale ve güvenlik' },
};

export const PULM_EXAM_LABELS: Record<PulmExamSystem, { az: string; tr: string }> = {
  general: { az: 'Ümumi baxış', tr: 'Genel görünüm' },
  inspection_work: { az: 'Tənəffüs işi / inspeksiya', tr: 'Solunum işi / inspeksiyon' },
  lung_auscultation: { az: 'Ağciyər auskultasiyası', tr: 'Akciğer oskültasyonu' },
  percussion: { az: 'Perkussiya', tr: 'Perküsyon' },
  tactile_fremitus: { az: 'Səs titrəməsi (fremitus)', tr: 'Vokal fremitus' },
  trachea_mediastinum: { az: 'Traxeya və mediastinum', tr: 'Trakea ve mediasten' },
  heart_jvp: { az: 'Ürək tonları və boyun venaları', tr: 'Kalp sesleri ve JVP' },
  extremities_dvt: { az: 'Ətraflar və DVT əlamətləri', tr: 'Ekstremiteler ve DVT bulguları' },
};

export interface PulmBlindPatientContext {
  patientName: string;
  age: number;
  sex: 'male' | 'female';
  chiefComplaint: string;
  vitalSigns: PulmonologyCase['vitals'];
  patientFacts: {
    hpi: string;
    pain: string;
    pmh: string;
    surgical: string;
    medications: string;
    allergies: string;
    family: string;
    social: string;
    risk_factors: string;
    ros: string;
  };
}

/**
 * Strictly blind patient context for `/api/patient-chat`.
 * Never includes diseaseName, answerKey, referencePlan, evaluationCriteria,
 * imaging patterns, ICD-10, categoryId, or case title.
 */
export function buildBlindPulmPatientContext(
  c: PulmonologyCase,
  lang: Language,
): PulmBlindPatientContext {
  return {
    patientName: c.patientName,
    age: c.age,
    sex: c.sex,
    chiefComplaint: c.chiefComplaint[lang],
    vitalSigns: {
      bpSys: c.vitals.bpSys,
      bpDia: c.vitals.bpDia,
      hr: c.vitals.hr,
      rr: c.vitals.rr,
      spo2: c.vitals.spo2,
      temp: c.vitals.temp,
    },
    patientFacts: {
      hpi: c.patientFacts.hpi[lang],
      pain: c.patientFacts.pain[lang],
      pmh: c.patientFacts.pmh[lang],
      surgical: c.patientFacts.surgical[lang],
      medications: c.patientFacts.medications[lang],
      allergies: c.patientFacts.allergies[lang],
      family: c.patientFacts.family[lang],
      social: c.patientFacts.social[lang],
      risk_factors: c.patientFacts.risk_factors[lang],
      ros: c.patientFacts.ros[lang],
    },
  };
}

/**
 * Returns ONLY labs from PULM_LAB_CATALOG that actually exist in the case's `labResults`.
 * Prevents fabricating unavailable tests.
 */
export function getAvailablePulmLabs(c: PulmonologyCase): PulmLabItem[] {
  return PULM_LAB_CATALOG.filter((item) => Boolean(c.labResults[item.id]));
}

/**
 * Returns ONLY instrumental tests from PULM_INSTRUMENTAL_CATALOG that actually exist
 * in the case's `instrumentalResults` (plus ABG if present on `c.abg`).
 */
export function getAvailablePulmInstrumentals(c: PulmonologyCase): PulmInstrumentalItem[] {
  return PULM_INSTRUMENTAL_CATALOG.filter((item) => {
    if (item.id === 'abg') return Boolean(c.abg);
    if (item.id === 'spirometry') return Boolean(c.spirometry || c.instrumentalResults.spirometry);
    if (item.id === 'ecg') return Boolean(c.instrumentalResults.ecg || c.ecgPattern);
    return Boolean(c.instrumentalResults[item.id]);
  });
}

export function computePfRatio(abg: PulmonologyCase['abg']): number | null {
  if (!abg || !Number.isFinite(abg.pao2) || !Number.isFinite(abg.fio2) || abg.fio2 <= 0) {
    return null;
  }
  return Math.round(abg.pao2 / abg.fio2);
}

export interface PulmSimulationSubmission {
  coveredDomains: string[];
  questionCount: number;
  examinedSystems: PulmExamSystem[];
  orderedLabs: string[];
  orderedInstrumentals: string[];
  interpretationNotes: string;
  differentialList: string[];
  primaryDiagnosis: string;
  immediateActions: string;
  medications: string;
  interventions: string;
  monitoringPlan: string;
  contraindicationNotes?: string;
}

export interface PulmAiOverrides {
  aiDiagnosis?: {
    differentialScore: number; // 0..15 from /api/evaluate-diagnosis
    finalDiagnosisScore: number; // 0..20 from /api/evaluate-diagnosis
    isPrimaryCorrect: boolean;
    summary: string;
    keyFindingsHighlight: string[];
    missedPoints: string[];
    diagnosticErrors: string[];
  } | null;
  aiTreatment?: {
    treatmentScore: number; // 0..15 from /api/evaluate-treatment
    feedback: string;
    strengths: string[];
    treatmentErrors: string[];
    criticalSafetyErrors: string[];
    improvementAreas: string[];
  } | null;
}

export interface PulmScoreEvaluation {
  categories: Record<PulmScoreCategoryKey, number>;
  limits: Readonly<Record<PulmScoreCategoryKey, number>>;
  total: number; // guaranteed === exact sum of all 8 categories (0..100)
  isPrimaryCorrect: boolean;
  strengths: string[];
  missedOpportunities: string[];
  unnecessaryTests: string[];
  diagnosticErrors: string[];
  treatmentErrors: string[];
  criticalSafetyErrors: string[];
  improvementAreas: string[];
  aiSummary?: string;
  treatmentFeedback?: string;
  formulaVerified: true;
  toRecordBreakdown: () => ScoreBreakdown;
}

const STOPWORDS = new Set([
  'və', 've', 'ilə', 'ile', 'üçün', 'için', 'bir', 'olan', 'oldu', 'yox', 'yok',
  'kimi', 'gibi', 'daha', 'çox', 'çok', 'həm', 'hem', 'vəya', 'veya', 'ya', 'da', 'də', 'de',
  'the', 'and', 'with', 'for', 'without', 'acute', 'chronic', 'kəskin', 'akut', 'xroniki', 'kronik',
  'ağır', 'ağir', 'yüngül', 'hafif', 'orta', 'tipli', 'tip', 'sindromu', 'sendromu',
]);

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/ə/g, 'e')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ş/g, 's')
    .replace(/ç/g, 'c')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(value: string): string[] {
  return normalizeText(value)
    .split(' ')
    .filter((tok) => tok.length >= 3 && !STOPWORDS.has(tok));
}

function tokenOverlapRatio(userText: string, refList: string[]): number {
  if (!refList.length) return 0;
  const userNorm = normalizeText(userText);
  if (!userNorm) return 0;
  const userTokens = new Set(tokenize(userText));

  let matched = 0;
  for (const ref of refList) {
    const refNorm = normalizeText(ref);
    if (!refNorm) continue;
    if (userNorm.includes(refNorm)) {
      matched += 1;
      continue;
    }
    const refTokens = tokenize(ref);
    if (!refTokens.length) continue;
    const hitCount = refTokens.filter((tok) => {
      if (userTokens.has(tok)) return true;
      const prefix = tok.slice(0, Math.min(5, tok.length));
      return prefix.length >= 4 && userNorm.includes(prefix);
    }).length;
    if (hitCount / refTokens.length >= 0.4) {
      matched += 1;
    }
  }

  return Math.min(1, matched / refList.length);
}

function clamp(val: number, max: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(max, Math.round(val)));
}

function checkDiagnosisMatch(userDx: string, targetDx: string): boolean {
  const u = normalizeText(userDx);
  const t = normalizeText(targetDx);
  if (!u || !t) return false;
  if (u === t || u.includes(t) || t.includes(u)) return true;
  const tTokens = tokenize(targetDx);
  if (!tTokens.length) return false;
  const hits = tTokens.filter((tok) => {
    const prefix = tok.slice(0, Math.min(5, tok.length));
    return prefix.length >= 4 && u.includes(prefix);
  }).length;
  return hits / tTokens.length >= 0.55;
}

const NEGATION_RE = /\b(yox|yoxdur|etme|etmə|verme|vermə|olmaz|qadağan|kontrendike|əks|kaçın|kacin|avoid|no |not |hold |stop |dayandır|durdur|kes)\b/i;

/**
 * Evaluates a Pulmonology simulation against the case's own `evaluationCriteria`,
 * `answerKey`, and `referencePlan`.
 *
 * Guarantees:
 * - All 8 categories are clamped within `PULM_SCORE_LIMITS`.
 * - `total === sum(all 8 categories)` (exact integer match, max 100).
 * - Each unique critical safety error is penalized at most ONCE (no double-penalty).
 * - Zero Cardiology-specific rules or keywords.
 */
export function evaluatePulmonologySimulation(
  c: PulmonologyCase,
  sub: PulmSimulationSubmission,
  lang: Language,
  ai?: PulmAiOverrides,
): PulmScoreEvaluation {
  const strengths: string[] = [];
  const missedOpportunities: string[] = [];
  const unnecessaryTests: string[] = [];
  const diagnosticErrors: string[] = [];
  const treatmentErrors: string[] = [];
  const criticalSafetyErrors: string[] = [];
  const improvementAreas: string[] = [];

  // 1. Anamnesis (max 15)
  const essentialAnam = c.essentialAnamnesis.length
    ? c.essentialAnamnesis
    : ['hpi', 'pain', 'pmh', 'medications', 'allergies', 'family', 'social', 'risk_factors', 'ros'];
  const coveredSet = new Set(sub.coveredDomains);
  const anamHits = essentialAnam.filter((d) => coveredSet.has(d)).length;
  const anamRatio = anamHits / essentialAnam.length;
  const chatBonus = Math.min(2, sub.questionCount > 0 ? Math.ceil(sub.questionCount / 2) : 0);
  const anamnesisScore = clamp(anamRatio * 13 + (sub.questionCount > 0 ? chatBonus : 0), PULM_SCORE_LIMITS.anamnesis);
  if (anamRatio >= 0.7) {
    strengths.push(lang === 'az' ? 'Əhatəli pulmonoloji anamnez toplandı.' : 'Kapsamlı göğüs hastalıkları anamnezi alındı.');
  } else {
    missedOpportunities.push(
      lang === 'az'
        ? `Anamnezdə ${essentialAnam.length - anamHits} əsas bölmə qaldı.`
        : `Anamnezde ${essentialAnam.length - anamHits} temel başlık eksik kaldı.`,
    );
  }

  // 2. Physical Exam (max 10)
  const essentialExams = c.essentialExams.length
    ? c.essentialExams
    : (['general', 'inspection_work', 'lung_auscultation', 'percussion'] as PulmExamSystem[]);
  const examSet = new Set(sub.examinedSystems);
  const examHits = essentialExams.filter((s) => examSet.has(s)).length;
  const physicalExamScore = clamp((examHits / essentialExams.length) * PULM_SCORE_LIMITS.physicalExam, PULM_SCORE_LIMITS.physicalExam);
  if (examHits < essentialExams.length) {
    const missingNames = essentialExams
      .filter((s) => !examSet.has(s))
      .map((s) => PULM_EXAM_LABELS[s][lang]);
    missedOpportunities.push(
      lang === 'az'
        ? `Keçirilməyən əsas fiziki müayinələr: ${missingNames.join(', ')}.`
        : `Yapılmayan temel fizik muayeneler: ${missingNames.join(', ')}.`,
    );
  } else {
    strengths.push(lang === 'az' ? 'Bütün əsas tənəffüs fiziki müayinələri tamamlandı.' : 'Tüm temel solunum fizik muayeneleri tamamlandı.');
  }

  // 3. Diagnostic Ordering (max 15) — gated strictly to case-available catalog items
  const availableLabs = new Set(getAvailablePulmLabs(c).map((l) => l.id));
  const availableInsts = new Set(getAvailablePulmInstrumentals(c).map((i) => i.id));
  const validEssLabs = c.essentialLabs.filter((id) => availableLabs.has(id));
  const validEssInsts = c.essentialInstrumental.filter((id) => availableInsts.has(id));

  const orderedLabSet = new Set(sub.orderedLabs.filter((id) => availableLabs.has(id)));
  const orderedInstSet = new Set(sub.orderedInstrumentals.filter((id) => availableInsts.has(id)));

  const labHit = validEssLabs.filter((id) => orderedLabSet.has(id)).length;
  const instHit = validEssInsts.filter((id) => orderedInstSet.has(id)).length;
  const essTotal = validEssLabs.length + validEssInsts.length;
  const diagOrderRatio = essTotal > 0 ? (labHit + instHit) / essTotal : (orderedLabSet.size + orderedInstSet.size > 0 ? 1 : 0);

  const extraLabs = Array.from(orderedLabSet).filter((id) => !validEssLabs.includes(id));
  const extraInsts = Array.from(orderedInstSet).filter((id) => !validEssInsts.includes(id));
  const extraCount = extraLabs.length + extraInsts.length;
  if (extraCount > 4) {
    unnecessaryTests.push(
      lang === 'az'
        ? `${extraCount} əlavə (qeyri-vacib) müayinə təyin edildi.`
        : `${extraCount} ek (zorunlu olmayan) tetkik istendi.`,
    );
  }
  const mildExtraPenalty = extraCount > 5 ? Math.min(2, extraCount - 5) : 0;
  const diagnosticsScore = clamp(
    diagOrderRatio * PULM_SCORE_LIMITS.diagnostics - mildExtraPenalty,
    PULM_SCORE_LIMITS.diagnostics,
  );
  if (essTotal > 0 && labHit + instHit < essTotal) {
    missedOpportunities.push(
      lang === 'az'
        ? `Vacib diaqnostik müayinələrdən ${essTotal - (labHit + instHit)} ədədi təyin edilmədi.`
        : `Önemli tanısal tetkiklerden ${essTotal - (labHit + instHit)} tanesi istenmedi.`,
    );
  } else if (essTotal > 0) {
    strengths.push(lang === 'az' ? 'Bütün vacib laboratoriya və instrumental müayinələr seçildi.' : 'Tüm gerekli laboratuvar ve görüntüleme tetkikleri istendi.');
  }

  // 4. Result Interpretation (max 10) — ABG, Spirometry, CXR/CT/ECG notes
  const interpText = sub.interpretationNotes.trim();
  const keyFindingRefs = [...c.answerKey.keyFindings[lang], ...c.answerKey.diagnosticCriteria[lang]];
  const interpOverlap = interpText ? tokenOverlapRatio(interpText, keyFindingRefs) : 0;
  const abgOrdered = orderedInstSet.has('abg') ? 1 : 0;
  const imagingOrdered = orderedInstSet.has('cxr') || orderedInstSet.has('ct_chest') || orderedInstSet.has('ctpa') ? 1 : 0;
  const spiroBonus = c.spirometry ? (orderedInstSet.has('spirometry') ? 1 : 0) : 1;
  const baseReviewPts = (abgOrdered + imagingOrdered + spiroBonus) * 1.5; // up to 4.5
  const interpretationScore = clamp(
    interpText
      ? Math.min(PULM_SCORE_LIMITS.interpretation, baseReviewPts + 1.5 + interpOverlap * 5)
      : Math.min(4, baseReviewPts),
    PULM_SCORE_LIMITS.interpretation,
  );
  if (!interpText) {
    improvementAreas.push(
      lang === 'az'
        ? 'ABG, spirometriya və rentgen/KT nəticələrini qısa şərh etmək balı yüksəldir.'
        : 'AKG, spirometri ve grafi/BT sonuçlarını kısaca yorumlamak puanı artırır.',
    );
  } else if (interpOverlap >= 0.4) {
    strengths.push(lang === 'az' ? 'Diaqnostik nəticələr düzgün şərh olundu.' : 'Tanısal sonuçlar doğru yorumlandı.');
  }

  // 5. Differential Diagnosis (max 10)
  const diffJoined = sub.differentialList.filter(Boolean).join(' ; ');
  const diffRefs = c.answerKey.differentials[lang];
  const localDiffRatio = diffJoined ? tokenOverlapRatio(diffJoined, diffRefs) : 0;
  const differentialScore = ai?.aiDiagnosis
    ? clamp((ai.aiDiagnosis.differentialScore / 15) * PULM_SCORE_LIMITS.differential, PULM_SCORE_LIMITS.differential)
    : clamp(
        diffJoined ? Math.max(localDiffRatio * 10, sub.differentialList.filter((x) => x.trim().length >= 3).length >= 2 ? 3 : 1) : 0,
        PULM_SCORE_LIMITS.differential,
      );
  if (sub.differentialList.filter((x) => x.trim().length >= 3).length < 2) {
    improvementAreas.push(
      lang === 'az'
        ? 'Ən azı 2–3 uyğun diferensial diaqnoz yazılması tövsiyə olunur.'
        : 'En az 2–3 uygun ayırıcı tanı yazılması önerilir.',
    );
  }

  // 6. Primary Diagnosis (max 15)
  const localPrimaryMatch = checkDiagnosisMatch(sub.primaryDiagnosis, c.answerKey.primaryDiagnosis[lang]);
  const isPrimaryCorrect = ai?.aiDiagnosis ? ai.aiDiagnosis.isPrimaryCorrect : localPrimaryMatch;
  const dxTokenOverlap = sub.primaryDiagnosis
    ? tokenOverlapRatio(sub.primaryDiagnosis, [c.answerKey.primaryDiagnosis[lang], c.diseaseName[lang]])
    : 0;
  const primaryDiagnosisScore = ai?.aiDiagnosis
    ? clamp((ai.aiDiagnosis.finalDiagnosisScore / 20) * PULM_SCORE_LIMITS.primaryDiagnosis, PULM_SCORE_LIMITS.primaryDiagnosis)
    : clamp(
        localPrimaryMatch
          ? PULM_SCORE_LIMITS.primaryDiagnosis
          : dxTokenOverlap * 10,
        PULM_SCORE_LIMITS.primaryDiagnosis,
      );
  if (isPrimaryCorrect) {
    strengths.push(lang === 'az' ? 'Əsas pulmonoloji diaqnoz düzgün müəyyən edildi.' : 'Ana göğüs hastalıkları tanısı doğru belirlendi.');
  } else {
    diagnosticErrors.push(
      lang === 'az'
        ? `Daxil edilən əsas diaqnoz hədəf diaqnozla tam uyğun gəlmədi.`
        : `Girilen ana tanı hedef tanı ile tam örtüşmedi.`,
    );
  }
  if (ai?.aiDiagnosis?.diagnosticErrors?.length) {
    for (const err of ai.aiDiagnosis.diagnosticErrors) {
      if (!diagnosticErrors.includes(err)) diagnosticErrors.push(err);
    }
  }

  // 7. Treatment Plan (max 15)
  const txText = [sub.immediateActions, sub.medications, sub.interventions, sub.monitoringPlan]
    .filter(Boolean)
    .join(' ; ');
  const txRefs = [
    ...c.referencePlan.immediateActions[lang],
    ...c.referencePlan.medications[lang],
    ...c.referencePlan.interventions[lang],
  ];
  const criteriaRefs = c.evaluationCriteria[lang];
  const txRatio = txText ? tokenOverlapRatio(txText, txRefs) : 0;
  const critRatio = txText && criteriaRefs.length ? tokenOverlapRatio(txText, criteriaRefs) : 0;
  const localTxScore = clamp(
    (txRatio * 0.75 + critRatio * 0.25) * PULM_SCORE_LIMITS.treatment,
    PULM_SCORE_LIMITS.treatment,
  );
  const treatmentScore = ai?.aiTreatment
    ? clamp(ai.aiTreatment.treatmentScore, PULM_SCORE_LIMITS.treatment)
    : localTxScore;

  if (treatmentScore >= 10) {
    strengths.push(lang === 'az' ? 'Müalicə planı əsas klinik tövsiyələrlə uyğundur.' : 'Tedavi planı temel klinik önerilerle uyumludur.');
  } else if (txText.trim()) {
    treatmentErrors.push(
      lang === 'az'
        ? 'Müalicə planında bəzi vacib addımlar və ya preparatlar çatışmır.'
        : 'Tedavi planında bazı önemli adımlar veya ilaçlar eksik.',
    );
  } else {
    treatmentErrors.push(
      lang === 'az'
        ? 'Müalicə və idarəetmə planı boş saxlanılıb.'
        : 'Tedavi ve yönetim planı boş bırakıldı.',
    );
  }
  if (ai?.aiTreatment?.treatmentErrors?.length) {
    for (const err of ai.aiTreatment.treatmentErrors) {
      if (!treatmentErrors.includes(err)) treatmentErrors.push(err);
    }
  }

  // 8. Emergency Intervention & Safety (max 10) — strictly SINGLE PENALTY per unique safety error
  const txNorm = normalizeText(txText);
  const penalizedErrorKeys = new Set<string>();
  const safetyErrorPenaltyPerItem = 4;

  // Check contraindications mentioned affirmatively (not negated)
  for (const contra of c.referencePlan.contraindications[lang]) {
    const keyTokens = tokenize(contra);
    if (keyTokens.length === 0) continue;
    // Only flag if student wrote at least 2 meaningful words (or the full phrase) without negation nearby
    const contraNorm = normalizeText(contra);
    const matchesShort = contraNorm.length >= 6 && txNorm.includes(contraNorm.slice(0, Math.min(18, contraNorm.length)));
    const matchesTokens = keyTokens.length >= 2 && keyTokens.slice(0, 2).every((tok) => txNorm.includes(tok));
    if (matchesShort || matchesTokens) {
      const idx = txNorm.indexOf(matchesShort ? contraNorm.slice(0, Math.min(18, contraNorm.length)) : keyTokens[0]);
      const windowStr = txText.slice(Math.max(0, idx - 35), idx + 45);
      if (!NEGATION_RE.test(windowStr)) {
        const errKey = normalizeText(contra).slice(0, 48);
        if (!penalizedErrorKeys.has(errKey)) {
          penalizedErrorKeys.add(errKey);
          criticalSafetyErrors.push(
            lang === 'az' ? `Əks-göstəriş riski: ${contra}` : `Kontrendikasyon riski: ${contra}`,
          );
        }
      }
    }
  }

  if (ai?.aiTreatment?.criticalSafetyErrors?.length) {
    for (const err of ai.aiTreatment.criticalSafetyErrors) {
      const errKey = normalizeText(err).slice(0, 48);
      if (errKey && !penalizedErrorKeys.has(errKey)) {
        penalizedErrorKeys.add(errKey);
        criticalSafetyErrors.push(err);
      }
    }
  }

  // Base emergency/safety points
  let safetyBase = PULM_SCORE_LIMITS.emergencySafety;
  if (!txText.trim()) {
    safetyBase = 2;
  } else if (c.isEmergency) {
    const immRatio = tokenOverlapRatio(sub.immediateActions || txText, c.referencePlan.immediateActions[lang]);
    safetyBase = 4 + immRatio * 6;
  }
  const uniquePenalty = penalizedErrorKeys.size * safetyErrorPenaltyPerItem;
  const emergencySafetyScore = clamp(safetyBase - uniquePenalty, PULM_SCORE_LIMITS.emergencySafety);

  if (criticalSafetyErrors.length === 0 && emergencySafetyScore >= 8) {
    strengths.push(
      lang === 'az'
        ? 'Kritik təhlükəsizlik xətası aşkar edilmədi.'
        : 'Kritik güvenlik hatası tespit edilmedi.',
    );
  }
  if (ai?.aiTreatment?.improvementAreas?.length) {
    for (const item of ai.aiTreatment.improvementAreas) {
      if (!improvementAreas.includes(item)) improvementAreas.push(item);
    }
  }

  const categories: Record<PulmScoreCategoryKey, number> = {
    anamnesis: anamnesisScore,
    physicalExam: physicalExamScore,
    diagnostics: diagnosticsScore,
    interpretation: interpretationScore,
    differential: differentialScore,
    primaryDiagnosis: primaryDiagnosisScore,
    treatment: treatmentScore,
    emergencySafety: emergencySafetyScore,
  };

  // Exact sum of the 8 categories — guaranteed 0..100 with zero double-penalty
  const total =
    categories.anamnesis +
    categories.physicalExam +
    categories.diagnostics +
    categories.interpretation +
    categories.differential +
    categories.primaryDiagnosis +
    categories.treatment +
    categories.emergencySafety;

  const toRecordBreakdown = (): ScoreBreakdown => {
    const interpFirst = Math.floor(categories.interpretation / 2);
    const interpSecond = categories.interpretation - interpFirst;
    const safetyFirst = Math.floor(categories.emergencySafety / 2);
    const safetySecond = categories.emergencySafety - safetyFirst;
    const mapped: ScoreBreakdown = {
      anamnesis: categories.anamnesis + interpFirst, // max 20
      physicalExam: categories.physicalExam + interpSecond, // max 15
      diagnostics: categories.diagnostics, // max 15
      differential: categories.differential + safetyFirst, // max 15
      finalDiagnosis: categories.primaryDiagnosis + safetySecond, // max 20
      treatment: categories.treatment, // max 15
      total,
      criticalSafetyPenalty: uniquePenalty,
      missedOpportunities,
      unnecessaryTests,
      diagnosticErrors,
      treatmentErrors,
      criticalSafetyErrors,
      improvementAreas,
      strengths,
      isCorrect: isPrimaryCorrect,
      ...(ai?.aiDiagnosis?.summary ? { aiSummary: ai.aiDiagnosis.summary } : {}),
      ...(ai?.aiTreatment?.feedback ? { treatmentFeedback: ai.aiTreatment.feedback } : {}),
      formulaVerified: true,
    };
    return mapped;
  };

  return {
    categories,
    limits: PULM_SCORE_LIMITS,
    total,
    isPrimaryCorrect,
    strengths,
    missedOpportunities,
    unnecessaryTests,
    diagnosticErrors,
    treatmentErrors,
    criticalSafetyErrors,
    improvementAreas,
    ...(ai?.aiDiagnosis?.summary ? { aiSummary: ai.aiDiagnosis.summary } : {}),
    ...(ai?.aiTreatment?.feedback ? { treatmentFeedback: ai.aiTreatment.feedback } : {}),
    formulaVerified: true,
    toRecordBreakdown,
  };
}
