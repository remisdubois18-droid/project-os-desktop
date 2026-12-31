/**
 * CH-70, tranche B.1 (UI-06, UI-10) ; D-348 ; S6 de l'audit de simplicité (D-443) — adaptateur de présentation des rubriques d'un
 * projet et mémoire de navigation de la session.
 *
 * S6 (D-443, choix de rémis du 17/12/2026 : « 8 pages, mais surtout des espaces bien distincts ») : les rubriques du projet sont
 * rangées en **huit espaces au plus**, chacun réservé à un seul sujet — Tableau de bord, Tâches, Planning, Risques et décisions,
 * Réunions et communication, Budget et achats, Documents, Fiche projet. Le menu du projet ne montre que les espaces ; les rubriques
 * de l'espace ouvert apparaissent sous lui, celles des autres espaces restent cachées (dans « Planning », seulement ce qui touche au
 * planning). Remplace les familles Piloter / Gouverner / Produire (D-348) et le repli « Plus » (D-370). Les espaces vides sont
 * masqués ; un module inconnu du rangement (extension) rejoint l'espace de son groupe déclaré : jamais de neuvième espace.
 *
 * Les clés de rubrique ne changent pas : `tab:<clé>` pour les modules, `view:<clé>` pour les vues, clé nue pour les rubriques
 * propres à l'écran — consommées par `showTab`, `showView`, `initialTab` et les liens réunions/portefeuille.
 *
 * UI-10 « Repères entre vues et fiche » : le dernier sous-onglet ouvert et les options des vues Liste
 * (recherche, masquage des éléments terminés, tri) sont gardés en mémoire **pour la session seulement** —
 * aucune persistance au redémarrage, aucun `localStorage`, aucun stockage `ui.*` nouveau. Les repères des
 * autres projets sont effacés au changement de projet. Un tri mémorisé devenu incompatible (colonne retirée) est remis à
 * zéro, et l'écran le dit.
 */
import { useState } from 'react';
import { isDecisionListView } from '../../../core/decisions';
import { PART_SCREENS, registerHolderOf, TWIN_SCREENS, twinViewOf } from '../../../core/ui/register-views';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../core/contracts/method';
import { quickType } from '../../../core/domain/day-plan';
import { findType } from '../../../core/domain/method-model';
import { DEFAULT_VIEW_TABLE_OPTIONS, type ViewTableOptions } from '../../../core/domain/view-table';
import type { ProjectTab } from '../types';
import { EMPTY_FILTER, normalizeFilter, type KanbanFilter } from './views/kanban-filter';

/* ------------------------------------------------------------------ S6 (D-443) : huit espaces */

/** Espaces du projet, dans l'ordre du menu. */
export type ProjectSpace = 'tableau' | 'taches' | 'planning' | 'risques' | 'reunions' | 'budget' | 'documents' | 'fiche';

export const SPACE_ORDER: readonly ProjectSpace[] = ['tableau', 'taches', 'planning', 'risques', 'reunions', 'budget', 'documents', 'fiche'];

export const SPACE_LABELS: Record<ProjectSpace, string> = {
  tableau: 'Tableau de bord',
  taches: 'Tâches',
  planning: 'Planning',
  risques: 'Risques et décisions',
  reunions: 'Réunions et communication',
  budget: 'Budget et achats',
  documents: 'Documents',
  fiche: 'Fiche projet',
};

/** Ce que chaque espace permet de faire, en une phrase (titre d'aide du menu). */
export const SPACE_PURPOSES: Record<ProjectSpace, string> = {
  tableau: 'Voir ce qui demande votre attention',
  taches: 'Suivre le travail à faire',
  planning: 'Voir et ajuster les dates',
  risques: 'Suivre les risques, décisions et changements',
  reunions: 'Préparer les réunions et informer',
  budget: 'Suivre l’argent prévu, commandé et payé',
  documents: 'Ranger et produire les documents, recetter, mettre en production',
  fiche: 'Décrire le projet et retrouver son historique',
};

