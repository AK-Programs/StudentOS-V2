/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Indus Valley map. Rivers and sites in relative places, with a fact on hover.
 */

import React, { useState } from 'react';
import { INDUS_CIVILIZATION_PACKAGE } from '../../../../lib/simulations/timeTravel/indusValleyData';

interface Props {
  selectedSiteId: string;
  selectedPeriod: string;
  visitedSiteIds: string[];
  onSelectSite: (siteId: string) => void;
  onTravelToSite: (siteId: string) => void;
}

const FACTS: Record<string, string> = {
  'mohenjo-daro': 'Great Bath, grid streets, covered drains',
  harappa: 'Working platforms and granary mounds',
  dholavira: 'Stone reservoirs and the north-gate signboard',
  lothal: 'Dock basin, warehouse, bead kiln',
  kalibangan: 'Ploughed field and fire altars',
  rakhigarhi: 'Pottery and bangle workshops',
};

export const IndusCivilizationMap: React.FC<Props> = ({ selectedSiteId, visitedSiteIds, onSelectSite, onTravelToSite }) => {
  const [hover, setHover] = useState<string | null>(null);
  const pkg = INDUS_CIVILIZATION_PACKAGE;
  const sites = pkg.settlements;

  return (
    <div className="relative w-full h-[460px] rounded-2xl overflow-hidden bg-gradient-to-b from-sky-950 to-amber-950 border border-slate-700">
      <svg viewBox="0 0 1000 640" className="w-full h-full">
        <path d="M 180,40 C 260,80 320,140 300,220 C 280,300 220,340 200,420 C 180,500 240,560 340,580 C 460,600 560,540 640,480 C 740,400 820,360 860,280 C 900,200 820,120 700,80 C 560,30 400,20 180,40 Z" fill="#14532d" opacity="0.35" />
        <path d="M 250,60 C 340,120 380,200 360,280 C 340,360 280,400 300,480" fill="none" stroke="#38bdf8" strokeWidth="6" opacity="0.7" />
        <path d="M 520,90 C 500,180 470,260 430,340 C 400,400 360,460 340,520" fill="none" stroke="#7dd3fc" strokeWidth="4" opacity="0.55" />
        <text x="40" y="36" fill="#e2e8f0" fontSize="18" fontWeight="700">Indus Valley Civilization</text>
        <text x="40" y="58" fill="#94a3b8" fontSize="12">Rivers in blue. Tap a site, then Travel.</text>
        {sites.map((s) => {
          const on = s.id === selectedSiteId;
          const seen = visitedSiteIds.includes(s.id);
          return (
            <g key={s.id} onMouseEnter={() => setHover(s.id)} onMouseLeave={() => setHover(null)} onClick={() => onSelectSite(s.id)} style={{ cursor: 'pointer' }}>
              <circle cx={s.mapCoords.x} cy={s.mapCoords.y} r={on ? 10 : 7} fill={seen ? '#34d399' : '#f59e0b'} stroke="#fff" strokeWidth="2" />
              <text x={s.mapCoords.x + 12} y={s.mapCoords.y + 4} fill="#fff" fontSize="12" fontWeight="600">{s.name}</text>
            </g>
          );
        })}
      </svg>
      {hover && (
        <div className="absolute bottom-4 left-4 right-4 rounded-xl bg-slate-950/90 border border-slate-700 p-3 text-sm text-slate-100">
          <div className="font-bold">{sites.find((s) => s.id === hover)?.name}</div>
          <div className="text-xs text-slate-300">{FACTS[hover] || sites.find((s) => s.id === hover)?.keySpecialty}</div>
          <button type="button" onClick={() => onTravelToSite(hover)} className="mt-2 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">Travel here</button>
        </div>
      )}
    </div>
  );
};
