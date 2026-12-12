/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra MindWorld — Interactive Knowledge Universe inside Study Hub
 * Tagline: MindWorld — Explore How Knowledge Connects.
 *
 * Features:
 * - Interactive pan/zoom/focus SVG knowledge universe across school subjects
 * - Distinct node shapes (Circle, Rounded, Hexagon, Diamond, Octagon) & curved/dashed/arrow relationship edges
 * - Highlighted shortest-path connection tracer between any two concepts
 * - Search + Subject, Chapter, and Relationship filters
 * - Concept Explorer drawer with definitions, formulas, prerequisites, related concepts,
 *   real HoloLab / Simulation / Study Hub links, notes, favourites, saved paths, & personal maps
 * - Reuses existing Whiteboard MindMapStructure (import saved whiteboard mind maps & export back)
 * - Kreylis AI concept assistant with explicit AI Suggestion vs Verified Curriculum distinction
 * - Authorized Learning Twin progress indicators for the signed-in student
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Box,
  Compass,
  FlaskConical,
  Focus,
  FolderPlus,
  GitBranch,
  Import,
  Loader2,
  Maximize2,
  Route,
  Save,
  Search,
  Sparkles,
  StickyNote,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
import type { UserProfile } from '../../types';
import {
  MINDWORLD_EDGES,
  MINDWORLD_NODES,
  MINDWORLD_SUBJECTS,
  NODE_CATEGORY_STYLE,
  RELATION_META,
  exportMindWorldToWhiteboardStructure,
  findConceptConnectionPath,
  importWhiteboardMindMapToMindWorld,
  type MindWorldEdge,
  type MindWorldNode,
  type MindWorldRelationType,
} from '../../lib/mindWorldCatalog';
import {
  loadMindWorldState,
  runMindWorldAIAction,
  saveMindWorldState,
  type MindWorldAIResponse,
  type MindWorldUserState,
} from '../../lib/mindWorldService';
import {
  getMindWorldTwinSignals,
  type LearningTwinRouteTarget,
  type MindWorldTwinSignals,
} from '../../lib/learningTwinService';

interface MindWorldWorkspaceProps {
  currentUser: UserProfile;
  initialFocusNodeId?: string | null;
  onBackToStudyHub: () => void;
  onNavigateTarget: (target: LearningTwinRouteTarget) => void;
  compact?: boolean;
}

function buildCurvedPath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dist = Math.hypot(dx, dy) || 1;
  // Gentle perpendicular bend so parallel or reciprocal relationships stay legible
  const bend = Math.min(34, dist * 0.12);
  const cx = mx - (dy / dist) * bend;
  const cy = my + (dx / dist) * bend;
  return `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`;
}

function renderNodeGeometry(
  shape: 'circle' | 'rounded' | 'hexagon' | 'diamond' | 'octagon',
  w: number,
  h: number,
  fill: string,
  stroke: string,
  strokeWidth: number
) {
  const hw = w / 2;
  const hh = h / 2;
  if (shape === 'circle') {
    const r = Math.max(42, Math.min(54, hw * 0.68));
    return <circle cx={0} cy={0} r={r} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />;
  }
  if (shape === 'hexagon') {
    const inset = 18;
    const pts = [
      `${-hw + inset},${-hh}`,
      `${hw - inset},${-hh}`,
      `${hw},0`,
      `${hw - inset},${hh}`,
      `${-hw + inset},${hh}`,
      `${-hw},0`,
    ].join(' ');
    return <polygon points={pts} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />;
  }
  if (shape === 'diamond') {
    const dw = hw * 1.06;
    const dh = hh * 1.18;
    const pts = `0,${-dh} ${dw},0 0,${dh} ${-dw},0`;
    return <polygon points={pts} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />;
  }
  if (shape === 'octagon') {
    const c = 14;
    const pts = [
      `${-hw + c},${-hh}`,
      `${hw - c},${-hh}`,
      `${hw},${-hh + c}`,
      `${hw},${hh - c}`,
      `${hw - c},${hh}`,
      `${-hw + c},${hh}`,
      `${-hw},${hh - c}`,
      `${-hw},${-hh + c}`,
    ].join(' ');
    return <polygon points={pts} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />;
  }
  return (
    <rect
      x={-hw}
      y={-hh}
      width={w}
      height={h}
      rx={14}
      ry={14}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
    />
  );
}

