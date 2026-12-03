/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interactive Bronze Age Physiographic Map of the Indus Valley Civilization
 * - Detailed physical geography: Indus + 5 Punjab tributaries, Ghaggar-Hakra paleochannel,
 *   Himalayan & Balochistan elevation ridges, Thar sand belt, Rann of Kutch, Saurashtra & Gulf of Khambhat
 * - Non-overlapping site labels for all 14 settlements
 * - Hover & Tap tooltip overlay displaying settlement name + 1 real archaeological fact
 */

import React, { useMemo, useState } from 'react';
import {
  MapPin,
  Sparkles,
  Route,
  Compass,
  Clock,
  Info,
  AlertTriangle,
  ChevronRight,
} from 'lucide-react';
import type {
  CivilizationPackage,
  HistoricalSettlement,
  IndusPeriodId,
  TradeConnectionRoute,
} from '../../../../lib/simulations/timeTravel/types';

interface IndusCivilizationMapProps {
  pkg: CivilizationPackage;
  selectedPeriod: IndusPeriodId;
  onSelectPeriod: (period: IndusPeriodId) => void;
  selectedSiteId: string;
  onSelectSite: (siteId: string) => void;
  onTravelToSite: (siteId: string) => void;
  visitedSiteIds: string[];
}

const LABEL_OFFSETS: Record<
  string,
  { dx: number; dy: number; anchor: 'start' | 'middle' | 'end' }
> = {
  'mohenjo-daro': { dx: -15, dy: -4, anchor: 'end' },
  harappa: { dx: 0, dy: -16, anchor: 'middle' },
  dholavira: { dx: -15, dy: -3, anchor: 'end' },
  rakhigarhi: { dx: 14, dy: -9, anchor: 'start' },
  ganweriwala: { dx: 0, dy: -16, anchor: 'middle' },
  lothal: { dx: 13, dy: 15, anchor: 'start' },
  kalibangan: { dx: -12, dy: 18, anchor: 'end' },
  chanhudaro: { dx: 13, dy: 12, anchor: 'start' },
  banawali: { dx: 0, dy: -14, anchor: 'middle' },
  surkotada: { dx: 13, dy: -8, anchor: 'start' },
  sutkagendor: { dx: 0, dy: -15, anchor: 'middle' },
  alamgirpur: { dx: 13, dy: 5, anchor: 'start' },
  manda: { dx: 0, dy: -14, anchor: 'middle' },
  daimabad: { dx: 0, dy: -14, anchor: 'middle' },
};

