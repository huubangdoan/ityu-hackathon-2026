import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { applyMotionCssVars } from './config/constants.ts';
import { applyThemeCssVars } from './config/palette.ts';
import { prefetchOverlays } from './overlays.ts';
import './styles/app.css';
import './styles/sample-selector.css';

applyThemeCssVars();
applyMotionCssVars();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

prefetchOverlays();
