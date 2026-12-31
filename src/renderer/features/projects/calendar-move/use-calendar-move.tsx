/**
 * Glisser une date dans le calendrier (BAO-26, étape 3 ; UC-16) : gestionnaires de la souris (glisser une pastille, déposer sur un jour) et du clavier
 * (Alt + ← / → : un jour ; Alt + ↑ / ↓ : une semaine, comme le déplacement au clavier du Kanban), zone `aria-live`, « Annuler » et « Repousser les
 * suivantes ». `CalendarView.tsx` ne fait que brancher ces gestionnaires : aucune logique de date n'y est écrite.
 *
 * - Plan : `calendar-move-plan.ts` (date montrée par la vue, durée gardée en jours de travail de la personne responsable, sinon de l'équipe).
 * - Écriture et annulation : `writeDates`, `writeShift`, `revertGesture` du Gantt (`items.update` avec `rev` ; l'annulation relit l'élément et ne remet
 *   l'ancienne valeur que si la date porte encore ce qui a été écrit).
 * - Successeurs : jamais d'eux-mêmes (question 2). Si des liens ne sont plus respectés, la phrase le dit et « Repousser les suivantes » les repousse par
 *   le plan de GANTT-LIENS (`successorWrites`, `planSuccessorShift`) ; le geste et les suivantes s'annulent alors en **un seul** « Annuler ».
 * - Ctrl + Z défait les dix derniers gestes, le dernier d'abord, tant que l'écran est ouvert (D-1296).
 * - Date imposée (D-555) : un geste qui ne la tient plus est écrit, et la phrase du Gantt le dit.
 * - Une barre se prend par chacun de ses jours et se tire par ses bords (D-1387) : règles dans `calendar-stretch-plan.ts`, même écriture, même « Annuler ».
 * - Copie ou projet non modifiable : pas de glisser, pas de raccourci (Alt + flèche dit la phrase), une phrase sous la grille.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type ReactElement } from 'react';
import type { ChangeNotice, Item } from '../../../../core/contracts/entities';
import { toIsoDate } from '../../../../core/domain/dates';
import { heldSpan } from '../../../../core/domain/last-day';
import { findType } from '../../../../core/domain/method-model';
import { hasItemRight, itemRightNote, projectWritable, typesWritable } from '../../../../core/domain/project-writable';
import { schedulingOf } from '../../../../core/domain/task-constraint';
import { planningSpan } from '../../../../core/domain/workday-spans';
import { assigneeOf } from '../../../../core/reminders/compute';
import { call, withBatch } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { lastGestures, useUndoOwner, type UndoOutcome } from '../../../components/undo/last-gestures';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';
import { shiftDays } from '../gantt/gantt-dates';
import * as G from '../gantt/gantt-messages';
import { buildGanttModel } from '../gantt/gantt-model';
import { pausedDays, rowDaysOf, type RowDays } from '../gantt/gantt-row-days';
import { dueDaysRefresh, successorWrites, workspaceChanged, type ShiftContext } from '../gantt/gantt-shift';
import { createItem, revertGesture, writeDates, writeShift, type Atomic, type DatesUndo, type GanttCall, type GanttUndo } from '../gantt/gantt-write';
import { limitWarnings } from '../scheduling-text';
import { loadDueDays } from '../views/use-automations';
import { planRefresh } from '../views/plan-refresh';
import { loadTeamCalendar } from '../views/use-plan-days';
import { keyDelta, planCalendarMove, shownDateKey, spanAfterMove, successorsReport } from './calendar-move-plan';
import * as M from './calendar-move-messages';
import { carriedEnd, planCalendarStretch, stretchDelta, stretchRefusal, type CalendarEdge, type HeldBar } from './calendar-stretch-plan';
import './calendar-move.css';

const DRAG_TYPE = 'application/x-project-os-item';

interface Message {
  text: string;
  undo: GanttUndo | null;
  /** Geste écrit dont des suivantes ne respectent plus leur lien : « Repousser les suivantes » est offert. */
  push: { itemId: string; step: DatesUndo } | null;
  /** Numéro du geste dans la suite de Ctrl + Z. */
  gesture?: number;
}
const EMPTY: Message = { text: '', undo: null, push: null };

