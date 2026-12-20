import assert from 'node:assert/strict';
import { PULMONOLOGY_BATCH_1 } from '../src/data/pulmonologyBatch1_AsthmaCopd';
import { PULMONOLOGY_BATCH_2 } from '../src/data/pulmonologyBatch2_PnaPe';
import { PULMONOLOGY_BATCH_3 } from '../src/data/pulmonologyBatch3_PleuralPtxCa';
import { PULMONOLOGY_BATCH_4 } from '../src/data/pulmonologyBatch4_TbBronchiectasisIldAcuteRfOther';
import {
  PULM_INSTRUMENTAL_CATALOG,
  PULM_LAB_CATALOG,
  PULMONOLOGY_CATEGORIES,
  type PulmonologyCase,
} from '../src/data/pulmonologyCategories';

const ALL_CASES: PulmonologyCase[] = [
  ...PULMONOLOGY_BATCH_1,
  ...PULMONOLOGY_BATCH_2,
  ...PULMONOLOGY_BATCH_3,
  ...PULMONOLOGY_BATCH_4,
];

const INTERNATIONAL_IDENTICAL_LIST_ALLOWLIST = new Set([
  'PM-042:answerKey.differentials', // Trombotik PE, ARDS, Sepsis
  'PM-062:referencePlan.furtherTests', // EGFR, ALK, ROS1, PD-L1
]);

const EXPECTED_MISSING_INST_FIXED = [
  { pid: 'PM-004', key: 'abg' },
  { pid: 'PM-010', key: 'abg' },
  { pid: 'PM-016', key: 'abg' },
  { pid: 'PM-018', key: 'spirometry' },
  { pid: 'PM-024', key: 'spirometry' },
  { pid: 'PM-028', key: 'abg' },
  { pid: 'PM-030', key: 'abg' },
  { pid: 'PM-033', key: 'abg' },
  { pid: 'PM-036', key: 'abg' },
  { pid: 'PM-040', key: 'abg' },
  { pid: 'PM-042', key: 'abg' },
  { pid: 'PM-050', key: 'abg' },
  { pid: 'PM-057', key: 'abg' },
  { pid: 'PM-060', key: 'abg' },
  { pid: 'PM-068', key: 'abg' },
];

function collectTrAzCharLeaks(obj: unknown, path: string, pid: string, out: string[]): void {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    obj.forEach((v, i) => collectTrAzCharLeaks(v, `${path}[${i}]`, pid, out));
    return;
  }
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (k === 'tr') {
      if (typeof v === 'string' && /[əƏ]/.test(v)) {
        out.push(`${pid} ${path}.tr: ${v}`);
      } else if (Array.isArray(v)) {
        v.forEach((item, i) => {
          if (typeof item === 'string' && /[əƏ]/.test(item)) {
            out.push(`${pid} ${path}.tr[${i}]: ${item}`);
          }
        });
      }
    } else {
      collectTrAzCharLeaks(v, path ? `${path}.${k}` : k, pid, out);
    }
  }
}

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

test('1. Exact 100 pulmonology cases exist (69 preserved + 31 new)', () => {
  assert.equal(ALL_CASES.length, 100);
  assert.equal(PULMONOLOGY_BATCH_1.length, 24);
  assert.equal(PULMONOLOGY_BATCH_2.length, 22);
  assert.equal(PULMONOLOGY_BATCH_3.length, 23);
  assert.equal(PULMONOLOGY_BATCH_4.length, 31);
});

test('2. Unique IDs and continuous PM-001–PM-100 patientId sequence', () => {
  const ids = new Set<string>();
  const expectedPids = Array.from({ length: 100 }, (_, i) => `PM-${String(i + 1).padStart(3, '0')}`);
  const actualPids = ALL_CASES.map((c) => c.patientId);
  assert.deepEqual(actualPids, expectedPids);
  for (const c of ALL_CASES) {
    assert.ok(c.id.length > 0, `Empty id for ${c.patientId}`);
    assert.ok(!ids.has(c.id), `Duplicate id: ${c.id}`);
    ids.add(c.id);
  }
});

