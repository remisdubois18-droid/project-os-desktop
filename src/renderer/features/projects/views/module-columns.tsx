/**
 * Colonnes calculées par un module dans les vues génériques (écarts EC-09, EC-16) : valeurs demandées au backend
 * (`projects.columnValues`, règle du module), rafraîchies après chaque écriture du projet.
 */
import type { ModuleCell, ModuleColumnValues } from '../../../../core/contracts/entities';
import { call } from '../../../api/client';
import { useQuery, type QueryState } from '../../../api/hooks';
import type { ProjectContext } from '../../types';

const NONE: ModuleColumnValues = {};

/** Valeurs des colonnes demandées (aucune requête sans colonne). */
export function useModuleColumnValues(ctx: ProjectContext, columns: readonly string[]): QueryState<ModuleColumnValues> {
  const keys = [...new Set(columns)];
  const projectId = ctx.project.id;
  return useQuery(
    () => (keys.length === 0 ? Promise.resolve(NONE) : call('projects.columnValues', { projectId, keys })),
    [projectId, keys.join('|')],
    (notices) => keys.length > 0 && notices.some((n) => n.projectId === projectId || n.entityKind === 'method'),
  );
}

/** Tri : valeurs absentes en dernier ; nombres comparés entre eux, textes selon l'ordre du français. */
export function compareCells(a: ModuleCell | undefined, b: ModuleCell | undefined): number {
  const va = a?.sort ?? null;
  const vb = b?.sort ?? null;
  if (va === vb) return 0;
  if (va === null) return 1;
  if (vb === null) return -1;
  if (typeof va === 'number' && typeof vb === 'number') return va - vb;
  return String(va).localeCompare(String(vb), 'fr', { numeric: true });
}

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
