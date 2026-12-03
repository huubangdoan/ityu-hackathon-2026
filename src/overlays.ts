/**
 * The rules slideshow and the interactive guide are only needed on demand, so
 * they are split into their own chunks. These loaders are shared by `lazy()`
 * and by the prefetch below, which means one network request serves both.
 */
export const RULES_SEEN_KEY = 'hackathon-rules-seen-v2';
export const GUIDE_SEEN_KEY = 'hackathon-interactive-guide-seen-v1';

export const loadRulesSlideshow = () =>
  import('./components/RulesSlideshow.tsx').then(module => ({ default: module.RulesSlideshow }));
export const loadInteractiveGuide = () =>
  import('./components/InteractiveGuide.tsx').then(module => ({ default: module.InteractiveGuide }));

function readFlag(key: string): boolean {
  try { return localStorage.getItem(key) === '1'; }
  catch { return false; }
}

/**
 * First-time visitors see the rules straight away, so start fetching them in
 * parallel with the app. Everyone else gets both overlays warmed up when the
 * browser is idle, so opening them later is instant.
 */
export function prefetchOverlays(): void {
  if (!readFlag(RULES_SEEN_KEY)) void loadRulesSlideshow();
  const warm = () => {
    void loadRulesSlideshow();
    void loadInteractiveGuide();
  };
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number }).requestIdleCallback;
  if (idle) idle.call(window, warm, { timeout: 4000 });
  else window.setTimeout(warm, 2000);
}
