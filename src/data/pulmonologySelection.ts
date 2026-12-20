import { translations } from '../i18n/translations';
import type { Difficulty, Language } from '../types/medsim';
import {
  PULMONOLOGY_CASES,
  PULMONOLOGY_CATEGORIES,
  getPulmonologyCases,
  parsePulmonologyPatientNumber,
  type PulmonologyCase,
} from './pulmonologyCases';

export const PULMONOLOGY_STORAGE_KEYS = {
  progress: 'medsim_pulm_progress',
  filters: 'medsim_pulm_filters',
  session: 'medsim_pulm_session',
} as const;

export type PulmonologyRangePresetId =
  | 'all'
  | '1-20'
  | '21-50'
  | '51-75'
  | '76-100'
  | 'custom';

export interface PulmonologyRangePreset {
  id: Exclude<PulmonologyRangePresetId, 'all' | 'custom'>;
  start: number;
  end: number;
}

export const PULMONOLOGY_RANGE_PRESETS: readonly PulmonologyRangePreset[] = Object.freeze([
  Object.freeze({ id: '1-20', start: 1, end: 20 }),
  Object.freeze({ id: '21-50', start: 21, end: 50 }),
  Object.freeze({ id: '51-75', start: 51, end: 75 }),
  Object.freeze({ id: '76-100', start: 76, end: 100 }),
]);

export const PULMONOLOGY_RANDOM_PRESETS = Object.freeze([10, 20, 30] as const);

export interface PulmonologyCustomRange {
  start: number;
  end: number;
}

export interface PulmonologyCaseScoreRecord {
  caseId: string;
  attempts: number;
  bestScore: number;
  lastScore: number;
  lastCompletedAt: string;
}

export interface PulmonologySessionState {
  sessionId: string;
  caseIds: string[];
  currentIndex: number;
  requestedCount: number;
  availableCount: number;
  createdAt: string;
  seed?: number | string;
}

export interface PulmonologyProgressState {
  completedCases: string[];
  unresolvedCases: string[];
  sessionSeenIds: string[];
  currentSession: PulmonologySessionState | null;
  selectedCategory: string;
  selectedDifficulty: Difficulty | 'all';
  selectedRange: PulmonologyRangePresetId;
  customRange: PulmonologyCustomRange | null;
  emergencyOnly: boolean;
  unsolvedOnly: boolean;
  completionScores: Record<string, PulmonologyCaseScoreRecord>;
}

export interface PulmonologySelectionFilters {
  categoryId?: string;
  difficulty?: Difficulty | 'all';
  emergencyOnly?: boolean;
  unsolvedOnly?: boolean;
  rangePreset?: PulmonologyRangePresetId;
  customRange?: PulmonologyCustomRange | null;
}

export interface PulmonologyRangeResult {
  cases: PulmonologyCase[];
  requestedCount: number;
  actualCount: number;
  effectiveStart: number;
  effectiveEnd: number;
  warning?: 'invalid_order' | 'out_of_bounds' | 'shortage';
}

