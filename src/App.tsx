import { lazy, Suspense, startTransition, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FabricCanvas } from './components/FabricCanvas.tsx';
import { type AnimationPhase } from './components/GarmentAssembly.tsx';
import { HeaderBar } from './components/HeaderBar.tsx';
import { OverlaySkeleton } from './components/OverlaySkeleton.tsx';
import { KEYBOARD_SHORTCUTS, UI_CONFIG } from './config/constants.ts';
import { I18N, type Locale } from './config/i18n.ts';
import {
  GARMENT_PRESETS,
  presetToProblem,
  type GarmentPreset,
} from './data/presets.ts';
import { INPUT_SAMPLES } from './data/samples.ts';
import { transformPlacement } from './geometry.ts';
import { useFrameScheduler } from './hooks/useFrameScheduler.ts';
import { useLayoutAnalysis } from './hooks/useLayoutAnalysis.ts';
import { GUIDE_SEEN_KEY, RULES_SEEN_KEY, loadInteractiveGuide, loadRulesSlideshow } from './overlays.ts';
import type { AnalysisSource } from './utils/layoutAnalysis.ts';
import {
  createPlacedItem,
  findAvailablePlacement,
  formatFriendlyError,
  type PlacedItem,
} from './utils/layoutState.ts';
import { buildOutputJson, cleanCoordinate } from './utils/outputJson.ts';

const RulesSlideshow = lazy(loadRulesSlideshow);
const InteractiveGuide = lazy(loadInteractiveGuide);

const ENTER_ANIMATION_LIMIT = 60;

