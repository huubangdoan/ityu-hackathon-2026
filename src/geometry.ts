/**
 * 2D computational geometry for simple polygons.
 *
 * TRANSFORM ORDER (required by specification):
 * Placements use the challenge's fixed square of side 2R, centered on the
 * polygon's area centroid. Coordinates are in the fabric's x-right, y-up frame.
 */

export type Point = [number, number];
export type Polygon = Point[];
export type Rotation = number;

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Normalize -0 to 0. */
export function nz(v: number): number {
  return v === 0 ? 0 : v;
}

/** Check whether all coordinates of a polygon are finite integers. */
export function allIntegers(poly: Polygon): boolean {
  for (let i = 0; i < poly.length; i++) {
    const pt = poly[i];
    if (
      !Array.isArray(pt) ||
      pt.length < 2 ||
      !Number.isInteger(pt[0]) ||
      !Number.isInteger(pt[1])
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Twice the signed area of an integer-coordinate polygon using BigInt shoelace.
 * Positive for counter-clockwise orientation, negative for clockwise.
 */
export function signedArea2(poly: Polygon): bigint {
  const n = poly.length;
  if (n < 3) return 0n;
  let sum = 0n;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % n];
    sum += BigInt(x1) * BigInt(y2) - BigInt(x2) * BigInt(y1);
  }
  return sum;
}

/** Exact unsigned area via shoelace formula. */
export function area(poly: Polygon): number {
  const n = poly.length;
  if (n < 3) return 0;
  if (allIntegers(poly)) {
    const s = signedArea2(poly);
    const abs = s < 0n ? -s : s;
    const half = abs / 2n;
    const rem = abs % 2n;
    return Number(half) + (rem === 1n ? 0.5 : 0);
  }
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % n];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) * 0.5;
}

/**
 * Rotate a polygon counter-clockwise around (0, 0) by 0, 90, 180, or 270 degrees.
 * Uses exact integer arithmetic (no trigonometry).
 */
