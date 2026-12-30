/**
 * Actions d'une vue apportées par les modules (point d'extension `FeatureModule.viewActions`, P3-4 du moment A des
 * missions 3) : par exemple « Exporter » (chantier L). Posées au bout de la ligne du titre (D-1286), avec les options courantes de la
 * Liste et de la Galerie, et les options par défaut pour les autres vues. Rien n'est affiché sans action déclarée.
 */
import { Fragment } from 'react';
import type { ViewDef } from '../../../../core/contracts/method';
import type { ViewTableOptions } from '../../../../core/domain/view-table';
import { PageExport } from '../../../components/page-actions';
import { viewActions } from '../../registry';
import type { ProjectContext } from '../../types';
import { readPublishedScope } from './export-scope-publisher';

export function ViewActions({ view, ctx, options }: { view: ViewDef; ctx: ProjectContext; options: ViewTableOptions }) {
  const actions = viewActions();
  if (!actions.length) return null;
  return (
    <PageExport>
      <span className="view-actions" data-testid={`view-actions-${view.key}`}>
        {actions.map((a) => (
          <Fragment key={a.key}>{a.render({ project: ctx, view, options, readScope: () => readPublishedScope(ctx.project.id, view.key) })}</Fragment>
        ))}
      </span>
    </PageExport>
  );
}
