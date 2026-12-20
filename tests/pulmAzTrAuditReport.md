# MEDSIM — Pulmonologiya: 121 AZ/TR siyahı uzunluğu fərqinin auditi (yalnız oxuma)

Bu sənəd `PM-001`–`PM-069` hallarına **heç bir dəyişiklik etmədən** aparılan faktiki yoxlamanın nəticəsidir.

## Ümumi nəticə
- **Ümumi fərq sayı:** **121** (`PM-001`–`PM-069` aralığında)
- **Təsirə məruz qalan hallar:** **46** (hamısında `AZ > TR`; `TR > AZ` sayı **0**)
- **Batch 4 (`PM-070`–`PM-100`) fərq sayı:** **0**

## Batch üzrə bölgü
| Batch | Hal aralığı | Fərq sayı |
|---|---|---:|
| Batch 1 (`pulmonologyBatch1_AsthmaCopd.ts`) | PM-001–PM-024 | 2 |
| Batch 2 (`pulmonologyBatch2_PnaPe.ts`) | PM-025–PM-046 | 47 |
| Batch 3 (`pulmonologyBatch3_PleuralPtxCa.ts`) | PM-047–PM-069 | 72 |
| Batch 4 (`pulmonologyBatch4_TbBronchiectasisIldAcuteRfOther.ts`) | PM-070–PM-100 | 0 |

## Sahələr üzrə bölgü
| Sahə | Fərq sayı |
|---|---:|
| `evaluationCriteria` | 43 |
| `answerKey.diagnosticCriteria` | 33 |
| `answerKey.keyFindings` | 31 |
| `answerKey.differentials` | 8 |
| `referencePlan.criticalErrors` | 4 |
| `referencePlan.medications` | 2 |
| `immediateActions`, `interventions`, `furtherTests`, `contraindications` | 0 |

## Uzunluq fərqlərinin (`AZ -> TR`) bölgüsü
- `3 -> 2`: **82**
- `3 -> 1`: **21**
- `2 -> 1`: **16**
- `4 -> 3`: **1** (`PM-029`)
- `4 -> 2`: **1** (`PM-051`)

## Səbəb təhlili
1. **Müəlliflik zamanı TR siyahılarının qısaldılması (əsas səbəb):** 119 fərqdə TR siyahısı AZ-dəki 1–2 ayrı klinik maddəni buraxaraq qısaldılmış xülasə kimi yazılıb (məs.: `PM-017` `criticalErrors` `2->1`, `PM-043` `evaluationCriteria` `3->1`, `PM-058` `keyFindings` `3->1`, `PM-069` `evaluationCriteria` `3->1`).
2. **Maddələrin birləşdirilməsi (2 fərq):** `referencePlan.medications` sahəsində `PM-030` (`2->1`: iki antibiotikin `+` ilə bir sətirdə yazılması) və `PM-036` (`3->1`: meropenem + vankomisin/linezolid birləşdirilib, amikasin maddəsi çıxarılıb).
3. **Texniki / struktur xəta:** **Yoxdur.** `pulmBatchHelper.ts` ciddi `ListPair = [string[], string[]]` tipindən istifadə edir və heç bir siyahını avtomatik kəsmir.

