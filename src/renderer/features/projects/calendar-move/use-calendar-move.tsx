/**
 * Glisser une date dans le calendrier (BAO-26, étape 3 ; UC-16) : gestionnaires de la souris (glisser une pastille, déposer sur un jour) et du clavier
 * (Alt + ← / → : un jour ; Alt + ↑ / ↓ : une semaine, comme le déplacement au clavier du Kanban), zone `aria-live`, « Annuler » et « Repousser les
 * suivantes ». `CalendarView.tsx` ne fait que brancher ces gestionnaires : aucune logique de date n'y est écrite.
 *
 * - Plan : `calendar-move-plan.ts` (date montrée par la vue, durée gardée en jours de travail de la personne responsable, sinon de l'équipe).
 * - Écriture et annulation : `writeDates`, `writeShift`, `undoChange` du Gantt (`items.update` avec `rev` ; l'annulation relit l'élément et ne remet
 *   l'ancienne valeur que si la date porte encore ce qui a été écrit).
 * - Successeurs : jamais d'eux-mêmes (question 2). Si des liens ne sont plus respectés, la phrase le dit et « Repousser les suivantes » les repousse par
 *   le plan de GANTT-LIENS (`successorWrites`, `planSuccessorShift`) ; le geste et les suivantes s'annulent alors en **un seul** « Annuler ».
 * - Droits : copie, projet non modifiable : aucune lecture de droit ; sinon `items.update` lu sans trace (`decisionFor`) ; jamais d'appel « pour voir ».
 *   Sans droit : pas de glisser, pas de raccourci (Alt + flèche dit la phrase), une phrase sous la grille.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type ReactElement } from 'react';
import type { ChangeNotice, Item } from '../../../../core/contracts/entities';
import { toIsoDate } from '../../../../core/domain/dates';
import { projectWritable } from '../../../../core/domain/project-writable';
import { planningSpan } from '../../../../core/domain/workday-spans';
import { assigneeOf } from '../../../../core/reminders/compute';
import { call, withBatch } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { callIfAllowed, decisionFor } from '../../../components/permissions';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';
import { shiftDays } from '../gantt/gantt-dates';
import * as G from '../gantt/gantt-messages';
import { buildGanttModel } from '../gantt/gantt-model';
import { rowDaysOf, type RowDays } from '../gantt/gantt-row-days';
import { accessChanged, dueDaysRefresh, successorWrites, type ShiftContext } from '../gantt/gantt-shift';
import { undoChange, writeDates, writeShift, type Atomic, type DatesUndo, type GanttCall, type GanttUndo } from '../gantt/gantt-write';
import { loadDueDays } from '../views/use-automations';
import { readScreenScope } from '../views/use-current-person';
import { loadTeamCalendar, planRefresh } from '../views/use-plan-days';
import { keyDelta, planCalendarMove, shownDateKey, spanAfterMove, successorsReport } from './calendar-move-plan';
import * as M from './calendar-move-messages';
import './calendar-move.css';

const DRAG_TYPE = 'application/x-project-os-item';

interface Message {
  text: string;
  undo: GanttUndo | null;
  /** Geste écrit dont des suivantes ne respectent plus leur lien : « Repousser les suivantes » est offert. */
  push: { itemId: string; step: DatesUndo } | null;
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
  /** Zone `aria-live`, « Annuler », « Repousser les suivantes » et la phrase de lecture seule : rendue à la fin de la vue. */
  bar: ReactElement;
}

