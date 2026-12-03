import { I18N, type Locale } from '../config/i18n.ts';

interface HeaderBarProps {
  locale: Locale;
  onSelectLocale: (locale: Locale) => void;
}

export function HeaderBar({ locale, onSelectLocale }: HeaderBarProps) {
  const copy = I18N[locale];

  return (
    <header className="header-bar">
      <div className="header-brand">
        <div className="brand-mark">
          <img src="/ityouth-logo.png" alt={copy.logoAlt} />
        </div>
        <div>
          <h1 className="brand-title">{copy.brandTitle}</h1>
          <p className="brand-subtitle">{copy.brandSubtitle}</p>
        </div>
      </div>

      <div className="header-language" role="group" aria-label={copy.languageControlLabel}>
        {(['vi', 'en'] as const).map((lang) => <button key={lang} type="button" className={`segmented-btn ${locale === lang ? 'is-active' : ''}`} onClick={() => onSelectLocale(lang)}>{lang.toUpperCase()}</button>)}
      </div>
    </header>
  );
}
