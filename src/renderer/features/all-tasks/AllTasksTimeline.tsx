/**
 * Planning de tous les projets (D-616) : une frise unique, une partie par projet qui se replie. Même dessin que le Planning d'un projet
 * (classes de `TimelineView`) ; les calculs sont dans `all-tasks-timeline.ts`. Les week-ends ne sont pas grisés : aucun calendrier n'est commun.
 */
import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { foldedAtStart, placeOf, planFrame, planProject, type PlanFrame, type PlanRow, type ProjectPlan } from '../../../core/domain/all-tasks-timeline';
import { dayNumber, formatDateFr } from '../../../core/domain/dates';
import { qualifiedRef } from '../../../core/domain/qualified-ref';
import { graduations, monthSegments, scaleAvailable, TIMELINE_SCALES, type TimelineScale } from '../../../core/domain/timeline-scale';
import { planningSpan } from '../../../core/domain/workday-spans';
import { Sign } from '../../components/icons';
import { BlockedTag, OverdueTag } from '../../components/overdue';
import { MoreButton } from '../../components/slices';
import { plural } from '../../components/text';
import { Button, EmptyState } from '../../components/ui';
import { isPointMilestone, milestoneTimelineName, milestoneTimelineTitle } from '../projects/milestones/milestone-marks';
import { SCALE_GROUP, SCALE_LABELS } from '../projects/views/timeline-messages';
import '../projects/views/timeline-scale.css';
import type { CommonViewProps } from './AllTasksPage';
import type { ProjectTasks, Task } from './data';

/** Colonne des noms, en pixels : la même que dans le Planning d'un projet. */
const NAMES_WIDTH = 320;
/** Lignes dessinées d'abord dans un projet, puis à chaque suite. */
const SLICE = 100;

interface Settings {
  scale: TimelineScale;
  done: boolean;
  /** Projets repliés ou dépliés par la personne ; les autres suivent `foldedAtStart`. */
  folds: Readonly<Record<string, boolean>>;
}
/** Gardé tant que l'application est ouverte. */
let remembered: Settings = { scale: 'auto', done: false, folds: {} };

interface Part {
  owner: ProjectTasks;
  plan: ProjectPlan<Task>;
}
type Open = (projectId: string, itemId: string) => void;
type Frame = Pick<PlanFrame, 'from' | 'plan'> & { todayLeft: number };

