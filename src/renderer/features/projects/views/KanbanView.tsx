/**
 * Vue Kanban : colonnes = étapes de la méthode (réglables pour ce projet, D1B) ou colonnes libres. Glisser une carte déclenche la même
 * transition contrôlée que depuis la fiche (conditions, commentaire obligatoire). Les valeurs calculées par un
 * module pour les types de la vue (niveau de risque, document à examiner : écarts EC-09, EC-16) s'affichent sur
 * les cartes.
 */
import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { LabelState } from '../../../../core/contracts/api/labels';
import type { ViewDef } from '../../../../core/contracts/method';
import { boardMode } from '../../../../core/domain/board';
import { cardHasDoneBox, countedCards, doneAnnouncement, markedOnBoard } from '../../../../core/domain/board-done';
import { addWouldExceed, limitAnnouncement, limitState, reachedByAdding } from '../../../../core/domain/board-limits';
import { toIsoDate } from '../../../../core/domain/dates';
import { moduleColumnsFor } from '../../../../core/domain/view-columns';
import { call, toApiError } from '../../../api/client';
import { useToast } from '../../../components/toast';
import { overdueIds } from '../../../components/overdue';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';
import { useModuleColumnValues } from './module-columns';
import { announceEdge, announcePosition, derogationHint, KEYBOARD_HINT, notAllowedLines, notAllowedTitle } from './kanban-messages';
import { insertionIndex, verticalScrollStep, type KeyDirection } from './kanban-order';
import { RANK_OVERFLOW_MESSAGE } from '../../../../core/domain/rank';
import './kanban-board.css';
import './kanban-columns.css';
import { KanbanAddColumn } from './KanbanAddColumn';
import { KanbanCard } from './KanbanCard';
import { KanbanColumnHeader } from './KanbanColumnHeader';
import { KanbanFilterBar } from './KanbanFilterBar';
import { KanbanLabelsDialog } from './KanbanLabelsDialog';
import { KanbanLimitConfirm, KanbanLimitDialog } from './KanbanLimitDialog';
import { KanbanColumnsPanel } from './KanbanColumnsPanel';
import { KanbanModeNote } from './KanbanModeNote';
import { KanbanQuickAdd } from './KanbanQuickAdd';
import { KanbanReason } from './KanbanReason';
import { MODE_MIXED, shownName } from './kanban-columns-messages';
import { EMPTY_FILTER, applyFilter, hiddenCardCount, isFilterActive, labelIdsByItem, makeFilterEnv, matchesFilter, peopleIn, planFilteredDrop, planFilteredKeyMove, pruneLabelIds, type KanbanFilter } from './kanban-filter';
import { addedButHidden, labelFilterRemoved, leftTheFilter } from './kanban-filter-messages';
import { LABELS_LIMITED } from './kanban-labels-messages';
import { doneCardGone } from './kanban-done-messages';
import { useCardCounts } from './use-card-counts';
import { useDoneState } from './use-done-state';
import { useLabelsState } from './use-labels-state';
import { limitSentenceFor, useLimitGuard } from './use-limit-guard';
import { buildColumns, useBoardState, type ViewColumn } from './use-board-state';

/** Colonne du tableau avec les cartes terminées du tableau (elles ne comptent pas dans la limite, D3). */
type DoneColumn = ViewColumn & { done: ReadonlySet<string> };

