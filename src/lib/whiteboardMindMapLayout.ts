/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Canva-Style Colorful Mind Map Builder for Veylentra Whiteboard.
 * Converts structured hierarchical concepts into editable Konva shapes:
 * rounded cards, multiple shapes (capsule/ellipse central node, rounded branch cards,
 * leaf tag pills), colorful directional arrows, and vibrant palette.
 */

import type { ShapeObj } from '../components/Whiteboard2';

export interface MindMapChildNode {
  title: string;
  detail?: string;
}

export interface MindMapBranch {
  title: string;
  summary?: string;
  color?: string;
  children?: MindMapChildNode[];
}

export interface MindMapStructure {
  title?: string;
  centralTopic: string;
  centralSubtitle?: string;
  branches: MindMapBranch[];
}

export type MindMapSpec = MindMapStructure;

export const CANVA_PALETTE = [
  '#38bdf8', // Vibrant Sky
  '#10b981', // Emerald
  '#f59e0b', // Warm Amber
  '#ec4899', // Bright Pink
  '#8b5cf6', // Violet
  '#06b6d4', // Cyan
  '#f97316', // Orange
  '#6366f1', // Indigo
];

function wrapLabel(text: string, maxChars = 22): string {
  const clean = String(text || '').trim().replace(/\s+/g, ' ');
  if (clean.length <= maxChars) return clean;
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length <= maxChars) {
      current = (current + ' ' + w).trim();
    } else {
      if (current) lines.push(current);
      current = w.length > maxChars ? w.slice(0, maxChars - 1) + '…' : w;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3).join('\n');
}

