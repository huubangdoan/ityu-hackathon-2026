import { describe, expect, it } from 'vitest';
import { check } from '../src/checker.ts';
import {
  GARMENT_PRESETS,
  getScaledPreset,
  presetToProblem,
} from '../src/data/presets.ts';
import { findAvailablePlacement } from '../src/utils/layoutState.ts';
import { allIntegers, area, isSimple, rotate, type Rotation } from '../src/geometry.ts';

function normalizePolyKey(poly: [number, number][]): string {
  const minX = Math.min(...poly.map(([x]) => x));
  const minY = Math.min(...poly.map(([, y]) => y));
  return poly
    .map(([x, y]) => `${x - minX},${y - minY}`)
    .sort()
    .join(';');
}

function placeOneKit(preset: (typeof GARMENT_PRESETS)[keyof typeof GARMENT_PRESETS]) {
  const placements = [];
  for (const piece of preset.pieces) {
    for (let i = 0; i < piece.count; i++) {
      const placement = findAvailablePlacement(preset, piece.id, placements, `test-${piece.id}`);
      if (!placement) throw new Error(`Could not place ${piece.id}`);
      placements.push({ ...placement, kit: 1 });
    }
  }
  return placements;
}

describe('garment presets', () => {
  it('defines valid simple integer polygons for both shirt and pants presets', () => {
    for (const preset of Object.values(GARMENT_PRESETS)) {
      expect(preset.pieces.length).toBeGreaterThanOrEqual(5);
      for (const piece of preset.pieces) {
        expect(allIntegers(piece.polygon)).toBe(true);
        expect(isSimple(piece.polygon)).toBe(true);
        expect(area(piece.polygon)).toBeGreaterThan(0);
        expect(piece.assemblySlot.points.length).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('proves left/right asymmetric pieces never match under 0/90/180/270 rotations', () => {
    const shirt = GARMENT_PRESETS.shirt;
    const left = shirt.pieces.find((p) => p.id === 'front_left')!;
    const right = shirt.pieces.find((p) => p.id === 'front_right')!;
    const rightKey = normalizePolyKey(right.polygon);

    for (const rot of [0, 90, 180, 270] as Rotation[]) {
      const rotatedLeft = rotate(left.polygon, rot);
      expect(normalizePolyKey(rotatedLeft)).not.toBe(rightKey);
    }
  });

  it('packs 1 complete valid shirt kit on the configured 1200x800 sheet', () => {
    const preset = GARMENT_PRESETS.shirt;
    const problem = presetToProblem(preset);
    const result = check(problem, { placements: placeOneKit(preset) });

    expect(result.valid).toBe(true);
    expect(result.n).toBe(1);
    expect(result.errors).toEqual([]);
    expect(result.util).toBeGreaterThan(0);
  });

  it('checks a complete valid pants kit on a larger sheet', () => {
    const preset = { ...GARMENT_PRESETS.pants, sheetL: 2500, sheetW: 1500 };
    const problem = presetToProblem(preset);
    const result = check(problem, { placements: placeOneKit(preset) });

    expect(result.valid).toBe(true);
    expect(result.n).toBe(1);
    expect(result.errors).toEqual([]);
    expect(result.util).toBeGreaterThan(0);
  });

  it('scales garment presets cleanly to integer simple polygons for S, M, L, XL', () => {
    for (const sizeId of ['S', 'M', 'L', 'XL'] as const) {
      const scaled = getScaledPreset('shirt', sizeId);
      for (const piece of scaled.pieces) {
        expect(allIntegers(piece.polygon)).toBe(true);
        expect(isSimple(piece.polygon)).toBe(true);
      }
    }
  });
});
