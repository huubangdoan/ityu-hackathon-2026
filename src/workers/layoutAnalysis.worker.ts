import type { Problem } from '../checker.ts';
import { analyzeLayout, type AnalysisInput } from '../utils/layoutAnalysis.ts';
import type { WorkerRequest, WorkerResponse } from '../utils/analysisClient.ts';

interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(message: WorkerResponse): void;
}

const scope = self as unknown as WorkerScope;

// The problem is sent only when it changes. Keeping the same object between
// requests lets the checker's per-problem pair cache survive across edits.
let problem: Problem | null = null;
let problemId = -1;

scope.onmessage = (event) => {
  const { seq, problemId: incomingId, problem: incomingProblem, sources, items, cutItems } = event.data;
  if (incomingProblem) {
    problem = incomingProblem;
    problemId = incomingId;
  }
  if (!problem || problemId !== incomingId) {
    scope.postMessage({ seq, error: 'Unknown problem definition' });
    return;
  }
  try {
    const input: AnalysisInput = { problem, sources, items, cutItems };
    scope.postMessage({ seq, result: analyzeLayout(input) });
  } catch (error) {
    scope.postMessage({ seq, error: error instanceof Error ? error.message : String(error) });
  }
};