test('3. Unique patientIds and patientNames across all 100 cases', () => {
  const pids = new Set(ALL_CASES.map((c) => c.patientId));
  const names = new Set(ALL_CASES.map((c) => c.patientName));
  assert.equal(pids.size, 100);
  assert.equal(names.size, 100);
});

test('3b. Category quotas match PULMONOLOGY_CATEGORIES exactly (Batch 4 = 8/5/5/7/6)', () => {
  const counts: Record<string, number> = {};
  for (const c of ALL_CASES) counts[c.categoryId] = (counts[c.categoryId] || 0) + 1;
  for (const cat of PULMONOLOGY_CATEGORIES) {
    assert.equal(counts[cat.id] || 0, cat.quota, `Category ${cat.id} count mismatch`);
  }

  const b4Counts: Record<string, number> = {};
  for (const c of PULMONOLOGY_BATCH_4) b4Counts[c.categoryId] = (b4Counts[c.categoryId] || 0) + 1;
  assert.deepEqual(b4Counts, {
    tuberculosis: 8,
    bronchiectasis: 5,
    ild: 5,
    acute_rf: 7,
    other_pulm: 6,
  });
});

test('4. All mandatory fields present and non-empty', () => {
  for (const c of ALL_CASES) {
    assert.ok(c.categoryId.trim().length > 0, `${c.patientId} empty categoryId`);
    assert.ok(c.patientName.trim().length > 0, `${c.patientId} empty patientName`);
    assert.ok(c.age > 0 && c.age < 120, `${c.patientId} invalid age ${c.age}`);
    assert.ok(c.sex === 'male' || c.sex === 'female', `${c.patientId} invalid sex`);
    assert.ok(c.weightKg > 20 && c.weightKg < 250, `${c.patientId} invalid weightKg`);
    assert.ok(c.arrivalTime.trim().length > 0, `${c.patientId} empty arrivalTime`);
    assert.ok(c.answerKey.icd10.trim().length > 0, `${c.patientId} empty icd10`);
    assert.ok(c.medicalReferences.length > 0, `${c.patientId} empty medicalReferences`);
    assert.ok(Object.keys(c.labResults).length >= 1, `${c.patientId} no labResults`);
    assert.ok(Object.keys(c.instrumentalResults).length >= 1, `${c.patientId} no instrumentalResults`);

    for (const pair of [
      c.diseaseName,
      c.title,
      c.generalCondition,
      c.consciousness,
      c.chiefComplaint,
      c.initialSummary,
      c.ecgDescription,
      c.answerKey.primaryDiagnosis,
      c.answerKey.severity,
      c.answerKey.differentialExplanations,
      c.answerKey.explanation,
      c.referencePlan.monitoring,
      c.referencePlan.disposition,
      c.referencePlan.consultation,
      ...Object.values(c.patientFacts),
      ...Object.values(c.examFindings),
    ]) {
      assert.ok(pair.az.trim().length > 0, `${c.patientId} empty az text`);
      assert.ok(pair.tr.trim().length > 0, `${c.patientId} empty tr text`);
    }
  }
});