export function AllTasksTimeline({ projects, everyProject, today, tools, onOpen }: CommonViewProps) {
  const [settings, setSettings] = useState(remembered);
  const change = useCallback((next: Partial<Settings>) => setSettings((remembered = { ...remembered, ...next })), []);
  const parts = useMemo(() => projects.map((owner): Part => ({ owner, plan: planProject(owner.def, owner.tasks, today, settings.done) })), [projects, today, settings.done]);
  const sum = (of: (plan: ProjectPlan<Task>) => number) => parts.reduce((n, p) => n + of(p.plan), 0);
  const [rows, doneHidden, far] = [sum((p) => p.rows.length), sum((p) => p.doneHidden), sum((p) => p.far)];
  const shown = useMemo(() => parts.filter(({ plan }) => plan.rows.length + plan.undated + plan.far > 0), [parts]);

  // Largeur offerte aux dates : une courte période la remplit au lieu de s'arrêter au milieu de l'écran.
  const [room, setRoom] = useState(0);
  const frame = useMemo(() => planFrame(parts.map((p) => p.plan.period), today, settings.scale, room), [parts, today, settings.scale, room]);
  const startFolded = foldedAtStart(shown.length, rows);
  const fold = useCallback((projectId: string, folded: boolean) => change({ folds: { ...remembered.folds, [projectId]: folded } }), [change]);
  const latest = useRef(onOpen);
  latest.current = onOpen;
  const open = useCallback<Open>((projectId, itemId) => latest.current(projectId, itemId), []);

  return (
    <div className="view">
      {tools(<DisplayMenu scale={frame.scale} days={frame.days} done={settings.done} onScale={(scale) => change({ scale })} onDone={(done) => change({ done })} />)}
      {rows > 0 ? (
        <Chart frame={frame} today={today} which={shown.map((p) => p.owner.project.id).join()} onRoom={setRoom}>
          {(drawn) =>
            shown.map(({ owner, plan }) => (
              <ProjectPart key={owner.project.id} owner={owner} plan={plan} frame={drawn} folded={settings.folds[owner.project.id] ?? startFolded} onFold={fold} onOpen={open} />
            ))
          }
        </Chart>
      ) : projects.length === 0 ? (
        <EmptyState title="Aucun élément avec ces filtres">« Tout montrer » les retire.</EmptyState>
      ) : doneHidden > 0 ? (
        <EmptyState title="Tout ce qui a une date est terminé" action={<Button onClick={() => change({ done: true })}>Montrer les éléments terminés</Button>} />
      ) : far > 0 ? null : everyProject.some((p) => p.tasks.some((t) => planningSpan(p.def, t.item) !== null)) ? (
        <EmptyState title="Aucun élément daté avec ces filtres">« Tout montrer » les retire.</EmptyState>
      ) : (
        <EmptyState title="Aucun élément n’a de date">Donnez une date de début ou une échéance à une tâche : elle paraîtra ici.</EmptyState>
      )}
      {far > 0 && (
        <p className="muted small all-tasks-note" role="status">
          {plural(far, 'élément daté', 'éléments datés')} à plus de dix ans d’aujourd’hui : {far > 1 ? 'ils ne sont pas dessinés' : 'il n’est pas dessiné'}.
        </p>
      )}
      {rows > 0 && doneHidden > 0 && (
        <p className="muted small all-tasks-note" role="status" data-testid="all-tasks-done-hidden">
          {plural(doneHidden, 'élément terminé n’est pas montré', 'éléments terminés ne sont pas montrés')}. Le bouton « Affichage » permet de {doneHidden > 1 ? 'les' : 'le'} voir.
        </p>
      )}
    </div>
  );
}

/** Zone qui défile : en-tête des dates, repère d'aujourd'hui, puis les projets. S'ouvre une semaine avant aujourd'hui. */
function Chart({ frame, today, which, onRoom, children }: { frame: PlanFrame; today: string; which: string; onRoom: (width: number) => void; children: (frame: Frame) => ReactNode }) {
  const { from, plan } = frame;
  const { dayWidth, width } = plan;
  const todayLeft = (dayNumber(today) - from) * dayWidth + dayWidth / 2;
  const drawn = useMemo<Frame>(() => ({ from, plan, todayLeft }), [from, plan, todayLeft]);
  const months = useMemo(() => monthSegments(from, plan.drawnDays, dayWidth), [from, plan, dayWidth]);
  const ticks = useMemo(() => graduations(from, plan), [from, plan]);

  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = scroller.current!;
    const measure = () => onRoom(el.clientWidth - NAMES_WIDTH);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [onRoom]);

  // Date voulue au bord gauche : aujourd'hui moins une semaine, puis celle où la personne a défilé. Une autre échelle ou un filtre la garde.
  const leftDay = useRef(dayNumber(today) - 7);
  const placed = useRef(0);
  useLayoutEffect(() => {
    const el = scroller.current!;
    el.scrollLeft = Math.round((leftDay.current - from) * dayWidth);
    placed.current = el.scrollLeft;
  }, [from, dayWidth, width]);
  // D'autres projets montrés : la lecture reprend en haut.
  useLayoutEffect(() => {
    scroller.current!.scrollTop = 0;
  }, [which]);
  const follow = () => {
    const left = scroller.current!.scrollLeft;
    if (Math.abs(left - placed.current) <= 1) return;
    placed.current = left;
    leftDay.current = from + left / dayWidth;
  };

  return (
    <div className="timeline-scroll all-tasks-timeline" role="region" aria-label="Planning de tous les projets" tabIndex={0} ref={scroller} onScroll={follow}>
      <div className="timeline-grid" style={{ width: width + NAMES_WIDTH, '--timeline-names': `${NAMES_WIDTH}px` } as CSSProperties}>
        <div className="timeline-header">
          <div className="timeline-label-col">Projets et éléments</div>
          <div className="timeline-scale" style={{ width }}>
            {months.map((m) => (
              <div key={m.left} className="timeline-month" style={{ left: m.left, width: m.width }}>
                <span>{m.label}</span>
              </div>
            ))}
            {ticks.map((t) => (
              <div key={t.key} className="timeline-day" data-day={t.key} style={{ left: t.left, width: t.width }}>
                {t.label}
              </div>
            ))}
          </div>
        </div>
        <div className="timeline-body">
          <div className="timeline-today" style={{ left: NAMES_WIDTH + todayLeft }} aria-hidden="true" />
          {children(drawn)}
        </div>
      </div>
    </div>
  );
}

