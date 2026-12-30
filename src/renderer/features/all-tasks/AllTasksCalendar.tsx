/**
 * Calendrier de tous les projets (D-615) : la grille du calendrier d'un projet, avec le projet devant chaque titre. Glisser une pastille change la
 * date dans son projet, par le même geste que son calendrier (`useCalendarMove`) : durée gardée, suivantes, « Annuler », droits.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Item } from '../../../core/contracts/entities';
import { addDays } from '../../../core/domain/dates';
import { dayMark, type DayMark } from '../../../core/domain/day-marks';
import { findType } from '../../../core/domain/method-model';
import { itemReadOnlyReason, itemWritable } from '../../../core/domain/project-writable';
import { projectPrefix, qualifiedRef } from '../../../core/domain/qualified-ref';
import { plural } from '../../components/text';
import { EmptyState } from '../../components/ui';
import { HINT } from '../projects/calendar-move/calendar-move-messages';
import { keyDelta } from '../projects/calendar-move/calendar-move-plan';
import { useCalendarMove, type CalendarMove } from '../projects/calendar-move/use-calendar-move';
import { CalendarDayDialog, useDayDialogFocus } from '../projects/views/CalendarDayDialog';
import { CalendarArrows, CalendarGrid, CalendarModes, CalendarTitle, entriesOfDay, listDays, placeEntry, type PlacedEntry } from '../projects/views/CalendarGrid';
import { CalendarList } from '../projects/views/CalendarParts';
import { DAYS_UNREAD } from '../projects/views/use-project-calendars';
import { CALENDAR_DEFAULT, type CalendarDisplay } from '../projects/views/view-display-memory';
import type { CommonViewProps } from './AllTasksPage';
import type { ProjectTasks } from './data';
import { useTeamDays } from './team-days';

/** Mode et jour affichés, gardés tant que l'application est ouverte. */
let remembered: CalendarDisplay = CALENDAR_DEFAULT;

/** Changement de date demandé, en attente des jours et des liens de son projet : `days` jours après `to`, sinon après la date enregistrée. */
interface Shift {
  projectId: string;
  itemId: string;
  to: string | null;
  days: number;
  byKeyboard: boolean;
}
interface Gestures {
  /** Projets dont une date vient de changer ici, le dernier d'abord : chacun garde sa phrase et son « Annuler ». */
  projects: readonly string[];
  /** Un geste au plus par élément, dans l'ordre. */
  queue: readonly Shift[];
}

/** Ajoute un geste. Au clavier, les pas s'ajoutent à celui qui attend ; à la souris, le jour visé remplace tout. Deux projets restent, plus ceux qui attendent. */
export function withGesture({ projects, queue }: Gestures, shift: Shift): Gestures {
  const waiting = queue.find((s) => s.itemId === shift.itemId);
  const next = waiting && shift.to === null ? { ...shift, to: waiting.to, days: waiting.days + shift.days } : shift;
  const others = projects.filter((id) => id !== shift.projectId);
  return {
    projects: [shift.projectId, ...others.filter((id, i) => i === 0 || queue.some((s) => s.projectId === id))],
    queue: waiting ? queue.map((s) => (s === waiting ? next : s)) : [...queue, next],
  };
}

const named = (owner: ProjectTasks, item: Item): Item => ({ ...item, ref: qualifiedRef(owner.project, item.ref) });