test('5. AZ/TR list translations non-empty and not accidentally identical', () => {
  const unexpectedIdentical: string[] = [];
  for (const c of ALL_CASES) {
    const listFields: Array<[string, { az: string[]; tr: string[] }]> = [
      ['answerKey.differentials', c.answerKey.differentials],
      ['answerKey.diagnosticCriteria', c.answerKey.diagnosticCriteria],
      ['answerKey.keyFindings', c.answerKey.keyFindings],
      ['referencePlan.immediateActions', c.referencePlan.immediateActions],
      ['referencePlan.medications', c.referencePlan.medications],
      ['referencePlan.interventions', c.referencePlan.interventions],
      ['referencePlan.furtherTests', c.referencePlan.furtherTests],
      ['referencePlan.contraindications', c.referencePlan.contraindications],
      ['referencePlan.criticalErrors', c.referencePlan.criticalErrors],
      ['evaluationCriteria', c.evaluationCriteria],
    ];
    for (const [field, lp] of listFields) {
      assert.ok(lp.az.length > 0, `${c.patientId} ${field} empty az`);
      assert.ok(lp.tr.length > 0, `${c.patientId} ${field} empty tr`);
      if (Number(c.patientId.slice(3)) >= 70) {
        assert.equal(lp.az.length, lp.tr.length, `${c.patientId} ${field} az/tr length mismatch`);
      }
      for (const s of lp.az) assert.ok(s.trim().length > 0, `${c.patientId} ${field} blank az item`);
      for (const s of lp.tr) assert.ok(s.trim().length > 0, `${c.patientId} ${field} blank tr item`);

      const key = `${c.patientId}:${field}`;
      if (JSON.stringify(lp.az) === JSON.stringify(lp.tr) && !INTERNATIONAL_IDENTICAL_LIST_ALLOWLIST.has(key)) {
        unexpectedIdentical.push(`${key}: ${JSON.stringify(lp.az)}`);
      }
    }
  }
  assert.deepEqual(unexpectedIdentical, []);
});

test('6. No Azerbaijani-specific characters (ə/Ə) in any TR field', () => {
  const leaks: string[] = [];
  for (const c of ALL_CASES) {
    collectTrAzCharLeaks(c, '', c.patientId, leaks);
  }
  assert.deepEqual(leaks, []);
});

test('7. essentialInstrumental is a subset of instrumentalResults (all 15 prior gaps fixed)', () => {
  const missing: string[] = [];
  for (const c of ALL_CASES) {
    for (const key of c.essentialInstrumental) {
      if (!c.instrumentalResults[key]) {
        missing.push(`${c.patientId}:${key}`);
      } else {
        assert.ok(c.instrumentalResults[key].summary.az.trim().length > 0, `${c.patientId}:${key} empty az summary`);
        assert.ok(c.instrumentalResults[key].summary.tr.trim().length > 0, `${c.patientId}:${key} empty tr summary`);
      }
    }
  }
  assert.deepEqual(missing, []);

  for (const { pid, key } of EXPECTED_MISSING_INST_FIXED) {
    const found = ALL_CASES.find((c) => c.patientId === pid);
    assert.ok(found, `Case ${pid} missing`);
    const entry = found.instrumentalResults[key];
    assert.ok(entry, `${pid} still missing instrumentalResults.${key}`);
    if (key === 'abg') {
      assert.ok(entry.summary.az.includes(String(found.abg.paco2)), `${pid} ABG summary does not match c.abg PaCO2`);
      assert.ok(entry.summary.az.includes(String(found.abg.pao2)), `${pid} ABG summary does not match c.abg PaO2`);
      assert.equal(entry.status, found.abg.status, `${pid} ABG status mismatch`);
    }
    if (key === 'spirometry' && found.spirometry) {
      assert.ok(
        entry.summary.az.includes(`${found.spirometry.fev1Pct}%`),
        `${pid} spirometry summary does not match c.spirometry FEV1`,
      );
      assert.ok(
        entry.summary.az.includes(`${found.spirometry.fev1FvcRatio}%`),
        `${pid} spirometry summary does not match c.spirometry ratio`,
      );
    }
  }
});

test('8. All labResults and essentialLabs IDs exist in PULM_LAB_CATALOG', () => {
  const validIds = new Set(PULM_LAB_CATALOG.map((item) => item.id));
  const invalid: string[] = [];
  for (const c of ALL_CASES) {
    for (const key of Object.keys(c.labResults)) {
      if (!validIds.has(key)) invalid.push(`${c.patientId}:labResults.${key}`);
    }
    for (const key of c.essentialLabs) {
      if (!validIds.has(key)) invalid.push(`${c.patientId}:essentialLabs.${key}`);
      assert.ok(c.labResults[key], `${c.patientId}: essentialLab ${key} missing from labResults`);
    }
  }
  assert.deepEqual(invalid, []);
});

