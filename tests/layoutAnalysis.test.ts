import { describe, expect, it, vi } from 'vitest';
import { check, type Problem } from '../src/checker.ts';
import { AnalysisClient, type WorkerLike, type WorkerRequest, type WorkerResponse } from '../src/utils/analysisClient.ts';
import { analyzeLayout, type AnalysisInput, type AnalysisItem, type AnalysisResult } from '../src/utils/layoutAnalysis.ts';

const square = (size: number): [number, number][] => [[0, 0], [size, 0], [size, size], [0, size]];

function makeProblem(): Problem {
  return {
    L: 1000,
    W: 500,
    g: 2,
    pieces: [
      { id: 'a', count: 2, polygon: square(100) },
      { id: 'b', count: 1, polygon: square(60) },
    ],
  };
}

const item = (uid: string, piece: string, kit: number, x: number, y: number): AnalysisItem => ({ uid, piece, kit, rot: 0, x, y });

function completeKit(kit: number, offset: number): AnalysisItem[] {
  return [
    item(`a1-${kit}`, 'a', kit, offset, 0),
    item(`a2-${kit}`, 'a', kit, offset + 120, 0),
    item(`b1-${kit}`, 'b', kit, offset + 240, 0),
  ];
}

function inputFor(problem: Problem, items: AnalysisItem[]): AnalysisInput {
  return {
    problem,
    sources: [{ name: 'src', pieces: problem.pieces.map(piece => ({ id: piece.id, count: piece.count })) }],
    items,
    cutItems: [],
  };
}

describe('check() pair cache', () => {
  it('gives the same answer when asked repeatedly and after a piece moves', () => {
    const problem = makeProblem();
    const base = [...completeKit(1, 0), ...completeKit(2, 400)];
    const moved = base.map(placement => placement.uid === 'a2-1' ? { ...placement, x: 50 } : placement);

    const firstRun = check(problem, { placements: base });
    const secondRun = check(problem, { placements: base });
    const movedRun = check(problem, { placements: moved });

    // The same layouts evaluated against a problem with a cold cache must agree.
    const coldProblem: Problem = { ...problem, pieces: problem.pieces.map(piece => ({ ...piece, polygon: piece.polygon.map(point => [...point] as [number, number]) })) };
    expect(secondRun).toEqual(firstRun);
    expect(movedRun).toEqual(check(coldProblem, { placements: moved }));
    expect(firstRun.valid).toBe(true);
    expect(movedRun.valid).toBe(false);
    expect(movedRun.errors.some(error => error.code === 'GAP_VIOLATION')).toBe(true);
  });

  it('does not reuse results between problems with a different gap', () => {
    const tight = makeProblem();
    const loose: Problem = { ...tight, g: 0, pieces: tight.pieces.map(piece => ({ ...piece })) };
    const touching = [item('a1', 'a', 1, 0, 0), item('a2', 'a', 1, 101, 0), item('b1', 'b', 1, 300, 0)];
    expect(check(tight, { placements: touching }).valid).toBe(false);
    expect(check(loose, { placements: touching }).valid).toBe(true);
  });
});

describe('analyzeLayout', () => {
  it('reports complete, well spaced sets as valid with their waste', () => {
    const problem = makeProblem();
    const result = analyzeLayout(inputFor(problem, [...completeKit(1, 0), ...completeKit(2, 400)]));
    expect(result.valid).toBe(true);
    expect(result.n).toBe(2);
    expect(result.errorCount).toBe(0);
    expect(result.WA).toBe(1000 * 500 - 2 * (2 * 100 * 100 + 60 * 60));
  });

  it('flags an incomplete set and every placement in it', () => {
    const problem = makeProblem();
    const result = analyzeLayout(inputFor(problem, completeKit(1, 0).slice(0, 2)));
    expect(result.valid).toBe(false);
    expect(result.n).toBe(0);
    expect(result.firstErrors.map(error => error.code)).toEqual(['INCOMPLETE_KIT']);
    expect(new Set(result.errorUids)).toEqual(new Set(['a1-1', 'a2-1']));
  });

  it('counts every gap violation but only returns the first few for display', () => {
    const problem = makeProblem();
    // Ten stacked pieces overlap pairwise: 45 violations.
    const stacked = Array.from({ length: 10 }, (_, index) => item(`s${index}`, 'b', index, 10, 10));
    const result = analyzeLayout(inputFor(problem, stacked));
    expect(result.errorCount).toBeGreaterThanOrEqual(45);
    expect(result.firstErrors).toHaveLength(6);
    expect(result.errorUids).toHaveLength(10);
  });

  it('answers an empty layout with the full sheet as waste', () => {
    const result = analyzeLayout(inputFor(makeProblem(), []));
    expect(result).toMatchObject({ valid: true, n: 0, WA: 500_000, errorCount: 0 });
  });
});