export const MindWorldWorkspace: React.FC<MindWorldWorkspaceProps> = ({
  currentUser,
  initialFocusNodeId,
  onBackToStudyHub,
  onNavigateTarget,
  compact = false,
}) => {
  const userId = currentUser?.uid || currentUser?.email || 'student';

  // Filters & search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<string>('All Subjects');
  const [selectedChapter, setSelectedChapter] = useState<string>('All Chapters');
  const [selectedRelation, setSelectedRelation] = useState<'all' | MindWorldRelationType>('all');
  const [showSavedDrawer, setShowSavedDrawer] = useState(false);

  // Graph navigation & selection
  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    initialFocusNodeId || 'math-equations'
  );
  const [pathTargetNodeId, setPathTargetNodeId] = useState<string | null>(null);
  const [historyStack, setHistoryStack] = useState<string[]>([]);
  const [importedNodes, setImportedNodes] = useState<MindWorldNode[]>([]);
  const [importedEdges, setImportedEdges] = useState<MindWorldEdge[]>([]);

  // Viewport transform (pan/zoom)
  const [zoom, setZoom] = useState<number>(0.88);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: -120, y: -20 });
  const isPanningRef = useRef(false);
  const panOriginRef = useRef<{ x: number; y: number; startX: number; startY: number }>({
    x: 0,
    y: 0,
    startX: 0,
    startY: 0,
  });

  // Persisted user MindWorld state & Learning Twin signals
  const [userState, setUserState] = useState<MindWorldUserState>({
    userId,
    favorites: [],
    conceptNotes: {},
    savedPaths: [],
    personalMaps: [],
    customConnections: [],
    updatedAt: new Date().toISOString(),
  });
  const [noteDraft, setNoteDraft] = useState('');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [twinSignals, setTwinSignals] = useState<MindWorldTwinSignals | null>(null);

  // Kreylis AI state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResponse, setAiResponse] = useState<MindWorldAIResponse | null>(null);

  useEffect(() => {
    let active = true;
    loadMindWorldState(userId).then((st) => {
      if (!active) return;
      setUserState(st);
    });
    setTwinSignals(getMindWorldTwinSignals(currentUser?.uid));
    return () => {
      active = false;
    };
  }, [userId, currentUser?.uid]);

  useEffect(() => {
    if (initialFocusNodeId) {
      setSelectedNodeId(initialFocusNodeId);
      const target = MINDWORLD_NODES.find((n) => n.id === initialFocusNodeId);
      if (target) {
        setPan({ x: 360 - target.x * zoom, y: 240 - target.y * zoom });
      }
    }
  }, [initialFocusNodeId]);

  const allNodes = useMemo(
    () => [...MINDWORLD_NODES, ...importedNodes],
    [importedNodes]
  );

  const allEdges = useMemo<MindWorldEdge[]>(() => {
    const customAsEdges: MindWorldEdge[] = userState.customConnections.map((c) => ({
      id: c.id,
      from: c.from,
      to: c.to,
      type: (c.type as MindWorldRelationType) || 'related_to',
      label: c.label,
      aiSuggested: Boolean(c.aiSuggested),
    }));
    return [...MINDWORLD_EDGES, ...importedEdges, ...customAsEdges];
  }, [importedEdges, userState.customConnections]);

  const nodeById = useMemo(() => new Map(allNodes.map((n) => [n.id, n])), [allNodes]);

  const availableChapters = useMemo(() => {
    const set = new Set<string>();
    allNodes.forEach((n) => {
      if (selectedSubject === 'All Subjects' || n.subject === selectedSubject) {
        set.add(n.chapter);
      }
    });
    return ['All Chapters', ...Array.from(set)];
  }, [allNodes, selectedSubject]);

  const visibleNodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allNodes.filter((n) => {
      if (selectedSubject !== 'All Subjects' && n.subject !== selectedSubject) return false;
      if (selectedChapter !== 'All Chapters' && n.chapter !== selectedChapter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.subject.toLowerCase().includes(q) ||
        n.chapter.toLowerCase().includes(q) ||
        n.explanation.toLowerCase().includes(q)
      );
    });
  }, [allNodes, selectedSubject, selectedChapter, searchQuery]);

  const visibleNodeIdSet = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const visibleEdges = useMemo(() => {
    return allEdges.filter((e) => {
      if (!visibleNodeIdSet.has(e.from) || !visibleNodeIdSet.has(e.to)) return false;
      if (selectedRelation !== 'all' && e.type !== selectedRelation) return false;
      return true;
    });
  }, [allEdges, visibleNodeIdSet, selectedRelation]);

  const selectedNode = useMemo(
    () => nodeById.get(selectedNodeId) || visibleNodes[0] || allNodes[0],
    [nodeById, selectedNodeId, visibleNodes, allNodes]
  );

  useEffect(() => {
    if (selectedNode) {
      setNoteDraft(userState.conceptNotes[selectedNode.id] || '');
      setAiResponse(null);
    }
  }, [selectedNode?.id, userState.conceptNotes]);

  const highlightedPath = useMemo(() => {
    if (!selectedNode || !pathTargetNodeId) return null;
    return findConceptConnectionPath(selectedNode.id, pathTargetNodeId, allEdges);
  }, [selectedNode?.id, pathTargetNodeId, allEdges]);

  const highlightedNodeSet = useMemo(
    () => new Set(highlightedPath?.nodeIds || []),
    [highlightedPath]
  );
  const highlightedEdgeSet = useMemo(
    () => new Set(highlightedPath?.edgeIds || []),
    [highlightedPath]
  );

  const relatedNeighbors = useMemo(() => {
    if (!selectedNode) return { prerequisites: [], outgoing: [], related: [] };
    const prerequisites: Array<{ node: MindWorldNode; edge: MindWorldEdge }> = [];
    const outgoing: Array<{ node: MindWorldNode; edge: MindWorldEdge }> = [];
    const related: Array<{ node: MindWorldNode; edge: MindWorldEdge }> = [];

    for (const edge of allEdges) {
      if (edge.to === selectedNode.id && (edge.type === 'prerequisite_of' || edge.type === 'leads_to')) {
        const src = nodeById.get(edge.from);
        if (src) prerequisites.push({ node: src, edge });
      } else if (edge.from === selectedNode.id && edge.type === 'depends_on') {
        const dst = nodeById.get(edge.to);
        if (dst) prerequisites.push({ node: dst, edge });
      } else if (edge.from === selectedNode.id) {
        const dst = nodeById.get(edge.to);
        if (dst) outgoing.push({ node: dst, edge });
      } else if (edge.to === selectedNode.id) {
        const src = nodeById.get(edge.from);
        if (src) related.push({ node: src, edge });
      }
    }
    return { prerequisites, outgoing, related };
  }, [selectedNode, allEdges, nodeById]);

  const focusOnNode = (nodeId: string, pushHistory = true) => {
    const target = nodeById.get(nodeId);
    if (!target) return;
    if (pushHistory && selectedNode && selectedNode.id !== nodeId) {
      setHistoryStack((prev) => [...prev.slice(-12), selectedNode.id]);
    }
    setSelectedNodeId(nodeId);
    setPan({ x: 360 - target.x * zoom, y: 240 - target.y * zoom });
  };

  const resetView = () => {
    setZoom(0.88);
    setPan({ x: -120, y: -20 });
    setPathTargetNodeId(null);
  };

  const showToast = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 3200);
  };

  const toggleFavorite = async (nodeId: string) => {
    const exists = userState.favorites.includes(nodeId);
    const nextFavs = exists
      ? userState.favorites.filter((id) => id !== nodeId)
      : [...userState.favorites, nodeId];
    const saved = await saveMindWorldState({ ...userState, favorites: nextFavs });
    setUserState(saved);
    showToast(exists ? 'Removed from favourites.' : 'Saved to favourite concepts.');
  };

  const handleSaveNote = async () => {
    if (!selectedNode) return;
    const nextNotes = { ...userState.conceptNotes, [selectedNode.id]: noteDraft.trim() };
    const saved = await saveMindWorldState({ ...userState, conceptNotes: nextNotes });
    setUserState(saved);
    showToast('Concept note saved.');
  };

  const handleSaveCurrentPath = async () => {
    if (!highlightedPath || highlightedPath.nodeIds.length < 2) return;
    const startTitle = nodeById.get(highlightedPath.nodeIds[0])?.title || 'Start';
    const endTitle = nodeById.get(highlightedPath.nodeIds[highlightedPath.nodeIds.length - 1])?.title || 'End';
    const nextPath = {
      id: `mwp_${Date.now()}`,
      title: `${startTitle} → ${endTitle}`,
      nodeIds: highlightedPath.nodeIds,
      subject: selectedNode?.subject || 'Cross-Subject',
      createdAt: new Date().toISOString(),
    };
    const saved = await saveMindWorldState({
      ...userState,
      savedPaths: [nextPath, ...userState.savedPaths].slice(0, 30),
    });
    setUserState(saved);
    showToast('Learning path saved to your MindWorld library.');
  };

  const handleSavePersonalMap = async () => {
    if (!selectedNode) return;
    const mapEntry = {
      id: `mwm_${Date.now()}`,
      title: `${selectedNode.subject}: ${selectedNode.title} Map`,
      subject: selectedNode.subject,
      source: 'mindworld' as const,
      nodeIds: visibleNodes.map((n) => n.id).slice(0, 25),
      updatedAt: new Date().toISOString(),
    };
    const saved = await saveMindWorldState({
      ...userState,
      personalMaps: [mapEntry, ...userState.personalMaps].slice(0, 25),
    });
    setUserState(saved);
    showToast('Personal knowledge map saved.');
  };

  const handleImportWhiteboardMindMaps = () => {
    try {
      // Reuse existing saved whiteboard local documents containing mindMapMeta shapes
      let importedCount = 0;
      const newNodes: MindWorldNode[] = [];
      const newEdges: MindWorldEdge[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i) || '';
        if (!key.toLowerCase().includes('whiteboard')) continue;
        const raw = window.localStorage.getItem(key);
        if (!raw || !raw.includes('mindMapMeta')) continue;
        const parsed = JSON.parse(raw);
        const slides = Array.isArray(parsed?.slides)
          ? parsed.slides
          : Array.isArray(parsed)
          ? parsed
          : [];
        for (const slide of slides) {
          const shapes = Array.isArray(slide?.shapes) ? slide.shapes : [];
          const converted = importWhiteboardMindMapToMindWorld(shapes, selectedSubject === 'All Subjects' ? 'General Studies' : selectedSubject);
          if (converted) {
            newNodes.push(...converted.nodes);
            newEdges.push(...converted.edges);
            importedCount++;
          }
        }
      }
      if (importedCount === 0) {
        showToast('No Whiteboard mind maps found in local boards yet — create one in Drawing Board anytime.');
        return;
      }
      setImportedNodes((prev) => [...prev, ...newNodes]);
      setImportedEdges((prev) => [...prev, ...newEdges]);
      setSelectedNodeId(newNodes[0].id);
      showToast(`Imported ${importedCount} existing Whiteboard mind map${importedCount === 1 ? '' : 's'} into MindWorld.`);
    } catch {
      showToast('Could not read saved whiteboard mind maps.');
    }
  };

  const handleExportToWhiteboard = () => {
    if (!selectedNode) return;
    const structure = exportMindWorldToWhiteboardStructure(selectedNode, allNodes, allEdges);
    try {
      window.localStorage.setItem('veylentra_pending_whiteboard_mindmap', JSON.stringify(structure));
      showToast('Prepared concept map for Drawing Board — opening Whiteboard.');
      onNavigateTarget({ tab: 'whiteboard' });
    } catch {
      showToast('Could not export mind map structure.');
    }
  };

  const handleRunAI = async (
    action:
      | 'explain'
      | 'why_connected'
      | 'prerequisites'
      | 'related_topics'
      | 'exploration_path'
      | 'summarize_area'
      | 'practice_activities'
  ) => {
    if (!selectedNode || aiLoading) return;
    setAiLoading(true);
    const secondNode = pathTargetNodeId ? nodeById.get(pathTargetNodeId) : undefined;
    const neighborTitles = [
      ...relatedNeighbors.prerequisites.map((p) => p.node.title),
      ...relatedNeighbors.outgoing.map((o) => o.node.title),
      ...relatedNeighbors.related.map((r) => r.node.title),
    ];
    const res = await runMindWorldAIAction({
      action,
      conceptTitle: selectedNode.title,
      secondConceptTitle: secondNode?.title,
      subject: selectedNode.subject,
      chapter: selectedNode.chapter,
      curriculumSummary: selectedNode.explanation,
      neighborTitles,
    });
    setAiLoading(false);
    if (res.ok && res.data) {
      setAiResponse(res.data);
    } else {
      showToast(res.error || 'Kreylis assistant could not complete the request.');
    }
  };

  const isFavorite = selectedNode ? userState.favorites.includes(selectedNode.id) : false;

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToStudyHub}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Study Hub</span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-sky-400 font-semibold">
                <Compass className="w-3.5 h-3.5" />
                <span>MindWorld</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-slate-400 font-normal truncate">Explore How Knowledge Connects</span>
              </div>
              <h2 className="text-lg font-bold text-white truncate">Interactive Knowledge Universe</h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleImportWhiteboardMindMaps}
              className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Import className="w-3.5 h-3.5 text-sky-400" />
              <span>Import Board Mind Maps</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSavedDrawer((v) => !v)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                showSavedDrawer
                  ? 'bg-sky-600/20 border-sky-500/50 text-sky-200'
                  : 'bg-slate-950 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5 text-amber-400" />
              <span>Saved Spaces ({userState.favorites.length + userState.savedPaths.length})</span>
            </button>
          </div>
        </div>

        {/* Search & Filters Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 pt-2 border-t border-slate-800/80">
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search subjects, chapters, topics, concepts…"
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>

          <select
            value={selectedSubject}
            onChange={(e) => {
              setSelectedSubject(e.target.value);
              setSelectedChapter('All Chapters');
            }}
            aria-label="Filter by subject"
            className="lg:col-span-3 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200"
          >
            {MINDWORLD_SUBJECTS.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>

          <select
            value={selectedChapter}
            onChange={(e) => setSelectedChapter(e.target.value)}
            aria-label="Filter by chapter"
            className="lg:col-span-3 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200"
          >
            {availableChapters.map((ch) => (
              <option key={ch} value={ch}>
                {ch}
              </option>
            ))}
          </select>

          <select
            value={selectedRelation}
            onChange={(e) => setSelectedRelation(e.target.value as 'all' | MindWorldRelationType)}
            aria-label="Filter by relationship"
            className="lg:col-span-2 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200"
          >
            <option value="all">All Relationships</option>
            {Object.entries(RELATION_META).map(([k, meta]) => (
              <option key={k} value={k}>
                {meta.label}
              </option>
            ))}
          </select>
        </div>

        {statusNotice && (
          <div className="px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-200 font-medium">
            {statusNotice}
          </div>
        )}
      </div>

      {/* Saved Knowledge Spaces Drawer */}
      {showSavedDrawer && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="space-y-2">
            <div className="font-semibold text-white">Favourite Concepts ({userState.favorites.length})</div>
            {userState.favorites.length === 0 ? (
              <p className="text-slate-400">Bookmark any concept to revisit it quickly.</p>
            ) : (
              <div className="space-y-1.5">
                {userState.favorites.map((fid) => {
                  const n = nodeById.get(fid);
                  if (!n) return null;
                  return (
                    <button
                      key={fid}
                      type="button"
                      onClick={() => focusOnNode(fid)}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-200 flex items-center justify-between cursor-pointer"
                    >
                      <span className="truncate">{n.title}</span>
                      <span className="text-[10px] text-slate-500 ml-2 shrink-0">{n.subject}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-white">Saved Learning Paths ({userState.savedPaths.length})</div>
            {userState.savedPaths.length === 0 ? (
              <p className="text-slate-400">Trace a path between two concepts and click Save Path.</p>
            ) : (
              <div className="space-y-1.5">
                {userState.savedPaths.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => {
                      if (sp.nodeIds.length >= 2) {
                        setSelectedNodeId(sp.nodeIds[0]);
                        setPathTargetNodeId(sp.nodeIds[sp.nodeIds.length - 1]);
                      }
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-200 cursor-pointer"
                  >
                    <div className="font-medium truncate">{sp.title}</div>
                    <div className="text-[10px] text-slate-500">{sp.nodeIds.length} concepts</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-white">Personal Maps ({userState.personalMaps.length})</div>
            {userState.personalMaps.length === 0 ? (
              <p className="text-slate-400">Save your current filtered universe view as a reusable personal map.</p>
            ) : (
              <div className="space-y-1.5">
                {userState.personalMaps.map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => {
                      if (pm.subject && pm.subject !== 'All Subjects') setSelectedSubject(pm.subject);
                      if (pm.nodeIds[0]) focusOnNode(pm.nodeIds[0]);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-200 cursor-pointer"
                  >
                    <div className="font-medium truncate">{pm.title}</div>
                    <div className="text-[10px] text-slate-500">{pm.nodeIds.length} nodes</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Split Workspace: Interactive Knowledge Universe Canvas + Concept Explorer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Interactive Knowledge Universe Canvas */}
        <div
          className={`lg:col-span-8 rounded-2xl bg-[#050b16] border border-slate-800 relative overflow-hidden flex flex-col ${
            compact ? 'h-[420px]' : 'h-[520px] sm:h-[620px]'
          }`}
        >
          {/* Floating Canvas Controls */}
          <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 bg-slate-950/90 border border-slate-800 rounded-xl p-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
              aria-label="Zoom in"
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <span className="text-[11px] font-mono text-slate-400 px-1 tabular-nums">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.15).toFixed(2))))}
              aria-label="Zoom out"
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => selectedNode && focusOnNode(selectedNode.id, false)}
              aria-label="Focus selected concept"
              title="Focus selected concept"
              className="p-1.5 rounded-lg hover:bg-slate-800 text-sky-300 cursor-pointer"
            >
              <Focus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={resetView}
              aria-label="Reset view"
              title="Reset view"
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          {/* Connection Path Status Banner */}
          {highlightedPath && (
            <div className="absolute top-3 right-3 z-10 max-w-xs sm:max-w-sm bg-slate-950/95 border border-sky-500/50 rounded-xl px-3 py-2 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-sky-300 font-semibold">
                <span className="flex items-center gap-1">
                  <Route className="w-3.5 h-3.5" />
                  Connected Path ({highlightedPath.nodeIds.length} concepts)
                </span>
                <button
                  type="button"
                  onClick={() => setPathTargetNodeId(null)}
                  className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                >
                  Clear
                </button>
              </div>
              <div className="text-[11px] text-slate-300 leading-snug">
                {highlightedPath.nodeIds.map((id) => nodeById.get(id)?.title || id).join(' → ')}
              </div>
              <button
                type="button"
                onClick={handleSaveCurrentPath}
                className="px-2.5 py-1 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold cursor-pointer"
              >
                Save Path
              </button>
            </div>
          )}

          {/* SVG Universe Stage */}
          <svg
            className="w-full h-full touch-none select-none cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest('[data-mw-node]')) return;
              isPanningRef.current = true;
              panOriginRef.current = { x: pan.x, y: pan.y, startX: e.clientX, startY: e.clientY };
            }}
            onPointerMove={(e) => {
              if (!isPanningRef.current) return;
              const dx = e.clientX - panOriginRef.current.startX;
              const dy = e.clientY - panOriginRef.current.startY;
              setPan({ x: panOriginRef.current.x + dx, y: panOriginRef.current.y + dy });
            }}
            onPointerUp={() => {
              isPanningRef.current = false;
            }}
            onPointerLeave={() => {
              isPanningRef.current = false;
            }}
            onWheel={(e) => {
              e.preventDefault();
              const delta = e.deltaY > 0 ? -0.08 : 0.08;
              setZoom((z) => Math.max(0.45, Math.min(1.8, Number((z + delta).toFixed(2)))));
            }}
          >
            <defs>
              <pattern id="mw-dot-grid" width="32" height="32" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1" fill="#1e293b" />
              </pattern>
              {Object.entries(RELATION_META).map(([type, meta]) => (
                <marker
                  key={type}
                  id={`mw-arrow-${type}`}
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill={meta.color} />
                </marker>
              ))}
            </defs>

            <rect width="100%" height="100%" fill="url(#mw-dot-grid)" />

            <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
              {/* Relationship Edges */}
              {visibleEdges.map((edge) => {
                const from = nodeById.get(edge.from);
                const to = nodeById.get(edge.to);
                if (!from || !to) return null;
                const meta = RELATION_META[edge.type] || RELATION_META.related_to;
                const isHighlighted = highlightedEdgeSet.has(edge.id);
                const isConnectedToSelected =
                  selectedNode && (edge.from === selectedNode.id || edge.to === selectedNode.id);
                const d = buildCurvedPath(from.x, from.y, to.x, to.y);
                const midX = (from.x + to.x) / 2;
                const midY = (from.y + to.y) / 2 - 8;

                return (
                  <g key={edge.id}>
                    <path
                      d={d}
                      fill="none"
                      stroke={isHighlighted ? '#38bdf8' : meta.color}
                      strokeWidth={isHighlighted ? 3.5 : isConnectedToSelected ? 2.4 : 1.5}
                      strokeOpacity={
                        highlightedPath ? (isHighlighted ? 1 : 0.2) : isConnectedToSelected ? 0.92 : 0.45
                      }
                      strokeDasharray={meta.dashed || edge.aiSuggested ? '6 4' : undefined}
                      markerEnd={meta.arrow ? `url(#mw-arrow-${edge.type})` : undefined}
                    />
                    {(isHighlighted || isConnectedToSelected) && (
                      <text
                        x={midX}
                        y={midY}
                        textAnchor="middle"
                        fontSize={10}
                        fill="#cbd5e1"
                        className="pointer-events-none select-none font-medium"
                      >
                        {edge.aiSuggested ? `AI · ${meta.label}` : meta.label}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Concept Nodes */}
              {visibleNodes.map((node) => {
                const style = NODE_CATEGORY_STYLE[node.category] || NODE_CATEGORY_STYLE.concept;
                const isSelected = selectedNode?.id === node.id;
                const isPathMember = highlightedNodeSet.has(node.id);
                const isTwinStrength = twinSignals?.strengthNodeIds.includes(node.id);
                const isTwinNeedsPractice = twinSignals?.needsPracticeNodeIds.includes(node.id);

                const w = style.shape === 'circle' ? 104 : 156;
                const h = style.shape === 'circle' ? 104 : 62;
                const strokeColor = isSelected
                  ? '#ffffff'
                  : isTwinNeedsPractice
                  ? '#f59e0b'
                  : isTwinStrength
                  ? '#10b981'
                  : style.color;

                const words = node.title.split(' ');
                const line1 = words.slice(0, 2).join(' ');
                const line2 = words.slice(2, 5).join(' ');

                return (
                  <g
                    key={node.id}
                    data-mw-node="true"
                    transform={`translate(${node.x}, ${node.y})`}
                    onClick={() => focusOnNode(node.id)}
                    className="cursor-pointer"
                    opacity={highlightedPath && !isPathMember ? 0.35 : 1}
                  >
                    {(isSelected || isPathMember) && (
                      <circle
                        cx={0}
                        cy={0}
                        r={style.shape === 'circle' ? 58 : 74}
                        fill="none"
                        stroke="#38bdf8"
                        strokeOpacity={0.35}
                        strokeWidth={2}
                      />
                    )}

                    {renderNodeGeometry(
                      style.shape,
                      w,
                      h,
                      style.bg,
                      strokeColor,
                      isSelected ? 3 : isTwinNeedsPractice || isTwinStrength ? 2.6 : 1.8
                    )}

                    <text
                      x={0}
                      y={line2 ? -4 : 3}
                      textAnchor="middle"
                      fontSize={12}
                      fontWeight={700}
                      fill="#f8fafc"
                      className="pointer-events-none"
                    >
                      {line1.length > 18 ? `${line1.slice(0, 17)}…` : line1}
                    </text>
                    {line2 && (
                      <text
                        x={0}
                        y={12}
                        textAnchor="middle"
                        fontSize={11}
                        fontWeight={600}
                        fill="#cbd5e1"
                        className="pointer-events-none"
                      >
                        {line2.length > 18 ? `${line2.slice(0, 17)}…` : line2}
                      </text>
                    )}

                    {/* Learning Twin Authorized Progress Label (text-coded, never hue-only) */}
                    {(isTwinNeedsPractice || isTwinStrength) && (
                      <text
                        x={0}
                        y={style.shape === 'circle' ? 66 : 44}
                        textAnchor="middle"
                        fontSize={10}
                        fontWeight={700}
                        fill={isTwinNeedsPractice ? '#fbbf24' : '#34d399'}
                        className="pointer-events-none"
                      >
                        {isTwinNeedsPractice ? 'Practice Recommended' : 'Demonstrated Strength'}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Compact Legend Bar */}
          <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/90 border border-slate-800 text-[11px] text-slate-400">
            <div className="flex flex-wrap items-center gap-3">
              <span>Circle: Subject / Concept</span>
              <span>Hexagon: Formula / Prerequisite</span>
              <span>Diamond: Event / Assessment</span>
              <span>Dashed: Prerequisite / Dependency</span>
            </div>
            <button
              type="button"
              onClick={handleSavePersonalMap}
              className="text-sky-400 hover:text-sky-300 font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Save Map</span>
            </button>
          </div>
        </div>

        {/* Concept Explorer Inspector Panel */}
        <div className="lg:col-span-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col max-h-[620px] overflow-y-auto">
          {selectedNode && (
            <div className="p-4 sm:p-5 space-y-4">
              {/* Breadcrumb back button */}
              {historyStack.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const prevId = historyStack[historyStack.length - 1];
                    setHistoryStack((s) => s.slice(0, -1));
                    focusOnNode(prevId, false);
                  }}
                  className="text-[11px] text-sky-400 hover:text-sky-300 font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span>Previous concept</span>
                </button>
              )}

              {/* Header */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
                <div className="space-y-1">
                  <div className="text-[11px] text-slate-400">
                    <span className="text-sky-400 font-semibold">{selectedNode.subject}</span>
                    <span className="mx-1.5">·</span>
                    <span>{selectedNode.chapter}</span>
                    <span className="mx-1.5">·</span>
                    <span>{selectedNode.verifiedCurriculum ? 'Verified Curriculum' : 'Personal Map'}</span>
                  </div>
                  <h3 className="text-lg font-bold text-white leading-snug">{selectedNode.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => toggleFavorite(selectedNode.id)}
                  aria-label="Toggle favourite concept"
                  className="p-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-amber-400 cursor-pointer shrink-0"
                >
                  {isFavorite ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                </button>
              </div>

              {/* Explanation */}
              <p className="text-xs text-slate-300 leading-relaxed">{selectedNode.explanation}</p>

              {/* Key Formulas */}
              {selectedNode.formulas && selectedNode.formulas.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-amber-300">Key Formulas</div>
                  <div className="space-y-1">
                    {selectedNode.formulas.map((f) => (
                      <div
                        key={f}
                        className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-xs text-amber-200"
                      >
                        {f}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Important Definitions */}
              {selectedNode.definitions.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-sky-300">Important Definitions</div>
                  {selectedNode.definitions.map((d) => (
                    <div key={d.term} className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 text-xs">
                      <span className="font-semibold text-white">{d.term}: </span>
                      <span className="text-slate-300">{d.meaning}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Prerequisites & Connected Concepts (Traverse without losing position) */}
              <div className="space-y-2.5 border-t border-slate-800 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                    <GitBranch className="w-3.5 h-3.5 text-sky-400" />
                    <span>Connected Concepts</span>
                  </span>
                  <select
                    value={pathTargetNodeId || ''}
                    onChange={(e) => setPathTargetNodeId(e.target.value || null)}
                    aria-label="Highlight connection path to another concept"
                    className="px-2 py-1 rounded-md bg-slate-950 border border-slate-800 text-[11px] text-slate-300 max-w-[160px]"
                  >
                    <option value="">Trace path to…</option>
                    {allNodes
                      .filter((n) => n.id !== selectedNode.id)
                      .map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.title}
                        </option>
                      ))}
                  </select>
                </div>

                {relatedNeighbors.prerequisites.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold text-amber-400">Prerequisites</div>
                    <div className="flex flex-wrap gap-1.5">
                      {relatedNeighbors.prerequisites.map(({ node }) => (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => focusOnNode(node.id)}
                          className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-amber-500/35 text-[11px] text-amber-200 cursor-pointer"
                        >
                          {node.title}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {(relatedNeighbors.outgoing.length > 0 || relatedNeighbors.related.length > 0) && (
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold text-sky-400">Related &amp; Next Concepts</div>
                    <div className="flex flex-wrap gap-1.5">
                      {[...relatedNeighbors.outgoing, ...relatedNeighbors.related].map(({ node, edge }) => (
                        <button
                          key={`${edge.id}-${node.id}`}
                          type="button"
                          onClick={() => focusOnNode(node.id)}
                          className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-200 cursor-pointer"
                        >
                          {node.title}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Connected Veylentra Experiences (HoloLab, Simulation, Study Hub, Whiteboard) */}
              <div className="space-y-2 border-t border-slate-800 pt-3">
                <div className="text-[11px] font-semibold text-slate-300">Connected Veylentra Experiences</div>
                <div className="grid grid-cols-1 gap-2">
                  {selectedNode.holoLabModuleId && (
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateTarget({
                          tab: 'vytron_hololab',
                          holoLabModuleId: selectedNode.holoLabModuleId,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/40 text-xs font-semibold text-sky-200 flex items-center justify-between cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Box className="w-4 h-4 text-sky-400" />
                        Open 3D Model in VYTRON HoloLab
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {selectedNode.simulationId && (
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateTarget({
                          tab: 'vytron_sandbox',
                          simulationId: selectedNode.simulationId,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-xs font-semibold text-indigo-200 flex items-center justify-between cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <FlaskConical className="w-4 h-4 text-indigo-400" />
                        Launch Related Simulation
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigateTarget({ tab: 'study_hub', subTab: 'flashcards' })}
                      className="px-2.5 py-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] font-semibold text-slate-200 cursor-pointer"
                    >
                      Flashcards
                    </button>
                    <button
                      type="button"
                      onClick={handleExportToWhiteboard}
                      className="px-2.5 py-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] font-semibold text-slate-200 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Maximize2 className="w-3 h-3" />
                      <span>Open on Board</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Kreylis Grounded AI Actions */}
              <div className="space-y-2 border-t border-slate-800 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-sky-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Kreylis Knowledge Assistant</span>
                  </span>
                  {aiLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'explain' as const, label: 'Explain Concept' },
                    { id: 'prerequisites' as const, label: 'Show Prerequisites' },
                    { id: 'exploration_path' as const, label: 'Exploration Path' },
                    { id: 'practice_activities' as const, label: 'Practice Idea' },
                    ...(pathTargetNodeId ? [{ id: 'why_connected' as const, label: 'Why Connected?' }] : []),
                  ].map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      disabled={aiLoading}
                      onClick={() => handleRunAI(act.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-[11px] font-medium text-slate-200 cursor-pointer disabled:opacity-50"
                    >
                      {act.label}
                    </button>
                  ))}
                </div>

                {aiResponse && (
                  <div className="p-3 rounded-xl bg-slate-950 border border-sky-500/30 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{aiResponse.heading}</span>
                      <span className="text-[10px] text-amber-300 font-medium">
                        {aiResponse.verificationLabel}
                      </span>
                    </div>
                    <p className="text-slate-300 leading-relaxed">{aiResponse.explanation}</p>
                    {aiResponse.bulletPoints.length > 0 && (
                      <ul className="list-disc pl-4 space-y-1 text-slate-300">
                        {aiResponse.bulletPoints.map((bp, i) => (
                          <li key={i}>{bp}</li>
                        ))}
                      </ul>
                    )}
                    {aiResponse.practiceActivity && (
                      <div className="pt-1 border-t border-slate-800 text-[11px] text-sky-200">
                        <span className="font-semibold">Practice: </span>
                        {aiResponse.practiceActivity}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Personal Concept Notes */}
              <div className="space-y-2 border-t border-slate-800 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                    <StickyNote className="w-3.5 h-3.5 text-emerald-400" />
                    <span>My Concept Notes</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleSaveNote}
                    className="px-2.5 py-1 rounded-md bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/35 text-[11px] font-semibold text-emerald-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Save className="w-3 h-3" />
                    <span>Save</span>
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Write your own summary, mnemonic, or question for this concept…"
                  className="w-full p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
