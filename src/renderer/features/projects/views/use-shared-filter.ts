/**
 * Filtre commun des vues d'un projet (TL3, UC-16 ; D-66, D-84) : un seul état par projet, gardé dans la mémoire de l'écran
 * (`projectNavAdapter.ts`) tant que l'application reste ouverte et que la personne reste dans le projet, sous le même compte.
 * Il ne change aucune donnée, n'envoie rien, n'écrit rien, et n'entre dans aucun nombre du projet.
 *
 * `computeFilterContext` (pur) construit ce que le filtre lit d'un élément, **à un seul endroit** : le retard est celui du
 * tableau (échéance du noyau, plus l'échéance dépassée d'une carte sans étapes de TL1), la marque « Terminé » n'est lue que si elle
 * est lisible (sinon « terminé » ne masque rien), la personne de l'écran vient de `use-current-person.ts`.
 */
import { keyForWindow } from '../../../components/covering-window';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../../core/contracts/method';
import { cardHasDoneBox, markedOnBoard, type BoardDoneRecord } from '../../../../core/domain/board-done';
import { cardDatePassedIds } from '../../../../core/domain/card-dates';
import { toIsoDate } from '../../../../core/domain/dates';
import { overdueIds } from '../../../components/overdue';
import { aliasChoice, usePeople } from '../../../components/people-context';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';
import { readFilterShortcutSetting, writeFilterShortcutSetting } from './filter-shortcut-setting';
import { rememberFilter, rememberedFilter } from '../projectNavAdapter';
import { EMPTY_FILTER, applyToItems, followPeople, hiddenCount, isFilterActive, makeFilterEnv, peopleIn, pruneLabelIds, shortcutAction, type FilterEnv, type KanbanFilter } from './kanban-filter';
import { KEYS_NOTHING, keysCleared, type FilterNoun } from './kanban-filter-messages';
import type { KanbanFilterBarProps } from './KanbanFilterBar';
import { useCurrentPerson } from './use-current-person';
import { useItemColors, type ItemColors } from '../colors/use-item-colors';
import { useFilterFields } from './use-filter-fields';
import { useViewCondition } from './use-view-condition';
import { useDoneState } from './use-done-state';
import { useLabelsState, type LabelsUiState } from './use-labels-state';
import { useArchiveState } from './use-archive-state';
import { withoutArchived } from '../../../../core/domain/board-archive';
import { projectWritable } from '../../../../core/domain/project-writable';

export interface FilterContext {
  /** Retard du noyau (`overdueIds`) : celui que les cartes marquent. */
  late: ReadonlySet<string>;
  /** Échéance dépassée d'une carte sans étapes (TL1) : une indication du tableau, jamais un retard du projet. */
  datePassed: ReadonlySet<string>;
  /** « En retard » du filtre : `late` ∪ `datePassed`, le même pour toutes les vues. */
  lateOnBoard: ReadonlySet<string>;
  /** Cartes terminées parmi celles qui portent la case dans CETTE vue ; vide si la marque n'est pas lue. */
  doneIds: ReadonlySet<string>;
  /** Cartes de la vue qui peuvent porter la marque. */
  boxCards: number;
  env: FilterEnv;
}

export interface FilterContextArgs {
  def: MethodDefinition;
  /** Éléments de la vue. */
  items: readonly Item[];
  /** Tous les éléments du projet (le retard du noyau se calcule sur eux). */
  allItems: readonly Item[];
  assignments: readonly { itemId: string; labelId: string }[];
  today: string;
  me: string | null;
  doneRows: readonly BoardDoneRecord[];
  /** La marque ne se lit pas ici : copie partielle, ou aucun type de la vue ne la porte. */
  doneLimited?: boolean;
  /** La marque est chargée. */
  doneReady: boolean;
  /** Nom d'aujourd'hui d'une personne (`SharedFilter.currentName`). */
  currentName?: (name: string) => string;
}

