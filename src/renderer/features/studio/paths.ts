/**
 * Chemins dans une définition de méthode (`objectTypes[0].fields[2].key` ou `objectTypes.0.fields.2.key`)
 * → onglet de l'éditeur, élément sélectionné et identifiant HTML du contrôle à mettre au point.
 */
export type EditorTab = 'general' | 'projectFields' | 'types' | 'workflows' | 'views' | 'phases' | 'simulation';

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
    case 'phases':
      return { tab: 'phases', ids };
    default:
      return { tab: 'general', ids };
  }
}

/** Met au point le premier contrôle existant parmi les identifiants candidats. */
export function focusFirst(ids: string[]): boolean {
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el) {
      const target = el.matches('input, select, textarea, button, [tabindex]') ? el : el.querySelector<HTMLElement>('input, select, textarea, button') ?? el;
      if (!target.hasAttribute('tabindex') && !target.matches('input, select, textarea, button')) target.setAttribute('tabindex', '-1');
      target.focus();
      target.scrollIntoView({ block: 'center' });
      return true;
    }
  }
  return false;
}