/** Un projet : son titre, qui le replie, puis ses éléments datés par tranches. Replié, une barre fine dit sa période. */
const ProjectPart = memo(function ProjectPart({ owner, plan, frame, folded, onFold, onOpen }: Part & { frame: Frame; folded: boolean; onFold: (projectId: string, folded: boolean) => void; onOpen: Open }) {
  const { project } = owner;
  const { rows, undated, period } = plan;
  const [limit, setLimit] = useState(SLICE);
  const open = rows.length > 0 && !folded;
  const dates = period && (period.start === period.end ? `le ${formatDateFr(period.start)}` : `du ${formatDateFr(period.start)} au ${formatDateFr(period.end)}`);
  const title = (
    <>
      <span className="all-tasks-project-name">
        {project.code && <span className="project-code">{project.code}</span>}
        <span title={project.name}>{project.name}</span>
      </span>
      <span className="all-tasks-project-count">
        {plural(rows.length + undated + plan.far, 'élément', 'éléments')}
        {undated > 0 && ` · ${undated} sans date`}
        {dates && <span className="sr-only">, {dates}</span>}
      </span>
    </>
  );
  return (
    <div role="group" aria-label={project.name} data-project-id={project.id}>
      <div className={`timeline-row all-tasks-project${open ? ' is-open' : ''}`}>
        <h2 className="timeline-label-col">
          {rows.length > 0 ? (
            <button type="button" className="all-tasks-fold" aria-expanded={open} onClick={() => onFold(project.id, open)}>
              <Sign kind={open ? 'open' : 'closed'} />
              <span>{title}</span>
            </button>
          ) : (
            <span className="all-tasks-fold">
              <span>{title}</span>
            </span>
          )}
        </h2>
        <div className="all-tasks-project-track" style={{ width: frame.plan.width }}>
          {open && <span className="timeline-today" style={{ left: frame.todayLeft }} aria-hidden="true" />}
          {period && !open && <span className="all-tasks-period" style={placeOf(period, frame)} title={`${project.name}, ${dates}`} aria-hidden="true" />}
        </div>
      </div>
      {open && (
        <ul className="all-tasks-rows">
          {rows.slice(0, limit).map((row) => (
            <TaskRow key={row.task.item.id} row={row} owner={owner} frame={frame} onOpen={onOpen} />
          ))}
          {rows.length > limit && (
            <li className="timeline-row all-tasks-more">
              <MoreButton what="lignes" rest={rows.length - limit} onMore={() => setLimit(limit + SLICE)} />
            </li>
          )}
        </ul>
      )}
    </div>
  );
});

