import { describe, expect, it } from 'vitest';
import type { GarmentPreset } from '../src/data/presets.ts';
import { GARMENT_PRESETS } from '../src/data/presets.ts';
import { transformPlacement, type Rotation } from '../src/geometry.ts';
import type { PlacedItem } from '../src/utils/layoutState.ts';
import { buildOutputJson, cleanCoordinate } from '../src/utils/outputJson.ts';

/** The original implementation, kept verbatim as the behavioural reference. */
function referenceOutput(preset: GarmentPreset, items: PlacedItem[]): string {
  const label = (target: PlacedItem) => {
    const piece = preset.pieces.find(candidate => candidate.id === target.piece);
    if (!piece) return target.piece;
    const ordinal = items.slice(0, items.findIndex(item => item.uid === target.uid) + 1)
      .filter(item => item.kit === target.kit && item.piece === target.piece).length;
    return piece.displayCode ? `${piece.displayCode}${ordinal}` : piece.label;
  };
  const raw = JSON.stringify({ placements: items.map(item => {
    const piece = preset.pieces.find(candidate => candidate.id === item.piece);
    const placement = { set_id: item.kit, piece_id: label(item) };
    if (piece?.circleRadius !== undefined) {
      return { ...placement, center: [cleanCoordinate(item.x + piece.circleRadius), cleanCoordinate(item.y + piece.circleRadius)] };
    }
    return {
      ...placement,
      vertices: piece
        ? transformPlacement(piece.polygon, item.rot as Rotation, item.x, item.y).map(([x, y]) => [cleanCoordinate(x), cleanCoordinate(y)])
        : [],
    };
  }) }, null, 2);
  let formatted = JSON.stringify(JSON.parse(raw), null, 2);
  let searchFrom = 0;
  while (true) {
    const keyAt = formatted.indexOf('"vertices": [', searchFrom);
    if (keyAt < 0) break;
    const openAt = formatted.indexOf('[', keyAt);
    let depth = 0;
    let closeAt = openAt;
    for (; closeAt < formatted.length; closeAt++) {
      if (formatted[closeAt] === '[') depth++;
      else if (formatted[closeAt] === ']' && --depth === 0) break;
    }
    const compact = JSON.stringify(JSON.parse(formatted.slice(openAt, closeAt + 1)));
    formatted = `${formatted.slice(0, openAt)}${compact}${formatted.slice(closeAt + 1)}`;
    searchFrom = openAt + compact.length;
  }
  return formatted;
}

function makePreset(): GarmentPreset {
  const base = GARMENT_PRESETS.shirt;
  const circle = Array.from({ length: 16 }, (_, i) => [50 + 50 * Math.cos(i * Math.PI / 8), 50 + 50 * Math.sin(i * Math.PI / 8)] as [number, number]);
  return {
    ...base,
    pieces: [
      { ...base.pieces[0], id: 'src::a', label: 'a', displayCode: 'A', count: 2, polygon: [[0, 0], [120, 0], [120, 40], [30, 90], [0, 60]], circleRadius: undefined },
      { ...base.pieces[1], id: 'src::b', label: 'b', displayCode: 'B', count: 1, polygon: circle, circleRadius: 50 },
      { ...base.pieces[2], id: 'src::c', label: 'plain label', displayCode: undefined, count: 1, polygon: [[0, 0], [10, 0], [10, 10]], circleRadius: undefined },
    ],
  };
}

describe('buildOutputJson', () => {
  it('matches the previous stringify/parse/compact output exactly', () => {
    const preset = makePreset();
    const items: PlacedItem[] = [
      { uid: 'u1', piece: 'src::a', kit: 1, rot: 0, x: 10.123456789, y: 20 },
      { uid: 'u2', piece: 'src::a', kit: 1, rot: 90, x: 200, y: 20.5 },
      { uid: 'u3', piece: 'src::b', kit: 1, rot: 0, x: 400, y: -0.0000001 },
      { uid: 'u4', piece: 'src::c', kit: 2, rot: 270, x: 5, y: 5 },
      { uid: 'u5', piece: 'src::a', kit: 2, rot: 180, x: 0, y: 0 },
      { uid: 'u6', piece: 'missing', kit: 3, rot: 0, x: 0, y: 0 },
    ];
    expect(buildOutputJson(preset, items).json).toBe(referenceOutput(preset, items));
  });

  it('matches for an empty layout', () => {
    const preset = makePreset();
    expect(buildOutputJson(preset, []).json).toBe(referenceOutput(preset, []));
  });

  it('reports the 1-based line of every piece_id row', () => {
    const preset = makePreset();
    const items: PlacedItem[] = [
      { uid: 'u1', piece: 'src::a', kit: 1, rot: 0, x: 0, y: 0 },
      { uid: 'u2', piece: 'src::b', kit: 1, rot: 0, x: 200, y: 0 },
      { uid: 'u3', piece: 'src::a', kit: 1, rot: 0, x: 400, y: 0 },
    ];
    const { json, pieceIdLineByUid } = buildOutputJson(preset, items);
    const lines = json.split('\n');
    expect(lines[pieceIdLineByUid.get('u1')! - 1]).toBe('      "piece_id": "A1",');
    expect(lines[pieceIdLineByUid.get('u2')! - 1]).toBe('      "piece_id": "B1",');
    expect(lines[pieceIdLineByUid.get('u3')! - 1]).toBe('      "piece_id": "A2",');
  });

  it('stays linear for a few hundred placements', () => {
    const preset = makePreset();
    const items: PlacedItem[] = Array.from({ length: 400 }, (_, i) => ({
      uid: `u${i}`, piece: 'src::a', kit: 1 + Math.floor(i / 2), rot: 0, x: i * 3, y: i,
    }));
    const started = performance.now();
    const { json } = buildOutputJson(preset, items);
    expect(performance.now() - started).toBeLessThan(100);
    expect(json).toBe(referenceOutput(preset, items));
  });
});