export function computeFilterContext(a: FilterContextArgs): FilterContext {
  const late = overdueIds(a.def, a.allItems as Item[], a.today);
  const withBox = a.items.filter((i) => cardHasDoneBox(a.def, i.typeKey));
  const doneReadable = !a.doneLimited && a.doneReady;
  const doneIds: ReadonlySet<string> = a.doneLimited ? new Set<string>() : markedOnBoard(a.doneRows, withBox.map((i) => i.id));
  const datePassed = cardDatePassedIds(a.def, a.items, a.today, doneIds, doneReadable, late);
  const lateOnBoard: ReadonlySet<string> = datePassed.size === 0 ? late : new Set([...late, ...datePassed]);
  const env: FilterEnv = makeFilterEnv({ def: a.def, items: a.allItems, assignments: a.assignments, late: lateOnBoard, today: a.today, me: a.me, currentName: a.currentName });
  // « Terminé » ne masque rien quand la marque n'est pas lisible ici (copie, en chargement, ou aucun type de la vue ne la porte).
  if (doneReadable && withBox.length > 0) env.doneIds = doneIds;
  return { late, datePassed, lateOnBoard, doneIds, boxCards: withBox.length, env };
}

export interface SharedFilter {
  /** Filtre en vigueur (étiquettes disparues retirées). */
  filter: KanbanFilter;
  setFilter: (next: KanbanFilter) => void;
  clear: () => void;
  active: boolean;
  /** Étiquettes retirées du filtre parce qu'elles n'existent plus (pour l'annonce). */
  removedLabelIds: string[];
  /** Personne de l'écran (« Mes cartes ») ; `null` : inconnue. */
  me: string | null;
  /** Nom d'aujourd'hui d'une personne renommée ou fusionnée ; les autres noms tels quels. */
  currentName: (name: string) => string;
}

/**
 * État du filtre du projet. `knownLabelIds` : les étiquettes qui existent (`null` : non lues, le filtre est laissé tel quel).
 * Le compte est lu une fois ; tant qu'il n'est pas lu, le filtre est vide.
 */
export function useSharedFilter(projectId: string, knownLabelIds: readonly string[] | null): SharedFilter {
  const scope = useCurrentPerson();
  const [, setTick] = useState(0);
  const key = scope.accountKey;
  const stored = rememberedFilter(projectId, key);
  const people = usePeople() ?? [];
  const currentName = (name: string) => aliasChoice(name, people)?.name ?? name;
  const { filter, removed } = pruneLabelIds(followPeople(stored, currentName), knownLabelIds);
  const setFilter = (next: KanbanFilter) => {
    rememberFilter(projectId, key, next);
    setTick((t) => t + 1);
  };
  const removedKey = removed.join(',');
  const latest = useRef({ filter, setFilter });
  latest.current = { filter, setFilter };
  useEffect(() => {
    if (removedKey !== '') latest.current.setFilter(latest.current.filter);
  }, [removedKey]);
  return { filter, setFilter, clear: () => setFilter(EMPTY_FILTER), active: isFilterActive(filter), removedLabelIds: removed, me: scope.me, currentName };
}

export interface FilterKeys {
  /** Touches actives : vrai seulement une fois le réglage du poste lu. */
  enabled: boolean;
  /** Le réglage a été lu : sans lecture, la case n'est pas proposée et les touches restent coupées. */
  readable: boolean;
  /** Dernière annonce (« Filtre effacé… », « Aucun filtre à effacer. »), pour la région `role="status"`. */
  notice: string;
  onToggle: (enabled: boolean) => void;
}

const NOTICE_MS = 6000;

/**
 * Touches `f` (ouvrir le filtre) et `x` (l'effacer) d'une vue (TL3). Le gestionnaire se pose sur le cadre de la vue (jamais
 * `window`) : la touche n'agit que si un contrôle de la vue, ou le cadre lui-même, a le focus. Le réglage du poste est lu une fois ;
 * en cas d'échec, les touches restent coupées. Ouvrir donne d'abord le focus au
 * bouton « Filtrer » : la fenêtre le rend à sa fermeture. Effacer passe par le bouton « Effacer » du bandeau (qui rend le focus à « Filtrer »).
 */
