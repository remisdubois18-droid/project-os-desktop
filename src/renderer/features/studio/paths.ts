/**
 * Chemins dans une définition de méthode (`objectTypes[0].fields[2].key` ou `objectTypes.0.fields.2.key`)
 * → onglet de l'éditeur, élément sélectionné et identifiant HTML du contrôle à mettre au point.
 */
export type EditorTab = 'general' | 'projectFields' | 'types' | 'workflows' | 'views' | 'dashboard' | 'phases' | 'modules' | 'simulation';

export function pathSegments(path: string | undefined): string[] {
  if (!path) return [];
  return path
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .filter((s) => s !== '');
}

/** Identifiant HTML stable d'un contrôle de l'éditeur, dérivé de son chemin. */
export function fid(...segments: (string | number)[]): string {
  return `studio-${segments.join('-')}`;
}

export interface PathTarget {
  tab: EditorTab;
  typeIndex?: number;
  workflowIndex?: number;
  /** Identifiants candidats, du plus précis au plus général. */
  ids: string[];
}

export function targetOf(path: string | undefined): PathTarget {
  const seg = pathSegments(path);
  const ids: string[] = [];
  for (let n = seg.length; n > 0; n--) ids.push(fid(...seg.slice(0, n)));
  const index = seg[1] !== undefined && /^\d+$/.test(seg[1]) ? Number(seg[1]) : undefined;
  switch (seg[0]) {
    case 'projectFields':
      return { tab: 'projectFields', ids };
    case 'objectTypes':
      return { tab: 'types', ...(index !== undefined ? { typeIndex: index } : {}), ids };
    case 'workflows':
      return { tab: 'workflows', ...(index !== undefined ? { workflowIndex: index } : {}), ids };
    case 'views':
      return { tab: 'views', ids };
    case 'dashboard':
      return { tab: 'dashboard', ids };
    case 'phases':
      return { tab: 'phases', ids };
    case 'closure':
      return { tab: 'phases', ids: [...ids, 'studio-closure-card'] };
    case 'projectRoles':
      return { tab: 'phases', ids };
    case 'modules':
      return { tab: 'modules', ids };
    default:
      return { tab: 'general', ids };
  }
}
