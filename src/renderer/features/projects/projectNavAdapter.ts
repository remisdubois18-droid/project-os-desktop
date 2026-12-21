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
 * autres projets sont effacés au changement de projet, et tous les repères le sont au changement de compte :
 * rien d'un autre compte n'est repris. Un tri mémorisé devenu incompatible (colonne retirée) est remis à
 * zéro, et l'écran le dit.
 */
import { useState } from 'react';
import { isDecisionListView } from '../../../core/decisions';
import { registerHolderOf } from '../../../core/ui/register-views';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../core/contracts/method';
import { findType } from '../../../core/domain/method-model';
import { resolveMenuBlock } from '../../../core/methods/menu-block';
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
}

/** Un espace du menu du projet et ses rubriques, dans l'ordre. */
export interface NavGroup {
  key: ProjectSpace;
  label: string;
  tabs: NavTab[];
}

/**
 * Espace d'une vue de la méthode, d'après les traits de **tous** ses types déclarés et sa forme : réunions → Réunions ; documents →
 * Documents ; décisions, risques ou changements → Risques et décisions ; lignes de coût ou marchés → Budget ; jalons livrés (mises en
 * production) → Documents ; frise → Planning ; tout le reste (actions, livrables, kanban, calendrier) → Tâches.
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
  if (all('milestone') && !types.some((t) => t.traits.includes('action') || t.traits.includes('deliverable'))) return 'documents';
  return 'taches';
}

/** U1 (audit du 18/12/2026) : vue liste dont tous les types sont des tâches (trait « action ») — la rubrique d'entrée de l'espace « Tâches ». */
export function isTaskListView(def: MethodDefinition, view: ViewDef): boolean {
  if (view.kind !== 'list' || view.typeKeys.length === 0) return false;
  return view.typeKeys.every((k) => findType(def, k)?.traits.includes('action') === true);
}

/** Espace de chaque onglet de module connu ; l'ordre de la liste est l'ordre dans l'espace. */
const MODULE_SPACES: readonly (readonly [string, ProjectSpace])[] = [
  ['reports', 'tableau'],
  ['analyses', 'tableau'],
  ['agile', 'taches'],
  ['timesheets', 'taches'],
  // Audit du 18/12/2026 (REG-07, REG-14) : les dates réelles de fin se cherchent avec les dates, pas avec les changements.
  ['actual-ends', 'planning'],
  ['dependencies', 'planning'],
  ['workload', 'planning'],
  ['resources', 'planning'],
  ['leveling', 'planning'],
  ['raid', 'risques'],
  ['decisions', 'risques'],
  ['changes', 'risques'],
  ['meetings', 'reunions'],
  ['stakeholders', 'reunions'],
  ['communications', 'reunions'],
  ['surveys', 'reunions'],
  ['finance', 'budget'],
  ['procurement', 'budget'],
  ['documents', 'documents'],
  ['diagrams', 'documents'],
  ['quality', 'documents'],
  ['imports', 'documents'],
  ['assistants', 'fiche'],
  ['connectors', 'fiche'],
  ['trash', 'fiche'],
];
const MODULE_SPACE: ReadonlyMap<string, ProjectSpace> = new Map(MODULE_SPACES);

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
  /** La méthode porte un type « change » : l'onglet « Références » existe (`hasChangeType`). */
  baselines: boolean;
  /** Des propositions de module attendent une décision : l'onglet « Propositions » existe. */
  proposals: boolean;
  /** Réception partielle (`project.copy`) : seules les vues honnêtes, la fiche et l'historique. */
  copy: boolean;
  /**
   * D6 (D-479) : réglage « Afficher les outils avancés » (éteint si absent), rubrique demandée (gardée au menu même rangée : un lien
   * n'aboutit jamais à une autre page) et modules qui ont des données pour le projet (`ProjectContext.moduleData`).
   */
  advanced?: { on: boolean; keep?: string | null; moduleData?: Readonly<Record<string, boolean>> };
}

/**
 * Espaces du menu du projet, dans l'ordre et sans espace vide. La même fonction sert l'écran et les essais : règle unique de
 * rangement, aucun autre calcul ailleurs.
 *
 * D6 (audit du 18/12/2026, REG-01, D-479) : une méthode qui range des rubriques (`modules.menu`, Méthode simple 1.15.0) ne les montre
 * que si « Afficher les outils avancés » est allumé — sauf la rubrique demandée et celle qui porte déjà des données du projet (rien ne
 * disparaît d'un projet qui s'en sert). Tant que le réglage est éteint, une rubrique peut porter un nom plus simple (`simpleLabels`).
 */
export function projectNavGroups(input: ProjectNavInput): NavGroup[] {
  return arrangeAdvanced(input, allNavGroups(input)).groups;
}

