/**
 * Chemins dans une définition de méthode (`objectTypes[0].fields[2].key` ou `objectTypes.0.fields.2.key`)
 * → onglet de l'éditeur, élément sélectionné et identifiant HTML du contrôle à mettre au point.
 */
export type EditorTab = 'general' | 'projectFields' | 'types' | 'workflows' | 'views' | 'dashboard' | 'phases' | 'rules' | 'modules' | 'simulation';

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
  // Chemin qui finit par un indice (carte d'une vue, d'un champ, d'une section, d'un contrôle) : le premier élément focalisable
  // de la carte serait « ↑ » désactivé ou « Retirer… » ; on vise d'abord son libellé, puis son message.
  if (seg.length > 0 && /^\d+$/.test(seg[seg.length - 1] as string)) ids.push(fid(...seg, 'label'), fid(...seg, 'message'));
  for (let n = seg.length; n > 0; n--) ids.push(fid(...seg.slice(0, n)));
  const index = seg[1] !== undefined && /^\d+$/.test(seg[1]) ? Number(seg[1]) : undefined;
  switch (seg[0]) {
    case 'projectFields':
    case 'projectForm':
    // D-386 (FUN-N27) : contrôles de la fiche du projet, montrés avec les champs du projet.
    case 'projectRules':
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
    case 'deliverables':
    case 'expectedMeetings':
    case 'deliverableCategories':
      return { tab: 'phases', ids };
    case 'conditionalRules':
      return { tab: 'rules', ids };
    // Intégration g41 : la criticité se choisit dans « Champs du projet » (FieldsEditor), pas dans l'onglet des règles.
    case 'projectCriticality':
      return { tab: 'projectFields', ids };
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

/**
 * Rang de l'étape à ouvrir pour un problème : `phases[i]` ou un point de cette étape (`phases[i].points[j]…`) ouvrent l'étape i ;
 * la sortie, la clôture et tout autre chemin vont par `targetOf` (null).
 */
export function stepIndexOf(path: string | undefined): number | null {
  const m = /^phases(?:\[(\d+)\]|\.(\d+))(?:[.[]points(?:[.[]|$).*)?$/.exec(path ?? '');
  return m ? Number(m[1] ?? m[2]) : null;
}
