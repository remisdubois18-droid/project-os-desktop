/**
 * Actions des modules sur l'accueil sans espace ouvert (pré-câblage P-2, NOUVEAU-V7-04 ; « Rejoindre une équipe » du
 * chantier P), sans accès au registre : testable seule (`tests/unit-web/welcome-actions.test.ts`). Rien si aucun module
 * n'en déclare ; chaque action a sa barrière d'erreur.
 */
import type { WelcomeAction } from '../features/types';
import { PanelBoundary } from '../features/projects/module-panel-list';

export function WelcomeActionList({ actions }: { actions: readonly WelcomeAction[] }) {
  if (actions.length === 0) return null;
  return (
    <section className="card welcome-actions" aria-labelledby="welcome-actions-title" data-welcome-actions>
      <h2 id="welcome-actions-title">Autres façons de commencer</h2>
      {actions.map((a) => (
        <PanelBoundary key={a.key} panelKey={a.key}>
          {a.render()}
        </PanelBoundary>
      ))}
    </section>
  );
}
