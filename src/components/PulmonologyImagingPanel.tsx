import { Activity, Wind, ScanLine } from 'lucide-react';
import type { AbgPanel, PulmImagingPattern, SpirometryResult } from '../data/pulmonologyCategories';
import type { Language } from '../types/medsim';
import { computePfRatio } from '../utils/pulmonologyScoring';

interface AbgCardProps {
  abg: AbgPanel;
  language: Language;
  revealInterpretation?: boolean;
}

export function PulmAbgCard({ abg, language, revealInterpretation = true }: AbgCardProps) {
  const pf = computePfRatio(abg);
  const statusTone =
    abg.status === 'critical'
      ? 'border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-300'
      : abg.status === 'abnormal'
      ? 'border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
      : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300';

  const statusLabel =
    abg.status === 'critical'
      ? language === 'az' ? 'Kritik' : 'Kritik'
      : abg.status === 'abnormal'
      ? language === 'az' ? 'Patoloji' : 'Patolojik'
      : language === 'az' ? 'Normal' : 'Normal';

  const metrics = [
    { label: 'pH', val: abg.ph.toFixed(2), ref: '7.35–7.45', warn: abg.ph < 7.35 || abg.ph > 7.45 },
    { label: 'PaCO₂', val: `${abg.paco2} mmHg`, ref: '35–45', warn: abg.paco2 < 35 || abg.paco2 > 45 },
    { label: 'PaO₂', val: `${abg.pao2} mmHg`, ref: '80–100', warn: abg.pao2 < 80 },
    { label: 'HCO₃⁻', val: `${abg.hco3} mEq/L`, ref: '22–26', warn: abg.hco3 < 22 || abg.hco3 > 26 },
    { label: 'SaO₂', val: `${abg.sao2}%`, ref: '95–100%', warn: abg.sao2 < 94 },
    { label: 'FiO₂', val: `${Math.round(abg.fio2 * 100)}%`, ref: '0.21–1.0', warn: abg.fio2 > 0.21 },
  ];

  return (
    <div className="rounded-xl border border-teal-200 dark:border-teal-900 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-teal-50/60 dark:bg-teal-950/20">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-teal-700 dark:text-teal-400" />
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
            {language === 'az' ? 'Arterial qan qazları (ABG)' : 'Arteriyel kan gazı (AKG)'}
          </h4>
        </div>
        <div className="flex items-center gap-2">
          {pf !== null && (
            <span className="px-2 py-0.5 rounded text-xs font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
              P/F: {pf} mmHg
            </span>
          )}
          <span className={`px-2 py-0.5 rounded border text-xs font-semibold ${statusTone}`}>
            {statusLabel}
          </span>
        </div>
      </div>

      <div className="p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {metrics.map((m) => (
          <div
            key={m.label}
            className={`p-2.5 rounded-lg border text-center ${
              m.warn
                ? 'border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40'
            }`}
          >
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{m.label}</div>
            <div
              className={`text-sm font-bold font-mono tabular-nums mt-0.5 ${
                m.warn ? 'text-amber-800 dark:text-amber-300' : 'text-slate-900 dark:text-white'
              }`}
            >
              {m.val}
            </div>
            <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">{m.ref}</div>
          </div>
        ))}
      </div>

      {revealInterpretation && (
        <div className="px-4 pb-4">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            <span className="font-semibold text-slate-900 dark:text-white">
              {language === 'az' ? 'Laborator qeyd: ' : 'Laboratuvar notu: '}
            </span>
            {abg.acidBase[language]}
          </div>
        </div>
      )}
    </div>
  );
}

interface SpiroCardProps {
  spirometry: SpirometryResult;
  language: Language;
  revealInterpretation?: boolean;
}

const SPIRO_PATTERN_LABELS: Record<SpirometryResult['pattern'], { az: string; tr: string }> = {
  normal: { az: 'Normal', tr: 'Normal' },
  obstructive: { az: 'Obstruktiv', tr: 'Obstrüktif' },
  reversible_obstructive: { az: 'Geri dönən obstruktiv', tr: 'Reversibl obstrüktif' },
  restrictive: { az: 'Restriktiv', tr: 'Restriktif' },
  mixed: { az: 'Qarışıq (obstruktiv + restriktiv)', tr: 'Miks (obstrüktif + restriktif)' },
  upper_airway: { az: 'Yuxarı tənəffüs yolu obstruksiyası', tr: 'Üst hava yolu obstrüksiyonu' },
};

