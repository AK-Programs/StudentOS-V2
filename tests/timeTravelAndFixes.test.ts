/**
 * @file tests/timeTravelAndFixes.test.ts
 * Automated verification for:
 * 1. Improved Lasso Pen Loop Detection & Multi-Lobe Clipping (10 cases)
 * 2. Vehicle Simulation Mobile Long-Press Callout & Pointer Capture Safeguards
 * 3. History — Time Travel Simulation (Indus Valley Civilization 14 sites, 3 eras, evidence honesty)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  detectLassoLoop,
  isPointInLassoPolygons,
  cutStrokeWithLassoPolygon,
  applyClosedLoopLassoEraserToLines,
} from '../src/lib/whiteboardEraserGeometry';
import {
  SIMULATION_SUBJECT_META,
  SIMULATION_CATALOG,
} from '../src/lib/simulations/catalog';
import { INDUS_CIVILIZATION_PACKAGE } from '../src/lib/simulations/timeTravel/indusValleyData';

let passed = 0;
let failed = 0;

async function checkAsync(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    console.log(`✅ ${name}`);
    passed++;
  } catch (err: any) {
    console.error(`❌ ${name}:`, err?.message || err);
    failed++;
  }
}

function check(name: string, fn: () => void) {
  try {
    fn();
    console.log(`✅ ${name}`);
    passed++;
  } catch (err: any) {
    console.error(`❌ ${name}:`, err?.message || err);
    failed++;
  }
}

console.log('--- RUNNING PART 1: LASSO PEN CLOSURE (10 TEST CASES) ---');

// 1. Standard circular loop returning to start point
check('Lasso 1: Standard circular loop returning to start closes cleanly', () => {
  const pts: number[] = [];
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    pts.push(200 + Math.cos(a) * 60, 200 + Math.sin(a) * 60);
  }
  const res = detectLassoLoop(pts);
  assert.equal(res.isClosed, true);
  assert.ok(res.polygons && res.polygons.length >= 1);
  assert.equal(isPointInLassoPolygons({ x: 200, y: 200 }, res.polygons!), true);
  assert.equal(isPointInLassoPolygons({ x: 400, y: 400 }, res.polygons!), false);
});

// 2. Proximity return close to start (within 32px without touching exact vertex)
check('Lasso 2: Stopping close to start point closes loop', () => {
  const pts = [100, 100, 220, 100, 220, 220, 100, 220, 100, 128];
  const res = detectLassoLoop(pts, 40);
  assert.equal(res.isClosed, true);
  assert.equal(isPointInLassoPolygons({ x: 160, y: 160 }, res.polygons!), true);
});

// 3. Direct self-intersection at an earlier mid-segment
check('Lasso 3: Mid-segment self-intersection closes enclosed region', () => {
  const pts = [
    100, 200, // stem start
    200, 200,
    250, 120,
    340, 120,
    340, 240,
    240, 240,
    180, 170, // crosses segment [100,200 -> 200,200] or earlier body
  ];
  const res = detectLassoLoop(pts);
  assert.equal(res.isClosed, true);
  assert.equal(isPointInLassoPolygons({ x: 290, y: 180 }, res.polygons!), true);
});

// 4. Trimming lead-in and trailing stem beyond intersection
check('Lasso 4: Trims both lead-in stem and trailing overshoot stem', () => {
  const pts = [
    20, 200, // lead-in outside loop
    150, 200, // intersection neighborhood
    220, 100,
    340, 100,
    340, 260,
    150, 260,
    150, 170, // crosses horizontal stem at x=150, y=200
    150, 90,  // trailing overshoot well past crossing
  ];
  const res = detectLassoLoop(pts);
  assert.equal(res.isClosed, true);
  // Point on trimmed outer stem (x=60, y=200) must NOT be inside loop
  assert.equal(isPointInLassoPolygons({ x: 60, y: 200 }, res.polygons!), false);
  // Point inside rectangle must be inside
  assert.equal(isPointInLassoPolygons({ x: 260, y: 180 }, res.polygons!), true);
});

// 5. Tail proximity snap onto ANY earlier mid-segment WITHOUT crossing/overshoot
check('Lasso 5: Tail stopping close to earlier mid-segment closes without crossing', () => {
  const pts = [
    50, 200,  // long lead-in tail
    160, 200, // vertical join target around here (mid-path)
    160, 120,
    280, 120,
    280, 280,
    178, 202, // stops ~18px from segment near (160,200), nowhere near start (50,200)!
  ];
  const res = detectLassoLoop(pts, 42);
  assert.equal(res.isClosed, true);
  assert.equal(isPointInLassoPolygons({ x: 230, y: 190 }, res.polygons!), true);
});

// 6. Figure-8 loop closing back to start preserves BOTH lobes
check('Lasso 6: Figure-8 returning to start preserves both lobes', () => {
  // Left lobe (center 140,200) -> center pinch (200,200) -> Right lobe (center 260,200) -> pinch -> back to start
  const pts = [
    200, 200,
    150, 140,
    90, 140,
    90, 260,
    150, 260,
    200, 200, // center crossing
    250, 140,
    310, 140,
    310, 260,
    250, 260,
    202, 202, // close back near start
  ];
  const res = detectLassoLoop(pts);
  assert.equal(res.isClosed, true);
  assert.equal(isPointInLassoPolygons({ x: 120, y: 200 }, res.polygons!), true);
  assert.equal(isPointInLassoPolygons({ x: 280, y: 200 }, res.polygons!), true);
});

// 7. Chained multi-lobe figure-8 ending near mid-path preserves both enclosed lobes
check('Lasso 7: Multi-crossing chained figure-8 encloses both sibling lobes', () => {
  const pts = [
    120, 200,
    120, 110,
    220, 110,
    220, 260,
    120, 260,
    120, 180, // Lobe 1 closes near [120,200 -> 120,110]
    210, 180, // crosses right wall of Lobe 1
    330, 120,
    360, 240,
    220, 230,
    190, 210, // closes Lobe 2 back onto Lobe 1 wall
  ];
  const res = detectLassoLoop(pts);
  assert.equal(res.isClosed, true);
  assert.equal(isPointInLassoPolygons({ x: 165, y: 185 }, res.polygons!), true);
  assert.equal(isPointInLassoPolygons({ x: 300, y: 190 }, res.polygons!), true);
});

// 8. Partial stroke clipping preserves external ends + stroke pressures
check('Lasso 8: Clips crossing stroke segments and preserves external ends and pressures', () => {
  const boxLoop = [
    { x: 200, y: 100 },
    { x: 300, y: 100 },
    { x: 300, y: 200 },
    { x: 200, y: 200 },
    { x: 200, y: 100 },
  ];
  const stroke = [100, 150, 250, 150, 400, 150];
  const pressures = [0.2, 0.9, 0.4];
  const cut = cutStrokeWithLassoPolygon(stroke, boxLoop, pressures);
  assert.equal(cut.modified, true);
  assert.equal(cut.remainingPieces.length, 2);
  assert.ok(cut.remainingPressures && cut.remainingPressures.length === 2);
});

// 9. Transform-aware LineObj cutting inside applyClosedLoopLassoEraserToLines
check('Lasso 9: Respects translated/scaled LineObj coordinates', () => {
  const loop = [
    { x: 300, y: 300 },
    { x: 420, y: 300 },
    { x: 420, y: 420 },
    { x: 300, y: 420 },
    { x: 300, y: 300 },
  ];
  const res = applyClosedLoopLassoEraserToLines(
    [
      {
        id: 'line_t1',
        tool: 'pen',
        points: [0, 0, 100, 0],
        color: '#fff',
        brushSize: 4,
        x: 310,
        y: 350,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
      } as any,
    ],
    loop
  );
  assert.equal(res.hasModified, true);
  assert.equal(res.updatedLines.length, 0);
});

// 10. Rejects open unclosed curves / straight strokes
check('Lasso 10: Rejects unclosed open strokes and open arcs', () => {
  const openLine = [50, 50, 150, 80, 250, 120, 360, 180, 480, 220];
  const res1 = detectLassoLoop(openLine);
  assert.equal(res1.isClosed, false);

  const openU = [100, 100, 100, 300, 300, 300, 300, 100];
  const res2 = detectLassoLoop(openU);
  assert.equal(res2.isClosed, false);
});

console.log('\n--- RUNNING PART 2: VEHICLE MOBILE LONG-PRESS SAFEGUARD CHECKS ---');

check('VehicleControls: Driving stage enforces touchAction, WebkitTouchCallout, contextMenu & capture release', () => {
  const src = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/whiteboard/simulation/VehicleMotion3DStage.tsx'),
    'utf8'
  );
  assert.ok(src.includes("touchAction: 'none'"), 'Missing touchAction: none');
  assert.ok(src.includes("WebkitTouchCallout: 'none'"), 'Missing WebkitTouchCallout: none');
  assert.ok(src.includes("userSelect: 'none'"), 'Missing userSelect: none');
  assert.ok(src.includes('onContextMenu'), 'Missing onContextMenu prevention on driving controls');
  assert.ok(src.includes('onLostPointerCapture'), 'Missing onLostPointerCapture release guard');
  assert.ok(src.includes('pagehide'), 'Missing pagehide safety stop');
  assert.ok(!src.includes("document.addEventListener('contextmenu'"), 'Must NOT globally disable contextmenu');
});

console.log('\n--- RUNNING PART 3: HISTORY — TIME TRAVEL SIMULATION CHECKS ---');

check('Catalog: Includes History subject alongside existing 4 subjects', () => {
  const keys = Object.keys(SIMULATION_SUBJECT_META);
  assert.ok(keys.includes('physics'));
  assert.ok(keys.includes('biology'));
  assert.ok(keys.includes('chemistry'));
  assert.ok(keys.includes('mathematics'));
  assert.ok(keys.includes('history'));
  const indusSim = SIMULATION_CATALOG.find((s) => s.id === 'indus-valley-civilization');
  assert.ok(indusSim, 'Missing indus-valley-civilization simulation definition');
  assert.equal(indusSim!.subject, 'history');
});

check('Indus Valley Dataset: Contains all 14 required settlements & 3 periods', () => {
  const expectedSites = [
    'harappa',
    'mohenjo-daro',
    'dholavira',
    'rakhigarhi',
    'ganweriwala',
    'lothal',
    'kalibangan',
    'chanhudaro',
    'banawali',
    'surkotada',
    'sutkagendor',
    'alamgirpur',
    'manda',
    'daimabad',
  ];
  assert.equal(INDUS_CIVILIZATION_PACKAGE.periods.length, 3);
  assert.equal(INDUS_CIVILIZATION_PACKAGE.settlements.length, 14);
  for (const id of expectedSites) {
    const s = INDUS_CIVILIZATION_PACKAGE.settlements.find((site) => site.id === id);
    assert.ok(s, `Missing Indus settlement: ${id}`);
    assert.ok(s!.observationPoints.length >= 2, `${id} needs >= 2 observation points`);
    assert.ok(s!.interactiveObjects.length >= 2, `${id} needs >= 2 interactive objects`);
    assert.ok(s!.characters.length >= 1, `${id} needs >= 1 dialogue character`);
    assert.ok(s!.periodContexts.early && s!.periodContexts.mature && s!.periodContexts.late);
  }
});

check('Archaeological Integrity: Cautious flags, Lothal debate, Undeciphered script honesty, No WASD walk', () => {
  const cautiousSites = ['ganweriwala', 'sutkagendor', 'manda', 'alamgirpur', 'daimabad'];
  for (const id of cautiousSites) {
    const site = INDUS_CIVILIZATION_PACKAGE.settlements.find((s) => s.id === id);
    assert.equal(site?.cautiousReconstruction, true, `${id} should be flagged as cautiousReconstruction`);
  }

  const lothal = INDUS_CIVILIZATION_PACKAGE.settlements.find((s) => s.id === 'lothal')!;
  const lothalBasin = lothal.interactiveObjects.find((o) =>
    o.name.toLowerCase().includes('basin') || o.name.toLowerCase().includes('dockyard')
  );
  assert.ok(lothalBasin);
  assert.equal(lothalBasin!.evidenceStatus, 'uncertain_or_debated');

  const dholavira = INDUS_CIVILIZATION_PACKAGE.settlements.find((s) => s.id === 'dholavira')!;
  const signboard = dholavira.interactiveObjects.find(
    (o) => o.name.toLowerCase().includes('inscription') || o.name.toLowerCase().includes('signboard')
  );
  assert.ok(signboard);
  assert.ok(
    signboard!.evidenceNote.toLowerCase().includes('undeciphered') ||
      signboard!.functionSummary.toLowerCase().includes('undeciphered')
  );

  // Confirm Indus3DViewport unlocks free camera (enablePan = true, wide zoom) and working checkpoints
  const vpSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/whiteboard/simulation/timeTravel/Indus3DViewport.tsx'),
    'utf8'
  );
  assert.ok(vpSrc.includes('enablePan={true}'), 'Viewport must enable free panning');
  assert.ok(vpSrc.includes('minDistance={1.5}') && vpSrc.includes('maxDistance={140}'), 'Viewport must support close-up to whole-city zoom');
  assert.ok(vpSrc.includes('opacity={0} depthWrite={false}'), 'Checkpoint diamonds must use transparent non-visible-false raycast spheres');
  assert.ok(vpSrc.includes('speakIndusLine'), 'Viewport must trigger voice playback on person click');
});

(async () => {
  await checkAsync('Scene Builder: 14 Unique Site Plans, Larger Cities, Stocked Shop Trading & Clean Dialogue', async () => {
    const { buildIndusSettlementScene, resolveWallCollision } = await import(
      '../src/components/whiteboard/simulation/timeTravel/indus3DSceneBuilder'
    );

    const layoutSigs = new Set<string>();
    const minBuildingsBySite: Record<string, number> = {
      'mohenjo-daro': 14,
      harappa: 12,
      dholavira: 12,
      rakhigarhi: 14,
      chanhudaro: 11,
      kalibangan: 10,
      lothal: 10,
      banawali: 10,
    };

    for (const site of INDUS_CIVILIZATION_PACKAGE.settlements) {
      for (const ch of site.characters) {
        assert.ok(
          !ch.greeting.includes('1:2:4') && !ch.greeting.includes('1, 2, 4, 8, 16'),
          `${site.id} dataset character greeting should not repeat 1:2:4 or 1,2,4,8,16 ratio lines`
        );
      }

      const scene = buildIndusSettlementScene(site, 'mature', 'morning', null);
      assert.ok(scene.rootGroup, `${site.id} scene must provide rootGroup`);
      assert.ok(scene.layoutSignature, `${site.id} missing layoutSignature`);
      layoutSigs.add(scene.layoutSignature);

      const expectedMin = minBuildingsBySite[site.id] ?? 4;
      assert.ok(
        scene.buildingCount >= expectedMin,
        `${site.id} expected >= ${expectedMin} buildings, got ${scene.buildingCount}`
      );
      assert.ok(scene.shopCount >= 1, `${site.id} must have >= 1 stocked market shop`);
      assert.ok(
        scene.activityCharacters.length >= 10,
        `${site.id} expected >= 10 active people, got ${scene.activityCharacters.length}`
      );
      assert.ok(scene.activityCharacters.some((c) => c.gender === 'female'), `${site.id} must include women`);
      assert.ok(scene.activityCharacters.some((c) => c.gender === 'male'), `${site.id} must include men`);
      assert.ok(
        scene.activityCharacters.some((c) => Boolean(c.tradeRoute)),
        `${site.id} must include active counter-trading shopper routes`
      );
      for (const actor of scene.activityCharacters) {
        if (actor.greeting) {
          assert.ok(
            !actor.greeting.includes('1:2:4') && !actor.greeting.includes('1, 2, 4, 8, 16'),
            `${site.id} actor ${actor.id} greeting must not repeat 1:2:4 / weight ratio speech`
          );
        }
      }
      assert.ok(scene.wallColliders.length >= 5, `${site.id} must generate wall colliders`);
      assert.ok(scene.placeTargets.length >= 2, `${site.id} must expose quick-fly placeTargets`);
      scene.dispose();
    }

    assert.equal(layoutSigs.size, 14, `Expected 14 distinct settlement layoutSignatures, got ${layoutSigs.size}`);

    const mohenjoDaro = INDUS_CIVILIZATION_PACKAGE.settlements.find((s) => s.id === 'mohenjo-daro')!;
    const dholavira = INDUS_CIVILIZATION_PACKAGE.settlements.find((s) => s.id === 'dholavira')!;
    const lothal = INDUS_CIVILIZATION_PACKAGE.settlements.find((s) => s.id === 'lothal')!;

    const mdMorning = buildIndusSettlementScene(mohenjoDaro, 'mature', 'morning', null);
    const mdEvening = buildIndusSettlementScene(mohenjoDaro, 'mature', 'evening', null);
    const dhoScene = buildIndusSettlementScene(dholavira, 'mature', 'afternoon', null);
    const lotScene = buildIndusSettlementScene(lothal, 'mature', 'afternoon', null);

    assert.ok(mdMorning.potteryWheels.length >= 1, 'Must generate spinning potter wheel');
    const eveningWalker = mdEvening.activityCharacters.some((c) => c.id.includes('evening') || c.animationState === 'Walk');
    assert.ok(eveningWalker, 'Evening schedule must shift villager work/walk state');

    const mdLabels = mdMorning.placeTargets.map((p) => p.label.toLowerCase()).join(',');
    const dhoLabels = dhoScene.placeTargets.map((p) => p.label.toLowerCase()).join(',');
    const lotLabels = lotScene.placeTargets.map((p) => p.label.toLowerCase()).join(',');
    assert.ok(mdLabels.includes('bath'), 'Mohenjo-daro must include Great Bath place target');
    assert.ok(dhoLabels.includes('reservoir'), 'Dholavira must include Stone Reservoirs place target');
    assert.ok(lotLabels.includes('dock'), 'Lothal must include Dock Basin place target');

    const wallBox = mdMorning.wallColliders[0];
    const midX = (wallBox.minX + wallBox.maxX) * 0.5;
    const midZ = (wallBox.minZ + wallBox.maxZ) * 0.5;
    const pushed = resolveWallCollision(midX, midZ, 0.4, [wallBox]);
    assert.equal(pushed.collided, true, 'Wall collision must detect penetration');

    assert.ok(
      fs.existsSync(path.resolve(process.cwd(), 'public/models/indus_male.glb')),
      'Rigged Male GLB must exist in public/models/'
    );
    assert.ok(
      fs.existsSync(path.resolve(process.cwd(), 'public/models/indus_female.glb')),
      'Rigged Female GLB must exist in public/models/'
    );

    const arrivalSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/whiteboard/simulation/timeTravel/TimeMachineArrival.tsx'),
      'utf8'
    );
    assert.ok(arrivalSrc.includes('WARP_MS = 6000') && arrivalSrc.includes('FLASH_MS = 1000') && arrivalSrc.includes('CARD_MS = 2000'));
    assert.ok(arrivalSrc.includes('You have arrived.'));

    const modalSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/whiteboard/simulation/timeTravel/DiscoveryAndComparisonModal.tsx'),
      'utf8'
    );
    assert.ok(modalSrc.includes('character.dialogueOptions || []'), 'Dialogue modal must safely guard dialogueOptions');
    assert.ok(modalSrc.includes('speakIndusLine'), 'Dialogue modal must speak lines cleanly');

    const mapSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/whiteboard/simulation/timeTravel/IndusCivilizationMap.tsx'),
      'utf8'
    );
    assert.ok(mapSrc.includes('SITE_TRUE_MAP_FACTS'), 'Map must include factual per-site notes');
    assert.ok(mapSrc.includes('data-testid="map-fact-card"'), 'Map must render interactive site fact card');
    assert.ok(mapSrc.includes('Ghaggar–Hakra'), 'Map must include Ghaggar-Hakra river label');
    assert.ok(mapSrc.includes('Gulf of Khambhat'), 'Map must include Gulf of Khambhat coastal label');

    mdMorning.dispose();
    mdEvening.dispose();
    dhoScene.dispose();
    lotScene.dispose();
  });

  console.log(`\nTime Travel & Fixes Verification Summary: ${passed} Passed, ${failed} Failed.`);
  if (failed > 0) process.exit(1);
  process.exit(0);
})();
