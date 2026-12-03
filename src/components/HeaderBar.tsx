import { I18N, type Locale } from '../config/i18n.ts';

interface HeaderBarProps {
  locale: Locale;
  onSelectLocale: (locale: Locale) => void;
  onOpenRules: () => void;
  onOpenGuide: () => void;
}

export function HeaderBar({ locale, onSelectLocale, onOpenRules, onOpenGuide }: HeaderBarProps) {
  const copy = I18N[locale];

  return (
    <div className="header-stack">
      <header className="header-bar">
        <div className="header-brand">
          <div className="brand-mark">
            <img src="/ityouth-logo-192.png" alt={copy.logoAlt} width={50} height={50} decoding="async" />
          </div>
          <div className="brand-copy">
            <h1 className="brand-title">{copy.brandTitle}</h1>
            <p className="brand-subtitle">{copy.brandSubtitle}</p>
          </div>
        </div>
        <div className="header-language" role="group" aria-label={copy.languageControlLabel}>
          {(['vi', 'en'] as const).map((lang) => <button key={lang} type="button" className={`segmented-btn ${locale === lang ? 'is-active' : ''}`} onClick={() => onSelectLocale(lang)}>{lang.toUpperCase()}</button>)}
        </div>
      </header>
      <nav className="header-secondary-actions" aria-label={locale === 'vi' ? 'Hướng dẫn' : 'Help'}>
        <button type="button" className="header-rules-button" onClick={onOpenRules}>{copy.tabs.rules}</button>
        <button type="button" className="header-rules-button" onClick={onOpenGuide}>{copy.tabs.guide}</button>
      </nav>
    </div>
  );
}
