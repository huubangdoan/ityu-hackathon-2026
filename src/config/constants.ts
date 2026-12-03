import type { Rotation } from '../geometry.ts';

export const SHEET_CONFIG = {
  DEFAULT_L: 1200,
  DEFAULT_W: 800,
  GAP_MM: 1,
  CANVAS_PADDING_MM: 28,
  GRID_MINOR_MM: 50,
  GRID_MAJOR_MM: 100,
  SNAP_OPTIONS_MM: [1, 5, 10] as const,
  DEFAULT_SNAP_MM: 5,
  INITIAL_SPAWN_OFFSET_MM: 20,
  SPAWN_STEP_MM: 16,
} as const;

export const ROTATION_CONFIG = {
  STEP_DEG: 90,
  FULL_CIRCLE_DEG: 360,
  ALLOWED_ROTATIONS: [0, 90, 180, 270] as readonly Rotation[],
} as const;

export type GarmentSizeId = 'S' | 'M' | 'L' | 'XL';

export const GARMENT_SIZE_CONFIG: Record<
  GarmentSizeId,
  { label: string; scale: number }
> = {
  S: { label: 'S (85%)', scale: 0.85 },
  M: { label: 'M (100%)', scale: 1.0 },
  L: { label: 'L (115%)', scale: 1.15 },
  XL: { label: 'XL (125%)', scale: 1.25 },
};

export const DEFAULT_GARMENT_SIZE: GarmentSizeId = 'M';

export const ANIMATION_CONFIG = {
  CUT_DURATION_MS: 950,
  ASSEMBLE_STAGGER_MS: 130,
  ASSEMBLE_DURATION_MS: 550,
  TRANSITION_FAST_MS: 220,
  TRANSITION_BASE_MS: 340,
  EASING_SMOOTH: 'cubic-bezier(0.4, 0, 0.2, 1)',
} as const;

export const UI_CONFIG = {
  MAX_PLACED_PIECES: 400,
  PIECE_PREVIEW_PADDING: 12,
  GARMENT_VIEWBOX_WIDTH: 320,
  GARMENT_VIEWBOX_HEIGHT: 260,
  PERCENT_SCALE: 100,
  UTIL_DECIMALS: 1,
  STROKE_WIDTH_MM: 2,
  GAP_STROKE_WIDTH_MM: 1.5,
  LASER_STROKE_WIDTH_MM: 3.5,
} as const;

export const KEYBOARD_SHORTCUTS = {
  ROTATE: 'r',
  DELETE: 'Delete',
  BACKSPACE: 'Backspace',
  ESCAPE: 'Escape',
} as const;

export function applyMotionCssVars(root: HTMLElement = document.documentElement): void {
  root.style.setProperty('--dur-fast', `${ANIMATION_CONFIG.TRANSITION_FAST_MS}ms`);
  root.style.setProperty('--dur-base', `${ANIMATION_CONFIG.TRANSITION_BASE_MS}ms`);
  root.style.setProperty('--dur-cut', `${ANIMATION_CONFIG.CUT_DURATION_MS}ms`);
  root.style.setProperty('--dur-assemble', `${ANIMATION_CONFIG.ASSEMBLE_DURATION_MS}ms`);
  root.style.setProperty('--ease-smooth', ANIMATION_CONFIG.EASING_SMOOTH);
}
