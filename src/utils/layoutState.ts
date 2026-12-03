import type { CheckError, Placement } from '../checker.ts';
import { ROTATION_CONFIG, SHEET_CONFIG } from '../config/constants.ts';
import { I18N, type Locale } from '../config/i18n.ts';
import type { GarmentPreset } from '../data/presets.ts';
import {
  boundingRadius,
  boundingBox,
  transformPlacement,
  type Rotation,
} from '../geometry.ts';

export interface PlacedItem extends Placement {
  uid: string;
}

/** Snap a coordinate to the nearest grid step (or round to integer mm when snap is off). */
export function snapValue(value: number, snapMm: number | null): number {
  const step = snapMm && snapMm > 0 ? snapMm : 1;
  return Math.round(value / step) * step;
}

/** Cycle rotation counter-clockwise by 90 degrees (0 -> 90 -> 180 -> 270 -> 0). */
export function nextRotation(current: Rotation): Rotation {
  const next = (current + ROTATION_CONFIG.STEP_DEG) % ROTATION_CONFIG.FULL_CIRCLE_DEG;
  return next as Rotation;
}

/**
 * Compute the next kit index for a piece id so that incomplete kits fill in order.
 */
export function nextKitIndex(
  items: readonly PlacedItem[],
  pieceId: string,
  requiredCount: number,
): number {
  const counts = new Map<number, number>();
  for (const item of items) {
    if (item.piece === pieceId) {
      counts.set(item.kit, (counts.get(item.kit) ?? 0) + 1);
    }
  }
  let kit = 1;
  while ((counts.get(kit) ?? 0) >= requiredCount) {
    kit++;
  }
  return kit;
}

/**
 * Create a new PlacedItem positioned inside the sheet bounds, staggered by item count.
 */
export function createPlacedItem(
  preset: GarmentPreset,
  pieceId: string,
  existing: readonly PlacedItem[],
  uid: string,
  dropPoint?: { x: number; y: number },
  snapMm: number | null = SHEET_CONFIG.DEFAULT_SNAP_MM,
): PlacedItem | null {
  const def = preset.pieces.find((p) => p.id === pieceId);
  if (!def) return null;

  const rot: Rotation = 0;
  const radius = boundingRadius(def.polygon);
  const side = radius * 2;

  const rawX = dropPoint
    ? dropPoint.x - radius
    : SHEET_CONFIG.INITIAL_SPAWN_OFFSET_MM +
      ((existing.length * SHEET_CONFIG.SPAWN_STEP_MM) % Math.max(1, preset.sheetL - side - SHEET_CONFIG.INITIAL_SPAWN_OFFSET_MM));

  const rawY = dropPoint
    ? preset.sheetW - dropPoint.y - radius
    : preset.sheetW - SHEET_CONFIG.INITIAL_SPAWN_OFFSET_MM - side -
      ((existing.length * SHEET_CONFIG.SPAWN_STEP_MM) % Math.max(1, preset.sheetW - side - SHEET_CONFIG.INITIAL_SPAWN_OFFSET_MM));

  const x = snapValue(rawX, snapMm);
  const y = snapValue(rawY, snapMm);
  const kit = nextKitIndex(existing, pieceId, def.count);

  return {
    uid,
    piece: pieceId,
    kit,
    rot,
    x,
    y,
  };
}

