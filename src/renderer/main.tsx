import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Feuilles de style : l'ordre des couches d'abord, avant toute feuille d'écran (docs/ergonomie/CHARTE.md).
import './couches.css';
// Police de l'interface (Inter, OFL-1.1, D-374).
import '@fontsource-variable/inter/wght.css';
import { App } from './App';
import { keepStationChoices } from './api/beside';
import { altNeedsHolding, keepAltFromMenu } from './shell/alt-menu';
import { followScreens } from './shell/arrival-focus';
import { watchDateFields } from './shell/date-fields';
import { installTheme } from './shell/theme';
import { installTextSize } from './shell/text-size';
import { ErrorBoundary } from './components/error-boundary';

keepStationChoices();
installTheme();
installTextSize();
if (altNeedsHolding(navigator.userAgent)) keepAltFromMenu(window);
followScreens(document, document.body);
watchDateFields(document);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* RCI-02 : une erreur d'affichage ne laisse plus une fenêtre grise ; message et « Recharger la fenêtre ». */}
    <ErrorBoundary level="window">
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
