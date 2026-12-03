import { memo, useMemo, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { UI_CONFIG } from '../config/constants.ts';
import type { GarmentPreset } from '../data/presets.ts';
import { transformPlacement, type Rotation } from '../geometry.ts';
import {
  polygonCentroid,
  polygonToSvgPoints,
  splitLabelLines,
  type PlacedItem,
} from '../utils/layoutState.ts';

type PieceDefinition = GarmentPreset['pieces'][number];

interface PlacedPieceProps {
  item: PlacedItem;
  def: PieceDefinition;
  sheetW: number;
  gapMm: number;
  label: string;
  isSelected: boolean;
  hasError: boolean;
  isDragging: boolean;
  isPendingDelete: boolean;
  isCutting: boolean;
  /** Stagger index while the piece is entering, otherwise -1. Only read when the piece mounts. */
  enterOrder: number;
  onPointerDown: (event: ReactPointerEvent<SVGGElement>, item: PlacedItem) => void;
}

const LABEL_LINE_STEP = 18;
const MAX_ENTER_STAGGER = 12;

/**
 * One cut piece. It is memoised on primitive props and the (stable) item
 * object, so moving or selecting a single piece re-renders only that piece
 * instead of every piece on the sheet.
 */
export const PlacedPiece = memo(function PlacedPiece({
  item,
  def,
  sheetW,
  gapMm,
  label,
  isSelected,
  hasError,
  isDragging,
  isPendingDelete,
  isCutting,
  enterOrder,
  onPointerDown,
}: PlacedPieceProps) {
  const geometry = useMemo(() => {
    const world = transformPlacement(def.polygon, item.rot as Rotation, item.x, item.y)
      .map(([x, y]) => [x, sheetW - y] as [number, number]);
    const [cx, cy] = polygonCentroid(world);
    return { points: polygonToSvgPoints(world), cx, cy };
  }, [def.polygon, item.rot, item.x, item.y, sheetW]);

  const lines = useMemo(() => splitLabelLines(label), [label]);
  const firstDy = lines.length > 1 ? -LABEL_LINE_STEP * 0.45 : 0;

  // The entrance animation belongs to the moment the piece mounts; later
  // prop changes must neither restart nor cancel it.
  const entering = useRef(enterOrder >= 0 ? Math.min(enterOrder, MAX_ENTER_STAGGER) : -1).current;
  const className = [
    'placed-piece',
    entering >= 0 && 'piece-enter',
    isSelected && 'is-selected',
    hasError && 'is-error',
    isDragging && 'is-dragging',
    isPendingDelete && 'is-pending-delete',
  ].filter(Boolean).join(' ');
  const style = entering >= 0 ? ({ '--enter-index': entering } as CSSProperties) : undefined;

  return (
    <g className={className} style={style} onPointerDown={(event) => onPointerDown(event, item)}>
      {isDragging && <polygon points={geometry.points} className="piece-drag-shadow" />}
      <polygon
        points={geometry.points}
        className="piece-kerf-ring"
        strokeWidth={gapMm * 2 + UI_CONFIG.GAP_STROKE_WIDTH_MM}
      />
      <polygon
        points={geometry.points}
        fill={def.color}
        className="piece-body"
        strokeWidth={UI_CONFIG.STROKE_WIDTH_MM}
      />
      {isCutting && (
        <polygon
          points={geometry.points}
          pathLength={100}
          className="piece-cut-laser"
          strokeWidth={UI_CONFIG.LASER_STROKE_WIDTH_MM}
        />
      )}
      <text x={geometry.cx} y={geometry.cy} textAnchor="middle" dominantBaseline="central" className="piece-label">
        {lines.map((line, index) => (
          <tspan key={index} x={geometry.cx} dy={index === 0 ? firstDy : LABEL_LINE_STEP}>{line}</tspan>
        ))}
      </text>
    </g>
  );
});
