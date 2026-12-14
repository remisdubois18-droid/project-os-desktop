/**
 * Plafond des accords d'extension (R-29 ; mission 2, point 4) : un accord n'a d'effet que s'il est contenu dans une
 * entrée du plafond de même permission. Le contenu est décidé par `scopeContains` (`core/extensions/scope.ts`), jamais
 * par une logique propre. `null` = aucun plafond.
 */
import type { ExtensionScope } from '../../../core/contracts/api/extensions';
import { scopeContains, type ItemLookup } from '../../../core/extensions/scope';
import type { WorkspaceSession } from '../../workspace/session';

export type Ceiling = { permission: string; scope: ExtensionScope }[] | null;

/** Recherche d'un objet (projet, type) pour `scopeContains`, lue en base sans rien rendre. */
export function itemLookup(s: WorkspaceSession): ItemLookup {
  return {
    item: (id) => {
      const r = s.db.get<{ project_id: string; type_key: string }>('SELECT project_id, type_key FROM items WHERE id = ?', id);
      return r ? { projectId: r.project_id, typeKey: r.type_key } : undefined;
    },
  };
}

/** Vrai si la portée d'un accord est contenue dans le plafond pour cette permission. */
export function withinCeiling(s: WorkspaceSession, ceiling: Ceiling, permission: string, scope: ExtensionScope): boolean {
  if (ceiling === null) return true;
  const lookup = itemLookup(s);
  return ceiling.some((c) => c.permission === permission && scopeContains(c.scope, scope, lookup));
}
