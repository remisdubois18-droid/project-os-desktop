/**
 * Cinq espaces de l'application (D-348, choix de rémis du 2026-12-15) : on range chaque écran selon ce à quoi il s'applique.
 *
 * - « Ma journée » : ce que je fais aujourd'hui (Mon travail, conversation avec l'assistant IA) ;
 * - « Portefeuille » : ce qui relie tous les projets (liste des projets, demandes, vue d'ensemble, décisions, personnes, réunions) ;
 * - « Projet » : le projet choisi, avec tous les éléments de sa méthode (menu propre au projet, rangé par `projectNavGroups`) ;
 * - « Studio » : la façon de gérer les projets (méthodes, statuts, packs, modèles de documents) ;
 * - « Paramètres » : l'application et ce qu'on y branche (sauvegarde, apparence, coffre, services d'IA, connecteurs ; rubriques
 *   rares sous « Avancé »).
 *
 * Les espaces sont choisis en haut de l'écran ; le menu de gauche montre les rubriques de l'espace ouvert. Fonction pure, sans
 * appel : la même règle sert l'écran et les essais. Une rubrique inconnue de ce rangement (module nouveau, extension) va dans
 * « Paramètres », groupe « Autres rubriques » : elle n'est jamais perdue.
 */
import { SHELL_KEYS } from './templates';

export type SpaceKey = 'journee' | 'portefeuille' | 'projet' | 'studio' | 'parametres';

export interface SpaceGroupDef {
  key: string;
  /** Intitulé du groupe dans le menu de gauche ; `null` : groupe sans intitulé (espace d'un seul groupe). */
  label: string | null;
  entries: readonly string[];
  /**
   * Groupe replié par défaut (audit du 18/12/2026, PAR-T02) : son intitulé devient un bouton qui le déplie ; il s'ouvre de
   * lui-même quand l'écran affiché est l'une de ses rubriques.
   */
  collapsed?: boolean;
}

export interface SpaceDef {
  key: SpaceKey;
  label: string;
  /** Groupes du menu de gauche. L'espace « Projet » n'en a pas : son menu est celui du projet choisi. */
  groups: readonly SpaceGroupDef[];
}

/** Groupe où va une rubrique inconnue du rangement (dans « Paramètres »). */
export const OTHER_SECTIONS_GROUP = { key: 'autres', label: 'Autres rubriques' } as const;

export const SPACES: readonly SpaceDef[] = [
  { key: 'journee', label: 'Ma journée', groups: [{ key: 'journee', label: null, entries: [SHELL_KEYS.myWork, 'assistant-ia'] }] },
  {
    key: 'portefeuille',
    label: 'Portefeuille',
    groups: [
      { key: 'projets', label: 'Projets', entries: [SHELL_KEYS.projects, 'requests', 'portfolio', 'decisions', 'people'] },
      { key: 'reunions', label: 'Réunions', entries: [SHELL_KEYS.meetings, 'recordings'] },
    ],
  },
  { key: 'projet', label: 'Projet', groups: [] },
  { key: 'studio', label: 'Studio', groups: [{ key: 'studio', label: null, entries: ['studio', 'documents'] }] },
  {
    key: 'parametres',
    label: 'Paramètres',
    // Audit de simplicité (17/12/2026, lot S5) : la partie s'ouvre sur la sauvegarde, le réglage qui compte pour tous (et non
    // plus sur Services d'IA, la page la plus lourde) ; les rubriques rares sont rangées en dernier, sous « Avancé ».
    // Audit du 18/12/2026 (chantier C3, PAR-T02) : « Avancé » est replié par défaut ; le menu montre huit rubriques au lieu de quatorze.
    groups: [
      { key: 'application', label: 'Application', entries: ['backup', 'apparence', 'workdays', 'vault', 'updates'] },
      { key: 'branchements', label: 'Services branchés', entries: ['providers', 'connectors', 'imports'] },
      { key: 'avance', label: 'Avancé', entries: ['extensions', 'sharing', 'documents-folder', 'disques-montes', 'documents-formats', 'journal'], collapsed: true },
    ],
  },
];

export const DEFAULT_SPACE: SpaceKey = 'journee';

export function spaceDef(key: SpaceKey): SpaceDef {
  return SPACES.find((s) => s.key === key)!;
}

/** Espace d'une entrée du menu (entrée du cadre ou rubrique de module) ; une rubrique inconnue va dans « Paramètres ». */
export function spaceOfEntry(key: string): SpaceKey {
  for (const s of SPACES) if (s.groups.some((g) => g.entries.includes(key))) return s.key;
  return 'parametres';
}

export interface MenuEntryLike {
  key: string;
  label: string;
}

export interface SpaceMenuGroup<E extends MenuEntryLike> {
  key: string;
  label: string | null;
  entries: E[];
  /** Replié par défaut (voir `SpaceGroupDef.collapsed`). */
  collapsed?: boolean;
}

/**
 * Menu de gauche d'un espace : ses groupes, dans l'ordre déclaré, avec les seules entrées présentes dans l'application
 * (`available`) ; groupes vides retirés. Dans « Paramètres », les rubriques présentes que le rangement ne connaît pas
 * forment le groupe « Autres rubriques », dans l'ordre de `available`. Les entrées du cadre (`shell:*`, dont « Aide », toujours
 * en bas) n'y vont jamais.
 */
export function spaceMenu<E extends MenuEntryLike>(space: SpaceKey, available: readonly E[]): SpaceMenuGroup<E>[] {
  const byKey = new Map(available.map((e) => [e.key, e]));
  const groups: SpaceMenuGroup<E>[] = spaceDef(space)
    .groups.map((g) => ({
      key: g.key,
      label: g.label,
      entries: g.entries.flatMap((k) => (byKey.has(k) ? [byKey.get(k)!] : [])),
      ...(g.collapsed && g.label ? { collapsed: true } : {}),
    }))
    .filter((g) => g.entries.length > 0);
  if (space === 'parametres') {
    const placed = new Set(SPACES.flatMap((s) => s.groups.flatMap((g) => g.entries)));
    const others = available.filter((e) => !placed.has(e.key) && !e.key.startsWith('shell:'));
    if (others.length > 0) groups.push({ ...OTHER_SECTIONS_GROUP, entries: others });
  }
  return groups;
}
