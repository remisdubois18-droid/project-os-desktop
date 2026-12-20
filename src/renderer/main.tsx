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
// Gabarit de page (chantier D1, audit du 18/12/2026) : place du bouton bleu, après les autres feuilles.
import './gabarit.css';
// Audit du 18/12/2026, chantier C8 : tableaux, fenêtre étroite, cartes du Studio.
import './audit-c8.css';
// Audit du 18/12/2026, chantier D2 : tableau de bord du projet, après simplicite-s4.css.
import './tableau-de-bord.css';
import { installTheme } from './shell/theme';

installTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