export interface PulmonologyRandomResult {
  cases: PulmonologyCase[];
  caseIds: string[];
  requestedCount: number;
  selectedCount: number;
  availableCount: number;
  totalMatchingCount: number;
  shortage: boolean;
  exhausted: boolean;
  nextSessionSeenIds: string[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createDefaultPulmonologyProgress(): PulmonologyProgressState {
  return {
    completedCases: [],
    unresolvedCases: [],
    sessionSeenIds: [],
    currentSession: null,
    selectedCategory: 'all',
    selectedDifficulty: 'all',
    selectedRange: 'all',
    customRange: null,
    emergencyOnly: false,
    unsolvedOnly: false,
    completionScores: {},
  };
}

/**
 * Deterministic PRNG (Mulberry32) supporting numeric or string seeds.
 */
export function createSeededRng(seed: number | string): () => number {
  let state: number;
  if (typeof seed === 'string') {
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    state = hash >>> 0;
  } else {
    state = (Number.isFinite(seed) ? Math.floor(seed) : 0) >>> 0;
  }

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }
  return window.localStorage;
}

function readJson<T>(key: string, fallback: T, storage?: StorageLike | null): T {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return fallback;
  try {
    const raw = target.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T, storage?: StorageLike | null): void {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return;
  try {
    target.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or serialization errors safely
  }
}

function uniqueStrings(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    if (typeof item === 'string' && item.trim() && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function cloneCaseArray(cases: readonly PulmonologyCase[]): PulmonologyCase[] {
  return cases.map((c) => c);
}

/**
 * Returns all active pulmonology cases (deep-cloned copy from the unified 100-case database).
 */
export function getAllActivePulmonologyCases(
  source: readonly PulmonologyCase[] = PULMONOLOGY_CASES,
): PulmonologyCase[] {
  if (source === PULMONOLOGY_CASES) {
    return getPulmonologyCases();
  }
  return cloneCaseArray(source);
}

export function filterPulmonologyByCategory(
  cases: readonly PulmonologyCase[],
  categoryId: string,
): PulmonologyCase[] {
  if (!categoryId || categoryId === 'all') {
    return cloneCaseArray(cases);
  }
  return cases.filter((c) => c.categoryId === categoryId);
}

export function filterPulmonologyByDifficulty(
  cases: readonly PulmonologyCase[],
  difficulty: Difficulty | 'all',
): PulmonologyCase[] {
  if (!difficulty || difficulty === 'all') {
    return cloneCaseArray(cases);
  }
  return cases.filter((c) => c.difficulty === difficulty);
}

export function filterPulmonologyEmergency(
  cases: readonly PulmonologyCase[],
  emergencyOnly: boolean = true,
): PulmonologyCase[] {
  if (!emergencyOnly) {
    return cloneCaseArray(cases);
  }
  return cases.filter((c) => c.isEmergency);
}

export function filterPulmonologyUncompleted(
  cases: readonly PulmonologyCase[],
  completedCases: Iterable<string>,
): PulmonologyCase[] {
  const completedSet = completedCases instanceof Set ? completedCases : new Set(completedCases);
  return cases.filter((c) => !completedSet.has(c.id));
}

/**
 * Selects cases whose numeric `patientId` (PM-XXX) falls within `[startInclusive, endInclusive]`.
 * Example: start = 20, end = 50 returns PM-020 through PM-050 inclusive (31 cases).
 */
export function selectPulmonologyByRange(
  cases: readonly PulmonologyCase[],
  startInclusive: number,
  endInclusive: number,
): PulmonologyRangeResult {
  const rawStart = Math.floor(Number(startInclusive));
  const rawEnd = Math.floor(Number(endInclusive));

  if (!cases.length || !Number.isFinite(rawStart) || !Number.isFinite(rawEnd)) {
    return {
      cases: [],
      requestedCount: 0,
      actualCount: 0,
      effectiveStart: 0,
      effectiveEnd: 0,
      warning: 'out_of_bounds',
    };
  }

  if (rawStart > rawEnd) {
    return {
      cases: [],
      requestedCount: 0,
      actualCount: 0,
      effectiveStart: rawStart,
      effectiveEnd: rawEnd,
      warning: 'invalid_order',
    };
  }

  const requestedCount = rawEnd - rawStart + 1;
  const maxNumber = cases.reduce((max, c) => {
    const n = parsePulmonologyPatientNumber(c.patientId);
    return Number.isFinite(n) ? Math.max(max, n) : max;
  }, 0);

  if (rawEnd < 1 || rawStart > maxNumber) {
    return {
      cases: [],
      requestedCount,
      actualCount: 0,
      effectiveStart: rawStart,
      effectiveEnd: rawEnd,
      warning: 'out_of_bounds',
    };
  }

  const effectiveStart = Math.max(1, rawStart);
  const effectiveEnd = Math.min(maxNumber, rawEnd);

  const selected = cases.filter((c) => {
    const num = parsePulmonologyPatientNumber(c.patientId);
    return Number.isFinite(num) && num >= effectiveStart && num <= effectiveEnd;
  });

  return {
    cases: selected,
    requestedCount,
    actualCount: selected.length,
    effectiveStart,
    effectiveEnd,
    ...(selected.length < requestedCount ? { warning: 'shortage' as const } : {}),
  };
}

export function selectPulmonologyByRangePreset(
  cases: readonly PulmonologyCase[],
  preset: PulmonologyRangePresetId,
  customRange?: PulmonologyCustomRange | null,
): PulmonologyRangeResult {
  if (preset === 'all') {
    const maxNum = cases.reduce((max, c) => {
      const n = parsePulmonologyPatientNumber(c.patientId);
      return Number.isFinite(n) ? Math.max(max, n) : max;
    }, 0);
    return {
      cases: cloneCaseArray(cases),
      requestedCount: cases.length,
      actualCount: cases.length,
      effectiveStart: cases.length ? 1 : 0,
      effectiveEnd: maxNum,
    };
  }

  if (preset === 'custom') {
    if (!customRange) {
      return {
        cases: [],
        requestedCount: 0,
        actualCount: 0,
        effectiveStart: 0,
        effectiveEnd: 0,
        warning: 'out_of_bounds',
      };
    }
    return selectPulmonologyByRange(cases, customRange.start, customRange.end);
  }

  const found = PULMONOLOGY_RANGE_PRESETS.find((p) => p.id === preset);
  if (!found) {
    return {
      cases: [],
      requestedCount: 0,
      actualCount: 0,
      effectiveStart: 0,
      effectiveEnd: 0,
      warning: 'out_of_bounds',
    };
  }
  return selectPulmonologyByRange(cases, found.start, found.end);
}

/**
 * Composes category, difficulty, emergency, range, and uncompleted filters.
 * Completely independent of UI language selection (AZ/TR returns identical IDs).
 */
export function filterPulmonologyCases(
  cases: readonly PulmonologyCase[],
  filters: PulmonologySelectionFilters = {},
  completedCases: Iterable<string> = [],
): PulmonologyCase[] {
  let pool: PulmonologyCase[] = cloneCaseArray(cases);

  if (filters.rangePreset && filters.rangePreset !== 'all') {
    pool = selectPulmonologyByRangePreset(pool, filters.rangePreset, filters.customRange).cases;
  } else if (!filters.rangePreset && filters.customRange) {
    pool = selectPulmonologyByRange(pool, filters.customRange.start, filters.customRange.end).cases;
  }

  if (filters.categoryId && filters.categoryId !== 'all') {
    pool = filterPulmonologyByCategory(pool, filters.categoryId);
  }

  if (filters.difficulty && filters.difficulty !== 'all') {
    pool = filterPulmonologyByDifficulty(pool, filters.difficulty);
  }

  if (filters.emergencyOnly) {
    pool = filterPulmonologyEmergency(pool, true);
  }

  if (filters.unsolvedOnly) {
    pool = filterPulmonologyUncompleted(pool, completedCases);
  }

  return pool;
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Randomly selects unique pulmonology cases from the active filtered pool without repeating
 * any case already in `sessionSeenIds`. Never fabricates placeholder cases when the pool is
 * smaller than `count`; always reports both `selectedCount` and `availableCount`.
 */
export function selectRandomPulmonologyCases(
  cases: readonly PulmonologyCase[],
  options: {
    count: number;
    filters?: PulmonologySelectionFilters;
    completedCases?: Iterable<string>;
    sessionSeenIds?: Iterable<string>;
    excludeCompleted?: boolean;
    seed?: number | string;
    rng?: () => number;
  },
): PulmonologyRandomResult {
  const requestedCount = Number.isFinite(options.count) ? Math.max(0, Math.floor(options.count)) : 0;
  const completedSet = options.completedCases instanceof Set
    ? options.completedCases
    : new Set(options.completedCases || []);
  const seenList = uniqueStrings(
    options.sessionSeenIds ? Array.from(options.sessionSeenIds) : [],
  );
  const seenSet = new Set(seenList);

  const effectiveFilters: PulmonologySelectionFilters = {
    ...options.filters,
    ...(options.excludeCompleted ? { unsolvedOnly: true } : {}),
  };

  const matchingPool = filterPulmonologyCases(cases, effectiveFilters, completedSet);
  const unseenPool = matchingPool.filter((c) => !seenSet.has(c.id));

  const availableCount = unseenPool.length;
  const totalMatchingCount = matchingPool.length;

  if (requestedCount === 0 || availableCount === 0) {
    return {
      cases: [],
      caseIds: [],
      requestedCount,
      selectedCount: 0,
      availableCount,
      totalMatchingCount,
      shortage: requestedCount > availableCount,
      exhausted: totalMatchingCount > 0 && availableCount === 0,
      nextSessionSeenIds: seenList,
    };
  }

  const rng = options.rng ?? (options.seed !== undefined ? createSeededRng(options.seed) : Math.random);
  const shuffled = shuffleWithRng(unseenPool, rng);
  const picked = shuffled.slice(0, Math.min(requestedCount, availableCount));
  const pickedIds = picked.map((c) => c.id);

  return {
    cases: picked,
    caseIds: pickedIds,
    requestedCount,
    selectedCount: picked.length,
    availableCount,
    totalMatchingCount,
    shortage: picked.length < requestedCount,
    exhausted: picked.length === availableCount && availableCount < requestedCount,
    nextSessionSeenIds: [...seenList, ...pickedIds],
  };
}

/**
 * Picks a single unseen case matching active filters without repeating within the session.
 */
export function pickNextPulmonologyCase(
  cases: readonly PulmonologyCase[],
  options: {
    filters?: PulmonologySelectionFilters;
    completedCases?: Iterable<string>;
    sessionSeenIds?: Iterable<string>;
    excludeCompleted?: boolean;
    seed?: number | string;
    rng?: () => number;
  } = {},
): {
  selected: PulmonologyCase | null;
  availableCount: number;
  totalMatchingCount: number;
  exhausted: boolean;
  nextSessionSeenIds: string[];
} {
  const result = selectRandomPulmonologyCases(cases, {
    count: 1,
    filters: options.filters,
    completedCases: options.completedCases,
    sessionSeenIds: options.sessionSeenIds,
    excludeCompleted: options.excludeCompleted,
    seed: options.seed,
    rng: options.rng,
  });
  return {
    selected: result.cases[0] ?? null,
    availableCount: result.availableCount,
    totalMatchingCount: result.totalMatchingCount,
    exhausted: result.exhausted || (result.totalMatchingCount > 0 && result.selectedCount === 0),
    nextSessionSeenIds: result.nextSessionSeenIds,
  };
}

export function startPulmonologySession(
  cases: readonly PulmonologyCase[],
  progress: PulmonologyProgressState,
  options: {
    count: number;
    filters?: PulmonologySelectionFilters;
    excludeCompleted?: boolean;
    seed?: number | string;
    nowIso?: string;
    storage?: StorageLike | null;
  },
): { result: PulmonologyRandomResult; progress: PulmonologyProgressState } {
  const activeFilters: PulmonologySelectionFilters = options.filters ?? {
    categoryId: progress.selectedCategory,
    difficulty: progress.selectedDifficulty,
    rangePreset: progress.selectedRange,
    customRange: progress.customRange,
    emergencyOnly: progress.emergencyOnly,
    unsolvedOnly: progress.unsolvedOnly,
  };

  const result = selectRandomPulmonologyCases(cases, {
    count: options.count,
    filters: activeFilters,
    completedCases: progress.completedCases,
    sessionSeenIds: progress.sessionSeenIds,
    excludeCompleted: options.excludeCompleted,
    seed: options.seed,
  });

  const nowIso = options.nowIso ?? new Date().toISOString();
  const session: PulmonologySessionState = {
    sessionId: `pulm-session-${nowIso}-${options.seed ?? result.selectedCount}`,
    caseIds: result.caseIds,
    currentIndex: 0,
    requestedCount: result.requestedCount,
    availableCount: result.availableCount,
    createdAt: nowIso,
    ...(options.seed !== undefined ? { seed: options.seed } : {}),
  };

  const nextProgress: PulmonologyProgressState = {
    ...progress,
    sessionSeenIds: result.nextSessionSeenIds,
    currentSession: session,
  };
  savePulmonologyProgress(nextProgress, options.storage);
  return { result, progress: nextProgress };
}

/**
 * Resets only the active session and `sessionSeenIds`, allowing all cases to be drawn again
 * while preserving `completedCases`, `unresolvedCases`, and active filter selections.
 */
export function resetPulmonologySession(
  progress: PulmonologyProgressState,
  storage?: StorageLike | null,
): PulmonologyProgressState {
  const next: PulmonologyProgressState = {
    ...progress,
    sessionSeenIds: [],
    currentSession: null,
  };
  savePulmonologyProgress(next, storage);
  return next;
}

export function loadPulmonologyProgress(storage?: StorageLike | null): PulmonologyProgressState {
  const defaults = createDefaultPulmonologyProgress();
  const storedProgress = readJson<Partial<PulmonologyProgressState> | null>(
    PULMONOLOGY_STORAGE_KEYS.progress,
    null,
    storage,
  );
  const storedFilters = readJson<Partial<PulmonologyProgressState> | null>(
    PULMONOLOGY_STORAGE_KEYS.filters,
    null,
    storage,
  );
  const storedSession = readJson<Partial<{
    sessionSeenIds: string[];
    currentSession: PulmonologySessionState | null;
  }> | null>(PULMONOLOGY_STORAGE_KEYS.session, null, storage);

  const validDifficulties = new Set<string>(['all', 'beginner', 'intermediate', 'advanced', 'expert']);
  const validRanges = new Set<string>(['all', '1-20', '21-50', '51-75', '76-100', 'custom']);

  const rawDifficulty = storedFilters?.selectedDifficulty ?? storedProgress?.selectedDifficulty;
  const rawRange = storedFilters?.selectedRange ?? storedProgress?.selectedRange;
  const rawCategory = storedFilters?.selectedCategory ?? storedProgress?.selectedCategory;
  const rawCustom = storedFilters?.customRange ?? storedProgress?.customRange ?? null;
  const rawSession = storedSession?.currentSession ?? storedProgress?.currentSession ?? null;

  return {
    completedCases: uniqueStrings(storedProgress?.completedCases),
    unresolvedCases: uniqueStrings(storedProgress?.unresolvedCases),
    sessionSeenIds: uniqueStrings(storedSession?.sessionSeenIds ?? storedProgress?.sessionSeenIds),
    currentSession: rawSession && Array.isArray(rawSession.caseIds) ? rawSession : null,
    selectedCategory: typeof rawCategory === 'string' && rawCategory.trim() ? rawCategory : defaults.selectedCategory,
    selectedDifficulty: typeof rawDifficulty === 'string' && validDifficulties.has(rawDifficulty)
      ? (rawDifficulty as Difficulty | 'all')
      : defaults.selectedDifficulty,
    selectedRange: typeof rawRange === 'string' && validRanges.has(rawRange)
      ? (rawRange as PulmonologyRangePresetId)
      : defaults.selectedRange,
    customRange: rawCustom && Number.isFinite(rawCustom.start) && Number.isFinite(rawCustom.end)
      ? { start: Math.floor(rawCustom.start), end: Math.floor(rawCustom.end) }
      : null,
    emergencyOnly: Boolean(storedFilters?.emergencyOnly ?? storedProgress?.emergencyOnly ?? false),
    unsolvedOnly: Boolean(storedFilters?.unsolvedOnly ?? storedProgress?.unsolvedOnly ?? false),
    completionScores:
      storedProgress?.completionScores && typeof storedProgress.completionScores === 'object'
        ? storedProgress.completionScores
        : {},
  };
}

export function savePulmonologyProgress(
  progress: PulmonologyProgressState,
  storage?: StorageLike | null,
): void {
  const normalized: PulmonologyProgressState = {
    ...progress,
    completedCases: uniqueStrings(progress.completedCases),
    unresolvedCases: uniqueStrings(progress.unresolvedCases),
    sessionSeenIds: uniqueStrings(progress.sessionSeenIds),
  };

  writeJson(
    PULMONOLOGY_STORAGE_KEYS.progress,
    {
      completedCases: normalized.completedCases,
      unresolvedCases: normalized.unresolvedCases,
      completionScores: normalized.completionScores,
    },
    storage,
  );

  writeJson(
    PULMONOLOGY_STORAGE_KEYS.filters,
    {
      selectedCategory: normalized.selectedCategory,
      selectedDifficulty: normalized.selectedDifficulty,
      selectedRange: normalized.selectedRange,
      customRange: normalized.customRange,
      emergencyOnly: normalized.emergencyOnly,
      unsolvedOnly: normalized.unsolvedOnly,
    },
    storage,
  );

  writeJson(
    PULMONOLOGY_STORAGE_KEYS.session,
    {
      sessionSeenIds: normalized.sessionSeenIds,
      currentSession: normalized.currentSession,
    },
    storage,
  );
}

export function markPulmonologyCaseCompleted(
  progress: PulmonologyProgressState,
  caseId: string,
  score?: number,
  storage?: StorageLike | null,
  nowIso: string = new Date().toISOString(),
): PulmonologyProgressState {
  const completedCases = uniqueStrings([...progress.completedCases, caseId]);
  const unresolvedCases = progress.unresolvedCases.filter((id) => id !== caseId);
  const completionScores = { ...progress.completionScores };

  if (typeof score === 'number' && Number.isFinite(score)) {
    const clamped = Math.max(0, Math.min(100, Math.round(score)));
    const prev = completionScores[caseId];
    completionScores[caseId] = {
      caseId,
      attempts: (prev?.attempts || 0) + 1,
      bestScore: prev ? Math.max(prev.bestScore, clamped) : clamped,
      lastScore: clamped,
      lastCompletedAt: nowIso,
    };
  }

  const next: PulmonologyProgressState = {
    ...progress,
    completedCases,
    unresolvedCases,
    completionScores,
  };
  savePulmonologyProgress(next, storage);
  return next;
}

export function markPulmonologyCaseUnresolved(
  progress: PulmonologyProgressState,
  caseId: string,
  storage?: StorageLike | null,
): PulmonologyProgressState {
  if (progress.completedCases.includes(caseId)) {
    return progress;
  }
  const next: PulmonologyProgressState = {
    ...progress,
    unresolvedCases: uniqueStrings([...progress.unresolvedCases, caseId]),
  };
  savePulmonologyProgress(next, storage);
  return next;
}

export function updatePulmonologyFilters(
  progress: PulmonologyProgressState,
  patch: Partial<
    Pick<
      PulmonologyProgressState,
      'selectedCategory' | 'selectedDifficulty' | 'selectedRange' | 'customRange' | 'emergencyOnly' | 'unsolvedOnly'
    >
  >,
  storage?: StorageLike | null,
): PulmonologyProgressState {
  const next: PulmonologyProgressState = {
    ...progress,
    ...patch,
  };
  savePulmonologyProgress(next, storage);
  return next;
}

/**
 * Resets ONLY pulmonology storage keys, leaving all cardiology and global keys intact.
 */
export function resetPulmonologyProgress(storage?: StorageLike | null): PulmonologyProgressState {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (target) {
    target.removeItem(PULMONOLOGY_STORAGE_KEYS.progress);
    target.removeItem(PULMONOLOGY_STORAGE_KEYS.filters);
    target.removeItem(PULMONOLOGY_STORAGE_KEYS.session);
  }
  return createDefaultPulmonologyProgress();
}

/**
 * Returns localized category label directly from existing `PULMONOLOGY_CATEGORIES`.
 */
export function getPulmonologyCategoryLabel(categoryId: string, lang: Language): string {
  const found = PULMONOLOGY_CATEGORIES.find((cat) => cat.id === categoryId);
  return found ? found.name[lang] : categoryId;
}

/**
 * Returns localized difficulty label directly from existing `src/i18n/translations.ts`.
 */
export function getPulmonologyDifficultyLabel(difficulty: Difficulty, lang: Language): string {
  return translations[lang].difficulty[difficulty];
}
