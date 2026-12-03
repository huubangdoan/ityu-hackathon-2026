import {
  area,
  boundingBox,
  distancePointToPolygon,
  isSimple,
  minDistSqAtLeast,
  transformPlacement,
  type BBox,
  type Polygon,
  type Rotation,
} from './geometry.ts';

export interface PieceDef {
  id: string;
  count: number;
  polygon: Polygon;
  circleRadius?: number;
}

export interface Problem {
  L: number;
  W: number;
  g?: number;
  pieces: PieceDef[];
}

export interface Placement {
  piece: string;
  kit: number;
  rot: number;
  x: number;
  y: number;
}

export interface Solution {
  placements: readonly Placement[];
}

export type ErrorCode =
  | 'UNKNOWN_PIECE'
  | 'BAD_ROTATION'
  | 'NON_INTEGER'
  | 'OUT_OF_SHEET'
  | 'GAP_VIOLATION'
  | 'INCOMPLETE_KIT'
  | 'INSUFFICIENT_FABRIC'
  | 'NOT_SIMPLE';

export interface CheckError {
  code: ErrorCode;
  message: string;
  placements: number[];
}

export interface CheckResult {
  valid: boolean;
  n: number;
  A: number;
  WA: number;
  util: number;
  errors: CheckError[];
}

function isValidRotation(rot: number): rot is Rotation {
  return Number.isFinite(rot) && rot >= 0 && rot < 360;
}

/**
 * Narrow-phase results keyed by the exact geometry of both placements. While a
 * piece is dragged only the pairs that include it get new keys, so the rest of
 * the layout is answered from the cache instead of being re-measured.
 */
interface PairCache {
  signatureIds: Map<string, number>;
  results: Map<number, boolean>;
}

const PAIR_CACHE_MAX_SIGNATURES = 120_000;
const SIGNATURE_ID_RADIX = 67_108_864; // 2^26, keeps lo * radix + hi below 2^53
const pairCaches = new WeakMap<PieceDef[], PairCache>();
const simplePolygonCache = new WeakMap<Polygon, boolean>();

function isSimpleCached(polygon: Polygon): boolean {
  let simple = simplePolygonCache.get(polygon);
  if (simple === undefined) {
    simple = isSimple(polygon);
    simplePolygonCache.set(polygon, simple);
  }
  return simple;
}

function getPairCache(pieces: PieceDef[]): PairCache {
  let cache = pairCaches.get(pieces);
  if (!cache || cache.signatureIds.size > PAIR_CACHE_MAX_SIGNATURES) {
    cache = { signatureIds: new Map(), results: new Map() };
    pairCaches.set(pieces, cache);
  }
  return cache;
}

function signatureId(cache: PairCache, pl: Placement): number {
  const signature = `${pl.piece}|${pl.rot}|${pl.x}|${pl.y}`;
  let id = cache.signatureIds.get(signature);
  if (id === undefined) {
    id = cache.signatureIds.size;
    cache.signatureIds.set(signature, id);
  }
  return id;
}

interface PlacedGeometry {
  idx: number;
  sigId: number;
  poly: Polygon;
  bbox: BBox;
  circleCenter?: [number, number];
  circleRadius?: number;
}

/**
 * Pure checker verifying all garment cutting layout constraints:
 * 1. Sheet dimensions L, W, and gap g are valid integers.
 * 2. Piece definitions have finite coordinates, positive integer counts, and simple polygons.
 * 3. Each placement references a known piece, rotation in [0,360), finite (x,y), integer kit,
 *    and stays inside [0, L] x [0, W].
 * 4. Every pair of placements has Euclidean distance >= g - 1e-6.
 * 5. Every kit present has the exact required count of every piece type.
 */