export function PulmSpirometryCard({ spirometry, language, revealInterpretation = true }: SpiroCardProps) {
  const ratioWarn = spirometry.fev1FvcRatio < 70;
  const fev1Warn = spirometry.fev1Pct < 80;
  const fvcWarn = spirometry.fvcPct < 80;

  return (
    <div className="rounded-xl border border-sky-200 dark:border-sky-900 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-sky-50/60 dark:bg-sky-950/20">
        <div className="flex items-center gap-2">
          <Wind className="w-4 h-4 text-sky-700 dark:text-sky-400" />
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
            {language === 'az' ? 'Spirometriya (pre/post-BD)' : 'Spirometri (pre/post-BD)'}
          </h4>
        </div>
        {revealInterpretation && (
          <span className="px-2 py-0.5 rounded text-xs font-semibold border border-sky-300 dark:border-sky-800 bg-sky-100/70 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300">
            {SPIRO_PATTERN_LABELS[spirometry.pattern][language]}
          </span>
        )}
      </div>

      <div className="p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-center">
          <div className="text-[11px] text-slate-500">FEV₁ (% gözl.)</div>
          <div className={`text-sm font-bold font-mono tabular-nums mt-0.5 ${fev1Warn ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-white'}`}>
            {spirometry.fev1Pct}%
          </div>
          <div className="text-[10px] text-slate-400">≥ 80%</div>
        </div>
        <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-center">
          <div className="text-[11px] text-slate-500">FVC (% gözl.)</div>
          <div className={`text-sm font-bold font-mono tabular-nums mt-0.5 ${fvcWarn ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-white'}`}>
            {spirometry.fvcPct}%
          </div>
          <div className="text-[10px] text-slate-400">≥ 80%</div>
        </div>
        <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-center">
          <div className="text-[11px] text-slate-500">FEV₁/FVC</div>
          <div className={`text-sm font-bold font-mono tabular-nums mt-0.5 ${ratioWarn ? 'text-red-700 dark:text-red-300' : 'text-slate-900 dark:text-white'}`}>
            {spirometry.fev1FvcRatio}%
          </div>
          <div className="text-[10px] text-slate-400">≥ 70%</div>
        </div>
        {spirometry.bdReversibilityPct !== undefined && (
          <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-center">
            <div className="text-[11px] text-slate-500">Post-BD ΔFEV₁</div>
            <div className={`text-sm font-bold font-mono tabular-nums mt-0.5 ${spirometry.bdReversibilityPct >= 12 ? 'text-teal-700 dark:text-teal-300' : 'text-slate-900 dark:text-white'}`}>
              +{spirometry.bdReversibilityPct}%
            </div>
            <div className="text-[10px] text-slate-400">≥ 12%</div>
          </div>
        )}
        {spirometry.dlcoPct !== undefined && (
          <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-center">
            <div className="text-[11px] text-slate-500">DLCO</div>
            <div className={`text-sm font-bold font-mono tabular-nums mt-0.5 ${spirometry.dlcoPct < 80 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-white'}`}>
              {spirometry.dlcoPct}%
            </div>
            <div className="text-[10px] text-slate-400">≥ 80%</div>
          </div>
        )}
      </div>

      {revealInterpretation && (
        <div className="px-4 pb-4">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            {spirometry.interpretation[language]}
          </div>
        </div>
      )}
    </div>
  );
}

interface ImagingCardProps {
  modality: 'cxr' | 'ct' | 'ctpa';
  pattern: PulmImagingPattern;
  summary: string;
  status: 'normal' | 'abnormal' | 'critical';
  language: Language;
  revealSummary?: boolean;
}

/**
 * Renders a clean stylized radiographic schematic SVG keyed to `PulmImagingPattern`.
 * Header intentionally uses ONLY neutral modality text so no hidden diagnosis leaks before report.
 */
