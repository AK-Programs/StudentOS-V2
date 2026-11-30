/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Deterministic, Collision-Free Mind Map Builder for Veylentra Whiteboard.
 * Converts structured hierarchical concepts into editable Konva shapes (rect nodes,
 * text labels, and arrow connectors) grouped cleanly without overlap.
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

const BRANCH_PALETTE = [
  '#38bdf8', // Sky
  '#10b981', // Emerald
  '#a855f7', // Violet
  '#f59e0b', // Amber
  '#f43f5e', // Rose
  '#06b6d4', // Cyan
];

function wrapLabel(text: string, maxChars = 24): string {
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
  anchorY = 340
): ShapeObj[] {
  const groupId = `mindmap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const shapes: ShapeObj[] = [];

  const branches = Array.isArray(structure.branches) ? structure.branches.slice(0, 8) : [];
  const centerW = 220;
  const centerH = structure.centralSubtitle ? 84 : 68;
  const centerLeft = anchorX - centerW / 2;
  const centerTop = anchorY - centerH / 2;

  // Split branches symmetrically Left and Right for crisp collision-free hierarchy
  const rightCount = Math.ceil(branches.length / 2);
  const rightBranches = branches.slice(0, rightCount);
  const leftBranches = branches.slice(rightCount);

  const layoutSide = (sideBranches: MindMapBranch[], direction: 1 | -1, startColorIdx: number) => {
    if (sideBranches.length === 0) return;

    // Calculate vertical slot height for each branch based on children count
    const branchSlots = sideBranches.map((b) => {
      const childCount = Math.max(1, (b.children || []).length);
      return Math.max(96, childCount * 58 + 26);
    });
    const totalHeight = branchSlots.reduce((sum, h) => sum + h, 0) + (sideBranches.length - 1) * 20;
    let cursorY = anchorY - totalHeight / 2;

    sideBranches.forEach((branch, idx) => {
      const slotH = branchSlots[idx];
      const branchCenterY = cursorY + slotH / 2;
      cursorY += slotH + 20;

      const color = branch.color || BRANCH_PALETTE[(startColorIdx + idx) % BRANCH_PALETTE.length];
      const branchW = 190;
      const branchH = branch.summary ? 66 : 54;
      const branchCenterX = anchorX + direction * 255;
      const branchX = branchCenterX - branchW / 2;
      const branchY = branchCenterY - branchH / 2;

      // Connector from Central Node edge -> Branch Node edge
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

      // Branch Node Box
      shapes.push({
        id: `${groupId}_branch_${direction}_${idx}`,
        type: 'rect',
        x: branchX,
        y: branchY,
        width: branchW,
        height: branchH,
        stroke: color,
        strokeWidth: 2.5,
        fill: `${color}26`,
        text: wrapLabel(branch.title, 22),
        groupId,
      });

      // Child Leaf Nodes
      const children = (branch.children || []).slice(0, 5);
      if (children.length > 0) {
        const childH = 44;
        const childW = 175;
        const childGap = 12;
        const childrenTotalH = children.length * childH + (children.length - 1) * childGap;
        let childY = branchCenterY - childrenTotalH / 2;

        children.forEach((child, cIdx) => {
          const childCenterY = childY + childH / 2;
          const childX = anchorX + direction * 495 - childW / 2;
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
            strokeWidth: 1.75,
            fill: '#0f172a',
            text: wrapLabel(child.title, 22),
            groupId,
          });

          childY += childH + childGap;
        });
      }
    });
  };

  layoutSide(rightBranches, 1, 0);
  layoutSide(leftBranches, -1, rightBranches.length);

  // Add Central Topic last so it sits cleanly on top
  shapes.push({
    id: `${groupId}_center`,
    type: 'rect',
    x: centerLeft,
    y: centerTop,
    width: centerW,
    height: centerH,
    stroke: '#818cf8',
    strokeWidth: 3.5,
    fill: '#312e81',
    text: wrapLabel(structure.centralTopic || 'Concept Map', 22),
    groupId,
  });

  return shapes;
}
