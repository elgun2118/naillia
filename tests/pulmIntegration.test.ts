import assert from 'node:assert/strict';
import { PULMONOLOGY_CASES } from '../src/data/pulmonologyCases';
import {
  PULM_INSTRUMENTAL_CATALOG,
  PULM_LAB_CATALOG,
} from '../src/data/pulmonologyCategories';
import {
  PULMONOLOGY_STORAGE_KEYS,
  createDefaultPulmonologyProgress,
  loadPulmonologyProgress,
  markPulmonologyCaseCompleted,
  resetPulmonologyProgress,
  type StorageLike,
} from '../src/data/pulmonologySelection';
import {
  PULM_EXAM_LABELS,
  PULM_SCORE_LABELS,
  PULM_SCORE_LIMITS,
  PULM_TOTAL_MAX,
  buildBlindPulmPatientContext,
  computePfRatio,
  evaluatePulmonologySimulation,
  getAvailablePulmInstrumentals,
  getAvailablePulmLabs,
} from '../src/utils/pulmonologyScoring';
import { CATEGORY_LIMITS } from '../src/utils/scoringEngine';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS [${passed}] ${name}`);
}

const FORBIDDEN_CONTEXT_KEYS = [
  'diseaseName',
  'answerKey',
  'referencePlan',
  'evaluationCriteria',
  'primaryDiagnosis',
  'icd10',
  'title',
  'categoryId',
  'cxrPattern',
  'ctPattern',
  'ecgPattern',
  'medicalReferences',
];

test('1. Blind patient-chat context leaks zero answerKey/diagnosis keys across all 100 cases (AZ/TR)', () => {
  assert.equal(PULMONOLOGY_CASES.length, 100);
  for (const c of PULMONOLOGY_CASES) {
    for (const lang of ['az', 'tr'] as const) {
      const ctx = buildBlindPulmPatientContext(c, lang);
      const keys = Object.keys(ctx);
      for (const bad of FORBIDDEN_CONTEXT_KEYS) {
        assert.equal(keys.includes(bad), false, `${c.id} (${lang}) leaked key ${bad}`);
      }
      assert.ok(ctx.patientName.length > 0);
      assert.ok(ctx.chiefComplaint.length > 0);
      assert.equal(Object.keys(ctx.patientFacts).length, 10);
      assert.ok(Number.isFinite(ctx.vitalSigns.spo2));
    }
  }
});

test('2. PULM_SCORE_LIMITS sums strictly to 100 across 8 categories', () => {
  const vals = Object.values(PULM_SCORE_LIMITS);
  assert.equal(vals.length, 8);
  const sum = vals.reduce((a, b) => a + b, 0);
  assert.equal(sum, 100);
  assert.equal(PULM_TOTAL_MAX, 100);
});

test('3. Empty submission produces valid integers, exact sum, and zero NaN across all 100 cases', () => {
  for (const c of PULMONOLOGY_CASES) {
    const res = evaluatePulmonologySimulation(
      c,
      {
        coveredDomains: [],
        questionCount: 0,
        examinedSystems: [],
        orderedLabs: [],
        orderedInstrumentals: [],
        interpretationNotes: '',
        differentialList: [],
        primaryDiagnosis: '',
        immediateActions: '',
        medications: '',
        interventions: '',
        monitoringPlan: '',
      },
      'az',
    );
    const catSum = Object.values(res.categories).reduce((a, b) => a + b, 0);
    assert.equal(res.total, catSum, `${c.id} empty total mismatch`);
    assert.ok(res.total >= 0 && res.total <= 100);
    assert.equal(res.formulaVerified, true);

    const rec = res.toRecordBreakdown();
    assert.equal(
      rec.anamnesis + rec.physicalExam + rec.diagnostics + rec.differential + rec.finalDiagnosis + rec.treatment,
      res.total,
    );
    assert.ok(rec.anamnesis <= CATEGORY_LIMITS.anamnesis);
    assert.ok(rec.physicalExam <= CATEGORY_LIMITS.physicalExam);
    assert.ok(rec.diagnostics <= CATEGORY_LIMITS.diagnostics);
    assert.ok(rec.differential <= CATEGORY_LIMITS.differential);
    assert.ok(rec.finalDiagnosis <= CATEGORY_LIMITS.finalDiagnosis);
    assert.ok(rec.treatment <= CATEGORY_LIMITS.treatment);
  }
});

test('4. Strong submission scores >= 80 with exact category sum and record breakdown parity', () => {
  const c = PULMONOLOGY_CASES[0];
  const res = evaluatePulmonologySimulation(
    c,
    {
      coveredDomains: [...c.essentialAnamnesis],
      questionCount: 4,
      examinedSystems: [...c.essentialExams],
      orderedLabs: [...c.essentialLabs],
      orderedInstrumentals: [...c.essentialInstrumental],
      interpretationNotes: c.answerKey.keyFindings.az.join(' '),
      differentialList: [...c.answerKey.differentials.az],
      primaryDiagnosis: c.answerKey.primaryDiagnosis.az,
      immediateActions: c.referencePlan.immediateActions.az.join(' '),
      medications: c.referencePlan.medications.az.join(' '),
      interventions: c.referencePlan.interventions.az.join(' '),
      monitoringPlan: c.referencePlan.monitoring.az,
    },
    'az',
  );
  const catSum = Object.values(res.categories).reduce((a, b) => a + b, 0);
  assert.equal(res.total, catSum);
  assert.ok(res.total >= 80, `Expected >= 80, got ${res.total}`);
  assert.equal(res.isPrimaryCorrect, true);

  const rec = res.toRecordBreakdown();
  assert.equal(
    rec.anamnesis + rec.physicalExam + rec.diagnostics + rec.differential + rec.finalDiagnosis + rec.treatment,
    res.total,
  );
});

test('5. Repeated unique safety error is penalized only once (no double-penalty)', () => {
  const c = PULMONOLOGY_CASES.find((x) => x.referencePlan.contraindications.az.length > 0)!;
  const dupContra = c.referencePlan.contraindications.az[0];
  const res = evaluatePulmonologySimulation(
    c,
    {
      coveredDomains: [...c.essentialAnamnesis],
      questionCount: 2,
      examinedSystems: [...c.essentialExams],
      orderedLabs: [...c.essentialLabs],
      orderedInstrumentals: [...c.essentialInstrumental],
      interpretationNotes: 'ABG normal',
      differentialList: [...c.answerKey.differentials.az],
      primaryDiagnosis: c.answerKey.primaryDiagnosis.az,
      immediateActions: dupContra,
      medications: dupContra,
      interventions: 'Oksigen',
      monitoringPlan: 'Monitorinq',
    },
    'az',
    {
      aiTreatment: {
        treatmentScore: 10,
        feedback: 'Test',
        strengths: [],
        treatmentErrors: [],
        criticalSafetyErrors: [dupContra, dupContra],
        improvementAreas: [],
      },
    },
  );
  const catSum = Object.values(res.categories).reduce((a, b) => a + b, 0);
  assert.equal(res.total, catSum);
  assert.equal(res.criticalSafetyErrors.length, 1, 'Duplicate safety error must not be penalized twice');
});

test('6. AI diagnosis & treatment overrides scale safely within category bounds', () => {
  const c = PULMONOLOGY_CASES[5];
  const res = evaluatePulmonologySimulation(
    c,
    {
      coveredDomains: ['hpi'],
      questionCount: 1,
      examinedSystems: ['lung_auscultation'],
      orderedLabs: ['cbc'],
      orderedInstrumentals: ['abg'],
      interpretationNotes: 'Hipoksemiya',
      differentialList: ['Pnevmoniya'],
      primaryDiagnosis: 'Test dx',
      immediateActions: 'Oksigen',
      medications: 'Antibiotik',
      interventions: '',
      monitoringPlan: '',
    },
    'tr',
    {
      aiDiagnosis: {
        differentialScore: 15,
        finalDiagnosisScore: 20,
        isPrimaryCorrect: true,
        summary: 'Harika',
        keyFindingsHighlight: [],
        missedPoints: [],
        diagnosticErrors: [],
      },
      aiTreatment: {
        treatmentScore: 14,
        feedback: 'İyi',
        strengths: ['Oksijen'],
        treatmentErrors: [],
        criticalSafetyErrors: [],
        improvementAreas: [],
      },
    },
  );
  assert.equal(res.categories.differential, 10);
  assert.equal(res.categories.primaryDiagnosis, 15);
  assert.equal(res.categories.treatment, 14);
  const catSum = Object.values(res.categories).reduce((a, b) => a + b, 0);
  assert.equal(res.total, catSum);
});

test('7. Lab and instrumental gating only exposes catalog items present in each case', () => {
  const labIds = new Set(PULM_LAB_CATALOG.map((l) => l.id));
  const instIds = new Set(PULM_INSTRUMENTAL_CATALOG.map((i) => i.id));
  for (const c of PULMONOLOGY_CASES) {
    const availLabs = getAvailablePulmLabs(c);
    for (const l of availLabs) {
      assert.ok(labIds.has(l.id));
      assert.ok(Boolean(c.labResults[l.id]), `${c.id} exposed missing lab ${l.id}`);
    }
    const availInsts = getAvailablePulmInstrumentals(c);
    for (const i of availInsts) {
      assert.ok(instIds.has(i.id));
    }
    const pf = computePfRatio(c.abg);
    assert.ok(pf !== null && pf > 20 && pf < 800, `${c.id} invalid P/F ratio ${pf}`);
  }
});

test('8. AZ/TR scoring and exam labels are complete and localized', () => {
  for (const key of Object.keys(PULM_SCORE_LIMITS) as (keyof typeof PULM_SCORE_LIMITS)[]) {
    assert.ok(PULM_SCORE_LABELS[key].az.length > 0);
    assert.ok(PULM_SCORE_LABELS[key].tr.length > 0);
  }
  for (const key of Object.keys(PULM_EXAM_LABELS) as (keyof typeof PULM_EXAM_LABELS)[]) {
    assert.ok(PULM_EXAM_LABELS[key].az.length > 0);
    assert.ok(PULM_EXAM_LABELS[key].tr.length > 0);
  }
});

test('9. Pulmonology storage strictly uses medsim_pulm_* and never touches medsim_cardio_*', () => {
  const storage = createMemoryStorage();
  storage.setItem('medsim_cardio_progress', '{"completedCases":["CD-001"]}');
  storage.setItem('medsim_cardio_session', '{"active":true}');

  const p0 = createDefaultPulmonologyProgress();
  const p1 = markPulmonologyCaseCompleted(p0, 'PM-001', 88, storage);
  assert.deepEqual(p1.completedCases, ['PM-001']);
  assert.equal(p1.completionScores['PM-001'].bestScore, 88);

  const loaded = loadPulmonologyProgress(storage);
  assert.deepEqual(loaded.completedCases, ['PM-001']);
  assert.equal(storage.getItem('medsim_cardio_progress'), '{"completedCases":["CD-001"]}');

  resetPulmonologyProgress(storage);
  assert.equal(storage.getItem(PULMONOLOGY_STORAGE_KEYS.progress), null);
  assert.equal(storage.getItem('medsim_cardio_progress'), '{"completedCases":["CD-001"]}');
  assert.equal(storage.getItem('medsim_cardio_session'), '{"active":true}');
});

console.log(`\nALL PULMONOLOGY INTEGRATION TESTS PASSED: ${passed}/${passed}`);
