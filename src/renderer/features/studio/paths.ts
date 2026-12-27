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

/** Volet de la fiche d'un type d'élément (ERG-01) : un seul affiché à la fois. */
export type TypeSection = 'identity' | 'fields' | 'form' | 'rules' | 'rollups';
/** Volet de la partie « Champs du projet ». */
export type ProjectSection = 'fields' | 'layout';
/** Fiche de la partie « Étapes » qui n'est pas une étape : clôture, rôles de projet, durées. Une étape se désigne par son rang. */
export type PhasesExtra = 'closure' | 'roles' | 'durations';

/**
 * Fiche ouverte dans chaque partie des réglages avancés (ERG-01 : une liste à gauche, une seule fiche à droite). Gardée par
 * l'éditeur, pour qu'on retrouve sa place en revenant sur une partie. L'étape est suivie par sa clé (elle peut changer de rang).
 */
export interface SettingsPlace {
  /** Clé de l'étape affichée dans « Étapes », ou l'une des fiches communes ; `null` : la première étape, sinon les durées. */
  phasesItem: { step: string } | PhasesExtra | null;
  viewIndex: number;
  typeSection: TypeSection;
  projectSection: ProjectSection;
}
export const INITIAL_PLACE: SettingsPlace = { phasesItem: null, viewIndex: 0, typeSection: 'fields', projectSection: 'fields' };

export interface PathTarget {
  tab: EditorTab;
  typeIndex?: number;
  workflowIndex?: number;
  /** Rang de l'étape à ouvrir dans « Étapes », ou fiche commune. */
  phasesItem?: number | PhasesExtra;
  viewIndex?: number;
  typeSection?: TypeSection;
  projectSection?: ProjectSection;
  /** Rang du champ à déplier (champs du projet ou champs du type visé). */
  fieldIndex?: number;
  /** Identifiants candidats, du plus précis au plus général. */
  ids: string[];
}

const TYPE_SECTIONS: Record<string, TypeSection> = { fields: 'fields', form: 'form', rules: 'rules', rollups: 'rollups' };
const asIndex = (segment: string | undefined): number | undefined => (segment !== undefined && /^\d+$/.test(segment) ? Number(segment) : undefined);

export function targetOf(path: string | undefined): PathTarget {
  const seg = pathSegments(path);
  const ids: string[] = [];
  // Chemin qui finit par un indice (carte d'une vue, d'un champ, d'une section, d'un contrôle) : le premier élément focalisable
  // de la carte serait « ↑ » désactivé ou « Retirer… » ; on vise d'abord son libellé, puis son message.
  if (seg.length > 0 && /^\d+$/.test(seg[seg.length - 1] as string)) ids.push(fid(...seg, 'label'), fid(...seg, 'message'));
  for (let n = seg.length; n > 0; n--) ids.push(fid(...seg.slice(0, n)));
  const index = asIndex(seg[1]);
  switch (seg[0]) {
    case 'projectFields':
      return { tab: 'projectFields', projectSection: 'fields', ...(index !== undefined ? { fieldIndex: index } : {}), ids };
    case 'projectForm':
      return { tab: 'projectFields', projectSection: 'layout', ids };
    // D-386 (FUN-N27) : contrôles de la fiche du projet, montrés avec les champs du projet.
    case 'projectRules':
      return { tab: 'projectFields', ids };
    case 'objectTypes': {
      // Volet de la fiche du type : champs, formulaire, contrôles ; tout le reste (libellés, usages, rôles) est dans « Identité ».
      const typeSection = index !== undefined && seg[2] !== undefined ? (TYPE_SECTIONS[seg[2]] ?? 'identity') : undefined;
      const fieldIndex = typeSection === 'fields' ? asIndex(seg[3]) : undefined;
      return { tab: 'types', ...(index !== undefined ? { typeIndex: index } : {}), ...(typeSection ? { typeSection } : {}), ...(fieldIndex !== undefined ? { fieldIndex } : {}), ids };
    }
    case 'workflows':
      return { tab: 'workflows', ...(index !== undefined ? { workflowIndex: index } : {}), ids };
    case 'views':
      return { tab: 'views', ...(index !== undefined ? { viewIndex: index } : {}), ids };
    case 'dashboard':
      return { tab: 'dashboard', ids };
    case 'phases':
      return { tab: 'phases', ...(index !== undefined ? { phasesItem: index } : {}), ids };
    case 'deliverables':
    case 'expectedMeetings':
    case 'deliverableCategories':
      return { tab: 'phases', ids };
    case 'conditionalRules':
      return { tab: 'rules', ids };
    // Intégration g41 : la criticité se choisit dans « Champs du projet » (FieldsEditor), pas dans l'onglet des règles.
    case 'projectCriticality':
      return { tab: 'projectFields', projectSection: 'fields', ids };
    case 'closure':
      return { tab: 'phases', phasesItem: 'closure', ids: [...ids, 'studio-closure-card'] };
    case 'projectRoles':
      return { tab: 'phases', phasesItem: 'roles', ids: [...ids, 'studio-project-roles'] };
    case 'durationUnit':
      return { tab: 'phases', phasesItem: 'durations', ids: [...ids, 'studio-duration-unit'] };
    case 'modules':
      // D-634 : les automatismes proposés se règlent sous les statuts.
      if (seg[1] === 'flows') return { tab: 'workflows', ids };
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