export function KanbanView({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  // Copie partielle (L5-3b), projet clôturé ou archivé : lecture seule — ni glisser-déposer, ni clavier, ni ajout (aucune
  // transition possible ; les éléments d'une copie ne portent pas d'état), pas d'appel aux règles des modules.
  const copy = isCopy(ctx.project);
  const readOnly = copy || ctx.project.status !== 'active';
  const toast = useToast();
  const info = boardMode(def, view);
  const workflow = info.workflow;
  const board = useBoardState(ctx, view.key, info.mode, readOnly);
  const labels = useLabelsState(ctx, readOnly);
  const cardCounts = useCardCounts(ctx);
  // Case « Terminé » (D3) : un simple repère du tableau, que rien du projet ne lit (D-66).
  const done = useDoneState({ projectId: ctx.project.id, readOnly, copy });
  // Carte dont la case a le focus : si la carte disparaît du tableau (retirée par un autre poste), le focus va au bouton « Filtrer ».
  const doneFocus = useRef<{ id: string; ref: string } | null>(null);
  // Confirmation avant d'ajouter une carte à une colonne déjà à sa limite : une seule fenêtre à la fois, jamais un refus.
  const guard = useLimitGuard();
  // Carte dont la fenêtre « Étiquettes » est ouverte (rendue ici, au niveau du tableau).
  const [labelsFor, setLabelsFor] = useState<Item | null>(null);
  // Filtre du tableau (D2a) : un état local à l'écran, jamais stocké ni envoyé ; il survit à l'ouverture d'une fiche, se perd en
  // quittant le tableau et se remet à zéro quand on passe à un autre tableau du même projet (le composant est réutilisé).
  const [filterState, setFilterState] = useState<{ viewKey: string; filter: KanbanFilter }>({ viewKey: view.key, filter: EMPTY_FILTER });
  // Une étiquette retirée (ici ou depuis un autre poste) sort du filtre : `filter` n'est jamais recalé que sur les étiquettes qui existent.
  const known = labels.limited ? null : (labels.state?.labels ?? null);
  const { filter, removed: removedLabelIds } = pruneLabelIds(filterState.viewKey === view.key ? filterState.filter : EMPTY_FILTER, known ? known.map((l) => l.id) : null);
  const labelNames = useRef(new Map<string, string>());
  for (const l of known ?? []) labelNames.current.set(l.id, l.name);
  const setFilter = (next: KanbanFilter) => setFilterState({ viewKey: view.key, filter: next });
  // Phrase à ajouter à l'annonce de la pose d'une étiquette qui fait sortir la carte du filtre.
  const leftNote = useRef<string | null>(null);
  // Colonne dont la fenêtre « Limite de cartes » est ouverte (clé de la colonne ; rendue ici, au niveau du tableau).
  const [limitFor, setLimitFor] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  // Réglage des colonnes : rien à régler dans un tableau libre sans colonne (la fenêtre n'aurait rien à montrer).
  const arrangeable = board.canArrange && (info.mode === 'fixed' || (board.board?.columns.length ?? 0) > 0);
  useEffect(() => {
    if (!arrangeable) setPanelOpen(false);
  }, [arrangeable]);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ state: string; index: number } | null>(null);
  const [live, setLive] = useState('');
  // D3 : le composant est réutilisé d'un tableau à l'autre du même projet ; l'annonce et la carte à case focalisée du premier ne restent pas dans le second.
  useEffect(() => {
    setLive('');
    doneFocus.current = null;
  }, [view.key]);
  const removedKey = removedLabelIds.join(',');
  useEffect(() => {
    if (removedLabelIds.length === 0) return;
    setFilterState({ viewKey: view.key, filter });
    setLive(labelFilterRemoved(removedLabelIds.map((id) => labelNames.current.get(id)).filter((n): n is string => !!n)));
  }, [removedKey]);
  // Fenêtre de commentaire obligatoire ou de justification d'une dérogation : la place du dépôt (rang) y est retenue.
  const [reason, setReason] = useState<{ kind: 'comment' | 'derogation'; item: Item; to: string; stepLabel: string; target: string; rank: string | null; announce: string | null; limitNote?: string } | null>(null);
  // Carte dont le passage vient d'être refusé par une condition dérogeable : elle porte un bouton « Déroger… ».
  const [refused, setRefused] = useState<{ item: Item; to: string; target: string; rank: string | null; announce: string | null } | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<{ id: string; until: number } | null>(null);
  // Une touche est ignorée tant que l'écriture de la précédente n'est pas revenue dans la liste (sinon elle partirait de l'ancien ordre).
  const keyLock = useRef<{ items: Item[]; until: number } | null>(null);
  // Dernier geste : au clavier, le focus est rendu à la carte même quand une fenêtre (commentaire, justification) s'est intercalée.
  const byKeyboard = useRef(false);
  // Dernière position du pointeur pendant un glisser : le défilement vertical continue même quand la main ne bouge plus.
  const pointerY = useRef<number | null>(null);
  const computedDefs = moduleColumnsFor(def, view.typeKeys);
  const computed = useModuleColumnValues(
    ctx,
    copy ? [] : computedDefs.map((c) => c.key),
  );

  // Colonne plus haute que la fenêtre : près du bord haut ou bas, le conteneur défilant le plus proche défile pendant le glisser.
  useEffect(() => {
    if (!dragging) return;
    const timer = setInterval(() => {
      const y = pointerY.current;
      const board = boardRef.current;
      if (y === null || !board) return;
      for (let el: HTMLElement | null = board.parentElement; el; el = el.parentElement) {
        const scrollable = /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight;
        if (!scrollable && el !== document.documentElement) continue;
        const rect = el === document.documentElement ? { top: 0, bottom: window.innerHeight } : el.getBoundingClientRect();
        const step = verticalScrollStep(y, Math.max(rect.top, 0), Math.min(rect.bottom, window.innerHeight));
        if (step === 0) return;
        const before = el.scrollTop;
        el.scrollTop += step;
        if (el.scrollTop !== before) return;
      }
    }, 40);
    return () => clearInterval(timer);
  }, [dragging]);

  // Le nœud de la carte change de place quand l'ordre change : le focus est rendu explicitement à la carte déplacée.
  useEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    const active = document.activeElement;
    if (Date.now() > pending.until || (active && active !== document.body && !active.closest('.kanban-card'))) {
      pendingFocus.current = null;
      return;
    }
    const button = boardRef.current?.querySelector<HTMLElement>(`.kanban-card[data-item-id="${pending.id}"] .kanban-card-open`);
    if (button && document.activeElement !== button) button.focus();
  });

  // La case d'une carte retirée du tableau pendant qu'elle avait le focus : le focus ne se perd pas, une phrase le dit.
  useEffect(() => {
    const f = doneFocus.current;
    if (!f || !boardRef.current) return;
    if (boardRef.current.querySelector(`.kanban-card[data-item-id="${f.id}"]`)) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    doneFocus.current = null;
    wrapRef.current?.querySelector<HTMLElement>('.kanban-filter-open')?.focus();
    setLive(doneCardGone(f.ref));
  });

  if (info.mode === 'mixed') return <p className="muted">{MODE_MIXED}</p>;
  if (!board.ready) return null;
  const free = info.mode === 'free';
  const items = ctx.items.filter((i) => view.typeKeys.includes(i.typeKey));
  // Case « Terminé » : seules comptent les marques des cartes réellement affichées dans CE tableau (type sans étapes).
  const doneIds: ReadonlySet<string> = done.limited ? new Set<string>() : markedOnBoard(done.rows, items.filter((i) => cardHasDoneBox(def, i.typeKey)).map((i) => i.id));
  const built = buildColumns({ mode: info.mode, workflow, items, board: board.board, limited: board.limited });
  const { hidden, states, stateLabels } = built;
  // Les cartes terminées ne comptent pas dans la limite de cartes d'une colonne : chaque colonne porte l'ensemble.
  const columns: DoneColumn[] = built.columns.map((c) => ({ ...c, done: doneIds }));
  const countedIn = (col: DoneColumn) => countedCards(col.cards.map((c) => c.id), doneIds);
  const doneIn = (col: DoneColumn) => col.cards.filter((c) => doneIds.has(c.id)).length;
  // Nom d'une étape dans les phrases du tableau : le nom affiché ; renommée, suivi de l'étape de la méthode (les raisons de
  // refus qui viennent de la méthode gardent ses mots).
  const labelOf = (key: string | null) => (key !== null ? states[key]?.label : undefined) ?? workflow?.states.find((s) => s.key === key)?.label ?? key ?? '';
  const shownOf = (key: string | null) => (key !== null && states[key]?.renamed ? shownName(states[key]!) : null);
  // Retard : règle du noyau (R1).
  const late = overdueIds(def, ctx.items);
  const toggleDone = async (item: Item, next: boolean) => {
    // Cocher pendant que « Masquer les cartes terminées » est actif fait disparaître la carte : une phrase le dit et le focus va au
    // bouton « Filtrer » (la case n'est plus là pour le garder).
    const leaves = next && filter.hideDone === true;
    const col = columns.find((c) => c.cards.some((x) => x.id === item.id));
    const counted = col ? countedIn(col) : 0;
    if (leaves) doneFocus.current = null;
    const r = await done.set(item, next);
    if (!r) return;
    if (!r.ok) {
      setLive(r.message);
      return;
    }
    // Décocher peut faire atteindre ou dépasser la limite de la colonne : l'annonce le dit, jamais un refus.
    const reached = !r.done && col?.limit !== undefined && ['reached', 'exceeded'].includes(limitState(counted + 1, col.limit)) ? limitAnnouncement(col.label, counted + 1, col.limit) : null;
    say([doneAnnouncement(item.ref, r.done), r.done && leaves ? leftTheFilter(item.ref) : null].filter(Boolean).join(' '), reached);
    if (r.done && leaves) wrapRef.current?.querySelector<HTMLElement>('.kanban-filter-open')?.focus();
  };
  const doneFor = (i: Item) =>
    done.limited || !cardHasDoneBox(def, i.typeKey)
      ? undefined
      : {
          isDone: doneIds.has(i.id),
          doneAt: done.rows.find((r) => r.itemId === i.id)?.doneAt ?? null,
          box: done.canSet
            ? {
                busy: done.busy(i.id),
                error: done.errorOf(i.id),
                onChange: (next: boolean) => void toggleDone(i, next),
                onFocus: () => (doneFocus.current = { id: i.id, ref: i.ref }),
                onBlur: (toOther: boolean) => {
                  if (toOther && doneFocus.current?.id === i.id) doneFocus.current = null;
                },
              }
            : null,
        };
  // « Déroger… » suit l'état réel : plus proposé quand la carte est déjà passée à l'étape visée (par la fiche, par un autre poste).
  const refusedNow = refused && ctx.items.find((i) => i.id === refused.item.id)?.state !== refused.to ? refused : null;
  // Filtre : cartes affichées par colonne ; le rang, le clavier et les annonces comptent sur elles (`kanban-filter.ts`).
  const filterEnv = { ...makeFilterEnv({ def, items: ctx.items, assignments: labels.state?.assignments ?? [], late, today: toIsoDate(new Date()) }), doneIds };
  const boxCards = items.filter((i) => cardHasDoneBox(def, i.typeKey)).length;
  const filtering = isFilterActive(filter);
  const shownColumns = columns.map((c) => ({ ...c, shown: filtering ? applyFilter(c.cards, filter, filterEnv) : c.cards }));
  const hiddenCards = hiddenCardCount(columns, filter, filterEnv);
  // Limite de cartes : un geste qui fait atteindre ou dépasser la limite de la colonne d'arrivée l'annonce (jamais un refus).
  const limitNote = (to: DoneColumn | undefined, itemId: string): string | null => {
    if (!to || to.limit === undefined || doneIds.has(itemId)) return null;
    return reachedByAdding(countedIn(to), to.limit, to.cards.some((c) => c.id === itemId)) ? limitAnnouncement(to.label, countedIn(to) + 1, to.limit) : null;
  };
  // Une carte terminée ne demande jamais de confirmation de limite (elle ne compte pas).
  const limitAskFor = (col: DoneColumn | undefined, item: { id: string; ref: string }) => limitSentenceFor(col, { id: item.id, ref: item.ref, done: doneIds.has(item.id) });
  const say = (announce: string | null, note: string | null) => {
    const text = [announce, note].filter(Boolean).join(' ');
    if (text) setLive(text);
  };
  const onLabelsState = (next: LabelState) => {
    if (labelsFor && filtering) {
      const was = matchesFilter(labelsFor, filter, filterEnv);
      const byItem = labelIdsByItem(next.assignments);
      const now = matchesFilter(labelsFor, filter, { ...filterEnv, labelIdsOf: (id) => byItem.get(id) ?? [] });
      leftNote.current = was && !now ? leftTheFilter(labelsFor.ref) : null;
    } else leftNote.current = null;
    labels.apply(next);
  };
  const onLabelsAnnounce = (text: string) => {
    setLive(leftNote.current ? `${text} ${leftNote.current}` : text);
    leftNote.current = null;
  };

  /**
   * Passe la carte dans une autre colonne, à la position `rank` si elle est donnée. Rend `true` si la carte a bougé. Les règles
   * de la méthode sont celles du noyau (conditions, commentaire obligatoire, dérogation) : l'écran les explique, ne les contourne pas.
   */
  const move = async (
    shown: Item,
    to: string,
    opts: { comment?: string; derogation?: string; rank?: string | null; announce?: string | null; limitOk?: boolean } = {},
  ): Promise<boolean> => {
    // La carte telle qu'elle est maintenant (une fenêtre restée ouverte ne doit pas écrire sur une révision périmée).
    const item = ctx.items.find((i) => i.id === shown.id) ?? shown;
    if (readOnly) return false;
    if (item.state === to) {
      // Fenêtre de commentaire ou de justification restée ouverte alors que la carte est déjà à l'étape visée (par la fiche, par
      // un autre poste) : elle se ferme, avec une phrase, au lieu de rester ouverte sans rien faire.
      if (reason?.item.id === item.id) {
        setReason(null);
        toast.info(`${item.ref} est déjà à l’étape « ${labelOf(to)} » : rien à enregistrer.`);
      }
      return false;
    }
    if (opts.derogation === undefined) setRefused(null);
    try {
      const options = await call('items.availableTransitions', { id: item.id });
      const option = options.find((o) => o.to === to);
      const target = labelOf(to);
      const rank = opts.rank ?? null;
      const announce = opts.announce ?? null;
      if (!option) {
        toast.error(notAllowedTitle(), notAllowedLines(item.ref, labelOf(item.state), target, options.filter((o) => o.to !== item.state).map((o) => labelOf(o.to)), { from: shownOf(item.state), to: shownOf(to) }));
        return false;
      }
      const derogating = opts.derogation !== undefined;
      if (!option.allowed && !(derogating && option.derogable)) {
        toast.error(`${item.ref} ne peut pas passer à ${shownOf(to) ?? `« ${target} »`}`, option.derogable ? [...option.reasons, derogationHint()] : option.reasons);
        if (option.derogable) setRefused({ item, to, target, rank, announce });
        return false;
      }
      // Colonne d'arrivée déjà à sa limite : la phrase s'ajoute à la fenêtre de commentaire (une seule fenêtre) ; sinon une
      // confirmation précède l'écriture. Un passage que la méthode refuse n'arrive jamais ici : le refus est dit sans parler de la limite.
      const limitAsk = opts.limitOk ? null : limitAskFor(columns.find((c) => c.key === to), item);
      if (option.commentRequired && opts.comment === undefined && !derogating) {
        setReason({ kind: 'comment', item, to, stepLabel: option.label, target, rank, announce, ...(limitAsk ? { limitNote: limitAsk } : {}) });
        return false;
      }
      if (limitAsk && !(await guard.ask(limitAsk))) return false;
      await call('items.transition', {
        id: item.id,
        rev: item.rev,
        to,
        ...(opts.comment ? { comment: opts.comment } : {}),
        ...(derogating ? { derogation: { reason: opts.derogation! } } : {}),
        ...(rank ? { rank } : {}),
      });
      toast.success(`${item.ref} → ${target}`);
      // Le déplacement peut faire sortir la carte du filtre (« En retard » : une carte terminée n'est plus en retard) : l'annonce
      // le dit au lieu d'une position dans la colonne d'arrivée, et le focus va au bouton « Filtrer » (la carte n'est plus là).
      const stays = !filtering || matchesFilter(item, filter, { ...filterEnv, late: overdueIds(def, ctx.items.map((i) => (i.id === item.id ? { ...i, state: to } : i))) });
      say(stays ? announce : leftTheFilter(item.ref), limitNote(columns.find((c) => c.key === to), item.id));
      if (!stays) {
        pendingFocus.current = null;
        if (byKeyboard.current) wrapRef.current?.querySelector<HTMLElement>('.kanban-filter-open')?.focus();
      } else if (byKeyboard.current) pendingFocus.current = { id: item.id, until: Date.now() + 2500 };
      setReason(null);
      setRefused(null);
      return true;
    } catch (e) {
      const err = toApiError(e);
      toast.error(err.message, err.reasons);
      return false;
    }
  };

  /** Change la place d'une carte dans sa colonne. */
  const reorder = async (item: Item, rank: string, announce: string): Promise<boolean> => {
    try {
      await call('items.reorder', { id: item.id, rank });
      setLive(announce);
      return true;
    } catch (e) {
      const err = toApiError(e);
      toast.error(err.message, err.reasons);
      return false;
    }
  };

  /**
   * Tableau libre : range la carte dans une colonne, à la position `rank` si elle est donnée. Aucune étape n'est écrite
   * (`board.placeCard` ne passe jamais par les règles d'étape). Rend `true` si la carte a bougé.
   */
  const place = async (item: Item, to: DoneColumn, rank: string | null, announce: string): Promise<boolean> => {
    if (readOnly || to.provisional) return false;
    try {
      const limitAsk = limitAskFor(to, item);
      if (limitAsk && !(await guard.ask(limitAsk))) return false;
      await call('board.placeCard', { itemId: item.id, viewKey: view.key, columnId: to.key, ...(rank ? { rank } : {}) });
      toast.success(`${item.ref} → ${to.label}`);
      say(announce, limitNote(to, item.id));
      if (byKeyboard.current) pendingFocus.current = { id: item.id, until: Date.now() + 2500 };
      return true;
    } catch (e) {
      const err = toApiError(e);
      toast.error(err.message, err.reasons);
      return false;
    }
  };

  const failure = (e: unknown) => toast.error(e instanceof Error && e.message === RANK_OVERFLOW_MESSAGE ? RANK_OVERFLOW_MESSAGE : 'Cette carte ne peut pas être placée ici.');

  const indexAt = (section: HTMLElement, clientY: number): number => {
    const boxes = Array.from(section.querySelectorAll<HTMLElement>('.kanban-card')).map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.dataset.itemId ?? '', top: r.top, bottom: r.bottom };
    });
    return insertionIndex(clientY, boxes, dragging);
  };

  const onDragOverColumn = (e: DragEvent<HTMLElement>, state: string) => {
    e.preventDefault();
    setOver(state);
    const index = indexAt(e.currentTarget, e.clientY);
    setDrop((d) => (d && d.state === state && d.index === index ? d : { state, index }));
  };

  const onDrop = (e: DragEvent<HTMLElement>, state: string) => {
    e.preventDefault();
    setOver(null);
    setDrop(null);
    pointerY.current = null;
    byKeyboard.current = false;
    if (readOnly) return;
    const id = e.dataTransfer.getData('text/plain') || dragging;
    const item = items.find((i) => i.id === id);
    setDragging(null);
    if (!item) return;
    const column = shownColumns.find((c) => c.key === state)!;
    try {
      const plan = planFilteredDrop(column.cards, column.shown, item, indexAt(e.currentTarget, e.clientY));
      if (plan.noop) return;
      const announce = announcePosition(item.ref, plan.position, plan.total, column.label);
      if (free) {
        if (column.cards.some((c) => c.id === item.id)) {
          if (plan.rank) void reorder(item, plan.rank, announce);
        } else void place(item, column, plan.rank, announce);
      } else if (item.state !== null && column.stateKeys?.includes(item.state)) {
        if (plan.rank) void reorder(item, plan.rank, announce);
      } else void move(item, state, { rank: plan.rank, announce });
    } catch (err) {
      failure(err);
    }
  };

  /** Alt + flèches : haut / bas = une place dans la colonne ; gauche / droite = colonne voisine, en bas. */
  const onCardKey = (e: KeyboardEvent<HTMLElement>, item: Item) => {
    if (readOnly || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const direction: KeyDirection | undefined = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key] as KeyDirection | undefined;
    if (!direction) return;
    e.preventDefault();
    byKeyboard.current = true;
    if (keyLock.current && keyLock.current.items === ctx.items && Date.now() < keyLock.current.until) return;
    const label = columns.find((c) => c.cards.some((x) => x.id === item.id))?.label ?? '';
    try {
      const plan = planFilteredKeyMove(shownColumns, item.id, direction);
      if (!plan) return;
      if (plan.kind === 'edge') {
        setLive(announceEdge(plan.edge, item.ref, label));
        return;
      }
      pendingFocus.current = { id: item.id, until: Date.now() + 2500 };
      keyLock.current = { items: ctx.items, until: Date.now() + 2000 };
      const release = (done: boolean) => {
        if (!done) keyLock.current = null;
      };
      if (plan.kind === 'reorder') void reorder(item, plan.rank, announcePosition(item.ref, plan.position, plan.total, label)).then(release);
      else {
        const target = columns.find((c) => c.key === plan.to)!;
        const announce = announcePosition(item.ref, plan.position, plan.total, target.label);
        void (free ? place(item, target, plan.rank, announce) : move(item, plan.to, { rank: plan.rank, announce })).then(release);
      }
    } catch (err) {
      failure(err);
    }
  };

  /**
   * Pendant un glisser, défile automatiquement le tableau quand le pointeur approche de son bord gauche ou droit :
   * les colonnes hors écran restent atteignables (demande B-6). Plus le pointeur est près du bord, plus c'est rapide.
   */
  const autoScroll = (e: DragEvent<HTMLDivElement>) => {
    pointerY.current = e.clientY;
    const el = boardRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    const r = el.getBoundingClientRect();
    const edge = Math.min(96, r.width / 4);
    if (e.clientX > r.right - edge) el.scrollLeft += 6 + Math.round((e.clientX - (r.right - edge)) / 3);
    else if (e.clientX < r.left + edge) el.scrollLeft -= 6 + Math.round((r.left + edge - e.clientX) / 3);
  };

  return (
    <div className="kanban-wrap" ref={wrapRef}>
      <KanbanModeNote mode={info.mode} methodName={ctx.method.definition.name} limited={board.limited} hidden={hidden} canArrange={arrangeable} onOpenColumns={() => setPanelOpen(true)} />
      <KanbanFilterBar filter={filter} onChange={setFilter} labels={labels.limited ? null : (labels.state?.labels ?? null)} people={peopleIn(items, filterEnv.personOf)} hidden={hiddenCards} doneInfo={boxCards > 0 && !done.limited ? { done: doneIds.size, total: boxCards } : null} />
      {labels.limited && (
        <p className="kanban-labels-limited small muted" data-testid="kanban-labels-limited">
          {LABELS_LIMITED}
        </p>
      )}
      <div className="view kanban" data-view={view.key} data-board-mode={info.mode} ref={boardRef} onDragOver={autoScroll}>
        {shownColumns.map((col) => {
          const lineAt = drop && drop.state === col.key && dragging ? drop.index : null;
          const others = col.shown.filter((c) => c.id !== dragging);
          let seen = 0;
          return (
            <section
              key={col.key}
              className={`kanban-col ${over === col.key ? 'drop-target' : ''}${col.category ? ` cat-${col.category}` : ''}`}
              aria-label={`Colonne ${col.label}`}
              {...(free ? { 'data-column-id': col.key, 'data-board-mode': 'free' } : { 'data-state': col.key })}
              onDragOver={(e) => onDragOverColumn(e, col.key)}
              onDragLeave={(e) => {
                if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
                setOver((o) => (o === col.key ? null : o));
                setDrop((d) => (d && d.state === col.key ? null : d));
              }}
              onDrop={(e) => onDrop(e, col.key)}
            >
              <KanbanColumnHeader
                label={col.label}
                count={col.shown.length}
                total={col.cards.length}
                done={doneIn(col)}
                limit={col.limit ?? null}
                provisional={col.provisional === true && board.canLimit}
                {...(board.canLimit && !col.provisional ? { onLimit: () => setLimitFor(col.key) } : {})}
              />
              <ul className="kanban-cards">
                {col.shown.map((i) => {
                  // Trait d'insertion : porté par la carte voisine (avant elle, ou après la dernière), sans rien ajouter à la mise en page.
                  const rank = i.id === dragging ? -1 : seen++;
                  const dropSpot = lineAt === null || rank < 0 ? undefined : rank === lineAt ? 'before' : rank === others.length - 1 && lineAt >= others.length ? 'after' : undefined;
                  return (
                    <KanbanCard
                      key={i.id}
                      item={i}
                      def={def}
                      column={col}
                      stateLabels={stateLabels}
                      dragging={dragging === i.id}
                      overdue={late.has(i.id)}
                      dropSpot={dropSpot}
                      readOnly={readOnly}
                      derogable={refusedNow?.item.id === i.id}
                      computedKeys={computedDefs.map((c) => c.key)}
                      computed={computed.data}
                      onOpen={() => ctx.openItem(i.id)}
                      onDragStart={(e) => {
                        if (readOnly) return;
                        e.dataTransfer.setData('text/plain', i.id);
                        e.dataTransfer.effectAllowed = 'move';
                        setDragging(i.id);
                      }}
                      onDragEnd={() => {
                        pointerY.current = null;
                        setDragging(null);
                        setDrop(null);
                        setOver(null);
                      }}
                      onKeyDown={(e) => onCardKey(e, i)}
                      labels={labels.labelsOf(i.id)}
                      onLabels={labels.canAttach || labels.canCreate || labels.canManage ? () => setLabelsFor(i) : undefined}
                      counts={cardCounts.of(i.id)}
                      done={doneFor(i)}
                      onDerogate={() => {
                        if (!refusedNow) return;
                        const limitNote = limitAskFor(columns.find((c) => c.key === refusedNow.to), refusedNow.item);
                        setReason({ kind: 'derogation', item: refusedNow.item, to: refusedNow.to, stepLabel: '', target: refusedNow.target, rank: refusedNow.rank, announce: refusedNow.announce, ...(limitNote ? { limitNote } : {}) });
                      }}
                    />
                  );
                })}
              </ul>
              <KanbanQuickAdd
                ctx={ctx}
                view={view}
                state={col.key}
                stateLabel={col.label}
                stateShown={free ? null : shownOf(col.key)}
                initial={workflow ? workflow.initial : col.key}
                initialLabel={workflow ? labelOf(workflow.initial) : col.label}
                initialShown={workflow ? shownOf(workflow.initial) : null}
                {...(free && !col.provisional ? { place: { columnId: col.key, first: col.key === columns[0]!.key } } : {})}
                readOnly={readOnly}
                {...(col.limit !== undefined && addWouldExceed(countedIn(col), col.limit, false)
                  ? { confirmBefore: (title: string) => guard.ask(limitSentenceFor(col, { ref: `la carte « ${title} »` })!) }
                  : {})}
                onCreated={(created, placed) => {
                  const hiddenNote = filtering && !matchesFilter(created, filter, filterEnv) ? addedButHidden(created.ref) : null;
                  say(hiddenNote, placed ? limitNote(col, created.id) : null);
                }}
              />
            </section>
          );
        })}
        {free && board.canArrange && (
          <KanbanAddColumn projectId={ctx.project.id} viewKey={view.key} columns={board.board?.columns ?? []} provisional={columns[0]?.provisional === true} />
        )}
        {panelOpen && arrangeable && (
          <KanbanColumnsPanel
            mode={info.mode}
            projectId={ctx.project.id}
            viewKey={view.key}
            workflow={workflow}
            settings={board.board?.display ?? []}
            columns={board.board?.columns ?? []}
            placements={board.board?.placements ?? []}
            items={items}
            onClose={() => setPanelOpen(false)}
          />
        )}
        {limitFor !== null && columns.some((c) => c.key === limitFor) && (
          <KanbanLimitDialog
            projectId={ctx.project.id}
            viewKey={view.key}
            columnKey={limitFor}
            label={columns.find((c) => c.key === limitFor)!.label}
            current={columns.find((c) => c.key === limitFor)!.limit ?? null}
            cards={countedIn(columns.find((c) => c.key === limitFor)!)}
            onClose={() => setLimitFor(null)}
            onState={() => board.reload()}
          />
        )}
        {labelsFor && labels.state && (
          <KanbanLabelsDialog
            item={{ id: labelsFor.id, ref: labelsFor.ref }}
            projectId={ctx.project.id}
            state={labels.state}
            access={{ canCreate: labels.canCreate, canAttach: labels.canAttach, canManage: labels.canManage }}
            onClose={() => {
              // La carte de la fenêtre peut être sortie du filtre par la pose : sa pastille n'existe plus, le focus va au bouton « Filtrer ».
              const gone = filtering && !matchesFilter(labelsFor, filter, filterEnv);
              setLabelsFor(null);
              if (gone) setTimeout(() => wrapRef.current?.querySelector<HTMLElement>('.kanban-filter-open')?.focus(), 0);
            }}
            onState={onLabelsState}
            onAnnounce={onLabelsAnnounce}
          />
        )}
        {guard.pending !== null && <KanbanLimitConfirm sentence={guard.pending} onConfirm={() => guard.answer(true)} onCancel={() => guard.answer(false)} />}
        {reason && (
          <KanbanReason
            kind={reason.kind}
            cardRef={reason.item.ref}
            stepLabel={reason.stepLabel}
            target={reason.target}
            limitNote={reason.limitNote}
            onCancel={() => setReason(null)}
            onConfirm={(text) =>
              void move(reason.item, reason.to, {
                rank: reason.rank,
                announce: reason.announce,
                limitOk: true,
                ...(reason.kind === 'derogation' ? { derogation: text } : { comment: text }),
              })
            }
          />
        )}
      </div>
      {!readOnly && <p className="kanban-hint small muted">{KEYBOARD_HINT}</p>}
      <p className="sr-only" role="status" aria-live="polite" data-testid="kanban-live">
        {live}
      </p>
    </div>
  );
}