export function rotate(poly: Polygon, rot: Rotation): Polygon {
  const normalized = ((rot % 360) + 360) % 360;
  if (normalized === 0) return poly.map(([x, y]) => [x, y]);
  if (normalized === 90) return poly.map(([x, y]) => [nz(-y), nz(x)]);
  if (normalized === 180) return poly.map(([x, y]) => [nz(-x), nz(-y)]);
  if (normalized === 270) return poly.map(([x, y]) => [nz(y), nz(-x)]);
  const radians = (rot * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return poly.map(([x, y]) => [nz(x * cos - y * sin), nz(x * sin + y * cos)]);
}

/**
 * Transform order: rotate `poly` counter-clockwise by `rot` degrees (0/90/180/270)
 * around the original polygon's origin (0, 0) FIRST, then translate by (x, y).
 */
export function transform(
  poly: Polygon,
  rot: Rotation,
  x: number,
  y: number,
): Polygon {
  return rotate(poly, rot).map(([px, py]) => [nz(px + x), nz(py + y)]);
}

interface PlacementMeta {
  gx: number;
  gy: number;
  radius: number;
}

/**
 * Piece polygons are immutable definitions reused by every placement, so their
 * centroid and bounding radius are computed once instead of on each transform.
 */
const placementMetaCache = new WeakMap<Polygon, PlacementMeta>();

function placementMeta(poly: Polygon): PlacementMeta {
  let meta = placementMetaCache.get(poly);
  if (!meta) {
    const [gx, gy] = polygonCentroid(poly);
    meta = { gx, gy, radius: boundingRadius(poly, [gx, gy]) };
    placementMetaCache.set(poly, meta);
  }
  return meta;
}

/** Place and rotate a polygon using the fixed 2R box centered on its centroid. */
export function transformPlacement(poly: Polygon, rot: Rotation, x: number, y: number): Polygon {
  const { gx, gy, radius } = placementMeta(poly);
  const radians = (rot * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const cx = x + radius;
  const cy = y + radius;
  const out: Polygon = new Array(poly.length);
  for (let i = 0; i < poly.length; i++) {
    const dx = poly[i][0] - gx;
    const dy = poly[i][1] - gy;
    out[i] = [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
  }
  return out;
}

export function boundingRadius(poly: Polygon, center = polygonCentroid(poly)): number {
  let best = 0;
  for (let i = 0; i < poly.length; i++) {
    const d = Math.hypot(poly[i][0] - center[0], poly[i][1] - center[1]);
    if (d > best) best = d;
  }
  return best;
}

/** Shoelace centroid; polygon must have non-zero area. */
export function polygonCentroid(poly: Polygon): Point {
  let area2 = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    const crossVal = x1 * y2 - x2 * y1;
    area2 += crossVal;
    cx += (x1 + x2) * crossVal;
    cy += (y1 + y2) * crossVal;
  }
  return area2 === 0 ? [0, 0] : [cx / (3 * area2), cy / (3 * area2)];
}

/** Axis-aligned bounding box of a polygon. */
export function boundingBox(poly: Polygon): BBox {
  if (poly.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  }
  let minX = poly[0][0];
  let minY = poly[0][1];
  let maxX = poly[0][0];
  let maxY = poly[0][1];
  for (let i = 1; i < poly.length; i++) {
    const [px, py] = poly[i];
    if (px < minX) minX = px;
    if (py < minY) minY = py;
    if (px > maxX) maxX = px;
    if (py > maxY) maxY = py;
  }
  return { minX, minY, maxX, maxY };
}

/** 2D cross product (b - a) × (c - a) using BigInt for integer points. */
export function cross(a: Point, b: Point, c: Point): bigint {
  return (
    (BigInt(b[0]) - BigInt(a[0])) * (BigInt(c[1]) - BigInt(a[1])) -
    (BigInt(b[1]) - BigInt(a[1])) * (BigInt(c[0]) - BigInt(a[0]))
  );
}

/** Exact BigInt check whether point `p` lies on closed segment `ab`. */
export function pointOnSegment(p: Point, a: Point, b: Point): boolean {
  if (cross(a, b, p) !== 0n) return false;
  const px = BigInt(p[0]);
  const py = BigInt(p[1]);
  const ax = BigInt(a[0]);
  const ay = BigInt(a[1]);
  const bx = BigInt(b[0]);
  const by = BigInt(b[1]);
  const minX = ax < bx ? ax : bx;
  const maxX = ax > bx ? ax : bx;
  const minY = ay < by ? ay : by;
  const maxY = ay > by ? ay : by;
  return px >= minX && px <= maxX && py >= minY && py <= maxY;
}

/** Exact BigInt closed segment intersection test (proper, endpoint, or collinear). */
export function segmentsIntersect(
  a: Point,
  b: Point,
  c: Point,
  d: Point,
): boolean {
  const maxABx = a[0] > b[0] ? a[0] : b[0];
  const minABx = a[0] < b[0] ? a[0] : b[0];
  const maxCDx = c[0] > d[0] ? c[0] : d[0];
  const minCDx = c[0] < d[0] ? c[0] : d[0];
  if (maxABx < minCDx || maxCDx < minABx) return false;

  const maxABy = a[1] > b[1] ? a[1] : b[1];
  const minABy = a[1] < b[1] ? a[1] : b[1];
  const maxCDy = c[1] > d[1] ? c[1] : d[1];
  const minCDy = c[1] < d[1] ? c[1] : d[1];
  if (maxABy < minCDy || maxCDy < minABy) return false;

  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);

  if (
    ((d1 > 0n && d2 < 0n) || (d1 < 0n && d2 > 0n)) &&
    ((d3 > 0n && d4 < 0n) || (d3 < 0n && d4 > 0n))
  ) {
    return true;
  }

  if (d1 === 0n && pointOnSegment(a, c, d)) return true;
  if (d2 === 0n && pointOnSegment(b, c, d)) return true;
  if (d3 === 0n && pointOnSegment(c, a, b)) return true;
  if (d4 === 0n && pointOnSegment(d, a, b)) return true;

  return false;
}

/**
 * Verify that `poly` is a valid simple polygon with integer coordinates:
 * - At least 3 distinct vertices and positive area.
 * - Adjacent edges do not fold back 180° onto each other.
 * - No two non-adjacent edges intersect (including endpoint touching).
 */
export function isSimple(poly: Polygon): boolean {
  const n = poly.length;
  if (n < 3) return false;
  if (!allIntegers(poly)) return isSimpleFloat(poly);
  if (signedArea2(poly) === 0n) return false;

  // Pairwise distinct vertices
  const seen = new Set<string>();
  for (let i = 0; i < n; i++) {
    const key = `${poly[i][0]},${poly[i][1]}`;
    if (seen.has(key)) return false;
    seen.add(key);
  }

  // Adjacent edges must not fold back (collinear in the same direction from shared vertex)
  for (let i = 0; i < n; i++) {
    const prev = poly[(i + n - 1) % n];
    const curr = poly[i];
    const next = poly[(i + 1) % n];
    const ux = BigInt(prev[0]) - BigInt(curr[0]);
    const uy = BigInt(prev[1]) - BigInt(curr[1]);
    const vx = BigInt(next[0]) - BigInt(curr[0]);
    const vy = BigInt(next[1]) - BigInt(curr[1]);
    if (ux * vy - uy * vx === 0n && ux * vx + uy * vy > 0n) {
      return false;
    }
  }

  // Non-adjacent edges must not intersect
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = poly[j];
      const d = poly[(j + 1) % n];
      if (segmentsIntersect(a, b, c, d)) {
        return false;
      }
    }
  }

  return true;
}

