import { useEffect, useMemo, useRef, useState } from 'react';
import type { Problem } from '../checker.ts';
import { AnalysisClient, type WorkerLike } from '../utils/analysisClient.ts';
import {
  analyzeLayout,
  type AnalysisInput,
  type AnalysisItem,
  type AnalysisResult,
  type AnalysisSource,
} from '../utils/layoutAnalysis.ts';

const createWorker = typeof Worker === 'undefined'
  ? undefined
  : () => new Worker(new URL('../workers/layoutAnalysis.worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike;

interface Snapshot {
  result: AnalysisResult;
  input: AnalysisInput;
  errorUids: ReadonlySet<string>;
}

export interface LayoutAnalysis<T extends AnalysisItem> {
  result: AnalysisResult;
  /** The items the result was computed for (indices in `result` refer to these). */
  items: readonly T[];
  errorUids: ReadonlySet<string>;
  /** True while a newer layout than the one shown is still being analysed. */
  pending: boolean;
}

const NO_UIDS: ReadonlySet<string> = new Set();

/**
 * Validates the layout in a background worker so dragging, rotating and adding
 * pieces never wait for the geometry checks. The previous answer stays on
 * screen (flagged `pending`) until the new one arrives.
 */
export function useLayoutAnalysis<T extends AnalysisItem>(
  problem: Problem,
  sources: readonly AnalysisSource[],
  items: readonly T[],
  cutItems: readonly T[],
): LayoutAnalysis<T> {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const clientRef = useRef<AnalysisClient | null>(null);

  useEffect(() => {
    const client = new AnalysisClient(
      (result, input) => setSnapshot({ result, input, errorUids: new Set(result.errorUids) }),
      createWorker,
    );
    clientRef.current = client;
    return () => {
      client.dispose();
      clientRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (items.length === 0) return;
    clientRef.current?.request({ problem, sources, items, cutItems });
  }, [problem, sources, items, cutItems]);

  // An empty layout needs no geometry work, so answer it immediately.
  const emptyResult = useMemo(
    () => analyzeLayout({ problem, sources, items: [], cutItems }),
    [problem, sources, cutItems],
  );

  if (items.length === 0) {
    return { result: emptyResult, items, errorUids: NO_UIDS, pending: false };
  }
  if (!snapshot) {
    return { result: emptyResult, items: [], errorUids: NO_UIDS, pending: true };
  }
  const { input } = snapshot;
  const current = input.items === items && input.problem === problem && input.sources === sources && input.cutItems === cutItems;
  return {
    result: snapshot.result,
    items: input.items as readonly T[],
    errorUids: snapshot.errorUids,
    pending: !current,
  };
}