export interface CalendarMove {
  /** Gestionnaires de dépose d'une case du calendrier (`<td>`). */
  cellProps: (iso: string) => {
    onDragOver: (e: DragEvent<HTMLElement>) => void;
    onDragLeave: (e: DragEvent<HTMLElement>) => void;
    onDrop: (e: DragEvent<HTMLElement>) => void;
  };
  /** Glisser et clavier d'une pastille ; le clic qui ouvre la fiche reste celui de la vue. */
  chipProps: (item: Item) => {
    draggable: boolean;
    onDragStart: (e: DragEvent<HTMLElement>) => void;
    onDragEnd: (e: DragEvent<HTMLElement>) => void;
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
    'aria-keyshortcuts'?: string;
  };
  /** Glisser d'un jour de la barre avant son dernier (D-1387) : le jour tenu suit la souris. */
  tailProps: (item: Item, held: HeldBar) => {
    draggable: boolean;
    onDragStart: (e: DragEvent<HTMLElement>) => void;
    onDragEnd: (e: DragEvent<HTMLElement>) => void;
  };
  /** Les bords de cet élément se tirent ici (D-1387). */
  canStretch: (item: Item) => boolean;
  /** Change un bord : au jour `to`, ou de `to` jours du calendrier. L'autre bord ne bouge pas ; même écriture, même « Annuler ». */
  stretch: (id: string, edge: CalendarEdge, to: string | number, byKeyboard: boolean) => void;
  /** Zone `aria-live`, « Annuler », « Repousser les suivantes » et la phrase de lecture seule : rendue à la fin de la vue. */
  bar: ReactElement;
  /** Le dernier geste peut encore s'annuler. */
  undoable: boolean;
  /** Nombre d'annulations faites ici : la vue sait quand la phrase est nouvelle. */
  undone: number;
  /** Au moins un type de la vue se modifie ici. */
  can: boolean;
  /** Jours et liens lus, ou lecture en échec, et rien en cours d'écriture : un geste peut partir. Avant, il compterait en jours du calendrier (D-615). */
  ready: boolean;
  /** Cet élément se modifie ici : dans un projet partagé, cela dépend de son type (D-535). */
  canMove: (item: Item) => boolean;
  /** Dit un changement fait par la vue (élément ajouté), avec son « Annuler » (D-557). */
  tell: (text: string, undo: GanttUndo | null) => void;
  /** Décale un élément de `days` jours du calendrier, et le pose chez une personne si `person` est donné ; même écriture, même « Annuler ». */
  place: (id: string, days: number, byKeyboard: boolean, person?: string | null) => void;
  /** Pose un élément à une date, ou le jour tenu de sa barre ; même écriture, même « Annuler ». */
  moveTo: (id: string, iso: string, byKeyboard: boolean, held?: HeldBar) => void;
  create: (payload: Parameters<typeof createItem>[1]) => ReturnType<typeof createItem>;
}

/** Ce que le geste lit du projet. */
export type CalendarMoveContext = Pick<ProjectContext, 'project' | 'items'> & { method: Pick<ProjectContext['method'], 'definition'> };

