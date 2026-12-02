/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Extra Indus Valley people merged into each settlement at runtime.
 * Adds women and more workers so the city is not all men.
 */

import type { HistoricalCharacterProfile } from './types';

const talk = (id: string, question: string, response: string, evidenceBasis: string) => ({
  id,
  question,
  response,
  evidenceBasis,
});

export const EXTRA_CAST: Record<string, HistoricalCharacterProfile[]> = {
  'mohenjo-daro': [
    {
      id: 'md-char-beadwoman',
      roleTitle: 'Carnelian Bead Maker',
      craftOrActivity: 'Drilling and polishing beads at a street workshop',
      greeting: 'These beads go to the river boats. Each hole is drilled by hand.',
      anchorPosition: [6, 0, 4],
      colorAccent: '#c026d3',
      dialogueOptions: [
        talk('md-w1', 'What are you making?', 'Red carnelian beads. We heat the stone, then drill it with a tiny stone bit.', 'Bead workshops and carnelian found at Indus sites.'),
        talk('md-w2', 'Who buys them?', 'Traders take them down the river and to the coast.', 'Indus beads found far from the cities.'),
      ],
    },
    {
      id: 'md-char-waterwoman',
      roleTitle: 'Water Carrier',
      craftOrActivity: 'Filling pots at the well each morning',
      greeting: 'The well is deep. I fill the pots before the street gets busy.',
      anchorPosition: [-4, 0, 6],
      colorAccent: '#0ea5e9',
      dialogueOptions: [
        talk('md-w3', 'Why so many wells?', 'Every block has one. We do not wait at a river gate for water.', 'Dozens of wells excavated at Mohenjo-daro.'),
      ],
    },
  ],
  harappa: [
    {
      id: 'ha-char-grainwoman',
      roleTitle: 'Grain Sorter',
      craftOrActivity: 'Sorting grain on the working platforms',
      greeting: 'We spread the grain on the brick platforms so the air can dry it.',
      anchorPosition: [4, 0, -2],
      colorAccent: '#eab308',
      dialogueOptions: [
        talk('ha-w1', 'What happens to the grain?', 'It is stored on the raised platforms, above flood water.', 'Harappa working platforms and granary debate.'),
      ],
    },
  ],
  dholavira: [
    {
      id: 'dh-char-signwoman',
      roleTitle: 'Signboard Keeper',
      craftOrActivity: 'Caring for the large sign by the north gate',
      greeting: 'Those signs face the gate. Visitors see them before they enter.',
      anchorPosition: [0, 0, 8],
      colorAccent: '#f97316',
      dialogueOptions: [
        talk('dh-w1', 'Can you read the signs?', 'We know the shapes. The full language is still not read today.', 'Dholavira signboard; Indus script undeciphered.'),
      ],
    },
  ],
  lothal: [
    {
      id: 'lo-char-dockwoman',
      roleTitle: 'Warehouse Clerk',
      craftOrActivity: 'Checking sealings on goods by the basin',
      greeting: 'Every bundle gets a clay sealing before it leaves the warehouse.',
      anchorPosition: [8, 0, 2],
      colorAccent: '#14b8a6',
      dialogueOptions: [
        talk('lo-w1', 'What is the basin for?', 'Boats come in with the tide. Some call it a dock, some a reservoir. We use it for boats.', 'Lothal basin debate; sealings found in the warehouse.'),
      ],
    },
  ],
  kalibangan: [
    {
      id: 'ka-char-fieldwoman',
      roleTitle: 'Field Worker',
      craftOrActivity: 'Tending the criss-cross ploughed field',
      greeting: 'See the crossed furrows? We plough one way, then the other.',
      anchorPosition: [-8, 0, 2],
      colorAccent: '#84cc16',
      dialogueOptions: [
        talk('ka-w1', 'Why cross the furrows?', 'It holds two crops in one field. The marks are still in the soil.', 'Kalibangan ploughed field, about 2800 BCE.'),
      ],
    },
  ],
  rakhigarhi: [
    {
      id: 'ra-char-potterwoman',
      roleTitle: 'Potter',
      craftOrActivity: 'Shaping pots and bangles at the workshop bench',
      greeting: 'The wheel turns all afternoon. These pots go to the drain-side houses.',
      anchorPosition: [5, 0, 3],
      colorAccent: '#fb7185',
      dialogueOptions: [
        talk('ra-w1', 'What clay do you use?', 'River clay, tempered so the pot does not crack in the kiln.', 'Pottery and bangle workshops at Rakhigarhi.'),
      ],
    },
  ],
};

export function withExtraCast<T extends { id: string; characters: HistoricalCharacterProfile[] }>(settlement: T): T {
  const extra = EXTRA_CAST[settlement.id] || [];
  if (!extra.length) return settlement;
  const ids = new Set(settlement.characters.map((c) => c.id));
  const merged = [...settlement.characters, ...extra.filter((c) => !ids.has(c.id))];
  return { ...settlement, characters: merged };
}
