/**
 * CH-70, tranche B.1 (UI-06, UI-10) — adaptateur de présentation des rubriques d'un projet et mémoire de
 * navigation de la session.
 *
 * UI-06 « Projet en six familles » : la même liste d'onglets (clés, libellés, versions conservées) est rangée
 * en six familles — Synthèse, Travail, Pilotage, Réunions, Documents, Projet. Le contrat partagé
 * `ProjectTabGroup` (pilotage / vues / suivi / projet) n'est pas modifié : la correspondance est faite ici,
 * dans la zone du chantier U. Les familles vides sont masquées. Un onglet de module dont le groupe déclaré
 * n'a pas de famille connue garde un repli visible (« groupe:<groupe> », nommé d'après le groupe). Les clés
 * d'onglets restent celles consommées par `showTab`, `showView`, `initialTab` et les liens réunions/portefeuille
 * (`tab:<clé>` pour les modules, `view:<clé>` pour les vues, clé nue pour les rubriques propres à l'écran).
 *
 * UI-10 « Repères entre vues et fiche » : le dernier sous-onglet ouvert et les options des vues Liste
 * (recherche, masquage des éléments terminés, tri) sont gardés en mémoire **pour la session seulement** —
 * aucune persistance au redémarrage, aucun `localStorage`, aucun stockage `ui.*` nouveau. Les repères des
 * autres projets sont effacés au changement de projet, et tous les repères le sont au changement de compte :
 * rien d'un autre compte n'est repris. Un tri mémorisé devenu incompatible (colonne retirée) est remis à
 * zéro, et l'écran le dit.
 */
import { isDecisionListView } from '../../../core/decisions';
import { useState } from 'react';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../core/contracts/method';
import { findType } from '../../../core/domain/method-model';
import { DEFAULT_VIEW_TABLE_OPTIONS, type ViewTableOptions } from '../../../core/domain/view-table';
import type { ProjectTab } from '../types';
import { EMPTY_FILTER, normalizeFilter, type KanbanFilter } from './views/kanban-filter';

/* ------------------------------------------------------------------ UI-06 : six familles */

/** Familles de présentation de l'écran du projet, dans l'ordre affiché (section 2 du cahier). */
export type ProjectNavFamily = 'synthese' | 'travail' | 'pilotage' | 'reunions' | 'documents' | 'projet';

const FAMILY_ORDER: readonly ProjectNavFamily[] = ['synthese', 'travail', 'pilotage', 'reunions', 'documents', 'projet'];

export const FAMILY_LABELS: Record<ProjectNavFamily, string> = {
  synthese: 'Synthèse',
  travail: 'Travail',
  pilotage: 'Pilotage',
  reunions: 'Réunions',
  documents: 'Documents',
  projet: 'Projet',
};

export interface NavTab {
  key: string;
  label: string;
}

/** Un groupe d'onglets tel que rendu par `TabGroups` : famille connue ou repli `groupe:<groupe>`. */
export interface NavGroup {
  key: string;
  label: string;
  tabs: NavTab[];
}

/** Famille d'une vue de la méthode : réunions / documents quand **tous** ses types déclarés portent le trait,
 *  Travail sinon (vue mixte ou inconnue garde son nom dans Travail). */
export function viewNavFamily(def: MethodDefinition, view: ViewDef): ProjectNavFamily {
  const types = view.typeKeys.flatMap((k) => {
    const t = findType(def, k);
    return t ? [t] : [];
  });
  if (types.length > 0 && types.every((t) => t.traits.includes('meeting'))) return 'reunions';
  if (types.length > 0 && types.every((t) => t.traits.includes('document'))) return 'documents';
  return 'travail';
}

/**
 * Famille d'un onglet de module : le module réunions et le module documents rejoignent leur famille dédiée ;
 * les groupes déclarés `pilotage` / `vues` / `projet` mènent à Pilotage / Travail / Projet ; tout autre groupe
 * (`suivi` historique ou groupe inconnu) prend une rubrique de repli `groupe:<groupe>` nommée d'après lui.
 */
function moduleTabGroupKey(tab: ProjectTab): string {
  if (tab.key === 'meetings') return 'reunions';
  if (tab.key === 'documents') return 'documents';
  if (tab.key === 'diagrams') return 'documents';
  const group = tab.group ?? 'suivi';
  if (group === 'pilotage') return 'pilotage';
  if (group === 'vues') return 'travail';
  if (group === 'projet') return 'projet';
  return `groupe:${group}`;
}