function isSimpleFloat(poly: Polygon): boolean {
  const n = poly.length;
  if (poly.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y))) return false;
  const seen = new Set<string>();
  let area2 = 0;
  for (let i = 0; i < n; i++) {
    const [x, y] = poly[i];
    const [nx, ny] = poly[(i + 1) % n];
    if (x === nx && y === ny) return false;
    const key = `${x},${y}`;
    if (seen.has(key)) return false;
    seen.add(key);
    area2 += x * ny - nx * y;
    const [px, py] = poly[(i + n - 1) % n];
    const ux = px - x;
    const uy = py - y;
    const vx = nx - x;
    const vy = ny - y;
    if (Math.abs(ux * vy - uy * vx) <= 1e-12 && ux * vx + uy * vy > 0) return false;
  }
  if (Math.abs(area2) <= 1e-12) return false;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentIntersectionPointFloat(a, b, poly[j], poly[(j + 1) % n])) return false;
    }
  }
  return true;
}

/**
 * Exact BigInt point-in-polygon check (inclusive of boundary).
 * Falls back to false if polygon has fewer than 3 points or non-integer coords.
 */
export function pointInPolygon(pt: Point, poly: Polygon): boolean {
  const n = poly.length;
  if (n < 3) return false;
  if (!Number.isInteger(pt[0]) || !Number.isInteger(pt[1]) || !allIntegers(poly)) {
    return false;
  }

  const px = BigInt(pt[0]);
  const py = BigInt(pt[1]);
  let inside = false;

  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    if (pointOnSegment(pt, a, b)) return true;

    const ax = BigInt(a[0]);
    const ay = BigInt(a[1]);
    const bx = BigInt(b[0]);
    const by = BigInt(b[1]);

    if ((ay > py) !== (by > py)) {
      const dy = by - ay;
      const lhs = (px - ax) * dy;
      const rhs = (py - ay) * (bx - ax);
      const crossesRight = dy > 0n ? lhs < rhs : lhs > rhs;
      if (crossesRight) {
        inside = !inside;
      }
    }
  }

  return inside;
}

/**
 * Closed polygon intersection test: returns true if `a` and `b` share any point
 * (crossing edges, touching edges/vertices, or one polygon nested inside the other).
 */
