import type { PieceDef, Problem } from '../checker.ts';
import {
  GARMENT_SIZE_CONFIG,
  SHEET_CONFIG,
  type GarmentSizeId,
} from '../config/constants.ts';
import { THEME_TOKENS } from '../config/palette.ts';
import type { Polygon } from '../geometry.ts';

export type PresetId = 'shirt' | 'pants';

export interface AssemblySlot {
  /** Normalized SVG polygon points in GARMENT_VIEWBOX space. */
  points: Polygon;
  /** Offset [dx, dy] from which the piece animates into its final slot. */
  enterOffset: [number, number];
}

export interface PresetPiece extends PieceDef {
  label: string;
  shortLabel: string;
  displayCode?: string;
  color: string;
  assemblySlot: AssemblySlot;
}

export interface GarmentPreset {
  id: PresetId;
  name: string;
  subtitle: string;
  sheetL: number;
  sheetW: number;
  gapMm: number;
  pieces: PresetPiece[];
  silhouettePath: string;
}

const FILLS = THEME_TOKENS.pieceFills;

export const GARMENT_PRESETS: Record<PresetId, GarmentPreset> = {
  shirt: {
    id: 'shirt',
    name: 'Bộ Áo',
    subtitle: '6 mảnh bất đối xứng & đường lõm cổ/nách',
    sheetL: SHEET_CONFIG.DEFAULT_L,
    sheetW: SHEET_CONFIG.DEFAULT_W,
    gapMm: SHEET_CONFIG.GAP_MM,
    silhouettePath:
      'M 118 28 Q 160 52 202 28 L 245 45 L 298 102 L 265 138 L 235 108 L 235 232 L 85 232 L 85 108 L 55 138 L 22 102 L 75 45 Z',
    pieces: [
      {
        id: 'front_left',
        label: 'Thân trước trái',
        shortLabel: 'Thân T',
        count: 1,
        color: FILLS[0],
        polygon: [
          [0, 0],
          [210, 0],
          [210, 110],
          [160, 140],
          [165, 220],
          [140, 280],
          [0, 280],
        ],
        assemblySlot: {
          points: [
            [118, 28],
            [158, 52],
            [158, 232],
            [85, 232],
            [85, 108],
            [75, 45],
          ],
          enterOffset: [-30, 16],
        },
      },
      {
        id: 'front_right',
        label: 'Thân trước phải',
        shortLabel: 'Thân P',
        count: 1,
        color: FILLS[1],
        polygon: [
          [0, 0],
          [210, 0],
          [210, 280],
          [70, 280],
          [45, 220],
          [50, 140],
          [0, 110],
        ],
        assemblySlot: {
          points: [
            [162, 52],
            [202, 28],
            [245, 45],
            [235, 108],
            [235, 232],
            [162, 232],
          ],
          enterOffset: [30, 16],
        },
      },
      {
        id: 'back_body',
        label: 'Thân sau',
        shortLabel: 'Thân sau',
        count: 1,
        color: FILLS[2],
        polygon: [
          [0, 0],
          [340, 0],
          [340, 120],
          [290, 150],
          [295, 230],
          [240, 270],
          [170, 240],
          [100, 270],
          [45, 230],
          [50, 150],
          [0, 120],
        ],
        assemblySlot: {
          points: [
            [98, 46],
            [160, 56],
            [222, 46],
            [222, 220],
            [98, 220],
          ],
          enterOffset: [0, 26],
        },
      },
      {
        id: 'sleeve_left',
        label: 'Tay áo trái',
        shortLabel: 'Tay T',
        count: 1,
        color: FILLS[3],
        polygon: [
          [0, 25],
          [160, 0],
          [190, 80],
          [150, 125],
          [165, 195],
          [20, 195],
        ],
        assemblySlot: {
          points: [
            [22, 102],
            [75, 45],
            [85, 108],
            [55, 138],
          ],
          enterOffset: [-36, -18],
        },
      },
      {
        id: 'sleeve_right',
        label: 'Tay áo phải',
        shortLabel: 'Tay P',
        count: 1,
        color: FILLS[4],
        polygon: [
          [30, 0],
          [190, 25],
          [170, 195],
          [25, 195],
          [40, 125],
          [0, 80],
        ],
        assemblySlot: {
          points: [
            [245, 45],
            [298, 102],
            [265, 138],
            [235, 108],
          ],
          enterOffset: [36, -18],
        },
      },
      {
        id: 'collar',
        label: 'Cổ áo',
        shortLabel: 'Cổ áo',
        count: 1,
        color: FILLS[5],
        polygon: [
          [0, 0],
          [220, 0],
          [200, 75],
          [110, 45],
          [20, 75],
        ],
        assemblySlot: {
          points: [
            [118, 28],
            [160, 48],
            [202, 28],
            [196, 48],
            [160, 58],
            [124, 48],
          ],
          enterOffset: [0, -28],
        },
      },
    ],
  },
  pants: {
    id: 'pants',
    name: 'Bộ Quần',
    subtitle: '5 mảnh gồm 2 ống trước, 2 ống sau lõm đáy & cạp',
    sheetL: SHEET_CONFIG.DEFAULT_L,
    sheetW: SHEET_CONFIG.DEFAULT_W,
    gapMm: SHEET_CONFIG.GAP_MM,
    silhouettePath:
      'M 86 28 L 234 28 L 244 236 L 178 236 L 160 120 L 142 236 L 76 236 Z',
    pieces: [
      {
        id: 'leg_front_left',
        label: 'Ống trước trái',
        shortLabel: 'Trước T',
        count: 1,
        color: FILLS[0],
        polygon: [
          [0, 0],
          [190, 0],
          [190, 120],
          [155, 165],
          [140, 390],
          [25, 390],
          [0, 150],
        ],
        assemblySlot: {
          points: [
            [86, 56],
            [158, 56],
            [154, 118],
            [138, 232],
            [78, 232],
          ],
          enterOffset: [-34, 24],
        },
      },
      {
        id: 'leg_front_right',
        label: 'Ống trước phải',
        shortLabel: 'Trước P',
        count: 1,
        color: FILLS[1],
        polygon: [
          [0, 0],
          [190, 0],
          [190, 150],
          [165, 390],
          [50, 390],
          [35, 165],
          [0, 120],
        ],
        assemblySlot: {
          points: [
            [162, 56],
            [234, 56],
            [242, 232],
            [182, 232],
            [166, 118],
          ],
          enterOffset: [34, 24],
        },
      },
      {
        id: 'leg_back_left',
        label: 'Ống sau trái',
        shortLabel: 'Sau T',
        count: 1,
        color: FILLS[2],
        polygon: [
          [0, 0],
          [210, 0],
          [210, 130],
          [170, 175],
          [150, 390],
          [30, 390],
          [15, 180],
          [0, 125],
        ],
        assemblySlot: {
          points: [
            [92, 64],
            [154, 64],
            [148, 122],
            [134, 224],
            [86, 224],
          ],
          enterOffset: [-26, 32],
        },
      },
      {
        id: 'leg_back_right',
        label: 'Ống sau phải',
        shortLabel: 'Sau P',
        count: 1,
        color: FILLS[3],
        polygon: [
          [0, 0],
          [210, 0],
          [210, 125],
          [195, 180],
          [180, 390],
          [60, 390],
          [40, 175],
          [0, 130],
        ],
        assemblySlot: {
          points: [
            [166, 64],
            [228, 64],
            [234, 224],
            [186, 224],
            [172, 122],
          ],
          enterOffset: [26, 32],
        },
      },
      {
        id: 'waistband',
        label: 'Cạp quần',
        shortLabel: 'Cạp quần',
        count: 1,
        color: FILLS[4],
        polygon: [
          [0, 0],
          [380, 0],
          [380, 65],
          [190, 50],
          [0, 65],
        ],
        assemblySlot: {
          points: [
            [86, 28],
            [234, 28],
            [234, 52],
            [86, 52],
          ],
          enterOffset: [0, -32],
        },
      },
    ],
  },
};

export const PRESET_LIST: GarmentPreset[] = [
  GARMENT_PRESETS.shirt,
  GARMENT_PRESETS.pants,
];

/** Return a GarmentPreset with piece polygons scaled to the selected garment size (integer mm). */
export function getScaledPreset(
  presetId: PresetId,
  sizeId: GarmentSizeId,
): GarmentPreset {
  const base = GARMENT_PRESETS[presetId];
  const scale = GARMENT_SIZE_CONFIG[sizeId].scale;
  if (scale === 1) return base;

  return {
    ...base,
    pieces: base.pieces.map((p) => ({
      ...p,
      polygon: p.polygon.map(([x, y]) => [
        Math.round(x * scale),
        Math.round(y * scale),
      ]),
    })),
  };
}

/** Convert a GarmentPreset into a checker Problem object. */
export function presetToProblem(preset: GarmentPreset): Problem {
  return {
    L: preset.sheetL,
    W: preset.sheetW,
    g: preset.gapMm,
    pieces: preset.pieces.map((p) => ({
      id: p.id,
      count: p.count,
      polygon: p.polygon,
      circleRadius: p.circleRadius,
    })),
  };
}