export interface NavTab {
  key: string;
  label: string;
  /** Rubriques réunies en une (D-815) : leurs affichages, le premier portant la clé de la rubrique. */
  views?: NavTab[];
  /** Rubrique réunie : son autre nom, dans le menu complet, pour la recherche. */
  aliases?: string;
  /** Rubrique peu utilisée : rangée sous « Voir N de plus » hors du menu complet (D-1185). */
  rare?: boolean;
  /** Vue du travail courant (D-1506) : sa forme, et le type qu'on y ajoute en une ligne. Les gestes sur les tâches y mènent. */
  work?: { view: ViewDef['kind']; typeKey: string };
}

/** Rubriques que l'écran sait afficher : une rubrique réunie compte pour chacun de ses affichages, sous son nom à elle. */
export const shownTabs = (groups: readonly NavGroup[]): NavTab[] => groups.flatMap((g) => g.tabs.flatMap((t) => (t.views ? t.views.map((v) => ({ key: v.key, label: t.label })) : [t])));
/** Rubrique du menu qui porte une clé affichée. */
export const menuTabOf = (groups: readonly NavGroup[], key: string | null): NavTab | undefined => groups.flatMap((g) => g.tabs).find((t) => holdsTab(t, key));
const holdsTab = (tab: NavTab, key: string | null): boolean => tab.key === key || !!tab.views?.some((v) => v.key === key);

/** Un espace du menu du projet et ses rubriques, dans l'ordre. */
export interface NavGroup {
  key: ProjectSpace;
  label: string;
  tabs: NavTab[];
}

/** Type des enseignements dans les méthodes fournies : ils se relisent avec l'historique du projet, pas avec le travail à faire. */
const LESSON_TYPE = 'enseignement';
/** Mises en production des méthodes fournies : leur description, figée une fois livrée, les annonce dans « Documents », avec la recette. */
const GO_LIVE_TYPE = 'mise_en_production';

/**
 * Espace d'une vue de la méthode, d'après les traits de **tous** ses types déclarés et sa forme : réunions → Réunions ; documents →
 * Documents ; décisions, risques ou changements → Risques et décisions ; lignes de coût ou marchés → Budget ; frise, et jalons (programme) quand la
 * méthode a une frise → Planning ; mises en production → Documents, avec la recette ; enseignements → Fiche projet, près de l'historique ; tout le reste (actions, livrables, kanban,
 * calendrier) → Tâches (D-900).
 */
export function viewSpace(def: MethodDefinition, view: ViewDef): ProjectSpace {
  const types = view.typeKeys.flatMap((k) => {
    const t = findType(def, k);
    return t ? [t] : [];
  });
  const all = (trait: (typeof types)[number]['traits'][number]) => types.length > 0 && types.every((t) => t.traits.includes(trait));
  if (view.kind === 'timeline') return 'planning';
  if (view.kind === 'kanban' || view.kind === 'calendar') return 'taches';
  if (all('meeting')) return 'reunions';
  if (all('document')) return 'documents';
  if (all('decision') || all('risk') || all('change')) return 'risques';
  if (all('cost') || registerHolderOf(def, view) === 'procurement') return 'budget';
  if (all('milestone') && !types.some((t) => t.traits.includes('action') || t.traits.includes('deliverable'))) return types.every((t) => t.key === GO_LIVE_TYPE) || !def.views.some((v) => v.kind === 'timeline') ? 'documents' : 'planning';
  if (types.length > 0 && types.every((t) => t.key === LESSON_TYPE)) return 'fiche';
  return 'taches';
}

/**
 * Vues du travail courant, une par forme (liste, Kanban, calendrier) : la première qui montre le type d'une tâche ajoutée en une ligne
 * (`quickType`), puis les autres actions de la méthode. La première rubrique de l'espace « Tâches » n'est pas toujours celle-là : lots,
 * exigences ou carnet de produit passent souvent avant (D-1506).
 */
export function workViews(def: MethodDefinition): ReadonlyMap<ViewDef, NonNullable<NavTab['work']>> {
  const quick = quickType(def);
  const types = [...(quick ? [quick] : []), ...def.objectTypes.filter((t) => t !== quick && t.traits.includes('action'))];
  const found = new Map<ViewDef, NonNullable<NavTab['work']>>();
  for (const kind of ['list', 'kanban', 'calendar'] as const) {
    for (const t of types) {
      const view = def.views.find((v) => v.kind === kind && v.typeKeys.includes(t.key) && viewSpace(def, v) === 'taches');
      if (!view) continue;
      found.set(view, { view: kind, typeKey: t.key });
      break;
    }
  }
  return found;
}

