/**
 * Cinq espaces de l'application (D-348, choix de rémis du 2026-12-15) : on range chaque écran selon ce à quoi il s'applique.
 *
 * - « Ma journée » : ce que je fais aujourd'hui (Mon travail, conversation avec l'assistant IA) ;
 * - « Portefeuille » : ce qui relie tous les projets (vue d'ensemble en premier, liste des projets, demandes, décisions, personnes,
 *   réunions) ;
 * - « Projet » : le projet choisi, avec tous les éléments de sa méthode (menu propre au projet, rangé par `projectNavGroups`) ;
 * - « Studio » : ce qu'on crée pour tous les projets (modèles, méthodes, charte) ;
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
}

export interface SpaceDef {
  key: SpaceKey;
  label: string;
  /** Groupes du menu de gauche. L'espace « Projet » n'en a pas : son menu est celui du projet choisi. */
  groups: readonly SpaceGroupDef[];
}

/** Groupe où va une rubrique inconnue du rangement (dans « Paramètres »). */
export const OTHER_SECTIONS_GROUP = { key: 'autres', label: 'Autres rubriques' } as const;

/**
 * Vues qui réunissent les projets pour planifier ou décider (D-1287) : elles étaient seulement sous « Autres vues » de la vue
 * d'ensemble, donc ni dans le menu, ni dans la recherche, ni dans les favoris.
 */
const DECIDE_ENTRIES = ['portfolio-roadmap', 'portfolio-releases', 'portfolio-workload', 'portfolio-budget', 'portfolio-dependencies', 'portfolio-priorities', 'portfolio-programs', 'portfolio-selection', 'portfolio-arbitrations'] as const;
const DECIDE_GROUP: SpaceGroupDef = { key: 'decider', label: 'Planifier et décider', entries: DECIDE_ENTRIES };

export const SPACES: readonly SpaceDef[] = [
  { key: 'journee', label: 'Ma journée', groups: [{ key: 'journee', label: null, entries: [SHELL_KEYS.myWork, 'assistant-ia'] }] },
  {
    key: 'portefeuille',
    label: 'Portefeuille',
    groups: [
      // Audit du 21/12/2026 (NOV-13, choix du propriétaire du 21/12) : la partie s'ouvre sur la synthèse, « Vue d'ensemble ».
      { key: 'projets', label: 'Projets', entries: ['portfolio', 'all-tasks', SHELL_KEYS.projects, 'requests', 'reports', 'decisions', 'all-risks', 'suppliers', 'people', 'bookings', 'team'] },
      DECIDE_GROUP,
      { key: 'reunions', label: 'Réunions', entries: [SHELL_KEYS.meetings, 'recordings'] },
    ],
  },
  { key: 'projet', label: 'Projet', groups: [] },
  { key: 'studio', label: 'Studio', groups: [{ key: 'studio', label: null, entries: ['studio-home', 'studio', 'charter'] }] },
  {
    key: 'parametres',
    label: 'Paramètres',
    // Audit de simplicité (17/12/2026, lot S5) : la partie s'ouvre sur la sauvegarde, le réglage qui compte pour tous (et non
    // plus sur Services d'IA, la page la plus lourde) ; les rubriques rares sont rangées en dernier, sous « Avancé ».
    groups: [
      { key: 'application', label: 'Application', entries: ['backup', 'apparence', 'workdays', 'quick-add', 'vault', 'updates'] },
      { key: 'branchements', label: 'Services branchés', entries: ['providers', 'lecture-ia', 'connectors', 'imports'] },
      { key: 'avance', label: 'Avancé', entries: ['extensions', 'sharing', 'documents-folder', 'disques-montes', 'documents-formats', 'conservation', 'journal'] },
    ],
  },
];

/**
 * Présentations du menu (D-815), au choix de la personne : « complet » (`SPACES`), « liste courte » (sans les noms des
 * projets), « groupes à ouvrir » et « deux colonnes ». Les trois dernières réunissent les rubriques qui se ressemblent (`TWIN_ENTRIES`).
 */
export type MenuStyle = 'full' | 'short' | 'groups' | 'columns';

/** Rubriques réunies hors du menu complet : la seconde s'ouvre depuis la première. */
export const TWIN_ENTRIES: Readonly<Record<string, string>> = { recordings: SHELL_KEYS.meetings };

const OVERVIEW = ['portfolio', 'all-tasks', SHELL_KEYS.projects];
const FOLLOW_UP = ['requests', 'reports'];
const REGISTERS = ['decisions', 'all-risks', 'suppliers'];
const MEANS = ['people', 'bookings', 'team'];