export function check(problem: Problem, solution: Solution): CheckResult {
  const errors: CheckError[] = [];
  const g = problem.g ?? 1;
  const L = problem.L;
  const W = problem.W;

  const validSheet =
    Number.isInteger(L) &&
    L > 0 &&
    Number.isInteger(W) &&
    W > 0 &&
    Number.isInteger(g) &&
    g >= 0;

  if (!validSheet) {
    errors.push({
      code: 'NON_INTEGER',
      message: `Kích thước tấm vải hoặc khe dao không hợp lệ (L=${L}, W=${W}, g=${g}).`,
      placements: [],
    });
  }

  // Group placement indices by piece id so piece-definition errors can highlight affected placements
  const placementsByPiece = new Map<string, number[]>();
  for (let i = 0; i < solution.placements.length; i++) {
    const id = solution.placements[i].piece;
    let list = placementsByPiece.get(id);
    if (!list) {
      list = [];
      placementsByPiece.set(id, list);
    }
    list.push(i);
  }

  // Validate piece definitions and compute kit area A
  const pieceMap = new Map<string, PieceDef>();
  const validSimplePiece = new Set<string>();
  let A = 0;

  for (const def of problem.pieces) {
    if (!pieceMap.has(def.id)) {
      pieceMap.set(def.id, def);
    }

    const pieceArea = def.circleRadius === undefined
      ? area(def.polygon)
      : Math.PI * def.circleRadius * def.circleRadius;
    if (Number.isInteger(def.count) && def.count > 0) {
      A += def.count * pieceArea;
    }

    const affected = placementsByPiece.get(def.id) ?? [];
    const hasValidShape = def.circleRadius === undefined || (Number.isFinite(def.circleRadius) && def.circleRadius > 0);
    const hasValidCount = Number.isInteger(def.count) && def.count > 0;

    if (!hasValidShape || !hasValidCount) {
      errors.push({
        code: 'NON_INTEGER',
        message: `Định nghĩa mảnh "${def.id}" có hình dạng hoặc số lượng không hợp lệ.`,
        placements: affected,
      });
      continue;
    }

    if (!isSimpleCached(def.polygon)) {
      errors.push({
        code: 'NOT_SIMPLE',
        message: `Đa giác của mảnh "${def.id}" không phải đa giác đơn (tự cắt hoặc suy biến).`,
        placements: affected,
      });
      continue;
    }

    validSimplePiece.add(def.id);
  }

  // Per-placement checks: piece ref, rotation, finite coordinates, sheet containment
  const transformed: PlacedGeometry[] = [];
  const pairCache = getPairCache(problem.pieces);

  for (let i = 0; i < solution.placements.length; i++) {
    const pl = solution.placements[i];
    const def = pieceMap.get(pl.piece);

    if (!def) {
      errors.push({
        code: 'UNKNOWN_PIECE',
        message: `Placement #${i} tham chiếu loại mảnh không tồn tại: "${pl.piece}".`,
        placements: [i],
      });
      continue;
    }

    const rotValid = isValidRotation(pl.rot);
    if (!rotValid) {
      errors.push({
        code: 'BAD_ROTATION',
        message: `Placement #${i} (${pl.piece}, bộ ${pl.kit}) có góc xoay không hợp lệ: ${pl.rot}°.`,
        placements: [i],
      });
    }

    const placementValid = Number.isFinite(pl.x) && Number.isFinite(pl.y) && Number.isInteger(pl.kit) && pl.kit >= 0;
    if (!placementValid) {
      errors.push({
        code: 'NON_INTEGER',
        message: `Placement #${i} (${pl.piece}) có tọa độ hoặc chỉ số bộ không hợp lệ (x=${pl.x}, y=${pl.y}, kit=${pl.kit}).`,
        placements: [i],
      });
    }

    if (!isValidRotation(pl.rot) || !placementValid || !validSimplePiece.has(pl.piece)) {
      continue;
    }

    const poly = transformPlacement(def.polygon, pl.rot, pl.x, pl.y);
    const bbox = boundingBox(poly);
    const circleCenter = def.circleRadius === undefined
      ? undefined
      : [pl.x + def.circleRadius, pl.y + def.circleRadius] as [number, number];
    const pieceBounds = circleCenter && def.circleRadius !== undefined
      ? { minX: circleCenter[0] - def.circleRadius, minY: circleCenter[1] - def.circleRadius, maxX: circleCenter[0] + def.circleRadius, maxY: circleCenter[1] + def.circleRadius }
      : bbox;

    if (
      validSheet &&
      (pieceBounds.minX < -1e-6 || pieceBounds.minY < -1e-6 || pieceBounds.maxX > L + 1e-6 || pieceBounds.maxY > W + 1e-6)
    ) {
      errors.push({
        code: 'OUT_OF_SHEET',
        message: `Placement #${i} (${pl.piece}, bộ ${pl.kit}) vượt ra ngoài tấm vải [0, ${L}] × [0, ${W}] (bbox [${bbox.minX}, ${bbox.maxX}] × [${bbox.minY}, ${bbox.maxY}]).`,
        placements: [i],
      });
    }

    transformed.push({ idx: i, sigId: signatureId(pairCache, pl), poly, bbox: pieceBounds, circleCenter, circleRadius: def.circleRadius });
  }

  // Pairwise gap check with the official 1e-6 mm tolerance.
  if (Number.isInteger(g) && g >= 0) {
    const requiredGap = Math.max(0, g - 1e-6);
    for (let i = 0; i < transformed.length; i++) {
      const a = transformed[i];
      for (let j = i + 1; j < transformed.length; j++) {
        const b = transformed[j];
        const separated =
          g > 0
            ? a.bbox.maxX + requiredGap <= b.bbox.minX ||
              b.bbox.maxX + requiredGap <= a.bbox.minX ||
              a.bbox.maxY + requiredGap <= b.bbox.minY ||
              b.bbox.maxY + requiredGap <= a.bbox.minY
            : a.bbox.maxX < b.bbox.minX ||
              b.bbox.maxX < a.bbox.minX ||
              a.bbox.maxY < b.bbox.minY ||
              b.bbox.maxY < a.bbox.minY;

        if (separated) continue;

        const pairKey = a.sigId < b.sigId
          ? a.sigId * SIGNATURE_ID_RADIX + b.sigId
          : b.sigId * SIGNATURE_ID_RADIX + a.sigId;
        let gapValid = pairCache.results.get(pairKey);
        if (gapValid === undefined) {
          gapValid = a.circleCenter && b.circleCenter
            ? Math.hypot(a.circleCenter[0] - b.circleCenter[0], a.circleCenter[1] - b.circleCenter[1]) + 1e-10 >= (a.circleRadius ?? 0) + (b.circleRadius ?? 0) + requiredGap
            : a.circleCenter
              ? distancePointToPolygon(a.circleCenter, b.poly) + 1e-10 >= (a.circleRadius ?? 0) + requiredGap
              : b.circleCenter
                ? distancePointToPolygon(b.circleCenter, a.poly) + 1e-10 >= (b.circleRadius ?? 0) + requiredGap
                : minDistSqAtLeast(a.poly, b.poly, g, 1e-6);
          pairCache.results.set(pairKey, gapValid);
        }
        if (!gapValid) {
          const pa = solution.placements[a.idx];
          const pb = solution.placements[b.idx];
          errors.push({
            code: 'GAP_VIOLATION',
            message: `Placement #${a.idx} (${pa.piece}, bộ ${pa.kit}) và #${b.idx} (${pb.piece}, bộ ${pb.kit}) vi phạm khe cách tối thiểu g=${g} mm.`,
            placements: [a.idx, b.idx],
          });
        }
      }
    }
  }

  // Kit completeness check
  const kits = new Map<
    number,
    { indices: number[]; counts: Map<string, number> }
  >();

  for (let i = 0; i < solution.placements.length; i++) {
    const pl = solution.placements[i];
    if (!Number.isInteger(pl.kit)) continue;
    let entry = kits.get(pl.kit);
    if (!entry) {
      entry = { indices: [], counts: new Map() };
      kits.set(pl.kit, entry);
    }
    entry.indices.push(i);
    entry.counts.set(pl.piece, (entry.counts.get(pl.piece) ?? 0) + 1);
  }

  const sortedKitIds = [...kits.keys()].sort((x, y) => x - y);
  for (const kitId of sortedKitIds) {
    const entry = kits.get(kitId)!;
    if (kitId < 0) {
      errors.push({
        code: 'INCOMPLETE_KIT',
        message: `Bộ ${kitId} có chỉ số bộ âm không hợp lệ.`,
        placements: entry.indices,
      });
      continue;
    }

    const diffs: string[] = [];
    for (const def of problem.pieces) {
      const actual = entry.counts.get(def.id) ?? 0;
      if (actual !== def.count) {
        diffs.push(`${def.id}: ${actual}/${def.count}`);
      }
    }
    for (const [pieceId, actual] of entry.counts) {
      if (!pieceMap.has(pieceId)) {
        diffs.push(`${pieceId}: ${actual}/0`);
      }
    }

    if (diffs.length > 0) {
      errors.push({
        code: 'INCOMPLETE_KIT',
        message: `Bộ ${kitId} không đủ/sai số lượng mảnh (${diffs.join(', ')}).`,
        placements: entry.indices,
      });
    }
  }

  const sheetArea = L * W;
  const valid = errors.length === 0;
  if (!valid) {
    return {
      valid: false,
      n: 0,
      A,
      WA: sheetArea,
      util: 0,
      errors,
    };
  }

  const n = kits.size;
  const usedArea = n * A;
  const WA = sheetArea - usedArea;
  const util = sheetArea > 0 ? usedArea / sheetArea : 0;

  return {
    valid: true,
    n,
    A,
    WA,
    util,
    errors,
  };
}
