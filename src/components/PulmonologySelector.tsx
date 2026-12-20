import { useMemo, useState } from 'react';
import {
  Wind,
  Shuffle,
  SlidersHorizontal,
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  ArrowRight,
  Clock,
  GraduationCap,
  PlayCircle,
} from 'lucide-react';
import type { Difficulty, Language } from '../types/medsim';
import {
  PULMONOLOGY_CASES,
  PULMONOLOGY_CATEGORIES,
  getPulmonologyCategoryCounts,
  type PulmonologyCase,
} from '../data/pulmonologyCases';
import {
  PULMONOLOGY_RANDOM_PRESETS,
  PULMONOLOGY_RANGE_PRESETS,
  filterPulmonologyCases,
  getPulmonologyCategoryLabel,
  getPulmonologyDifficultyLabel,
  resetPulmonologyProgress,
  resetPulmonologySession,
  startPulmonologySession,
  updatePulmonologyFilters,
  type PulmonologyProgressState,
  type PulmonologyRangePresetId,
} from '../data/pulmonologySelection';
import {
  getBlindChiefComplaint,
  getBlindInitialSummary,
  getNeutralCaseBadge,
} from '../utils/pulmonologyBlind';

export type PulmSimMode = 'practice' | 'exam';

interface PulmonologySelectorProps {
  language: Language;
  progress: PulmonologyProgressState;
  onProgressChange: (next: PulmonologyProgressState) => void;
  onStartCase: (c: PulmonologyCase, mode: PulmSimMode) => void;
  onSwitchToCardiology?: () => void;
  onSwitchToGeneral?: () => void;
}

