import { Fragment, useRef, useState, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { LazyMotion, domAnimation, useReducedMotion } from 'motion/react';
import { SHEET_CONFIG, UI_CONFIG } from '../config/constants.ts';
import { I18N, type Locale } from '../config/i18n.ts';
import type { GarmentPreset } from '../data/presets.ts';
import { AnimatedFabricPiece } from './AnimatedFabricPiece.tsx';
import { boundingBox, transformPlacement, type Rotation } from '../geometry.ts';
import {
  polygonCentroid,
  polygonToSvgPoints,
  snapValue,
  splitLabelLines,
  type FriendlyError,
  type PlacedItem,
} from '../utils/layoutState.ts';

interface FabricCanvasProps {
  preset: GarmentPreset;
  locale: Locale;
  items: readonly PlacedItem[];
  animatedPieceUids: ReadonlySet<string>;
  cutItems: readonly PlacedItem[];
  spaceMessage: string | null;
  selectedUid: string | null;
  errorIndices: ReadonlySet<number>;
  isCutting: boolean;
  hasPlacements: boolean;
  submitDisabled: boolean;
  violations: FriendlyError[];
  onReset: () => void;
  onSubmit: () => void;
  onSelect: (uid: string | null) => void;
  onMove: (uid: string, x: number, y: number, phase?: 'start' | 'end') => void;
  onRotate: (uid: string, angle?: number, phase?: 'start' | 'end') => void;
  onDelete: (uid: string, fromMove?: boolean) => void;
  onDropNewPiece: (pieceId: string, point: { x: number; y: number }) => void;
  onResizeSheet: (dimension: 'L' | 'W', value: number) => void;
}

interface DragState {
  uid: string;
  startSvgX: number;
  startSvgY: number;
  origX: number;
  origY: number;
  outsideSheet: boolean;
}

interface PanDragState {
  pointerId: number;
  clientX: number;
  clientY: number;
  panX: number;
  panY: number;
}

interface RotateDragState {
  uid: string;
  centerX: number;
  centerY: number;
  lastAngle: number;
}

interface TouchPoint {
  x: number;
  y: number;
}

interface PinchState {
  distance: number;
  zoom: number;
}

const MIN_ZOOM = 0.001;
const MAX_ZOOM = 10;

export function FabricCanvas({
  preset,
  locale,
  items,
  animatedPieceUids,
  cutItems,
  spaceMessage,
  selectedUid,
  errorIndices,
  isCutting,
  hasPlacements,
  submitDisabled,
  violations,
  onReset,
  onSubmit,
  onSelect,
  onMove,
  onRotate,
  onDelete,
  onDropNewPiece,
  onResizeSheet,
}: FabricCanvasProps) {
  const copy = I18N[locale];
  const reduceMotion = useReducedMotion() ?? false;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [showViolations, setShowViolations] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [panDrag, setPanDrag] = useState<PanDragState | null>(null);
  const [rotateDrag, setRotateDrag] = useState<RotateDragState | null>(null);
  const touchPoints = useRef(new Map<number, TouchPoint>());
  const pinchStart = useRef<PinchState | null>(null);

  const pad = SHEET_CONFIG.CANVAS_PADDING_MM;
  const vbW = preset.sheetL + pad * 2;
  const vbH = preset.sheetW + pad * 2;
  const viewW = vbW / zoom;
  const viewH = vbH / zoom;
  const viewX = preset.sheetL / 2 - viewW / 2 + pan.x;
  const viewY = preset.sheetW / 2 - viewH / 2 + pan.y;
  const zoomSliderValue = Math.round(1000 * Math.log(zoom / MIN_ZOOM) / Math.log(MAX_ZOOM / MIN_ZOOM));

  const clientToSvg = (clientX: number, clientY: number): { x: number; y: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const mapped = pt.matrixTransform(ctm.inverse());
    return { x: mapped.x, y: mapped.y };
  };

  const pieceMap = new Map(preset.pieces.map((p) => [p.id, p]));

  const handleCanvasPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (event.pointerType === 'touch') {
      touchPoints.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touchPoints.current.size >= 2) {
        const [first, second] = Array.from(touchPoints.current.values());
        pinchStart.current = {
          distance: Math.hypot(second.x - first.x, second.y - first.y),
          zoom,
        };
        setPanDrag(null);
        return;
      }
    }
    onSelect(null);
    setPanDrag({ pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY, panX: pan.x, panY: pan.y });
  };
  const pieceInstanceNumbers = new Map<string, number>();
  const countsBySetAndPiece = new Map<string, number>();
  for (const item of items) {
    const key = JSON.stringify([item.kit, item.piece]);
    const ordinal = (countsBySetAndPiece.get(key) ?? 0) + 1;
    countsBySetAndPiece.set(key, ordinal);
    pieceInstanceNumbers.set(item.uid, ordinal);
  }
  const enterOrderByUid = new Map([...animatedPieceUids].map((uid, index) => [uid, index]));

  const isPieceCenterOutsideSheet = (item: PlacedItem, x: number, y: number): boolean => {
    const def = pieceMap.get(item.piece);
    if (!def) return false;
    const poly = transformPlacement(def.polygon, item.rot as Rotation, x, y);
    const bbox = boundingBox(poly);
    const cx = (bbox.minX + bbox.maxX) / 2;
    const cy = (bbox.minY + bbox.maxY) / 2;
    return cx < 0 || cx > preset.sheetL || cy < 0 || cy > preset.sheetW;
  };

  const handlePiecePointerDown = (
    e: ReactPointerEvent<SVGGElement>,
    item: PlacedItem,
  ) => {
    e.stopPropagation();
    onSelect(item.uid);
    onMove(item.uid, item.x, item.y, 'start');
    const pt = clientToSvg(e.clientX, e.clientY);
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({
      uid: item.uid,
      startSvgX: pt.x,
      startSvgY: pt.y,
      origX: item.x,
      origY: item.y,
      outsideSheet: false,
    });
  };

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'touch' && touchPoints.current.has(e.pointerId)) {
      touchPoints.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinchStart.current && touchPoints.current.size >= 2) {
        const [first, second] = Array.from(touchPoints.current.values());
        const distance = Math.hypot(second.x - first.x, second.y - first.y);
        const start = pinchStart.current;
        if (start.distance > 0) {
          setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, start.zoom * distance / start.distance)));
        }
        return;
      }
    }
    if (panDrag) {
      const svg = svgRef.current;
      if (!svg) return;
      // The SVG uses preserveAspectRatio="xMidYMid meet", so its viewBox may
      // be letterboxed inside the canvas. Use the actual shared SVG scale
      // instead of width/height independently or panning becomes inaccurate.
      const bounds = svg.getBoundingClientRect();
      const mmPerPixel = Math.max(viewW / bounds.width, viewH / bounds.height);
      if (!Number.isFinite(mmPerPixel) || mmPerPixel <= 0) return;
      const nextX = panDrag.panX - (e.clientX - panDrag.clientX) * mmPerPixel;
      const nextY = panDrag.panY - (e.clientY - panDrag.clientY) * mmPerPixel;
      setPan({
        x: Math.max(-preset.sheetL / 2, Math.min(preset.sheetL / 2, nextX)),
        y: Math.max(-preset.sheetW / 2, Math.min(preset.sheetW / 2, nextY)),
      });
      return;
    }
    if (rotateDrag) {
      const point = clientToSvg(e.clientX, e.clientY);
      const angle = Math.atan2(rotateDrag.centerY - point.y, point.x - rotateDrag.centerX) * 180 / Math.PI;
      let delta = angle - rotateDrag.lastAngle;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      if (Math.abs(delta) > 0.05) onRotate(rotateDrag.uid, delta);
      setRotateDrag(current => current ? { ...current, lastAngle: angle } : null);
      return;
    }
    if (!drag) return;
    const item = items.find((i) => i.uid === drag.uid);
    if (!item) return;
    const pt = clientToSvg(e.clientX, e.clientY);
    const nextX = snapValue(drag.origX + (pt.x - drag.startSvgX), 1);
    const nextY = snapValue(drag.origY - (pt.y - drag.startSvgY), 1);
    const outsideSheet = isPieceCenterOutsideSheet(item, nextX, nextY);
    setDrag((prev) => (prev ? { ...prev, outsideSheet } : null));
    onMove(drag.uid, nextX, nextY);
  };

  const handlePointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.pointerType === 'touch' && touchPoints.current.has(event.pointerId)) {
      touchPoints.current.delete(event.pointerId);
      if (pinchStart.current) {
        pinchStart.current = null;
        const remaining = Array.from(touchPoints.current.entries())[0];
        if (remaining) {
          const [pointerId, point] = remaining;
          setPanDrag({ pointerId, clientX: point.x, clientY: point.y, panX: pan.x, panY: pan.y });
        } else {
          setPanDrag(null);
        }
        return;
      }
    }
    if (panDrag) {
      setPanDrag(null);
      return;
    }
    if (rotateDrag) {
      onRotate(rotateDrag.uid, 0, 'end');
      setRotateDrag(null);
      return;
    }
    if (!drag) return;
    onMove(drag.uid, drag.origX, drag.origY, 'end');
    if (drag.outsideSheet) {
      onDelete(drag.uid, true);
    }
    setDrag(null);
  };

  const handleDragOver = (e: DragEvent<SVGSVGElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = () => {
    if (isDragOver) setIsDragOver(false);
  };

  const handleDrop = (e: DragEvent<SVGSVGElement>) => {
    setIsDragOver(false);
    e.preventDefault();
    const pieceId =
      e.dataTransfer.getData('application/x-pattern-piece') ||
      e.dataTransfer.getData('text/plain');
    if (!pieceId) return;
    const pt = clientToSvg(e.clientX, e.clientY);
    onDropNewPiece(pieceId, pt);
  };

  const selectedIdx = items.findIndex((i) => i.uid === selectedUid);
  const selectedItem = selectedIdx >= 0 ? items[selectedIdx] : null;

  return (
    <section className="panel canvas-panel">
      <div className="canvas-toolbar">
        <div className="canvas-hint">{copy.canvasHint}</div>
        <div className="canvas-toolbar-row">
          <div className="canvas-view-controls">
            <div className="canvas-zoom-controls" aria-label={copy.zoomGroupLabel}>
              <button type="button" aria-label={copy.centerSheet} title={copy.centerSheet} onClick={() => setPan({ x: 0, y: 0 })}>⌖</button>
              <button type="button" aria-label={copy.zoomOut} onClick={() => setZoom(value => Math.max(MIN_ZOOM, value / 1.25))}>−</button>
              <input aria-label={copy.zoomValue} type="range" min="0" max="1000" step="1" value={zoomSliderValue} onChange={e => setZoom(MIN_ZOOM * (MAX_ZOOM / MIN_ZOOM) ** (Number(e.target.value) / 1000))} />
              <button type="button" aria-label={copy.zoomIn} onClick={() => setZoom(value => Math.min(MAX_ZOOM, value * 1.25))}>＋</button>
              <span>{Math.round(zoom * 100).toLocaleString()}%</span>
            </div>
            <div className="canvas-size-controls" aria-label={copy.sheetSizeAria}>
              <label>L <input aria-label={copy.sheetLengthInputAria} type="number" min="1" value={preset.sheetL} onChange={(e) => onResizeSheet('L', Number(e.target.value))} /></label>
              <span>×</span>
              <label>W <input aria-label={copy.sheetWidthInputAria} type="number" min="1" value={preset.sheetW} onChange={(e) => onResizeSheet('W', Number(e.target.value))} /></label>
              <span>mm</span>
            </div>
          </div>
          <div className="canvas-toolbar-actions">
            <div className="header-violations-wrap">
              <button type="button" className={`header-violations ${violations.length ? 'has-violations' : 'is-clear'}`} aria-expanded={showViolations} onClick={() => setShowViolations(open => !open)}>
                <span>{copy.tabs.errors}</span><strong>{violations.length}</strong>
              </button>
              {showViolations && <div className="header-violations-popover">
                <div className="violations-heading"><h3>{copy.errorsTitle}</h3><span>{violations.length}</span></div>
                {violations.length === 0 ? <p className="violations-ok">{hasPlacements ? copy.errorsEmptyValid : copy.errorsEmptyNone}</p> : <ul>{violations.slice(0, 6).map((error, index) => <li key={`${error.title}-${index}`}><strong>{error.title}</strong><span>{error.detail}</span></li>)}</ul>}
              </div>}
            </div>
            <button type="button" className="btn btn-primary" disabled={submitDisabled} onClick={onSubmit}>{copy.submitBtn}</button>
            <button type="button" className="btn btn-ghost" disabled={!hasPlacements} onClick={onReset}>{copy.resetAll}</button>
          </div>
        </div>
        {selectedItem && (
          <div className="quick-actions">
            <span className="quick-label">
              {pieceMap.get(selectedItem.piece)?.displayCode
                ? `${pieceMap.get(selectedItem.piece)!.displayCode}${pieceInstanceNumbers.get(selectedItem.uid)}`
                : copy.pieceLabels[selectedItem.piece] ?? selectedItem.piece} · {selectedItem.rot}°
            </span>
            <button
              type="button"
              className="btn-quick btn-quick-danger"
              onClick={() => onDelete(selectedItem.uid)}
            >
              {copy.deleteBtn}
            </button>
          </div>
        )}
      </div>

      <div className={`canvas-stage ${isDragOver ? 'is-drag-over' : ''}`}>
        <LazyMotion features={domAnimation}>
        <svg
          ref={svgRef}
          viewBox={`${viewX} ${viewY} ${viewW} ${viewH}`}
          className={`fabric-svg ${panDrag ? 'is-panning' : ''}`}
          preserveAspectRatio="xMidYMid meet"
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={(event) => {
            if (panDrag && event.pointerId !== panDrag.pointerId) return;
            handlePointerMove(event);
          }}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onWheel={(event) => { setZoom(value => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value * (event.deltaY < 0 ? 1.1 : .9)))); }}
        >
          <rect
            x={0}
            y={0}
            width={preset.sheetL}
            height={preset.sheetW}
            fill="#000"
            pointerEvents="none"
          />

          <rect
            x={0}
            y={0}
            width={preset.sheetL}
            height={preset.sheetW}
            className="sheet-border"
          />
          <text x={preset.sheetL / 2} y={-8} textAnchor="middle" className="dim-label">
            {copy.sheetLengthLabel} = {preset.sheetL} mm
          </text>
          <text
            x={-10}
            y={preset.sheetW / 2}
            textAnchor="middle"
            transform={`rotate(-90, -10, ${preset.sheetW / 2})`}
            className="dim-label"
          >
            {copy.sheetWidthLabel} = {preset.sheetW} mm
          </text>

          {cutItems.map((item) => {
            const def = pieceMap.get(item.piece);
            if (!def) return null;
            const polygon = transformPlacement(def.polygon, item.rot as Rotation, item.x, item.y)
              .map(([x, y]) => [x, preset.sheetW - y] as [number, number]);
            return (
              <polygon
                key={`cut-${item.uid}`}
                points={polygonToSvgPoints(polygon)}
                className="cut-piece-mark"
                pointerEvents="none"
              />
            );
          })}

            {items.map((item, idx) => {
            const def = pieceMap.get(item.piece);
            if (!def) return null;
            const modelPoly = transformPlacement(def.polygon, item.rot as Rotation, item.x, item.y);
            const worldPoly = modelPoly.map(([x, y]) => [x, preset.sheetW - y] as [number, number]);
            const pts = polygonToSvgPoints(worldPoly);
            const [cx, cy] = polygonCentroid(worldPoly);
            const isSelected = item.uid === selectedUid;
            const hasError = errorIndices.has(idx);
            const isDraggingThis = drag?.uid === item.uid;
            const isPendingDelete = isDraggingThis && drag.outsideSheet;
            const pieceLabel = def.displayCode
              ? `${def.displayCode}${pieceInstanceNumbers.get(item.uid)}`
              : copy.pieceLabels[def.id] ?? def.label;
            const lines = splitLabelLines(pieceLabel);
            const lineStep = 18;
            const firstDy = lines.length > 1 ? -lineStep * 0.45 : 0;

            const bounds = boundingBox(worldPoly);
            const [rotateCenterX, rotateCenterY] = polygonCentroid(worldPoly);
            const rotateHandleRadius = Math.max(20, viewW / 80);
            const rotateHandleX = (bounds.minX + bounds.maxX) / 2;
            const rotateHandleY = bounds.maxY + rotateHandleRadius * 1.8;

            return (
              <Fragment key={item.uid}>
              <AnimatedFabricPiece
                className={`placed-piece ${isSelected ? 'is-selected' : ''} ${
                  hasError ? 'is-error' : ''
                } ${isDraggingThis ? 'is-dragging' : ''} ${
                  isPendingDelete ? 'is-pending-delete' : ''
                }`}
                isDragging={Boolean(isDraggingThis)}
                isPendingDelete={Boolean(isPendingDelete)}
                isEntering={enterOrderByUid.has(item.uid)}
                enterOrder={enterOrderByUid.get(item.uid) ?? 0}
                reduceMotion={reduceMotion}
                onPointerDown={(e) => handlePiecePointerDown(e, item)}
              >
                <polygon
                  points={pts}
                  className="piece-kerf-ring"
                  strokeWidth={preset.gapMm * 2 + UI_CONFIG.GAP_STROKE_WIDTH_MM}
                />
                <polygon
                  points={pts}
                  fill={def.color}
                  className="piece-body"
                  strokeWidth={UI_CONFIG.STROKE_WIDTH_MM}
                />
                {isCutting && (
                  <polygon
                    points={pts}
                    pathLength={100}
                    className="piece-cut-laser"
                    strokeWidth={UI_CONFIG.LASER_STROKE_WIDTH_MM}
                  />
                )}
                <text
                  x={cx}
                  y={cy}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="piece-label"
                >
                  {lines.map((line, lIdx) => (
                    <tspan
                      key={lIdx}
                      x={cx}
                      dy={lIdx === 0 ? firstDy : lineStep}
                    >
                      {line}
                    </tspan>
                  ))}
                </text>
              </AnimatedFabricPiece>
              {isSelected && <g
                key={`rotate-${item.uid}`}
                className="piece-rotate-handle"
                role="button"
                aria-label={copy.rotateHandleAria}
                onPointerDown={(event) => {
                  event.stopPropagation();
                  const point = clientToSvg(event.clientX, event.clientY);
                  const startAngle = Math.atan2(rotateCenterY - point.y, point.x - rotateCenterX) * 180 / Math.PI;
                  onRotate(item.uid, 0, 'start');
                  setRotateDrag({ uid: item.uid, centerX: rotateCenterX, centerY: rotateCenterY, lastAngle: startAngle });
                  svgRef.current?.setPointerCapture(event.pointerId);
                }}
              >
                <circle cx={rotateHandleX} cy={rotateHandleY} r={rotateHandleRadius} />
                <text x={rotateHandleX} y={rotateHandleY + 1} textAnchor="middle" dominantBaseline="central" fontSize={rotateHandleRadius * 1.35}>↻</text>
              </g>}
              </Fragment>
            );
          })}
        </svg>
        </LazyMotion>

        {drag?.outsideSheet && (
          <div className="delete-drop-badge" role="status">
            {copy.dropToDelete}
          </div>
        )}
        {spaceMessage && <div className="fabric-empty-badge" role="alert">{spaceMessage}</div>}
      </div>
    </section>
  );
}