export function polygonsOverlap(a: Polygon, b: Polygon): boolean {
  if (a.length < 3 || b.length < 3) return false;
  if (!allIntegers(a) || !allIntegers(b)) return false;

  const na = a.length;
  const nb = b.length;
  for (let i = 0; i < na; i++) {
    const a1 = a[i];
    const a2 = a[(i + 1) % na];
    for (let j = 0; j < nb; j++) {
      if (segmentsIntersect(a1, a2, b[j], b[(j + 1) % nb])) {
        return true;
      }
    }
  }

  if (pointInPolygon(a[0], b)) return true;
  if (pointInPolygon(b[0], a)) return true;
  return false;
}

/** Convert a finite non-negative number to an exact BigInt fraction num / den. */
function toExactRational(val: number): { num: bigint; den: bigint } {
  if (Number.isInteger(val)) {
    return { num: BigInt(val), den: 1n };
  }
  const str = val.toString();
  const match = /^(-?\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(str);
  if (!match) {
    throw new Error(`Cannot convert non-finite number ${val} to rational`);
  }
  const intPart = match[1];
  const fracPart = match[2] ?? '';
  const exp = match[3] ? parseInt(match[3], 10) : 0;

  const sign = intPart.startsWith('-') ? -1n : 1n;
  const digits = (intPart.startsWith('-') ? intPart.slice(1) : intPart) + fracPart;
  const scale = exp - fracPart.length;

  let num = BigInt(digits) * sign;
  let den = 1n;
  if (scale >= 0) {
    num *= 10n ** BigInt(scale);
  } else {
    den = 10n ** BigInt(-scale);
  }
  return { num, den };
}

/**
 * Exact squared distance from integer point `p` to integer segment `ab`,
 * returned as an exact BigInt fraction `num / den` (with `den > 0n`).
 */
function pointToSegmentDistSqExact(
  p: Point,
  a: Point,
  b: Point,
): { num: bigint; den: bigint } {
  const px = BigInt(p[0]);
  const py = BigInt(p[1]);
  const ax = BigInt(a[0]);
  const ay = BigInt(a[1]);
  const bx = BigInt(b[0]);
  const by = BigInt(b[1]);

  const abx = bx - ax;
  const aby = by - ay;
  const apx = px - ax;
  const apy = py - ay;

  const lenSq = abx * abx + aby * aby;
  if (lenSq === 0n) {
    return { num: apx * apx + apy * apy, den: 1n };
  }

  const dot = apx * abx + apy * aby;
  if (dot <= 0n) {
    return { num: apx * apx + apy * apy, den: 1n };
  }
  if (dot >= lenSq) {
    const bpx = px - bx;
    const bpy = py - by;
    return { num: bpx * bpx + bpy * bpy, den: 1n };
  }

  const crossVal = abx * apy - aby * apx;
  return { num: crossVal * crossVal, den: lenSq };
}

/**
 * Check whether the minimum Euclidean distance between polygons `a` and `b`
 * is at least `g`, using exact BigInt rational comparisons (zero float error).
 */
export function minDistSqAtLeast(a: Polygon, b: Polygon, g: number, epsilon = 1e-6): boolean {
  const requiredGap = Math.max(0, g - epsilon);
  if (!allIntegers(a) || !allIntegers(b)) {
    return minDistFloatAtLeast(a, b, requiredGap);
  }
  if (requiredGap === 0) return !polygonsOverlap(a, b);
  if (polygonsOverlap(a, b)) return false;

  const { num: gNum, den: gDen } = toExactRational(requiredGap);
  const gSqNum = gNum * gNum;
  const gSqDen = gDen * gDen;

  const na = a.length;
  const nb = b.length;

  for (let i = 0; i < na; i++) {
    const p = a[i];
    for (let j = 0; j < nb; j++) {
      const { num, den } = pointToSegmentDistSqExact(p, b[j], b[(j + 1) % nb]);
      if (num * gSqDen < gSqNum * den) {
        return false;
      }
    }
  }

  for (let j = 0; j < nb; j++) {
    const q = b[j];
    for (let i = 0; i < na; i++) {
      const { num, den } = pointToSegmentDistSqExact(q, a[i], a[(i + 1) % na]);
      if (num * gSqDen < gSqNum * den) {
        return false;
      }
    }
  }

  return true;
}

/** Euclidean distance from a point to a filled polygon (zero inside or on its edge). */
export function distancePointToPolygon(point: Point, polygon: Polygon): number {
  if (pointInPolygonFloat(point, polygon)) return 0;
  let bestSq = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const dSq = pointSegmentDistSqFloat(point[0], point[1], a[0], a[1], b[0], b[1]);
    if (dSq < bestSq) bestSq = dSq;
  }
  return Math.sqrt(bestSq);
}