const COPY = {
  az: {
    badge: 'Pulmonologiya · 100 klinik hal',
    title: 'Pulmonologiya klinik simulyasiyası',
    subtitle: 'Astma, KOAH, pnevmoniya, emboliya, plevral patologiya, vərəm və kəskin tənəffüs çatışmazlığı üzrə real klinik hallar.',
    modePractice: 'Praktika rejimi',
    modePracticeDesc: 'Addım-addım əks-əlaqə, AI Professor dəstəyi və yekunda tam izah.',
    modeExam: 'İmtahan rejimi',
    modeExamDesc: 'Vaxt məhdudiyyətli (15 dəq/hal). Cavablar və izahlar yalnız bitdikdən sonra görünür.',
    completed: 'Tamamlanmış',
    remaining: 'Qalan',
    avgScore: 'Orta bal',
    unresolved: 'Tamamlanmamış',
    resetProgress: 'İrəliləyişi sıfırla',
    confirmReset: 'Yalnız pulmonologiya irəliləyişi silinsin?',
    confirmYes: 'Bəli, sıfırla',
    confirmNo: 'Ləğv et',
    randomTitle: 'Təsadüfi seçim (təkrarsız)',
    customCount: 'Xüsusi say',
    startRandom: 'Sessiya başlat',
    rangeTitle: 'ID aralığı seçimi (PM-001–PM-100)',
    rangeAll: 'Hamısı (1–100)',
    rangeCustom: 'Xüsusi aralıq',
    applyRange: 'Tətbiq et',
    filtersTitle: 'Filtrlər',
    categoryLabel: 'Xəstəlik qrupu',
    allCategories: 'Bütün qruplar',
    difficultyLabel: 'Çətinlik',
    allDifficulties: 'Bütün səviyyələr',
    emergencyOnly: 'Yalnız təcili hallar',
    unsolvedOnly: 'Yalnız tamamlanmamışlar',
    matchingLabel: 'Uyğun hallar',
    sessionActive: 'Aktiv sessiya',
    continueNext: 'Növbəti halı aç',
    resetSession: 'Sessiyanı sıfırla',
    shortageNote: 'Bu filtrdə istədiyiniz saydan az hal tapıldı; mövcud bütün uyğun hallar seçildi.',
    exhaustedNote: 'Bu filtr üzrə bütün hallar cari sessiyada artıq istifadə olunub. Yeni seçim üçün sessiyanı sıfırlayın.',
    invalidRange: 'Düzgün aralıq daxil edin (1–100, başlanğıc ≤ son).',
    noCases: 'Seçilmiş filtrlərə uyğun klinik hal tapılmadı.',
    startBtn: 'Halı başlat',
    retryBtn: 'Yenidən işlə',
    emergencyBadge: 'Təcili',
    bestScore: 'Ən yaxşı',
    years: 'yaş',
    male: 'kişi',
    female: 'qadın',
    switchCardio: 'Kardiologiyaya keç',
    switchGeneral: 'Ümumi simulyasiya',
  },
  tr: {
    badge: 'Pulmonoloji · 100 klinik olgu',
    title: 'Pulmonoloji klinik simülasyonu',
    subtitle: 'Astım, KOAH, pnömoni, emboli, plevral patoloji, tüberküloz ve akut solunum yetmezliği üzerine gerçek klinik olgular.',
    modePractice: 'Pratik modu',
    modePracticeDesc: 'Adım adım geri bildirim, AI Profesör desteği ve sonda tam açıklama.',
    modeExam: 'Sınav modu',
    modeExamDesc: 'Süre sınırlı (15 dk/olgu). Yanıtlar ve açıklamalar yalnızca bitince görünür.',
    completed: 'Tamamlanan',
    remaining: 'Kalan',
    avgScore: 'Ortalama puan',
    unresolved: 'Yarım kalan',
    resetProgress: 'İlerlemeyi sıfırla',
    confirmReset: 'Yalnızca pulmonoloji ilerlemesi silinsin mi?',
    confirmYes: 'Evet, sıfırla',
    confirmNo: 'İptal',
    randomTitle: 'Rastgele seçim (tekrarsız)',
    customCount: 'Özel sayı',
    startRandom: 'Oturum başlat',
    rangeTitle: 'ID aralığı seçimi (PM-001–PM-100)',
    rangeAll: 'Tümü (1–100)',
    rangeCustom: 'Özel aralık',
    applyRange: 'Uygula',
    filtersTitle: 'Filtreler',
    categoryLabel: 'Hastalık grubu',
    allCategories: 'Tüm gruplar',
    difficultyLabel: 'Zorluk',
    allDifficulties: 'Tüm seviyeler',
    emergencyOnly: 'Yalnızca acil olgular',
    unsolvedOnly: 'Yalnızca tamamlanmayanlar',
    matchingLabel: 'Uygun olgular',
    sessionActive: 'Aktif oturum',
    continueNext: 'Sonraki olguyu aç',
    resetSession: 'Oturumu sıfırla',
    shortageNote: 'Bu filtrede istenen sayıdan az olgu bulundu; uygun tüm olgular seçildi.',
    exhaustedNote: 'Bu filtredeki tüm olgular mevcut oturumda zaten kullanıldı. Yeniden seçmek için oturumu sıfırlayın.',
    invalidRange: 'Geçerli bir aralık girin (1–100, başlangıç ≤ bitiş).',
    noCases: 'Seçilen filtrelere uygun klinik olgu bulunamadı.',
    startBtn: 'Olguyu başlat',
    retryBtn: 'Tekrar çöz',
    emergencyBadge: 'Acil',
    bestScore: 'En iyi',
    years: 'yaş',
    male: 'erkek',
    female: 'kadın',
    switchCardio: 'Kardiyolojiye geç',
    switchGeneral: 'Genel simülasyon',
  },
} as const;