/** Espace de chaque onglet de module connu ; l'ordre de la liste est l'ordre dans l'espace. */
const MODULE_SPACES: readonly (readonly [string, ProjectSpace])[] = [
  ['reports', 'tableau'],
  ['analyses', 'tableau'],
  ['agile', 'taches'],
  ['visits', 'taches'],
  ['sitelog', 'taches'],
  ['timesheets', 'taches'],
  ['rollout', 'planning'],
  ['dependencies', 'planning'],
  ['workload', 'planning'],
  ['resources', 'planning'],
  ['leveling', 'planning'],
  ['runsheets', 'planning'],
  ['bookings', 'planning'],
  ['raid', 'risques'],
  ['decisions', 'risques'],
  ['changes', 'risques'],
  ['compliance', 'risques'],
  ['meetings', 'reunions'],
  ['stakeholders', 'reunions'],
  ['communications', 'reunions'],
  ['surveys', 'reunions'],
  ['forms', 'reunions'],
  ['training', 'reunions'],
  ['guests', 'reunions'],
  ['finance', 'budget'],
  ['procurement', 'budget'],
  ['income', 'budget'],
  ['documents', 'documents'],
  ['deliverables', 'documents'],
  ['diagrams', 'documents'],
  ['quality', 'documents'],
  ['imports', 'documents'],
  ['followups', 'fiche'],
  ['assistants', 'fiche'],
  ['connectors', 'fiche'],
  ['flows', 'fiche'],
  ['trash', 'fiche'],
];
/** Rubriques de base de chaque espace, présentes sans module. */
const OWN_TABS: Partial<Record<ProjectSpace, readonly NavTab[]>> = {
  tableau: [{ key: 'cockpit', label: 'Tableau de bord' }],
  taches: [
    { key: 'view:actions', label: 'Actions', work: { view: 'list', typeKey: 'action' } },
    { key: 'view:kanban', label: 'Kanban', work: { view: 'kanban', typeKey: 'action' } },
    { key: 'view:calendrier', label: 'Calendrier', work: { view: 'calendar', typeKey: 'action' } },
  ],
  planning: [{ key: 'view:planning', label: 'Planning' }, { key: 'phases', label: 'Étapes et jalons' }, { key: 'baselines', label: 'Références du planning' }],
  documents: [{ key: 'view:mises_en_production', label: 'Mises en production' }],
  fiche: [{ key: 'sheet', label: 'Fiche projet' }, { key: 'history', label: 'Historique' }],
};
/** Un projet qui aurait toutes les rubriques : sert à ranger une fonction par besoin sans projet ouvert (D-1415). */
export const everySpace = (): NavGroup[] =>
  SPACE_ORDER.map((key) => ({ key, label: SPACE_LABELS[key], tabs: [...(OWN_TABS[key] ?? []), ...MODULE_SPACES.filter(([, s]) => s === key).map(([k]) => ({ key: `tab:${k}`, label: k }))] }));

/**
 * D-1185 : rubriques rangées sous « Voir N de plus » hors du menu complet. Ce sont des outils ponctuels du projet, jamais ce que la
 * méthode choisie ajoute d'elle-même (invités, visites, achats…). La recherche et les liens y mènent toujours.
 */
const RARE_TABS: ReadonlySet<string> = new Set([
  ...['analyses', 'timesheets', 'dependencies', 'workload', 'resources', 'leveling', 'stakeholders', 'communications', 'surveys', 'forms'],
  ...['diagrams', 'imports', 'followups', 'assistants', 'connectors', 'flows', 'trash'],
].map((k) => `tab:${k}`).concat('baselines', 'history'));
/** Listes de la méthode rangées de même tant qu'elles n'ont rien à montrer. */
const RARE_WHEN_EMPTY: ReadonlySet<string> = new Set([GO_LIVE_TYPE, LESSON_TYPE]);

const MODULE_SPACE: ReadonlyMap<string, ProjectSpace> = new Map(MODULE_SPACES);

