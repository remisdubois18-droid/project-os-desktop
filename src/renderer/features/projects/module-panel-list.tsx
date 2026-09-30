/**
 * Liste des panneaux de module d'un emplacement (pré-câblage P3-7), sans accès à l'API ni au registre : testable seule
 * (`tests/unit/module-panels.test.ts`). L'hôte qui lit le compte actif et le registre est `module-panels.tsx`.
 */
import { Component, type ReactNode } from 'react';
import type { ModulePanel, ModulePanelContext } from '../types';

/** Barrière d'erreur d'un panneau ou d'une action de module (réutilisée par l'accueil, pré-câblage P-2). */
export class PanelBoundary extends Component<{ panelKey: string; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render(): ReactNode {
    if (this.state.failed) {
      return (
        <p className="muted small" role="status" data-module-panel-error={this.props.panelKey}>
          Ce panneau n’a pas pu s’afficher.
        </p>
      );
    }
    return this.props.children;
  }
}

/**
 * Liste des panneaux d'un emplacement, sans accès à l'API (testable seule) : rien tant que le compte actif est inconnu
 * (`accountKey` nul) ; chaque panneau reçoit le même contexte minimal et sa barrière d'erreur, clé liée au compte.
 */
export function ModulePanelList({ accountKey, ctx, panels }: { accountKey: string | null; ctx: ModulePanelContext; panels: readonly ModulePanel[] }) {
  if (panels.length === 0 || accountKey === null) return null;
  return (
    <section className="module-panels" aria-label="Panneaux des modules" data-module-panels={ctx.placement}>
      {panels.map((p) => (
        <PanelBoundary key={`${accountKey}:${p.key}`} panelKey={p.key}>
          {p.render(ctx)}
        </PanelBoundary>
      ))}
    </section>
  );
}
