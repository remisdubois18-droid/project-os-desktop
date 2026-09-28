/**
 * Plafond des accords d'extension (R-29 ; mission 2, point 4) : un accord n'a d'effet que s'il est contenu dans une
 * entrée du plafond de même permission. Le contenu est décidé par `scopeContains` du modèle de portée de K (lecture
 * seule), jamais par une logique propre. `null` = aucun plafond.
 */
import { intersectScope, scopeContains, type EffectiveScope } from '../../../core/access';
import type { AccessScope } from '../../../core/contracts/api/access';
import type { WorkspaceSession } from '../../workspace/session';

export type Ceiling = { permission: string; scope: AccessScope }[] | null;

/** Recherche d'un objet (projet, type) pour `scopeContains`, lue en base sans rien rendre. */
export function itemLookup(s: WorkspaceSession): { item(id: string): { projectId: string; typeKey: string } | null } {
  return {
    item: (id) => {
      const r = s.db.get<{ project_id: string; type_key: string }>('SELECT project_id, type_key FROM items WHERE id = ?', id);
      return r ? { projectId: r.project_id, typeKey: r.type_key } : null;
    },
  };
}

/** Vrai si la portée d'un accord est contenue dans le plafond pour cette permission. */
export function withinCeiling(s: WorkspaceSession, ceiling: Ceiling, permission: string, scope: AccessScope | EffectiveScope): boolean {
  if (ceiling === null) return true;
  const inner = intersectScope({ kind: 'workspace' }, scope as AccessScope);
  if (!inner) return false;
  const lookup = itemLookup(s) as Parameters<typeof scopeContains>[2];
  return ceiling.some((c) => {
    if (c.permission !== permission) return false;
    const outer = intersectScope({ kind: 'workspace' }, c.scope);
    return outer !== null && scopeContains(outer, inner, lookup);
  });
}