export function useFilterKeys(active: boolean, what: FilterNoun): { frameProps: { tabIndex: -1; onKeyDown: (e: KeyboardEvent<HTMLElement>) => void }; keys: FilterKeys } {
  const [setting, setSetting] = useState<{ enabled: boolean; readable: boolean }>({ enabled: false, readable: false });
  const [notice, setNotice] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    let live = true;
    readFilterShortcutSetting()
      .then((r) => {
        if (live && r) setSetting({ enabled: r.enabled, readable: true });
      })
      .catch(() => undefined);
    return () => {
      live = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);
  const say = (text: string) => {
    setNotice(text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(''), NOTICE_MS);
  };
  const onToggle = (enabled: boolean) => {
    // La case suit l'écriture faite au poste, pas le clic.
    writeFilterShortcutSetting(enabled)
      .then((r) => {
        if (r) setSetting({ enabled: r.enabled, readable: true });
      })
      .catch(() => undefined);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const action = shortcutAction(
      { key: e.key, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey, repeat: e.repeat, isComposing: e.nativeEvent.isComposing, target: e.target as HTMLElement },
      setting.enabled,
      keyForWindow(e.target),
    );
    if (!action) return;
    const frame = e.currentTarget;
    if (action === 'open') {
      const button = frame.querySelector<HTMLElement>('[data-testid="kanban-filter-open"]');
      if (!button) return;
      e.preventDefault();
      button.focus();
      button.click();
      return;
    }
    e.preventDefault();
    if (!active) {
      say(KEYS_NOTHING);
      return;
    }
    frame.querySelector<HTMLElement>('[data-testid="kanban-filter-clear"]')?.click();
    say(keysCleared(what));
  };
  return { frameProps: { tabIndex: -1, onKeyDown }, keys: { enabled: setting.enabled, readable: setting.readable, notice, onToggle } };
}

/**
 * Ce que le filtre lit pour une vue autre que le Kanban, et seulement quand cela sert : les étiquettes ne se lisent pas en copie
 * partielle ; la marque « Terminé » ne se lit que si un type de la vue peut la porter (et jamais en copie).
 */
export function viewFilterReads(a: { def: MethodDefinition; typeKeys: readonly string[]; copy: boolean }): { labels: boolean; done: boolean } {
  return { labels: !a.copy, done: !a.copy && a.typeKeys.some((k) => cardHasDoneBox(a.def, k)) };
}

export interface ViewFilter {
  /** Éléments gardés par le filtre, dans l'ordre reçu. */
  kept: Item[];
  /** Éléments de la vue avant le filtre et la condition, sans les archivés. */
  unarchived: readonly Item[];
  /** Éléments masqués par le filtre. */
  hidden: number;
  /** Cartes archivées retirées de la vue (T4a) : ce n'est pas un filtre, « Effacer » ne les rend pas ; la mention les compte. */
  archived: number;
  /** Cartes sans statuts dont l'échéance est passée (« Échéance dépassée » du tableau). */
  datePassed: ReadonlySet<string>;
  /** Un critère de la personne est renseigné. */
  active: boolean;
  /** L'écran ne montre pas tout : filtre de la personne, ou condition de la vue (D-597). */
  narrowed: boolean;
  /** Seule la condition de la vue cache quelque chose. */
  byView: boolean;
  /** La condition de la vue ne laisse rien à montrer (`shown` : ce que la vue sait dessiner) : « Effacer » n'y changerait rien. */
  viewEmpties: (shown?: (item: Item) => boolean) => boolean;
  /** Éléments que la condition laisse passer : ce que « Effacer » ferait revoir. */
  allowed: readonly Item[];
  /** Ce que la barre reçoit : `<KanbanFilterBar {...barProps} />`. */
  barProps: KanbanFilterBarProps;
  /** À poser sur le cadre de la vue : `<div {...frameProps}>` (focalisable, reçoit les touches `f` et `x`). */
  frameProps: ReturnType<typeof useFilterKeys>['frameProps'];
  /** Étiquettes que le filtre lit déjà (T8) : la Liste les montre sans relire les étiquettes. Lecture seule, aucune lecture de plus. */
  labels: LabelsUiState;
  /** Couleurs selon une condition (D-1092) ; la vue qui les montre les passe aussi à sa barre. */
  colors: ItemColors;
}

