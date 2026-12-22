import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import './accessibilite.css';
// Refonte visuelle (D-374) : police de l'interface (Inter, OFL-1.1) puis l'apparence moderne, chargées en dernier.
import '@fontsource-variable/inter/wght.css';
import './apparence.css';
// Relecture du nouveau design (D-375) : après apparence.css.
import './relecture.css';
// Retouches d'écrans du lot D (D-423) : notifications, liste, cibles de 24 px, couleurs forcées.
import './ecrans.css';
// Audit de simplicité (17/12/2026) : gestes rares repliés, après relecture.css.
import './simplicite.css';
import './simplicite-s4.css';
import { installTheme } from './shell/theme';
import { installTextSize } from './shell/text-size';
import { ErrorBoundary } from './components/error-boundary';

installTheme();
installTextSize();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* RCI-02 : une erreur d'affichage ne laisse plus une fenêtre grise ; message et « Recharger la fenêtre ». */}
    <ErrorBoundary level="window">
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
