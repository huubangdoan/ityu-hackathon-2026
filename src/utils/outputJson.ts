import type { GarmentPreset } from '../data/presets.ts';
import { transformPlacement, type Rotation } from '../geometry.ts';
import type { PlacedItem } from './layoutState.ts';

export interface OutputBuild {
  json: string;
  /** 1-based line of each placement's `"piece_id"` row, used to scroll the preview. */
  pieceIdLineByUid: Map<string, number>;
}

export function cleanCoordinate(value: number): number {
  const cleaned = Number(value.toFixed(6));
  return Object.is(cleaned, -0) ? 0 : cleaned;
}

function jsonNumber(value: number): string {
  return Number.isFinite(value) ? String(value) : 'null';
}

/**
 * Serialise the layout in one pass, in the same shape as
 * `JSON.stringify(data, null, 2)` with each `vertices` array collapsed onto a
 * single line. Ordinals are counted incrementally so cost stays linear in the
 * number of placements (the previous version was quadratic and re-parsed its
 * own output).
 */
export function buildOutputJson(preset: GarmentPreset, items: readonly PlacedItem[]): OutputBuild {
  const pieceIdLineByUid = new Map<string, number>();
  if (items.length === 0) {
    return { json: '{\n  "placements": []\n}', pieceIdLineByUid };
  }

  const pieces = new Map(preset.pieces.map(piece => [piece.id, piece]));
  const ordinals = new Map<string, number>();
  const blocks: string[] = new Array(items.length);
  let line = 2; // `{` and `"placements": [`

  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    const piece = pieces.get(item.piece);
    const ordinalKey = `${item.kit}\u0000${item.piece}`;
    const ordinal = (ordinals.get(ordinalKey) ?? 0) + 1;
    ordinals.set(ordinalKey, ordinal);

    const pieceId = !piece ? item.piece : piece.displayCode ? `${piece.displayCode}${ordinal}` : piece.label;
    const head = `    {\n      "set_id": ${jsonNumber(item.kit)},\n      "piece_id": ${JSON.stringify(pieceId)},\n`;
    pieceIdLineByUid.set(item.uid, line + 3);

    if (piece?.circleRadius !== undefined) {
      const cx = cleanCoordinate(item.x + piece.circleRadius);
      const cy = cleanCoordinate(item.y + piece.circleRadius);
      blocks[index] = `${head}      "center": [\n        ${jsonNumber(cx)},\n        ${jsonNumber(cy)}\n      ]\n    }`;
      line += 8;
    } else {
      let vertices = '[]';
      if (piece) {
        const polygon = transformPlacement(piece.polygon, item.rot as Rotation, item.x, item.y);
        const points: string[] = new Array(polygon.length);
        for (let i = 0; i < polygon.length; i++) {
          points[i] = `[${jsonNumber(cleanCoordinate(polygon[i][0]))},${jsonNumber(cleanCoordinate(polygon[i][1]))}]`;
        }
        vertices = `[${points.join(',')}]`;
      }
      blocks[index] = `${head}      "vertices": ${vertices}\n    }`;
      line += 5;
    }
  }

  return { json: `{\n  "placements": [\n${blocks.join(',\n')}\n  ]\n}`, pieceIdLineByUid };
}
