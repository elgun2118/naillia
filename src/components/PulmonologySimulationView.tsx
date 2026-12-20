import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Send,
  FlaskConical,
  Stethoscope,
  Activity,
  Wind,
  ScanLine,
  MessageSquare,
  CheckCircle2,
  AlertTriangle,
  GraduationCap,
  ShieldAlert,
  Loader2,
  FileCheck2,
  Plus,
  X,
} from 'lucide-react';
import type {
  PulmExamSystem,
  PulmonologyCase,
} from '../data/pulmonologyCategories';
import { getPulmonologyCategoryLabel, getPulmonologyDifficultyLabel } from '../data/pulmonologySelection';
import type { Language, SimulationRecord } from '../types/medsim';
import {
  PULM_EXAM_LABELS,
  PULM_SCORE_LABELS,
  buildBlindPulmPatientContext,
  evaluatePulmonologySimulation,
  getAvailablePulmInstrumentals,
  getAvailablePulmLabs,
  type PulmAiOverrides,
  type PulmScoreCategoryKey,
  type PulmScoreEvaluation,
} from '../utils/pulmonologyScoring';
import { EcgViewer } from './EcgViewer';
import {
  PulmAbgCard,
  PulmRadiologyCard,
  PulmSpirometryCard,
} from './PulmonologyImagingPanel';
import type { PulmSimMode } from './PulmonologySelector';
import {
  getBlindChiefComplaint,
  getBlindGeneralCondition,
  getBlindInitialSummary,
  getNeutralCaseBadge,
} from '../utils/pulmonologyBlind';
import {
  PULM_EVAL_TIMEOUT_MS,
  evaluatePulmWithFallback,
  postJsonWithTimeout,
  type PulmEvalNoticeInfo,
  type PulmEvalSource,
} from '../utils/pulmonologyEvalClient';

export const PULM_ACTIVE_SIM_KEY = 'medsim_pulm_active_sim';
const EXAM_DURATION_SEC = 15 * 60;

export type PulmStageId =
  | 'presentation'
  | 'anamnesis'
  | 'patient_chat'
  | 'physical_exam'
  | 'labs'
  | 'abg'
  | 'spirometry_inst'
  | 'imaging'
  | 'differential'
  | 'diagnosis'
  | 'treatment'
  | 'report';

interface ChatMsg {
  role: 'user' | 'patient';
  text: string;
}

interface ProfMsg {
  role: 'user' | 'professor';
  text: string;
}

export interface PulmActiveDraft {
  caseId: string;
  mode: PulmSimMode;
  stage: PulmStageId;
  startedAt: number;
  remainingSec: number;
  coveredDomains: string[];
  messages: ChatMsg[];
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
  submitted: boolean;
  evalSource?: PulmEvalSource;
  evalNotice?: PulmEvalNoticeInfo | null;
}

const ANAM_DOMAINS = [
  'hpi',
  'pain',
  'pmh',
  'surgical',
  'medications',
  'allergies',
  'family',
  'social',
  'risk_factors',
  'ros',
] as const;

const DOMAIN_LABELS: Record<(typeof ANAM_DOMAINS)[number], { az: string; tr: string }> = {
  hpi: { az: 'Cari xəstəliyin tarixi', tr: 'Öykü (HPI)' },
  pain: { az: 'Ağrı / təngnəfəslik xüsusiyyəti', tr: 'Ağrı / dispne özelliği' },
  pmh: { az: 'Keçirilmiş xəstəliklər', tr: 'Özgeçmiş' },
  surgical: { az: 'Cərrahi əməliyyatlar', tr: 'Cerrahi öykü' },
  medications: { az: 'Qəbul etdiyi dərmanlar', tr: 'Kullandığı ilaçlar' },
  allergies: { az: 'Allergiyalar', tr: 'Alerjiler' },
  family: { az: 'Ailə anamnezi', tr: 'Aile öyküsü' },
  social: { az: 'Sosial anamnez / vərdişlər', tr: 'Sosyal öykü / alışkanlıklar' },
  risk_factors: { az: 'Risk faktorları', tr: 'Risk faktörleri' },
  ros: { az: 'Sistemlər üzrə sorğu', tr: 'Sistemlerin sorgulanması' },
};

const STAGE_LABELS: Record<PulmStageId, { az: string; tr: string }> = {
  presentation: { az: '1. Təqdimat', tr: '1. Başvuru' },
  anamnesis: { az: '2. Anamnez', tr: '2. Anamnez' },
  patient_chat: { az: '3. Pasiyent', tr: '3. Hasta soruları' },
  physical_exam: { az: '4. Fiziki müayinə', tr: '4. Fizik muayene' },
  labs: { az: '5. Laboratoriya', tr: '5. Laboratuvar' },
  abg: { az: '6. ABG', tr: '6. AKG' },
  spirometry_inst: { az: '7. Spiro / İnst.', tr: '7. Spiro / Görüntü' },
  imaging: { az: '8. Rentgen / KT', tr: '8. Grafi / BT' },
  differential: { az: '9. Diferensial', tr: '9. Ayırıcı tanı' },
  diagnosis: { az: '10. Əsas diaqnoz', tr: '10. Ana tanı' },
  treatment: { az: '11. Müalicə', tr: '11. Tedavi' },
  report: { az: '12. Qiymətləndirmə', tr: '12. Değerlendirme' },
};

const STAGE_ORDER: PulmStageId[] = [
  'presentation',
  'anamnesis',
  'patient_chat',
  'physical_exam',
  'labs',
  'abg',
  'spirometry_inst',
  'imaging',
  'differential',
  'diagnosis',
  'treatment',
  'report',
];