test('8b. All instrumentalResults and essentialInstrumental IDs exist in PULM_INSTRUMENTAL_CATALOG', () => {
  const validInstIds = new Set(PULM_INSTRUMENTAL_CATALOG.map((item) => item.id));
  const invalid: string[] = [];
  for (const c of ALL_CASES) {
    for (const key of Object.keys(c.instrumentalResults)) {
      if (!validInstIds.has(key)) invalid.push(`${c.patientId}:instrumentalResults.${key}`);
    }
    for (const key of c.essentialInstrumental) {
      if (!validInstIds.has(key)) invalid.push(`${c.patientId}:essentialInstrumental.${key}`);
      assert.ok(c.instrumentalResults[key], `${c.patientId}: essentialInstrumental ${key} missing from instrumentalResults`);
    }
  }
  assert.deepEqual(invalid, []);
});

test('9. ABG internal physiological & acid-base consistency', () => {
  for (const c of ALL_CASES) {
    const { ph, paco2, pao2, hco3, sao2, fio2, status } = c.abg;
    assert.ok(ph >= 6.8 && ph <= 7.8, `${c.patientId} pH out of range: ${ph}`);
    assert.ok(paco2 >= 15 && paco2 <= 120, `${c.patientId} PaCO2 out of range: ${paco2}`);
    assert.ok(pao2 >= 20 && pao2 <= 600, `${c.patientId} PaO2 out of range: ${pao2}`);
    assert.ok(hco3 >= 5 && hco3 <= 50, `${c.patientId} HCO3 out of range: ${hco3}`);
    assert.ok(sao2 >= 40 && sao2 <= 100, `${c.patientId} SaO2 out of range: ${sao2}`);
    assert.ok(fio2 >= 0.21 && fio2 <= 1.0, `${c.patientId} FiO2 out of range: ${fio2}`);

    const calcPh = 6.1 + Math.log10(hco3 / (0.03 * paco2));
    assert.ok(
      Math.abs(ph - calcPh) <= 0.08,
      `${c.patientId} Henderson-Hasselbalch mismatch: pH=${ph}, calc=${calcPh.toFixed(2)}`,
    );
    assert.ok(
      Math.abs(sao2 - c.vitals.spo2) <= 6,
      `${c.patientId} SaO2 (${sao2}) diverges from SpO2 (${c.vitals.spo2})`,
    );
    const pao2Max = fio2 * 713 - paco2 / 0.8;
    assert.ok(
      pao2 <= pao2Max + 5,
      `${c.patientId} PaO2 (${pao2}) exceeds PAO2 (${pao2Max.toFixed(1)})`,
    );
    if (status === 'normal') {
      assert.ok(ph >= 7.35 && ph <= 7.45, `${c.patientId} marked normal ABG with pH=${ph}`);
      assert.ok(pao2 >= 75, `${c.patientId} marked normal ABG with PaO2=${pao2}`);
    }
  }
});

test('10. Vitals physiological consistency', () => {
  for (const c of ALL_CASES) {
    const { bpSys, bpDia, hr, rr, spo2, temp } = c.vitals;
    assert.ok(bpSys > bpDia, `${c.patientId} bpSys <= bpDia`);
    assert.ok(bpSys >= 50 && bpSys <= 260, `${c.patientId} invalid bpSys ${bpSys}`);
    assert.ok(bpDia >= 30 && bpDia <= 160, `${c.patientId} invalid bpDia ${bpDia}`);
    assert.ok(hr >= 30 && hr <= 220, `${c.patientId} invalid hr ${hr}`);
    assert.ok(rr >= 6 && rr <= 60, `${c.patientId} invalid rr ${rr}`);
    assert.ok(spo2 >= 40 && spo2 <= 100, `${c.patientId} invalid spo2 ${spo2}`);
    assert.ok(temp >= 34 && temp <= 42.5, `${c.patientId} invalid temp ${temp}`);
  }
});