export function useCalendarMove(ctx: ProjectContext): CalendarMove {
  const def = ctx.method.definition;
  const projectId = ctx.project.id;
  const copy = isCopy(ctx.project);
  const writable = projectWritable(ctx.project);
  // Droit lu sans trace, seulement pour un projet modifiable (copie ou projet clos : aucune lecture).
  const rights = useQuery<boolean>(
    () => (copy || !writable ? Promise.resolve(false) : decisionFor('items.update', projectId).then((d) => d.permission === 'yes')),
    [projectId, copy, writable],
    accessChanged,
  );
  // Copie ou projet non modifiable : jamais de geste, même si un droit lu plus tôt (autre projet) est encore en mémoire.
  const can = !copy && writable && rights.data === true;
  const refusal = copy || !writable || rights.data === false ? M.readOnlySentence(copy, writable) : null;

  // Lectures des jours et des liens : seulement si le geste est offert (aucune lecture inutile).
  const team = useQuery(() => (can ? loadTeamCalendar(projectId) : Promise.resolve(null)), [projectId, can], planRefresh(projectId));
  const dueDays = useQuery(
    async () => {
      if (!can) return null;
      const scope = await readScreenScope();
      return { of: await loadDueDays(scope.me ?? '', toIsoDate(new Date()), projectId) };
    },
    [projectId, can],
    dueDaysRefresh(projectId),
  );
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId) || accessChanged(n);
  const links = useQuery(
    () => (can ? callIfAllowed('links.list', { projectId, kind: 'depends_on', includeIncoming: true }, projectId) : Promise.resolve(null)),
    [projectId, can],
    concerns,
  );

  const [message, setMessage] = useState<Message>(EMPTY);
  const say = useCallback((text: string) => setMessage((prev) => ({ ...prev, text })), []);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const dragged = useRef<string | null>(null);
  /** Geste au clavier écrit : la pastille à reprendre au focus, dans la case de sa nouvelle date. */
  const focusAfter = useRef<{ ref: string; iso: string } | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  // Éléments rendus par `items.update` : un second geste rapide part de leur `rev` (comme le Gantt, I1).
  const saved = useRef(new Map<string, Item>());
  const keep = useCallback((item: Item) => {
    const known = saved.current.get(item.id);
    if (!known || item.rev > known.rev) saved.current.set(item.id, item);
  }, []);
  const itemById = useMemo(() => new Map<string, Item>(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const currentItem = (id: string): Item | undefined => {
    const listed = itemById.get(id);
    const kept = saved.current.get(id);
    return !kept ? listed : !listed || kept.rev > listed.rev ? kept : listed;
  };
  const refOf = (id: string): string => itemById.get(id)?.ref ?? G.OTHER_PROJECT_END;
  const gcall = call as unknown as GanttCall;

  const teamDays = team.data ? { calendar: team.data.calendar, origin: team.data.origin } : null;
  const daysOf = (item: Item): RowDays => rowDaysOf(dueDays.data ? assigneeOf(def, item) : null, dueDays.data?.of ?? null, teamDays);

  /** Entrée du plan des successeurs, lue au moment du geste : tous les éléments du projet et leurs liens de dépendance. */
  const shiftCtx = (): ShiftContext => {
    const model = buildGanttModel({ def, viewItems: ctx.items, kept: ctx.items, projectItems: ctx.items, links: links.data ?? null, phases: null });
    const rowDays = new Map<string, RowDays>(model.cpmTasks.map((t) => [t.id, rowDaysOf(dueDays.data ? t.assignee : null, dueDays.data?.of ?? null, teamDays)]));
    return { def, model, rowDays, team: teamDays?.calendar ?? null, projectItemIds: new Set(ctx.items.map((i) => i.id)), currentItem, refOf };
  };
  /** Successeurs qui ne respectent plus leur lien si `id` prend la période donnée. */
  const lateSuccessors = (id: string, span: { start: string; end: string }) => (links.data ? successorWrites(shiftCtx(), { id, ...span }) : null);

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

  const move = (id: string, target: string, byKeyboard: boolean) => {
    if (busyRef.current) return say(G.BUSY);
    if (!can) return refusal ? say(refusal) : undefined;
    const item = currentItem(id);
    if (!item) return say(G.ITEM_GONE);
    const days = daysOf(item);
    const plan = planCalendarMove(def, item, target, days.calendar);
    if (!plan.ok) return plan.why === null ? undefined : say(plan.why);
    const key = shownDateKey(def, item)!;
    // Période de planning après le geste (comme « Repousser les suivantes »), jamais la seule date montrée.
    const late = lateSuccessors(id, spanAfterMove(def, item, plan.fields) ?? { start: plan.start, end: plan.end });
    void run(async () => {
      const r = await writeDates(gcall, item, plan.fields, plan.before, keep);
      if (!r.ok) return G.announceFailed(r.why);
      if (byKeyboard) focusAfter.current = { ref: item.ref, iso: plan.fields[key]! };
      const parts = [M.announceMoved(item.ref, plan.fields[key]!)];
      if (plan.startMoved) {
        const start = Object.entries(plan.fields).find(([k]) => k !== key)?.[1];
        if (start) parts.push(plan.counted === 'calendar' ? M.START_CALENDAR_DAYS : M.startKept(start, days.origin));
        if (days.mention) parts.push(`${days.mention}.`);
      }
      if (plan.offDay) parts.push(M.offDay(target, days.origin));
      const report = successorsReport(late);
      parts.push(...report.parts);
      return { text: parts.join(' '), undo: r.value, push: report.push ? { itemId: id, step: r.value } : null };
    });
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
    if (w.writes.length === 0) return setMessage({ text: M.pushedNone, undo: message.undo, push: null });
    void run(async () => {
      const r = await writeShift(gcall, w.writes, keep, withBatch as unknown as Atomic<GanttCall>);
      const steps = [pending.step, ...r.steps];
      const undo: GanttUndo = { kind: 'shift', steps };
      const written = w.writes.slice(0, r.steps.length).map((x) => ({ ref: x.ref, days: x.days }));
      if (r.failed && r.rolledBack) return { text: G.shiftRefused(refOf(r.failed.itemId), r.failed.why, true), undo, push: null };
      if (r.failed) {
        const at = w.writes.findIndex((x) => x.item.id === r.failed!.itemId);
        return { text: G.shiftStopped(refOf(r.failed.itemId), r.failed.why, w.writes.slice(at).map((x) => x.ref)), undo, push: null };
      }
      return { text: [G.shiftedSentence(written), G.keptSentence(w.kept), w.note ?? ''].filter((x) => x !== '').join(' '), undo, push: null };
    });
  };

  const undo = () => {
    const u = message.undo;
    if (!u) return;
    void run(async () => {
      const r = await undoChange(gcall, u, keep);
      if (!r.ok) return { text: G.undoRefused(r.why), undo: u, push: message.push };
      const report = r.value;
      return { text: report ? G.undoReport(report.restored, report.kept.map((k) => ({ ref: refOf(k.itemId), why: k.why })), report.linkWhy, report.linkNote) : G.announceUndone, undo: null, push: null };
    });
  };

  // Clavier : après le geste, le focus revient à la pastille dans la case de sa nouvelle date, une fois la liste relue ; hors de la période
  // affichée, il va à « Annuler » et la phrase le dit.
  useEffect(() => {
    const f = focusAfter.current;
    if (f === null || busy) return;
    const root = barRef.current?.closest('.view');
    const chip = root?.querySelector<HTMLElement>(`td[data-date="${f.iso}"] li[data-item-ref="${CSS.escape(f.ref)}"] .calendar-chip`);
    if (chip) {
      focusAfter.current = null;
      chip.focus();
      return;
    }
    const listed = ctx.items.find((i) => i.ref === f.ref);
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
      const id = dragged.current ?? e.dataTransfer.getData(DRAG_TYPE);
      dragged.current = null;
      if (!id) return;
      e.preventDefault();
      move(id, iso, false);
    },
  });
  const chipProps: CalendarMove['chipProps'] = (item) => ({
    draggable: can,
    onDragStart: (e) => {
      if (!can) return e.preventDefault();
      dragged.current = item.id;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData(DRAG_TYPE, item.id);
    },
    onDragEnd: () => {
      dragged.current = null;
    },
    onKeyDown: (e) => {
      const delta = keyDelta(e);
      if (delta === null) return;
      e.preventDefault();
      const fresh = currentItem(item.id) ?? item;
      const key = shownDateKey(def, fresh);
      if (!key) return say(M.NO_DATE);
      move(item.id, shiftDays(fresh.fields[key] as string, delta), true);
    },
    ...(can ? { 'aria-keyshortcuts': M.KEYSHORTCUTS } : {}),
  });

  const bar = (
    <div className="calendar-move" ref={barRef} data-testid="calendar-move">
      <p className="muted small calendar-move-hint">{can ? M.HINT : refusal}</p>
      <span role="status" aria-live="polite" aria-atomic="true" data-testid="calendar-move-announce">
        {message.text}
      </span>
      {message.push && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={pushSuccessors} disabled={busy}>
          {M.PUSH}
        </button>
      )}
      {message.undo && (
        <button type="button" className="btn btn-secondary btn-sm" ref={undoRef} onClick={undo} disabled={busy}>
          {busy ? G.WORKING : G.UNDO}
        </button>
      )}
    </div>
  );
  return { cellProps, chipProps, bar };
}