/** Onglet qui montre chaque rubrique ajoutée à un projet (clés de `PROJECT_SPACES`, D-783) : il s'ouvre après l'ajout (D-887). */
const ADDED_SPACE_TABS: Readonly<Record<string, string>> = {
  budget: 'finance',
  workload: 'timesheets',
  payments: 'procurement',
  receipts: 'procurement',
  campaigns: 'quality',
  risks: 'raid',
  problems: 'raid',
  assumptions: 'raid',
};
export const tabOfAddedSpace = (space: string): string => ADDED_SPACE_TABS[space] ?? space;

/** Espace d'un onglet de module inconnu du rangement (extension) : d'après son groupe déclaré. */
function declaredGroupSpace(tab: ProjectTab): ProjectSpace {
  const group = tab.group ?? 'suivi';
  if (group === 'pilotage') return 'tableau';
  if (group === 'vues') return 'taches';
  if (group === 'projet') return 'documents';
  return 'fiche';
}

/**
 * Vrai si une copie partielle doit présenter l'onglet « Éléments » (liste complète du périmètre, L5-3b) :
 * la méthode est inconnue ou sans vue retenue, ou un élément détenu n'entre dans aucune vue retenue.
 */
export function copyNeedsElementsTab(def: MethodDefinition, items: readonly Item[]): boolean {
  const copyViews = def.views.filter((v) => v.kind !== 'kanban');
  return copyViews.length === 0 || items.some((i) => !copyViews.some((v) => v.typeKeys.includes(i.typeKey)));
}

export interface ProjectNavInput {
  def: MethodDefinition;
  /** Éléments du périmètre (copie partielle : nécessaires à la décision « Éléments »). */
  items: readonly Item[];
  /** Onglets de module déjà filtrés par `isAvailable` (registre trié) ; vide en copie partielle. */
  moduleTabs: readonly ProjectTab[];
  /** La méthode porte un type « change » : l'onglet « Références du planning » existe (`hasChangeType`). */
  baselines: boolean;
  /** Des propositions de module attendent une décision : l'onglet « Propositions » existe. */
  proposals: boolean;
  /** Réception partielle (`project.copy`) : seules les vues honnêtes, la fiche et l'historique. */
  copy: boolean;
  /** Hors du menu complet (D-815) : les rubriques qui montrent les mêmes éléments n'en font qu'une. */
  merged?: boolean;
}

/**
 * Espaces du menu du projet, dans l'ordre et sans espace vide. La même fonction sert l'écran et les essais : règle unique de
 * rangement, aucun autre calcul ailleurs.
 */
