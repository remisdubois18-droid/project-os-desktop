/**
 * Portées des accords d'extension (R-29, CH-35) : couverture d'une cible, inclusion d'une portée dans une autre (plafond
 * de l'espace) et texte lisible. Logique pure.
 */
import type { ExtensionScope } from '../contracts/api/extensions';

/** Cible d'une lecture ou d'une écriture d'extension : projet (`null` : l'espace), type et objet s'ils sont connus. */
export interface ScopeTarget {
  projectId: string | null;
  typeKey?: string | undefined;
  objectId?: string | undefined;
}

/** Vrai si la portée couvre la cible. Une portée « type » ou « objet » ne couvre jamais l'espace ni la fiche du projet. */
export function scopeCovers(scope: ExtensionScope, target: ScopeTarget): boolean {
  switch (scope.kind) {
    case 'workspace':
      return true;
    case 'project':
      return target.projectId === scope.projectId;
    case 'type':
      return target.typeKey !== undefined && target.typeKey === scope.typeKey && target.projectId !== null && (!scope.projectId || target.projectId === scope.projectId);
    case 'object':
      return target.objectId !== undefined && target.objectId === scope.objectId && (!scope.projectId || target.projectId === scope.projectId);
  }
}

/** Recherche d'un objet (projet et type) pour décider de l'inclusion d'une portée « objet ». */
export interface ItemLookup {
  item(id: string): { projectId: string; typeKey: string } | undefined;
}

/** Seul projet qu'une portée peut couvrir ; `null` si elle en couvre plusieurs (l'espace, un type sans projet) ou si son objet n'existe plus. */
export function scopeProject(scope: ExtensionScope, lookup: ItemLookup): string | null {
  if (scope.kind === 'workspace') return null;
  return scope.projectId ?? (scope.kind === 'object' ? lookup.item(scope.objectId)?.projectId : undefined) ?? null;
}

/**
 * Accords de lecture qui ouvrent quelque chose à une extension reliée au réseau (FDP-12, choix du propriétaire du 23/12/2026 :
 * « Un seul projet à la fois »). Une portée qui couvre plusieurs projets n'ouvre rien ; des portées sur des projets différents
 * n'ouvrent rien non plus, faute de savoir laquelle est voulue.
 */
export function oneProjectScopes(scopes: readonly ExtensionScope[], lookup: ItemLookup): ExtensionScope[] {
  const placed = scopes.flatMap((scope) => {
    const project = scopeProject(scope, lookup);
    return project === null ? [] : [{ scope, project }];
  });
  return new Set(placed.map((p) => p.project)).size === 1 ? placed.map((p) => p.scope) : [];
}

/** Vrai si `inner` est contenue dans `outer` (plafond des accords). */
export function scopeContains(outer: ExtensionScope, inner: ExtensionScope, lookup: ItemLookup): boolean {
  if (outer.kind === 'workspace') return true;
  const innerProject = scopeProject(inner, lookup);
  switch (outer.kind) {
    case 'project':
      return innerProject === outer.projectId;
    case 'type': {
      if (outer.projectId && innerProject !== outer.projectId) return false;
      if (inner.kind === 'type') return inner.typeKey === outer.typeKey && (!outer.projectId || inner.projectId === outer.projectId);
      if (inner.kind === 'object') return lookup.item(inner.objectId)?.typeKey === outer.typeKey;
      return false;
    }
    case 'object':
      return inner.kind === 'object' && inner.objectId === outer.objectId && (!outer.projectId || innerProject === outer.projectId);
  }
}

/** Texte lisible d'une portée (accords, plafond, journal). */
export function scopeText(scope: ExtensionScope, projectName: (id: string) => string): string {
  switch (scope.kind) {
    case 'workspace':
      return 'tout l’Espace de travail';
    case 'project':
      return `le projet « ${projectName(scope.projectId)} »`;
    case 'type':
      return `les objets de type « ${scope.typeKey} »${scope.projectId ? ` du projet « ${projectName(scope.projectId)} »` : ''}`;
    case 'object':
      return `l’objet ${scope.objectId}${scope.projectId ? ` du projet « ${projectName(scope.projectId)} »` : ''}`;
  }
}