export function App() {
  const [inputJson, setInputJson] = useState(SAMPLES[0].json);
  const inputTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const outputFileRef = useRef<HTMLInputElement | null>(null);
  const outputPreRef = useRef<HTMLPreElement | null>(null);
  const [sampleName, setSampleName] = useState(SAMPLES[0].name);
  const [activeSourceId, setActiveSourceId] = useState(SAMPLES[0].name);
  const [sourcePresets, setSourcePresets] = useState<Record<string, GarmentPreset>>(() => ({
    [SAMPLES[0].name]: namespacePreset(parseJsonPreset(SAMPLES[0].json), SAMPLES[0].name),
  }));
  const [inputError, setInputError] = useState<string | null>(null);
  const [locale, setLocale] = useState<Locale>('vi');
  const [isRulesOpen, setIsRulesOpen] = useState(() => {
    try { return localStorage.getItem(RULES_SEEN_KEY) !== '1'; }
    catch { return true; }
  });
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [guideAutoPending, setGuideAutoPending] = useState(() => {
    try { return localStorage.getItem(GUIDE_SEEN_KEY) !== '1'; }
    catch { return true; }
  });
  const [items, setItems] = useState<PlacedItem[]>([]);
  const [animatedPieceUids, setAnimatedPieceUids] = useState<ReadonlySet<string>>(() => new Set());
  const [cutItems] = useState<PlacedItem[]>([]);
  const [spaceMessage, setSpaceMessage] = useState<string | null>(null);
  const [outputImportError, setOutputImportError] = useState<string | null>(null);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [animationPhase, setAnimationPhase] = useState<AnimationPhase>('idle');
  const [submittedStats, setSubmittedStats] = useState<null | { sets: number; pieces: number; wastePercent: number; wasteArea: number; fabricArea: number; elapsedSeconds: number; valid: boolean }>(null);
  const [isResultsOpen, setIsResultsOpen] = useState(false);
  const [submitRequestedAt, setSubmitRequestedAt] = useState<number | null>(null);

  const itemsRef = useRef(items);
  const historyRef = useRef<{ past: PlacedItem[][]; future: PlacedItem[][] }>({ past: [], future: [] });
  const moveHistoryRef = useRef({ active: false, recorded: false });
  const rotateHistoryRef = useRef({ active: false, recorded: false });
  useLayoutEffect(() => { itemsRef.current = items; }, [items]);
  const uidCounterRef = useRef(1);
  const setIdCounterRef = useRef(1);
  const timersRef = useRef<number[]>([]);
  const layoutStartedAtRef = useRef<number | null>(null);
  const lastOutputTargetRef = useRef('');
  const pendingSetsRef = useRef(0);

  const closeRules = useCallback(() => {
    try { localStorage.setItem(RULES_SEEN_KEY, '1'); } catch {}
    setIsRulesOpen(false);
  }, []);

  useEffect(() => {
    if (!isRulesOpen && guideAutoPending) {
      setGuideAutoPending(false);
      setIsGuideOpen(true);
    }
  }, [isRulesOpen, guideAutoPending]);

  const closeGuide = useCallback(() => {
    try { localStorage.setItem(GUIDE_SEEN_KEY, '1'); } catch {}
    setIsGuideOpen(false);
  }, []);

  const rememberItems = useCallback(() => {
    const past = historyRef.current.past;
    past.push([...itemsRef.current]);
    if (past.length > 100) past.shift();
    historyRef.current.future = [];
  }, []);

  const restoreItems = useCallback((direction: 'undo' | 'redo') => {
    const history = historyRef.current;
    const source = direction === 'undo' ? history.past : history.future;
    const target = source.pop();
    if (!target) return;
    const destination = direction === 'undo' ? history.future : history.past;
    destination.push([...itemsRef.current]);
    itemsRef.current = target;
    setItems(target);
    layoutStartedAtRef.current = target.length ? layoutStartedAtRef.current ?? performance.now() : null;
    setSelectedUid(current => current && target.some(item => item.uid === current) ? current : target.at(-1)?.uid ?? null);
    setSpaceMessage(null);
    setSubmittedStats(null);
    setAnimationPhase('idle');
  }, []);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  useEffect(() => {
    document.title = I18N[locale].pageTitle;
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    if (!inputError) return;
    try {
      parseJsonPreset(inputJson, locale);
      setInputError(null);
    } catch (error) {
      setInputError(error instanceof SyntaxError ? I18N[locale].inputJsonError : error instanceof Error ? error.message : I18N[locale].inputJsonError);
    }
  }, [inputError, inputJson, locale]);

  const activePreset = sourcePresets[activeSourceId] ?? Object.values(sourcePresets)[0];
  const preset = useMemo(() => mergePresets(Object.values(sourcePresets), activePreset), [sourcePresets, activePreset]);
  const problem = useMemo(() => presetToProblem(preset), [preset]);
  const analysisSources = useMemo<AnalysisSource[]>(
    () => Object.values(sourcePresets).map(source => ({
      name: source.name,
      pieces: source.pieces.map(piece => ({ id: piece.id, count: piece.count })),
    })),
    [sourcePresets],
  );

  // Validation runs in a background worker; the canvas never waits for it.
  const analysis = useLayoutAnalysis(problem, analysisSources, items, cutItems);
  const checkResult = analysis.result;
  const friendlyErrors = useMemo(
    () => checkResult.firstErrors.map(error => formatFriendlyError(error, preset, analysis.items, locale)),
    [analysis.items, checkResult.firstErrors, locale, preset],
  );

  // The JSON preview is the largest text on the page. Build it from a deferred
  // copy of the layout so React can render pieces first and fill it in after.
  const deferredItems = useDeferredValue(items);
  const isOutputStale = deferredItems !== items;
  const outputBuild = useMemo(() => buildOutputJson(preset, deferredItems), [preset, deferredItems]);

  const applyJson = (source: string, sourceId = activeSourceId) => {
    setInputJson(source);
    try {
      const parsed = namespacePreset(parseJsonPreset(source, locale), sourceId);
      setInputError(null);
      setSelectedUid(null); setSpaceMessage(null); setSubmittedStats(null);
      // Re-laying out a large sheet is not urgent; keep typing responsive.
      startTransition(() => setSourcePresets(current => ({ ...current, [sourceId]: parsed })));
    } catch (error) {
      setInputError(error instanceof SyntaxError ? I18N[locale].inputJsonError : error instanceof Error ? error.message : I18N[locale].inputJsonError);
    }
  };

  const importOutputJson = async (file: File) => {
    const copy = I18N[locale];
    try {
      let data: unknown;
      try { data = JSON.parse(await file.text()); }
      catch { throw new Error(copy.outputImportInvalid); }
      if (!data || typeof data !== 'object' || !Array.isArray((data as { placements?: unknown }).placements)) {
        throw new Error(copy.outputImportInvalid);
      }
      const importedPlacements = (data as { placements: unknown[] }).placements;
      if (importedPlacements.length > UI_CONFIG.MAX_PLACED_PIECES) {
        throw new Error(copy.pieceLimitReached(UI_CONFIG.MAX_PLACED_PIECES));
      }
      const imported = importedPlacements.map((value, index): PlacedItem => {
        if (!value || typeof value !== 'object') throw new Error(copy.outputImportInvalid);
        const placement = value as Record<string, unknown>;
        const piece = resolveOutputPiece(preset, placement.piece_ref, placement.piece_id);
        if (!piece) throw new Error(copy.outputImportUnknownPiece(String(placement.piece_id ?? '')));
        const transform = parseOutputTransform(piece, placement);
        if (!Number.isInteger(placement.set_id) || (placement.set_id as number) < 0 || !transform) {
          throw new Error(copy.outputImportInvalid);
        }
        return {
          uid: `piece-${uidCounterRef.current++}-${index}`,
          piece: piece.id,
          kit: placement.set_id as number,
          rot: transform.rotation,
          x: transform.x,
          y: transform.y,
        };
      });

      rememberItems();
      setItems(imported);
      setSelectedUid(imported.at(-1)?.uid ?? null);
      setIdCounterRef.current = Math.max(1, ...imported.map(item => item.kit + 1));
      layoutStartedAtRef.current = imported.length ? performance.now() : null;
      setOutputImportError(null);
      setSpaceMessage(null);
      setSubmittedStats(null);
      setAnimationPhase('idle');
      setIsResultsOpen(false);
    } catch (error) {
      setOutputImportError(error instanceof Error ? error.message : copy.outputImportInvalid);
    }
  };

  // Scroll the JSON preview to the selected piece once the preview has caught up.
  useEffect(() => {
    if (!selectedUid) { lastOutputTargetRef.current = ''; return; }
    if (lastOutputTargetRef.current === selectedUid) return;
    const outputLine = outputBuild.pieceIdLineByUid.get(selectedUid);
    if (outputLine === undefined) return;
    lastOutputTargetRef.current = selectedUid;
    const output = outputPreRef.current;
    if (output) {
      const outputLineHeight = Number.parseFloat(getComputedStyle(output).lineHeight) || 22;
      output.scrollTop = (outputLine - 0.5) * outputLineHeight - output.clientHeight / 2;
    }
  }, [outputBuild, selectedUid]);

  // Add-set clicks are cheap counters; the work happens once per frame, so
  // hammering the button costs one layout and one render per frame at most.
  const latestRef = useRef({ preset, sourcePresets, activeSourceId, locale, cutItems });
  useLayoutEffect(() => { latestRef.current = { preset, sourcePresets, activeSourceId, locale, cutItems }; });

  const addSets = useFrameScheduler(() => {
    const requested = pendingSetsRef.current;
    pendingSetsRef.current = 0;
    if (requested === 0) return;
    const { preset: currentPreset, sourcePresets: currentSources, activeSourceId: currentSourceId, locale: currentLocale, cutItems: currentCutItems } = latestRef.current;
    const currentItems = itemsRef.current;
    const activePieces = currentSources[currentSourceId]?.pieces ?? [];
    const requiredCount = activePieces.reduce((total, piece) => total + piece.count, 0);

    const occupied: PlacedItem[] = [...currentCutItems, ...currentItems];
    const additions: PlacedItem[] = [];
    let hitLimit = false;
    for (let requestIndex = 0; requestIndex < requested; requestIndex++) {
      if (currentItems.length + additions.length + requiredCount > UI_CONFIG.MAX_PLACED_PIECES) {
        hitLimit = true;
        break;
      }
      const setId = setIdCounterRef.current;
      let placedAny = false;
      for (const piece of activePieces) {
        for (let copyIndex = 0; copyIndex < piece.count; copyIndex++) {
          const uid = `piece-${uidCounterRef.current++}`;
          const placed = createPlacedItem(currentPreset, piece.id, occupied, uid);
          if (!placed) continue;
          const inSet = { ...placed, kit: setId };
          additions.push(inSet);
          occupied.push(inSet);
          placedAny = true;
        }
      }
      if (placedAny) setIdCounterRef.current++;
    }

    if (additions.length) {
      rememberItems();
      const nextItems = [...currentItems, ...additions];
      itemsRef.current = nextItems;
      layoutStartedAtRef.current ??= performance.now();
      setSubmittedStats(null);
      setSpaceMessage(null);
      setItems(nextItems);
      setSelectedUid(additions.at(-1)!.uid);
      // Past a point the entrance animation is noise, so only the first pieces animate.
      const enteringUids = new Set(additions.slice(0, ENTER_ANIMATION_LIMIT).map(item => item.uid));
      setAnimatedPieceUids(enteringUids);
      const timer = window.setTimeout(() => {
        setAnimatedPieceUids(current => current === enteringUids ? new Set() : current);
      }, 1700);
      timersRef.current.push(timer);
    }
    if (hitLimit) setSpaceMessage(I18N[currentLocale].pieceLimitReached(UI_CONFIG.MAX_PLACED_PIECES));
  });

  const handleAddSet = () => {
    pendingSetsRef.current++;
    addSets.schedule();
  };

  // Submitting waits for the background validation of the newest layout, so the
  // reported numbers always describe exactly what is on the sheet.
  const submitLayout = () => setSubmitRequestedAt(performance.now());
  useEffect(() => {
    if (submitRequestedAt === null || analysis.pending) return;
    const sheetArea = preset.sheetL * preset.sheetW;
    setSubmittedStats({
      sets: checkResult.n,
      pieces: items.length,
      wastePercent: sheetArea > 0 ? (checkResult.WA / sheetArea) * 100 : 0,
      wasteArea: checkResult.WA,
      fabricArea: sheetArea,
      elapsedSeconds: layoutStartedAtRef.current === null ? 0 : Math.max(0, (submitRequestedAt - layoutStartedAtRef.current) / 1000),
      valid: checkResult.valid,
    });
    setIsResultsOpen(true);
    setSubmitRequestedAt(null);
  }, [analysis.pending, checkResult, items.length, preset.sheetL, preset.sheetW, submitRequestedAt]);

  const handleAddPiece = useCallback(
    (pieceId: string, dropPoint?: { x: number; y: number }) => {
      if (itemsRef.current.length >= UI_CONFIG.MAX_PLACED_PIECES) {
        setSpaceMessage(I18N[locale].pieceLimitReached(UI_CONFIG.MAX_PLACED_PIECES));
        return;
      }
      const uid = `piece-${uidCounterRef.current++}`;
      const occupied = [...cutItems, ...itemsRef.current];
      const autoPlacement = dropPoint
        ? null
        : findAvailablePlacement(preset, pieceId, occupied, uid);
      const created = dropPoint
        ? createPlacedItem(preset, pieceId, occupied, uid, dropPoint, 1)
        : autoPlacement ?? createPlacedItem(preset, pieceId, occupied, uid);
      if (!created) return;
      rememberItems();
      const nextItems = [...itemsRef.current, created];
      itemsRef.current = nextItems;
      layoutStartedAtRef.current ??= performance.now();
      setSubmittedStats(null);
      setItems(nextItems);
      setSpaceMessage(null);
      setSelectedUid(uid);
      setAnimationPhase('idle');
    },
    [cutItems, locale, preset, rememberItems],
  );

  const handleMove = useCallback((uid: string, x: number, y: number, phase?: 'start' | 'end') => {
    if (phase === 'start') { moveHistoryRef.current = { active: true, recorded: false }; return; }
    if (phase === 'end') { moveHistoryRef.current.active = false; return; }
    const moving = itemsRef.current.find(item => item.uid === uid);
    if (!moving || (moving.x === x && moving.y === y)) return;
    if (!moveHistoryRef.current.active || !moveHistoryRef.current.recorded) {
      rememberItems();
      moveHistoryRef.current.recorded = true;
    }
    setSubmittedStats(null);
    setSpaceMessage(null);
    setItems((prev) => prev.map((item) => (item.uid === uid ? { ...item, x, y } : item)));
  }, [rememberItems]);

  const handleRotate = useCallback((uid: string, angle = 15, phase?: 'start' | 'end') => {
    if (phase === 'start') { rotateHistoryRef.current = { active: true, recorded: false }; return; }
    if (phase === 'end') { rotateHistoryRef.current.active = false; return; }
    if (!rotateHistoryRef.current.active || !rotateHistoryRef.current.recorded) {
      rememberItems();
      rotateHistoryRef.current.recorded = true;
    }
    setSubmittedStats(null);
    setSpaceMessage(null);
    setItems((prev) => prev.map((item) => {
      if (item.uid !== uid) return item;
      const nextRot = ((item.rot + angle) % 360 + 360) % 360;
      return { ...item, rot: nextRot };
    }));
  }, [rememberItems]);

  const handleDelete = useCallback((uid: string, fromMove = false) => {
    if (!itemsRef.current.some(item => item.uid === uid)) return;
    if (!fromMove) rememberItems();
    setSubmittedStats(null);
    setItems((prev) => prev.filter((item) => item.uid !== uid));
    setSelectedUid((prev) => (prev === uid ? null : prev));
    setAnimationPhase('idle');
  }, [rememberItems]);

  const handleReset = useCallback(() => {
    if (itemsRef.current.length) rememberItems();
    clearTimers();
    setItems([]);
    setSpaceMessage(null);
    setSelectedUid(null);
    setAnimationPhase('idle');
    setSubmittedStats(null);
    layoutStartedAtRef.current = null;
  }, [clearTimers, rememberItems]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;

      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const key = e.key.toLowerCase();
        if (key === 'z') {
          e.preventDefault();
          restoreItems(e.shiftKey ? 'redo' : 'undo');
          return;
        }
        if (key === 'y') {
          e.preventDefault();
          restoreItems('redo');
          return;
        }
      }
      if (!selectedUid) return;

      if (e.key.toLowerCase() === KEYBOARD_SHORTCUTS.ROTATE) {
        e.preventDefault();
        handleRotate(selectedUid);
      } else if (
        e.key === KEYBOARD_SHORTCUTS.DELETE ||
        e.key === KEYBOARD_SHORTCUTS.BACKSPACE
      ) {
        e.preventDefault();
        handleDelete(selectedUid);
      } else if (e.key === KEYBOARD_SHORTCUTS.ESCAPE) {
        setSelectedUid(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedUid, handleRotate, handleDelete, restoreItems]);

  return (
    <div className="app-shell">
      <HeaderBar
        locale={locale}
        onSelectLocale={setLocale}
        onOpenRules={() => setIsRulesOpen(true)}
        onOpenGuide={() => setIsGuideOpen(true)}
      />

      <main className="workspace-grid">
        <aside className="panel input-panel">
          <div className="panel-header"><h2 className="panel-title">{I18N[locale].inputTitle}</h2><span className="panel-badge">{preset.pieces.length} {I18N[locale].paletteTypesUnit}</span></div>
          <label className="panel-hint" htmlFor="sample-select">{I18N[locale].sampleHint.replace('{count}', String(SAMPLES.length))}</label>
          <select id="sample-select" className="sample-select" value={sampleName} onChange={(e) => { const sample = SAMPLES.find(s => s.name === e.target.value)!; setSampleName(sample.name); setActiveSourceId(sample.name); applyJson(sample.json, sample.name); }}>
            {SAMPLES.map(sample => <option key={sample.name}>{sample.name}</option>)}
          </select>
          <label className="file-input-label">{I18N[locale].uploadJson}<input type="file" accept="application/json,.json" aria-label={I18N[locale].uploadJson} onChange={async (e) => { const file=e.target.files?.[0]; if(file){setSampleName(file.name); setActiveSourceId(file.name); const raw=await file.text(); let normalized=raw; try { normalized=formatAliasedJson(raw); } catch {} applyJson(normalized, file.name);} }} /></label>
          <textarea ref={inputTextareaRef} className="input-json-editor" aria-label={I18N[locale].inputAria} spellCheck={false} value={inputJson} onChange={(e) => applyJson(e.target.value)} />
          {inputError && <p className="json-error" role="alert">{inputError}</p>}
          <button className="btn btn-primary add-set-button" disabled={Boolean(inputError) || items.length >= UI_CONFIG.MAX_PLACED_PIECES} onClick={handleAddSet}>{I18N[locale].addSet}</button>
        </aside>

        <FabricCanvas
          preset={preset}
          locale={locale}
          items={items}
          animatedPieceUids={animatedPieceUids}
          cutItems={cutItems}
          spaceMessage={spaceMessage}
          selectedUid={selectedUid}
          errorUids={analysis.errorUids}
          isCutting={animationPhase === 'cutting'}
          hasPlacements={items.length > 0}
          submitDisabled={Boolean(inputError)}
          violations={friendlyErrors}
          violationCount={checkResult.errorCount}
          isChecking={analysis.pending}
          onReset={handleReset}
          onSubmit={submitLayout}
          onSelect={setSelectedUid}
          onMove={handleMove}
          onRotate={handleRotate}
          onDelete={handleDelete}
          onDropNewPiece={(pieceId, pt) => handleAddPiece(pieceId, pt)}
        />

        <div className="layout-summary panel">
          <div className="panel-header">
            <h2 className="panel-title">{I18N[locale].outputTitle}</h2>
            <div className="output-actions">
              <input ref={outputFileRef} type="file" accept="application/json,.json" hidden onChange={event => { const file = event.target.files?.[0]; if (file) void importOutputJson(file); event.target.value = ''; }} />
              <button className="btn btn-ghost" onClick={() => outputFileRef.current?.click()}>{I18N[locale].importOutputBtn}</button>
              <button className="btn btn-ghost" onClick={() => downloadJson(buildOutputJson(preset, itemsRef.current).json)}>{I18N[locale].downloadBtn}</button>
            </div>
          </div>
          <p className="panel-hint">{I18N[locale].outputHint}</p>
          {outputImportError && <p className="json-error" role="alert">{outputImportError}</p>}
          <pre ref={outputPreRef} className={`live-json ${isOutputStale ? 'is-stale' : ''}`} aria-busy={isOutputStale}>{outputBuild.json}</pre>
        </div>
      </main>
      {submittedStats && isResultsOpen && <div className="results-backdrop" onClick={() => setIsResultsOpen(false)}>
        <section className="results-dialog" role="dialog" aria-modal="true" aria-labelledby="results-title" onClick={event => event.stopPropagation()}>
          <button type="button" className="results-close" aria-label={I18N[locale].closeBtn} onClick={() => setIsResultsOpen(false)}>×</button>
          <p className="results-eyebrow">{I18N[locale].resultsEyebrow}</p>
          <h2 id="results-title">{I18N[locale].resultsTitle}</h2>
          <div className="results-grid">
            <div><span>{I18N[locale].resultsSets}</span><strong>{submittedStats.sets}</strong></div>
            <div><span>{I18N[locale].resultsPieceCount}</span><strong>{submittedStats.pieces}</strong></div>
            <div><span>{I18N[locale].resultsWasteRatio}</span><strong>{submittedStats.wastePercent.toFixed(1)}%</strong></div>
            <div><span>{I18N[locale].resultsWasteArea}</span><strong>{submittedStats.wasteArea.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')} mm²</strong></div>
            <div><span>{I18N[locale].resultsFabricArea}</span><strong>{submittedStats.fabricArea.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')} mm²</strong></div>
            <div><span>{I18N[locale].resultsElapsed}</span><strong>{submittedStats.elapsedSeconds.toFixed(1)} {I18N[locale].resultsSecondsUnit}</strong></div>
            <div className={`results-status ${submittedStats.valid ? 'is-valid' : 'is-invalid'}`}><span>{I18N[locale].resultsStatus}</span><strong>{submittedStats.valid ? I18N[locale].resultsValid : I18N[locale].resultsInvalid}</strong></div>
          </div>
          <button type="button" className="btn btn-primary results-done" onClick={() => setIsResultsOpen(false)}>{I18N[locale].closeBtn}</button>
        </section>
      </div>}
      {isRulesOpen && <Suspense fallback={<OverlaySkeleton locale={locale} />}><RulesSlideshow locale={locale} onClose={closeRules} /></Suspense>}
      {isGuideOpen && <Suspense fallback={null}><InteractiveGuide locale={locale} onClose={closeGuide} /></Suspense>}
    </div>
  );
}

function namespacePreset(preset: GarmentPreset, sourceId: string): GarmentPreset {
  return {
    ...preset,
    pieces: preset.pieces.map((piece, index) => ({
      ...piece,
      id: `${sourceId}::${piece.id}`,
      label: piece.label,
      shortLabel: piece.shortLabel,
      displayCode: alphabeticCode(index),
    })),
  };
}

function resolveOutputPiece(preset: GarmentPreset, pieceRef: unknown, pieceId: unknown) {
  if (typeof pieceRef === 'string') {
    const referenced = preset.pieces.find(piece => piece.id === pieceRef);
    if (referenced) return referenced;
  }
  if (typeof pieceId !== 'string') return null;
  const exactMatches = preset.pieces.filter(piece => piece.id === pieceId || piece.label === pieceId);
  if (exactMatches.length === 1) return exactMatches[0];
  if (exactMatches.length > 1) return null;
  const displayMatches = preset.pieces.filter(piece => {
    if (!piece.displayCode || !pieceId.startsWith(piece.displayCode)) return false;
    return /^\d+$/.test(pieceId.slice(piece.displayCode.length));
  });
  return displayMatches.length === 1 ? displayMatches[0] : null;
}

function parseOutputTransform(piece: GarmentPreset['pieces'][number], placement: Record<string, unknown>) {
  if (piece.circleRadius !== undefined && Array.isArray(placement.center) && placement.center.length === 2 &&
    placement.center.every(value => typeof value === 'number' && Number.isFinite(value))) {
    return {
      rotation: 0,
      x: cleanCoordinate((placement.center[0] as number) - piece.circleRadius),
      y: cleanCoordinate((placement.center[1] as number) - piece.circleRadius),
    };
  }

  if (piece.circleRadius === undefined && Array.isArray(placement.vertices) &&
    placement.vertices.length === piece.polygon.length &&
    placement.vertices.every(point => Array.isArray(point) && point.length === 2 && point.every(value => typeof value === 'number' && Number.isFinite(value)))) {
    const vertices = placement.vertices as [number, number][];
    for (const rotation of [0, 90, 180, 270] as const) {
      const base = transformPlacement(piece.polygon, rotation, 0, 0);
      const x = cleanCoordinate(vertices[0][0] - base[0][0]);
      const y = cleanCoordinate(vertices[0][1] - base[0][1]);
      const placed = transformPlacement(piece.polygon, rotation, x, y);
      if (placed.every(([px, py], index) => Math.abs(px - vertices[index][0]) < 1e-5 && Math.abs(py - vertices[index][1]) < 1e-5)) {
        return { rotation, x, y };
      }
    }
  }

  if (typeof placement.rotation === 'number' && Number.isFinite(placement.rotation) &&
    typeof placement.x === 'number' && Number.isFinite(placement.x) &&
    typeof placement.y === 'number' && Number.isFinite(placement.y)) {
    return { rotation: placement.rotation, x: placement.x, y: placement.y };
  }
  return null;
}

function alphabeticCode(index: number): string {
  let value = index + 1;
  let code = '';
  while (value > 0) {
    value--;
    code = String.fromCharCode(65 + (value % 26)) + code;
    value = Math.floor(value / 26);
  }
  return code;
}

function mergePresets(sources: GarmentPreset[], active: GarmentPreset): GarmentPreset {
  return {
    ...active,
    id: 'shirt',
    name: 'Các bộ JSON đã nạp',
    subtitle: `${sources.length} bộ mẫu trên cùng tấm vải`,
    pieces: sources.flatMap(source => source.pieces),
  };
}

function parseJsonPreset(source: string, locale: Locale = 'vi'): GarmentPreset {
  const copy = I18N[locale];
  const data = JSON.parse(source) as { L?: number; W?: number; pieces?: Array<{id?: string; quantity?: number; count?: number; shape?: string; vertices?: [number,number][]; radius?: number; x0?: number; y0?: number}> };
  const sheetL = data.L ?? 6000;
  const sheetW = data.W ?? 1500;
  if (!Number.isFinite(sheetL) || !Number.isFinite(sheetW) || sheetL <= 0 || sheetW <= 0 || !Array.isArray(data.pieces) || !data.pieces.length) throw new Error(copy.inputNeedsSheet);
  const palette = GARMENT_PRESETS.shirt.pieces;
  const pieces = data.pieces.map((piece, index) => {
    if (!piece.id) throw new Error(copy.inputPieceIdMissing);
    let polygon: [number,number][];
    const isCircle = piece.radius !== undefined || piece.shape === 'circle';
    if (isCircle) {
      if (!Number.isInteger(piece.radius) || piece.radius! < 1 ||
        (piece.x0 !== undefined && !Number.isFinite(piece.x0)) ||
        (piece.y0 !== undefined && !Number.isFinite(piece.y0))) {
        throw new Error(copy.inputInvalidRadius(piece.id));
      }
      const cx = (piece.x0 ?? 0) + piece.radius!;
      const cy = (piece.y0 ?? 0) + piece.radius!;
      polygon = Array.from({length:128},(_,i)=>[cx + piece.radius! * Math.cos(i * Math.PI / 64), cy + piece.radius! * Math.sin(i * Math.PI / 64)] as [number,number]);
    } else {
      if (!Array.isArray(piece.vertices) || piece.vertices.length < 3) throw new Error(copy.inputInvalidVertices(piece.id));
      if (piece.vertices.some(point => !Array.isArray(point) || point.length < 2 || !Number.isFinite(point[0]) || !Number.isFinite(point[1]))) throw new Error(copy.inputInvalidVertices(piece.id));
      polygon = piece.vertices.filter((point, index, vertices) => index === 0 || point[0] !== vertices[index - 1][0] || point[1] !== vertices[index - 1][1]);
      if (polygon.length > 1 && polygon[0][0] === polygon[polygon.length - 1][0] && polygon[0][1] === polygon[polygon.length - 1][1]) polygon.pop();
    }
    return { ...palette[index % palette.length], id: piece.id, label: piece.id, shortLabel: piece.id, count: piece.quantity ?? piece.count ?? 1, polygon, circleRadius: isCircle ? piece.radius : undefined };
  });
  return { ...GARMENT_PRESETS.shirt, id:'shirt', name:copy.inputTitle, subtitle:`${pieces.length} ${copy.paletteTypesUnit}`, sheetL, sheetW, pieces };
}

function downloadJson(source: string) {
  const url = URL.createObjectURL(new Blob([source], {type:'application/json'}));
  const anchor = document.createElement('a'); anchor.href=url; anchor.download='placements.json'; anchor.click(); URL.revokeObjectURL(url);
}

function formatInputJson(source: string): string {
  let formatted = JSON.stringify(JSON.parse(source), null, 2);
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

function formatAliasedJson(source: string): string {
  const data = JSON.parse(source) as { pieces?: Array<Record<string, unknown> & { id?: string }> };
  if (!Array.isArray(data.pieces)) throw new Error('JSON must contain pieces.');
  data.pieces = data.pieces.map((piece, index) => ({ ...piece, id: alphabeticCode(index) }));
  return formatInputJson(JSON.stringify(data));
}

const SAMPLES = INPUT_SAMPLES.map(sample => ({ name: sample.name, json: formatAliasedJson(JSON.stringify(sample.data)) }));
