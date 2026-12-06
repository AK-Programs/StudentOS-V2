/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interactive Bronze Age Physiographic Map of the Indus Valley Civilization
 * - True relative geographic placement of all 14 settlements across Sindh, Punjab,
 *   Haryana, Rajasthan, Gujarat/Kutch, Makran Coast, Jammu foothills & Deccan
 * - Rich physiographic relief: Himalayan Snow Crest, Balochistan & Kirthar Highlands,
 *   Indus + 5 Punjab Tributaries (Jhelum, Chenab, Ravi, Beas, Sutlej),
 *   Ghaggar–Hakra Paleochannel, Thar Desert Belt, Rann of Kutch, Saurashtra Peninsula,
 *   Gulf of Khambhat & Arabian Sea coastal shelf
 * - Hover (desktop) OR Tap (touch/click) displays a true site-specific archaeological fact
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
  manda: { dx: 0, dy: -14, anchor: 'middle' },
  harappa: { dx: -14, dy: -10, anchor: 'end' },
  banawali: { dx: 0, dy: -15, anchor: 'middle' },
  rakhigarhi: { dx: 12, dy: 16, anchor: 'start' },
  alamgirpur: { dx: 14, dy: -4, anchor: 'start' },
  kalibangan: { dx: -13, dy: 16, anchor: 'end' },
  ganweriwala: { dx: -14, dy: -6, anchor: 'end' },
  'mohenjo-daro': { dx: -15, dy: -5, anchor: 'end' },
  chanhudaro: { dx: 14, dy: 12, anchor: 'start' },
  sutkagendor: { dx: 0, dy: -15, anchor: 'middle' },
  dholavira: { dx: -15, dy: -4, anchor: 'end' },
  surkotada: { dx: 13, dy: -9, anchor: 'start' },
  lothal: { dx: 14, dy: 8, anchor: 'start' },
  daimabad: { dx: 14, dy: 4, anchor: 'start' },
};

