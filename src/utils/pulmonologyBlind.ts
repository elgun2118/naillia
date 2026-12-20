import type { PulmonologyCase } from '../data/pulmonologyCategories';
import type { Language } from '../types/medsim';

/**
 * Neutralized presenting complaints ONLY for cases whose raw `chiefComplaint`
 * accidentally discloses a target diagnosis, late lab/imaging value, or test count.
 * Uses strictly patient-reported symptoms / observable intake facts — zero fabrication.
 */
const BLIND_CHIEF_COMPLAINT_OVERRIDES: Record<string, { az: string; tr: string }> = {
  'PM-017': {
    az: 'Tez-tez təkrarlanan təngnəfəslik və bəlğəmli öskürək tutmaları',
    tr: 'Sık tekrarlayan nefes darlığı ve balgamlı öksürük atakları',
  },
  'PM-036': {
    az: 'Yüksək qızdırma və artan oksigen tələbatı',
    tr: 'Yüksek ateş ve artan oksijen ihtiyacı',
  },
  'PM-041': {
    az: '8 aydır tədricən artan pilləkən təngnəfəsliyi',
    tr: '8 aydır giderek artan efor dispnesi',
  },
  'PM-046': {
    az: 'Qara nəcis (melena), halsızlıq və qəfil boğulma',
    tr: 'Siyah dışkılama (melena), halsizlik ve ani dispne',
  },
  'PM-053': {
    az: 'Yüngül təngnəfəslik və sağ tərəfli döş ağırlığı',
    tr: 'Hafif nefes darlığı ve sağ taraflı göğüs ağırlığı',
  },
  'PM-067': {
    az: 'Profilaktik müayinə sonrası əlavə qiymətləndirmə üçün müraciət',
    tr: 'Rutin kontrol sonrası ileri değerlendirme için başvuru',
  },
  'PM-069': {
    az: 'Son 1 ildə təkrarlanan sağ tərəfli qızdırmalı öskürək və üzün qızarması',
    tr: 'Son 1 yılda tekrarlayan sağ taraflı ateşli öksürük ve yüzde kızarma',
  },
  'PM-073': {
    az: 'Əvvəlki müalicə yarımçıq qaldıqdan sonra öskürəyin qayıtması',
    tr: 'Önceki tedavi yarım kaldıktan sonra öksürüğün tekrarlaması',
  },
  'PM-077': {
    az: '6 həftədir quru öskürək, arıqlama və qızdırma',
    tr: '6 haftadır kuru öksürük, kilo kaybı ve ateş',
  },
  'PM-089': {
    az: 'Ağır infeksiya sonrası kəskin artan təngnəfəslik və boğulma',
    tr: 'Ağır enfeksiyon sonrası hızla artan nefes darlığı ve solunum sıkıntısı',
  },
  'PM-094': {
    az: '2 saatdır davam edən ağır boğulma — xışıltı azalıb, lakin huş bulanır',
    tr: '2 saattir süren ağır nefes darlığı — hırıltı azalmış ancak bilinç bulanıyor',
  },
  'PM-100': {
    az: '6 aydır tədricən artan təngnəfəslik və qızdırmasız öskürək',
    tr: '6 aydır giderek artan nefes darlığı ve ateşsiz öksürük',
  },
};

/**
 * Returns a strictly blind chief complaint grounded in the patient's own intake complaints.
 * Never alters the underlying case database.
 */
export function getBlindChiefComplaint(c: PulmonologyCase, lang: Language): string {
  const override = BLIND_CHIEF_COMPLAINT_OVERRIDES[c.patientId];
  if (override) return override[lang];
  return c.chiefComplaint[lang];
}

/**
 * Neutralized general condition ONLY for cases whose raw `generalCondition`
 * discloses an airway/ICU intervention (e.g. PM-089: intubated).
 */
const BLIND_GENERAL_CONDITION_OVERRIDES: Record<string, { az: string; tr: string }> = {
  'PM-089': {
    az: 'Kritik',
    tr: 'Kritik',
  },
};

export function getBlindGeneralCondition(c: PulmonologyCase, lang: Language): string {
  const override = BLIND_GENERAL_CONDITION_OVERRIDES[c.patientId];
  if (override) return override[lang];
  return c.generalCondition[lang];
}

/**
 * Builds a strictly blind, intake-only initial summary for ANY of the 100 pulmonology cases.
 * Uses ONLY observable admission facts already present on the case:
 * - age, sex
 * - admission urgency (emergency vs outpatient/clinic)
 * - blind chief complaint
 * - observable general condition and arrival time
 *
 * Intentionally excludes raw `c.initialSummary` because the legacy batch files contain
 * target diagnoses, late lab/ABG/imaging/BAL/PSG/RHC findings, and treatment hints.
 * Does NOT fabricate any new symptom, lab value, diagnosis, or treatment.
 */
export function getBlindInitialSummary(c: PulmonologyCase, lang: Language): string {
  const cc = getBlindChiefComplaint(c, lang);
  const cond = getBlindGeneralCondition(c, lang).trim();
  const hasCond = cond.length > 0;

  if (lang === 'tr') {
    const sexLabel = c.sex === 'male' ? 'erkek' : 'kadın';
    const setting = c.isEmergency ? 'acil servise' : 'polikliniğe';
    const condSentence = hasCond ? ` İlk gözlemde genel durum: ${cond}.` : '';
    return `${c.age} yaşında ${sexLabel} hasta "${cc}" şikayetiyle saat ${c.arrivalTime}’de ${setting} başvurdu.${condSentence}`;
  }

  const sexLabel = c.sex === 'male' ? 'kişi' : 'qadın';
  const setting = c.isEmergency ? 'təcili yardım şöbəsinə' : 'ambulator qəbula';
  const condSentence = hasCond ? ` İlkin müşahidədə ümumi vəziyyət: ${cond}.` : '';
  return `${c.age} yaşlı ${sexLabel} pasiyent “${cc}” şikayəti ilə saat ${c.arrivalTime}-da ${setting} müraciət edib.${condSentence}`;
}

/**
 * Neutral placeholder badge used in Exam mode so students cannot infer the diagnosis
 * from the disease category name.
 */
export function getNeutralCaseBadge(patientId: string, lang: Language): string {
  return lang === 'tr' ? `Klinik olgu · ${patientId}` : `Klinik hal · ${patientId}`;
}
