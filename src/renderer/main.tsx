import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import './accessibilite.css';
// Refonte visuelle (D-374) : police de l'interface (Inter, OFL-1.1) puis l'apparence moderne, chargées en dernier.
import '@fontsource-variable/inter/wght.css';
import './apparence.css';
import { installTheme } from './shell/theme';

installTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