const SITE_TRUE_MAP_FACTS: Record<string, string> = {
  'mohenjo-daro':
    'Built the watertight bitumen-sealed Great Bath on its Citadel and over 700 brick-lined domestic wells linked to covered street drains.',
  harappa:
    'Preserves continuous strata from ~3300 BCE onward alongside Mound F’s concentric brick grain-pounding platforms and Cemetery R-37.',
  dholavira:
    'Survived in arid Kutch by engineering 16+ rock-cut stone reservoirs and mounting a 10-sign white gypsum signboard over its North Gate.',
  rakhigarhi:
    'One of the largest Indus complexes (~300+ ha across eleven mounds) with covered street drains and massive pottery and bangle workshops.',
  ganweriwala:
    'Unexcavated ~81.5 ha twin-mound city positioned midway between Harappa and Mohenjo-daro along the now-dry Hakra channel.',
  lothal:
    'Housed an industrial carnelian bead factory, 65 fire-baked clay package sealings, and a giant baked-brick basin debated as a dockyard or reservoir.',
  kalibangan:
    'Preserves the world’s earliest excavated criss-cross ploughed field (~2800 BCE) outside its ramparts and a row of seven clay-lined fire altars.',
  chanhudaro:
    'An unfortified Sindh manufacturing town where artisans bored long carnelian beads with hard Ernestite micro-drills and sawed marine shells.',
  banawali:
    'Broke the orthogonal grid mold with a D-shaped outer wall, radial spoke streets, gold-testing touchstone, and miniature clay plough models.',
  surkotada:
    'Compact ~1.4 ha stone-rubble transit fortress with corner bastions guarding the overland Kutch corridor into Gujarat.',
  sutkagendor:
    'Westernmost known Indus fortified outpost (~1,500 km from Alamgirpur), anchoring coastal Makran shipping toward Oman and the Gulf.',
  alamgirpur:
    'Easternmost major Hindon/Yamuna Doab outpost, yielding cloth-impressed clay pottery troughs and Late Harappan continuity after 1900 BCE.',
  manda:
    'Northernmost outpost on the Chenab foothill terrace in Jammu, positioned to supply lowland brick cities with Himalayan deodar cedar timber.',
  daimabad:
    'Southernmost site with Late Harappan mud-brick houses (~1800 BCE) in Maharashtra, noted for its debated 1974 chance bronze hoard.',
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

  const focusFactSite = hoveredSite || selectedSite;
  const trueFactText =
    SITE_TRUE_MAP_FACTS[focusFactSite.id] ||
    focusFactSite.learnedFacts[0] ||
    focusFactSite.headlineSummary;

  return (
    <div className="flex flex-col gap-3">
      {/* Era Selector Bar */}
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

      {/* Period Summary Strip */}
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
        {/* Main Physiographic SVG Map */}
        <div className="xl:col-span-8 rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden flex flex-col">
          <div className="px-3.5 py-2 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-slate-200 flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-amber-400" />
              Indus Basin, Punjab Tributaries, Ghaggar–Hakra & Gujarat Coast (c. 2600–1900 BCE)
            </span>
            <span className="text-slate-400">
              Visited: <strong className="text-emerald-400">{visitedSiteIds.length}</strong> /{' '}
              {pkg.settlements.length} sites
            </span>
          </div>

          <div className="relative w-full aspect-[1000/635] bg-[#07263d] select-none overflow-hidden">
            <svg
              viewBox="0 0 1000 635"
              className="w-full h-full block"
              role="img"
              aria-label="Indus Valley Civilization physiographic map with rivers, coast, and all 14 settlements"
            >
              <defs>
                {/* Arabian Sea Bathymetric Gradient */}
                <linearGradient id="oceanSea" x1="0%" y1="30%" x2="80%" y2="100%">
                  <stop offset="0%" stopColor="#0e4f73" />
                  <stop offset="55%" stopColor="#093856" />
                  <stop offset="100%" stopColor="#042034" />
                </linearGradient>

                {/* Base Warm Topographic Landmass (Rich contrast vs blue sea & rivers) */}
                <linearGradient id="subcontinentTerrain" x1="25%" y1="10%" x2="85%" y2="90%">
                  <stop offset="0%" stopColor="#8d7651" />
                  <stop offset="38%" stopColor="#776444" />
                  <stop offset="72%" stopColor="#625238" />
                  <stop offset="100%" stopColor="#4f4331" />
                </linearGradient>

                {/* Fertile Indus & Punjab Alluvial Green-Gold Belt */}
                <radialGradient id="fertilePunjabIndus" cx="52%" cy="38%" r="55%">
                  <stop offset="0%" stopColor="#73874f" stopOpacity="0.72" />
                  <stop offset="65%" stopColor="#657546" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#625238" stopOpacity="0" />
                </radialGradient>

                {/* Deccan Basalt Plateau Warm Umber */}
                <radialGradient id="deccanPlateauGrad" cx="65%" cy="80%" r="45%">
                  <stop offset="0%" stopColor="#5e4937" stopOpacity="0.7" />
                  <stop offset="100%" stopColor="#4f4331" stopOpacity="0" />
                </radialGradient>

                {/* Thar Sand Dunes */}
                <radialGradient id="tharDesertGrad" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#c79753" stopOpacity="0.62" />
                  <stop offset="100%" stopColor="#776444" stopOpacity="0" />
                </radialGradient>

                {/* Himalayan Massif & Snow Crest */}
                <linearGradient id="himalayaMassif" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#4f5563" />
                  <stop offset="60%" stopColor="#3e434f" />
                  <stop offset="100%" stopColor="#544d41" stopOpacity="0.2" />
                </linearGradient>

                {/* Balochistan / Kirthar Highlands */}
                <linearGradient id="balochMassif" x1="0%" y1="0%" x2="100%" y2="20%">
                  <stop offset="0%" stopColor="#5b4736" />
                  <stop offset="100%" stopColor="#6c5641" stopOpacity="0.35" />
                </linearGradient>

                <filter id="riverGlow" x="-10%" y="-10%" width="120%" height="120%">
                  <feDropShadow dx="0" dy="0" stdDeviation="2.2" floodColor="#38bdf8" floodOpacity="0.5" />
                </filter>
              </defs>

              {/* 1. ARABIAN SEA BACKGROUND */}
              <rect width="1000" height="635" fill="url(#oceanSea)" />

              {/* Subtle ocean bathymetric shelf bands */}
              <path
                d="M 0,410 Q 170,398 370,425 Q 435,442 465,485 Q 445,545 535,555 Q 585,540 595,485 Q 608,472 622,520 Q 640,585 655,635 L 0,635 Z"
                fill="#072c46"
                opacity="0.6"
              />

              {/* 2. REALISTIC COASTLINE & SUBCONTINENT LANDMASS */}
              {/* Coast runs from W Makran (y~374) past Sutkagendor -> Karachi/Indus Delta (385,395)
                  -> Rann of Kutch tidal bay -> Saurashtra Peninsula (475..592, 448..522)
                  -> Gulf of Khambhat up to Lothal (602, 466) -> Konkan Coast (620..650, 475..635) */}
              <path
                d="M 0,0 L 1000,0 L 1000,635 L 652,635
                   Q 638,575 628,515
                   Q 620,478 606,464
                   Q 596,472 588,506
                   Q 572,535 524,528
                   Q 472,512 466,474
                   Q 462,452 496,440
                   Q 448,430 434,405
                   Q 405,392 382,394
                   Q 318,382 232,374
                   Q 125,368 0,378 Z"
                fill="url(#subcontinentTerrain)"
              />

              {/* Continental Shelf Coastline Highlight */}
              <path
                d="M 0,378 Q 125,368 232,374 Q 318,382 382,394 Q 405,392 434,405 Q 448,430 496,440 Q 462,452 466,474 Q 472,512 524,528 Q 572,535 588,506 Q 596,472 606,464 Q 620,478 628,515 Q 638,575 652,635"
                fill="none"
                stroke="#7dd3fc"
                strokeWidth="3.2"
                strokeOpacity="0.6"
              />

              {/* 3. TOPOGRAPHIC RELIEF LAYERS */}
              {/* Balochistan & Kirthar / Sulaiman Western Highlands (West of Indus, North of Makran Coast) */}
              <path
                d="M 0,30 Q 220,45 318,125 Q 355,215 342,325 Q 255,342 0,348 Z"
                fill="url(#balochMassif)"
              />
              <g stroke="#9b7d5e" strokeOpacity="0.48" strokeWidth="1.6" fill="none" strokeLinecap="round">
                <path d="M 35,140 Q 110,115 175,152 Q 245,188 308,165" />
                <path d="M 28,215 Q 108,185 182,226 Q 252,258 315,235" />
                <path d="M 42,285 Q 118,258 188,295 Q 252,322 308,302" />
                <path d="M 295,155 Q 328,215 320,285" />
              </g>

              {/* Himalayan & Pir Panjal Ranges (Northeast arc) */}
              <path
                d="M 340,0 L 1000,0 L 1000,175 Q 875,165 765,135 Q 645,98 515,68 Q 410,42 340,0 Z"
                fill="url(#himalayaMassif)"
              />
              <g stroke="#e2e8f0" strokeOpacity="0.44" strokeWidth="1.9" fill="none" strokeLinecap="round">
                <path d="M 435,24 L 485,8 L 535,34 L 588,12 L 642,42 L 698,16 L 758,48 L 818,22 L 882,58 L 950,28" />
                <path d="M 525,64 L 580,44 L 635,72 L 695,48 L 755,82 L 818,56 L 885,92 L 945,68" />
                <path d="M 632,100 L 692,82 L 752,112 L 818,92 L 885,124" />
              </g>

              {/* Western Ghats Escarpment along Konkan Coast */}
              <g stroke="#8a7153" strokeOpacity="0.55" strokeWidth="2.2" fill="none" strokeLinecap="round">
                <path d="M 642,495 Q 652,538 666,585 Q 674,615 680,632" />
                <path d="M 652,510 Q 664,552 678,598" />
              </g>

              {/* Fertile Punjab–Indus–Haryana Alluvial Plains & Deccan Shading */}
              <path
                d="M 355,95 Q 615,65 865,175 Q 895,285 755,340 Q 535,365 365,382 Q 320,255 355,95 Z"
                fill="url(#fertilePunjabIndus)"
              />
              <ellipse cx="735" cy="545" rx="145" ry="95" fill="url(#deccanPlateauGrad)" />

              {/* Thar Desert & Sand Dune Stipples (South-East of Indus, South of Ghaggar) */}
              <ellipse cx="565" cy="312" rx="110" ry="62" fill="url(#tharDesertGrad)" />
              <g stroke="#e0b26d" strokeOpacity="0.38" strokeWidth="1.5" fill="none">
                <path d="M 498,295 Q 525,285 552,295" />
                <path d="M 548,318 Q 578,306 608,318" />
                <path d="M 518,338 Q 548,326 578,338" />
                <path d="M 588,295 Q 615,285 642,296" />
              </g>

              {/* Rann of Kutch Seasonal Saline Marsh + Khadir Bet Island (around Dholavira 494,408) */}
              <path
                d="M 432,402 Q 492,380 568,400 Q 580,432 542,442 Q 485,442 442,422 Z"
                fill="#1d748d"
                fillOpacity="0.64"
                stroke="#38bdf8"
                strokeWidth="1.5"
                strokeDasharray="5 3"
                strokeOpacity="0.65"
              />
              {/* Khadir Bet rocky island inside Rann */}
              <path d="M 476,400 Q 496,393 516,403 Q 512,418 480,415 Z" fill="#8b7654" stroke="#c5ab7c" strokeWidth="1.2" />

              {/* Cartographic Latitude/Longitude Grid */}
              <g stroke="#ffffff" strokeOpacity="0.06" strokeWidth="1" strokeDasharray="3 6">
                <line x1="200" y1="0" x2="200" y2="635" />
                <line x1="400" y1="0" x2="400" y2="635" />
                <line x1="600" y1="0" x2="600" y2="635" />
                <line x1="800" y1="0" x2="800" y2="635" />
                <line x1="0" y1="160" x2="1000" y2="160" />
                <line x1="0" y1="320" x2="1000" y2="320" />
                <line x1="0" y1="480" x2="1000" y2="480" />
              </g>

              {/* 4. RIVER NETWORKS & PALEOCHANNELS (Matched strictly to settlement coordinates!) */}
              <g filter="url(#riverGlow)">
                {/* Indus Mainstem: Himalayas -> Attock -> Panjnad confluence (462,255) -> Mohenjo-daro (400,290) -> Chanhudaro (432,326) -> Delta (384,394) */}
                <path
                  d="M 555,22 Q 495,88 475,168 Q 470,222 455,256 Q 422,276 406,294 Q 418,325 402,358 Q 390,378 384,396"
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="5.2"
                  strokeLinecap="round"
                />
                {/* Indus Delta distributaries */}
                <path d="M 392,374 Q 368,386 356,396" fill="none" stroke="#38bdf8" strokeWidth="2.4" opacity="0.85" />
                <path d="M 394,376 Q 412,388 424,402" fill="none" stroke="#38bdf8" strokeWidth="2.4" opacity="0.85" />

                {/* 1. Jhelum River */}
                <path d="M 605,52 Q 555,105 522,162 Q 505,196 492,216" fill="none" stroke="#38bdf8" strokeWidth="2.6" opacity="0.85" />
                {/* 2. Chenab River (passes directly by Manda 696,94) */}
                <path d="M 735,44 Q 716,74 696,94 Q 635,142 548,186 Q 512,206 492,216" fill="none" stroke="#38bdf8" strokeWidth="3.0" opacity="0.88" />
                {/* 3. Ravi River (passes directly by Harappa 615,174) */}
                <path d="M 732,118 Q 665,148 615,174 Q 565,200 520,218" fill="none" stroke="#38bdf8" strokeWidth="3.0" opacity="0.9" />
                {/* 4. Beas River */}
                <path d="M 755,140 Q 705,168 655,194" fill="none" stroke="#38bdf8" strokeWidth="2.4" opacity="0.82" />
                {/* 5. Sutlej River -> Panjnad -> Indus confluence */}
                <path d="M 805,134 Q 720,175 655,194 Q 595,212 520,218 Q 485,234 455,256" fill="none" stroke="#38bdf8" strokeWidth="3.2" opacity="0.88" />

                {/* Yamuna & Hindon Rivers (East Doab, passes Alamgirpur 822,230) */}
                <path d="M 838,142 Q 832,192 822,230 Q 842,292 895,355" fill="none" stroke="#38bdf8" strokeWidth="2.8" opacity="0.82" />
                <path d="M 812,148 Q 798,215 812,265 Q 845,315 895,355" fill="none" stroke="#38bdf8" strokeWidth="2.6" opacity="0.78" />

                {/* Sabarmati River (flows past Lothal 602,466 into Gulf of Khambhat) */}
                <path d="M 642,368 Q 622,422 602,466" fill="none" stroke="#38bdf8" strokeWidth="2.5" opacity="0.76" />

                {/* Dasht River (Makran, passes Sutkagendor 125,352 to sea) */}
                <path d="M 118,288 Q 124,322 125,352 Q 126,362 122,372" fill="none" stroke="#38bdf8" strokeWidth="2.5" opacity="0.78" />

                {/* Pravara & Godavari River (Deccan, passes Daimabad 696,562) */}
                <path d="M 652,542 Q 675,556 696,562 Q 775,568 885,552" fill="none" stroke="#38bdf8" strokeWidth="2.7" opacity="0.78" />
              </g>

              {/* Ghaggar–Hakra Seasonal Paleochannel (Banawali 728,212 -> Kalibangan 665,226 -> Ganweriwala 530,248 -> Rann) */}
              <path
                d="M 780,175 Q 748,198 728,212 Q 698,220 665,226 Q 598,236 530,248 Q 485,295 458,395"
                fill="none"
                stroke="#2dd4bf"
                strokeWidth="3.2"
                strokeDasharray="8 5"
                opacity="0.92"
              />
              {/* Drishadvati / Chautang tributary passing Rakhigarhi (772,232) */}
              <path
                d="M 792,188 Q 785,212 772,232 Q 732,234 695,224"
                fill="none"
                stroke="#2dd4bf"
                strokeWidth="2.2"
                strokeDasharray="5 4"
                opacity="0.78"
              />

              {/* 5. GEOGRAPHIC REGION & WATER BODY LABELS */}
              <text x="58" y="195" fill="#e5d5b7" fontSize="11" fontWeight="800" letterSpacing="1.6" opacity="0.88">
                BALOCHISTAN HIGHLANDS
              </text>
              <text x="645" y="34" fill="#f1f5f9" fontSize="12" fontWeight="900" letterSpacing="1.8" opacity="0.92">
                HIMALAYAN RANGES
              </text>
              <text x="518" y="314" fill="#fde047" fontSize="10" fontWeight="800" letterSpacing="1" opacity="0.82">
                THAR DESERT
              </text>
              <text x="415" y="256" fill="#7dd3fc" fontSize="10.5" fontWeight="800" transform="rotate(-58 415 256)">
                Indus River
              </text>
              <text x="562" y="182" fill="#7dd3fc" fontSize="9.5" fontWeight="700" transform="rotate(-24 562 182)">
                Ravi
              </text>
              <text x="618" y="138" fill="#7dd3fc" fontSize="9.5" fontWeight="700" transform="rotate(-32 618 138)">
                Chenab
              </text>
              <text x="556" y="264" fill="#5eead4" fontSize="10" fontWeight="800" transform="rotate(-11 556 264)">
                Ghaggar–Hakra Paleochannel
              </text>
              <text x="454" y="428" fill="#67e8f9" fontSize="9.5" fontWeight="800">
                Rann of Kutch
              </text>
              <text x="506" y="502" fill="#e2d4b7" fontSize="9.5" fontWeight="800" opacity="0.85">
                SAURASHTRA
              </text>
              <text x="155" y="508" fill="#38bdf8" fontSize="16" fontWeight="900" letterSpacing="3.5">
                ARABIAN SEA
              </text>
              <text x="692" y="518" fill="#cbd5e1" fontSize="11" fontWeight="800" letterSpacing="1.2" opacity="0.85">
                DECCAN PLATEAU
              </text>

              {/* Compass Rose & Scale Bar */}
              <g transform="translate(65, 565)" opacity="0.88">
                <circle r="24" fill="#062238" stroke="#38bdf8" strokeWidth="1.2" strokeOpacity="0.65" />
                <polygon points="0,-20 5,-4 0,-8 -5,-4" fill="#fbbf24" />
                <polygon points="0,20 5,4 0,8 -5,4" fill="#94a3b8" />
                <polygon points="20,0 4,5 8,0 4,-5" fill="#94a3b8" />
                <polygon points="-20,0 -4,5 -8,0 -4,-5" fill="#94a3b8" />
                <text x="0" y="-27" textAnchor="middle" fill="#fde68a" fontSize="10" fontWeight="900">N</text>
              </g>
              <g transform="translate(822, 595)">
                <rect x="-8" y="-17" width="145" height="28" rx="6" fill="#0f172a" fillOpacity="0.78" />
                <line x1="6" y1="0" x2="116" y2="0" stroke="#e2e8f0" strokeWidth="2.4" />
                <line x1="6" y1="-5" x2="6" y2="5" stroke="#e2e8f0" strokeWidth="2" />
                <line x1="61" y1="-4" x2="61" y2="4" stroke="#e2e8f0" strokeWidth="1.5" />
                <line x1="116" y1="-5" x2="116" y2="5" stroke="#e2e8f0" strokeWidth="2" />
                <text x="61" y="-6" textAnchor="middle" fill="#e2e8f0" fontSize="9.5" fontWeight="700">
                  ~300 km
                </text>
              </g>

              {/* 6. SCHEMATIC TRADE CORRIDORS */}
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
                        strokeWidth={isActive ? 4.0 : 2.2}
                        strokeDasharray={isActive ? '10 4' : '6 5'}
                        opacity={isActive ? 0.95 : 0.6}
                      />
                    </g>
                  );
                })}

              {/* 7. ALL 14 SETTLEMENT MARKERS WITH NON-OVERLAPPING LABELS */}
              {visibleSettlements.map((site) => {
                const isSelected = site.id === selectedSite.id;
                const isHovered = site.id === hoveredSiteId;
                const isVisited = visitedSiteIds.includes(site.id);
                const activeInEra = site.periodsActive.includes(selectedPeriod);
                const isMajor = site.category === 'major_urban';
                const r = isMajor ? 10 : 7.5;
                const off = LABEL_OFFSETS[site.id] || { dx: 0, dy: -(r + 8), anchor: 'middle' };

                return (
                  <g
                    key={site.id}
                    transform={`translate(${site.mapCoords.x}, ${site.mapCoords.y})`}
                    onClick={() => {
                      onSelectSite(site.id);
                      setHoveredSiteId(site.id);
                    }}
                    onDoubleClick={() => onTravelToSite(site.id)}
                    onMouseEnter={() => setHoveredSiteId(site.id)}
                    onMouseLeave={() => setHoveredSiteId((cur) => (cur === site.id ? null : cur))}
                    className="cursor-pointer"
                    data-testid={`map-site-${site.id}`}
                  >
                    <circle r={r + 12} fill="#ffffff" fillOpacity="0" />
                    {(isSelected || isHovered) && (
                      <circle
                        r={r + 7}
                        fill="none"
                        stroke={isSelected ? '#fb923c' : '#fde047'}
                        strokeWidth="2.4"
                        opacity="0.95"
                      />
                    )}
                    {site.cautiousReconstruction && (
                      <circle
                        r={r + 3.8}
                        fill="none"
                        stroke="#fde047"
                        strokeWidth="1.4"
                        strokeDasharray="3 2"
                        opacity="0.82"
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
                      strokeWidth={isVisited ? 2.6 : 2}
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
                      style={{ paintOrder: 'stroke', stroke: '#020617', strokeWidth: 3.5 }}
                    >
                      {site.name}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Hover / Tap True Site Fact Card */}
            <div
              className="pointer-events-auto absolute bottom-2.5 left-2.5 max-w-[320px] sm:max-w-sm p-2.5 rounded-xl bg-slate-950/94 border border-amber-500/50 shadow-2xl text-slate-100"
              data-testid="map-fact-card"
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-black text-amber-300 truncate">
                  {focusFactSite.name}
                </span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-800 text-sky-300 shrink-0">
                  {focusFactSite.riverOrCoastContext.split(' ')[0]} ·{' '}
                  {focusFactSite.category === 'major_urban' ? 'Major City' : 'Regional Site'}
                </span>
              </div>
              <p className="text-[11px] text-slate-200 leading-snug mb-1.5">{trueFactText}</p>
              <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                <span>Hover or tap site · Double-tap to travel</span>
                <button
                  type="button"
                  onClick={() => onTravelToSite(focusFactSite.id)}
                  className="px-2 py-0.5 rounded bg-orange-600 hover:bg-orange-500 text-white font-bold cursor-pointer"
                >
                  Travel
                </button>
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
              <span className="w-4 h-0.5 border-t-2 border-dashed border-teal-400 inline-block" /> Ghaggar–Hakra Paleochannel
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

        {/* Right Side Inspector & Site Directory */}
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
                    onClick={() => {
                      onSelectSite(s.id);
                      setHoveredSiteId(s.id);
                    }}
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