export function AllTasksCalendar({ projects, everyProject, today, tools, onOpen, colorOf }: CommonViewProps) {
  const [display, setDisplay] = useState(remembered);
  const show = (next: CalendarDisplay) => setDisplay((remembered = next));
  const [openDay, setOpenDay] = useState<string | null>(null);
  const modeButton = useRef<HTMLButtonElement>(null);
  const moreSelector = useCallback((iso: string) => `[data-date="${iso}"] .calendar-more`, []);
  useDayDialogFocus(openDay, modeButton, moreSelector);

  const { entries, owners, late, blocked, undated } = useMemo(() => {
    const entries: PlacedEntry[] = [];
    const owners = new Map<string, ProjectTasks>();
    const late = new Set<string>();
    const blocked = new Map<string, string>();
    let undated = 0;
    for (const owner of projects)
      for (const task of owner.tasks) {
        const entry = placeEntry(owner.def, named(owner, task.item));
        if (!entry) {
          undated += 1;
          continue;
        }
        entries.push(entry);
        owners.set(entry.id, owner);
        if (task.late) late.add(entry.id);
        if (task.blocked !== null) blocked.set(entry.id, task.blocked);
      }
    // Un même jour : les blocages, puis les retards, puis projet par projet.
    const rank = ({ id }: PlacedEntry) => (blocked.has(id) ? 0 : late.has(id) ? 1 : 2);
    return { entries: entries.sort((a, b) => rank(a) - rank(b)), owners, late, blocked, undated };
  }, [projects]);
  const ownerOf = (item: Item): ProjectTasks => owners.get(item.id)!;

  // Jours de l'équipe et absences des personnes montrées : les mêmes pour tous les projets.
  const { days, failed } = useTeamDays();
  const people = useMemo(() => new Set(entries.flatMap((e) => e.person ?? [])), [entries]);
  const markOf = (iso: string): DayMark | undefined => (days ? dayMark(iso, days.team, days.all, people) : undefined);

  const dragged = useRef<PlacedEntry | null>(null);
  const [gestures, setGestures] = useState<Gestures>({ projects: [], queue: [] });
  /** Projet dont une pastille voyage : ses jours et ses liens se lisent pendant ce temps. */
  const [carried, setCarried] = useState<string | null>(null);
  const [refused, setRefused] = useState('');
  const ask = (item: Item, to: string | null, days: number) => {
    // Un filtre ou un collègue a pu retirer l'élément pendant qu'il voyageait.
    const owner = owners.get(item.id);
    setRefused(owner ? '' : `${item.ref} n’est plus montré ici : sa date n’a pas changé.`);
    if (owner) setGestures((now) => withGesture(now, { projectId: owner.project.id, itemId: item.id, to, days, byKeyboard: to === null }));
  };
  // Un geste dont le projet n'est plus lu est abandonné et dit : il ne s'écrit pas plus tard, au retour du projet.
  useEffect(() => {
    const kept = gestures.queue.filter((s) => everyProject.some((p) => p.project.id === s.projectId));
    if (kept.length === gestures.queue.length) return;
    setGestures((now) => ({ ...now, queue: kept }));
    setRefused('Le projet n’est plus montré ici : la date n’a pas changé.');
  }, [gestures.queue, everyProject]);
  const taken = useCallback((shift: Shift) => setGestures((now) => ({ ...now, queue: now.queue.filter((s) => s !== shift) })), []);
  /** Ctrl + Z peut défaire un geste d'un projet précédent : c'est sa phrase qui se lit alors. */
  const undone = useCallback((projectId: string) => setGestures((now) => ({ ...now, projects: [projectId, ...now.projects.filter((id) => id !== projectId)] })), []);
  const move: Pick<CalendarMove, 'cellProps' | 'chipProps'> = {
    cellProps: (iso) => ({
      onDragOver: (e) => {
        if (!dragged.current) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        e.currentTarget.setAttribute('data-drop-target', 'true');
      },
      onDragLeave: (e) => e.currentTarget.removeAttribute('data-drop-target'),
      onDrop: (e) => {
        e.currentTarget.removeAttribute('data-drop-target');
        const entry = dragged.current;
        dragged.current = null;
        if (!entry) return;
        e.preventDefault();
        // Le jour visé, jamais un écart : la date a pu changer ailleurs pendant le voyage.
        if (iso !== entry.end) ask(entry.item, iso, 0);
      },
    }),
    chipProps: (item) => {
      const owner = ownerOf(item);
      const writable = itemWritable(owner.project, owner.def, item.typeKey);
      return {
        draggable: writable,
        onDragStart: (e) => {
          const entry = entries.find((x) => x.id === item.id);
          if (!writable || !entry) return e.preventDefault();
          dragged.current = entry;
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', item.ref);
          setCarried(owner.project.id);
        },
        onDragEnd: () => {
          dragged.current = null;
          setCarried(null);
        },
        onKeyDown: (e) => {
          const by = keyDelta(e);
          if (by === null) return;
          e.preventDefault();
          if (writable) ask(item, null, by);
          else setRefused(`${owner.project.name} : ${itemReadOnlyReason(owner.project, owner.def, item.typeKey) ?? ''}`);
        },
        ...(writable ? { 'aria-keyshortcuts': 'Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown' } : {}),
      };
    },
  };

  const projectOf = (item: Item) => {
    const { project, def } = ownerOf(item);
    return (
      <>
        <span className="project-code" aria-hidden="true" title={project.name}>
          {projectPrefix(project)}
        </span>
        {findType(def, item.typeKey)?.traits.includes('meeting') && <span className="milestone-word">Réunion </span>}
      </>
    );
  };
  // Ouverte depuis « +N autres », la fiche y ramène.
  const open = (item: Item) => onOpen(ownerOf(item).project.id, item.id, openDay !== null ? moreSelector(openDay) : undefined);
  const common = { defOf: (item: Item) => ownerOf(item).def, late, blocked, today };
  const { mode } = display;
  const anchor = display.anchor ?? today;

  return (
    <div className="view calendar">
      {tools()}
      {projects.length === 0 ? (
        <EmptyState title="Aucun élément avec ces filtres">« Tout montrer » les retire.</EmptyState>
      ) : (
        <>
          <div className="view-toolbar">
            <CalendarArrows display={display} today={today} onDisplay={show} />
            <CalendarTitle display={display} today={today} />
            {undated > 0 && <span className="muted small">{plural(undated, 'élément sans date non affiché', 'éléments sans date non affichés')}</span>}
            <CalendarModes display={display} onDisplay={show} current={modeButton} />
          </div>
          {mode === 'list' ? (
            <CalendarList {...common} tintOf={colorOf} days={listDays(entries, anchor).map((d) => ({ ...d, mark: markOf(d.iso) }))} before={projectOf} onOpen={open} />
          ) : (
            <CalendarGrid {...common} tintOf={colorOf} mode={mode} anchor={anchor} entries={entries} markOf={markOf} move={move} markBefore={projectOf} onOpen={open} onMore={setOpenDay} />
          )}
        </>
      )}
      {openDay !== null && <CalendarDayDialog {...common} iso={openDay} items={entriesOfDay(entries, openDay).map((e) => e.item)} before={projectOf} onClose={() => setOpenDay(null)} onOpenItem={open} />}
      {failed && <p className="muted small">{DAYS_UNREAD}</p>}
      {mode !== 'list' && projects.length > 0 && <p className="muted small">{HINT}</p>}
      <p className="small all-tasks-refused" role="status">
        {refused}
      </p>
      {[...new Set([...gestures.projects, ...(carried ? [carried] : [])])].map((id) => {
        const data = everyProject.find((p) => p.project.id === id);
        return data && <ProjectDates key={id} data={data} latest={id === gestures.projects[0]} shift={gestures.queue.find((s) => s.projectId === id) ?? null} onTaken={taken} onUndone={undone} />;
      })}
    </div>
  );
}

