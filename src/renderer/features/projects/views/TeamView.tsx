/**
 * Plan de l'équipe (D-558, UC-16, UC-21) : une ligne par personne, ses tâches, ses absences, ses jours pris. Troisième affichage du Planning, pour
 * toutes les méthodes, sans charge à régler. Glisser une tâche change sa personne et sa date en une écriture ; plan, écriture et « Annuler » sont ceux
 * du calendrier (`use-calendar-move.tsx`), avec les jours de travail de la nouvelle personne.
 */
import { useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { ViewDef } from '../../../../core/contracts/method';
import { dayLongName, shiftWeeks, weekOf } from '../../../../core/domain/calendar-weeks';
import { dayNumber, formatDateFr, toIsoDate } from '../../../../core/domain/dates';
import { halvesAfterDates } from '../../../../core/domain/day-halves';
import { everyTypeWritable } from '../../../../core/domain/project-writable';
import { findState, findWorkflow } from '../../../../core/domain/method-model';
import { nearestPlanned } from '../../../../core/domain/plan-opening';
import { cutBar, pausesIn, pausesText } from '../../../../core/domain/task-pauses';
import { planTasks, teamPlan, type TeamRow, type TeamTask } from '../../../../core/domain/team-plan';
import { assigneeOf } from '../../../../core/reminders/compute';
import { useQuery } from '../../../api/hooks';
import { Avatar } from '../../../components/Avatar';
import { Sign } from '../../../components/icons';
import { blockedWords, overdueIds } from '../../../components/overdue';
import { FillProfileDialog } from '../../../components/FillProfile';
import { usePeople, useProfileNames } from '../../../components/people-context';
import { FILL, fillLabel, PROFILE_BADGE } from '../../../components/profile-text';
import { Button } from '../../../components/ui';
import type { ProjectContext, ViewExportScope } from '../../types';
import { useCalendarMove } from '../calendar-move/use-calendar-move';
import { shiftDays } from '../gantt/gantt-dates';
import { BarPauses, roomStyle } from './BarPauses';
import { ExportScopePublisher } from './export-scope-publisher';
import { FilterHidesAll, ViewHidesAll, filterEmptiesPlanning } from './FilterHidesAll';
import { ArchiveMention } from './KanbanArchivePanel';
import { FILTER_EMPTY_PLANNING, VIEW_EMPTY_DATED } from './kanban-filter-messages';
import { KanbanFilterBar } from './KanbanFilterBar';
import * as T from './team-messages';
import { readOtherTasks, type OtherTask } from './team-others';
import { DAYS_UNREAD, useProjectCalendars } from './use-project-calendars';
import { useViewFilter } from './use-shared-filter';
import { TEAM_DEFAULT, useDisplay, type TeamDisplay } from './view-display-memory';
import './team-view.css';

interface PlanTask extends TeamTask {
  item: Item | null;
  other: OtherTask | null;
}
const WEEKS = [2, 4, 8] as const;
const DRAG = 'application/x-project-os-item';

export function TeamView({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const today = toIsoDate(new Date());
  const [display, setDisplay] = useDisplay<TeamDisplay>('team', ctx.project.id, view.key, TEAM_DEFAULT);
  const set = (change: Partial<TeamDisplay>) => setDisplay({ ...display, ...change });
  const monday = weekOf(display.anchor ?? today).monday;
  const isos = useMemo(() => Array.from({ length: display.weeks * 7 }, (_, k) => shiftDays(monday, k)), [monday, display.weeks]);
  const move = useCalendarMove(ctx, view.typeKeys, T.TEAM_HINT);
  const { calendars, failed } = useProjectCalendars(ctx.project.id);
  const directory = usePeople();
  const profiles = useProfileNames();
  const [filling, setFilling] = useState<string | null>(null);
  // Un geste dans ce projet ne change rien aux autres : ils ne sont pas relus.
  const others = useQuery(
    () => (display.others ? readOtherTasks(ctx.project.id) : Promise.resolve(null)),
    [display.others, ctx.project.id],
    (n) => n.length === 0 || n.some((x) => x.projectId !== ctx.project.id),
  );
  const late = useMemo(() => overdueIds(def, ctx.items, today), [def, ctx.items, today]);
  const blocked = useMemo(() => blockedWords(def, ctx.items, today), [def, ctx.items, today]);

  const viewItems = useMemo(() => ctx.items.filter((x) => view.typeKeys.includes(x.typeKey)), [ctx.items, view.typeKeys]);
  const filter = useViewFilter(ctx, view, viewItems);
  const { tasks, undated } = useMemo(() => {
    const plan = planTasks(def, viewItems, filter.kept);
    return { tasks: plan.tasks.map((t): PlanTask => ({ ...t, other: null })), undated: plan.undated };
  }, [filter.kept, viewItems, def]);
  const rows = useMemo(() => {
    const mine = new Set(filter.unarchived.map((i) => assigneeOf(def, i)).filter((n): n is string => !!n));
    const names = display.everyone ? new Set([...mine, ...(directory ?? []).map((p) => p.name)]) : mine;
    const shared = (others.data?.tasks ?? []).filter((o) => names.has(o.person)).map((o): PlanTask => ({ id: o.id, person: o.person, start: o.start, end: o.end, pauses: o.pauses, closed: false, item: null, other: o }));
    return teamPlan(isos, [...tasks, ...shared], [...names], calendars);
  }, [filter.unarchived, def, display.everyone, directory, others.data, isos, tasks, calendars]);
  /** Bloqués et retards d'une personne, hors de la période affichée aussi : une tâche en retard finit souvent avant. */
  const alerts = (person: string | null) => {
    const own = tasks.filter((t) => t.person === person);
    return { blocked: own.filter((t) => blocked.has(t.id)).length, late: own.filter((t) => late.has(t.id) && !blocked.has(t.id)).length };
  };
  // Période vide : dire où sont les tâches les plus proches plutôt que « aucune date », qui serait faux (D-1242).
  const nearest = rows.some((r) => r.bars.length > 0) ? null : nearestPlanned(tasks, isos[0]!, isos[isos.length - 1]!);
  const planned = useMemo(() => (rows.length === 0 ? new Set(planTasks(def, viewItems, viewItems).tasks.map((t) => t.id)) : null), [rows.length, def, viewItems]);
  const isPlanned = (i: Item) => planned?.has(i.id) ?? true;
  const exportScope = useMemo<ViewExportScope>(
    () => ({ total: viewItems.length, shownIds: filter.kept.map((i) => i.id), filterActive: filter.narrowed, byView: filter.byView, archived: filter.archived, undated }),
    [viewItems, filter.kept, filter.narrowed, filter.byView, filter.archived, undated],
  );

  /** Tâche tenue et jour où elle a été prise : la date montrée suit l'écart, pas le bord de la barre. */
  const held = useRef<{ item: Item; day: string } | null>(null);
  const dayAt = (track: HTMLElement, x: number): string => {
    const box = track.getBoundingClientRect();
    return isos[Math.min(isos.length - 1, Math.max(0, Math.floor(((x - box.left) / box.width) * isos.length)))]!;
  };
  const drop = (e: DragEvent<HTMLElement>, person: string | null) => {
    e.currentTarget.removeAttribute('data-drop-target');
    const h = held.current;
    held.current = null;
    if (!h) return;
    e.preventDefault();
    move.place(h.item.id, dayNumber(dayAt(e.currentTarget, e.clientX)) - dayNumber(h.day), false, person);
  };
  const onKey = (e: KeyboardEvent, item: Item, rowIndex: number) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return;
    e.preventDefault();
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') return move.place(item.id, e.key === 'ArrowLeft' ? -1 : 1, true);
    const next = rows[rowIndex + (e.key === 'ArrowUp' ? -1 : 1)];
    if (next) move.place(item.id, 0, true, next.person);
  };

  const bar = ({ task, lane }: TeamRow<PlanTask>['bars'][number], rowIndex: number) => {
    const from = task.start < isos[0]! ? 0 : dayNumber(task.start) - dayNumber(isos[0]!);
    const to = Math.min(isos.length - 1, dayNumber(task.end) - dayNumber(isos[0]!));
    const cut = `${task.start < isos[0]! ? ' is-cut-left' : ''}${task.end > isos[isos.length - 1]! ? ' is-cut-right' : ''}`;
    const style = { gridColumn: `${from + 1} / ${to + 2}`, gridRow: lane + 2 };
    // Interruptions (D-1558), sur le morceau de barre que la période montre.
    const pauses = pausesIn(task, task.pauses);
    const cutAt = cutBar({ start: isos[from]!, end: isos[to]! }, pauses);
    const paused = pausesText(pauses);
    const share = (days: number) => `${(days / (to - from + 1)) * 100}%`;
    // Dans la barre, un pourcentage se compte sans ses deux retraits de 8 px.
    const inText = (days: number) => `calc(${share(days)} + ${(days / (to - from + 1)) * 16}px)`;
    if (task.other)
      return (
        <span key={task.id} className={`team-bar is-other${cut}`} style={style} title={`${task.other.title} — ${task.other.project}${paused ? `, ${paused}` : ''}. ${T.OTHER_FIXED}`}>
          <BarPauses cut={cutAt} size={share} />
          <span className="team-bar-title" style={roomStyle(cutAt, inText, 8)}>{task.other.project} : {task.other.title}</span>
        </span>
      );
    const item = task.item!;
    // `closed` réunit terminé et annulé, pour le compte des jours : le mot et le dessin viennent du statut.
    const state = task.closed ? findState(findWorkflow(def, item.typeKey), item.state) : null;
    const marks = halvesAfterDates(task, task.halves);
    const [first, last] = [formatDateFr(task.start) + marks[0], formatDateFr(task.end) + marks[1]];
    const word = blocked.get(item.id) ?? (late.has(item.id) ? 'en retard' : (state?.label ?? ''));
    const look = blocked.has(item.id) ? ' is-blocked' : late.has(item.id) ? ' is-late' : state?.category === 'cancelled' ? ' is-cancelled' : state ? ' is-closed' : '';
    return (
      <button
        key={task.id}
        type="button"
        className={`team-bar${cut}${look}`}
        style={style}
        data-item-ref={item.ref}
        aria-label={T.barName(item.ref, item.title, task.person, first, last, [paused, word].filter(Boolean).join(', '))}
        title={`${item.ref} — ${item.title}\n${first} → ${last}${paused ? `\n${paused}` : ''}`}
        draggable={move.canMove(item)}
        onClick={() => ctx.openItem(item.id)}
        onKeyDown={(e) => onKey(e, item, rowIndex)}
        onDragStart={(e) => {
          const track = e.currentTarget.closest<HTMLElement>('.team-track');
          if (!move.canMove(item) || !track) return e.preventDefault();
          held.current = { item, day: dayAt(track, e.clientX) };
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData(DRAG, item.id);
        }}
        onDragEnd={() => {
          held.current = null;
        }}
      >
        <BarPauses cut={cutAt} size={share} />
        {blocked.has(item.id) && <Sign kind="blocked" />}
        <span className="team-bar-title" style={roomStyle(cutAt, inText, 8)}>{item.title}</span>
      </button>
    );
  };

  const columns = { gridTemplateColumns: `repeat(${isos.length}, minmax(0, 1fr))` };
  return (
    <div className="view team-view" data-view={view.key} data-filter-frame="" data-testid="team-view" {...filter.frameProps}>
      <ExportScopePublisher projectId={ctx.project.id} viewKey={view.key} scope={exportScope} />
      <KanbanFilterBar {...filter.barProps} />
      <ArchiveMention count={filter.archived} withExport={true} exportRule="choice" />
      <div className="view-toolbar">
        <Button size="sm" onClick={() => set({ anchor: shiftWeeks(monday, -1) })} aria-label={T.PREVIOUS}>
          ‹
        </Button>
        <Button size="sm" onClick={() => set({ anchor: null })}>
          {T.TODAY}
        </Button>
        <Button size="sm" onClick={() => set({ anchor: shiftWeeks(monday, 1) })} aria-label={T.NEXT}>
          ›
        </Button>
        <select value={display.weeks} aria-label={T.WEEKS_LABEL} onChange={(e) => set({ weeks: Number(e.target.value) as TeamDisplay['weeks'] })}>
          {WEEKS.map((w) => (
            <option key={w} value={w}>
              {T.weeksText(w)}
            </option>
          ))}
        </select>
        <label className="check">
          <input type="checkbox" checked={display.others} onChange={(e) => set({ others: e.target.checked })} /> {T.OTHERS}
        </label>
        <label className="check">
          <input type="checkbox" checked={display.everyone} onChange={(e) => set({ everyone: e.target.checked })} /> {T.EVERYONE}
        </label>
        {undated > 0 && <span className="muted small">{T.undatedText(undated)}</span>}
      </div>
      {others.failed ? <p role="alert">{T.OTHERS_UNREAD}</p> : others.data && others.data.unread > 0 && <p role="alert">{T.othersUnreadText(others.data.unread)}</p>}
      {nearest && (
        <p className="muted" data-testid="team-nothing-here">
          <span role="status">{T.nothingHereText(nearest)}</span>{' '}
          <Button size="sm" onClick={() => set({ anchor: nearest.date })}>
            {T.goThereText(nearest)}
          </Button>
        </p>
      )}
      {rows.length === 0 ? (
        nearest ? null : filter.viewEmpties(isPlanned) ? (
          <ViewHidesAll text={VIEW_EMPTY_DATED} condition={filter.barProps.condition} />
        ) : filterEmptiesPlanning({ active: filter.active, total: filter.allowed.length, kept: filter.kept.length, hasDated: filter.allowed.some(isPlanned) }) ? (
          <FilterHidesAll text={FILTER_EMPTY_PLANNING} />
        ) : (
          <p className="muted">{T.EMPTY}</p>
        )
      ) : (
        <div className="team-plan" role="region" aria-label={T.TEAM_REGION} data-weeks={display.weeks}>
          <div className="team-plan-row team-head" aria-hidden="true">
            <span className="team-person" />
            <div className="team-track" style={columns}>
              {isos.map((iso, k) => (
                <span key={iso} className={`team-date${iso === today ? ' is-today' : ''}`}>
                  {k % 7 === 0 && <b style={{ width: 'calc(700% - 12px)' }}>{dayLongName(iso).split(' ').slice(1).join(' ')}</b>}
                  {display.weeks < 8 && <i>{Number(iso.slice(8))}</i>}
                </span>
              ))}
            </div>
          </div>
          {rows.map((r, rowIndex) => (
            <section key={r.person ?? ''} className="team-plan-row" data-person={r.person ?? ''} aria-label={r.person ?? T.NO_ONE}>
              <div className="team-person">
                <Avatar name={r.person} />
                <div>
                  <h3>
                  {r.person ?? T.NO_ONE}
                  {r.person && profiles.has(r.person) && <small data-team="profil">{PROFILE_BADGE}</small>}
                  {r.person && <small>{T.busyText(r.busy, r.worked)}</small>}
                  {alerts(r.person).blocked > 0 && <small className="team-blocked">{T.blockedText(alerts(r.person).blocked)}</small>}
                  {alerts(r.person).late > 0 && <small className="team-late">{T.lateText(alerts(r.person).late)}</small>}
                  {r.person && r.several > 0 && <small className="team-several">{T.severalText(r.several)}</small>}
                  </h3>
                  {r.person && profiles.has(r.person) && everyTypeWritable(ctx.project) && (
                    <Button size="sm" onClick={() => setFilling(r.person)} aria-label={fillLabel(r.person)}>
                      {FILL}
                    </Button>
                  )}
                </div>
              </div>
              <div
                className="team-track"
                style={{ ...columns, gridTemplateRows: `20px repeat(${Math.max(1, r.lanes)}, 28px) 1fr` }}
                onDragOver={(e) => {
                  if (!held.current) return;
                  e.preventDefault();
                  e.currentTarget.setAttribute('data-drop-target', 'true');
                }}
                onDragLeave={(e) => e.currentTarget.removeAttribute('data-drop-target')}
                onDrop={(e) => drop(e, r.person)}
              >
                {r.days.map((d, k) => (
                  <span
                    key={d.iso}
                    className={`team-day${d.absent ? ' is-absent' : d.off === 'full' ? ' is-off' : ''}${d.iso === today ? ' is-today' : ''}`}
                    style={{ gridColumn: k + 1 }}
                    title={d.absent ? `${r.person ?? ''} ne travaille pas` : d.count > 1 ? T.dayText(d.count) : undefined}
                  >
                    {r.person && d.count > 1 && <b>{d.count}</b>}
                  </span>
                ))}
                {r.bars.map((b) => bar(b, rowIndex))}
              </div>
            </section>
          ))}
        </div>
      )}
      {failed && <p className="muted small">{DAYS_UNREAD}</p>}
      {move.bar}
      {filling !== null && <FillProfileDialog profile={filling} projectId={ctx.project.id} onClose={() => setFilling(null)} />}
    </div>
  );
}
