/**
 * Plafond des accords d'extension (R-29 ; mission 2, point 4) : un accord n'a d'effet que s'il est contenu dans une
 * entrée du plafond de même permission. Le contenu est décidé par `scopeContains` (`core/extensions/scope.ts`), jamais
 * par une logique propre. `null` = aucun plafond.
 */
import type { ExtensionScope } from '../../../core/contracts/api/extensions';
import { findType } from '../../../core/domain/method-model';
import { scopeContains, type ItemLookup, type ScopeNames } from '../../../core/extensions/scope';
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

function labelOf(s: WorkspaceSession, methodKey: string, methodVersion: string, typeKey: string): string | undefined {
  try {
    return findType(s.methods.definition(methodKey, methodVersion), typeKey)?.label;
  } catch {
    return undefined;
  }
}

/** Noms lus dans l'espace pour `scopeText` : le projet, le type d'après la méthode du projet (ou d'un projet qui l'a), la référence de l'élément. */
export function scopeNames(s: WorkspaceSession): ScopeNames {
  return {
    project: (id) => s.db.get<{ name: string }>('SELECT name FROM projects WHERE id = ?', id)?.name ?? id,
    type: (typeKey, projectId) => {
      for (const m of s.db.all<{ method_key: string; method_version: string }>('SELECT DISTINCT method_key, method_version FROM projects WHERE ? IS NULL OR id = ? ORDER BY method_key, method_version', projectId ?? null, projectId ?? null)) {
        // Une méthode illisible ne cache pas les accords : la clé du type est alors montrée.
        const label = labelOf(s, m.method_key, m.method_version, typeKey);
        if (label) return label;
      }
      return undefined;
    },
    item: (id) => {
      const r = s.db.get<{ project_id: string; ref: string }>('SELECT project_id, ref FROM items WHERE id = ?', id);
      return r ? { projectId: r.project_id, ref: r.ref } : undefined;
    },
  };
}

/** Vrai si la portée d'un accord est contenue dans le plafond pour cette permission. */
export function withinCeiling(s: WorkspaceSession, ceiling: Ceiling, permission: string, scope: ExtensionScope): boolean {
  if (ceiling === null) return true;
  const lookup = itemLookup(s);
  return ceiling.some((c) => c.permission === permission && scopeContains(c.scope, scope, lookup));
}