function pointInPolygonFloat(point: Point, polygon: Polygon): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j];
    const b = polygon[i];
    if (pointSegmentDistSqFloat(point[0], point[1], a[0], a[1], b[0], b[1]) < 1e-16) return true;
    const crossesRay = (a[1] > point[1]) !== (b[1] > point[1]);
    if (crossesRay) {
      const crossingX = ((b[0] - a[0]) * (point[1] - a[1])) / (b[1] - a[1]) + a[0];
      if (point[0] < crossingX) inside = !inside;
    }
  }
  return inside;
}

function polygonsOverlapFloat(a: Polygon, b: Polygon): boolean {
  if (a.length < 3 || b.length < 3) return false;
  const na = a.length;
  const nb = b.length;
  for (let i = 0; i < na; i++) {
    const a1 = a[i];
    const a2 = a[(i + 1) % na];
    for (let j = 0; j < nb; j++) {
      if (segmentsIntersectFloat(a1, a2, b[j], b[(j + 1) % nb])) return true;
    }
  }
  return pointInPolygonFloat(a[0], b) || pointInPolygonFloat(b[0], a);
}

/** Squared distance from point (px, py) to segment (ax, ay)-(bx, by), without allocating. */
function pointSegmentDistSqFloat(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq === 0) return (px - ax) ** 2 + (py - ay) ** 2;
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  return (px - (ax + t * abx)) ** 2 + (py - (ay + t * aby)) ** 2;
}

function minDistFloatAtLeast(a: Polygon, b: Polygon, gap: number): boolean {
  if (gap < 0) return true;
  if (polygonsOverlapFloat(a, b)) return false;
  // Disjoint polygons: with no gap requirement every distance is acceptable.
  if (gap === 0) return true;
  const na = a.length;
  const nb = b.length;
  // Exit on the first vertex/edge pair closer than the gap instead of scanning
  // for the global minimum; the pass/fail result is identical.
  for (let i = 0; i < na; i++) {
    const [ax, ay] = a[i];
    const [ax2, ay2] = a[(i + 1) % na];
    for (let j = 0; j < nb; j++) {
      const [bx, by] = b[j];
      const [bx2, by2] = b[(j + 1) % nb];
      if (Math.sqrt(pointSegmentDistSqFloat(ax, ay, bx, by, bx2, by2)) + 1e-10 < gap) return false;
      if (Math.sqrt(pointSegmentDistSqFloat(bx, by, ax, ay, ax2, ay2)) + 1e-10 < gap) return false;
    }
  }
  return true;
}

/** Float helper: closest point on segment AB to point P. */
function closestPointOnSegmentFloat(p: Point, a: Point, b: Point): Point {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const lenSq = abx * abx + aby * aby;
  if (lenSq === 0) return [a[0], a[1]];
  const t = Math.max(
    0,
    Math.min(1, ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby) / lenSq),
  );
  return [a[0] + t * abx, a[1] + t * aby];
}

function isIntegerPoint(p: Point): boolean {
  return Number.isInteger(p[0]) && Number.isInteger(p[1]);
}

