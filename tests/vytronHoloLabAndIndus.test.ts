/**
 * @file tests/vytronHoloLabAndIndus.test.ts
 * Automated verification for:
 * 1. VYTRON entry replacement & strictly 2-card futuristic landing overlay
 * 2. HoloLab 6-subject / 14-module pedagogical data + Three.js 3D builders & cleanup
 * 3. Preserved 43-simulation Simulation Sandbox (including Time Travel & Vehicle 3D)
 * 4. Indus Valley 3D fixes across all 14 unique sites (zero wall spawn/path overlap, props, solids)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SIMULATION_CATALOG, SIMULATION_SUBJECT_META } from '../src/lib/simulations/catalog';
import { INDUS_CIVILIZATION_PACKAGE } from '../src/lib/simulations/timeTravel/indusValleyData';
import {
  HOLOLAB_MODULES,
  HOLOLAB_SUBJECTS,
  getHoloLabModulesBySubject,
} from '../src/components/whiteboard/vytron/hololab/holoLabCatalog';
import { buildHoloLabScene } from '../src/components/whiteboard/vytron/hololab/holoLabSceneBuilders';
import {
  buildIndusSettlementScene,
  resolveWallCollision,
} from '../src/components/whiteboard/simulation/timeTravel/indus3DSceneBuilder';

let passed = 0;
let failed = 0;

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

console.log('--- PART 1: VYTRON ENTRY POINT & STRICTLY 2-CARD LANDING ---');

check('TopBar replaces Simulation Laboratory dropdown label with VYTRON', () => {
  const topBarSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/whiteboard/WhiteboardStudioTopBar.tsx'),
    'utf8'
  );
  assert.ok(topBarSrc.includes('data-testid="whiteboard-vytron-menu-btn"'), 'Missing VYTRON test id button');
  assert.ok(topBarSrc.includes('>VYTRON<') || topBarSrc.includes('VYTRON'), 'Missing VYTRON visible label');
  assert.ok(!topBarSrc.includes('Simulation Laboratory'), 'Simulation Laboratory label should be replaced with VYTRON');
});

check('VytronModal has futuristic branding, tagline, reduced-motion support, and strictly 2 landing cards', () => {
  const vytronSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/whiteboard/vytron/VytronModal.tsx'),
    'utf8'
  );
  assert.ok(vytronSrc.includes('VYTRON'), 'Must display VYTRON branding');
  assert.ok(vytronSrc.includes('Explore Beyond Reality.'), 'Must display tagline "Explore Beyond Reality."');
  assert.ok(vytronSrc.includes('useReducedMotion') || vytronSrc.includes('prefers-reduced-motion'), 'Must respect reduced-motion');
  assert.ok(vytronSrc.includes('Open HoloLab'), 'Missing Open HoloLab CTA');
  assert.ok(vytronSrc.includes('Open Simulation Sandbox'), 'Missing Open Simulation Sandbox CTA');
  assert.ok(vytronSrc.includes('data-testid="vytron-card-hololab"'), 'Missing HoloLab landing card');
  assert.ok(vytronSrc.includes('data-testid="vytron-card-sandbox"'), 'Missing Simulation Sandbox landing card');
  assert.ok(!vytronSrc.includes('vytron-card-timetravel'), 'Must NOT add Time Travel as a 3rd landing card');
});

console.log('\n--- PART 2: HOLOLAB 6 SUBJECTS, PEDAGOGICAL FLOW & 3D SCENE BUILDERS ---');

check('HoloLab covers all 6 required subjects with complete learning modules', () => {
  const expectedSubjects = ['biology', 'chemistry', 'physics', 'astronomy', 'earth_science', 'mathematics'] as const;
  assert.equal(HOLOLAB_SUBJECTS.length, 6);
  for (const subj of expectedSubjects) {
    assert.ok(HOLOLAB_SUBJECTS.some((s) => s.id === subj), `Missing subject ${subj}`);
    const mods = getHoloLabModulesBySubject(subj);
    assert.ok(mods.length >= 2, `Expected >= 2 modules for ${subj}, got ${mods.length}`);
  }
  assert.ok(HOLOLAB_MODULES.length >= 14, `Expected >= 14 HoloLab modules, got ${HOLOLAB_MODULES.length}`);

  let count2D = 0;
  let totalQuiz = 0;
  for (const mod of HOLOLAB_MODULES) {
    assert.ok(mod.learningObjective.length > 10, `${mod.id} missing learningObjective`);
    assert.ok(mod.introduction.length > 20, `${mod.id} missing introduction`);
    assert.ok(mod.parts.length >= 3, `${mod.id} must have >= 3 selectable parts`);
    assert.ok(mod.guidedSteps.length >= 2, `${mod.id} must have >= 2 guided steps`);
    assert.ok(mod.challenge && mod.challenge.targetPartId, `${mod.id} must include 3D challenge`);
    assert.ok(mod.quiz.length >= 1, `${mod.id} must have >= 1 quiz question`);
    totalQuiz += mod.quiz.length;
    assert.ok(mod.summaryPoints.length >= 2, `${mod.id} missing summaryPoints`);
    if (mod.complementary2D) count2D++;
  }
  assert.ok(totalQuiz >= 16, `Expected >= 16 total quiz questions across HoloLab, got ${totalQuiz}`);
  assert.ok(count2D >= 6, `Expected >= 6 HoloLab modules with complementary2D visuals, got ${count2D}`);
});

check('All 14 HoloLab 3D scenes & variants build interactive meshes, explode vectors, and dispose cleanly', () => {
  for (const mod of HOLOLAB_MODULES) {
    const variants = mod.supportsVariantSelector
      ? mod.supportsVariantSelector.options.map((v) => v.id)
      : [undefined];
    for (const vId of variants) {
      const built = buildHoloLabScene(mod, vId);
      assert.ok(built.rootGroup, `${mod.id} (${vId || 'default'}) missing rootGroup`);
      assert.ok(built.interactiveMeshes.length >= 3, `${mod.id} (${vId || 'default'}) expected >= 3 interactive meshes`);
      assert.ok(built.explodableParts.length >= 3, `${mod.id} (${vId || 'default'}) expected >= 3 explodable parts`);
      built.update(0.016, 1.5);
      built.dispose();
    }
  }
});

check('HoloLabWorkspace & HoloLabViewport implement OrbitControls, WebGL recovery, pins, Guided/Free modes & Snapshot', () => {
  const vpSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/whiteboard/vytron/hololab/HoloLabViewport.tsx'),
    'utf8'
  );
  const wsSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/whiteboard/vytron/hololab/HoloLabWorkspace.tsx'),
    'utf8'
  );
  assert.ok(vpSrc.includes('OrbitControls'), 'HoloLabViewport must use OrbitControls');
  assert.ok(vpSrc.includes('webglcontextlost'), 'HoloLabViewport must handle WebGL context loss');
  assert.ok(vpSrc.includes('RoomEnvironment'), 'HoloLabViewport must include environment lighting');
  assert.ok(vpSrc.includes('Raycaster'), 'HoloLabViewport must support 3D raycast part selection');
  assert.ok(wsSrc.includes('Free Explore') && wsSrc.includes('Guided'), 'HoloLabWorkspace must toggle Guided vs Free Exploration');
  assert.ok(wsSrc.includes('onInsertSnapshotToBoard'), 'HoloLabWorkspace must support Whiteboard snapshot');
});

console.log('\n--- PART 3: PRESERVED SIMULATION SANDBOX (43 SIMULATIONS) ---');

check('Simulation Sandbox preserves all 43 simulations across all 5 subjects & mounts cleanly in Whiteboard2', () => {
  assert.equal(SIMULATION_CATALOG.length, 43, `Expected 43 preserved simulations, got ${SIMULATION_CATALOG.length}`);
  assert.ok(Object.keys(SIMULATION_SUBJECT_META).length === 5);

  const wbSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/Whiteboard2.tsx'), 'utf8');
  assert.ok(wbSrc.includes('<VytronModal'), 'Whiteboard2 must mount VytronModal');
  assert.ok(wbSrc.includes('isOpen={simulationLabOpen}'), 'Whiteboard2 must wire simulationLabOpen to VytronModal');

  const labSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/whiteboard/simulation/SimulationLabModal.tsx'),
    'utf8'
  );
  assert.ok(labSrc.includes('Simulation Sandbox'), 'Rebranded Simulation Sandbox label missing');
  assert.ok(labSrc.includes('embeddedInVytron'), 'SimulationLabModal must support embeddedInVytron mode');
});

console.log('\n--- PART 4: INDUS VALLEY 14-SITE 3D COLLISION, MONUMENT & PROP VERIFICATION ---');

check('All 14 Indus settlements have zero wall spawn overlaps, clear patrol paths, non-empty props, and realistic details', () => {
  const builderSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/whiteboard/simulation/timeTravel/indus3DSceneBuilder.ts'),
    'utf8'
  );
  const viewportSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/whiteboard/simulation/timeTravel/Indus3DViewport.tsx'),
    'utf8'
  );

  assert.ok(builderSrc.includes('resolveFreePlacement'), 'Builder must validate building footprints against monuments');
  assert.ok(builderSrc.includes('makeWaterRippleTexture'), 'Builder must add rippled water textures');
  assert.ok(viewportSrc.includes('circleGeometry args={[0.42, 20]}'), 'Viewport must render soft ground contact shadows');
  assert.ok(viewportSrc.includes('0.65 * steerSignRef.current'), 'Viewport must use smooth angled wall steering');

  for (const period of ['early', 'mature', 'late'] as const) {
    for (const site of INDUS_CIVILIZATION_PACKAGE.settlements) {
      const built = buildIndusSettlementScene(site, period, 'afternoon', null);
      const actors = built.activityCharacters;
      const elevatedLabels = new Set([
        'mohenjo-citadel-mound',
        'harappa-mound-f',
        'kalibangan-citadel',
        'banawali-apsidal-citadel',
      ]);

      for (let i = 0; i < actors.length; i++) {
        const actor = actors[i];
        assert.ok(actor.propType && actor.propType !== 'none', `${site.id}/${period}/${actor.id} must have a visible activity prop`);

        const spawnRes = resolveWallCollision(actor.position[0], actor.position[2], 0.22, built.wallColliders);
        assert.equal(
          spawnRes.collided,
          false,
          `${site.id}/${period}/${actor.id} spawn [${actor.position.join(', ')}] collides with wall`
        );

        const occSpawnRes = resolveWallCollision(actor.position[0], actor.position[2], 0.22, built.occupiedFootprints);
        assert.equal(
          occSpawnRes.collided,
          false,
          `${site.id}/${period}/${actor.id} spawn [${actor.position.join(', ')}] overlaps occupiedFootprints`
        );

        const activeProtected = built.protectedFootprints.filter(
          (b) => !(actor.position[1] >= 1.2 && b.label && elevatedLabels.has(b.label))
        );
        const protSpawnRes = resolveWallCollision(actor.position[0], actor.position[2], 0.22, activeProtected);
        assert.equal(
          protSpawnRes.collided,
          false,
          `${site.id}/${period}/${actor.id} spawn [${actor.position.join(', ')}] overlaps protectedFootprints`
        );

        // Minimum 0.8 spacing between any two people on the same elevation
        for (let j = i + 1; j < actors.length; j++) {
          const other = actors[j];
          const dy = Math.abs(actor.position[1] - other.position[1]);
          const dist = Math.hypot(actor.position[0] - other.position[0], actor.position[2] - other.position[2]);
          assert.ok(
            dy >= 1.5 || dist >= 0.8,
            `${site.id}/${period}: ${actor.id} & ${other.id} overlap (dist=${dist.toFixed(2)})`
          );
        }

        // Verify every patrol loop segment stays clear of solid walls & footprints
        if (actor.waypoints && actor.waypoints.length >= 2) {
          for (let k = 0; k < actor.waypoints.length; k++) {
            const p1 = actor.waypoints[k];
            const p2 = actor.waypoints[(k + 1) % actor.waypoints.length];
            const dist = Math.hypot(p2[0] - p1[0], p2[2] - p1[2]);
            const steps = Math.max(2, Math.ceil(dist / 0.6));
            for (let s = 0; s <= steps; s++) {
              const t = s / steps;
              const sx = p1[0] + (p2[0] - p1[0]) * t;
              const sz = p1[2] + (p2[2] - p1[2]) * t;
              const segHit = resolveWallCollision(sx, sz, 0.22, built.wallColliders);
              assert.equal(
                segHit.collided,
                false,
                `${site.id}/${period}/${actor.id} patrol point (${sx.toFixed(1)}, ${sz.toFixed(1)}) hits wall collider`
              );
              const occSegHit = resolveWallCollision(sx, sz, 0.22, built.occupiedFootprints);
              assert.equal(
                occSegHit.collided,
                false,
                `${site.id}/${period}/${actor.id} patrol point (${sx.toFixed(1)}, ${sz.toFixed(1)}) overlaps occupiedFootprints`
              );
            }
          }
        }

        // Verify tradeRoute approach -> counterStandPos -> return -> loop stays clear and ends in front of counter
        if (actor.tradeRoute) {
          const tr = actor.tradeRoute;
          const counterHit = resolveWallCollision(tr.counterStandPos[0], tr.counterStandPos[2], 0.2, built.wallColliders);
          assert.equal(
            counterHit.collided,
            false,
            `${site.id}/${period}/${actor.id} counterStandPos collides with wall`
          );
          const counterOccHit = resolveWallCollision(tr.counterStandPos[0], tr.counterStandPos[2], 0.2, built.occupiedFootprints);
          assert.equal(
            counterOccHit.collided,
            false,
            `${site.id}/${period}/${actor.id} counterStandPos overlaps occupiedFootprints`
          );
          const standToCounter = Math.hypot(
            tr.counterStandPos[0] - tr.counterTopPos[0],
            tr.counterStandPos[2] - tr.counterTopPos[2]
          );
          assert.ok(
            standToCounter <= 1.85,
            `${site.id}/${period}/${actor.id} counterStandPos too far (${standToCounter.toFixed(2)}m) from counter`
          );

          const keeper = actors.find((a) => a.id === actor.id.replace('-buyer', '-keeper'));
          if (keeper) {
            const kd = Math.hypot(keeper.position[0] - tr.counterTopPos[0], keeper.position[2] - tr.counterTopPos[2]);
            assert.ok(
              kd <= 1.45,
              `${site.id}/${period}/${keeper.id} drifted ${kd.toFixed(2)}m from counterTopPos`
            );
          }

          const fullTradeLoop = [...tr.approachPath, tr.counterStandPos, ...tr.returnPath];
          for (let k = 0; k < fullTradeLoop.length; k++) {
            const p1 = fullTradeLoop[k];
            const p2 = fullTradeLoop[(k + 1) % fullTradeLoop.length];
            const dist = Math.hypot(p2[0] - p1[0], p2[2] - p1[2]);
            const steps = Math.max(2, Math.ceil(dist / 0.5));
            for (let s = 0; s <= steps; s++) {
              const t = s / steps;
              const sx = p1[0] + (p2[0] - p1[0]) * t;
              const sz = p1[2] + (p2[2] - p1[2]) * t;
              const segHit = resolveWallCollision(sx, sz, 0.2, built.wallColliders);
              assert.equal(
                segHit.collided,
                false,
                `${site.id}/${period}/${actor.id} trade path (${sx.toFixed(1)}, ${sz.toFixed(1)}) hits wall collider`
              );
              const occSegHit = resolveWallCollision(sx, sz, 0.2, built.occupiedFootprints);
              assert.equal(
                occSegHit.collided,
                false,
                `${site.id}/${period}/${actor.id} trade path (${sx.toFixed(1)}, ${sz.toFixed(1)}) overlaps occupiedFootprints`
              );
            }
          }
        }
      }

      built.dispose();
    }
  }
});

check('Cell organelles support Animal/Plant variants with setInsidePart & Mobile3DScrollOverlay is wired in all 3D viewports', () => {
  const cellMod = HOLOLAB_MODULES.find((m) => m.id === 'bio-eukaryotic-cell');
  assert.ok(cellMod, 'Missing bio-eukaryotic-cell module');
  assert.ok(cellMod.supportsVariantSelector?.options.some((o) => o.id === 'plant_cell'), 'Missing plant_cell variant');
  assert.ok(cellMod.supportsVariantSelector?.options.some((o) => o.id === 'animal_cell'), 'Missing animal_cell variant');
  for (const partId of ['nucleus', 'mitochondrion', 'ribosomes', 'lysosome', 'chloroplast', 'central_vacuole']) {
    assert.ok(cellMod.parts.some((p) => p.id === partId), `Missing cell part ${partId}`);
  }

  const plantBuilt = buildHoloLabScene(cellMod, 'plant_cell');
  assert.ok(typeof plantBuilt.setInsidePart === 'function', 'Cell scene must expose setInsidePart');
  plantBuilt.setInsidePart('chloroplast');
  plantBuilt.update(0.05, 0.5);
  plantBuilt.setInsidePart('__zoom__');
  plantBuilt.update(0.05, 1.0);
  plantBuilt.setInsidePart(null);
  plantBuilt.dispose();

  for (const relPath of [
    'src/components/whiteboard/vytron/hololab/HoloLabViewport.tsx',
    'src/components/whiteboard/simulation/timeTravel/Indus3DViewport.tsx',
    'src/components/whiteboard/simulation/Simulation3DStage.tsx',
    'src/components/whiteboard/simulation/VehicleMotion3DStage.tsx',
  ]) {
    const src = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
    assert.ok(src.includes('Mobile3DScrollOverlay'), `${relPath} must mount Mobile3DScrollOverlay`);
  }
});

console.log(`\nVYTRON HoloLab & Indus Verification Summary: ${passed} Passed, ${failed} Failed.`);
if (failed > 0) process.exit(1);
process.exit(0);
