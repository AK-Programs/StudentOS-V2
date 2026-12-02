/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interactive Regional Geography Map of the Indus Valley Civilization (c. 3300–1300 BCE)
 * - No modern political borders
 * - Distinct physiographic zones (Indus plains, Ghaggar-Hakra paleochannel, Kutch/Gujarat, Makran, Foothills, Deccan)
 * - Explicit visual distinction for uncertain paleochannels & schematic trade corridors
 * - All 14 major urban and regional/specialized settlements clickable for time-travel arrival
 */

import React, { useState } from 'react';
import {
  Compass,
  MapPin,
  Route,
  Info,
  Clock,
  Sparkles,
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
  onSelectPeriod: (p: IndusPeriodId) => void;
  selectedSiteId: string;
  onSelectSite: (siteId: string) => void;
  onTravelToSite: (siteId: string) => void;
  visitedSiteIds: string[];
}

export const IndusCivilizationMap: React.FC<IndusCivilizationMapProps> = ({
  pkg,
  selectedPeriod,
  onSelectPeriod,
  selectedSiteId,
  onSelectSite,
  onTravelToSite,
  visitedSiteIds,
}) => {
  const [showTradeLayer, setShowTradeLayer] = useState(true);
  const [activeTradeRoute, setActiveTradeRoute] = useState<TradeConnectionRoute | null>(
    pkg.tradeRoutes[0] || null
  );
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'major_urban' | 'regional_specialized'>('all');

  const activePeriodObj = pkg.periods.find((p) => p.id === selectedPeriod) || pkg.periods[1];
  const selectedSite: HistoricalSettlement =
    pkg.settlements.find((s) => s.id === selectedSiteId) || pkg.settlements[0];
  const sitePeriodContext = selectedSite.periodContexts[selectedPeriod];
  const isPeakInPeriod = selectedSite.periodsActive.includes(selectedPeriod);

  const visibleSettlements = pkg.settlements.filter((s) =>
    categoryFilter === 'all' ? true : s.category === categoryFilter
  );

  return (
    <div className="flex flex-col gap-3">
      {/* Period Selector & Regional Controls */}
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

      {/* Period Historical Briefing Banner */}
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

      {/* Main Split: Regional Geography SVG Map + Destination Inspector Card */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* SVG Regional Physical Geography & Ancient Hydrology Map */}
        <div className="xl:col-span-8 rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden flex flex-col">
          <div className="px-3.5 py-2 bg-slate-900/80 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-slate-200 flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-sky-400" />
              Bronze Age Physical Geography (No Modern Political Borders)
            </span>
            <span className="text-slate-400">
              Visited: <strong className="text-emerald-400">{visitedSiteIds.length}</strong> / {pkg.settlements.length} sites
            </span>
          </div>

          <div className="relative w-full aspect-[1000/635] bg-[#141a24] select-none">
            <svg
              viewBox="0 0 1000 635"
              className="w-full h-full block"
              role="img"
              aria-label="Indus Valley Civilization regional geography and settlements map"
            >
              <defs>
                <radialGradient id="indusTerrainGlow" cx="52%" cy="42%" r="60%">
                  <stop offset="0%" stopColor="#262a20" />
                  <stop offset="55%" stopColor="#1b201c" />
                  <stop offset="100%" stopColor="#111827" />
                </radialGradient>
                <linearGradient id="seaGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#082f49" />
                  <stop offset="100%" stopColor="#04192b" />
                </linearGradient>
              </defs>

              {/* Base Earth */}
              <rect width="1000" height="635" fill="url(#indusTerrainGlow)" />

              {/* Arabian Sea & Gulf of Khambhat / Kutch Estuaries */}
              <path
                d="M 0,430 C 120,442 230,458 310,485 C 375,508 425,470 465,492 C 495,508 530,545 552,518 C 572,492 595,555 600,635 L 0,635 Z"
                fill="url(#seaGrad)"
              />
              {/* Rann of Kutch Seasonal Tidal Marsh */}
              <path
                d="M 435,438 Q 485,428 535,445 Q 528,482 475,478 Q 432,468 435,438 Z"
                fill="#164e63"
                fillOpacity="0.45"
                stroke="#22d3ee"
                strokeOpacity="0.35"
                strokeDasharray="4 4"
              />

              {/* Subtle Regional Highland Contours */}
              {/* Balochistan & Makran Highlands */}
              <path
                d="M 20,170 Q 170,190 255,295 Q 245,390 120,415 L 20,415 Z"
                fill="#292524"
                fillOpacity="0.52"
              />
              {/* Himalayan Northern Foothills */}
              <path
                d="M 450,0 L 890,0 L 890,120 Q 710,138 565,105 Q 480,82 450,0 Z"
                fill="#1e293b"
                fillOpacity="0.72"
              />

              {/* Ancient River Systems */}
              {/* Indus Mainstem */}
              <path
                d="M 555,55 Q 475,155 435,245 Q 375,325 342,370 Q 325,418 338,488"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="5"
                strokeLinecap="round"
                opacity="0.82"
              />
              {/* Five Punjab Tributaries (Chenab, Ravi, Sutlej, Jhelum, Beas) */}
              <path d="M 628,88 Q 570,145 510,210 Q 465,245 435,245" fill="none" stroke="#38bdf8" strokeWidth="2.8" opacity="0.72" />
              <path d="M 672,145 Q 605,175 565,200 Q 515,232 455,245" fill="none" stroke="#38bdf8" strokeWidth="2.6" opacity="0.72" />
              <path d="M 730,178 Q 665,205 595,228 Q 520,248 455,245" fill="none" stroke="#38bdf8" strokeWidth="2.5" opacity="0.65" />

              {/* Uncertain Ancient Ghaggar–Hakra Paleochannel */}
              <path
                d="M 745,185 Q 685,235 642,248 Q 592,272 525,288 Q 472,300 412,355 Q 372,402 360,468"
                fill="none"
                stroke="#2dd4bf"
                strokeWidth="3.2"
                strokeDasharray="9 7"
                opacity="0.78"
              />
              {/* Upper Yamuna/Hindon & Deccan Pravara Rivers */}
              <path d="M 785,155 Q 775,240 755,315 Q 785,365 865,410" fill="none" stroke="#38bdf8" strokeWidth="2.4" opacity="0.58" />
              <path d="M 575,575 Q 645,585 735,572" fill="none" stroke="#38bdf8" strokeWidth="2.3" opacity="0.58" />
              {/* Makran Dasht Corridor Stream */}
              <path d="M 135,335 Q 145,382 152,438" fill="none" stroke="#38bdf8" strokeWidth="2.2" opacity="0.62" />

              {/* Physical Geography Labels */}
              <text x="145" y="295" fill="#9ca3af" fontSize="12" fontWeight="700" letterSpacing="1">BALOCHISTAN CORRIDOR</text>
              <text x="640" y="65" fill="#cbd5e1" fontSize="12" fontWeight="700" letterSpacing="1">HIMALAYAN FOOTHILLS</text>
              <text x="392" y="218" fill="#7dd3fc" fontSize="11" fontWeight="700">Indus River</text>
              <text x="488" y="330" fill="#5eead4" fontSize="10" fontWeight="700" transform="rotate(-14 488 330)">
                Ghaggar–Hakra (Uncertain Paleochannel)
              </text>
              <text x="435" y="458" fill="#67e8f9" fontSize="10" fontWeight="700">Rann of Kutch</text>
              <text x="150" y="555" fill="#38bdf8" fontSize="13" fontWeight="800" letterSpacing="2">ARABIAN SEA</text>
              <text x="615" y="555" fill="#cbd5e1" fontSize="11" fontWeight="700">DECCAN FRINGE</text>

              {/* Schematic Trade Routes Overlay */}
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
                        opacity={isActive ? 0.95 : 0.6}
                      />
                    </g>
                  );
                })}

              {/* 14 Historical Settlement Markers */}
              {visibleSettlements.map((site) => {
                const isSelected = site.id === selectedSite.id;
                const isVisited = visitedSiteIds.includes(site.id);
                const activeInEra = site.periodsActive.includes(selectedPeriod);
                const isMajor = site.category === 'major_urban';
                const r = isMajor ? 10 : 7.5;
                const labelBelow =
                  site.id === 'rakhigarhi' ||
                  site.id === 'banawali' ||
                  site.id === 'surkotada' ||
                  site.id === 'lothal' ||
                  site.id === 'daimabad' ||
                  site.id === 'chanhudaro';

                return (
                  <g
                    key={site.id}
                    transform={`translate(${site.mapCoords.x}, ${site.mapCoords.y})`}
                    onClick={() => onSelectSite(site.id)}
                    onDoubleClick={() => onTravelToSite(site.id)}
                    className="cursor-pointer"
                    data-testid={`map-site-${site.id}`}
                  >
                    {isSelected && (
                      <circle
                        r={r + 8}
                        fill="none"
                        stroke="#fb923c"
                        strokeWidth="2.5"
                        opacity="0.9"
                      />
                    )}
                    {site.cautiousReconstruction && (
                      <circle
                        r={r + 4}
                        fill="none"
                        stroke="#fde047"
                        strokeWidth="1.5"
                        strokeDasharray="3 2"
                        opacity="0.75"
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
                      x={0}
                      y={labelBelow ? r + 13 : -(r + 6)}
                      textAnchor="middle"
                      fill={isSelected ? '#fed7aa' : activeInEra ? '#f8fafc' : '#94a3b8'}
                      fontSize={isMajor ? '12' : '10.5'}
                      fontWeight={isMajor || isSelected ? '800' : '600'}
                      style={{ paintOrder: 'stroke', stroke: '#020617', strokeWidth: 3 }}
                    >
                      {site.name}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Map Legend Strip */}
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
          </div>

          {/* Schematic Trade Corridor Evidence Strip */}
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

        {/* Selected Settlement Briefing & Launch Panel + Quick 14-Site Directory */}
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

            {/* Period-Specific Context */}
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

          {/* All 14 Settlements Quick Selector List */}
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
