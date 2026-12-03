import { describe, expect, it } from 'vitest';
import {
  area,
  boundingBox,
  closestPointsBetweenPolygons,
  isSimple,
  minDistSqAtLeast,
  offsetPolygon,
  pointInPolygon,
  polygonsOverlap,
  rotate,
  transform,
  transformPlacement,
  type Polygon,
} from '../src/geometry.ts';

describe('geometry', () => {
  it('computes exact area for a square and a concave L-shape', () => {
    const square: Polygon = [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ];
    expect(area(square)).toBe(10000);

    // Concave L-shape: 100x100 minus 60x60 = 6400
    const lShape: Polygon = [
      [0, 0],
      [100, 0],
      [100, 40],
      [40, 40],
      [40, 100],
      [0, 100],
    ];
    expect(area(lShape)).toBe(6400);
    // Clockwise orientation yields the same positive area
    expect(area([...lShape].reverse())).toBe(6400);
  });

  it('returns to the original polygon after 4 rotations of 90 degrees', () => {
    const poly: Polygon = [
      [0, 0],
      [120, 0],
      [120, 35],
      [45, 35],
      [45, 90],
      [0, 90],
    ];
    let cur = poly;
    for (let i = 0; i < 4; i++) {
      cur = rotate(cur, 90);
      for (const [x, y] of cur) {
        expect(Number.isInteger(x)).toBe(true);
        expect(Number.isInteger(y)).toBe(true);
        expect(Object.is(x, -0)).toBe(false);
        expect(Object.is(y, -0)).toBe(false);
      }
    }
    expect(cur).toEqual(poly);
  });

  it('applies rotation around (0,0) first, then translation (x, y)', () => {
    const rect: Polygon = [
      [10, 0],
      [30, 0],
      [30, 10],
      [10, 10],
    ];
    // rotate 90° CCW around (0,0): (x,y) -> (-y, x)
    // [10,0]->[0,10], [30,0]->[0,30], [30,10]->[-10,30], [10,10]->[-10,10]
    // then translate (+50, +20)
    expect(transform(rect, 90, 50, 20)).toEqual([
      [50, 30],
      [50, 50],
      [40, 50],
      [40, 30],
    ]);
  });

  it('places and rotates a piece around its centroid in a fixed 2R box', () => {
    const rect: Polygon = [[20, 10], [80, 10], [80, 90], [20, 90]];
    expect(transformPlacement(rect, 0, 100, 0)).toEqual([
      [120, 10], [180, 10], [180, 90], [120, 90],
    ]);
    const rotated = transformPlacement(rect, 90, 100, 0);
    const expected: Polygon = [[190, 20], [190, 80], [110, 80], [110, 20]];
    rotated.forEach(([x, y], index) => {
      expect(x).toBeCloseTo(expected[index][0], 8);
      expect(y).toBeCloseTo(expected[index][1], 8);
    });
  });

  it('checks exact gap g=1 between squares: distance 1 passes, distance 0 fails', () => {
    const a: Polygon = [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ];
    const bGap1: Polygon = [
      [101, 0],
      [201, 0],
      [201, 100],
      [101, 100],
    ];
    const bGap0: Polygon = [
      [100, 0],
      [200, 0],
      [200, 100],
      [100, 100],
    ];
    expect(minDistSqAtLeast(a, bGap1, 1)).toBe(true);
    expect(minDistSqAtLeast(a, bGap0, 1)).toBe(false);
    expect(polygonsOverlap(a, bGap0)).toBe(true);
    expect(polygonsOverlap(a, bGap1)).toBe(false);
  });

  it('uses exact BigInt arithmetic for slanted edges separated by < 1 vs >= 1', () => {
    // Edge from (0,0) to (100000000, 1) has slope 1e-8.
    // Point P = (0, 1) has dot = 1 < lenSq and perpendicular dist^2 = 10^16 / (10^16 + 1) < 1!
    // In IEEE-754 float64, 1e16 / (1e16 + 1) === 1.0, so float math falsely passes;
    // exact BigInt arithmetic detects 10^16 < 10^16 + 1 and returns false.
    const polyA: Polygon = [
      [0, 0],
      [100000000, 1],
      [100000000, -10],
      [0, -10],
    ];
    const polyBJustUnder1: Polygon = [
      [0, 1],
      [-10, 1],
      [-10, 11],
      [0, 11],
    ];
    expect(minDistSqAtLeast(polyA, polyBJustUnder1, 1.000002)).toBe(false);

    // Classic 3-4-5 diagonal gap:
    // Segment (0,0)->(30,40), point at (15 + 1, 20) has perpendicular dist = 4/5 = 0.8 < 1
    const diagA: Polygon = [
      [0, 0],
      [30, 40],
      [0, 40],
    ];
    const diagBTooClose: Polygon = [
      [16, 20],
      [30, 20],
      [30, 0],
    ];
    expect(minDistSqAtLeast(diagA, diagBTooClose, 1)).toBe(false);

    // Shift by +1 in x -> (17, 20) to line 4x - 3y = 0: |68 - 60| / 5 = 8/5 = 1.6 >= 1
    const diagBValid: Polygon = [
      [17, 20],
      [30, 20],
      [30, 0],
    ];
    expect(minDistSqAtLeast(diagA, diagBValid, 1)).toBe(true);
  });

  it('detects overlap when one polygon is completely inside another', () => {
    const outer: Polygon = [
      [0, 0],
      [200, 0],
      [200, 200],
      [0, 200],
    ];
    const inner: Polygon = [
      [50, 50],
      [100, 50],
      [100, 100],
      [50, 100],
    ];
    expect(polygonsOverlap(outer, inner)).toBe(true);
    expect(polygonsOverlap(inner, outer)).toBe(true);
    expect(minDistSqAtLeast(outer, inner, 1)).toBe(false);
    expect(pointInPolygon([75, 75], outer)).toBe(true);
    expect(pointInPolygon([0, 100], outer)).toBe(true);
    expect(pointInPolygon([201, 100], outer)).toBe(false);
  });

  it('rejects self-intersecting bowtie and degenerate polygons in isSimple', () => {
    const bowtie: Polygon = [
      [0, 0],
      [100, 100],
      [100, 0],
      [0, 100],
    ];
    expect(isSimple(bowtie)).toBe(false);

    // Fold-back spike
    const spike: Polygon = [
      [0, 0],
      [100, 0],
      [50, 0],
      [50, 50],
      [0, 50],
    ];
    expect(isSimple(spike)).toBe(false);

    // Concave L-shape is simple
    const lShape: Polygon = [
      [0, 0],
      [100, 0],
      [100, 40],
      [40, 40],
      [40, 100],
      [0, 100],
    ];
    expect(isSimple(lShape)).toBe(true);
  });

  it('computes boundingBox, closestPointsBetweenPolygons, and offsetPolygon', () => {
    const sq: Polygon = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ];
    expect(boundingBox(sq)).toEqual({ minX: 0, minY: 0, maxX: 10, maxY: 10 });
    expect(offsetPolygon(sq, 0.5)).toEqual([
      [-0.5, -0.5],
      [10.5, -0.5],
      [10.5, 10.5],
      [-0.5, 10.5],
    ]);

    const other: Polygon = [
      [13, 4],
      [20, 4],
      [20, 10],
      [13, 10],
    ];
    const closest = closestPointsBetweenPolygons(sq, other);
    expect(closest.dist).toBeCloseTo(3, 6);
  });
});