/** Le même tableau tant qu'il a les mêmes éléments dans le même ordre : ce que la vue en calcule (tri, groupes) ne se refait pas à chaque rendu. */
function useSameRows(rows: Item[]): Item[] {
  const held = useRef(rows);
  if (held.current.length !== rows.length || rows.some((i, at) => i !== held.current[at])) held.current = rows;
  return held.current;
}

/**
 * Le filtre commun dans la Liste, le Calendrier et le Planning (TL3). Il ne fait que cacher des éléments sur cet écran : aucune
 * écriture, aucun événement, aucun nombre du projet. `items` : les éléments de la vue, avant tout filtre.
 */
export function useViewFilter(ctx: ProjectContext, view: ViewDef, items: readonly Item[]): ViewFilter {
  const { typeKeys } = view;
  const def = ctx.method.definition;
  const copy = isCopy(ctx.project);
  const readOnly = !projectWritable(ctx.project);
  const reads = viewFilterReads({ def, typeKeys, copy });
  const labels = useLabelsState(ctx, readOnly);
  const done = useDoneState({ projectId: ctx.project.id, readOnly, copy: !reads.done });
  const known = labels.state?.labels ?? null;
  const shared = useSharedFilter(ctx.project.id, known ? known.map((l) => l.id) : null);
  // Archive (T4a) : un second critère, hors filtre, au même point d'application. Aucune écriture ici (readOnly) ; une copie partielle
  // ou un projet sans vue Kanban ne masquent rien.
  const archive = useArchiveState({ projectId: ctx.project.id, readOnly: true, copy });
  const unarchived = withoutArchived(items, archive.hidden);
  const condition = useViewCondition(ctx, view, unarchived);
  const today = toIsoDate(new Date());
  const rules = useFilterFields({ ctx, typeKeys, labels: known, filter: shared.filter, today, currentName: shared.currentName });
  const { env, datePassed } = computeFilterContext({
    def,
    items: unarchived,
    allItems: ctx.items,
    assignments: labels.state?.assignments ?? [],
    today,
    me: shared.me,
    doneRows: done.rows,
    doneLimited: !reads.done,
    doneReady: done.ready,
    currentName: shared.currentName,
  });
  const colors = useItemColors({ ctx, info: rules.info, typeKeys, assignments: labels.state?.assignments, archived: archive.hidden, today });
  const { frameProps, keys } = useFilterKeys(shared.active, 'éléments');
  if (condition.onlyIf) env.onlyIf = condition.onlyIf;
  env.holds = rules.holds;
  const kept = useSameRows(applyToItems(unarchived, shared.filter, env));
  const hidden = hiddenCount(unarchived, shared.filter, env);
  const allowed = condition.onlyIf ? unarchived.filter(condition.onlyIf) : unarchived;
  const boxes = reads.done ? unarchived.filter((i) => cardHasDoneBox(def, i.typeKey)).length : 0;
  return {
    kept,
    unarchived,
    hidden,
    // Toutes les cartes archivées de la vue, que la recherche de la Liste les retienne ou non : la mention dit ce que l'archive masque.
    archived: archive.hidden.size === 0 ? 0 : ctx.items.filter((i) => typeKeys.includes(i.typeKey) && archive.hidden.has(i.id)).length,
    datePassed,
    active: shared.active,
    narrowed: shared.active || (condition.onlyIf !== undefined && condition.info!.hidden > 0),
    byView: !shared.active,
    allowed,
    viewEmpties: (shown = () => true) => !allowed.some(shown) && unarchived.some(shown),
    frameProps,
    labels,
    colors,
    barProps: {
      keys,
      shared: true,
      what: 'éléments',
      me: shared.me,
      filter: shared.filter,
      onChange: shared.setFilter,
      labels: known,
      people: peopleIn(unarchived, env.personOf),
      hidden,
      doneInfo: boxes > 0 ? { done: env.doneIds ? env.doneIds.size : 0, total: boxes } : null,
      otherView: true,
      condition: condition.info,
      rules: rules.info,
    },
  };
}