export const IndusCivilizationMap: React.FC<IndusCivilizationMapProps> = ({
  pkg,
  selectedPeriod,
  onSelectPeriod,
  selectedSiteId,
  onSelectSite,
  onTravelToSite,
  visitedSiteIds,
}) => {
  const [showTradeLayer, setShowTradeLayer] = useState<boolean>(true);
  const [activeTradeRoute, setActiveTradeRoute] = useState<TradeConnectionRoute | null>(
    pkg.tradeRoutes[0] || null
  );
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'major_urban' | 'regional_specialized'>('all');
  const [hoveredSiteId, setHoveredSiteId] = useState<string | null>(null);

  const selectedSite: HistoricalSettlement = useMemo(
    () => pkg.settlements.find((s) => s.id === selectedSiteId) || pkg.settlements[0],
    [pkg.settlements, selectedSiteId]
  );

  const hoveredSite: HistoricalSettlement | null = useMemo(
    () => pkg.settlements.find((s) => s.id === hoveredSiteId) || null,
    [pkg.settlements, hoveredSiteId]
  );

  const activePeriodObj = useMemo(
    () => pkg.periods.find((p) => p.id === selectedPeriod) || pkg.periods[1],
    [pkg.periods, selectedPeriod]
  );

  const sitePeriodContext = selectedSite.periodContexts[selectedPeriod];
  const isPeakInPeriod = selectedSite.periodsActive.includes(selectedPeriod);

  const visibleSettlements = pkg.settlements.filter((s) =>
    categoryFilter === 'all' ? true : s.category === categoryFilter
  );

  const tooltipSite = hoveredSite || selectedSite;

  return (
    <div className="flex flex-col gap-3">
      <div className="p-3 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-orange-400" />
            <span className="text-xs font-black uppercase tracking-wider text-orange-300">
              Chronological Era Selection
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {pkg.periods.map((period) => {
              const active = period.id === selectedPeriod;
              return (
                <button
                  key={period.id}
                  type="button"
                  onClick={() => onSelectPeriod(period.id)}
                  className={`px-3 py-1.5 rounded-xl border text-left transition-all cursor-pointer ${
                    active
                      ? 'bg-orange-500/20 border-orange-400 text-orange-100 shadow-sm'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <div className="text-xs font-extrabold">{period.label}</div>
                  <div className="text-[10px] font-mono text-slate-400">{period.dateRange}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTradeLayer((v) => !v)}
            className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              showTradeLayer
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200'
                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Route className="w-3.5 h-3.5" />
            <span>Trade Corridors {showTradeLayer ? 'On' : 'Off'}</span>
          </button>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as any)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-200 font-semibold"
            aria-label="Filter settlement category"
          >
            <option value="all">All 14 Settlements</option>
            <option value="major_urban">Major Urban Centres (5)</option>
            <option value="regional_specialized">Regional & Specialized Sites (9)</option>
          </select>
        </div>
      </div>

      <div className="px-3.5 py-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-xs text-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="font-bold text-white flex items-center gap-1.5">
            <span>{activePeriodObj.label}</span>
            <span className="text-[11px] font-mono text-orange-300">({activePeriodObj.dateRange})</span>
          </div>
          <p className="text-[11px] text-slate-300 leading-relaxed">{activePeriodObj.summary}</p>
        </div>
        <div className="text-[10px] text-amber-300/90 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1.5 shrink-0 max-w-xs">
          {activePeriodObj.regionalVariationNote}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <div className="xl:col-span-8 rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden flex flex-col">
          <div className="px-3.5 py-2 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-slate-200 flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-amber-400" />
              Bronze Age Indus Basin & Maritime Coastline (c. 2600–1900 BCE)
            </span>
            <span className="text-slate-400">
              Visited: <strong className="text-emerald-400">{visitedSiteIds.length}</strong> /{' '}
              {pkg.settlements.length} sites
            </span>
          </div>

          <div className="relative w-full aspect-[1000/635] bg-[#17212b] select-none overflow-hidden">
            <svg
              viewBox="0 0 1000 635"
              className="w-full h-full block"
              role="img"
              aria-label="Indus Valley Civilization physiographic map"
            >
              <defs>
                <radialGradient id="alluvialLand" cx="55%" cy="42%" r="65%">
                  <stop offset="0%" stopColor="#65563b" />
                  <stop offset="45%" stopColor="#4f432f" />
                  <stop offset="82%" stopColor="#383024" />
                  <stop offset="100%" stopColor="#26211c" />
                </radialGradient>
                <linearGradient id="basinGreen" x1="25%" y1="15%" x2="70%" y2="75%">
                  <stop offset="0%" stopColor="#4d6442" stopOpacity="0.62" />
                  <stop offset="60%" stopColor="#5d6b44" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#4c5238" stopOpacity="0.15" />
                </linearGradient>
                <radialGradient id="tharSand" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#a8814a" stopOpacity="0.52" />
                  <stop offset="100%" stopColor="#65563b" stopOpacity="0" />
                </radialGradient>
                <linearGradient id="arabianSea" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#0e4a6d" />
                  <stop offset="55%" stopColor="#093654" />
                  <stop offset="100%" stopColor="#052136" />
                </linearGradient>
                <linearGradient id="mountainMassif" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#574335" stopOpacity="0.92" />
                  <stop offset="100%" stopColor="#352a23" stopOpacity="0.78" />
                </linearGradient>
                <filter id="riverGlow" x="-10%" y="-10%" width="120%" height="120%">
                  <feDropShadow dx="0" dy="0" stdDeviation="2.5" floodColor="#38bdf8" floodOpacity="0.45" />
                </filter>
              </defs>

              <rect width="1000" height="635" fill="url(#alluvialLand)" />
              <g stroke="#ffffff" strokeOpacity="0.045" strokeWidth="1" strokeDasharray="3 6">
                <line x1="200" y1="0" x2="200" y2="635" />
                <line x1="400" y1="0" x2="400" y2="635" />
                <line x1="600" y1="0" x2="600" y2="635" />
                <line x1="800" y1="0" x2="800" y2="635" />
                <line x1="0" y1="160" x2="1000" y2="160" />
                <line x1="0" y1="320" x2="1000" y2="320" />
                <line x1="0" y1="480" x2="1000" y2="480" />
              </g>

              <path
                d="M 0,432 Q 95,436 168,446 Q 248,458 312,476 Q 344,492 382,478 Q 426,465 446,482 Q 425,512 442,542 Q 472,568 518,562 Q 548,546 556,506 Q 568,498 576,515 Q 588,565 588,635 L 0,635 Z"
                fill="url(#arabianSea)"
              />
              <path
                d="M 0,432 Q 95,436 168,446 Q 248,458 312,476 Q 344,492 382,478 Q 426,465 446,482 Q 425,512 442,542 Q 472,568 518,562 Q 548,546 556,506 Q 568,498 576,515 Q 588,565 588,635"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="3.5"
                strokeOpacity="0.45"
              />

              <path
                d="M 426,435 Q 485,420 554,442 Q 562,482 505,484 Q 442,482 426,435 Z"
                fill="#1b6b83"
                fillOpacity="0.52"
                stroke="#22d3ee"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                strokeOpacity="0.55"
              />
              <path
                d="M 465,448 Q 492,442 536,456 Q 532,474 475,470 Z"
                fill="#736041"
                stroke="#a68a5c"
                strokeWidth="1"
              />

              <path
                d="M 295,120 Q 560,80 785,175 Q 815,320 695,380 Q 520,405 320,445 Q 250,315 295,120 Z"
                fill="url(#basinGreen)"
              />
              <ellipse cx="485" cy="368" rx="115" ry="62" fill="url(#tharSand)" />
              <g stroke="#c89e62" strokeOpacity="0.32" strokeWidth="1.4" fill="none">
                <path d="M 420,350 Q 445,340 470,350" />
                <path d="M 465,375 Q 495,363 525,375" />
                <path d="M 435,392 Q 465,382 495,392" />
                <path d="M 505,355 Q 532,345 558,356" />
              </g>

              <path
                d="M 0,70 Q 175,85 268,185 Q 295,280 278,412 L 0,418 Z"
                fill="url(#mountainMassif)"
              />
              <g stroke="#8c6d53" strokeOpacity="0.45" strokeWidth="1.6" fill="none" strokeLinecap="round">
                <path d="M 28,235 Q 92,208 145,248 Q 198,282 248,262" />
                <path d="M 40,295 Q 112,265 168,308 Q 212,338 256,320" />
                <path d="M 52,355 Q 115,332 162,368 Q 202,388 242,374" />
                <path d="M 110,165 Q 175,148 228,195" />
              </g>

              <path
                d="M 380,0 L 1000,0 L 1000,185 Q 855,172 745,142 Q 615,112 495,78 Q 420,52 380,0 Z"
                fill="#373c46"
                fillOpacity="0.88"
              />
              <g stroke="#cbd5e1" strokeOpacity="0.38" strokeWidth="1.8" fill="none" strokeLinecap="round">
                <path d="M 475,38 L 520,16 L 565,45 L 612,18 L 660,52 L 718,22 L 775,60 L 835,28 L 905,65" />
                <path d="M 530,78 L 578,54 L 626,84 L 682,58 L 740,94 L 802,68 L 870,108" />
                <path d="M 605,108 L 652,92 L 705,120" />
              </g>

              <g filter="url(#riverGlow)">
                <path
                  d="M 565,45 Q 495,128 455,215 Q 430,275 375,335 Q 335,375 332,425 Q 328,452 336,486"
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="5.2"
                  strokeLinecap="round"
                />
                <path d="M 332,442 Q 312,462 302,482" fill="none" stroke="#38bdf8" strokeWidth="2.5" opacity="0.82" />
                <path d="M 334,448 Q 354,468 366,484" fill="none" stroke="#38bdf8" strokeWidth="2.4" opacity="0.82" />
                <path d="M 592,72 Q 535,125 495,185 Q 465,222 448,242" fill="none" stroke="#38bdf8" strokeWidth="2.6" opacity="0.82" />
                <path d="M 642,84 Q 628,118 575,165 Q 505,215 448,242" fill="none" stroke="#38bdf8" strokeWidth="3.0" opacity="0.86" />
                <path d="M 685,138 Q 618,176 565,200 Q 505,226 448,242" fill="none" stroke="#38bdf8" strokeWidth="3.0" opacity="0.88" />
                <path d="M 742,162 Q 675,202 588,226 Q 515,244 448,242" fill="none" stroke="#38bdf8" strokeWidth="2.8" opacity="0.82" />
              </g>

              <path
                d="M 758,184 Q 698,225 642,245 Q 592,272 528,286 Q 472,298 415,355 Q 378,408 386,472"
                fill="none"
                stroke="#2dd4bf"
                strokeWidth="3.1"
                strokeDasharray="8 6"
                opacity="0.88"
              />
              <path
                d="M 755,208 Q 715,252 682,272 Q 642,278 596,274"
                fill="none"
                stroke="#2dd4bf"
                strokeWidth="2.1"
                strokeDasharray="5 5"
                opacity="0.72"
              />
              <path d="M 792,158 Q 778,242 754,300 Q 795,368 885,418" fill="none" stroke="#38bdf8" strokeWidth="2.6" opacity="0.7" />
              <path d="M 556,498 Q 615,512 720,515" fill="none" stroke="#38bdf8" strokeWidth="2.2" opacity="0.6" />
              <path d="M 588,578 Q 645,585 745,574" fill="none" stroke="#38bdf8" strokeWidth="2.4" opacity="0.65" />
              <path d="M 136,340 Q 145,384 150,444" fill="none" stroke="#38bdf8" strokeWidth="2.4" opacity="0.72" />

              <text x="58" y="255" fill="#d6c5a3" fontSize="11" fontWeight="800" letterSpacing="1.4" opacity="0.85">
                BALOCHISTAN HIGHLANDS
              </text>
              <text x="645" y="45" fill="#e2e8f0" fontSize="12" fontWeight="800" letterSpacing="1.8" opacity="0.9">
                HIMALAYAN RANGES
              </text>
              <text x="445" y="370" fill="#eab308" fontSize="10.5" fontWeight="700" letterSpacing="1" opacity="0.75">
                THAR ARID BELT
              </text>
              <text x="358" y="318" fill="#7dd3fc" fontSize="11" fontWeight="800" transform="rotate(-42 358 318)">
                Indus River
              </text>
              <text x="485" y="316" fill="#5eead4" fontSize="10" fontWeight="700" transform="rotate(-14 485 316)">
                Ghaggar–Hakra Paleochannel
              </text>
              <text x="445" y="438" fill="#67e8f9" fontSize="10" fontWeight="800">
                Rann of Kutch
              </text>
              <text x="128" y="556" fill="#38bdf8" fontSize="15" fontWeight="900" letterSpacing="3">
                ARABIAN SEA
              </text>
              <text x="598" y="548" fill="#cbd5e1" fontSize="11" fontWeight="700" letterSpacing="1">
                DECCAN PLATEAU
              </text>

              <g transform="translate(65, 565)" opacity="0.82">
                <circle r="24" fill="#092940" stroke="#38bdf8" strokeWidth="1.2" strokeOpacity="0.6" />
                <polygon points="0,-20 5,-4 0,-8 -5,-4" fill="#fbbf24" />
                <polygon points="0,20 5,4 0,8 -5,4" fill="#94a3b8" />
                <polygon points="20,0 4,5 8,0 4,-5" fill="#94a3b8" />
                <polygon points="-20,0 -4,5 -8,0 -4,-5" fill="#94a3b8" />
                <text x="0" y="-27" textAnchor="middle" fill="#fde68a" fontSize="10" fontWeight="900">N</text>
              </g>
              <g transform="translate(815, 598)">
                <rect x="-8" y="-16" width="160" height="28" rx="6" fill="#0f172a" fillOpacity="0.72" />
                <line x1="0" y1="0" x2="110" y2="0" stroke="#e2e8f0" strokeWidth="2.5" />
                <line x1="0" y1="-5" x2="0" y2="5" stroke="#e2e8f0" strokeWidth="2" />
                <line x1="55" y1="-4" x2="55" y2="4" stroke="#e2e8f0" strokeWidth="1.5" />
                <line x1="110" y1="-5" x2="110" y2="5" stroke="#e2e8f0" strokeWidth="2" />
                <text x="55" y="-6" textAnchor="middle" fill="#e2e8f0" fontSize="9.5" fontWeight="700">
                  ~300 km
                </text>
              </g>

              {showTradeLayer &&
                pkg.tradeRoutes.map((route) => {
                  const dStr = route.pathCoords
                    .map(([px, py], i) => `${i === 0 ? 'M' : 'L'} ${px},${py}`)
                    .join(' ');
                  const isActive = activeTradeRoute?.id === route.id;
                  return (
                    <g
                      key={route.id}
                      onClick={() => setActiveTradeRoute(route)}
                      className="cursor-pointer"
                    >
                      <path
                        d={dStr}
                        fill="none"
                        stroke={route.color}
                        strokeWidth={isActive ? 4.2 : 2.3}
                        strokeDasharray={isActive ? '10 4' : '6 5'}
                        opacity={isActive ? 0.95 : 0.58}
                      />
                    </g>
                  );
                })}

              {visibleSettlements.map((site) => {
                const isSelected = site.id === selectedSite.id;
                const isHovered = site.id === hoveredSiteId;
                const isVisited = visitedSiteIds.includes(site.id);
                const activeInEra = site.periodsActive.includes(selectedPeriod);
                const isMajor = site.category === 'major_urban';
                const r = isMajor ? 10.5 : 7.5;
                const off = LABEL_OFFSETS[site.id] || { dx: 0, dy: -(r + 8), anchor: 'middle' };

                return (
                  <g
                    key={site.id}
                    transform={`translate(${site.mapCoords.x}, ${site.mapCoords.y})`}
                    onClick={() => onSelectSite(site.id)}
                    onDoubleClick={() => onTravelToSite(site.id)}
                    onMouseEnter={() => setHoveredSiteId(site.id)}
                    onMouseLeave={() => setHoveredSiteId((cur) => (cur === site.id ? null : cur))}
                    className="cursor-pointer"
                    data-testid={`map-site-${site.id}`}
                  >
                    <circle r={r + 10} fill="#ffffff" fillOpacity="0" />
                    {(isSelected || isHovered) && (
                      <circle
                        r={r + 8}
                        fill="none"
                        stroke={isSelected ? '#fb923c' : '#fde047'}
                        strokeWidth="2.4"
                        opacity="0.95"
                      />
                    )}
                    {site.cautiousReconstruction && (
                      <circle
                        r={r + 4}
                        fill="none"
                        stroke="#fde047"
                        strokeWidth="1.5"
                        strokeDasharray="3 2"
                        opacity="0.8"
                      />
                    )}
                    <circle
                      r={r}
                      fill={
                        isSelected
                          ? '#f97316'
                          : !activeInEra
                          ? '#475569'
                          : isMajor
                          ? '#fbbf24'
                          : '#38bdf8'
                      }
                      stroke={isVisited ? '#10b981' : '#0f172a'}
                      strokeWidth={isVisited ? 2.8 : 2}
                    />
                    <text
                      x={off.dx}
                      y={off.dy}
                      textAnchor={off.anchor}
                      fill={
                        isSelected
                          ? '#fed7aa'
                          : isHovered
                          ? '#fef08a'
                          : activeInEra
                          ? '#f8fafc'
                          : '#94a3b8'
                      }
                      fontSize={isMajor ? '12' : '10.5'}
                      fontWeight={isMajor || isSelected ? '800' : '700'}
                      style={{ paintOrder: 'stroke', stroke: '#020617', strokeWidth: 3.4 }}
                    >
                      {site.name}
                    </text>
                  </g>
                );
              })}
            </svg>

            <div className="pointer-events-none absolute top-2.5 left-2.5 max-w-[300px] sm:max-w-xs p-2.5 rounded-xl bg-slate-950/92 border border-amber-500/45 shadow-xl text-slate-100">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-black text-amber-300 truncate">
                  {tooltipSite.name}
                </span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-800 text-sky-300 shrink-0">
                  {tooltipSite.category === 'major_urban' ? 'Major City' : 'Regional Site'}
                </span>
              </div>
              <div className="text-[10px] font-bold text-slate-300 mb-1">
                {tooltipSite.keySpecialty}
              </div>
              <p className="text-[11px] text-slate-200 leading-snug">
                {tooltipSite.learnedFacts[0] || tooltipSite.headlineSummary}
              </p>
              <div className="mt-1 text-[10px] text-slate-400">
                Click dot to inspect · Double-click to travel
              </div>
            </div>
          </div>

          <div className="px-3 py-2 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-amber-400 inline-block border border-slate-950" /> Major Urban Centre
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block border border-slate-950" /> Regional / Specialized Site
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full border-2 border-dashed border-yellow-300 inline-block" /> Cautious Limited-Excavation Site
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-4 h-0.5 border-t-2 border-dashed border-teal-400 inline-block" /> Uncertain Paleochannel
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Visited
            </span>
          </div>

          {showTradeLayer && activeTradeRoute && (
            <div className="p-3 bg-slate-900/95 border-t border-slate-800 flex flex-col gap-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1">
                  {pkg.tradeRoutes.map((tr) => (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() => setActiveTradeRoute(tr)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                        activeTradeRoute.id === tr.id
                          ? 'bg-slate-800 border-slate-500 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span
                        className="inline-block w-2 h-2 rounded-full mr-1"
                        style={{ backgroundColor: tr.color }}
                      />
                      {tr.title}
                    </button>
                  ))}
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 font-semibold">
                  Schematic Evidence-Based Route
                </span>
              </div>
              <div className="text-[11px] text-slate-300">
                <strong className="text-white">{activeTradeRoute.commodity}:</strong>{' '}
                {activeTradeRoute.sourceLabel} → {activeTradeRoute.destinationLabel}.{' '}
                <span className="text-slate-400">{activeTradeRoute.evidenceSummary}</span>
              </div>
            </div>
          )}
        </div>

        <div className="xl:col-span-4 flex flex-col gap-3">
          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                      selectedSite.category === 'major_urban'
                        ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                        : 'bg-sky-500/15 border-sky-500/35 text-sky-300'
                    }`}
                  >
                    {selectedSite.category === 'major_urban' ? 'Major Urban' : 'Regional / Specialized'}
                  </span>
                  {selectedSite.cautiousReconstruction && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-yellow-500/15 border border-yellow-500/30 text-yellow-200 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> Cautious Site
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-black text-white">{selectedSite.name}</h3>
                <p className="text-[11px] text-slate-400">{selectedSite.regionLabel}</p>
              </div>
              <MapPin className="w-5 h-5 text-orange-400 shrink-0" />
            </div>

            <p className="text-xs text-slate-200 leading-relaxed">{selectedSite.headlineSummary}</p>

            <div
              className={`p-2.5 rounded-xl border text-xs space-y-1 ${
                isPeakInPeriod
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-100'
                  : 'bg-slate-950 border-slate-800 text-slate-300'
              }`}
            >
              <div className="font-bold text-[11px] flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-orange-300 shrink-0" />
                <span>{sitePeriodContext.statusLabel}</span>
              </div>
              <p className="text-[11px] opacity-90 leading-relaxed">{sitePeriodContext.summary}</p>
            </div>

            <div className="text-[11px] text-slate-400 bg-slate-950/70 p-2 rounded-lg border border-slate-800">
              <strong className="text-slate-200">Archaeological Scope:</strong>{' '}
              {selectedSite.excavationDepthNote}
            </div>

            <button
              type="button"
              data-testid="travel-to-site-btn"
              onClick={() => onTravelToSite(selectedSite.id)}
              className="w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all"
            >
              <Sparkles className="w-4 h-4" />
              <span>Travel to {selectedSite.name} ({activePeriodObj.label})</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3 rounded-2xl bg-slate-900 border border-slate-800 flex-1 flex flex-col gap-2 min-h-[210px]">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Destination Directory ({visibleSettlements.length})
            </div>
            <div className="grid grid-cols-2 gap-1.5 max-h-[240px] overflow-y-auto pr-1">
              {visibleSettlements.map((s) => {
                const selected = s.id === selectedSite.id;
                const activeEra = s.periodsActive.includes(selectedPeriod);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onSelectSite(s.id)}
                    className={`px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                      selected
                        ? 'bg-orange-500/20 border-orange-400 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold truncate">{s.name}</span>
                      {visitedSiteIds.includes(s.id) && (
                        <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" title="Visited" />
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {activeEra ? s.keySpecialty : 'Limited in era'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
