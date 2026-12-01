/**
 * Verification Suite for Veylentra Whiteboard Major Upgrade:
 * 1. Cloud concurrency metadata (getWhiteboardClientSessionId)
 * 2. Single-Ray Area Eraser analytical stroke splitting & shape intersection
 * 3. 3D Scene validation & auto-repair (validateAndRepairScene3D)
 * 4. Advanced Mind Map Engine (9 shapes, 5 palettes, 6 layouts, boundary anchors, pinned preservation, live connector recompute)
 * 5. Simulation Laboratory Catalog (42 simulations across 4 subjects, 118-element periodic table, 3D Vehicle Dynamics physics, frame evaluation)
 * 6. Static security & provider routing guards (Groq & Z.ai only, zero eval/new Function in simulations, zero Ministral/Gemini/NVIDIA)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  applyRayAreaEraserToLines,
  doesRayPolylineIntersectShapeBounds,
  doesRayPolylineIntersectStroke,
  segmentToSegmentMinDistance,
} from '../src/lib/whiteboardEraserGeometry';
import {
  normalizeHexColor,
  normalize3DShape,
  validateAndRepairScene3D,
} from '../src/lib/scene3dSchema';
import {
  MIND_MAP_PALETTES,
  buildEditableMindMapShapes,
  computeNodeBoundaryAnchor,
  recomputeMindMapConnectors,
  relayoutExistingMindMap,
  type MindMapLayoutDirection,
  type MindMapNodeShape,
  type MindMapPaletteId,
  type MindMapConnectorStyle,
} from '../src/lib/whiteboardMindMapLayout';
import {
  SIMULATION_CATALOG,
  evaluateSimulationFrame,
  getDefaultParamsForSimulation,
} from '../src/lib/simulations/catalog';
import {
  PERIODIC_TABLE_118,
  buildElectronConfiguration,
} from '../src/lib/simulations/engines/chemistryEngines';
import {
  createInitialVehicleWorld,
  createObstacleEntity,
  stepVehicleDynamicsWorld,
} from '../src/lib/simulations/engines/vehicleDynamicsEngine';
import { getWhiteboardClientSessionId } from '../src/lib/whiteboardFileManager';

async function runTests() {
  console.log('--- RUNNING VEYLENTRA WHITEBOARD MAJOR UPGRADE TESTS ---');

  // 1. Cloud concurrency client session ID
  {
    const id1 = getWhiteboardClientSessionId();
    const id2 = getWhiteboardClientSessionId();
    assert.ok(id1.startsWith('wbs_'), 'Client session ID must use wbs_ prefix');
    assert.equal(id1, id2, 'Client session ID must stay stable within the active session');
    console.log('✓ 1. Cloud concurrency client session ID passed');
  }

  // 2. Single-Ray Area Eraser geometry
  {
    const dist = segmentToSegmentMinDistance(
      { x: 0, y: 50 },
      { x: 100, y: 50 },
      { x: 50, y: 0 },
      { x: 50, y: 100 }
    );
    assert.equal(dist.dist, 0, 'Orthogonal intersecting segments must have zero minimum distance');

    const line = {
      id: 'ln_1',
      tool: 'pen' as const,
      color: '#ffffff',
      brushSize: 4,
      points: [0, 50, 100, 50],
    };
    const ray = [50, 0, 50, 100];
    assert.ok(doesRayPolylineIntersectStroke(line.points, ray, 10));

    const { updatedLines, hasModified } = applyRayAreaEraserToLines([line], ray, 12);
    assert.equal(hasModified, true, 'Ray crossing horizontal stroke must split it');
    assert.equal(updatedLines.length, 2, 'Crossed stroke must split into two clean segments');
    assert.ok(updatedLines[0].points[2] < 45 && updatedLines[1].points[0] > 55, 'Gap around ray must be clean');

    assert.equal(
      doesRayPolylineIntersectShapeBounds({ x: 40, y: 40, width: 40, height: 40 }, [50, 0, 50, 100], 8),
      true,
      'Ray passing through shape bounds must report hit'
    );
    assert.equal(
      doesRayPolylineIntersectShapeBounds({ x: 40, y: 40, width: 40, height: 40 }, [200, 0, 200, 100], 8),
      false,
      'Distant ray must not hit shape bounds'
    );
    console.log('✓ 2. Single-Ray Area Eraser analytical stroke splitting & shape hit-testing passed');
  }

  // 3. 3D Scene schema validation & auto-repair
  {
    assert.equal(normalizeHexColor('red'), '#ef4444');
    assert.equal(normalizeHexColor('#0af'), '#00aaff');
    assert.equal(normalize3DShape('cube'), 'box');
    assert.equal(normalize3DShape('spiral'), 'helix');

    const repaired = validateAndRepairScene3D({
      title: 'Mitochondria Cell Energy',
      parts: [
        {
          id: 'outer',
          label: 'Outer Membrane',
          shape: 'pill',
          position: [999, -999, 0],
          dimensions: [2, 500, 25],
          color: 'bad-color',
          opacity: 0.01,
        },
      ],
      connections: [
        { fromId: 'outer', toId: 'missing_node', label: 'Invalid' },
      ],
    });
    assert.equal(repaired.parts.length, 1);
    assert.equal(repaired.parts[0].shape, 'capsule');
    assert.deepEqual(repaired.parts[0].position, [160, -160, 0]);
    assert.deepEqual(repaired.parts[0].dimensions, [4, 160, 25]);
    assert.match(repaired.parts[0].color, /^#[0-9a-f]{6}$/i);
    assert.equal(repaired.connections.length, 0, 'Dangling connections must be stripped');

    const emptyRepaired = validateAndRepairScene3D({ title: 'Fallback Assembly', parts: [] });
    assert.ok(emptyRepaired.parts.length >= 2, 'Empty parts array must auto-repair into valid 3D core assembly');
    console.log('✓ 3. Interactive 3D scene validation & auto-repair passed');
  }

  // 4. Advanced Mind Map Engine (9 shapes, 5 palettes, 6 layouts, pinned nodes, boundary anchors)
  {
    const shapesList: MindMapNodeShape[] = ['rounded', 'capsule', 'circle', 'ellipse', 'diamond', 'hexagon', 'cloud', 'document', 'bracket'];
    const paletteIds: MindMapPaletteId[] = ['vibrant', 'pastel', 'professional', 'dark_neon', 'nature'];
    const layouts: MindMapLayoutDirection[] = ['radial', 'ltr', 'rtl', 'ttb', 'btt', 'balanced'];
    const connectors: MindMapConnectorStyle[] = ['organic', 'bezier', 'elbow', 'straight', 'arrow', 'relationship'];

    for (const pid of paletteIds) {
      assert.ok(MIND_MAP_PALETTES[pid]?.branches.length >= 6, `Palette ${pid} must exist`);
    }

    for (const layout of layouts) {
      const built = buildEditableMindMapShapes({
        centralTopic: `Test ${layout}`,
        centralShape: shapesList[layouts.indexOf(layout) % shapesList.length],
        layout,
        palette: paletteIds[layouts.indexOf(layout) % paletteIds.length],
        connectorStyle: connectors[layouts.indexOf(layout) % connectors.length],
        branches: [
          {
            id: 'b1',
            title: 'Branch One',
            shape: 'hexagon',
            children: [{ id: 'c1', title: 'Child A', shape: 'diamond', notes: 'Detailed note' }],
          },
          {
            id: 'b2',
            title: 'Branch Two',
            shape: 'cloud',
            children: [{ id: 'c2', title: 'Child B', shape: 'document' }],
          },
        ],
      });
      const nodes = built.filter((s) => s.type === 'mindmap_node');
      const edges = built.filter((s) => s.mindMapMeta?.role === 'connector');
      assert.equal(nodes.length, 5, `Layout ${layout}: expected 5 nodes (center + 2 branches + 2 children)`);
      assert.equal(edges.length, 4, `Layout ${layout}: expected 4 boundary-attached connectors`);
      for (const e of edges) {
        assert.ok(Array.isArray(e.points) && e.points.length >= 4, 'Every connector must have polyline points');
      }
    }

    // Boundary anchor + live drag recomputation + pinned node preservation
    const built = buildEditableMindMapShapes({
      centralTopic: 'ATP Synthesis',
      centralShape: 'circle',
      layout: 'ltr',
      palette: 'dark_neon',
      connectorStyle: 'bezier',
      branches: [{ id: 'b_glyco', title: 'Glycolysis', shape: 'diamond', children: [] }],
    });
    const mapId = built[0].mindMapMeta!.mapId;
    const center = built.find((s) => s.mindMapMeta?.nodeId === 'center')!;
    const branch = built.find((s) => s.mindMapMeta?.nodeId === 'b_glyco')!;
    const edgeBefore = built.find((s) => s.mindMapMeta?.role === 'connector')!;

    const anchor = computeNodeBoundaryAnchor(center, { x: branch.x + 80, y: branch.y + 30 });
    assert.ok(Number.isFinite(anchor.x) && Number.isFinite(anchor.y));

    branch.x += 220;
    branch.y += 140;
    branch.mindMapMeta!.pinned = true;

    const recomputed = recomputeMindMapConnectors(built, mapId);
    const edgeAfter = recomputed.find((s) => s.id === edgeBefore.id)!;
    assert.notDeepEqual(edgeAfter.points, edgeBefore.points, 'Connectors must dynamically update when node moves');

    const relayouted = relayoutExistingMindMap(recomputed, mapId, {
      layoutDirection: 'ttb',
      paletteId: 'nature',
      connectorStyle: 'elbow',
    });
    const pinnedBranch = relayouted.find((s) => s.mindMapMeta?.nodeId === 'b_glyco')!;
    assert.equal(pinnedBranch.x, branch.x, 'Pinned node X must be preserved across relayout');
    assert.equal(pinnedBranch.y, branch.y, 'Pinned node Y must be preserved across relayout');
    console.log('✓ 4. Advanced Mind Map Engine (9 shapes, 5 palettes, 6 layouts, live connectors & pins) passed');
  }

  // 5. Simulation Laboratory Catalog (42 interactive sims + 118 elements + 3D Vehicle Physics)
  {
    assert.equal(SIMULATION_CATALOG.length, 42, 'Catalog must contain exactly 42 interactive simulations');
    const bySubject = {
      physics: SIMULATION_CATALOG.filter((s) => s.subject === 'physics').length,
      biology: SIMULATION_CATALOG.filter((s) => s.subject === 'biology').length,
      chemistry: SIMULATION_CATALOG.filter((s) => s.subject === 'chemistry').length,
      mathematics: SIMULATION_CATALOG.filter((s) => s.subject === 'mathematics').length,
    };
    assert.deepEqual(bySubject, { physics: 12, biology: 10, chemistry: 10, mathematics: 10 });

    assert.equal(PERIODIC_TABLE_118.length, 118, 'Periodic table must include all 118 elements');
    const carbon = buildElectronConfiguration(6);
    assert.equal(carbon.notation, '1s2 2s2 2p2');
    assert.equal(carbon.valenceElectrons, 4);

    for (const sim of SIMULATION_CATALOG) {
      const defaults = getDefaultParamsForSimulation(sim);
      const frame = evaluateSimulationFrame(sim.id, defaults, 2.5);
      assert.ok(frame.readouts.length >= 2, `Sim ${sim.id} must produce live telemetry readouts`);
      assert.ok(frame.statusSummary.length > 0, `Sim ${sim.id} must produce statusSummary`);
      for (const r of frame.readouts) {
        assert.ok(r.label && r.value !== undefined && !String(r.value).includes('NaN'), `Sim ${sim.id} produced invalid readout: ${JSON.stringify(r)}`);
      }
    }

    // Vehicle 3D Dynamics momentum/obstacle collision check
    let world = createInitialVehicleWorld('straight_road', 'sports');
    world.throttle = 1;
    world.obstacles = [createObstacleEntity('box', 14, 0, 'test_box')];
    for (let i = 0; i < 160; i++) {
      world = stepVehicleDynamicsWorld(world, 0.03);
    }
    assert.ok(world.totalDistanceM > 5, 'Vehicle must accelerate forward under throttle');
    assert.ok(world.collisionCount >= 1, 'Vehicle must collide with obstacle along travel path');
    assert.ok(world.obstacles[0].vx > 0, 'Movable obstacle must receive forward impulse after impact');
    console.log('✓ 5. Simulation Laboratory (42 STEM sims, 118-element Periodic Table, 3D Vehicle Physics) passed');
  }

  // 6. Static security & provider-boundary assertions
  {
    const rootDir = path.resolve(import.meta.dirname, '..');
    const simDir = path.join(rootDir, 'src/lib/simulations');
    const collectTsFiles = (dir: string): string[] => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      const out: string[] = [];
      for (const e of entries) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) out.push(...collectTsFiles(full));
        else if (e.name.endsWith('.ts') || e.name.endsWith('.tsx')) out.push(full);
      }
      return out;
    };
    for (const file of collectTsFiles(simDir)) {
      const src = fs.readFileSync(file, 'utf8');
      assert.ok(!src.includes('eval(') && !src.includes('new Function'), `Unsafe dynamic code eval found in ${file}`);
    }

    const aiClientSrc = fs.readFileSync(path.join(rootDir, 'server/aiClient.ts'), 'utf8');
    const visualEngineSrc = fs.readFileSync(path.join(rootDir, 'server/whiteboardVisualEngine.ts'), 'utf8');
    for (const banned of ['generativelanguage.googleapis.com', 'integrate.api.nvidia.com', 'api.mistral.ai']) {
      assert.ok(!aiClientSrc.includes(banned), `Banned provider URL ${banned} found in aiClient.ts`);
      assert.ok(!visualEngineSrc.includes(banned), `Banned provider URL ${banned} found in whiteboardVisualEngine.ts`);
    }

    const sqlMigration = fs.readFileSync(path.join(rootDir, 'supabase-whiteboard-upgrade.sql'), 'utf8');
    assert.ok(sqlMigration.includes('whiteboard_documents'), 'SQL migration must update whiteboard_documents');
    assert.ok(sqlMigration.includes('simulation_requests'), 'SQL migration must create simulation_requests');
    assert.ok(sqlMigration.includes('whiteboard_3d_scenes'), 'SQL migration must create whiteboard_3d_scenes');
    assert.ok(sqlMigration.includes('ROW LEVEL SECURITY'), 'SQL migration must configure RLS policies');
    console.log('✓ 6. Static security, AI provider restriction & SQL migration checks passed');
  }

  console.log('ALL VEYLENTRA WHITEBOARD MAJOR UPGRADE TESTS PASSED.');
  process.exit(0);
}

runTests().catch((err) => {
  console.error('❌ WHITEBOARD MAJOR UPGRADE TEST FAILED:', err);
  process.exit(1);
});