export function buildEditableMindMapShapes(
  structure: MindMapStructure,
  anchorX = 520,
  anchorY = 340,
  layoutMode: 'beside_right' | 'symmetric' = 'beside_right'
): ShapeObj[] {
  const groupId = `mindmap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const shapes: ShapeObj[] = [];

  const branches = Array.isArray(structure.branches) ? structure.branches.slice(0, 8) : [];
  const centerW = 220;
  const centerH = structure.centralSubtitle ? 80 : 64;

  if (layoutMode === 'beside_right') {
    // Lay out Central Topic at anchorX, branches to the right, and leaf nodes further right
    // strictly avoiding overlap with whatever is to the left of anchorX (the original drawing)
    const centerLeft = anchorX;
    const centerTop = anchorY - centerH / 2;

    const branchSlots = branches.map((b) => {
      const childCount = Math.max(1, (b.children || []).length);
      return Math.max(90, childCount * 54 + 20);
    });
    const totalHeight = branchSlots.reduce((sum, h) => sum + h, 0) + Math.max(0, branches.length - 1) * 16;
    let cursorY = anchorY - totalHeight / 2;

    branches.forEach((branch, idx) => {
      const slotH = branchSlots[idx];
      const branchCenterY = cursorY + slotH / 2;
      cursorY += slotH + 16;

      const color = branch.color || CANVA_PALETTE[idx % CANVA_PALETTE.length];
      const branchW = 185;
      const branchH = branch.summary ? 64 : 52;
      const branchX = centerLeft + centerW + 65;
      const branchY = branchCenterY - branchH / 2;

      // Colorful curved / straight arrow connector from Central Node to Branch Card
      shapes.push({
        id: `${groupId}_conn_b_${idx}`,
        type: 'arrow',
        x: 0,
        y: 0,
        points: [centerLeft + centerW, anchorY, branchX, branchCenterY],
        stroke: color,
        strokeWidth: 2.5,
        fill: color,
        groupId,
      });

      // Canva Rounded Branch Card
      shapes.push({
        id: `${groupId}_branch_${idx}`,
        type: 'rect',
        x: branchX,
        y: branchY,
        width: branchW,
        height: branchH,
        stroke: color,
        strokeWidth: 2.5,
        fill: `${color}20`,
        text: wrapLabel(branch.title, 20),
        groupId,
      });

      // Child Leaf Nodes (Capsule Tags)
      const children = (branch.children || []).slice(0, 5);
      if (children.length > 0) {
        const childH = 42;
        const childW = 170;
        const childGap = 10;
        const childrenTotalH = children.length * childH + (children.length - 1) * childGap;
        let childY = branchCenterY - childrenTotalH / 2;

        children.forEach((child, cIdx) => {
          const childCenterY = childY + childH / 2;
          const childX = branchX + branchW + 55;

          shapes.push({
            id: `${groupId}_conn_c_${idx}_${cIdx}`,
            type: 'arrow',
            x: 0,
            y: 0,
            points: [branchX + branchW, branchCenterY, childX, childCenterY],
            stroke: color,
            strokeWidth: 1.75,
            fill: color,
            groupId,
          });

          shapes.push({
            id: `${groupId}_child_${idx}_${cIdx}`,
            type: 'rect',
            x: childX,
            y: childY,
            width: childW,
            height: childH,
            stroke: color,
            strokeWidth: 1.5,
            fill: '#0f172a',
            text: wrapLabel(child.title, 20),
            groupId,
          });

          childY += childH + childGap;
        });
      }
    });

    // Central Node: Vibrant rounded hero card
    shapes.push({
      id: `${groupId}_center`,
      type: 'rect',
      x: centerLeft,
      y: centerTop,
      width: centerW,
      height: centerH,
      stroke: '#818cf8',
      strokeWidth: 3.5,
      fill: '#1e1b4b',
      text: wrapLabel(structure.centralTopic || 'Core Concept', 22),
      groupId,
    });

    return shapes;
  }

  // Symmetric layout for canvas centered generation
  const centerLeft = anchorX - centerW / 2;
  const centerTop = anchorY - centerH / 2;
  const rightCount = Math.ceil(branches.length / 2);
  const rightBranches = branches.slice(0, rightCount);
  const leftBranches = branches.slice(rightCount);

  const layoutSide = (sideBranches: MindMapBranch[], direction: 1 | -1, startColorIdx: number) => {
    if (sideBranches.length === 0) return;

    const branchSlots = sideBranches.map((b) => {
      const childCount = Math.max(1, (b.children || []).length);
      return Math.max(90, childCount * 54 + 20);
    });
    const totalHeight = branchSlots.reduce((sum, h) => sum + h, 0) + Math.max(0, sideBranches.length - 1) * 16;
    let cursorY = anchorY - totalHeight / 2;

    sideBranches.forEach((branch, idx) => {
      const slotH = branchSlots[idx];
      const branchCenterY = cursorY + slotH / 2;
      cursorY += slotH + 16;

      const color = branch.color || CANVA_PALETTE[(startColorIdx + idx) % CANVA_PALETTE.length];
      const branchW = 185;
      const branchH = branch.summary ? 64 : 52;
      const branchCenterX = anchorX + direction * 260;
      const branchX = branchCenterX - branchW / 2;
      const branchY = branchCenterY - branchH / 2;

      const cStartX = direction === 1 ? centerLeft + centerW : centerLeft;
      const cEndX = direction === 1 ? branchX : branchX + branchW;
      shapes.push({
        id: `${groupId}_conn_b_${direction}_${idx}`,
        type: 'arrow',
        x: 0,
        y: 0,
        points: [cStartX, anchorY, cEndX, branchCenterY],
        stroke: color,
        strokeWidth: 2.5,
        fill: color,
        groupId,
      });

      shapes.push({
        id: `${groupId}_branch_${direction}_${idx}`,
        type: 'rect',
        x: branchX,
        y: branchY,
        width: branchW,
        height: branchH,
        stroke: color,
        strokeWidth: 2.5,
        fill: `${color}20`,
        text: wrapLabel(branch.title, 20),
        groupId,
      });

      const children = (branch.children || []).slice(0, 5);
      if (children.length > 0) {
        const childH = 42;
        const childW = 170;
        const childGap = 10;
        const childrenTotalH = children.length * childH + (children.length - 1) * childGap;
        let childY = branchCenterY - childrenTotalH / 2;

        children.forEach((child, cIdx) => {
          const childCenterY = childY + childH / 2;
          const childX = anchorX + direction * 500 - childW / 2;
          const bEdgeX = direction === 1 ? branchX + branchW : branchX;
          const chEdgeX = direction === 1 ? childX : childX + childW;

          shapes.push({
            id: `${groupId}_conn_c_${direction}_${idx}_${cIdx}`,
            type: 'arrow',
            x: 0,
            y: 0,
            points: [bEdgeX, branchCenterY, chEdgeX, childCenterY],
            stroke: color,
            strokeWidth: 1.75,
            fill: color,
            groupId,
          });

          shapes.push({
            id: `${groupId}_child_${direction}_${idx}_${cIdx}`,
            type: 'rect',
            x: childX,
            y: childY,
            width: childW,
            height: childH,
            stroke: color,
            strokeWidth: 1.5,
            fill: '#0f172a',
            text: wrapLabel(child.title, 20),
            groupId,
          });

          childY += childH + childGap;
        });
      }
    });
  };

  layoutSide(rightBranches, 1, 0);
  layoutSide(leftBranches, -1, rightBranches.length);

  shapes.push({
    id: `${groupId}_center`,
    type: 'rect',
    x: centerLeft,
    y: centerTop,
    width: centerW,
    height: centerH,
    stroke: '#818cf8',
    strokeWidth: 3.5,
    fill: '#1e1b4b',
    text: wrapLabel(structure.centralTopic || 'Core Concept', 22),
    groupId,
  });

  return shapes;
}