## Təsirə məruz qalan bütün hallar və sahələr (46 hal / 121 fərq)
- `PM-017`: `referencePlan.criticalErrors(2->1)`
- `PM-023`: `evaluationCriteria(3->2)`
- `PM-025`: `referencePlan.criticalErrors(2->1)`
- `PM-026`: `referencePlan.criticalErrors(2->1)`
- `PM-027`: `evaluationCriteria(2->1)`
- `PM-029`: `answerKey.diagnosticCriteria(4->3)`, `evaluationCriteria(3->2)`
- `PM-030`: `answerKey.keyFindings(3->2)`, `referencePlan.medications(2->1)`, `referencePlan.criticalErrors(2->1)`, `evaluationCriteria(3->2)`
- `PM-031`: `evaluationCriteria(3->1)`
- `PM-032`: `answerKey.diagnosticCriteria(3->2)`, `evaluationCriteria(3->2)`
- `PM-033`: `answerKey.diagnosticCriteria(3->2)`, `evaluationCriteria(3->2)`
- `PM-034`: `answerKey.diagnosticCriteria(3->2)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->1)`
- `PM-035`: `answerKey.diagnosticCriteria(3->2)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->1)`
- `PM-036`: `answerKey.diagnosticCriteria(3->2)`, `answerKey.keyFindings(3->2)`, `referencePlan.medications(3->1)`, `evaluationCriteria(3->2)`
- `PM-037`: `answerKey.diagnosticCriteria(3->2)`, `evaluationCriteria(3->1)`
- `PM-038`: `answerKey.diagnosticCriteria(3->2)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->2)`
- `PM-039`: `answerKey.diagnosticCriteria(3->2)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->2)`
- `PM-040`: `answerKey.diagnosticCriteria(3->2)`, `evaluationCriteria(3->2)`
- `PM-041`: `evaluationCriteria(3->2)`
- `PM-042`: `evaluationCriteria(3->2)`
- `PM-043`: `answerKey.diagnosticCriteria(2->1)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->1)`
- `PM-044`: `answerKey.diagnosticCriteria(3->2)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->2)`
- `PM-045`: `answerKey.keyFindings(3->2)`, `evaluationCriteria(2->1)`
- `PM-046`: `answerKey.diagnosticCriteria(3->2)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->2)`
- `PM-047`: `answerKey.diagnosticCriteria(3->2)`, `evaluationCriteria(3->2)`
- `PM-048`: `answerKey.diagnosticCriteria(3->2)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->2)`
- `PM-049`: `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->2)`
- `PM-050`: `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->1)`
- `PM-051`: `answerKey.diagnosticCriteria(4->2)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->2)`
- `PM-052`: `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->2)`
- `PM-053`: `answerKey.diagnosticCriteria(3->2)`, `evaluationCriteria(3->1)`
- `PM-054`: `answerKey.differentials(3->2)`, `answerKey.diagnosticCriteria(2->1)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->1)`
- `PM-055`: `answerKey.diagnosticCriteria(3->2)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->2)`
- `PM-056`: `answerKey.diagnosticCriteria(3->2)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->2)`
- `PM-057`: `answerKey.diagnosticCriteria(3->2)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->1)`
- `PM-058`: `answerKey.differentials(3->2)`, `answerKey.diagnosticCriteria(2->1)`, `answerKey.keyFindings(3->1)`, `evaluationCriteria(3->1)`
- `PM-059`: `answerKey.diagnosticCriteria(2->1)`, `answerKey.keyFindings(3->1)`, `evaluationCriteria(3->1)`
- `PM-060`: `answerKey.diagnosticCriteria(3->2)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->1)`
- `PM-061`: `answerKey.diagnosticCriteria(2->1)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(2->1)`
- `PM-062`: `answerKey.differentials(3->2)`, `answerKey.diagnosticCriteria(3->2)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(2->1)`
- `PM-063`: `answerKey.differentials(3->2)`, `answerKey.diagnosticCriteria(3->2)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->1)`
- `PM-064`: `answerKey.differentials(3->2)`, `answerKey.diagnosticCriteria(3->2)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->1)`
- `PM-065`: `answerKey.differentials(3->2)`, `answerKey.diagnosticCriteria(3->2)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->2)`
- `PM-066`: `answerKey.differentials(3->2)`, `answerKey.diagnosticCriteria(3->2)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->1)`
- `PM-067`: `answerKey.diagnosticCriteria(2->1)`, `answerKey.keyFindings(3->1)`, `evaluationCriteria(3->1)`
- `PM-068`: `answerKey.differentials(3->2)`, `answerKey.diagnosticCriteria(3->2)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->2)`
- `PM-069`: `answerKey.diagnosticCriteria(2->1)`, `answerKey.keyFindings(3->2)`, `evaluationCriteria(3->1)`

## Tövsiyə
İstəsəniz ayrı bir tərcümə bərpası mərhələsində bu 46 halın TR siyahıları klinik məzmun dəyişmədən 1:1 bərabərləşdirilə bilər. Bu mərhələdə heç bir köhnə hal dəyişdirilməyib.