export function PulmonologySelector({
  language,
  progress,
  onProgressChange,
  onStartCase,
  onSwitchToCardiology,
  onSwitchToGeneral,
}: PulmonologySelectorProps) {
  const copy = COPY[language];
  const [simMode, setSimMode] = useState<PulmSimMode>('practice');
  const [customCount, setCustomCount] = useState<string>('15');
  const [customStart, setCustomStart] = useState<string>(String(progress.customRange?.start ?? 1));
  const [customEnd, setCustomEnd] = useState<string>(String(progress.customRange?.end ?? 20));
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);

  const categoryCounts = useMemo(() => getPulmonologyCategoryCounts(), []);

  const filteredCases = useMemo(
    () =>
      filterPulmonologyCases(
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
      ),
    [progress],
  );

  const completedSet = useMemo(() => new Set(progress.completedCases), [progress.completedCases]);

  const avgScore = useMemo(() => {
    const records = Object.values(progress.completionScores);
    if (!records.length) return 0;
    const sum = records.reduce((acc, r) => acc + r.bestScore, 0);
    return Math.round(sum / records.length);
  }, [progress.completionScores]);

  const sessionCases = useMemo(() => {
    if (!progress.currentSession?.caseIds?.length) return [];
    const byId = new Map(PULMONOLOGY_CASES.map((c) => [c.id, c]));
    return progress.currentSession.caseIds
      .map((id) => byId.get(id))
      .filter((c): c is PulmonologyCase => Boolean(c));
  }, [progress.currentSession]);

  const handlePatchFilters = (
    patch: Parameters<typeof updatePulmonologyFilters>[1],
  ) => {
    setSessionNotice(null);
    const next = updatePulmonologyFilters(progress, patch);
    onProgressChange(next);
  };

  const handleRangePreset = (preset: PulmonologyRangePresetId) => {
    setRangeError(null);
    if (preset === 'custom') {
      const start = Math.floor(Number(customStart));
      const end = Math.floor(Number(customEnd));
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 1 || end > 100 || start > end) {
        setRangeError(copy.invalidRange);
        return;
      }
      handlePatchFilters({ selectedRange: 'custom', customRange: { start, end } });
      return;
    }
    handlePatchFilters({ selectedRange: preset, customRange: null });
  };

  const handleStartRandom = (count: number) => {
    setSessionNotice(null);
    const safeCount = Math.max(1, Math.min(100, Math.floor(count)));
    const { result, progress: next } = startPulmonologySession(PULMONOLOGY_CASES, progress, {
      count: safeCount,
    });
    onProgressChange(next);
    if (result.exhausted && result.selectedCount === 0) {
      setSessionNotice(copy.exhaustedNote);
      return;
    }
    if (result.shortage) {
      setSessionNotice(`${copy.shortageNote} (${result.selectedCount}/${result.requestedCount})`);
    }
    if (result.cases.length > 0) {
      onStartCase(result.cases[0], simMode);
    }
  };

  const handleResetSession = () => {
    setSessionNotice(null);
    const next = resetPulmonologySession(progress);
    onProgressChange(next);
  };

  const handleResetProgress = () => {
    const next = resetPulmonologyProgress();
    onProgressChange(next);
    setConfirmingReset(false);
    setSessionNotice(null);
  };

  const nextSessionCase = sessionCases.find((c) => !completedSet.has(c.id)) ?? sessionCases[0] ?? null;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header banner with distinct Pulmonology teal identity */}
      <div className="p-6 rounded-2xl border border-teal-200/80 dark:border-teal-900/70 bg-gradient-to-br from-teal-50 via-white to-sky-50/70 dark:from-teal-950/40 dark:via-slate-900 dark:to-sky-950/20">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-teal-700 text-white text-xs font-semibold">
              <Wind className="w-3.5 h-3.5" />
              <span>{copy.badge}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {copy.title}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {copy.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onSwitchToCardiology && (
              <button
                type="button"
                onClick={onSwitchToCardiology}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                {copy.switchCardio}
              </button>
            )}
            {onSwitchToGeneral && (
              <button
                type="button"
                onClick={onSwitchToGeneral}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                {copy.switchGeneral}
              </button>
            )}
          </div>
        </div>

        {/* Pulmonology-only progress strip */}
        <div className="mt-5 pt-5 border-t border-teal-200/70 dark:border-teal-900/60 flex flex-wrap items-center justify-between gap-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6">
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{copy.completed}</div>
              <div className="text-xl font-bold font-mono tabular-nums text-teal-800 dark:text-teal-300">
                {progress.completedCases.length}<span className="text-sm text-slate-400">/100</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{copy.remaining}</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {Math.max(0, PULMONOLOGY_CASES.length - progress.completedCases.length)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{copy.avgScore}</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {avgScore}<span className="text-sm text-slate-400">/100</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{copy.unresolved}</div>
              <div className="text-xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
                {progress.unresolvedCases.length}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {confirmingReset ? (
              <div className="flex items-center gap-2 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3 py-1.5 rounded-lg">
                <span className="text-xs font-medium text-red-800 dark:text-red-300">{copy.confirmReset}</span>
                <button
                  type="button"
                  onClick={handleResetProgress}
                  className="px-2 py-1 rounded bg-red-600 text-white text-xs font-semibold cursor-pointer"
                >
                  {copy.confirmYes}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingReset(false)}
                  className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {copy.confirmNo}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingReset(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{copy.resetProgress}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mode Switcher: Practice vs Exam */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setSimMode('practice')}
          className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
            simMode === 'practice'
              ? 'border-teal-600 bg-teal-50/80 dark:bg-teal-950/30 dark:border-teal-500'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-teal-400'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-white">
            <GraduationCap className={`w-4 h-4 ${simMode === 'practice' ? 'text-teal-700 dark:text-teal-400' : 'text-slate-400'}`} />
            <span>{copy.modePractice}</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{copy.modePracticeDesc}</p>
        </button>

        <button
          type="button"
          onClick={() => setSimMode('exam')}
          className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
            simMode === 'exam'
              ? 'border-amber-600 bg-amber-50/80 dark:bg-amber-950/30 dark:border-amber-500'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-400'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-white">
            <Clock className={`w-4 h-4 ${simMode === 'exam' ? 'text-amber-700 dark:text-amber-400' : 'text-slate-400'}`} />
            <span>{copy.modeExam}</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{copy.modeExamDesc}</p>
        </button>
      </div>

      {/* Active session bar */}
      {sessionCases.length > 0 && (
        <div className="p-4 rounded-xl border border-teal-300 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/30 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm">
            <PlayCircle className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
            <span className="font-semibold text-teal-950 dark:text-teal-200">
              {copy.sessionActive}: {sessionCases.length} {language === 'az' ? 'hal' : 'olgu'}
            </span>
            <span className="text-xs font-mono text-teal-700 dark:text-teal-400">
              ({progress.sessionSeenIds.length}/100)
            </span>
          </div>
          <div className="flex items-center gap-2">
            {nextSessionCase && (
              <button
                type="button"
                onClick={() => onStartCase(nextSessionCase, simMode)}
                className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{copy.continueNext}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={handleResetSession}
              className="px-3 py-1.5 rounded-lg border border-teal-300 dark:border-teal-800 bg-white dark:bg-slate-900 text-xs font-semibold text-teal-800 dark:text-teal-300 cursor-pointer"
            >
              {copy.resetSession}
            </button>
          </div>
        </div>
      )}

      {/* Selection Controls Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Random Presets */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
            <Shuffle className="w-3.5 h-3.5 text-teal-600" />
            <span>{copy.randomTitle}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {PULMONOLOGY_RANDOM_PRESETS.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => handleStartRandom(n)}
                className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
              >
                {n}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 pt-1">
            <input
              type="number"
              min={1}
              max={100}
              value={customCount}
              onChange={(e) => setCustomCount(e.target.value)}
              aria-label={copy.customCount}
              className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
            />
            <button
              type="button"
              onClick={() => handleStartRandom(Number(customCount) || 1)}
              className="px-3 py-1.5 rounded-lg border border-teal-600 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 text-xs font-semibold cursor-pointer"
            >
              {copy.startRandom}
            </button>
          </div>
        </div>

        {/* Range Presets */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
            {copy.rangeTitle}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => handleRangePreset('all')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer border ${
                progress.selectedRange === 'all'
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {copy.rangeAll}
            </button>
            {PULMONOLOGY_RANGE_PRESETS.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => handleRangePreset(r.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium cursor-pointer border ${
                  progress.selectedRange === r.id
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {r.start}–{r.end}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 pt-1">
            <input
              type="number"
              min={1}
              max={100}
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              aria-label="Start"
              className="w-16 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
            />
            <span className="text-slate-400">–</span>
            <input
              type="number"
              min={1}
              max={100}
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              aria-label="End"
              className="w-16 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
            />
            <button
              type="button"
              onClick={() => handleRangePreset('custom')}
              className="px-3 py-1.5 rounded-lg border border-teal-600 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 text-xs font-semibold cursor-pointer"
            >
              {copy.applyRange}
            </button>
          </div>
          {rangeError && <p className="text-xs text-red-600 dark:text-red-400">{rangeError}</p>}
        </div>

        {/* Category / Difficulty / Checkboxes */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
            <SlidersHorizontal className="w-3.5 h-3.5 text-teal-600" />
            <span>{copy.filtersTitle}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={progress.selectedCategory}
              onChange={(e) => handlePatchFilters({ selectedCategory: e.target.value })}
              aria-label={copy.categoryLabel}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="all">{copy.allCategories} (100)</option>
              {PULMONOLOGY_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name[language]} ({categoryCounts[cat.id] ?? 0})
                </option>
              ))}
            </select>

            <select
              value={progress.selectedDifficulty}
              onChange={(e) =>
                handlePatchFilters({ selectedDifficulty: e.target.value as Difficulty | 'all' })
              }
              aria-label={copy.difficultyLabel}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="all">{copy.allDifficulties}</option>
              {(['beginner', 'intermediate', 'advanced', 'expert'] as Difficulty[]).map((d) => (
                <option key={d} value={d}>
                  {getPulmonologyDifficultyLabel(d, language)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1 text-xs">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={progress.emergencyOnly}
                onChange={(e) => handlePatchFilters({ emergencyOnly: e.target.checked })}
                className="accent-teal-700"
              />
              <span className="text-slate-700 dark:text-slate-300">{copy.emergencyOnly}</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={progress.unsolvedOnly}
                onChange={(e) => handlePatchFilters({ unsolvedOnly: e.target.checked })}
                className="accent-teal-700"
              />
              <span className="text-slate-700 dark:text-slate-300">{copy.unsolvedOnly}</span>
            </label>
          </div>
        </div>
      </div>

      {sessionNotice && (
        <div className="px-4 py-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{sessionNotice}</span>
        </div>
      )}

      {/* Results count */}
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>
          {copy.matchingLabel}: <strong className="font-mono text-slate-900 dark:text-white">{filteredCases.length}</strong> / 100
        </span>
        {progress.selectedRange !== 'all' && (
          <span className="font-mono">
            {progress.selectedRange === 'custom' && progress.customRange
              ? `${progress.customRange.start}–${progress.customRange.end}`
              : progress.selectedRange}
          </span>
        )}
      </div>

      {/* Blind Case Cards Grid — NEVER reveals diseaseName or answerKey */}
      {filteredCases.length === 0 ? (
        <div className="p-8 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-sm text-slate-500 dark:text-slate-400">
          {copy.noCases}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredCases.map((c) => {
            const done = completedSet.has(c.id);
            const rec = progress.completionScores[c.id];
            return (
              <article
                key={c.id}
                className={`flex flex-col justify-between p-5 rounded-xl border transition-colors bg-white dark:bg-slate-900 ${
                  done
                    ? 'border-emerald-300/80 dark:border-emerald-900'
                    : 'border-slate-200 dark:border-slate-800 hover:border-teal-500/60'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      {simMode === 'exam' ? (
                        <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                          {getNeutralCaseBadge(c.patientId, language)}
                        </span>
                      ) : (
                        <>
                          <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">{c.patientId}</span>
                          <span aria-hidden="true">·</span>
                          <span>{getPulmonologyCategoryLabel(c.categoryId, language)}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{getPulmonologyDifficultyLabel(c.difficulty, language)}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {c.isEmergency && (
                        <span className="px-2 py-0.5 rounded bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 font-semibold text-[11px]">
                          {copy.emergencyBadge}
                        </span>
                      )}
                      {done && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px]">
                          <CheckCircle2 className="w-3 h-3" />
                          {rec ? `${copy.bestScore}: ${rec.bestScore}` : copy.completed}
                        </span>
                      )}
                    </div>
                  </div>

                  <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1.5">
                    {getBlindChiefComplaint(c, language)}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                    {getBlindInitialSummary(c, language)}
                  </p>
                </div>

                <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {c.patientName} · {c.age} {copy.years} · {c.sex === 'male' ? copy.male : copy.female}
                  </span>
                  <button
                    type="button"
                    onClick={() => onStartCase(c, simMode)}
                    className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    <span>{done ? copy.retryBtn : copy.startBtn}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