/** Gestes de date d'un projet : ceux de son propre calendrier. Un geste part quand ses jours et ses liens sont lus. */
function ProjectDates({ data, latest, shift, onTaken, onUndone }: { data: ProjectTasks; /** Projet du dernier geste. */ latest: boolean; shift: Shift | null; onTaken: (shift: Shift) => void; onUndone: (projectId: string) => void }) {
  const { project, def, items } = data;
  const ctx = useMemo(() => ({ project, method: { definition: def }, items: items.map((i) => named(data, i)) }), [data, project, def, items]);
  const move = useCalendarMove(ctx, [...new Set(data.tasks.map((t) => t.item.typeKey))], '');
  // Avant toute autre touche : un pas ajouté à un geste déjà parti s'écrirait deux fois.
  useLayoutEffect(() => {
    if (!shift || !move.ready) return;
    onTaken(shift);
    if (shift.to === null) move.place(shift.itemId, shift.days, shift.byKeyboard);
    else move.moveTo(shift.itemId, addDays(shift.to, shift.days), shift.byKeyboard);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shift, move.ready]);
  useEffect(() => {
    if (move.undone > 0) onUndone(project.id);
  }, [move.undone, project.id, onUndone]);
  // Un projet précédent ne garde sa phrase que si elle offre encore « Annuler ».
  return latest || move.undoable ? move.bar : null;
}