/** D6 : rubriques rangées par la méthode et cachées en ce moment (nombre dit sous la case « Afficher les outils avancés »). */
export function hiddenAdvancedTabs(input: ProjectNavInput): NavTab[] {
  return arrangeAdvanced(input, allNavGroups(input)).hidden;
}

/** D6 : vrai si la méthode range des rubriques ou montre des écrans simples (la case « Afficher les outils avancés » est alors utile). */
export function methodHasAdvancedTools(def: MethodDefinition): boolean {
  const block = resolveMenuBlock(def);
  return block !== null && (block.advanced.size > 0 || block.simpleScreens.size > 0);
}

function arrangeAdvanced(input: ProjectNavInput, groups: NavGroup[]): { groups: NavGroup[]; hidden: NavTab[] } {
  const block = resolveMenuBlock(input.def);
  if (!block || input.advanced?.on === true) return { groups, hidden: [] };
  const keep = input.advanced?.keep ?? null;
  const moduleData = input.advanced?.moduleData ?? {};
  const present = new Set(input.items.filter((i) => !i.deletedAt).map((i) => i.typeKey));
  const holdsData = (key: string, types: readonly string[]): boolean => {
    if (types.some((t) => present.has(t))) return true;
    if (key.startsWith('view:')) return input.def.views.find((v) => `view:${v.key}` === key)?.typeKeys.some((t) => present.has(t)) === true;
    return moduleData[key.slice('tab:'.length)] === true;
  };
  const hidden: NavTab[] = [];
  const out = groups
    .map((g) => ({
      ...g,
      tabs: g.tabs
        .filter((t) => {
          const types = block.advanced.get(t.key);
          if (types === undefined || t.key === keep || holdsData(t.key, types)) return true;
          hidden.push(t);
          return false;
        })
        .map((t) => {
          const label = block.simpleLabels.get(t.key);
          return label ? { ...t, label } : t;
        }),
    }))
    .filter((g) => g.tabs.length > 0);
  return { groups: out, hidden };
}

