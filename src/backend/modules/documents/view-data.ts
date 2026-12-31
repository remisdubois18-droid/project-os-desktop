/**
 * Table d'une vue de la méthode, calculée sans écran : celle qui s'exporte (`export-view.ts`) et celle qui se place dans une page
 * (`live-data.ts`, D-717). Aucune seconde logique de vue : la table vient de la règle unique du noyau (`core/domain/view-table.ts`), sur
 * les objets et les valeurs des colonnes calculées obtenus par le dispatcher (`ctx.app.call`, sous le contrôle d'accès).
 */
import type { ApiResult } from '../../../core/contracts/api';
import type { Item, ModuleColumnValues } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { MethodDefinition, ViewDef } from '../../../core/contracts/method';
import { toIsoDate } from '../../../core/domain/dates';
import { itemNames } from '../../../core/domain/fields';
import { groupLevels } from '../../../core/domain/list-display';
import { groupsOf, sortsOf } from '../../../core/domain/list-levels';
import { withProjectBoards } from '../../../core/domain/project-boards';
import { isModuleColumn } from '../../../core/domain/view-columns';
import { rollsDates } from '../../../core/domain/view-role-columns';
import { isLinkColumn, viewColumnKeys, viewTable, type ViewTable, type ViewTableOptions } from '../../../core/domain/view-table';
import { shownSpans, spanTypeKeys } from '../../../core/domain/wbs-rollup';
import type { ModuleContext } from '../types';

/** Colonnes calculées demandées par appel (`projects.columnValues` en accepte 20). */
const COLUMN_BATCH = 20;

/** Méthode du projet, tableaux du projet compris. */
export const projectDefinition = (detail: ApiResult<'projects.get'>): MethodDefinition => withProjectBoards(detail.method.definition, detail.boards);

export function viewOf(def: MethodDefinition, key: string): ViewDef {
  const view = def.views.find((v) => v.key === key);
  if (!view) throw new PosError('NOT_FOUND', `La vue « ${key} » n’existe pas dans la méthode du projet.`, { viewKey: key });
  return view;
}

/** `itemIds` : seulement ces éléments, dans l'ordre de l'écran. `exact` : nombres écrits en entier (classeur, CSV). */
export async function readViewTable(ctx: ModuleContext, projectId: string, def: MethodDefinition, view: ViewDef, options: ViewTableOptions, { itemIds, exact }: { itemIds?: readonly string[] | undefined; exact: boolean }): Promise<ViewTable> {
  const session = ctx.requireSession();
  const holds = session.projects.boardHolds(projectId, view);
  session.items.requireWhole(projectId);
  const listed = (await ctx.app.call('items.list', { projectId, typeKeys: view.typeKeys })).filter(holds);
  // Éléments affichés (TL3B) : croisement en mémoire avec ce que le compte lit ; un identifiant inconnu, d'un autre projet, supprimé ou
  // illisible n'est pas dans `listed` et disparaît sans le dire. Avant `viewTable` : le tri stable garde l'ordre relatif de l'écran.
  const shown = itemIds ? new Set<string>(itemIds) : null;
  const items = shown ? listed.filter((i) => shown.has(i.id)) : listed;
  if (shown && items.length === 0) throw new PosError('VALIDATION', 'Aucune ligne à exporter.');
  const columns = viewColumnKeys(def, view, options.columns);
  const wanted = [...new Set([...columns, ...sortsOf(options).map((s) => s.key)])];
  // Un élément lié est souvent d'un autre type que la vue : son nom se lit dans tout le projet.
  const by = groupsOf({ groupBy: options.groupBy ?? 'none', groupThen: options.groupThen });
  const byLink = by.some((g) => g.startsWith('field:') && isLinkColumn(def, view, g.slice('field:'.length)));
  const linkable = byLink || wanted.some((k) => isLinkColumn(def, view, k)) ? await ctx.app.call('items.list', { projectId }) : [];
  const names = itemNames(linkable);
  // Valeurs des colonnes calculées affichées, et de la colonne de tri si elle est calculée.
  const keys = wanted.filter(isModuleColumn);
  const cells: ModuleColumnValues = {};
  for (let i = 0; i < keys.length; i += COLUMN_BATCH) {
    Object.assign(cells, await ctx.app.call('projects.columnValues', { projectId, keys: keys.slice(i, i + COLUMN_BATCH) }));
  }
  // Dates d'un élément qui a des sous-éléments : tout l'arbre est lu, même si seul le parent est exporté.
  const spanTypes = spanTypeKeys(def, view);
  const spans = rollsDates(view, columns) ? shownSpans(def, await ctx.app.call('items.list', { projectId, typeKeys: [...spanTypes] }), spanTypes) : undefined;
  // Regroupement de l'écran : même ordre de lignes, chaque élément une seule fois (il peut porter deux étiquettes).
  const tags = by.includes('label') ? await ctx.app.call('label.get', { projectId }) : null;
  const tagById = new Map((tags?.labels ?? []).map((l) => [l.id, l]));
  const today = toIsoDate(new Date());
  const labelsOf = (id: string) => (tags?.assignments ?? []).flatMap((a) => (a.itemId === id ? (tagById.get(a.labelId) ?? []) : []));
  const arrange = (sorted: Item[]): Item[] => {
    const groups = groupLevels({ def, view, items: sorted, by, today, labels: tags?.labels ?? [], labelsOf, linkable });
    return groups ? [...new Set(groups.flatMap((g) => (g.leaf ? g.items : [])))] : sorted;
  };
  return viewTable(def, view, items, options, cells, { arrange, names, exact, spans });
}