interface FreeRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function intersects(a: FreeRect, b: FreeRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function subtractRectangles(freeRects: FreeRect[], obstacle: FreeRect): FreeRect[] {
  const split: FreeRect[] = [];
  for (const free of freeRects) {
    if (!intersects(free, obstacle)) {
      split.push(free);
      continue;
    }
    const right = free.x + free.w;
    const bottom = free.y + free.h;
    const obstacleRight = obstacle.x + obstacle.w;
    const obstacleBottom = obstacle.y + obstacle.h;
    if (obstacle.x > free.x) split.push({ x: free.x, y: free.y, w: obstacle.x - free.x, h: free.h });
    if (obstacleRight < right) split.push({ x: obstacleRight, y: free.y, w: right - obstacleRight, h: free.h });
    if (obstacle.y > free.y) split.push({ x: free.x, y: free.y, w: free.w, h: obstacle.y - free.y });
    if (obstacleBottom < bottom) split.push({ x: free.x, y: obstacleBottom, w: free.w, h: bottom - obstacleBottom });
  }

  const unique = split.filter((rect, i) =>
    split.findIndex((other) => other.x === rect.x && other.y === rect.y && other.w === rect.w && other.h === rect.h) === i,
  );
  return unique.filter((rect, i) => !unique.some((other, j) =>
    i !== j && rect.x >= other.x && rect.y >= other.y &&
    rect.x + rect.w <= other.x + other.w && rect.y + rect.h <= other.y + other.h,
  ));
}

/** Place using the actual rotated piece bounds, with a best-short-side-fit score. */
export function findAvailablePlacement(
  preset: GarmentPreset,
  pieceId: string,
  occupied: readonly PlacedItem[],
  uid: string,
): PlacedItem | null {
  const def = preset.pieces.find((piece) => piece.id === pieceId);
  if (!def) return null;

  const kit = nextKitIndex(occupied, pieceId, def.count);
  const obstacleBounds = occupied.flatMap((item) => {
    const obstacleDef = preset.pieces.find((piece) => piece.id === item.piece);
    if (!obstacleDef) return [];
    if (obstacleDef.circleRadius !== undefined) {
      const radius = obstacleDef.circleRadius;
      return [{ minX:item.x, minY:item.y, maxX:item.x + radius * 2, maxY:item.y + radius * 2 }];
    }
    const polygon = transformPlacement(obstacleDef.polygon, item.rot as Rotation, item.x, item.y);
    return [boundingBox(polygon)];
  });
  let freeRects: FreeRect[] = [{ x: 0, y: 0, w: preset.sheetL, h: preset.sheetW }];
  for (const bounds of obstacleBounds) {
    const x = Math.max(0, bounds.minX - preset.gapMm);
    const y = Math.max(0, bounds.minY - preset.gapMm);
    const right = Math.min(preset.sheetL, bounds.maxX + preset.gapMm);
    const bottom = Math.min(preset.sheetW, bounds.maxY + preset.gapMm);
    if (right > x && bottom > y) {
      freeRects = subtractRectangles(freeRects, { x, y, w: right - x, h: bottom - y });
    }
  }

  const baseBounds = def.circleRadius === undefined
    ? ROTATION_CONFIG.ALLOWED_ROTATIONS.map((rot) => ({
      rot,
      bounds:boundingBox(transformPlacement(def.polygon, rot, 0, 0)),
    }))
    : ROTATION_CONFIG.ALLOWED_ROTATIONS.map((rot) => ({
      rot,
      bounds:{ minX:0, minY:0, maxX:def.circleRadius! * 2, maxY:def.circleRadius! * 2 },
    }));

  const candidates = baseBounds.flatMap(({ rot, bounds }) => {
    const width = bounds.maxX - bounds.minX;
    const height = bounds.maxY - bounds.minY;
    const placementSide = def.circleRadius === undefined
      ? boundingRadius(def.polygon) * 2
      : def.circleRadius * 2;
    return freeRects.flatMap((rect) => {
      if (width > rect.w || height > rect.h) return [];
      const leftoverW = rect.w - width;
      const leftoverH = rect.h - height;
      const xs = [rect.x - bounds.minX, rect.x + rect.w - bounds.maxX];
      const ys = [rect.y - bounds.minY, rect.y + rect.h - bounds.maxY];
      return xs.flatMap((rawX) => ys.flatMap((rawY) => {
        const x = Math.max(0, rawX);
        const y = Math.max(0, rawY);
        const placedBounds = {
          minX:bounds.minX + x,
          minY:bounds.minY + y,
          maxX:bounds.maxX + x,
          maxY:bounds.maxY + y,
        };
        if (placedBounds.minX < rect.x - 1e-6 || placedBounds.minY < rect.y - 1e-6 ||
          placedBounds.maxX > rect.x + rect.w + 1e-6 || placedBounds.maxY > rect.y + rect.h + 1e-6 ||
          x + placementSide > preset.sheetL + 1e-6 || y + placementSide > preset.sheetW + 1e-6) return [];
        return [{
          rot,
          x,
          y,
          shortSideFit:Math.min(leftoverW, leftoverH),
          areaFit:rect.w * rect.h - width * height,
          longSideFit:Math.max(leftoverW, leftoverH),
        }];
      }));
    });
  }).sort((a, b) =>
    a.shortSideFit - b.shortSideFit ||
    a.areaFit - b.areaFit ||
    a.longSideFit - b.longSideFit ||
    a.y - b.y ||
    a.x - b.x ||
    a.rot - b.rot,
  );

  const best = candidates[0];
  return best ? { uid, piece:pieceId, kit, rot:best.rot, x:best.x, y:best.y } : null;
}

/** Count how many instances of each piece id are currently placed. */
export function countPlacedByPiece(items: readonly PlacedItem[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const item of items) {
    map.set(item.piece, (map.get(item.piece) ?? 0) + 1);
  }
  return map;
}

/**
 * Compute per-piece completion ratio [0..1] for the active kit preview in GarmentAssembly.
 */
export function getAssemblyPieceStates(
  preset: GarmentPreset,
  items: readonly PlacedItem[],
  errorPlacementIndices: ReadonlySet<number>,
): Array<{
  id: string;
  label: string;
  color: string;
  placedCount: number;
  requiredCount: number;
  isPresent: boolean;
  hasError: boolean;
}> {
  const counts = countPlacedByPiece(items);
  const errorPieces = new Set<string>();
  errorPlacementIndices.forEach((idx) => {
    const item = items[idx];
    if (item) errorPieces.add(item.piece);
  });

  return preset.pieces.map((def) => {
    const placedCount = counts.get(def.id) ?? 0;
    return {
      id: def.id,
      label: def.label,
      color: def.color,
      placedCount,
      requiredCount: def.count,
      isPresent: placedCount >= def.count,
      hasError: errorPieces.has(def.id),
    };
  });
}

/** Convert polygon vertices to an SVG `points` attribute string. */
export function polygonToSvgPoints(poly: readonly [number, number][]): string {
  return poly.map(([x, y]) => `${x},${y}`).join(' ');
}

/**
 * Compute the Shoelace centroid of a simple polygon so labels sit centered inside its body.
 */
export function polygonCentroid(poly: readonly [number, number][]): [number, number] {
  const n = poly.length;
  if (n === 0) return [0, 0];
  let area2 = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % n];
    const crossVal = x1 * y2 - x2 * y1;
    area2 += crossVal;
    cx += (x1 + x2) * crossVal;
    cy += (y1 + y2) * crossVal;
  }
  if (Math.abs(area2) < 1e-6) {
    const sumX = poly.reduce((s, p) => s + p[0], 0);
    const sumY = poly.reduce((s, p) => s + p[1], 0);
    return [sumX / n, sumY / n];
  }
  return [cx / (3 * area2), cy / (3 * area2)];
}

