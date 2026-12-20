import assert from 'node:assert/strict';
import { PULMONOLOGY_BATCH_1 } from '../src/data/pulmonologyBatch1_AsthmaCopd';
import {
  PULMONOLOGY_CASES,
  PULMONOLOGY_CATEGORIES,
  getPulmonologyCaseById,
  getPulmonologyCaseByPatientId,
  getPulmonologyCases,
  getPulmonologyCategoryCounts,
} from '../src/data/pulmonologyCases';
import {
  PULMONOLOGY_RANGE_PRESETS,
  PULMONOLOGY_STORAGE_KEYS,
  createDefaultPulmonologyProgress,
  filterPulmonologyByCategory,
  filterPulmonologyByDifficulty,
  filterPulmonologyCases,
  filterPulmonologyEmergency,
  filterPulmonologyUncompleted,
  getAllActivePulmonologyCases,
  getPulmonologyCategoryLabel,
  getPulmonologyDifficultyLabel,
  loadPulmonologyProgress,
  markPulmonologyCaseCompleted,
  markPulmonologyCaseUnresolved,
  pickNextPulmonologyCase,
  resetPulmonologyProgress,
  resetPulmonologySession,
  selectPulmonologyByRange,
  selectPulmonologyByRangePreset,
  selectRandomPulmonologyCases,
  startPulmonologySession,
  updatePulmonologyFilters,
  type StorageLike,
} from '../src/data/pulmonologySelection';
import { STORAGE_KEYS as CARDIO_STORAGE_KEYS } from '../src/utils/cardioCaseDb';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & { dump(): Record<string, string> } {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

test('1. Unified database contains exact 100 pulmonology cases and is immutable', () => {
  assert.equal(PULMONOLOGY_CASES.length, 100);
  assert.equal(getAllActivePulmonologyCases().length, 100);
  assert.equal(Object.isFrozen(PULMONOLOGY_CASES), true);
  assert.equal(Object.isFrozen(PULMONOLOGY_CASES[0]), true);
  assert.equal(Object.isFrozen(PULMONOLOGY_CASES[0].title), true);

  const mutableCopy = getPulmonologyCases();
  const originalTitle = PULMONOLOGY_BATCH_1[0].title.az;
  mutableCopy[0].title.az = 'MUTATED_TEST_TITLE';
  mutableCopy.pop();

  assert.equal(PULMONOLOGY_CASES.length, 100);
  assert.equal(PULMONOLOGY_CASES[0].title.az, originalTitle);
  assert.equal(PULMONOLOGY_BATCH_1[0].title.az, originalTitle);
});

test('2. PM-001 through PM-100 IDs are complete, ordered, and unique', () => {
  const expectedPids = Array.from({ length: 100 }, (_, i) => `PM-${String(i + 1).padStart(3, '0')}`);
  assert.deepEqual(
    PULMONOLOGY_CASES.map((c) => c.patientId),
    expectedPids,
  );
  const uniqueIds = new Set(PULMONOLOGY_CASES.map((c) => c.id));
  assert.equal(uniqueIds.size, 100);

  const byId = getPulmonologyCaseById(PULMONOLOGY_CASES[0].id);
  const byPid = getPulmonologyCaseByPatientId('pm-001');
  assert.ok(byId && byPid);
  assert.equal(byId.patientId, 'PM-001');
  assert.equal(byPid.id, PULMONOLOGY_CASES[0].id);
});

test('3. All patientIds are unique across unified database', () => {
  const uniquePids = new Set(PULMONOLOGY_CASES.map((c) => c.patientId));
  assert.equal(uniquePids.size, 100);
});

test('4. Category counts match PULMONOLOGY_CATEGORIES quotas exactly', () => {
  const counts = getPulmonologyCategoryCounts();
  let sum = 0;
  for (const cat of PULMONOLOGY_CATEGORIES) {
    assert.equal(counts[cat.id], cat.quota, `Mismatch for category ${cat.id}`);
    sum += counts[cat.id];
  }
  assert.equal(sum, 100);
});

test('5. Custom inclusive ranges return exact expected cases (20-50 => 31 cases)', () => {
  const r20to50 = selectPulmonologyByRange(PULMONOLOGY_CASES, 20, 50);
  assert.equal(r20to50.actualCount, 31);
  assert.equal(r20to50.requestedCount, 31);
  assert.equal(r20to50.cases[0].patientId, 'PM-020');
  assert.equal(r20to50.cases[r20to50.cases.length - 1].patientId, 'PM-050');
  assert.equal(r20to50.warning, undefined);

  const invalidOrder = selectPulmonologyByRange(PULMONOLOGY_CASES, 50, 20);
  assert.equal(invalidOrder.actualCount, 0);
  assert.equal(invalidOrder.warning, 'invalid_order');

  const outOfRange = selectPulmonologyByRange(PULMONOLOGY_CASES, 101, 120);
  assert.equal(outOfRange.actualCount, 0);
  assert.equal(outOfRange.warning, 'out_of_bounds');

  const partial = selectPulmonologyByRange(PULMONOLOGY_CASES, 95, 110);
  assert.equal(partial.actualCount, 6);
  assert.equal(partial.requestedCount, 16);
  assert.equal(partial.warning, 'shortage');
});

test('6. Range presets 1-20, 21-50, 51-75, 76-100 are non-overlapping and partition all 100 cases', () => {
  const seen = new Set<string>();
  const expectedCounts: Record<string, number> = {
    '1-20': 20,
    '21-50': 30,
    '51-75': 25,
    '76-100': 25,
  };

  for (const preset of PULMONOLOGY_RANGE_PRESETS) {
    const res = selectPulmonologyByRangePreset(PULMONOLOGY_CASES, preset.id);
    assert.equal(res.actualCount, expectedCounts[preset.id]);
    for (const c of res.cases) {
      assert.ok(!seen.has(c.patientId), `Overlap detected on ${c.patientId}`);
      seen.add(c.patientId);
    }
  }
  assert.equal(seen.size, 100);
});

test('7. Deterministic seeded random 10/20/30 selections have zero duplicates and handle shortage cleanly', () => {
  const r10a = selectRandomPulmonologyCases(PULMONOLOGY_CASES, { count: 10, seed: 'medsim-seed-1' });
  const r10b = selectRandomPulmonologyCases(PULMONOLOGY_CASES, { count: 10, seed: 'medsim-seed-1' });
  assert.equal(r10a.selectedCount, 10);
  assert.equal(r10a.availableCount, 100);
  assert.equal(r10a.shortage, false);
  assert.deepEqual(r10a.caseIds, r10b.caseIds);
  assert.equal(new Set(r10a.caseIds).size, 10);

  const r20 = selectRandomPulmonologyCases(PULMONOLOGY_CASES, { count: 20, seed: 2026 });
  assert.equal(r20.selectedCount, 20);
  assert.equal(new Set(r20.caseIds).size, 20);

  const r30 = selectRandomPulmonologyCases(PULMONOLOGY_CASES, { count: 30, seed: 42 });
  assert.equal(r30.selectedCount, 30);
  assert.equal(new Set(r30.caseIds).size, 30);

  // Shortage check: ILD only has 5 cases, requesting 10 must return 5 with no fake entries
  const rShort = selectRandomPulmonologyCases(PULMONOLOGY_CASES, {
    count: 10,
    filters: { categoryId: 'ild' },
    seed: 'shortage-check',
  });
  assert.equal(rShort.requestedCount, 10);
  assert.equal(rShort.availableCount, 5);
  assert.equal(rShort.selectedCount, 5);
  assert.equal(rShort.shortage, true);
  assert.equal(rShort.exhausted, true);
});

test('8. No duplicate cases are drawn within the same session', () => {
  const firstBatch = selectRandomPulmonologyCases(PULMONOLOGY_CASES, {
    count: 30,
    seed: 'sess-a',
  });
  const secondBatch = selectRandomPulmonologyCases(PULMONOLOGY_CASES, {
    count: 30,
    sessionSeenIds: firstBatch.nextSessionSeenIds,
    seed: 'sess-b',
  });
  const thirdBatch = selectRandomPulmonologyCases(PULMONOLOGY_CASES, {
    count: 30,
    sessionSeenIds: secondBatch.nextSessionSeenIds,
    seed: 'sess-c',
  });
  const fourthBatch = selectRandomPulmonologyCases(PULMONOLOGY_CASES, {
    count: 30,
    sessionSeenIds: thirdBatch.nextSessionSeenIds,
    seed: 'sess-d',
  });

  assert.equal(firstBatch.selectedCount, 30);
  assert.equal(secondBatch.selectedCount, 30);
  assert.equal(thirdBatch.selectedCount, 30);
  assert.equal(fourthBatch.selectedCount, 10);
  assert.equal(fourthBatch.availableCount, 10);
  assert.equal(fourthBatch.shortage, true);

  const combined = [
    ...firstBatch.caseIds,
    ...secondBatch.caseIds,
    ...thirdBatch.caseIds,
    ...fourthBatch.caseIds,
  ];
  assert.equal(combined.length, 100);
  assert.equal(new Set(combined).size, 100);

  const exhausted = pickNextPulmonologyCase(PULMONOLOGY_CASES, {
    sessionSeenIds: fourthBatch.nextSessionSeenIds,
    seed: 'exhausted',
  });
  assert.equal(exhausted.selected, null);
  assert.equal(exhausted.availableCount, 0);
  assert.equal(exhausted.exhausted, true);
});

test('9. Resetting session makes all cases selectable again while keeping completed/filter state', () => {
  const storage = createMemoryStorage();
  let progress = createDefaultPulmonologyProgress();
  progress = updatePulmonologyFilters(
    progress,
    { selectedCategory: 'tuberculosis', selectedDifficulty: 'all', selectedRange: 'all' },
    storage,
  );
  progress = markPulmonologyCaseCompleted(progress, 'pm-070-tb-active-typical', 92, storage);

  const started = startPulmonologySession(PULMONOLOGY_CASES, progress, {
    count: 8,
    seed: 'tb-session',
    storage,
  });
  assert.equal(started.result.selectedCount, 8);
  assert.equal(started.progress.sessionSeenIds.length, 8);

  const afterExhaust = selectRandomPulmonologyCases(PULMONOLOGY_CASES, {
    count: 1,
    filters: { categoryId: 'tuberculosis' },
    sessionSeenIds: started.progress.sessionSeenIds,
    seed: 'tb-empty',
  });
  assert.equal(afterExhaust.selectedCount, 0);
  assert.equal(afterExhaust.exhausted, true);

  const reset = resetPulmonologySession(started.progress, storage);
  assert.equal(reset.sessionSeenIds.length, 0);
  assert.equal(reset.currentSession, null);
  assert.deepEqual(reset.completedCases, ['pm-070-tb-active-typical']);
  assert.equal(reset.selectedCategory, 'tuberculosis');

  const reloaded = loadPulmonologyProgress(storage);
  const redraw = selectRandomPulmonologyCases(PULMONOLOGY_CASES, {
    count: 8,
    filters: { categoryId: reloaded.selectedCategory },
    sessionSeenIds: reloaded.sessionSeenIds,
    seed: 'tb-redraw',
  });
  assert.equal(redraw.selectedCount, 8);
});

test('10. Category, difficulty, emergency, range, and uncompleted filters compose accurately and language-independently', () => {
  const tbOnly = filterPulmonologyByCategory(PULMONOLOGY_CASES, 'tuberculosis');
  assert.equal(tbOnly.length, 8);

  const experts = filterPulmonologyByDifficulty(PULMONOLOGY_CASES, 'expert');
  assert.equal(experts.length, 22);

  const emergencies = filterPulmonologyEmergency(PULMONOLOGY_CASES, true);
  assert.equal(emergencies.length, 53);

  const combined = filterPulmonologyCases(PULMONOLOGY_CASES, {
    categoryId: 'acute_rf',
    difficulty: 'expert',
    emergencyOnly: true,
  });
  assert.ok(combined.length > 0);
  for (const c of combined) {
    assert.equal(c.categoryId, 'acute_rf');
    assert.equal(c.difficulty, 'expert');
    assert.equal(c.isEmergency, true);
  }

  const completed = [combined[0].id];
  const uncompleted = filterPulmonologyUncompleted(combined, completed);
  assert.equal(uncompleted.length, combined.length - 1);

  // Verify existing i18n labels resolve for both AZ and TR without modifying translations
  assert.ok(getPulmonologyCategoryLabel('tuberculosis', 'az').length > 0);
  assert.ok(getPulmonologyCategoryLabel('tuberculosis', 'tr').length > 0);
  assert.notEqual(
    getPulmonologyCategoryLabel('tuberculosis', 'az'),
    getPulmonologyCategoryLabel('tuberculosis', 'tr'),
  );
  assert.equal(getPulmonologyDifficultyLabel('beginner', 'az'), 'Başlanğıc');
  assert.equal(getPulmonologyDifficultyLabel('beginner', 'tr'), 'Başlangıç');
});

test('11. Pulmonology progress persists across reloads using dedicated keys', () => {
  const storage = createMemoryStorage();
  let state = createDefaultPulmonologyProgress();
  state = updatePulmonologyFilters(
    state,
    {
      selectedCategory: 'pe',
      selectedDifficulty: 'advanced',
      selectedRange: 'custom',
      customRange: { start: 20, end: 50 },
    },
    storage,
  );
  state = markPulmonologyCaseCompleted(state, 'pm-037-pe-massive', 88, storage, '2026-12-20T06:00:00Z');
  state = markPulmonologyCaseUnresolved(state, 'pm-038-pe-submassive', storage);
  const started = startPulmonologySession(PULMONOLOGY_CASES, state, {
    count: 2,
    filters: { categoryId: 'pe' },
    seed: 'persist-test',
    storage,
  });

  const reloaded = loadPulmonologyProgress(storage);
  assert.deepEqual(reloaded.completedCases, ['pm-037-pe-massive']);
  assert.deepEqual(reloaded.unresolvedCases, ['pm-038-pe-submassive']);
  assert.equal(reloaded.selectedCategory, 'pe');
  assert.equal(reloaded.selectedDifficulty, 'advanced');
  assert.equal(reloaded.selectedRange, 'custom');
  assert.deepEqual(reloaded.customRange, { start: 20, end: 50 });
  assert.deepEqual(reloaded.sessionSeenIds, started.result.caseIds);
  assert.ok(reloaded.currentSession);
  assert.deepEqual(reloaded.currentSession.caseIds, started.result.caseIds);
  assert.equal(reloaded.completionScores['pm-037-pe-massive']?.bestScore, 88);
});

test('12. Zero collision or interference with cardiology localStorage keys', () => {
  const cardioKeys = new Set<string>([
    ...Object.values(CARDIO_STORAGE_KEYS),
    'medsim_cardio_session',
  ]);
  for (const pulmKey of Object.values(PULMONOLOGY_STORAGE_KEYS)) {
    assert.ok(!cardioKeys.has(pulmKey), `Storage key collision: ${pulmKey}`);
    assert.ok(pulmKey.startsWith('medsim_pulm_'), `Expected medsim_pulm_ prefix: ${pulmKey}`);
  }

  const sentinelCardioProgress = JSON.stringify({ completed: { 'cardio-1': { bestScore: 95 } }, recentIds: ['cardio-1'] });
  const sentinelCardioSession = JSON.stringify({ seen: ['cardio-1'] });
  const storage = createMemoryStorage({
    [CARDIO_STORAGE_KEYS.progress]: sentinelCardioProgress,
    medsim_cardio_session: sentinelCardioSession,
  });

  let state = loadPulmonologyProgress(storage);
  state = markPulmonologyCaseCompleted(state, 'pm-001-asthma-mild', 90, storage);
  state = updatePulmonologyFilters(state, { selectedCategory: 'asthma' }, storage);
  resetPulmonologyProgress(storage);

  const dump = storage.dump();
  assert.equal(dump[CARDIO_STORAGE_KEYS.progress], sentinelCardioProgress);
  assert.equal(dump.medsim_cardio_session, sentinelCardioSession);
  assert.equal(dump[PULMONOLOGY_STORAGE_KEYS.progress], undefined);
  assert.equal(dump[PULMONOLOGY_STORAGE_KEYS.filters], undefined);
  assert.equal(dump[PULMONOLOGY_STORAGE_KEYS.session], undefined);
});

console.log(`\nALL ${passed} PULMONOLOGY PHASE 3 SELECTION & PERSISTENCE TESTS PASSED.`);