/** Libellé d'une famille de repli : groupe historique traduit, autre groupe nommé d'après sa clé déclarée. */
function fallbackGroupLabel(groupKey: string): string {
  const name = groupKey.slice('groupe:'.length);
  if (name === 'suivi') return 'Suivi';
  return name.charAt(0).toUpperCase() + name.slice(1);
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
}

/**
 * Familles d'onglets de l'écran du projet, ordonnées et sans famille vide. La même fonction sert l'écran et
 * les essais : règle unique de rangement, aucun autre calcul de familles ailleurs.
 */
export function projectNavGroups(input: ProjectNavInput): NavGroup[] {
  const { def, copy } = input;
  const buckets = new Map<string, NavTab[]>();
  const push = (family: string, tab: NavTab) => {
    const bucket = buckets.get(family) ?? [];
    bucket.push(tab);
    buckets.set(family, bucket);
  };

  // Copie partielle : les vues kanban sont toujours vides (les éléments d'une copie ne portent pas d'état) —
  // retirées comme aujourd'hui ; les autres vues restent rangées selon leurs types.
  // Registre unique des décisions (D-317) : quand son onglet est là, la vue de liste « Décisions » de la méthode (éléments de trait
  // `decision` seuls) fait double emploi et n'est plus proposée ; le registre crée et ouvre aussi ces éléments.
  const register = input.moduleTabs.some((t) => t.key === 'decisions');
  const views = (copy ? def.views.filter((v) => v.kind !== 'kanban') : def.views).filter((v) => !(register && isDecisionListView(def, v)));
  const viewsByFamily = new Map<ProjectNavFamily, ViewDef[]>();
  for (const v of views) {
    const f = viewNavFamily(def, v);
    viewsByFamily.set(f, [...(viewsByFamily.get(f) ?? []), v]);
  }
  const viewTabs = (f: ProjectNavFamily) => (viewsByFamily.get(f) ?? []).map((v) => ({ key: `view:${v.key}`, label: v.label }));

  if (!copy) push('synthese', { key: 'cockpit', label: 'Tableau de bord' });

  if (copy && copyNeedsElementsTab(def, input.items)) push('travail', { key: 'elements', label: 'Éléments' });
  for (const t of viewTabs('travail')) push('travail', t);

  if (!copy) {
    if (def.phases.length > 0) push('pilotage', { key: 'phases', label: 'Étapes et jalons' });
    if (input.baselines) push('pilotage', { key: 'baselines', label: 'Références' });
  }

  // Fiche projet et historique ouvrent la famille Projet (aussi pour une copie : lecture seule, côté écran).
  push('projet', { key: 'sheet', label: 'Fiche projet' });
  push('projet', { key: 'history', label: 'Historique' });

  // Onglets de modules dans l'ordre déclaré (registre déjà trié), rangés chacun dans sa famille. Jamais en
  // copie partielle : leurs données ne sont pas rendues en copie (garde doublée, l'appelant n'en fournit pas).
  if (!copy) for (const t of input.moduleTabs) push(moduleTabGroupKey(t), { key: `tab:${t.key}`, label: t.label });

  if (!copy && input.proposals) push('pilotage', { key: 'proposals', label: 'Propositions' });

  // Registres au second niveau : les vues de réunions et de documents suivent l'onglet du module correspondant.
  for (const t of viewTabs('reunions')) push('reunions', t);
  for (const t of viewTabs('documents')) push('documents', t);

  // Six familles dans l'ordre prévu, replis ensuite dans leur ordre d'apparition ; familles vides masquées.
  const fallbacks = [...buckets.keys()].filter((k) => !(FAMILY_ORDER as readonly string[]).includes(k));
  return [...FAMILY_ORDER, ...fallbacks]
    .filter((k) => buckets.has(k))
    .map((k) => ({
      key: k,
      label: (FAMILY_ORDER as readonly string[]).includes(k) ? FAMILY_LABELS[k as ProjectNavFamily] : fallbackGroupLabel(k),
      tabs: buckets.get(k)!,
    }));
}

/** Famille qui contient un onglet, pour les essais et la mémoire de session ; `undefined` si absent. */
export function familyOfTab(groups: readonly NavGroup[], tabKey: string): string | undefined {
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
    s = { tab: null, viewOptions: new Map(), filter: null };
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

export function rememberNavTab(projectId: string, tab: string): void {
  sessionFor(projectId).tab = tab;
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
