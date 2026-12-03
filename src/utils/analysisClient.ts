import type { Problem } from '../checker.ts';
import { analyzeLayout, type AnalysisInput, type AnalysisResult } from './layoutAnalysis.ts';

export interface WorkerRequest {
  seq: number;
  problemId: number;
  /** Present only the first time a problem is sent. */
  problem?: Problem;
  sources: AnalysisInput['sources'];
  items: AnalysisInput['items'];
  cutItems: AnalysisInput['cutItems'];
}

export type WorkerResponse =
  | { seq: number; result: AnalysisResult; error?: undefined }
  | { seq: number; error: string; result?: undefined };

export interface WorkerLike {
  postMessage(message: WorkerRequest): void;
  terminate(): void;
  onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
}

export type ResultHandler = (result: AnalysisResult, input: AnalysisInput) => void;

/**
 * Runs layout analysis off the main thread when a Worker is available and
 * falls back to a deferred inline run otherwise.
 *
 * Only one request is ever in flight. Anything requested meanwhile replaces
 * the queued request, so a fast drag never builds a backlog and the UI always
 * converges on the newest layout.
 */
export class AnalysisClient {
  private worker: WorkerLike | null;
  private seq = 0;
  private problemIds = new WeakMap<Problem, number>();
  private nextProblemId = 0;
  private sentProblemId = -1;
  private inFlight: { seq: number; input: AnalysisInput } | null = null;
  private queued: AnalysisInput | null = null;
  private inlineTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;

  constructor(private readonly onResult: ResultHandler, createWorker?: () => WorkerLike) {
    this.worker = null;
    if (createWorker) {
      try {
        this.worker = createWorker();
        this.worker.onmessage = event => this.handleMessage(event.data);
        this.worker.onerror = () => this.fallBackToInline();
      } catch {
        this.worker = null;
      }
    }
  }

  request(input: AnalysisInput): void {
    if (this.disposed) return;
    if (this.inFlight) {
      this.queued = input;
      return;
    }
    this.start(input);
  }

  dispose(): void {
    this.disposed = true;
    this.worker?.terminate();
    this.worker = null;
    if (this.inlineTimer !== null) clearTimeout(this.inlineTimer);
    this.inFlight = null;
    this.queued = null;
  }

  private problemId(problem: Problem): number {
    let id = this.problemIds.get(problem);
    if (id === undefined) {
      id = this.nextProblemId++;
      this.problemIds.set(problem, id);
    }
    return id;
  }

  private start(input: AnalysisInput): void {
    const seq = ++this.seq;
    this.inFlight = { seq, input };
    if (!this.worker) {
      this.inlineTimer = setTimeout(() => {
        this.inlineTimer = null;
        this.finish(seq, () => analyzeLayout(input));
      }, 0);
      return;
    }
    const problemId = this.problemId(input.problem);
    const request: WorkerRequest = {
      seq,
      problemId,
      sources: input.sources,
      items: input.items,
      cutItems: input.cutItems,
    };
    if (problemId !== this.sentProblemId) {
      request.problem = input.problem;
      this.sentProblemId = problemId;
    }
    this.worker.postMessage(request);
  }

  private handleMessage(response: WorkerResponse): void {
    const flight = this.inFlight;
    if (!flight || flight.seq !== response.seq) return;
    if (response.error !== undefined) {
      // The worker could not answer (for example it lost its problem); compute here instead.
      this.finish(flight.seq, () => analyzeLayout(flight.input));
      return;
    }
    this.finish(flight.seq, () => response.result);
  }

  private finish(seq: number, compute: () => AnalysisResult): void {
    const flight = this.inFlight;
    if (this.disposed || !flight || flight.seq !== seq) return;
    this.inFlight = null;
    try {
      this.onResult(compute(), flight.input);
    } catch (error) {
      // A failed analysis must not stall the queue behind it.
      console.error('Layout analysis failed', error);
    }
    const next = this.queued;
    this.queued = null;
    if (next) this.start(next);
  }

  private fallBackToInline(): void {
    this.worker?.terminate();
    this.worker = null;
    const flight = this.inFlight;
    if (flight) this.finish(flight.seq, () => analyzeLayout(flight.input));
  }
}