/**
 * Split a multi-word label into at most 2 balanced lines for clean centering inside polygons.
 */
export function splitLabelLines(label: string): string[] {
  const words = label.trim().split(/\s+/);
  if (words.length <= 2 || label.length <= 10) return [label];
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
}

export interface FriendlyError {
  title: string;
  detail: string;
}

/**
 * Translate technical checker errors into concise, human-readable messages in the active locale.
 */
export function formatFriendlyError(
  err: CheckError,
  preset: GarmentPreset,
  items: readonly PlacedItem[],
  locale: Locale = 'vi',
): FriendlyError {
  const copy = I18N[locale];
  const getLabel = (id: string) =>
    copy.pieceLabels[id] ?? preset.pieces.find((p) => p.id === id)?.label ?? id;

  const names = err.placements
    .map((idx) => {
      const item = items[idx];
      return item ? getLabel(item.piece) : null;
    })
    .filter((v): v is string => Boolean(v));
  const uniqueNames = Array.from(new Set(names));

  switch (err.code) {
    case 'OUT_OF_SHEET':
      return {
        title: copy.errOutOfSheetTitle,
        detail:
          uniqueNames.length > 0
            ? copy.errOutOfSheetDetail(uniqueNames.join(', '), preset.sheetL, preset.sheetW)
            : copy.errOutOfSheetFallback,
      };
    case 'GAP_VIOLATION':
      return {
        title: copy.errGapTitle(preset.gapMm),
        detail:
          uniqueNames.length >= 2
            ? copy.errGapDetail(uniqueNames[0], uniqueNames[1], preset.gapMm)
            : copy.errGapFallback(preset.gapMm),
      };
    case 'INCOMPLETE_KIT': {
      const counts = countPlacedByPiece(items);
      const missing = preset.pieces
        .filter((p) => (counts.get(p.id) ?? 0) < p.count)
        .map((p) => getLabel(p.id));
      if (missing.length > 0) {
        return {
          title: copy.errIncompleteTitle,
          detail: copy.errIncompleteMissing(missing.join(', ')),
        };
      }
      return {
        title: copy.errIncompleteTitle,
        detail: copy.errIncompleteMismatch,
      };
    }
    case 'INSUFFICIENT_FABRIC':
      return {
        title: copy.errInsufficientFabricTitle,
        detail: copy.errInsufficientFabricDetail,
      };
    case 'BAD_ROTATION':
      return {
        title: copy.errBadRotTitle,
        detail: copy.errBadRotDetail,
      };
    case 'NON_INTEGER':
      return {
        title: copy.errNonIntTitle,
        detail: copy.errNonIntDetail,
      };
    case 'UNKNOWN_PIECE':
      return {
        title: copy.errUnknownPieceTitle,
        detail: copy.errUnknownPieceDetail,
      };
    case 'NOT_SIMPLE':
      return {
        title: copy.errInvalidPolygonTitle,
        detail: copy.errInvalidPolygonDetail(uniqueNames.join(', ')),
      };
    default:
      return {
        title: copy.errDefaultTitle,
        detail: copy.errDefaultDetail,
      };
  }
}