const COPY = {
  az: {
    backToList: 'Siyahıya qayıt',
    examBanner: 'İmtahan rejimi aktivdir — düzgün cavablar, AI qiymətləndirmə və izahlar yalnız bitirdikdən sonra görünəcək.',
    practiceBanner: 'Praktika rejimi — istənilən vaxt AI Professor köməyindən istifadə edə bilərsiniz.',
    nextStage: 'Növbəti mərhələ',
    prevStage: 'Əvvəlki',
    finishSubmit: 'Təqdim et və qiymətləndir',
    submitting: 'Qiymətləndirilir...',
    vitals: 'Vital göstəricilər',
    condition: 'Ümumi vəziyyət',
    consciousness: 'Şüur',
    arrival: 'Müraciət vaxtı',
    askAnamnesis: 'Bölməni soruş',
    asked: 'Soruşuldu',
    chatPlaceholder: 'Pasiyentə sualınızı yazın (məs: Təngnəfəslik nə vaxt başladı?)',
    send: 'Göndər',
    chatEmpty: 'Pasiyentə ilk sualınızı yazaraq canlı dialoqu başladın.',
    chatError: 'Pasiyent cavabı alınmadı. Server bağlantısını yoxlayın.',
    examineBtn: 'Müayinə et',
    examined: 'Müayinə edildi',
    orderBtn: 'Təyin et',
    ordered: 'Təyin edildi',
    labHint: 'Yalnız bu hal üçün mövcud olan laborator testlər göstərilir. Nəticə yalnız təyin edildikdən sonra açılır.',
    abgEmpty: 'Arterial qan qazları (ABG) nəticəsini görmək üçün testi təyin edin.',
    spiroInstEmpty: 'Test nəticəsi yalnız təyin edildikdən sonra görünəcək.',
    imagingEmpty: 'Görüntüləmə nəticəsini görmək üçün müayinəni təyin edin.',
    interpLabel: 'ABG, spirometriya və rentgen/KT nəticələri üzrə şərhiniz',
    interpPlaceholder: 'Məs: Hiperkapnik tənəffüs asidozu, P/F azalıb, sağ alt payda infiltrat...',
    addDiffPlaceholder: 'Diferensial diaqnoz əlavə edin...',
    add: 'Əlavə et',
    primaryDxLabel: 'Əsas klinik diaqnoz',
    primaryDxPlaceholder: 'Əsas diaqnozu daxil edin...',
    checkWithAi: 'AI ilə yoxla',
    immLabel: 'İlkin / təcili addımlar',
    medsLabel: 'Dərman müalicəsi',
    intervLabel: 'Müdaxilə / oksigen / ventilyasiya',
    monLabel: 'Monitorinq və yerləşdirmə planı',
    finalScore: 'Yekun bal',
    categoryBreakdown: 'Kateqoriya üzrə 100 ballıq bölgü',
    targetDiagnosis: 'Hədəf diaqnoz',
    strengths: 'Güclü tərəflər',
    missed: 'Qaçırılan məqamlar',
    safetyErrors: 'Kritik təhlükəsizlik xətaları',
    txErrors: 'Müalicə xətaları',
    dxErrors: 'Diaqnostik xətalar',
    answerKeyTitle: 'Klinik izah və etalon plan',
    differentials: 'Diferensial diaqnozlar',
    keyFindings: 'Əsas tapıntılar',
    refPlan: 'Etalon müalicə planı',
    contraindications: 'Əks-göstərişlər',
    evalCriteria: 'Qiymətləndirmə meyarları',
    refs: 'Klinik mənbələr',
    aiProfTitle: 'AI Professor (Pulmonologiya)',
    aiProfPlaceholder: 'Pulmonoloji sualınızı yazın...',
    aiProfToggle: 'AI Professor',
    noLabs: 'Bu hal üçün ayrıca laborator panel qeyd edilməyib.',
    noOtherInst: 'Bu hal üçün əlavə spirometriya və ya digər instrumental test yoxdur.',
    noImaging: 'Bu hal üçün rentgen/KT qeydi yoxdur.',
    evalSourceGemini: 'Gemini AI qiymətləndirməsi',
    evalSourcePartial: 'Qismən Gemini AI + lokal mühərrik',
    evalSourceLocal: 'Lokal deterministik qiymətləndirmə (fallback)',
    retryAiBtn: 'Yenidən AI ilə qiymətləndir',
    retryingAi: 'AI ilə yoxlanılır...',
    aiCheckTimeout: 'Gemini AI cavabı vaxtında alınmadı və ya limit doldu. Lokal qiymətləndirmə aktiv qalır.',
  },
  tr: {
    backToList: 'Listeye dön',
    examBanner: 'Sınav modu aktif — doğru yanıtlar, AI değerlendirme ve açıklamalar yalnızca bitince görünür.',
    practiceBanner: 'Pratik modu — dilediğiniz zaman AI Profesör desteğini kullanabilirsiniz.',
    nextStage: 'Sonraki aşama',
    prevStage: 'Önceki',
    finishSubmit: 'Gönder ve değerlendir',
    submitting: 'Değerlendiriliyor...',
    vitals: 'Yaşamsal bulgular',
    condition: 'Genel durum',
    consciousness: 'Bilinç',
    arrival: 'Başvuru zamanı',
    askAnamnesis: 'Bölümü sor',
    asked: 'Soruldu',
    chatPlaceholder: 'Hastaya sorunuzu yazın (örn: Nefes darlığı ne zaman başladı?)',
    send: 'Gönder',
    chatEmpty: 'Hastaya ilk sorunuzu yazarak canlı görüşmeyi başlatın.',
    chatError: 'Hasta yanıtı alınamadı. Sunucu bağlantısını kontrol edin.',
    examineBtn: 'Muayene et',
    examined: 'Muayene edildi',
    orderBtn: 'İste',
    ordered: 'İstendi',
    labHint: 'Yalnızca bu olguda mevcut olan laboratuvar testleri gösterilir. Sonuç istendikten sonra açılır.',
    abgEmpty: 'Arteriyel kan gazı (AKG) sonucunu görmek için testi isteyin.',
    spiroInstEmpty: 'Test sonucu yalnızca istendikten sonra görünür.',
    imagingEmpty: 'Görüntüleme sonucunu görmek için tetkiki isteyin.',
    interpLabel: 'AKG, spirometri ve grafi/BT sonuçları yorumunuz',
    interpPlaceholder: 'Örn: Hiperkapnik solunum asidozu, P/F düşük, sağ alt lobda infiltrat...',
    addDiffPlaceholder: 'Ayırıcı tanı ekleyin...',
    add: 'Ekle',
    primaryDxLabel: 'Ana klinik tanı',
    primaryDxPlaceholder: 'Ana tanıyı yazın...',
    checkWithAi: 'AI ile kontrol et',
    immLabel: 'İlk / acil adımlar',
    medsLabel: 'İlaç tedavisi',
    intervLabel: 'Müdahale / oksijen / ventilasyon',
    monLabel: 'İzlem ve yatış planı',
    finalScore: 'Toplam puan',
    categoryBreakdown: 'Kategori bazlı 100 puanlık dağılım',
    targetDiagnosis: 'Hedef tanı',
    strengths: 'Güçlü yönler',
    missed: 'Kaçırılan noktalar',
    safetyErrors: 'Kritik güvenlik hataları',
    txErrors: 'Tedavi hataları',
    dxErrors: 'Tanısal hatalar',
    answerKeyTitle: 'Klinik açıklama ve referans plan',
    differentials: 'Ayırıcı tanılar',
    keyFindings: 'Temel bulgular',
    refPlan: 'Referans tedavi planı',
    contraindications: 'Kontrendikasyonlar',
    evalCriteria: 'Değerlendirme ölçütleri',
    refs: 'Klinik kaynaklar',
    aiProfTitle: 'AI Profesör (Pulmonoloji)',
    aiProfToggle: 'AI Profesör',
    aiProfPlaceholder: 'Pulmonoloji sorunuzu yazın...',
    noLabs: 'Bu olgu için ek laboratuvar paneli kaydedilmemiş.',
    noOtherInst: 'Bu olgu için ek spirometri veya başka instrumental tetkik yok.',
    noImaging: 'Bu olgu için grafi/BT kaydı yok.',
    evalSourceGemini: 'Gemini AI değerlendirmesi',
    evalSourcePartial: 'Kısmi Gemini AI + yerel motor',
    evalSourceLocal: 'Yerel deterministik değerlendirme (fallback)',
    retryAiBtn: 'Tekrar AI ile değerlendir',
    retryingAi: 'AI ile kontrol ediliyor...',
    aiCheckTimeout: 'Gemini AI yanıtı zamanında alınamadı veya limit doldu. Yerel değerlendirme aktif kalır.',
  },
} as const;

