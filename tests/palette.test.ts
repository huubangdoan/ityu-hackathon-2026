import { describe, expect, it } from 'vitest';
import indexHtml from '../index.html?raw';
import appCss from '../src/styles/app.css?raw';
import {
  CSS_VAR_MAP,
  PALETTE,
  THEME_TOKENS,
  withAlpha,
} from '../src/config/palette.ts';

const ALLOWED_HEXES = new Set([
  '#FFFFFF',
  '#21244D',
  '#4A26AB',
  '#9543A7',
  '#E350A8',
  '#B8E7EA',
]);

describe('strict palette with white background', () => {
  it('defines only the 4 swatch hex colors plus white background', () => {
    const values = Object.values(PALETTE);
    expect(values).toHaveLength(5);
    for (const hex of values) {
      expect(ALLOWED_HEXES.has(hex)).toBe(true);
    }
  });

  it('converts palette hexes to rgba via withAlpha and provides the app palette', () => {
    expect(withAlpha(PALETTE.NAVY, 0.5)).toBe('rgba(33, 36, 77, 0.5)');
    expect(THEME_TOKENS.bgPrimary).toBe(PALETTE.WHITE);
    expect(CSS_VAR_MAP['--bg-primary']).toBe(PALETTE.WHITE);
    expect(Object.keys(CSS_VAR_MAP).length).toBeGreaterThan(15);
  });

  it('contains zero hardcoded hex colors in app.css', () => {
    const hexMatches = appCss.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
    expect(hexMatches).toEqual([]);
  });

  it('uses a bundled image favicon, or only palette colors if it is an inline SVG', () => {
    expect(indexHtml).toMatch(/<link rel="icon"[^>]*href="\/[\w.-]+\.png"|<link rel="icon"[^>]*%23/);
    const encodedHexes = indexHtml.match(/%23([0-9a-fA-F]{6})/g) ?? [];
    for (const token of encodedHexes) {
      const hex = `#${token.slice(3).toUpperCase()}`;
      expect(ALLOWED_HEXES.has(hex)).toBe(true);
    }
  });
});