export function projectNavGroups(input: ProjectNavInput): NavGroup[] {
  const { def, copy } = input;
  const buckets = new Map<ProjectSpace, NavTab[]>();
  const push = (space: ProjectSpace, tab: NavTab) => {
    const bucket = buckets.get(space) ?? [];
    bucket.push(tab);
    buckets.set(space, bucket);
  };

  // Copie partielle : les vues kanban sont toujours vides (les éléments d'une copie ne portent pas d'état) — retirées ; jamais
  // d'onglet de module en copie (leurs données ne sont pas rendues en copie : garde doublée, l'appelant n'en fournit pas).
  // Registre unique des décisions (D-317) : quand son onglet est là, la vue de liste « Décisions » de la méthode fait double emploi.
  // D-363 : une vue liste des seules réunions (ou des seuls marchés) devient un onglet interne de l'écran du module quand il est là.
  const modules = copy ? [] : input.moduleTabs;
  const register = modules.some((t) => t.key === 'decisions');
  const moduleKeys = new Set(modules.map((t) => t.key));
  const absorbed = (v: ViewDef) => {
    const holder = registerHolderOf(def, v);
    return holder !== null && moduleKeys.has(holder);
  };
  const views = (copy ? def.views.filter((v) => v.kind !== 'kanban') : def.views).filter((v) => !(register && isDecisionListView(def, v)) && !absorbed(v));
  // D-815 : la rubrique réunie prend la place de la liste ; sans liste jumelle, le module garde la sienne et son nom.
  const twins = (input.merged ? TWIN_SCREENS : []).flatMap((twin) => {
    const list = twinViewOf(def, twin);
    const module = modules.find((t) => t.key === twin.module);
    if (!module || !list || !views.includes(list)) return [];
    const key = `tab:${twin.module}`;
    return [{ module: module.key, list, tab: { key, label: twin.label, aliases: module.label, views: [{ key, label: twin.first }, { key: `view:${list.key}`, label: 'Liste complète' }] } }];
  });
  // UXE-23 : « Lissage » n'a qu'un bouton ; hors du menu complet, c'est un affichage de « Charge ».
  const parts = new Set(input.merged ? Object.entries(PART_SCREENS).flatMap(([main, part]) => (moduleKeys.has(main) && moduleKeys.has(part) ? [part] : [])) : []);
  const work = workViews(def);
  const pushViews = (space: ProjectSpace, only: (v: ViewDef) => boolean = () => true) => {
    for (const v of views) {
      if (viewSpace(def, v) !== space || !only(v)) continue;
      const kind = work.get(v);
      push(space, twins.find((t) => t.list === v)?.tab ?? { key: `view:${v.key}`, label: v.label, ...(kind ? { work: kind } : {}) });
    }
  };
  const pushModules = (space: ProjectSpace) => {
    for (const [k, s] of MODULE_SPACES) {
      if (s !== space || twins.some((x) => x.module === k) || parts.has(k)) continue;
      const t = modules.find((m) => m.key === k);
      if (!t) continue;
      const part = parts.size > 0 ? modules.find((m) => m.key === PART_SCREENS[k]) : undefined;
      const key = `tab:${t.key}`;
      push(space, { key, label: t.label, ...(part ? { aliases: part.label, views: [{ key, label: t.label }, { key: `tab:${part.key}`, label: part.label }] } : {}) });
    }
  };

  // Tableau de bord : ce qui demande l'attention (tableau de bord, points d'avancement, analyses, propositions en attente).
  if (!copy) push('tableau', { key: 'cockpit', label: 'Tableau de bord' });
  pushModules('tableau');
  if (!copy && input.proposals) push('tableau', { key: 'proposals', label: 'Propositions' });

  // Tâches : le travail (liste complète d'une copie, vues de travail de la méthode, sprints, temps).
  if (copy && copyNeedsElementsTab(def, input.items)) push('taches', { key: 'elements', label: 'Éléments' });
  pushViews('taches');
  pushModules('taches');

  // Planning : frise et Gantt, étapes et jalons, listes de jalons, références, dépendances, charge et ressources.
  pushViews('planning', (v) => v.kind === 'timeline');
  if (!copy && def.phases.length > 0) push('planning', { key: 'phases', label: 'Étapes et jalons' });
  pushViews('planning', (v) => v.kind !== 'timeline');
  if (!copy && input.baselines) push('planning', { key: 'baselines', label: 'Références du planning' });
  pushModules('planning');

  // Risques et décisions, Réunions et communication, Budget et achats, Documents : modules d'abord, vues de la méthode ensuite.
  for (const space of ['risques', 'reunions', 'budget', 'documents'] as const) {
    pushModules(space);
    pushViews(space);
  }

  // Fiche projet : la fiche (aussi pour une copie : lecture seule, côté écran), l'historique, puis les outils du projet.
  push('fiche', { key: 'sheet', label: 'Fiche projet' });
  push('fiche', { key: 'history', label: 'Historique' });
  pushViews('fiche');
  pushModules('fiche');

  // Modules inconnus du rangement, dans l'ordre déclaré (registre déjà trié), dans l'espace de leur groupe déclaré.
  for (const t of modules) if (!MODULE_SPACE.has(t.key)) push(declaredGroupSpace(t), { key: `tab:${t.key}`, label: t.label });

  // Une vue de la méthode ne porte jamais le nom exact d'une rubrique voisine (D-877) : « Documents » et « Documents (liste) ».
  const plainName = (label: string) => label.trim().toLocaleLowerCase('fr');
  const named = (tabs: NavTab[]): NavTab[] => {
    const taken = new Set(tabs.filter((t) => !t.key.startsWith('view:')).map((t) => plainName(t.label)));
    return tabs.map((t) => (t.key.startsWith('view:') && taken.has(plainName(t.label)) ? { ...t, label: `${t.label} (liste)` } : t));
  };
  const isRare = (t: NavTab): boolean => {
    if (RARE_TABS.has(t.key)) return true;
    const view = t.key.startsWith('view:') ? def.views.find((v) => `view:${v.key}` === t.key) : undefined;
    return !!view && view.typeKeys.length > 0 && view.typeKeys.every((k) => RARE_WHEN_EMPTY.has(k)) && !input.items.some((i) => !i.deletedAt && view.typeKeys.includes(i.typeKey));
  };
  const ranked = (tabs: NavTab[]): NavTab[] => (input.merged && !copy ? tabs.map((t) => (isRare(t) ? { ...t, rare: true } : t)) : tabs);
  return SPACE_ORDER.filter((k) => buckets.has(k)).map((k) => ({ key: k, label: SPACE_LABELS[k], tabs: ranked(named(buckets.get(k)!)) }));
}

