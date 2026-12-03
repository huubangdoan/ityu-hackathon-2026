import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

/**
 * Coalesces rapid calls (pointermove, wheel, clicks) into at most one run per
 * animation frame, always using the most recent arguments.
 *
 * `schedule` queues a run, `flush` runs the pending call right now (use it
 * before a gesture ends so the last position is not lost) and `cancel` drops it.
 */
export function useFrameScheduler<A extends unknown[]>(callback: (...args: A) => void) {
  const callbackRef = useRef(callback);
  const frameRef = useRef(0);
  const argsRef = useRef<A | null>(null);

  useLayoutEffect(() => {
    callbackRef.current = callback;
  });

  const run = useCallback(() => {
    frameRef.current = 0;
    const args = argsRef.current;
    argsRef.current = null;
    if (args) callbackRef.current(...args);
  }, []);

  const schedule = useCallback((...args: A) => {
    argsRef.current = args;
    if (!frameRef.current) frameRef.current = requestAnimationFrame(run);
  }, [run]);

  const flush = useCallback(() => {
    if (frameRef.current) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
    }
    run();
  }, [run]);

  const cancel = useCallback(() => {
    if (frameRef.current) cancelAnimationFrame(frameRef.current);
    frameRef.current = 0;
    argsRef.current = null;
  }, []);

  useEffect(() => cancel, [cancel]);

  return { schedule, flush, cancel };
}