/** Une ligne : le nom et la barre ouvrent la fiche. Un blocage passe avant un retard. */
const TaskRow = memo(function TaskRow({ row, owner, frame, onOpen }: { row: PlanRow<Task>; owner: ProjectTasks; frame: Frame; onOpen: Open }) {
  const { task, start, end } = row;
  const { item, blocked } = task;
  const late = task.late && blocked === null;
  const point = isPointMilestone(owner.def, item.typeKey);
  const { left, width } = placeOf(point ? { start: end, end } : row, frame);
  const tail = task.late && !point ? frame.todayLeft - (left + width) : 0;
  const ref = qualifiedRef(owner.project, item.ref);
  const when = point ? milestoneTimelineName(ref, item.title, end) : `${ref} ${item.title}, ${start === end ? `le ${formatDateFr(end)}` : `du ${formatDateFr(start)} au ${formatDateFr(end)}`}`;
  const name = `${when}, projet ${owner.project.name}${blocked ? `, ${blocked.toLowerCase()}` : late ? ', en retard' : ''}`;
  const tip = point ? milestoneTimelineTitle(ref, item.title, end) : `${ref} — ${item.title} : ${formatDateFr(start)} → ${formatDateFr(end)}`;
  const press = { type: 'button' as const, title: tip, 'aria-label': name, onClick: () => onOpen(owner.project.id, item.id) };
  return (
    <li className="timeline-row" data-item-id={item.id}>
      <div className="timeline-label-col">
        {blocked !== null && <BlockedTag label={blocked} />}
        {late && <OverdueTag compact due={task.due ?? end} />}
        <button {...press} className="link-button">
          <span className="ref">{item.ref}</span> {item.title}
        </button>
      </div>
      <div className="timeline-track" style={{ width: frame.plan.width }}>
        {tail > 0 && <span className={`timeline-late-tail${blocked !== null ? ' is-blocked' : ''}`} aria-hidden="true" style={{ left: left + width, width: tail }} />}
        <button
          {...press}
          className={`timeline-bar cat-${task.column === 'done' || task.column === 'active' ? task.column : 'todo'}${late ? ' is-overdue' : ''}${blocked !== null ? ' is-blocked' : ''}${point ? ' is-milestone' : ''}`}
          style={{ left, width: Math.max(width, 8) }}
        >
          {width > 60 && item.title}
        </button>
      </div>
    </li>
  );
});

/** Bouton « Affichage » : échelle et éléments terminés dans un petit panneau. Échap le ferme et rend le focus ; un clic ou le focus ailleurs le ferme. */
function DisplayMenu({ scale, days, done, onScale, onDone }: { scale: TimelineScale; days: number; done: boolean; onScale: (scale: TimelineScale) => void; onDone: (done: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = () => box.current?.querySelector('button');
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      if (box.current?.contains(e.target as Node)) return;
      setOpen(false);
      // Un clic sur une zone sans contrôle laisserait le focus sur la page : il revient au bouton.
      setTimeout(() => document.activeElement === document.body && button()?.focus());
    };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [open]);
  const tooFine = TIMELINE_SCALES.filter((s) => !scaleAvailable(s, days)).map((s) => `« ${SCALE_LABELS[s]} »`);
  return (
    <div
      ref={box}
      className="all-tasks-display"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return;
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        button()?.focus();
      }}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <Button aria-expanded={open} {...(open ? { 'aria-controls': id } : {})} onClick={() => setOpen(!open)}>
        Affichage <Sign kind="open" />
      </Button>
      {open && (
        <div id={id} className="all-tasks-display-panel" role="group" aria-label="Affichage du planning" tabIndex={-1}>
          <p className="muted small" aria-hidden="true">
            {SCALE_GROUP}
          </p>
          <div className="timeline-radios" role="radiogroup" aria-label={SCALE_GROUP}>
            {TIMELINE_SCALES.map((value) => {
              const inactive = !scaleAvailable(value, days);
              return (
                <label key={value} className="timeline-radio">
                  <input
                    type="radio"
                    name={`${id}-scale`}
                    checked={scale === value}
                    aria-disabled={inactive || undefined}
                    aria-describedby={inactive ? `${id}-why` : undefined}
                    onChange={() => {
                      if (!inactive) onScale(value);
                    }}
                  />
                  <span>{SCALE_LABELS[value]}</span>
                </label>
              );
            })}
          </div>
          {tooFine.length > 0 && (
            <p id={`${id}-why`} className="muted small">
              {tooFine.join(' et ')} : trop de détail pour une durée aussi longue.
            </p>
          )}
          <label className="check">
            <input type="checkbox" checked={done} onChange={(e) => onDone(e.target.checked)} />
            Montrer les éléments terminés
          </label>
        </div>
      )}
    </div>
  );
}