/** Allocation-free boolean form of {@link segmentIntersectionPointFloat}. */
function segmentsIntersectFloat(a: Point, b: Point, c: Point, d: Point): boolean {
  // Cheap bounding-box rejection; the margin is far above the 1e-9 parametric tolerance used below.
  const m = 1e-5;
  if (Math.max(a[0], b[0]) < Math.min(c[0], d[0]) - m || Math.max(c[0], d[0]) < Math.min(a[0], b[0]) - m) return false;
  if (Math.max(a[1], b[1]) < Math.min(c[1], d[1]) - m || Math.max(c[1], d[1]) < Math.min(a[1], b[1]) - m) return false;
  if (isIntegerPoint(a) && isIntegerPoint(b) && isIntegerPoint(c) && isIntegerPoint(d)) {
    if (!segmentsIntersect(a, b, c, d)) return false;
  }
  const rX = b[0] - a[0];
  const rY = b[1] - a[1];
  const sX = d[0] - c[0];
  const sY = d[1] - c[1];
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) > 1e-12) {
    const u = ((c[0] - a[0]) * rY - (c[1] - a[1]) * rX) / denom;
    const t = ((c[0] - a[0]) * sY - (c[1] - a[1]) * sX) / denom;
    return t >= -1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u <= 1 + 1e-9;
  }
  // Collinear: intersect when an endpoint of one lies within the other's bounds.
  return (
    pointWithinSegmentBounds(a, a, b, c, d) ||
    pointWithinSegmentBounds(b, a, b, c, d) ||
    pointWithinSegmentBounds(c, a, b, c, d) ||
    pointWithinSegmentBounds(d, a, b, c, d)
  );
}

function pointWithinSegmentBounds(pt: Point, a: Point, b: Point, c: Point, d: Point): boolean {
  const onAB =
    pt[0] >= Math.min(a[0], b[0]) - 1e-9 && pt[0] <= Math.max(a[0], b[0]) + 1e-9 &&
    pt[1] >= Math.min(a[1], b[1]) - 1e-9 && pt[1] <= Math.max(a[1], b[1]) + 1e-9;
  if (!onAB) return false;
  return (
    pt[0] >= Math.min(c[0], d[0]) - 1e-9 && pt[0] <= Math.max(c[0], d[0]) + 1e-9 &&
    pt[1] >= Math.min(c[1], d[1]) - 1e-9 && pt[1] <= Math.max(c[1], d[1]) + 1e-9
  );
}

/** Float helper: intersection point of two closed segments if they intersect. */
function segmentIntersectionPointFloat(
  a: Point,
  b: Point,
  c: Point,
  d: Point,
): Point | null {
  if (isIntegerPoint(a) && isIntegerPoint(b) && isIntegerPoint(c) && isIntegerPoint(d) && !segmentsIntersect(a, b, c, d)) {
    return null;
  }
  const rX = b[0] - a[0];
  const rY = b[1] - a[1];
  const sX = d[0] - c[0];
  const sY = d[1] - c[1];
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) > 1e-12) {
    const u = ((c[0] - a[0]) * rY - (c[1] - a[1]) * rX) / denom;
    const t = ((c[0] - a[0]) * sY - (c[1] - a[1]) * sX) / denom;
    if (t >= -1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u <= 1 + 1e-9) {
      return [a[0] + t * rX, a[1] + t * rY];
    }
    return null;
  }
  // Collinear overlap: find overlapping endpoint
  const candidates: Point[] = [a, b, c, d];
  for (const pt of candidates) {
    const onAB =
      pt[0] >= Math.min(a[0], b[0]) - 1e-9 &&
      pt[0] <= Math.max(a[0], b[0]) + 1e-9 &&
      pt[1] >= Math.min(a[1], b[1]) - 1e-9 &&
      pt[1] <= Math.max(a[1], b[1]) + 1e-9;
    const onCD =
      pt[0] >= Math.min(c[0], d[0]) - 1e-9 &&
      pt[0] <= Math.max(c[0], d[0]) + 1e-9 &&
      pt[1] >= Math.min(c[1], d[1]) - 1e-9 &&
      pt[1] <= Math.max(c[1], d[1]) + 1e-9;
    if (onAB && onCD) return pt;
  }
  return null;
}

