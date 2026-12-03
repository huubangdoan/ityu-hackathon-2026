import { I18N, type Locale } from '../config/i18n.ts';

/** Placeholder shown while a lazily loaded overlay is being fetched. */
export function OverlaySkeleton({ locale }: { locale: Locale }) {
  return (
    <div className="rules-backdrop" role="status" aria-live="polite" aria-label={I18N[locale].loadingLabel}>
      <div className="overlay-skeleton" aria-hidden="true">
        <span className="skeleton-line skeleton-line-short" />
        <span className="skeleton-line skeleton-line-title" />
        <span className="skeleton-line" />
        <span className="skeleton-line" />
        <span className="skeleton-line skeleton-line-medium" />
        <span className="skeleton-block" />
      </div>
    </div>
  );
}