export function createInitialPulmDraft(caseId: string, mode: PulmSimMode): PulmActiveDraft {
  return {
    caseId,
    mode,
    stage: 'presentation',
    startedAt: Date.now(),
    remainingSec: EXAM_DURATION_SEC,
    coveredDomains: [],
    messages: [],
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
    submitted: false,
  };
}

function loadDraftForCase(caseId: string, mode: PulmSimMode): PulmActiveDraft {
  try {
    const raw = localStorage.getItem(PULM_ACTIVE_SIM_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PulmActiveDraft>;
      if (parsed.caseId === caseId && parsed.mode === mode) {
        return { ...createInitialPulmDraft(caseId, mode), ...parsed };
      }
    }
  } catch {
    // ignore corrupted storage
  }
  return createInitialPulmDraft(caseId, mode);
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

interface PulmonologySimulationViewProps {
  pulmCase: PulmonologyCase;
  mode: PulmSimMode;
  language: Language;
  darkMode: boolean;
  onExit: () => void;
  onComplete: (record: SimulationRecord, score: number) => void;
}

export function PulmonologySimulationView({
  pulmCase,
  mode,
  language,
  darkMode,
  onExit,
  onComplete,
}: PulmonologySimulationViewProps) {
  const copy = COPY[language];
  const [draft, setDraft] = useState<PulmActiveDraft>(() => loadDraftForCase(pulmCase.id, mode));
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [diffInput, setDiffInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [retryingAi, setRetryingAi] = useState(false);
  const [aiCheckNotice, setAiCheckNotice] = useState<string | null>(null);
  const [aiDiagFeedback, setAiDiagFeedback] = useState<PulmAiOverrides['aiDiagnosis']>(null);
  const [aiTxFeedback, setAiTxFeedback] = useState<PulmAiOverrides['aiTreatment']>(null);
  const [evaluation, setEvaluation] = useState<PulmScoreEvaluation | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Practice-only AI Professor drawer
  const [profOpen, setProfOpen] = useState(false);
  const [profInput, setProfInput] = useState('');
  const [profLoading, setProfLoading] = useState(false);
  const [profMsgs, setProfMsgs] = useState<ProfMsg[]>([]);
  const autoSubmittedRef = useRef(false);
  const submittingRef = useRef(false);
  const completedRef = useRef(draft.submitted);

  const availableLabs = useMemo(() => getAvailablePulmLabs(pulmCase), [pulmCase]);
  const availableInsts = useMemo(() => getAvailablePulmInstrumentals(pulmCase), [pulmCase]);
  const imagingInsts = useMemo(
    () => availableInsts.filter((i) => i.id === 'cxr' || i.id === 'ct_chest' || i.id === 'ctpa'),
    [availableInsts],
  );
  const otherInsts = useMemo(
    () =>
      availableInsts.filter(
        (i) => i.id !== 'abg' && i.id !== 'cxr' && i.id !== 'ct_chest' && i.id !== 'ctpa',
      ),
    [availableInsts],
  );

  // Persist active simulation draft under medsim_pulm_* ONLY
  useEffect(() => {
    try {
      localStorage.setItem(PULM_ACTIVE_SIM_KEY, JSON.stringify(draft));
    } catch {
      // ignore quota errors
    }
  }, [draft]);

  // Re-evaluate report automatically if user switches AZ/TR after submitting
  useEffect(() => {
    if (draft.submitted) {
      const res = evaluatePulmonologySimulation(
        pulmCase,
        {
          coveredDomains: draft.coveredDomains,
          questionCount: draft.messages.filter((m) => m.role === 'user').length,
          examinedSystems: draft.examinedSystems,
          orderedLabs: draft.orderedLabs,
          orderedInstrumentals: draft.orderedInstrumentals,
          interpretationNotes: draft.interpretationNotes,
          differentialList: draft.differentialList,
          primaryDiagnosis: draft.primaryDiagnosis,
          immediateActions: draft.immediateActions,
          medications: draft.medications,
          interventions: draft.interventions,
          monitoringPlan: draft.monitoringPlan,
        },
        language,
        { aiDiagnosis: aiDiagFeedback, aiTreatment: aiTxFeedback },
      );
      setEvaluation(res);
    }
  }, [language, draft.submitted]);

  // Exam countdown timer
  useEffect(() => {
    if (mode !== 'exam' || draft.submitted) return;
    const timer = window.setInterval(() => {
      setDraft((prev) => {
        if (prev.submitted) return prev;
        if (prev.remainingSec <= 1) {
          return { ...prev, remainingSec: 0 };
        }
        return { ...prev, remainingSec: prev.remainingSec - 1 };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [mode, draft.submitted]);

  // Auto-submit when Exam timer hits zero
  useEffect(() => {
    if (mode === 'exam' && draft.remainingSec === 0 && !draft.submitted && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      void handleFinalSubmit();
    }
  }, [mode, draft.remainingSec, draft.submitted]);

  const setStage = (stage: PulmStageId) => {
    if (stage === 'report' && !draft.submitted) return;
    setDraft((prev) => ({ ...prev, stage }));
  };

  const toggleDomain = (domain: string) => {
    setDraft((prev) => ({
      ...prev,
      coveredDomains: prev.coveredDomains.includes(domain)
        ? prev.coveredDomains
        : [...prev.coveredDomains, domain],
    }));
  };

  const toggleExam = (sys: PulmExamSystem) => {
    setDraft((prev) => ({
      ...prev,
      examinedSystems: prev.examinedSystems.includes(sys)
        ? prev.examinedSystems
        : [...prev.examinedSystems, sys],
    }));
  };

  const orderLab = (id: string) => {
    if (!pulmCase.labResults[id]) return;
    setDraft((prev) => ({
      ...prev,
      orderedLabs: prev.orderedLabs.includes(id) ? prev.orderedLabs : [...prev.orderedLabs, id],
    }));
  };

  const orderInst = (id: string) => {
    if (!availableInsts.some((i) => i.id === id)) return;
    setDraft((prev) => ({
      ...prev,
      orderedInstrumentals: prev.orderedInstrumentals.includes(id)
        ? prev.orderedInstrumentals
        : [...prev.orderedInstrumentals, id],
    }));
  };

  const handleSendPatientChat = async () => {
    const q = chatInput.trim();
    if (!q || chatLoading) return;
    setChatError(null);
    setChatLoading(true);
    setChatInput('');
    const nextHistory = [...draft.messages, { role: 'user' as const, text: q }];
    setDraft((prev) => ({ ...prev, messages: nextHistory }));

    try {
      // STRICTLY BLIND context — ZERO diagnosis / answer key / referencePlan!
      const blindContext = buildBlindPulmPatientContext(pulmCase, language);
      const res = await fetch('/api/patient-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          caseContext: blindContext,
          history: draft.messages,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || copy.chatError);
      }
      const reply = typeof data.reply === 'string' ? data.reply : '';
      const newDomains = Array.isArray(data.coveredDomains) ? data.coveredDomains : [];
      setDraft((prev) => ({
        ...prev,
        messages: [...prev.messages, { role: 'patient', text: reply }],
        coveredDomains: Array.from(new Set([...prev.coveredDomains, ...newDomains])),
      }));
    } catch (err) {
      setChatError(err instanceof Error ? err.message : copy.chatError);
    } finally {
      setChatLoading(false);
    }
  };

  const handleCheckDiagnosisAi = async () => {
    if (mode === 'exam' || !draft.primaryDiagnosis.trim() || aiLoading) return;
    setAiLoading(true);
    setAiCheckNotice(null);
    try {
      const r = await postJsonWithTimeout<NonNullable<PulmAiOverrides['aiDiagnosis']>>(
        '/api/evaluate-diagnosis',
        {
          language,
          answerKey: {
            primaryDiagnosis: pulmCase.answerKey.primaryDiagnosis[language],
            icd10: pulmCase.answerKey.icd10,
            differentials: pulmCase.answerKey.differentials[language],
            diagnosticCriteria: pulmCase.answerKey.diagnosticCriteria[language],
            keyFindings: pulmCase.answerKey.keyFindings[language],
            explanation: pulmCase.answerKey.explanation[language],
          },
          submission: {
            primaryDiagnosis: draft.primaryDiagnosis,
            differentials: draft.differentialList,
            interpretationNotes: draft.interpretationNotes,
          },
        },
        { timeoutMs: PULM_EVAL_TIMEOUT_MS },
      );
      if (r.ok && r.data && typeof r.data.finalDiagnosisScore === 'number') {
        setAiDiagFeedback(r.data);
      } else {
        setAiCheckNotice(copy.aiCheckTimeout);
      }
    } finally {
      setAiLoading(false);
    }
  };

  const handleCheckTreatmentAi = async () => {
    if (mode === 'exam' || aiLoading) return;
    setAiLoading(true);
    setAiCheckNotice(null);
    try {
      const r = await postJsonWithTimeout<NonNullable<PulmAiOverrides['aiTreatment']>>(
        '/api/evaluate-treatment',
        {
          language,
          referencePlan: {
            immediateActions: pulmCase.referencePlan.immediateActions[language],
            medications: pulmCase.referencePlan.medications[language],
            interventions: pulmCase.referencePlan.interventions[language],
            monitoring: pulmCase.referencePlan.monitoring[language],
            contraindications: pulmCase.referencePlan.contraindications[language],
            criticalErrors: pulmCase.referencePlan.criticalErrors[language],
            disposition: pulmCase.referencePlan.disposition[language],
            evaluationCriteria: pulmCase.evaluationCriteria[language],
          },
          submission: {
            immediateActions: draft.immediateActions,
            medications: draft.medications,
            interventions: draft.interventions,
            monitoringPlan: draft.monitoringPlan,
          },
        },
        { timeoutMs: PULM_EVAL_TIMEOUT_MS },
      );
      if (r.ok && r.data && typeof r.data.treatmentScore === 'number') {
        setAiTxFeedback(r.data);
      } else {
        setAiCheckNotice(copy.aiCheckTimeout);
      }
    } finally {
      setAiLoading(false);
    }
  };

  const handleSendProfessor = async () => {
    const q = profInput.trim();
    if (!q || profLoading) return;
    setProfLoading(true);
    setProfInput('');
    const nextMsgs: ProfMsg[] = [...profMsgs, { role: 'user', text: q }];
    setProfMsgs(nextMsgs);
    try {
      const res = await fetch('/api/professor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language,
          specialty: 'Pulmonology',
          level: 'resident',
          mode: draft.submitted ? 'case_debrief' : 'practice_hint',
          message: draft.submitted
            ? `${q}\n[Case context: ${pulmCase.answerKey.primaryDiagnosis[language]}]`
            : `${q}\n[Patient presentation only: ${getBlindChiefComplaint(pulmCase, language)}, SpO2 ${pulmCase.vitals.spo2}%, RR ${pulmCase.vitals.rr}]`,
          history: profMsgs.map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', text: m.text })),
        }),
      });
      const data = await res.json();
      if (res.ok && data.reply) {
        setProfMsgs((prev) => [...prev, { role: 'professor', text: data.reply }]);
      }
    } catch {
      setProfMsgs((prev) => [
        ...prev,
        {
          role: 'professor',
          text: language === 'az' ? 'AI Professor cavabı alınmadı.' : 'AI Profesör yanıtı alınamadı.',
        },
      ]);
    } finally {
      setProfLoading(false);
    }
  };

  const buildSubmission = () => ({
    coveredDomains: draft.coveredDomains,
    questionCount: draft.messages.filter((m) => m.role === 'user').length,
    examinedSystems: draft.examinedSystems,
    orderedLabs: draft.orderedLabs,
    orderedInstrumentals: draft.orderedInstrumentals,
    interpretationNotes: draft.interpretationNotes,
    differentialList: draft.differentialList,
    primaryDiagnosis: draft.primaryDiagnosis,
    immediateActions: draft.immediateActions,
    medications: draft.medications,
    interventions: draft.interventions,
    monitoringPlan: draft.monitoringPlan,
  });

  const handleFinalSubmit = async () => {
    if (submittingRef.current || completedRef.current || draft.submitted) return;
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const outcome = await evaluatePulmWithFallback({
        pulmCase,
        submission: buildSubmission(),
        lang: language,
        existingAiDiag: aiDiagFeedback,
        existingAiTx: aiTxFeedback,
        timeoutMs: PULM_EVAL_TIMEOUT_MS,
      });

      if (!outcome.ok) {
        setSubmitError(outcome.errorMessage);
        return;
      }

      setAiDiagFeedback(outcome.aiDiagnosis);
      setAiTxFeedback(outcome.aiTreatment);
      setEvaluation(outcome.evaluation);
      setDraft((prev) => ({
        ...prev,
        submitted: true,
        stage: 'report',
        evalSource: outcome.evalSource,
        evalNotice: outcome.notice,
      }));

      if (!completedRef.current) {
        completedRef.current = true;
        const durationSec = Math.max(1, Math.round((Date.now() - draft.startedAt) / 1000));
        const record: SimulationRecord = {
          id: `pulm-${pulmCase.id}-${Date.now()}`,
          caseId: pulmCase.id,
          caseTitle: pulmCase.title,
          specialtyId: 'pulmonology',
          completedAt: new Date().toISOString(),
          durationSec,
          score: outcome.evaluation.total,
          isCorrect: outcome.evaluation.isPrimaryCorrect,
          mode: mode === 'exam' ? 'exam' : 'clinical',
          breakdown: outcome.evaluation.toRecordBreakdown(),
        };
        onComplete(record, outcome.evaluation.total);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleRetryAiEvaluation = async () => {
    if (submittingRef.current || retryingAi || !draft.submitted) return;
    submittingRef.current = true;
    setRetryingAi(true);
    try {
      const outcome = await evaluatePulmWithFallback({
        pulmCase,
        submission: buildSubmission(),
        lang: language,
        existingAiDiag: aiDiagFeedback,
        existingAiTx: aiTxFeedback,
        timeoutMs: PULM_EVAL_TIMEOUT_MS,
      });
      if (!outcome.ok) {
        setSubmitError(outcome.errorMessage);
        return;
      }
      setAiDiagFeedback(outcome.aiDiagnosis);
      setAiTxFeedback(outcome.aiTreatment);
      setEvaluation(outcome.evaluation);
      setDraft((prev) => ({
        ...prev,
        evalSource: outcome.evalSource,
        evalNotice: outcome.notice,
      }));
    } finally {
      submittingRef.current = false;
      setRetryingAi(false);
    }
  };

  const addDifferential = () => {
    const val = diffInput.trim();
    if (!val) return;
    if (!draft.differentialList.includes(val)) {
      setDraft((prev) => ({ ...prev, differentialList: [...prev.differentialList, val] }));
    }
    setDiffInput('');
  };

  const stageIdx = STAGE_ORDER.indexOf(draft.stage);
  const v = pulmCase.vitals;

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{copy.backToList}</span>
        </button>

        <div className="flex items-center gap-2">
          {mode === 'exam' && !draft.submitted && (
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-mono text-xs font-bold border ${
                draft.remainingSec < 180
                  ? 'border-red-400 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                  : 'border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{formatClock(draft.remainingSec)}</span>
            </div>
          )}

          {mode === 'practice' && (
            <button
              type="button"
              onClick={() => setProfOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-300 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 text-xs font-semibold cursor-pointer"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>{copy.aiProfToggle}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mode Banner */}
      <div
        className={`px-4 py-2.5 rounded-lg border text-xs font-medium flex items-center gap-2 ${
          mode === 'exam'
            ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
            : 'border-teal-200 dark:border-teal-900 bg-teal-50/70 dark:bg-teal-950/20 text-teal-900 dark:text-teal-200'
        }`}
      >
        {mode === 'exam' ? <Clock className="w-4 h-4 shrink-0" /> : <GraduationCap className="w-4 h-4 shrink-0" />}
        <span>{mode === 'exam' ? copy.examBanner : copy.practiceBanner}</span>
      </div>

      {/* Blind Patient Header (NO diseaseName / answerKey!) */}
      <div className="p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            {mode === 'exam' && !draft.submitted ? (
              <span className="font-mono font-bold text-teal-700 dark:text-teal-400">
                {getNeutralCaseBadge(pulmCase.patientId, language)}
              </span>
            ) : (
              <>
                <span className="font-mono font-bold text-teal-700 dark:text-teal-400">{pulmCase.patientId}</span>
                <span>·</span>
                <span>{getPulmonologyCategoryLabel(pulmCase.categoryId, language)}</span>
              </>
            )}
            <span>·</span>
            <span>{getPulmonologyDifficultyLabel(pulmCase.difficulty, language)}</span>
            {pulmCase.isEmergency && (
              <span className="px-2 py-0.5 rounded bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 font-semibold text-[11px]">
                {language === 'az' ? 'Təcili' : 'Acil'}
              </span>
            )}
          </div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            {pulmCase.patientName} — {pulmCase.age} {language === 'az' ? 'yaş' : 'yaş'},{' '}
            {pulmCase.sex === 'male' ? (language === 'az' ? 'kişi' : 'erkek') : language === 'az' ? 'qadın' : 'kadın'} ({pulmCase.weightKg} kg)
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">{getBlindChiefComplaint(pulmCase, language)}</p>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 shrink-0">
          {[
            { label: 'TA', val: `${v.bpSys}/${v.bpDia}` },
            { label: 'HR', val: `${v.hr}` },
            { label: 'RR', val: `${v.rr}`, warn: v.rr > 24 },
            { label: 'SpO₂', val: `${v.spo2}%`, warn: v.spo2 < 92 },
            { label: 'Temp', val: `${v.temp.toFixed(1)}°`, warn: v.temp >= 38 },
            { label: language === 'az' ? 'Saat' : 'Saat', val: pulmCase.arrivalTime },
          ].map((item) => (
            <div
              key={item.label}
              className={`px-2.5 py-1.5 rounded-lg border text-center ${
                item.warn
                  ? 'border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40'
              }`}
            >
              <div className="text-[10px] text-slate-500">{item.label}</div>
              <div className={`text-xs font-mono font-bold tabular-nums ${item.warn ? 'text-red-700 dark:text-red-300' : 'text-slate-900 dark:text-white'}`}>
                {item.val}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 12-Stage Scrollable Step Bar */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {STAGE_ORDER.map((id) => {
          const active = draft.stage === id;
          const locked = id === 'report' && !draft.submitted;
          return (
            <button
              key={id}
              type="button"
              disabled={locked}
              onClick={() => setStage(id)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors border ${
                active
                  ? 'bg-teal-700 text-white border-teal-700 cursor-pointer'
                  : locked
                  ? 'border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-teal-500 cursor-pointer'
              }`}
            >
              {STAGE_LABELS[id][language]}
            </button>
          );
        })}
      </div>

      {/* Practice-only AI Professor Panel */}
      {mode === 'practice' && profOpen && (
        <div className="p-4 rounded-xl border border-teal-300 dark:border-teal-800 bg-white dark:bg-slate-900 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-teal-800 dark:text-teal-300 flex items-center gap-2">
              <GraduationCap className="w-4 h-4" />
              <span>{copy.aiProfTitle}</span>
            </h3>
            <button type="button" onClick={() => setProfOpen(false)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="max-h-48 overflow-y-auto space-y-2">
            {profMsgs.map((m, idx) => (
              <div
                key={idx}
                className={`p-2.5 rounded-lg text-xs leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-teal-700 text-white ml-8'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 mr-8'
                }`}
              >
                {m.text}
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={profInput}
              onChange={(e) => setProfInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleSendProfessor()}
              placeholder={copy.aiProfPlaceholder}
              className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />
            <button
              type="button"
              disabled={profLoading}
              onClick={() => void handleSendProfessor()}
              className="px-3 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {profLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : copy.send}
            </button>
          </div>
        </div>
      )}

      {/* STAGE CONTENT */}
      <div className="p-5 sm:p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
        {draft.stage === 'presentation' && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Wind className="w-5 h-5 text-teal-600" />
              <span>{STAGE_LABELS.presentation[language]}</span>
            </h2>
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {getBlindInitialSummary(pulmCase, language)}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">{copy.condition}</div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white mt-0.5">{getBlindGeneralCondition(pulmCase, language)}</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">{copy.consciousness}</div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white mt-0.5">{pulmCase.consciousness[language]}</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">{copy.arrival}</div>
                <div className="text-xs font-mono font-semibold text-slate-900 dark:text-white mt-0.5">{pulmCase.arrivalTime}</div>
              </div>
            </div>
          </div>
        )}

        {draft.stage === 'anamnesis' && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{STAGE_LABELS.anamnesis[language]}</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {ANAM_DOMAINS.map((d) => {
                const asked = draft.coveredDomains.includes(d);
                return (
                  <div
                    key={d}
                    className={`p-3.5 rounded-xl border transition-colors ${
                      asked
                        ? 'border-teal-300 dark:border-teal-800 bg-teal-50/40 dark:bg-teal-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">{DOMAIN_LABELS[d][language]}</span>
                      {asked ? (
                        <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> {copy.asked}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleDomain(d)}
                          className="px-2.5 py-1 rounded bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          {copy.askAnamnesis}
                        </button>
                      )}
                    </div>
                    {asked && (
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {pulmCase.patientFacts[d][language]}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {draft.stage === 'patient_chat' && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-teal-600" />
              <span>{STAGE_LABELS.patient_chat[language]}</span>
            </h2>
            <div className="min-h-[240px] max-h-[380px] overflow-y-auto p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 space-y-3">
              {draft.messages.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-10">{copy.chatEmpty}</p>
              ) : (
                draft.messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-xl text-sm leading-relaxed max-w-[85%] ${
                      m.role === 'user'
                        ? 'ml-auto bg-teal-700 text-white'
                        : 'mr-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {m.text}
                  </div>
                ))
              )}
              {chatLoading && (
                <div className="inline-flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>...</span>
                </div>
              )}
            </div>
            {chatError && (
              <div className="p-2.5 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                {chatError}
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void handleSendPatientChat()}
                placeholder={copy.chatPlaceholder}
                className="flex-1 px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
              <button
                type="button"
                disabled={chatLoading || !chatInput.trim()}
                onClick={() => void handleSendPatientChat()}
                className="px-4 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{copy.send}</span>
              </button>
            </div>
          </div>
        )}

        {draft.stage === 'physical_exam' && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Stethoscope className="w-5 h-5 text-teal-600" />
              <span>{STAGE_LABELS.physical_exam[language]}</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(Object.keys(PULM_EXAM_LABELS) as PulmExamSystem[]).map((sys) => {
                const done = draft.examinedSystems.includes(sys);
                return (
                  <div
                    key={sys}
                    className={`p-3.5 rounded-xl border ${
                      done
                        ? 'border-teal-300 dark:border-teal-800 bg-teal-50/40 dark:bg-teal-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">{PULM_EXAM_LABELS[sys][language]}</span>
                      {done ? (
                        <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> {copy.examined}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleExam(sys)}
                          className="px-2.5 py-1 rounded bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          {copy.examineBtn}
                        </button>
                      )}
                    </div>
                    {done && (
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {pulmCase.examFindings[sys][language]}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {draft.stage === 'labs' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FlaskConical className="w-5 h-5 text-teal-600" />
                <span>{STAGE_LABELS.labs[language]}</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{copy.labHint}</p>
            </div>
            {availableLabs.length === 0 ? (
              <p className="text-sm text-slate-500">{copy.noLabs}</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {availableLabs.map((lab) => {
                  const res = pulmCase.labResults[lab.id];
                  const isOrdered = draft.orderedLabs.includes(lab.id);
                  const tone =
                    res.status === 'critical'
                      ? 'text-red-700 dark:text-red-300 border-red-300 dark:border-red-800 bg-red-50/50 dark:bg-red-950/20'
                      : res.status === 'high' || res.status === 'low'
                      ? 'text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20'
                      : 'text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20';

                  return (
                    <div
                      key={lab.id}
                      className={`p-3.5 rounded-xl border ${
                        isOrdered ? tone : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-white">{lab.name[language]}</div>
                          <div className="text-[11px] text-slate-500">
                            {lab.referenceRange} {lab.unit}
                          </div>
                        </div>
                        {isOrdered ? (
                          <span className="font-mono text-sm font-bold tabular-nums">{res.value}</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => orderLab(lab.id)}
                            className="px-2.5 py-1 rounded bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold cursor-pointer shrink-0"
                          >
                            {copy.orderBtn}
                          </button>
                        )}
                      </div>
                      {isOrdered && res.note[language] && (
                        <p className="text-xs text-slate-700 dark:text-slate-300 mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                          {res.note[language]}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {draft.stage === 'abg' && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Activity className="w-5 h-5 text-teal-600" />
              <span>{STAGE_LABELS.abg[language]}</span>
            </h2>
            {draft.orderedInstrumentals.includes('abg') ? (
              <PulmAbgCard abg={pulmCase.abg} language={language} revealInterpretation={mode === 'practice' || draft.submitted} />
            ) : (
              <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-3">
                <p className="text-sm text-slate-600 dark:text-slate-300">{copy.abgEmpty}</p>
                <button
                  type="button"
                  onClick={() => orderInst('abg')}
                  className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                >
                  {copy.orderBtn}: ABG
                </button>
              </div>
            )}
          </div>
        )}

        {draft.stage === 'spirometry_inst' && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Wind className="w-5 h-5 text-teal-600" />
              <span>{STAGE_LABELS.spirometry_inst[language]}</span>
            </h2>
            {otherInsts.length === 0 ? (
              <p className="text-sm text-slate-500">{copy.noOtherInst}</p>
            ) : (
              <div className="space-y-4">
                {otherInsts.map((inst) => {
                  const ordered = draft.orderedInstrumentals.includes(inst.id);
                  const res = pulmCase.instrumentalResults[inst.id];
                  return (
                    <div key={inst.id} className="space-y-2">
                      <div className="flex items-center justify-between gap-2 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">{inst.name[language]}</span>
                        {ordered ? (
                          <span className="text-xs font-semibold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> {copy.ordered}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => orderInst(inst.id)}
                            className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            {copy.orderBtn}
                          </button>
                        )}
                      </div>

                      {ordered && inst.id === 'spirometry' && pulmCase.spirometry && (
                        <PulmSpirometryCard
                          spirometry={pulmCase.spirometry}
                          language={language}
                          revealInterpretation={mode === 'practice' || draft.submitted}
                        />
                      )}
                      {ordered && inst.id === 'ecg' && (
                        <div className="space-y-2">
                          <EcgViewer
                            pattern={pulmCase.ecgPattern}
                            hr={pulmCase.vitals.hr}
                            language={language}
                            darkMode={darkMode}
                            interpretation={mode === 'practice' || draft.submitted ? pulmCase.ecgDescription[language] : undefined}
                          />
                        </div>
                      )}
                      {ordered && inst.id !== 'spirometry' && inst.id !== 'ecg' && res && (
                        <div className="p-3.5 rounded-xl border border-teal-200 dark:border-teal-900 bg-teal-50/30 dark:bg-teal-950/20 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          {res.summary[language]}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {draft.stage === 'imaging' && (
          <div className="space-y-5">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ScanLine className="w-5 h-5 text-teal-600" />
              <span>{STAGE_LABELS.imaging[language]}</span>
            </h2>
            {imagingInsts.length === 0 ? (
              <p className="text-sm text-slate-500">{copy.noImaging}</p>
            ) : (
              <div className="space-y-4">
                {imagingInsts.map((inst) => {
                  const ordered = draft.orderedInstrumentals.includes(inst.id);
                  const res = pulmCase.instrumentalResults[inst.id];
                  const modality = inst.id === 'cxr' ? 'cxr' : inst.id === 'ctpa' ? 'ctpa' : 'ct';
                  const pattern =
                    res?.imagingPattern ??
                    (inst.id === 'cxr' ? pulmCase.cxrPattern : pulmCase.ctPattern ?? pulmCase.cxrPattern);

                  return (
                    <div key={inst.id} className="space-y-2">
                      {!ordered ? (
                        <div className="p-5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-white">{inst.name[language]}</div>
                            <p className="text-xs text-slate-500 mt-0.5">{copy.imagingEmpty}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => orderInst(inst.id)}
                            className="px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            {copy.orderBtn}
                          </button>
                        </div>
                      ) : (
                        <PulmRadiologyCard
                          modality={modality}
                          pattern={pattern}
                          status={res?.status ?? 'abnormal'}
                          summary={res?.summary[language] ?? ''}
                          language={language}
                          revealSummary={mode === 'practice' || draft.submitted}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-1.5 pt-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {copy.interpLabel}
              </label>
              <textarea
                rows={3}
                value={draft.interpretationNotes}
                onChange={(e) => setDraft((prev) => ({ ...prev, interpretationNotes: e.target.value }))}
                placeholder={copy.interpPlaceholder}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
          </div>
        )}

        {draft.stage === 'differential' && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{STAGE_LABELS.differential[language]}</h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={diffInput}
                onChange={(e) => setDiffInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addDifferential()}
                placeholder={copy.addDiffPlaceholder}
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
              <button
                type="button"
                onClick={addDifferential}
                className="px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{copy.add}</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {draft.differentialList.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-300 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/30 text-xs font-medium text-teal-900 dark:text-teal-200"
                >
                  <span>{item}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        differentialList: prev.differentialList.filter((d) => d !== item),
                      }))
                    }
                    className="text-teal-700 hover:text-red-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}

        {draft.stage === 'diagnosis' && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{STAGE_LABELS.diagnosis[language]}</h2>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">{copy.primaryDxLabel}</label>
              <input
                type="text"
                value={draft.primaryDiagnosis}
                onChange={(e) => setDraft((prev) => ({ ...prev, primaryDiagnosis: e.target.value }))}
                placeholder={copy.primaryDxPlaceholder}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>

            {mode === 'practice' && (
              <div className="space-y-3">
                <button
                  type="button"
                  disabled={aiLoading || !draft.primaryDiagnosis.trim()}
                  onClick={() => void handleCheckDiagnosisAi()}
                  className="px-3.5 py-2 rounded-lg border border-teal-600 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {aiLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{copy.checkWithAi}</span>
                </button>
                {aiCheckNotice && (
                  <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
                    {aiCheckNotice}
                  </p>
                )}
                {aiDiagFeedback && (
                  <div className="p-3.5 rounded-xl border border-teal-200 dark:border-teal-900 bg-teal-50/40 dark:bg-teal-950/20 text-xs space-y-1">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {aiDiagFeedback.isPrimaryCorrect
                        ? language === 'az' ? 'Diaqnoz istiqaməti doğrudur' : 'Tanı yönü doğru'
                        : language === 'az' ? 'Diaqnozu dəqiqləşdirin' : 'Tanıyı gözden geçirin'}
                    </p>
                    <p className="text-slate-700 dark:text-slate-300">{aiDiagFeedback.summary}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {draft.stage === 'treatment' && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{STAGE_LABELS.treatment[language]}</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">{copy.immLabel}</label>
                <textarea
                  rows={3}
                  value={draft.immediateActions}
                  onChange={(e) => setDraft((prev) => ({ ...prev, immediateActions: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">{copy.medsLabel}</label>
                <textarea
                  rows={3}
                  value={draft.medications}
                  onChange={(e) => setDraft((prev) => ({ ...prev, medications: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">{copy.intervLabel}</label>
                <textarea
                  rows={3}
                  value={draft.interventions}
                  onChange={(e) => setDraft((prev) => ({ ...prev, interventions: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">{copy.monLabel}</label>
                <textarea
                  rows={3}
                  value={draft.monitoringPlan}
                  onChange={(e) => setDraft((prev) => ({ ...prev, monitoringPlan: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
            </div>

            {mode === 'practice' && (
              <div className="space-y-3">
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => void handleCheckTreatmentAi()}
                  className="px-3.5 py-2 rounded-lg border border-teal-600 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {aiLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{copy.checkWithAi}</span>
                </button>
                {aiCheckNotice && (
                  <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
                    {aiCheckNotice}
                  </p>
                )}
                {aiTxFeedback && (
                  <div className="p-3.5 rounded-xl border border-teal-200 dark:border-teal-900 bg-teal-50/40 dark:bg-teal-950/20 text-xs text-slate-700 dark:text-slate-300">
                    {aiTxFeedback.feedback}
                  </div>
                )}
              </div>
            )}
            {submitError && (
              <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}
          </div>
        )}

        {draft.stage === 'report' && evaluation && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileCheck2 className="w-5 h-5 text-teal-600" />
                  <span>{copy.finalScore}</span>
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                  {copy.targetDiagnosis}: <strong className="text-slate-900 dark:text-white">{pulmCase.answerKey.primaryDiagnosis[language]}</strong>{' '}
                  <span className="font-mono text-xs text-slate-500">({pulmCase.answerKey.icd10})</span>
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold border ${
                      draft.evalSource === 'gemini'
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                        : draft.evalSource === 'partial_fallback'
                        ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                        : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {draft.evalSource === 'gemini'
                      ? copy.evalSourceGemini
                      : draft.evalSource === 'partial_fallback'
                      ? copy.evalSourcePartial
                      : copy.evalSourceLocal}
                  </span>
                  {draft.evalSource !== 'gemini' &&
                    (draft.primaryDiagnosis.trim() ||
                      draft.immediateActions.trim() ||
                      draft.medications.trim() ||
                      draft.interventions.trim()) && (
                      <button
                        type="button"
                        disabled={retryingAi}
                        onClick={() => void handleRetryAiEvaluation()}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-teal-600 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {retryingAi && <Loader2 className="w-3 h-3 animate-spin" />}
                        <span>{retryingAi ? copy.retryingAi : copy.retryAiBtn}</span>
                      </button>
                    )}
                </div>
              </div>
              <div className="text-right">
                <div className="text-4xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400">
                  {evaluation.total}<span className="text-lg text-slate-400">/100</span>
                </div>
              </div>
            </div>

            {draft.evalNotice && (
              <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{draft.evalNotice.message[language]}</span>
              </div>
            )}

            {/* 8-category Pulmonology score breakdown */}
            <div className="space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{copy.categoryBreakdown}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {(Object.keys(evaluation.limits) as PulmScoreCategoryKey[]).map((key) => {
                  const val = evaluation.categories[key];
                  const max = evaluation.limits[key];
                  const pct = Math.round((val / max) * 100);
                  return (
                    <div key={key} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-600 dark:text-slate-300">{PULM_SCORE_LABELS[key][language]}</span>
                        <span className="font-mono font-bold text-slate-900 dark:text-white">{val}/{max}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full rounded-full bg-teal-600" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Feedback lists */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {evaluation.strengths.length > 0 && (
                <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-1.5">
                  <div className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> {copy.strengths}
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {evaluation.strengths.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
              )}

              {evaluation.criticalSafetyErrors.length > 0 && (
                <div className="p-4 rounded-xl border border-red-300 dark:border-red-900 bg-red-50/50 dark:bg-red-950/20 space-y-1.5">
                  <div className="font-semibold text-red-800 dark:text-red-300 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4" /> {copy.safetyErrors}
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-red-800 dark:text-red-200">
                    {evaluation.criticalSafetyErrors.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
              )}

              {evaluation.missedOpportunities.length > 0 && (
                <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/40 dark:bg-amber-950/20 space-y-1.5">
                  <div className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" /> {copy.missed}
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {evaluation.missedOpportunities.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
              )}

              {(evaluation.diagnosticErrors.length > 0 || evaluation.treatmentErrors.length > 0) && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 space-y-1.5">
                  <div className="font-semibold text-slate-900 dark:text-white">{copy.dxErrors} / {copy.txErrors}</div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {[...evaluation.diagnosticErrors, ...evaluation.treatmentErrors].map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
              )}
            </div>

            {evaluation.aiSummary && (
              <div className="p-4 rounded-xl border border-teal-200 dark:border-teal-900 bg-teal-50/30 dark:bg-teal-950/20 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <strong className="text-slate-900 dark:text-white">AI: </strong>{evaluation.aiSummary}
              </div>
            )}

            {/* Answer Key & Reference Plan (ONLY revealed after submit) */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4 text-xs">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{copy.answerKeyTitle}</h3>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{pulmCase.answerKey.explanation[language]}</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="font-semibold text-slate-900 dark:text-white">{copy.keyFindings}</div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {pulmCase.answerKey.keyFindings[language].map((x, i) => <li key={i}>{x}</li>)}
                  </ul>
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="font-semibold text-slate-900 dark:text-white">{copy.differentials}</div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {pulmCase.answerKey.differentials[language].map((x, i) => <li key={i}>{x}</li>)}
                  </ul>
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="font-semibold text-slate-900 dark:text-white">{copy.refPlan}</div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {[
                      ...pulmCase.referencePlan.immediateActions[language],
                      ...pulmCase.referencePlan.medications[language],
                      ...pulmCase.referencePlan.interventions[language],
                    ].map((x, i) => <li key={i}>{x}</li>)}
                  </ul>
                </div>
                <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50/30 dark:bg-red-950/20 space-y-1.5">
                  <div className="font-semibold text-red-800 dark:text-red-300">{copy.contraindications}</div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                    {pulmCase.referencePlan.contraindications[language].map((x, i) => <li key={i}>{x}</li>)}
                  </ul>
                </div>
              </div>

              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="font-semibold text-slate-900 dark:text-white">{copy.evalCriteria}</div>
                <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                  {pulmCase.evaluationCriteria[language].map((x, i) => <li key={i}>{x}</li>)}
                </ul>
              </div>

              <div className="text-[11px] text-slate-500">
                <strong>{copy.refs}: </strong>{pulmCase.medicalReferences.join(' · ')}
              </div>
            </div>
          </div>
        )}

        {/* Stage Footer Navigation */}
        {draft.stage !== 'report' && (
          <div className="pt-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={stageIdx <= 0}
              onClick={() => stageIdx > 0 && setStage(STAGE_ORDER[stageIdx - 1])}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{copy.prevStage}</span>
            </button>

            {draft.stage === 'treatment' ? (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleFinalSubmit()}
                className="px-5 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{submitting ? copy.submitting : copy.finishSubmit}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStage(STAGE_ORDER[Math.min(STAGE_ORDER.length - 2, stageIdx + 1)])}
                className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{copy.nextStage}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