function allNavGroups(input: ProjectNavInput): NavGroup[] {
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
  const pushViews = (space: ProjectSpace) => {
    const inSpace = views.filter((v) => viewSpace(def, v) === space);
    // U1 (audit du 18/12/2026, TRV-04, PIL-03) : l'espace « Tâches » s'ouvre sur la liste des tâches (première vue liste des seuls types
    // « action »), jamais sur les livrables ; les autres vues gardent l'ordre de la méthode.
    const first = space === 'taches' ? inSpace.find((v) => isTaskListView(def, v)) : undefined;
    for (const v of first ? [first, ...inSpace.filter((x) => x !== first)] : inSpace) push(space, { key: `view:${v.key}`, label: v.label });
  };
  const pushModules = (space: ProjectSpace) => {
    for (const [k, s] of MODULE_SPACES) {
      if (s !== space) continue;
      const t = modules.find((m) => m.key === k);
      if (t) push(space, { key: `tab:${t.key}`, label: t.label });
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

  // Planning : frise et Gantt, étapes et jalons, références, dépendances, charge et ressources.
  pushViews('planning');
  if (!copy && def.phases.length > 0) push('planning', { key: 'phases', label: 'Étapes et jalons' });
  if (!copy && input.baselines) push('planning', { key: 'baselines', label: 'Références' });
  pushModules('planning');

  // Risques et décisions, Réunions et communication, Budget et achats, Documents : modules d'abord, vues de la méthode ensuite.
  for (const space of ['risques', 'reunions', 'budget', 'documents'] as const) {
    pushModules(space);
    pushViews(space);
  }

  // Fiche projet : la fiche (aussi pour une copie : lecture seule, côté écran), l'historique, puis les outils du projet.
  push('fiche', { key: 'sheet', label: 'Fiche projet' });
  push('fiche', { key: 'history', label: 'Historique' });
  pushModules('fiche');

  // Modules inconnus du rangement, dans l'ordre déclaré (registre déjà trié), dans l'espace de leur groupe déclaré.
  for (const t of modules) if (!MODULE_SPACE.has(t.key)) push(declaredGroupSpace(t), { key: `tab:${t.key}`, label: t.label });

  return SPACE_ORDER.filter((k) => buckets.has(k)).map((k) => ({ key: k, label: SPACE_LABELS[k], tabs: buckets.get(k)! }));
}

/** Espace qui contient une rubrique, pour l'écran, les essais et la mémoire de session ; `undefined` si absente. */
export function spaceOfTab(groups: readonly NavGroup[], tabKey: string): ProjectSpace | undefined {
  return groups.find((g) => g.tabs.some((t) => t.key === tabKey))?.key;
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
  /** Options d'affichage mémorisées par vue Liste. */
  viewOptions: Map<string, ViewSession>;
  /** Filtre commun des quatre vues (TL3, D-84) et la clé du compte sous laquelle il a été posé ; `null` : aucun filtre. */
  filter: { accountKey: string; value: KanbanFilter } | null;
}

const sessions = new Map<string, ProjectNavSession>();
/** Empreinte du compte observé (« local », `account:<id>`) ; `undefined` tant que le compte n'est pas lu. */
let observedScope: string | undefined;

/**
 * Session de repères du projet — les repères des autres projets sont hors périmètre et effacés
 * (changement de projet). Jamais persistée : la Map vit et meurt avec le renderer.
 */
function sessionFor(projectId: string): ProjectNavSession {
  for (const key of sessions.keys()) if (key !== projectId) sessions.delete(key);
  let s = sessions.get(projectId);
  if (!s) {
    s = { tab: null, spaceTabs: new Map(), viewOptions: new Map(), filter: null };
    sessions.set(projectId, s);
  }
  return s;
}

/**
 * Compare l'empreinte du compte courant à la dernière observée. À un changement, tous les repères de session
 * sont effacés — rien de l'ancien compte n'est repris. `null` (compte pas encore lu) : aucun effet.
 * Renvoie vrai quand un effacement a eu lieu.
 */
export function navScopeChanged(accountKey: string | null): boolean {
  if (accountKey === null) return false;
  if (observedScope === undefined) {
    observedScope = accountKey;
    return false;
  }
  if (observedScope === accountKey) return false;
  observedScope = accountKey;
  sessions.clear();
  return true;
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

/**
 * S6 (D-443) : rubrique ouverte en entrant dans un espace — la dernière ouverte dans cet espace pendant la session si elle y est
 * encore, sinon la première de l'espace.
 */
export function entryTabOf(projectId: string, group: NavGroup): string | undefined {
  const remembered = sessionFor(projectId).spaceTabs.get(group.key);
  return remembered && group.tabs.some((t) => t.key === remembered) ? remembered : group.tabs[0]?.key;
}

/**
 * Filtre commun des quatre vues (TL3, D-84), gardé **dans la mémoire de l'écran seulement** (jamais écrit, jamais envoyé) : rendu
 * au retour dans le même projet sous le même compte, vide sinon. La clé du compte est comparée ici : l'effacement ne dépend pas de
 * `navScopeChanged` (appelée après le premier rendu) — le texte tapé par un autre compte n'est jamais rendu. Le filtre rendu est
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

/** Mémorise le filtre du projet pour la session ; compte pas encore lu (`null`) : rien n'est mémorisé. */
export function rememberFilter(projectId: string, accountKey: string | null, filter: KanbanFilter): void {
  if (accountKey === null) return;
  sessionFor(projectId).filter = { accountKey, value: normalizeFilter(filter) };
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
): { options: ViewTableOptions; resetNote: string | null } {
  const session = sessionFor(projectId);
  let entry = session.viewOptions.get(viewKey);
  if (!entry) {
    entry = { options: { ...DEFAULT_VIEW_TABLE_OPTIONS, sort: { ...DEFAULT_VIEW_TABLE_OPTIONS.sort } }, resetNote: null };
    session.viewOptions.set(viewKey, entry);
  }
  if (!validSortKeys.includes(entry.options.sort.key)) {
    entry.options = { ...entry.options, sort: { ...DEFAULT_VIEW_TABLE_OPTIONS.sort } };
    entry.resetNote = VIEW_OPTIONS_RESET_NOTE;
  }
  return { options: entry.options, resetNote: entry.resetNote };
}

export function rememberViewOptions(projectId: string, viewKey: string, options: ViewTableOptions): void {
  sessionFor(projectId).viewOptions.set(viewKey, { options, resetNote: null });
}

/**
 * Options d'affichage d'une vue Liste, reprises de la session à l'arrivée et mémorisées à chaque changement.
 * `resetNote` annonce une remise à zéro incompatible ; il disparaît dès que la personne retouche les filtres.
 */
export function useViewTableOptions(projectId: string, viewKey: string, validSortKeys: readonly string[]) {
  const [{ options, resetNote }, setState] = useState(() => viewOptions(projectId, viewKey, validSortKeys));
  const set = (next: ViewTableOptions) => {
    rememberViewOptions(projectId, viewKey, next);
    setState({ options: next, resetNote: null });
  };
  return { options, set, resetNote };
}

/** Essais : repartir d'une session vide. */
export function clearNavSessionsForTests(): void {
  sessions.clear();
  observedScope = undefined;
}
