/**
 * Actions des modules sur l'accueil sans espace ouvert (pré-câblage P-2, NOUVEAU-V7-04 ; « Rejoindre une équipe » du
 * chantier P), sans accès au registre : testable seule (`tests/unit-web/welcome-actions.test.ts`). Rien si aucun module
 * n'en déclare ; chaque action a sa barrière d'erreur.
 * Repliées d'office (A1, D-59) : une personne seule n'en a pas besoin pour commencer. Le titre reste un `h2` (dans le
 * `summary`) et une ligne dit ce qu'il y a dedans. Le repli est permanent : l'accueil ne sait pas si une équipe existe
 * (aucun espace n'est ouvert).
 */
import './welcome-actions.css';
import type { WelcomeAction } from '../features/types';
import { PanelBoundary } from '../features/projects/module-panel-list';

export function WelcomeActionList({ actions }: { actions: readonly WelcomeAction[] }) {
  if (actions.length === 0) return null;
  return (
    <details className="card welcome-actions welcome-more" data-welcome-actions>
      <summary>
        <h2 id="welcome-actions-title">Autres façons de commencer</h2>
        <span className="welcome-more-hint muted small">Rejoindre une équipe, régler les accès enregistrés sur ce poste, ouvrir un dossier exporté.</span>
      </summary>
      {actions.map((a) => (
        <PanelBoundary key={a.key} panelKey={a.key}>
          {a.render()}
        </PanelBoundary>
      ))}
    </details>
  );
}