test('11. CXR, auscultation, and diagnosis side consistency', () => {
  for (const c of ALL_CASES) {
    const dx = c.answerKey.primaryDiagnosis.az.toLowerCase();
    if (c.cxrPattern.endsWith('_r')) {
      assert.ok(!(/\bsol\b/.test(dx) && !/\bsağ\b/.test(dx)), `${c.patientId} right CXR vs left dx`);
    }
    if (c.cxrPattern.endsWith('_l')) {
      assert.ok(!(/\bsağ\b/.test(dx) && !/\bsol\b/.test(dx)), `${c.patientId} left CXR vs right dx`);
    }
  }
});

test('12. Spirometry internal consistency (preserving PM-007 CVA clinical nuance)', () => {
  for (const c of ALL_CASES) {
    if (!c.spirometry) continue;
    const sp = c.spirometry;
    assert.ok(sp.fev1Pct >= 10 && sp.fev1Pct <= 140, `${c.patientId} fev1Pct out of range`);
    assert.ok(sp.fvcPct >= 15 && sp.fvcPct <= 140, `${c.patientId} fvcPct out of range`);
    assert.ok(sp.fev1FvcRatio >= 20 && sp.fev1FvcRatio <= 100, `${c.patientId} ratio out of range`);

    if (sp.pattern === 'obstructive' || sp.pattern === 'reversible_obstructive') {
      const isDocumentedCvaException =
        c.patientId === 'PM-007' &&
        sp.fev1FvcRatio === 75 &&
        (sp.bdReversibilityPct ?? 0) >= 12;
      assert.ok(
        sp.fev1FvcRatio < 70 || isDocumentedCvaException,
        `${c.patientId} obstructive spirometry has unexpected ratio ${sp.fev1FvcRatio}`,
      );
    }
  }
  const pm007 = ALL_CASES.find((c) => c.patientId === 'PM-007');
  assert.equal(pm007?.spirometry?.fev1FvcRatio, 75, 'PM-007 CVA fev1FvcRatio must remain 75');
});

test('13. Hidden primary diagnosis is not leaked verbatim in title or chiefComplaint', () => {
  for (const c of ALL_CASES) {
    const dxAz = c.answerKey.primaryDiagnosis.az.toLowerCase();
    const dxTr = c.answerKey.primaryDiagnosis.tr.toLowerCase();
    assert.ok(!c.chiefComplaint.az.toLowerCase().includes(dxAz), `${c.patientId} leaks AZ dx in chiefComplaint`);
    assert.ok(!c.title.az.toLowerCase().includes(dxAz), `${c.patientId} leaks AZ dx in title`);
    assert.ok(!c.chiefComplaint.tr.toLowerCase().includes(dxTr), `${c.patientId} leaks TR dx in chiefComplaint`);
    assert.ok(!c.title.tr.toLowerCase().includes(dxTr), `${c.patientId} leaks TR dx in title`);
  }
});

test('14. Neutral fallback wording used for omitted history/exam fields', () => {
  for (const c of ALL_CASES) {
    assert.notEqual(c.patientFacts.surgical.az, 'Keçirilmiş cərrahi əməliyyat qeyd edilmir.');
    assert.notEqual(c.patientFacts.allergies.az, 'Məlum dərman allergiyası yoxdur.');
    assert.notEqual(c.examFindings.tactile_fremitus.az, 'Səs titrəməsi simmetrik və normadır.');
    assert.notEqual(c.examFindings.trachea_mediastinum.az, 'Traxeya orta xətdədir.');
    assert.notEqual(c.examFindings.heart_jvp.az, 'Ürək tonları ritmikdir, boyun venaları şişkin deyil.');
    assert.notEqual(c.examFindings.extremities_dvt.az, 'Baldır ödemi və ya Homan əlaməti yoxdur.');
  }
});

console.log(`\nALL ${passed} PULMONOLOGY DATABASE TESTS PASSED (${ALL_CASES.length} cases verified).`);