export function useCalendarMove(ctx: CalendarMoveContext, typeKeys: readonly string[], hint: string = M.HINT): CalendarMove {
  const def = ctx.method.definition;
  const projectId = ctx.project.id;
  const copy = isCopy(ctx.project);
  const writable = typesWritable(ctx.project, def, typeKeys);
  // Copie ou projet non modifiable : jamais de geste.
  const can = !copy && writable;
  const canMove = (item: Item): boolean => can && hasItemRight(ctx.project, def, item.typeKey);
  const refusal = can ? null : ((!copy && projectWritable(ctx.project) ? itemRightNote(ctx.project, def, typeKeys[0] ?? '') : null) ?? M.readOnlySentence(copy));

  // Lectures des jours et des liens : seulement si le geste est offert (aucune lecture inutile).
  const team = useQuery(() => (can ? loadTeamCalendar(projectId) : Promise.resolve(null)), [projectId, can], planRefresh(projectId));
  const dueDays = useQuery(
    async () => {
      if (!can) return null;
      return { of: await loadDueDays(toIsoDate(new Date()), projectId) };
    },
    [projectId, can],
    dueDaysRefresh(projectId),
  );
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId) || workspaceChanged(n);
  const links = useQuery(
    () => (can ? call('links.list', { projectId, kind: 'depends_on', includeIncoming: true }) : Promise.resolve(null)),
    [projectId, can],
    concerns,
  );

  const [message, setMessage] = useState<Message>(EMPTY);
  const owner = useUndoOwner();
  const [undone, setUndone] = useState(0);
  const say = useCallback((text: string) => setMessage((prev) => ({ ...prev, text })), []);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const dragged = useRef<{ id: string; held?: HeldBar } | null>(null);
  /** Geste au clavier écrit : la pastille à reprendre au focus, dans la case de sa nouvelle date. */
  const focusAfter = useRef<{ ref: string; iso: string; person?: string | null | undefined } | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  // Éléments rendus par `items.update` : un second geste rapide part de leur `rev` (comme le Gantt, I1).
  const saved = useRef(new Map<string, Item>());
  const itemById = useMemo(() => new Map<string, Item>(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const listed = useRef(itemById);
  listed.current = itemById;
  const keep = useCallback((item: Item) => {
    const known = saved.current.get(item.id);
    // La référence reste celle que la vue montre : un calendrier de plusieurs projets y met le projet (D-615).
    if (!known || item.rev > known.rev) saved.current.set(item.id, { ...item, ref: listed.current.get(item.id)?.ref ?? item.ref });
  }, []);
  const currentItem = (id: string): Item | undefined => {
    const listed = itemById.get(id);
    const kept = saved.current.get(id);
    return !kept ? listed : !listed || kept.rev > listed.rev ? kept : listed;
  };
  const refOf = (id: string): string => itemById.get(id)?.ref ?? G.OTHER_PROJECT_END;
  const gcall = call as unknown as GanttCall;
  const atomic = withBatch as unknown as Atomic<GanttCall>;

  const teamDays = team.data ? { calendar: team.data.calendar, origin: team.data.origin } : null;
  const daysOf = (item: Item): RowDays => pausedDays(rowDaysOf(dueDays.data ? assigneeOf(def, item) : null, dueDays.data?.of ?? null, teamDays), item.pauses);

  /** Entrée du plan des successeurs, lue au moment du geste : tous les éléments du projet et leurs liens de dépendance. */
  const shiftCtx = (): ShiftContext => {
    const model = buildGanttModel({ def, viewItems: ctx.items, kept: ctx.items, projectItems: ctx.items, links: links.data ?? null, phases: null });
    const rowDays = new Map<string, RowDays>(model.cpmTasks.map((t) => [t.id, rowDaysOf(dueDays.data ? t.assignee : null, dueDays.data?.of ?? null, teamDays)]));
    return { def, model, rowDays, team: teamDays?.calendar ?? null, projectItemIds: new Set(ctx.items.map((i) => i.id)), currentItem, refOf };
  };
  /** Successeurs qui ne respectent plus leur lien si `id` prend la période donnée. */
  const lateSuccessors = (id: string, span: { start: string; end: string }) => (links.data ? successorWrites(shiftCtx(), { id, ...span }) : null);

  /** Contrainte de date et date limite que la nouvelle période ne tient plus. Un parent suit ses sous-éléments : sa contrainte n'agit plus. */
  const brokenLimits = (item: Item, span: { start: string; end: string }, calendar: RowDays['calendar']): string[] => {
    const s = schedulingOf(item);
    return limitWarnings(item.ref, ctx.items.some((i) => i.parentId === item.id && !i.deletedAt) ? { ...s, constraint: null } : s, span, calendar);
  };

  const run = async (work: () => Promise<Message | string>) => {
    if (busyRef.current) return say(G.BUSY);
    busyRef.current = true;
    setBusy(true);
    try {
      const r = await work();
      if (typeof r === 'string') say(r);
      else setMessage(r);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const undoOne = async (u: GanttUndo, what?: string): Promise<UndoOutcome> => {
    if (busyRef.current) {
      say(G.BUSY);
      return 'again';
    }
    let outcome: UndoOutcome = undefined;
    await run(async () => {
      const r = await revertGesture(gcall, u, { onSaved: keep, atomic });
      if (r.again) outcome = 'again';
      // La phrase change ; « Annuler » et « Repousser les suivantes » du geste montré restent.
      if (!r.ok) return G.undoRefused(r.why);
      const { report } = r;
      setUndone((n) => n + 1);
      const text = report ? G.undoReport(report.restored, report.kept.map((k) => ({ ref: refOf(k.itemId), why: k.why })), report.linkWhy, report.linkNote) : G.announceUndone;
      return { text: what && text === G.announceUndone ? G.undoneWhat(what) : text, undo: null, push: null };
    });
    return outcome;
  };
  const latestUndo = useRef(undoOne);
  latestUndo.current = undoOne;
  /** Phrase d'un geste écrit, qui entre dans la suite de Ctrl + Z. `what` : le geste, à redire au moment de le défaire ; `instead` : celui qu'il contient. */
  const done = (m: Omit<Message, 'gesture'> & { undo: GanttUndo }, what: string, instead?: number): Message => {
    if (instead !== undefined) lastGestures.forget(instead);
    return { ...m, gesture: lastGestures.remember({ undo: () => latestUndo.current(m.undo, what), owner }, false) };
  };

  /** L'élément d'un geste qui peut partir ; sinon la phrase dit pourquoi. */
  const writableItem = (id: string): Item | null => {
    const item = currentItem(id);
    const why = busyRef.current ? G.BUSY : !can ? refusal : !item ? G.ITEM_GONE : itemRightNote(ctx.project, def, item.typeKey);
    if (why) say(why);
    return why || !can ? null : item!;
  };
  /** Suivantes d'un geste écrit, à la fin de sa phrase, et son entrée dans la suite de Ctrl + Z. */
  const told = (id: string, parts: string[], undo: DatesUndo, late: ReturnType<typeof lateSuccessors>): Message => {
    const report = successorsReport(late);
    return done({ text: [...parts, ...report.parts].join(' '), undo, push: report.push ? { itemId: id, step: undo } : null }, parts[0]!);
  };

  /** `person` : responsable à écrire avec la date (plan de l'équipe, D-558) ; absent : il ne change pas. `held` : jour de la barre posé sur `day`. */
  const move = (id: string, day: string | null, byKeyboard: boolean, person?: string | null, held?: HeldBar) => {
    const item = writableItem(id);
    if (!item) return undefined;
    const personKey = findType(def, item.typeKey)?.roles?.assignee;
    const changes = person !== undefined && person !== assigneeOf(def, item);
    if (changes && !personKey) return say(M.NO_PERSON);
    const personFields: Record<string, string | null> = changes ? { [personKey!]: person } : {};
    const personBefore: Record<string, string | null> = changes ? { [personKey!]: assigneeOf(def, item) } : {};
    const days = daysOf({ ...item, fields: { ...item.fields, ...personFields } });
    const target = day !== null && held ? carriedEnd(def, item, held, day, days.calendar) : day;
    // Sans date montrée (une tâche qui n'a qu'un début) : seule la personne change.
    const plan = target === null ? ({ ok: false, why: changes ? null : M.NO_DATE } as const) : planCalendarMove(def, item, target, days.calendar);
    if (!plan.ok || target === null) {
      if (!plan.ok && plan.why !== null) return say(plan.why);
      if (!changes) return undefined;
      return void run(async () => {
        const r = await writeDates(gcall, item, personFields, personBefore, keep);
        if (!r.ok) return G.announceFailed(r.why);
        if (byKeyboard) focusAfter.current = { ref: item.ref, iso: target ?? '', person };
        const text = G.announcePerson(item.ref, person);
        return done({ text, undo: r.value, push: null }, text);
      });
    }
    const key = shownDateKey(def, item)!;
    // Période de planning après le geste (comme « Repousser les suivantes »), jamais la seule date montrée.
    const span = spanAfterMove(def, item, plan.fields) ?? { start: plan.start, end: plan.end };
    const late = lateSuccessors(id, span);
    void run(async () => {
      const r = await writeDates(gcall, item, { ...plan.fields, ...personFields }, { ...plan.before, ...personBefore }, keep);
      if (!r.ok) return G.announceFailed(r.why);
      if (byKeyboard) focusAfter.current = { ref: item.ref, iso: plan.fields[key]!, person };
      const parts = [M.announceMoved(item.ref, plan.fields[key]!), ...(changes ? [G.announcePerson(item.ref, person)] : [])];
      if (plan.startMoved) {
        const start = Object.entries(plan.fields).find(([k]) => k !== key)?.[1];
        if (start) parts.push(plan.counted === 'calendar' ? M.START_CALENDAR_DAYS : plan.counted === 'off' ? M.startKeptOff(start) : M.startKept(start, days.origin));
        if (days.mention) parts.push(`${days.mention}.`);
      }
      if (plan.offDay) parts.push(M.offDay(target, days.origin));
      parts.push(...brokenLimits(item, span, days.calendar));
      return told(id, parts, r.value, late);
    });
  };

  const stretch: CalendarMove['stretch'] = (id, edge, to, byKeyboard) => {
    const item = writableItem(id);
    if (!item) return;
    const shown = heldSpan(def, item);
    if (!shown) return say(M.NO_DATE);
    const days = daysOf(item);
    const plan = planCalendarStretch(def, item, edge, typeof to === 'string' ? to : shiftDays(shown[edge], to), days.calendar);
    if (!plan.ok) return plan.why === null ? undefined : say(plan.why);
    const span = spanAfterMove(def, item, plan.fields) ?? { start: plan.start, end: plan.end };
    const late = lateSuccessors(id, span);
    void run(async () => {
      const r = await writeDates(gcall, item, plan.fields, plan.before, keep);
      if (!r.ok) return G.announceFailed(r.why);
      if (byKeyboard) focusAfter.current = { ref: item.ref, iso: plan.end };
      const parts = [G.announceResized(item.ref, plan.start, plan.end), ...(plan.offDay ? [M.offDay(edge === 'end' ? plan.end : plan.start, days.origin)] : []), ...brokenLimits(item, span, days.calendar)];
      return told(id, parts, r.value, late);
    });
  };

  /** L'écart part de la date du dernier enregistrement : deux gestes rapides s'ajoutent, même avant la relecture de la liste. */
  const place: CalendarMove['place'] = (id, byDays, byKeyboard, person) => {
    const item = currentItem(id);
    const shown = item && (item.fields[shownDateKey(def, item) ?? ''] as string | undefined);
    move(id, shown ? shiftDays(shown, byDays) : null, byKeyboard, person);
  };

  /** « Repousser les suivantes » : plan refait sur les dates fraîches ; le geste et les suivantes ne font plus qu'un « Annuler ». */
  const pushSuccessors = () => {
    const pending = message.push;
    if (!pending) return;
    const item = currentItem(pending.itemId);
    const span = item ? planningSpan(def, item) : null;
    if (!item || !span) return say(G.ITEM_GONE);
    const w = lateSuccessors(item.id, span);
    if (!w) return say(M.DEPS_UNREAD);
    if (!w.ok) return say(w.why);
    if (w.writes.length === 0) return setMessage({ ...message, text: M.pushedNone, push: null });
    void run(async () => {
      const r = await writeShift(gcall, w.writes, keep, atomic);
      const steps = [pending.step, ...r.steps];
      const undo: GanttUndo = { kind: 'shift', steps };
      const told = (text: string) => done({ text, undo, push: null }, text, message.gesture);
      const written = w.writes.slice(0, r.steps.length).map((x) => ({ ref: x.ref, days: x.days }));
      if (r.failed && r.rolledBack) return told(G.shiftRefused(refOf(r.failed.itemId), r.failed.why, true));
      if (r.failed) {
        const at = w.writes.findIndex((x) => x.item.id === r.failed!.itemId);
        return told(G.shiftStopped(refOf(r.failed.itemId), r.failed.why, w.writes.slice(at).map((x) => x.ref)));
      }
      return told([G.shiftedSentence(written), G.keptSentence(w.kept), w.note ?? ''].filter((x) => x !== '').join(' '));
    });
  };

  const undo = () => {
    if (!message.undo || busyRef.current) return;
    if (message.gesture !== undefined) lastGestures.forget(message.gesture);
    void undoOne(message.undo);
  };

  // Clavier : après le geste, le focus revient à la pastille dans la case de sa nouvelle date, une fois la liste relue ; hors de la période
  // affichée, il va à « Annuler » et la phrase le dit.
  useEffect(() => {
    const f = focusAfter.current;
    if (f === null || busy) return;
    const listed = ctx.items.find((i) => i.ref === f.ref);
    // Changée de personne : la barre passe dans une autre ligne à la relecture ; avant, l'ancienne serait prise.
    if (f.person !== undefined && listed && assigneeOf(def, listed) !== f.person) return;
    // La personne est déjà sur un autre élément : le focus reste où elle est.
    const on = document.activeElement?.closest('[data-item-ref]');
    if (on && on.getAttribute('data-item-ref') !== f.ref) {
      focusAfter.current = null;
      return;
    }
    const root = barRef.current?.closest('.view');
    const chip = root?.querySelector<HTMLElement>(`td[data-date="${f.iso}"] li[data-item-ref="${CSS.escape(f.ref)}"] .calendar-chip, .team-bar[data-item-ref="${CSS.escape(f.ref)}"]`);
    if (chip) {
      focusAfter.current = null;
      chip.focus();
      return;
    }
    const key = listed ? shownDateKey(def, listed) : null;
    if (listed && key && listed.fields[key] === f.iso) {
      focusAfter.current = null;
      undoRef.current?.focus();
      setMessage((prev) => ({ ...prev, text: `${prev.text} ${M.OUT_OF_VIEW}` }));
    }
  }, [ctx.items, busy, def]);

  const cellProps: CalendarMove['cellProps'] = (iso) => ({
    onDragOver: (e) => {
      if (dragged.current === null) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      e.currentTarget.setAttribute('data-drop-target', 'true');
    },
    onDragLeave: (e) => e.currentTarget.removeAttribute('data-drop-target'),
    onDrop: (e) => {
      e.currentTarget.removeAttribute('data-drop-target');
      const { id, held } = dragged.current ?? { id: e.dataTransfer.getData(DRAG_TYPE) };
      dragged.current = null;
      if (!id) return;
      e.preventDefault();
      move(id, iso, false, undefined, held);
    },
  });
  const dragProps = (item: Item, held?: HeldBar) => ({
    draggable: canMove(item),
    onDragStart: (e: DragEvent<HTMLElement>) => {
      if (!canMove(item)) return e.preventDefault();
      dragged.current = { id: item.id, ...(held ? { held } : {}) };
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData(DRAG_TYPE, item.id);
    },
    onDragEnd: () => {
      dragged.current = null;
    },
  });
  const canStretch = (item: Item): boolean => canMove(item) && stretchRefusal(def, item) === null;
  const chipProps: CalendarMove['chipProps'] = (item) => ({
    ...dragProps(item),
    onKeyDown: (e) => {
      const by = stretchDelta(e);
      if (by !== null) {
        e.preventDefault();
        return stretch(item.id, 'end', by, true);
      }
      const delta = keyDelta(e);
      if (delta === null) return;
      e.preventDefault();
      const fresh = currentItem(item.id) ?? item;
      const key = shownDateKey(def, fresh);
      if (!key) return say(M.NO_DATE);
      move(item.id, shiftDays(fresh.fields[key] as string, delta), true);
    },
    ...(canMove(item) ? { 'aria-keyshortcuts': canStretch(item) ? M.KEYSHORTCUTS_STRETCH : M.KEYSHORTCUTS } : {}),
  });

  /** Annuler un ajout met à la corbeille : la Suppression est demandée (D-535). */
  const added = message.undo?.kind === 'created' ? currentItem(message.undo.itemId) : undefined;
  const undoNote = added ? itemRightNote(ctx.project, def, added.typeKey, 'delete') : null;
  const bar = (
    <div className="calendar-move" ref={barRef} data-testid="calendar-move">
      {(!can || hint) && <p className="muted small calendar-move-hint">{can ? hint : refusal}</p>}
      <span role="status" aria-live="polite" aria-atomic="true" data-testid="calendar-move-announce">
        {message.text}
      </span>
      {message.push && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={pushSuccessors} disabled={busy}>
          {M.PUSH}
        </button>
      )}
      {message.undo && (
        <button type="button" className="btn btn-secondary btn-sm" ref={undoRef} onClick={undo} title={undoNote ?? undefined} disabled={busy || undoNote !== null}>
          {busy ? G.WORKING : G.UNDO}
        </button>
      )}
    </div>
  );
  const ready = !busy && (!can || [team, dueDays, links].every((q) => q.failed || (!q.loading && q.data !== undefined)));
  return { cellProps, chipProps, tailProps: dragProps, canStretch, stretch, bar, undoable: message.undo !== null, undone, can, ready, canMove, tell: (text, undoOf) => setMessage(undoOf ? done({ text, undo: undoOf, push: null }, text) : { text, undo: null, push: null }), place, moveTo: (id, iso, byKeyboard, held) => move(id, iso, byKeyboard, undefined, held), create: (payload) => createItem(gcall, payload) };
}