/** Groupes de « Portefeuille » hors du menu complet ; les autres parties gardent les leurs. */
const PORTFOLIO_GROUPS: Readonly<Record<Exclude<MenuStyle, 'full'>, readonly SpaceGroupDef[]>> = {
  short: [{ key: 'projets', label: null, entries: [...OVERVIEW, ...FOLLOW_UP, ...REGISTERS, ...MEANS, SHELL_KEYS.meetings] }],
  groups: [
    { key: 'projets', label: 'Projets', entries: [...OVERVIEW, ...FOLLOW_UP] },
    { key: 'suivi', label: 'Suivi commun', entries: REGISTERS },
    DECIDE_GROUP,
    { key: 'moyens', label: 'Personnes et moyens', entries: MEANS },
    { key: 'reunions', label: 'Réunions', entries: [SHELL_KEYS.meetings] },
  ],
  columns: [
    { key: 'projets', label: 'Projets', entries: OVERVIEW },
    { key: 'suivi', label: 'Suivi', entries: [...FOLLOW_UP, ...REGISTERS] },
    { key: 'moyens', label: 'Moyens', entries: MEANS },
    { key: 'reunions', label: null, entries: [SHELL_KEYS.meetings] },
  ],
};
const groupsOf = (space: SpaceKey, style: MenuStyle): readonly SpaceGroupDef[] => (space === 'portefeuille' && style !== 'full' ? PORTFOLIO_GROUPS[style] : spaceDef(space).groups);

/** Pages ouvertes depuis une autre rubrique, sans entrée à elles dans le menu : la rubrique qui les porte reste marquée (D-735). */
const INNER_PAGES: Readonly<Record<string, string>> = { documents: 'studio-home', 'diagram-templates': 'studio-home', 'project-templates': 'studio-home', 'work-templates': 'studio-home' };
export const isInnerPage = (key: string): boolean => Object.hasOwn(INNER_PAGES, key);
/** Entrée du menu marquée pour un écran. */
export const menuEntryOf = (key: string, style: MenuStyle = 'full'): string => {
  if (isInnerPage(key)) return INNER_PAGES[key]!;
  // « Liste courte » et « Deux colonnes » se voient sans défiler (D-815) : ces vues s'ouvrent depuis « Autres vues » de la vue d'ensemble, qui
  // reste marquée.
  if ((style === 'short' || style === 'columns') && (DECIDE_ENTRIES as readonly string[]).includes(key)) return 'portfolio';
  return style === 'full' ? key : (TWIN_ENTRIES[key] ?? key);
};

/** Rubrique à rouvrir : l'éditeur d'un modèle ne sait plus lequel il montrait, on revient à la liste ; « Modèles de documents » se rouvre tel quel. */
export const entryToReopen = (key: string): string => (key === 'documents' ? key : menuEntryOf(key));

export const DEFAULT_SPACE: SpaceKey = 'journee';

export function spaceDef(key: SpaceKey): SpaceDef {
  return SPACES.find((s) => s.key === key)!;
}

/** Espace d'une entrée du menu (entrée du cadre ou rubrique de module) ; une rubrique inconnue va dans « Paramètres ». */
export function spaceOfEntry(key: string): SpaceKey {
  for (const s of SPACES) if (s.groups.some((g) => g.entries.includes(menuEntryOf(key)))) return s.key;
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
}

/**
 * Menu de gauche d'un espace : ses groupes, dans l'ordre déclaré, avec les seules entrées présentes dans l'application
 * (`available`) ; groupes vides retirés. Dans « Paramètres », les rubriques présentes que le rangement ne connaît pas
 * forment le groupe « Autres rubriques », dans l'ordre de `available`. Les entrées du cadre (`shell:*`, dont « Aide », toujours
 * en bas) n'y vont jamais.
 */
export function spaceMenu<E extends MenuEntryLike>(space: SpaceKey, available: readonly E[], style: MenuStyle = 'full'): SpaceMenuGroup<E>[] {
  const byKey = new Map(available.map((e) => [e.key, e]));
  const groups: SpaceMenuGroup<E>[] = groupsOf(space, style)
    .map((g) => ({ key: g.key, label: g.label, entries: g.entries.flatMap((k) => (byKey.has(k) ? [byKey.get(k)!] : [])) }))
    .filter((g) => g.entries.length > 0);
  if (space === 'parametres') {
    const placed = new Set(SPACES.flatMap((s) => s.groups.flatMap((g) => g.entries)));
    const others = available.filter((e) => !placed.has(menuEntryOf(e.key)) && !e.key.startsWith('shell:'));
    if (others.length > 0) groups.push({ ...OTHER_SECTIONS_GROUP, entries: others });
  }
  return groups;
}