/**
 * Find the closest pair of boundary/contact points between polygons `a` and `b`
 * for visualizing GAP_VIOLATION connectors in the 3D scene.
 */
export function closestPointsBetweenPolygons(
  a: Polygon,
  b: Polygon,
): { p1: Point; p2: Point; dist: number } {
  if (a.length === 0 || b.length === 0) {
    return { p1: [0, 0], p2: [0, 0], dist: 0 };
  }

  const na = a.length;
  const nb = b.length;

  for (let i = 0; i < na; i++) {
    const a1 = a[i];
    const a2 = a[(i + 1) % na];
    for (let j = 0; j < nb; j++) {
      const b1 = b[j];
      const b2 = b[(j + 1) % nb];
      const hit = segmentIntersectionPointFloat(a1, a2, b1, b2);
      if (hit) {
        return { p1: hit, p2: hit, dist: 0 };
      }
    }
  }

  if (allIntegers(a) && allIntegers(b)) {
    if (pointInPolygon(a[0], b)) {
      return { p1: a[0], p2: a[0], dist: 0 };
    }
    if (pointInPolygon(b[0], a)) {
      return { p1: b[0], p2: b[0], dist: 0 };
    }
  }

  let bestDistSq = Infinity;
  let bestP1: Point = a[0];
  let bestP2: Point = b[0];

  for (let i = 0; i < na; i++) {
    const p = a[i];
    for (let j = 0; j < nb; j++) {
      const q = closestPointOnSegmentFloat(p, b[j], b[(j + 1) % nb]);
      const dx = p[0] - q[0];
      const dy = p[1] - q[1];
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestP1 = p;
        bestP2 = q;
      }
    }
  }

  for (let j = 0; j < nb; j++) {
    const q = b[j];
    for (let i = 0; i < na; i++) {
      const p = closestPointOnSegmentFloat(q, a[i], a[(i + 1) % na]);
      const dx = p[0] - q[0];
      const dy = p[1] - q[1];
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestP1 = p;
        bestP2 = q;
      }
    }
  }

  return { p1: bestP1, p2: bestP2, dist: Math.sqrt(bestDistSq) };
}

/**
 * Compute an outward offset polygon by distance `d` (used visually for g/2 kerf lines).
 * Uses miter joins with bevel fallback on sharp acute corners.
 */
export function offsetPolygon(poly: Polygon, d: number): Polygon {
  const n = poly.length;
  if (n < 3 || d === 0) return poly.map(([x, y]) => [x, y]);

  // Ensure CCW orientation so outward normals point to the right of directed edges
  let signed2 = 0;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % n];
    signed2 += x1 * y2 - x2 * y1;
  }
  const ccw: Polygon = signed2 >= 0 ? poly : [...poly].reverse();

  // Compute outward unit normal for each edge i -> (i + 1) % n
  const normals: Point[] = [];
  for (let i = 0; i < n; i++) {
    const [x1, y1] = ccw[i];
    const [x2, y2] = ccw[(i + 1) % n];
    const ex = x2 - x1;
    const ey = y2 - y1;
    const len = Math.hypot(ex, ey);
    if (len === 0) {
      normals.push([0, 0]);
    } else {
      normals.push([ey / len, -ex / len]);
    }
  }

  const out: Polygon = [];
  for (let i = 0; i < n; i++) {
    const n1 = normals[(i + n - 1) % n];
    const n2 = normals[i];
    const [vx, vy] = ccw[i];
    const denom = 1 + n1[0] * n2[0] + n1[1] * n2[1];
    if (denom < 0.15) {
      out.push([vx + d * n1[0], vy + d * n1[1]]);
      out.push([vx + d * n2[0], vy + d * n2[1]]);
    } else {
      const scale = d / denom;
      out.push([vx + scale * (n1[0] + n2[0]), vy + scale * (n1[1] + n2[1])]);
    }
  }

  return out;
}