/** Espace qui contient une rubrique, pour l'écran, les essais et la mémoire de session ; `undefined` si absente. */
export function spaceOfTab(groups: readonly NavGroup[], tabKey: string): ProjectSpace | undefined {
  return groups.find((g) => g.tabs.some((t) => holdsTab(t, tabKey)))?.key;
}

/* ------------------------------------------------------- UI-10 : mémoire de navigation de session */

interface ViewSession {
  options: ViewTableOptions;
  /** Dit à l'écran qu'un filtre mémorisé a été remis à zéro ; reste jusqu'au prochain choix de la personne. */
  resetNote: string | null;
}

interface ProjectNavSession {
  /** Sous-onglet ouvert la dernière fois que le projet était affiché (`null` : premier onglet). */
  tab: string | null;
  /** S6 (D-443) : dernière rubrique ouverte dans chaque espace, reprise quand on revient dans cet espace. */
  spaceTabs: Map<ProjectSpace, string>;
  /** Vues dont la personne a levé la condition (D-597). */
  lifted: Set<string>;
  /** Options d'affichage mémorisées par vue Liste. */
  viewOptions: Map<string, ViewSession>;
  /** Filtre commun des quatre vues (TL3, D-84) et la clé sous laquelle il a été posé ; `null` : aucun filtre. */
  filter: { accountKey: string; value: KanbanFilter } | null;
}

const sessions = new Map<string, ProjectNavSession>();

/**
 * Session de repères du projet — les repères des autres projets sont hors périmètre et effacés
 * (changement de projet). Jamais persistée : la Map vit et meurt avec le renderer.
 */
function sessionFor(projectId: string): ProjectNavSession {
  for (const key of sessions.keys()) if (key !== projectId) sessions.delete(key);
  let s = sessions.get(projectId);
  if (!s) {
    s = { tab: null, spaceTabs: new Map(), lifted: new Set(), viewOptions: new Map(), filter: null };
    sessions.set(projectId, s);
  }
  return s;
}

/** Sous-onglet repris à la réouverture du projet dans la session ; `null` : premier onglet. */
export function rememberedNavTab(projectId: string): string | null {
  return sessionFor(projectId).tab;
}

export function rememberNavTab(projectId: string, tab: string, space?: ProjectSpace): void {
  const session = sessionFor(projectId);
  session.tab = tab;
  if (space) session.spaceTabs.set(space, tab);
}

/** V-10 : oublie un onglet dont l'affichage a échoué ; le projet se rouvre alors sur son premier onglet, l'espace sur sa première rubrique. */
export function forgetNavTab(projectId: string, tab: string): void {
  const session = sessionFor(projectId);
  if (session.tab === tab) session.tab = null;
  for (const [space, remembered] of session.spaceTabs) if (remembered === tab) session.spaceTabs.delete(space);
}

/**
 * S6 (D-443) : rubrique ouverte en entrant dans un espace — la dernière ouverte dans cet espace pendant la session si elle y est
 * encore, sinon la première de l'espace.
 */
export function entryTabOf(projectId: string, group: NavGroup): string | undefined {
  const remembered = sessionFor(projectId).spaceTabs.get(group.key);
  return remembered && group.tabs.some((t) => holdsTab(t, remembered)) ? remembered : group.tabs[0]?.key;
}

