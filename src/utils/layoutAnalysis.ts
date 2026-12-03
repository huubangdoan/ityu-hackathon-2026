import { check, type CheckError, type PieceDef, type Placement, type Problem } from '../checker.ts';
import { area, minDistSqAtLeast, transformPlacement } from '../geometry.ts';

/** Plain, structured-clone friendly input so the same code runs in a worker or inline. */
export interface AnalysisSource {
  name: string;
  pieces: ReadonlyArray<{ id: string; count: number }>;
}

export interface AnalysisItem extends Placement {
  uid: string;
}

export interface AnalysisInput {
  problem: Problem;
  sources: readonly AnalysisSource[];
  items: readonly AnalysisItem[];
  cutItems: readonly AnalysisItem[];
}

export interface AnalysisResult {
  valid: boolean;
  /** Number of complete sets. */
  n: number;
  /** Waste area in mm². */
  WA: number;
  util: number;
  errorCount: number;
  /** Placement indices that appear in at least one error. */
  errorIndices: number[];
  /** Uids of those placements. */
  errorUids: string[];
  /** The first few errors, enough for the violations popover. */
  firstErrors: CheckError[];
}

export const MAX_REPORTED_ERRORS = 6;

export const EMPTY_ANALYSIS: AnalysisResult = {
  valid: true,
  n: 0,
  WA: 0,
  util: 0,
  errorCount: 0,
  errorIndices: [],
  errorUids: [],
  firstErrors: [],
};

function pieceArea(piece: PieceDef): number {
  return piece.circleRadius === undefined ? area(piece.polygon) : Math.PI * piece.circleRadius ** 2;
}

/**
 * Everything the UI needs to know about a layout: validity, complete sets,
 * waste and which placements to highlight. This is the expensive part of every
 * edit, which is why it lives off the render path.
 */
export function analyzeLayout({ problem, sources, items, cutItems }: AnalysisInput): AnalysisResult {
  const layout = check(problem, { placements: items });
  const errors = layout.errors.filter(error => error.code !== 'INCOMPLETE_KIT');

  const pieces = new Map<string, PieceDef>();
  for (const piece of problem.pieces) if (!pieces.has(piece.id)) pieces.set(piece.id, piece);
  const gap = problem.g ?? 1;

  // Placed pieces that overlap fabric that has already been cut away.
  const overlapping: number[] = [];
  if (cutItems.length > 0) {
    items.forEach((item, index) => {
      const piece = pieces.get(item.piece);
      if (!piece) return;
      const polygon = transformPlacement(piece.polygon, item.rot, item.x, item.y);
      const hitsCut = cutItems.some((cutItem) => {
        const cutPiece = pieces.get(cutItem.piece);
        return cutPiece && !minDistSqAtLeast(
          polygon,
          transformPlacement(cutPiece.polygon, cutItem.rot, cutItem.x, cutItem.y),
          gap,
        );
      });
      if (hitsCut) overlapping.push(index);
    });
  }
  if (overlapping.length > 0) {
    errors.push({
      code: 'INSUFFICIENT_FABRIC',
      message: 'Placed pieces overlap fabric that was already cut.',
      placements: overlapping,
    });
  }

  let completeSets = 0;
  for (const source of sources) {
    const sourcePieceIds = new Set(source.pieces.map(piece => piece.id));
    const kits = new Map<number, { indices: number[]; counts: Map<string, number> }>();
    items.forEach((item, index) => {
      if (!sourcePieceIds.has(item.piece)) return;
      let kit = kits.get(item.kit);
      if (!kit) {
        kit = { indices: [], counts: new Map() };
        kits.set(item.kit, kit);
      }
      kit.indices.push(index);
      kit.counts.set(item.piece, (kit.counts.get(item.piece) ?? 0) + 1);
    });
    for (const [kitId, kit] of kits) {
      const isComplete = source.pieces.every(piece => (kit.counts.get(piece.id) ?? 0) === piece.count);
      if (isComplete) completeSets++;
      else errors.push({ code: 'INCOMPLETE_KIT', message: `Bộ ${kitId} của ${source.name} chưa đủ mảnh.`, placements: kit.indices });
    }
  }

  const errorIndexSet = new Set<number>();
  for (const error of errors) for (const index of error.placements) errorIndexSet.add(index);
  const errorIndices = [...errorIndexSet];
  const errorUids: string[] = [];
  for (const index of errorIndices) {
    const item = items[index];
    if (item) errorUids.push(item.uid);
  }
  const firstErrors = errors.slice(0, MAX_REPORTED_ERRORS);

  const sheetArea = problem.L * problem.W;
  if (errors.length > 0) {
    return { valid: false, n: 0, WA: sheetArea, util: 0, errorCount: errors.length, errorIndices, errorUids, firstErrors };
  }

  const areaByPiece = new Map<string, number>();
  const sumArea = (list: readonly AnalysisItem[]) => list.reduce((sum, item) => {
    let value = areaByPiece.get(item.piece);
    if (value === undefined) {
      const piece = pieces.get(item.piece);
      value = piece ? pieceArea(piece) : 0;
      areaByPiece.set(item.piece, value);
    }
    return sum + value;
  }, 0);
  const usedArea = sumArea(cutItems) + sumArea(items);

  return {
    valid: true,
    n: completeSets,
    WA: Math.max(0, sheetArea - usedArea),
    util: sheetArea > 0 ? Math.min(1, usedArea / sheetArea) : 0,
    errorCount: 0,
    errorIndices,
    errorUids,
    firstErrors,
  };
}