class FakeWorker implements WorkerLike {
  onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  requests: WorkerRequest[] = [];
  terminated = false;
  postMessage(message: WorkerRequest) { this.requests.push(message); }
  terminate() { this.terminated = true; }
  reply(seq: number, result: AnalysisResult) { this.onmessage?.({ data: { seq, result } } as MessageEvent<WorkerResponse>); }
}

describe('AnalysisClient', () => {
  const emptyResult = analyzeLayout(inputFor(makeProblem(), []));

  it('keeps one request in flight and only runs the newest queued one', () => {
    const worker = new FakeWorker();
    const results: AnalysisInput[] = [];
    const client = new AnalysisClient((_result, input) => results.push(input), () => worker);
    const problem = makeProblem();
    const [one, two, three] = [1, 2, 3].map(count => inputFor(problem, completeKit(count, 0)));

    client.request(one);
    client.request(two);
    client.request(three);
    expect(worker.requests).toHaveLength(1);

    worker.reply(1, emptyResult);
    expect(worker.requests).toHaveLength(2);
    expect(worker.requests[1].items).toBe(three.items); // `two` was superseded
    worker.reply(2, emptyResult);
    expect(results).toEqual([one, three]);
  });

  it('sends the problem once and reuses it afterwards', () => {
    const worker = new FakeWorker();
    const client = new AnalysisClient(() => {}, () => worker);
    const problem = makeProblem();
    client.request(inputFor(problem, completeKit(1, 0)));
    worker.reply(1, emptyResult);
    client.request(inputFor(problem, completeKit(2, 0)));
    expect(worker.requests[0].problem).toBe(problem);
    expect(worker.requests[1].problem).toBeUndefined();
    expect(worker.requests[1].problemId).toBe(worker.requests[0].problemId);

    client.request(inputFor(makeProblem(), completeKit(3, 0))); // queued behind the second
    worker.reply(2, emptyResult);
    expect(worker.requests[2].problem).toBeDefined();
    expect(worker.requests[2].problemId).not.toBe(worker.requests[0].problemId);
  });

  it('computes inline when no worker can be created', async () => {
    vi.useFakeTimers();
    try {
      const results: AnalysisResult[] = [];
      const client = new AnalysisClient(result => results.push(result), () => { throw new Error('no workers here'); });
      client.request(inputFor(makeProblem(), completeKit(1, 0)));
      expect(results).toHaveLength(0);
      await vi.runAllTimersAsync();
      expect(results).toHaveLength(1);
      expect(results[0].valid).toBe(true);
      expect(results[0].n).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('falls back to inline analysis when the worker errors out', async () => {
    vi.useFakeTimers();
    try {
      const worker = new FakeWorker();
      const results: AnalysisResult[] = [];
      const client = new AnalysisClient(result => results.push(result), () => worker);
      client.request(inputFor(makeProblem(), completeKit(1, 0)));
      worker.onerror?.({} as ErrorEvent);
      await vi.runAllTimersAsync();
      expect(worker.terminated).toBe(true);
      expect(results).toHaveLength(1);
      expect(results[0].n).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ignores answers after it has been disposed', () => {
    const worker = new FakeWorker();
    const results: AnalysisResult[] = [];
    const client = new AnalysisClient(result => results.push(result), () => worker);
    client.request(inputFor(makeProblem(), completeKit(1, 0)));
    client.dispose();
    worker.reply(1, emptyResult);
    expect(results).toHaveLength(0);
    expect(worker.terminated).toBe(true);
  });
});