/**
 * Filtre commun des quatre vues (TL3, D-84), gardé **dans la mémoire de l'écran seulement** (jamais écrit, jamais envoyé) : rendu
 * au retour dans le même projet, vide sinon. Le filtre rendu est
 * reconstruit champ par champ (`normalizeFilter`) ; un autre projet efface celui-ci avec les autres repères (`sessionFor`).
 */
export function rememberedFilter(projectId: string, accountKey: string | null): KanbanFilter {
  const session = sessionFor(projectId);
  if (accountKey === null || session.filter === null) return EMPTY_FILTER;
  if (session.filter.accountKey !== accountKey) {
    session.filter = null;
    return EMPTY_FILTER;
  }
  return normalizeFilter(session.filter.value);
}

/** Mémorise le filtre du projet pour la session ; clé pas encore lue (`null`) : rien n'est mémorisé. */
export function rememberFilter(projectId: string, accountKey: string | null, filter: KanbanFilter): void {
  if (accountKey === null) return;
  sessionFor(projectId).filter = { accountKey, value: normalizeFilter(filter) };
}

/** La personne a-t-elle demandé à tout voir dans cette vue, malgré sa condition (D-597) ? Pour la session. */
export const conditionLifted = (projectId: string, viewKey: string): boolean => sessionFor(projectId).lifted.has(viewKey);

export function liftCondition(projectId: string, viewKey: string, lifted: boolean): void {
  const s = sessionFor(projectId).lifted;
  if (lifted) s.add(viewKey);
  else s.delete(viewKey);
}

/** Dit une fois à l'écran qu'un filtre mémorisé devenu incompatible a été remis à zéro (UI-10). */
export const VIEW_OPTIONS_RESET_NOTE = 'Le tri a été remis à zéro : la colonne choisie n’est plus proposée par cette vue.';

/**
 * Options d'affichage mémorisées d'une vue Liste. Un tri dont la colonne n'est plus proposée par la vue
 * (méthode ou permissions changées) est remis au tri par défaut ; `resetNote` le dit à l'écran, jusqu'au
 * prochain choix de filtre de la personne (`rememberViewOptions`).
 */
export function viewOptions(
  projectId: string,
  viewKey: string,
  validSortKeys: readonly string[],
  /** Départ choisi par la méthode (D-597) ; absent : référence croissante, tout montré. */
  start: ViewTableOptions = DEFAULT_VIEW_TABLE_OPTIONS,
): { options: ViewTableOptions; resetNote: string | null } {
  const session = sessionFor(projectId);
  let entry = session.viewOptions.get(viewKey);
  if (!entry) {
    entry = { options: { ...start, sort: { ...start.sort } }, resetNote: null };
    session.viewOptions.set(viewKey, entry);
  }
  if (!validSortKeys.includes(entry.options.sort.key)) {
    entry.options = { ...entry.options, sort: { ...DEFAULT_VIEW_TABLE_OPTIONS.sort } };
    entry.resetNote = VIEW_OPTIONS_RESET_NOTE;
  }
  // Un tri de plus dont la colonne est partie s'en va sans bruit : le premier tri tient toujours (D-1386).
  const then = entry.options.sortThen;
  if (then?.some((s) => !validSortKeys.includes(s.key))) entry.options = { ...entry.options, sortThen: then.filter((s) => validSortKeys.includes(s.key)) };
  return { options: entry.options, resetNote: entry.resetNote };
}

export function rememberViewOptions(projectId: string, viewKey: string, options: ViewTableOptions): void {
  sessionFor(projectId).viewOptions.set(viewKey, { options, resetNote: null });
}

/**
 * Options d'affichage d'une vue Liste, reprises de la session à l'arrivée et mémorisées à chaque changement.
 * `resetNote` annonce une remise à zéro incompatible ; il disparaît dès que la personne retouche les filtres.
 */
export function useViewTableOptions(projectId: string, viewKey: string, validSortKeys: readonly string[], start?: ViewTableOptions) {
  const [{ options, resetNote }, setState] = useState(() => viewOptions(projectId, viewKey, validSortKeys, start));
  const set = (next: ViewTableOptions) => {
    rememberViewOptions(projectId, viewKey, next);
    setState({ options: next, resetNote: null });
  };
  return { options, set, resetNote };
}

/** Essais : repartir d'une session vide. */
export function clearNavSessionsForTests(): void {
  sessions.clear();
}
