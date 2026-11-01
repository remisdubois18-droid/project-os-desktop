/**
 * Actions d'une vue apportées par les modules (point d'extension `FeatureModule.viewActions`, P3-4 du moment A des
 * missions 3) : par exemple « Exporter » (chantier L). Affichées dans la barre de la vue Liste avec ses options
 * courantes, et au-dessus des autres vues avec les options par défaut. Rien n'est affiché sans action déclarée.
 */
import { Fragment } from 'react';
import type { ViewDef } from '../../../../core/contracts/method';
import type { ViewTableOptions } from '../../../../core/domain/view-table';
import { viewActions } from '../../registry';
import type { ProjectContext, ViewExportScope } from '../../types';

export function ViewActions({ view, ctx, options, scope }: { view: ViewDef; ctx: ProjectContext; options: ViewTableOptions; scope?: ViewExportScope }) {
  const actions = viewActions();
  if (!actions.length) return null;
  return (
    <span className="view-actions" data-testid={`view-actions-${view.key}`}>
      {actions.map((a) => (
        <Fragment key={a.key}>{a.render({ project: ctx, view, options, ...(scope ? { scope } : {}) })}</Fragment>
      ))}
    </span>
  );
}
