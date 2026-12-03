import { useCallback, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react';
import { SHEET_CONFIG } from '../config/constants.ts';
import { I18N, type Locale } from '../config/i18n.ts';
import type { GarmentPreset } from '../data/presets.ts';
import { useFrameScheduler } from '../hooks/useFrameScheduler.ts';
import { boundingBox, transformPlacement, type Rotation } from '../geometry.ts';
import {
  polygonCentroid,
  polygonToSvgPoints,
  snapValue,
  type FriendlyError,
  type PlacedItem,
} from '../utils/layoutState.ts';
import { PlacedPiece } from './PlacedPiece.tsx';

interface FabricCanvasProps {
  preset: GarmentPreset;
  locale: Locale;
  items: readonly PlacedItem[];
  animatedPieceUids: ReadonlySet<string>;
  cutItems: readonly PlacedItem[];
  spaceMessage: string | null;
  selectedUid: string | null;
  errorUids: ReadonlySet<string>;
  isCutting: boolean;
  hasPlacements: boolean;
  submitDisabled: boolean;
  /** The first few violations, already formatted for display. */
  violations: FriendlyError[];
  violationCount: number;
  /** True while the layout is still being validated in the background. */
  isChecking: boolean;
  onReset: () => void;
  onSubmit: () => void;
  onSelect: (uid: string | null) => void;
  onMove: (uid: string, x: number, y: number, phase?: 'start' | 'end') => void;
  onRotate: (uid: string, angle?: number, phase?: 'start' | 'end') => void;
  onDelete: (uid: string, fromMove?: boolean) => void;
  onDropNewPiece: (pieceId: string, point: { x: number; y: number }) => void;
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
/** Beyond this many pieces, decorative strokes are dropped to keep repaints cheap. */
const DENSE_LAYOUT_PIECES = 120;
const WHEEL_ZOOM_SPEED = 0.0012;
const MAX_WHEEL_DELTA = 240;
const clampZoom = (value: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));

export function FabricCanvas({
  preset,
  locale,
  items,
  animatedPieceUids,
  cutItems,
  spaceMessage,
  selectedUid,
  errorUids,
  isCutting,
  hasPlacements,
  submitDisabled,
  violations,
  violationCount,
  isChecking,
  onReset,
  onSubmit,
  onSelect,
  onMove,
  onRotate,
  onDelete,
  onDropNewPiece,
}: FabricCanvasProps) {
  const copy = I18N[locale];
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [showViolations, setShowViolations] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  // Gesture data lives in refs: pointer events arrive far faster than frames,
  // and none of it needs to trigger a render. Only the bits the UI shows are state.
  const [dragView, setDragView] = useState<{ uid: string; outsideSheet: boolean } | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const dragRef = useRef<DragState | null>(null);
  const panDragRef = useRef<PanDragState | null>(null);
  const rotateDragRef = useRef<RotateDragState | null>(null);
  const touchPoints = useRef(new Map<number, TouchPoint>());
  const pinchStart = useRef<PinchState | null>(null);
  const lastPointer = useRef({ x: 0, y: 0 });
  const wheelFactor = useRef(1);

  const pad = SHEET_CONFIG.CANVAS_PADDING_MM;
  const vbW = preset.sheetL + pad * 2;
  const vbH = preset.sheetW + pad * 2;
  const viewW = vbW / zoom;
  const viewH = vbH / zoom;
  const viewX = preset.sheetL / 2 - viewW / 2 + pan.x;
  const viewY = preset.sheetW / 2 - viewH / 2 + pan.y;
  const zoomSliderValue = Math.round(1000 * Math.log(zoom / MIN_ZOOM) / Math.log(MAX_ZOOM / MIN_ZOOM));

  const itemsRef = useRef(items);
  const viewRef = useRef({ zoom, pan, viewW, viewH });
  useLayoutEffect(() => {
    itemsRef.current = items;
    viewRef.current = { zoom, pan, viewW, viewH };
  });

  const clientToSvg = useCallback((clientX: number, clientY: number): { x: number; y: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const mapped = pt.matrixTransform(ctm.inverse());
    return { x: mapped.x, y: mapped.y };
  }, []);

  const pieceMap = useMemo(() => new Map(preset.pieces.map((p) => [p.id, p])), [preset.pieces]);

  // Labels depend only on the items, so compute them in one pass instead of per piece per render.
  const labels = useMemo(() => {
    const result = new Map<string, string>();
    const counts = new Map<string, number>();
    for (const item of items) {
      const key = `${item.kit}\u0000${item.piece}`;
      const ordinal = (counts.get(key) ?? 0) + 1;
      counts.set(key, ordinal);
      const def = pieceMap.get(item.piece);
      result.set(item.uid, def?.displayCode ? `${def.displayCode}${ordinal}` : copy.pieceLabels[item.piece] ?? def?.label ?? item.piece);
    }
    return result;
  }, [copy, items, pieceMap]);

  const enterOrderByUid = useMemo(
    () => new Map([...animatedPieceUids].map((uid, index) => [uid, index])),
    [animatedPieceUids],
  );

  const isPieceCenterOutsideSheet = (item: PlacedItem, x: number, y: number): boolean => {
    const def = pieceMap.get(item.piece);
    if (!def) return false;
    const poly = transformPlacement(def.polygon, item.rot as Rotation, x, y);
    const bbox = boundingBox(poly);
    const cx = (bbox.minX + bbox.maxX) / 2;
    const cy = (bbox.minY + bbox.maxY) / 2;
    return cx < 0 || cx > preset.sheetL || cy < 0 || cy > preset.sheetW;
  };

  /** Applies the newest pointer position once per frame to whichever gesture is active. */
  const frame = useFrameScheduler(() => {
    const { x: clientX, y: clientY } = lastPointer.current;

    if (pinchStart.current && touchPoints.current.size >= 2) {
      const [first, second] = Array.from(touchPoints.current.values());
      const distance = Math.hypot(second.x - first.x, second.y - first.y);
      const start = pinchStart.current;
      if (start.distance > 0) setZoom(clampZoom(start.zoom * distance / start.distance));
      return;
    }

    const panDrag = panDragRef.current;
    if (panDrag) {
      const svg = svgRef.current;
      if (!svg) return;
      // The SVG uses preserveAspectRatio="xMidYMid meet", so its viewBox may
      // be letterboxed inside the canvas. Use the actual shared SVG scale
      // instead of width/height independently or panning becomes inaccurate.
      const bounds = svg.getBoundingClientRect();
      const mmPerPixel = Math.max(viewRef.current.viewW / bounds.width, viewRef.current.viewH / bounds.height);
      if (!Number.isFinite(mmPerPixel) || mmPerPixel <= 0) return;
      const nextX = panDrag.panX - (clientX - panDrag.clientX) * mmPerPixel;
      const nextY = panDrag.panY - (clientY - panDrag.clientY) * mmPerPixel;
      setPan({
        x: Math.max(-preset.sheetL / 2, Math.min(preset.sheetL / 2, nextX)),
        y: Math.max(-preset.sheetW / 2, Math.min(preset.sheetW / 2, nextY)),
      });
      return;
    }

    const rotateDrag = rotateDragRef.current;
    if (rotateDrag) {
      const point = clientToSvg(clientX, clientY);
      const angle = Math.atan2(rotateDrag.centerY - point.y, point.x - rotateDrag.centerX) * 180 / Math.PI;
      let delta = angle - rotateDrag.lastAngle;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      if (Math.abs(delta) > 0.05) onRotate(rotateDrag.uid, delta);
      rotateDrag.lastAngle = angle;
      return;
    }

    const drag = dragRef.current;
    if (!drag) return;
    const item = itemsRef.current.find((i) => i.uid === drag.uid);
    if (!item) return;
    const pt = clientToSvg(clientX, clientY);
    const nextX = snapValue(drag.origX + (pt.x - drag.startSvgX), 1);
    const nextY = snapValue(drag.origY - (pt.y - drag.startSvgY), 1);
    const outsideSheet = isPieceCenterOutsideSheet(item, nextX, nextY);
    if (outsideSheet !== drag.outsideSheet) {
      drag.outsideSheet = outsideSheet;
      setDragView({ uid: drag.uid, outsideSheet });
    }
    onMove(drag.uid, nextX, nextY);
  });

  const zoomFrame = useFrameScheduler(() => {
    const factor = wheelFactor.current;
    wheelFactor.current = 1;
    setZoom(value => clampZoom(value * factor));
  });

  const handleWheel = (event: ReactWheelEvent<SVGSVGElement>) => {
    const unit = event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 400 : 1;
    const delta = Math.max(-MAX_WHEEL_DELTA, Math.min(MAX_WHEEL_DELTA, event.deltaY * unit));
    wheelFactor.current *= Math.exp(-delta * WHEEL_ZOOM_SPEED);
    zoomFrame.schedule();
  };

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
        panDragRef.current = null;
        setIsPanning(false);
        return;
      }
    }
    onSelect(null);
    lastPointer.current = { x: event.clientX, y: event.clientY };
    panDragRef.current = { pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY, panX: pan.x, panY: pan.y };
    setIsPanning(true);
  };

  const handlePiecePointerDown = useCallback((
    e: ReactPointerEvent<SVGGElement>,
    item: PlacedItem,
  ) => {
    e.stopPropagation();
    onSelect(item.uid);
    onMove(item.uid, item.x, item.y, 'start');
    const pt = clientToSvg(e.clientX, e.clientY);
    e.currentTarget.setPointerCapture(e.pointerId);
    lastPointer.current = { x: e.clientX, y: e.clientY };
    dragRef.current = {
      uid: item.uid,
      startSvgX: pt.x,
      startSvgY: pt.y,
      origX: item.x,
      origY: item.y,
      outsideSheet: false,
    };
    setDragView({ uid: item.uid, outsideSheet: false });
  }, [clientToSvg, onMove, onSelect]);

  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.pointerType === 'touch' && touchPoints.current.has(event.pointerId)) {
      touchPoints.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pinchStart.current && touchPoints.current.size >= 2) {
        frame.schedule();
        return;
      }
    }
    const panDrag = panDragRef.current;
    if (panDrag && event.pointerId !== panDrag.pointerId) return;
    if (!panDrag && !rotateDragRef.current && !dragRef.current) return;
    lastPointer.current = { x: event.clientX, y: event.clientY };
    frame.schedule();
  };

  const handlePointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.pointerType === 'touch' && touchPoints.current.has(event.pointerId)) {
      touchPoints.current.delete(event.pointerId);
      if (pinchStart.current) {
        frame.flush();
        pinchStart.current = null;
        const remaining = Array.from(touchPoints.current.entries())[0];
        if (remaining) {
          const [pointerId, point] = remaining;
          lastPointer.current = { x: point.x, y: point.y };
          panDragRef.current = { pointerId, clientX: point.x, clientY: point.y, panX: viewRef.current.pan.x, panY: viewRef.current.pan.y };
          setIsPanning(true);
        } else {
          panDragRef.current = null;
          setIsPanning(false);
        }
        return;
      }
    }
    // Land the last queued position before the gesture ends so nothing is dropped.
    frame.flush();
    if (panDragRef.current) {
      panDragRef.current = null;
      setIsPanning(false);
      return;
    }
    const rotateDrag = rotateDragRef.current;
    if (rotateDrag) {
      onRotate(rotateDrag.uid, 0, 'end');
      rotateDragRef.current = null;
      return;
    }
    const drag = dragRef.current;
    if (!drag) return;
    onMove(drag.uid, drag.origX, drag.origY, 'end');
    if (drag.outsideSheet) {
      onDelete(drag.uid, true);
    }
    dragRef.current = null;
    setDragView(null);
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

  const selectedItem = useMemo(() => items.find((i) => i.uid === selectedUid) ?? null, [items, selectedUid]);

  // The rotate handle is drawn once, on top of everything, for the selected piece only.
  const rotateHandleRadius = Math.max(20, viewW / 80);
  const rotateHandle = useMemo(() => {
    const def = selectedItem ? pieceMap.get(selectedItem.piece) : undefined;
    if (!selectedItem || !def) return null;
    const world = transformPlacement(def.polygon, selectedItem.rot as Rotation, selectedItem.x, selectedItem.y)
      .map(([x, y]) => [x, preset.sheetW - y] as [number, number]);
    const bounds = boundingBox(world);
    const [centerX, centerY] = polygonCentroid(world);
    return { centerX, centerY, bounds };
  }, [pieceMap, preset.sheetW, selectedItem]);

  const dragUid = dragView?.uid ?? null;
  const dragOutside = dragView?.outsideSheet ?? false;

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
              <label>L <input aria-label={copy.sheetLengthInputAria} type="text" value={preset.sheetL} readOnly /></label>
              <span>×</span>
              <label>W <input aria-label={copy.sheetWidthInputAria} type="text" value={preset.sheetW} readOnly /></label>
              <span>mm</span>
            </div>
          </div>
          <div className="canvas-toolbar-actions">
            <div className="header-violations-wrap">
              <button type="button" className={`header-violations ${violationCount ? 'has-violations' : 'is-clear'} ${isChecking ? 'is-checking' : ''}`} aria-expanded={showViolations} aria-busy={isChecking} onClick={() => setShowViolations(open => !open)}>
                <span>{copy.tabs.errors}</span><strong>{violationCount}</strong>
              </button>
              {showViolations && <div className="header-violations-popover">
                <div className="violations-heading"><h3>{copy.errorsTitle}</h3><span>{violationCount}</span></div>
                {violationCount === 0 ? <p className="violations-ok">{hasPlacements ? copy.errorsEmptyValid : copy.errorsEmptyNone}</p> : <ul>{violations.map((error, index) => <li key={`${error.title}-${index}`}><strong>{error.title}</strong><span>{error.detail}</span></li>)}</ul>}
              </div>}
            </div>
            <button type="button" className="btn btn-primary" disabled={submitDisabled} onClick={onSubmit}>{copy.submitBtn}</button>
            <button type="button" className="btn btn-ghost" disabled={!hasPlacements} onClick={onReset}>{copy.resetAll}</button>
          </div>
        </div>
        {selectedItem && (
          <div className="quick-actions">
            <span className="quick-label">
              {labels.get(selectedItem.uid) ?? selectedItem.piece} · {Math.round(selectedItem.rot * 100) / 100}°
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
        <svg
          ref={svgRef}
          viewBox={`${viewX} ${viewY} ${viewW} ${viewH}`}
          className={`fabric-svg ${isPanning ? 'is-panning' : ''} ${items.length > DENSE_LAYOUT_PIECES ? 'is-dense' : ''}`}
          preserveAspectRatio="xMidYMid meet"
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onWheel={handleWheel}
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

          {items.map((item) => {
            const def = pieceMap.get(item.piece);
            if (!def) return null;
            const isDraggingThis = dragUid === item.uid;
            return (
              <PlacedPiece
                key={item.uid}
                item={item}
                def={def}
                sheetW={preset.sheetW}
                gapMm={preset.gapMm}
                label={labels.get(item.uid) ?? item.piece}
                isSelected={item.uid === selectedUid}
                hasError={errorUids.has(item.uid)}
                isDragging={isDraggingThis}
                isPendingDelete={isDraggingThis && dragOutside}
                isCutting={isCutting}
                enterOrder={enterOrderByUid.get(item.uid) ?? -1}
                onPointerDown={handlePiecePointerDown}
              />
            );
          })}

          {selectedItem && rotateHandle && (() => {
            const handleX = (rotateHandle.bounds.minX + rotateHandle.bounds.maxX) / 2;
            const handleY = rotateHandle.bounds.maxY + rotateHandleRadius * 1.8;
            return (
              <g
                className="piece-rotate-handle"
                role="button"
                aria-label={copy.rotateHandleAria}
                onPointerDown={(event) => {
                  event.stopPropagation();
                  const point = clientToSvg(event.clientX, event.clientY);
                  const startAngle = Math.atan2(rotateHandle.centerY - point.y, point.x - rotateHandle.centerX) * 180 / Math.PI;
                  onRotate(selectedItem.uid, 0, 'start');
                  lastPointer.current = { x: event.clientX, y: event.clientY };
                  rotateDragRef.current = { uid: selectedItem.uid, centerX: rotateHandle.centerX, centerY: rotateHandle.centerY, lastAngle: startAngle };
                  svgRef.current?.setPointerCapture(event.pointerId);
                }}
              >
                <circle cx={handleX} cy={handleY} r={rotateHandleRadius} />
                <text x={handleX} y={handleY + 1} textAnchor="middle" dominantBaseline="central" fontSize={rotateHandleRadius * 1.35}>↻</text>
              </g>
            );
          })()}
        </svg>

        {dragOutside && (
          <div className="delete-drop-badge" role="status">
            {copy.dropToDelete}
          </div>
        )}
        {spaceMessage && <div className="fabric-empty-badge" role="alert">{spaceMessage}</div>}
      </div>
    </section>
  );
}