export function PulmRadiologyCard({
  modality,
  pattern,
  summary,
  status,
  language,
  revealSummary = true,
}: ImagingCardProps) {
  const title =
    modality === 'cxr'
      ? language === 'az' ? 'Döş qəfəsi rentgeni (PA)' : 'Akciğer grafisi (PA)'
      : modality === 'ctpa'
      ? language === 'az' ? 'KT-angioqrafiya (CTPA)' : 'BT Pulmoner Anjiyografi (BTPA)'
      : language === 'az' ? 'Döş qəfəsi KT (HRCT)' : 'Toraks BT (YD-BT)';

  const badgeTone =
    status === 'critical'
      ? 'border-red-400/50 bg-red-950/60 text-red-200'
      : status === 'abnormal'
      ? 'border-amber-400/50 bg-amber-950/60 text-amber-200'
      : 'border-emerald-400/50 bg-emerald-950/60 text-emerald-200';

  const statusText =
    status === 'critical'
      ? language === 'az' ? 'Kritik tapıntı' : 'Kritik bulgu'
      : status === 'abnormal'
      ? language === 'az' ? 'Patoloji tapıntı' : 'Patolojik bulgu'
      : language === 'az' ? 'Normal' : 'Normal';

  return (
    <div className="rounded-xl border border-slate-700 bg-slate-950 overflow-hidden text-slate-100">
      <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-900/90">
        <div className="flex items-center gap-2">
          <ScanLine className="w-4 h-4 text-teal-400" />
          <span className="text-xs font-semibold tracking-wide uppercase text-slate-200">
            {title}
          </span>
        </div>
        <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${badgeTone}`}>
          {statusText}
        </span>
      </div>

      <div className="p-4 flex flex-col items-center bg-[#060B14]">
        <svg
          viewBox="0 0 280 190"
          className="w-full max-w-[340px] h-auto select-none"
          role="img"
          aria-label={title}
        >
          <defs>
            <radialGradient id="lungBg" cx="50%" cy="50%" r="60%">
              <stop offset="0%" stopColor="#1e293b" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#020617" stopOpacity="1" />
            </radialGradient>
            <filter id="softGlow">
              <feGaussianBlur stdDeviation="4" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <rect x="0" y="0" width="280" height="190" rx="10" fill="url(#lungBg)" />

          {modality === 'cxr' ? (
            <g>
              {/* Orientation labels (patient Right = viewer Left) */}
              <text x="16" y="22" fill="#64748b" fontSize="11" fontFamily="monospace">R</text>
              <text x="256" y="22" fill="#64748b" fontSize="11" fontFamily="monospace">L</text>
              {/* Trachea */}
              <rect
                x={pattern === 'tension_pneumothorax' ? 148 : 136}
                y="14"
                width="8"
                height="44"
                rx="3"
                fill="#0f172a"
                stroke="#475569"
                strokeWidth="1.2"
              />
              {/* Lung fields */}
              <path
                d="M126,42 C82,36 52,70 46,128 C44,148 56,158 84,154 C104,150 116,144 126,140 Z"
                fill={pattern === 'pneumothorax_r' || pattern === 'tension_pneumothorax' ? '#020617' : '#0b1626'}
                stroke="#475569"
                strokeWidth="1.5"
              />
              <path
                d="M154,42 C198,36 228,70 234,128 C236,148 224,158 196,154 C176,150 164,144 154,140 Z"
                fill={pattern === 'pneumothorax_l' ? '#020617' : '#0b1626'}
                stroke="#475569"
                strokeWidth="1.5"
              />
              {/* Rib arcs */}
              {[62, 82, 102, 122, 140].map((y) => (
                <g key={y} stroke="#334155" strokeWidth="1" fill="none" opacity="0.55">
                  <path d={`M126,${y} Q86,${y - 8} 48,${y + 8}`} />
                  <path d={`M154,${y} Q194,${y - 8} 232,${y + 8}`} />
                </g>
              ))}
              {/* Heart silhouette */}
              <path
                d="M124,96 Q146,88 168,116 Q178,136 164,150 Q140,156 124,146 Z"
                fill="#1e293b"
                stroke="#475569"
                strokeWidth="1.2"
                opacity="0.9"
              />
              {/* Pattern-specific radiological overlay */}
              {(pattern === 'pneumonia_lobar' || pattern === 'asthma_mucus_plug') && (
                <ellipse cx="92" cy="118" rx="28" ry="20" fill="#e2e8f0" opacity="0.58" filter="url(#softGlow)" />
              )}
              {(pattern === 'pneumonia_interstitial' || pattern === 'ild_uip_honeycomb') && (
                <g stroke="#cbd5e1" strokeWidth="1.2" opacity="0.5">
                  <path d="M62,118 L112,138 M68,134 L118,120 M164,118 L216,138 M172,138 L220,118 M76,94 L108,110 M176,92 L212,112" />
                </g>
              )}
              {(pattern === 'pneumonia_bilateral_ards' || pattern === 'pulmonary_edema') && (
                <g filter="url(#softGlow)">
                  <ellipse cx="90" cy="114" rx="30" ry="30" fill="#e2e8f0" opacity="0.52" />
                  <ellipse cx="190" cy="114" rx="30" ry="30" fill="#e2e8f0" opacity="0.52" />
                </g>
              )}
              {(pattern === 'pleural_effusion_r' || pattern === 'pleural_empyema') && (
                <path d="M46,118 Q84,132 126,120 L126,144 Q84,160 46,148 Z" fill="#e2e8f0" opacity="0.72" />
              )}
              {pattern === 'pleural_effusion_l' && (
                <path d="M154,120 Q196,132 234,118 L234,148 Q196,160 154,144 Z" fill="#e2e8f0" opacity="0.72" />
              )}
              {(pattern === 'pneumothorax_r' || pattern === 'tension_pneumothorax') && (
                <path d="M104,70 Q114,96 120,126" stroke="#94a3b8" strokeWidth="2" fill="none" strokeDasharray="3,2" />
              )}
              {pattern === 'pneumothorax_l' && (
                <path d="M176,70 Q166,96 160,126" stroke="#94a3b8" strokeWidth="2" fill="none" strokeDasharray="3,2" />
              )}
              {pattern === 'tb_apical_cavity' && (
                <g>
                  <circle cx="96" cy="64" r="13" fill="#0f172a" stroke="#e2e8f0" strokeWidth="3.5" opacity="0.85" />
                  <ellipse cx="102" cy="70" rx="18" ry="12" fill="#cbd5e1" opacity="0.28" />
                </g>
              )}
              {pattern === 'tb_miliary' && (
                <g fill="#e2e8f0" opacity="0.75">
                  {[
                    [78, 66], [96, 76], [84, 94], [108, 92], [72, 118], [94, 128], [112, 122],
                    [172, 68], [192, 74], [182, 94], [206, 90], [174, 116], [194, 128], [216, 120],
                    [88, 140], [186, 140], [114, 72], [166, 80],
                  ].map(([cx, cy], idx) => (
                    <circle key={idx} cx={cx} cy={cy} r="2.2" />
                  ))}
                </g>
              )}
              {pattern === 'lung_mass_rul' && (
                <circle cx="92" cy="72" r="16" fill="#e2e8f0" opacity="0.82" filter="url(#softGlow)" />
              )}
              {pattern === 'lung_mass_hilar' && (
                <ellipse cx="122" cy="86" rx="15" ry="18" fill="#e2e8f0" opacity="0.78" filter="url(#softGlow)" />
              )}
              {pattern === 'sarcoidosis_hilar' && (
                <g fill="#e2e8f0" opacity="0.72" filter="url(#softGlow)">
                  <ellipse cx="118" cy="88" rx="12" ry="16" />
                  <ellipse cx="162" cy="88" rx="12" ry="16" />
                </g>
              )}
              {pattern === 'bronchiectasis_tram' && (
                <g stroke="#e2e8f0" strokeWidth="1.6" opacity="0.65" fill="none">
                  <path d="M98,112 L74,142 M103,115 L79,145 M182,112 L206,142 M177,115 L201,145" />
                </g>
              )}
              {pattern === 'atelectasis_l' && (
                <path d="M158,92 L222,126 L216,148 L158,136 Z" fill="#e2e8f0" opacity="0.65" />
              )}
              {pattern === 'pe_wedge_hampton' && (
                <polygon points="48,116 86,104 64,136" fill="#e2e8f0" opacity="0.72" />
              )}
              {pattern === 'hyperinflation' && (
                <g stroke="#94a3b8" strokeWidth="1.2" opacity="0.6" strokeDasharray="4,3">
                  <line x1="48" y1="158" x2="124" y2="158" />
                  <line x1="156" y1="158" x2="232" y2="158" />
                </g>
              )}
            </g>
          ) : (
            /* Axial CT / CTPA slice */
            <g>
              <text x="14" y="22" fill="#64748b" fontSize="11" fontFamily="monospace">A</text>
              <text x="14" y="176" fill="#64748b" fontSize="11" fontFamily="monospace">P</text>
              {/* Thorax outer ellipse */}
              <ellipse cx="140" cy="96" rx="108" ry="74" fill="#0f172a" stroke="#475569" strokeWidth="2" />
              {/* Left & right lung axial cavities */}
              <ellipse cx="96" cy="96" rx="44" ry="50" fill="#020617" stroke="#334155" strokeWidth="1.5" />
              <ellipse cx="184" cy="96" rx="44" ry="50" fill="#020617" stroke="#334155" strokeWidth="1.5" />
              {/* Spine */}
              <rect x="128" y="138" width="24" height="22" rx="6" fill="#cbd5e1" opacity="0.78" />
              {/* Mediastinum / PA trunk */}
              <ellipse cx="140" cy="84" rx="22" ry="26" fill="#334155" stroke="#64748b" strokeWidth="1.2" />
              {modality === 'ctpa' && (
                <g>
                  <path d="M140,74 L140,94 M140,86 L108,96 M140,86 L172,96" stroke="#f1f5f9" strokeWidth="9" strokeLinecap="round" opacity="0.88" />
                  {pattern === 'pe_ctpa_saddle' && (
                    <ellipse cx="140" cy="86" rx="14" ry="6" fill="#0f172a" stroke="#ef4444" strokeWidth="1.5" />
                  )}
                  {pattern === 'pe_ctpa_segmental' && (
                    <circle cx="170" cy="95" r="5" fill="#0f172a" stroke="#ef4444" strokeWidth="1.5" />
                  )}
                </g>
              )}
              {(pattern === 'ild_uip_honeycomb' || pattern === 'pneumonia_interstitial') && (
                <g fill="none" stroke="#cbd5e1" strokeWidth="1.2" opacity="0.65">
                  {[
                    [68, 122], [78, 128], [88, 134], [192, 134], [202, 128], [212, 122],
                  ].map(([cx, cy], i) => (
                    <circle key={i} cx={cx} cy={cy} r="5.5" />
                  ))}
                </g>
              )}
              {pattern === 'bronchiectasis_tram' && (
                <g fill="#020617" stroke="#e2e8f0" strokeWidth="2.4">
                  <circle cx="90" cy="110" r="6" />
                  <circle cx="106" cy="118" r="5" />
                  <circle cx="190" cy="110" r="6" />
                </g>
              )}
              {(pattern === 'lung_mass_rul' || pattern === 'lung_mass_hilar') && (
                <circle cx="98" cy="84" r="15" fill="#e2e8f0" opacity="0.86" filter="url(#softGlow)" />
              )}
              {pattern === 'tb_apical_cavity' && (
                <circle cx="98" cy="86" r="13" fill="#020617" stroke="#e2e8f0" strokeWidth="3.5" />
              )}
              {(pattern === 'pneumonia_bilateral_ards' || pattern === 'pulmonary_edema') && (
                <g filter="url(#softGlow)">
                  <ellipse cx="96" cy="114" rx="28" ry="20" fill="#cbd5e1" opacity="0.5" />
                  <ellipse cx="184" cy="114" rx="28" ry="20" fill="#cbd5e1" opacity="0.5" />
                </g>
              )}
              {(pattern === 'pleural_effusion_r' || pattern === 'pleural_empyema') && (
                <path d="M56,118 Q96,154 128,130 L122,146 Q90,156 58,132 Z" fill="#cbd5e1" opacity="0.72" />
              )}
              {pattern === 'pleural_effusion_l' && (
                <path d="M224,118 Q184,154 152,130 L158,146 Q190,156 222,132 Z" fill="#cbd5e1" opacity="0.72" />
              )}
              {pattern === 'sarcoidosis_hilar' && (
                <g fill="#e2e8f0" opacity="0.72">
                  <circle cx="122" cy="88" r="8" />
                  <circle cx="158" cy="88" r="8" />
                </g>
              )}
              {(pattern === 'pneumothorax_r' || pattern === 'tension_pneumothorax') && (
                <path d="M62,76 Q90,62 118,74" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="3,2" fill="none" />
              )}
            </g>
          )}
        </svg>
      </div>

      {revealSummary && (
        <div className="px-4 py-3 border-t border-slate-800 bg-slate-900/70 text-xs text-slate-200 leading-relaxed">
          {summary}
        </div>
      )}
    </div>
  );
}
