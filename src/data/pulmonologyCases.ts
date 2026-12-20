import { PULMONOLOGY_BATCH_1 } from './pulmonologyBatch1_AsthmaCopd';
import { PULMONOLOGY_BATCH_2 } from './pulmonologyBatch2_PnaPe';
import { PULMONOLOGY_BATCH_3 } from './pulmonologyBatch3_PleuralPtxCa';
import { PULMONOLOGY_BATCH_4 } from './pulmonologyBatch4_TbBronchiectasisIldAcuteRfOther';
import {
  PULM_INSTRUMENTAL_CATALOG,
  PULM_LAB_CATALOG,
  PULMONOLOGY_CATEGORIES,
  type PulmonologyCase,
  type PulmonologyCategory,
} from './pulmonologyCategories';

function deepClone<T>(value: T): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => deepClone(item)) as unknown as T;
  }
  const cloned: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    cloned[key] = deepClone(entry);
  }
  return cloned as T;
}

function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (!Object.isFrozen(value)) {
    Object.freeze(value);
  }
  const entries = Array.isArray(value)
    ? value
    : Object.values(value as Record<string, unknown>);
  for (const entry of entries) {
    deepFreeze(entry);
  }
  return value;
}

export function parsePulmonologyPatientNumber(patientId: string): number {
  const match = /^PM-(\d+)$/.exec(patientId.trim());
  return match ? Number.parseInt(match[1], 10) : Number.NaN;
}

function buildUnifiedPulmonologyCases(): readonly PulmonologyCase[] {
  const rawCombined: PulmonologyCase[] = [
    ...PULMONOLOGY_BATCH_1,
    ...PULMONOLOGY_BATCH_2,
    ...PULMONOLOGY_BATCH_3,
    ...PULMONOLOGY_BATCH_4,
  ];

  const seenIds = new Set<string>();
  const seenPatientIds = new Set<string>();
  const uniqueClones: PulmonologyCase[] = [];

  for (const item of rawCombined) {
    if (seenIds.has(item.id)) {
      throw new Error(`Duplicate pulmonology case id detected: ${item.id}`);
    }
    if (seenPatientIds.has(item.patientId)) {
      throw new Error(`Duplicate pulmonology patientId detected: ${item.patientId}`);
    }
    const num = parsePulmonologyPatientNumber(item.patientId);
    if (!Number.isFinite(num)) {
      throw new Error(`Invalid pulmonology patientId format: ${item.patientId}`);
    }
    seenIds.add(item.id);
    seenPatientIds.add(item.patientId);
    uniqueClones.push(deepClone(item));
  }

  uniqueClones.sort(
    (a, b) => parsePulmonologyPatientNumber(a.patientId) - parsePulmonologyPatientNumber(b.patientId),
  );

  return deepFreeze(uniqueClones);
}

/**
 * Immutable unified database of all 100 pulmonology clinical cases (PM-001 through PM-100).
 * Every entry is deep-cloned from the source batch arrays and deep-frozen so mutations
 * can never affect either this export or the underlying batch modules.
 */
export const PULMONOLOGY_CASES: readonly PulmonologyCase[] = buildUnifiedPulmonologyCases();

/**
 * Returns a fresh mutable deep clone of all 100 pulmonology cases.
 */
export function getPulmonologyCases(): PulmonologyCase[] {
  return deepClone(PULMONOLOGY_CASES as PulmonologyCase[]);
}

/**
 * Finds a single case by its unique slug `id` (returns a cloned copy or null).
 */
export function getPulmonologyCaseById(id: string): PulmonologyCase | null {
  const found = PULMONOLOGY_CASES.find((c) => c.id === id);
  return found ? deepClone(found) : null;
}

/**
 * Finds a single case by its `patientId` (e.g. 'PM-001' .. 'PM-100').
 */
export function getPulmonologyCaseByPatientId(patientId: string): PulmonologyCase | null {
  const normalized = patientId.trim().toUpperCase();
  const found = PULMONOLOGY_CASES.find((c) => c.patientId.toUpperCase() === normalized);
  return found ? deepClone(found) : null;
}

/**
 * Computes case counts per category aligned with `PULMONOLOGY_CATEGORIES`.
 */
export function getPulmonologyCategoryCounts(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const cat of PULMONOLOGY_CATEGORIES) {
    counts[cat.id] = 0;
  }
  for (const c of PULMONOLOGY_CASES) {
    counts[c.categoryId] = (counts[c.categoryId] || 0) + 1;
  }
  return counts;
}

export {
  PULMONOLOGY_CATEGORIES,
  PULM_LAB_CATALOG,
  PULM_INSTRUMENTAL_CATALOG,
  type PulmonologyCase,
  type PulmonologyCategory,
};
