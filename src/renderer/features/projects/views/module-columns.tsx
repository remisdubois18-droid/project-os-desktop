/**
 * Colonnes calculées par un module dans les vues génériques (écarts EC-09, EC-16) : valeurs demandées au backend
 * (`projects.columnValues`, règle du module), rafraîchies après chaque écriture du projet.
 */
import type { ModuleCell, ModuleColumnValues } from '../../../../core/contracts/entities';
import { call } from '../../../api/client';
import { useQuery, type QueryState } from '../../../api/hooks';
import type { ProjectContext } from '../../types';

const NONE: ModuleColumnValues = {};

const BATCH = 20;

/** `projects.columnValues` accepte vingt colonnes par demande. */
async function readColumns(projectId: string, keys: readonly string[]): Promise<ModuleColumnValues> {
  const out: ModuleColumnValues = {};
  for (let i = 0; i < keys.length; i += BATCH) Object.assign(out, await call('projects.columnValues', { projectId, keys: keys.slice(i, i + BATCH) }));
  return keys.length === 0 ? NONE : out;
}

/** Valeurs des colonnes demandées (aucune requête sans colonne). */
export function useModuleColumnValues(ctx: { project: Pick<ProjectContext['project'], 'id'> }, columns: readonly string[]): QueryState<ModuleColumnValues> {
  const keys = [...new Set(columns)];
  const projectId = ctx.project.id;
  return useQuery(
    () => readColumns(projectId, keys),
    [projectId, keys.join('|')],
    (notices) => keys.length > 0 && notices.some((n) => n.projectId === projectId || n.entityKind === 'method'),
  );
}

/** Tri des valeurs calculées : règle unique du noyau (`src/core/domain/view-table.ts`). */
export { compareCells } from '../../../../core/domain/view-table';

/** Valeur calculée : texte, couleur de la méthode (pastille), signal et explication en infobulle. */
export function ModuleCellView({ cell, column }: { cell: ModuleCell | undefined; column: string }) {
  if (!cell) return null;
  return (
    <span className={`module-cell${cell.tone ? ` module-cell-${cell.tone}` : ''}`} title={cell.detail ?? undefined} data-module-column={column}>
      {cell.color ? <span className="module-cell-swatch" style={{ background: cell.color }} aria-hidden="true" /> : null}
      {cell.text}
    </span>
  );
}
