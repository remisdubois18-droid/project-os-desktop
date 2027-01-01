/**
 * Calendrier de tous les projets (D-615) : la grille du calendrier d'un projet, avec le projet devant chaque titre. Glisser une pastille change la
 * date dans son projet, par le même geste que son calendrier (`useCalendarMove`) : durée gardée, suivantes, « Annuler », droits. Une barre se prend par
 * chacun de ses jours, ses bords se tirent, et un élément s'ajoute dans le projet choisi (D-1387).
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import type { Item } from '../../../core/contracts/entities';
import { addDays } from '../../../core/domain/dates';
import { dayMark, type DayMark } from '../../../core/domain/day-marks';
import { findType } from '../../../core/domain/method-model';
import { typesShown } from '../../../core/domain/all-tasks';
import { dayLongName } from '../../../core/domain/calendar-weeks';
import { leafPauses } from '../../../core/domain/task-pauses';
import { projectSpans } from '../../../core/domain/wbs-rollup';
import { itemReadOnlyReason, itemWritable } from '../../../core/domain/project-writable';
import { projectPrefix, qualifiedRef } from '../../../core/domain/qualified-ref';
import { call } from '../../api/client';
import { plural } from '../../components/text';
import { EmptyState } from '../../components/ui';
import { HINT, KEYSHORTCUTS, KEYSHORTCUTS_STRETCH } from '../projects/calendar-move/calendar-move-messages';
import { keyDelta } from '../projects/calendar-move/calendar-move-plan';
import { stretchDelta, stretchRefusal, type CalendarEdge, type HeldBar } from '../projects/calendar-move/calendar-stretch-plan';
import { useCalendarMove, type CalendarMove } from '../projects/calendar-move/use-calendar-move';
import { CalendarDayDialog, useDayDialogFocus } from '../projects/views/CalendarDayDialog';
import { CalendarArrows, CalendarGrid, CalendarModes, CalendarTitle, entriesOfDay, listDays, pausedOfDay, placeEntry, type PlacedEntry } from '../projects/views/CalendarGrid';
import { CalendarList, DayAdd } from '../projects/views/CalendarParts';
import { PARENT_FIXED } from '../projects/gantt/gantt-messages';
import { createItem, type GanttCall, type GanttUndo } from '../projects/gantt/gantt-write';
import { addFields, addTypes, addedText, oneDay, placesFor, type AddDays, type AddPlace } from '../projects/views/calendar-add';
import { NO_RANGE_TYPE, addName } from '../projects/views/calendar-messages';
import { DAYS_UNREAD } from '../projects/views/use-project-calendars';
import { CALENDAR_DEFAULT, type CalendarDisplay } from '../projects/views/view-display-memory';
import type { CommonViewProps } from './AllTasksPage';
import type { ProjectTasks } from './data';
import { useTeamDays } from './team-days';

/** Mode et jour affichés, gardés tant que l'application est ouverte. */
let remembered: CalendarDisplay = CALENDAR_DEFAULT;
/** Projet du dernier ajout, offert d'abord au suivant. */
let addedIn: string | null = null;

/** Changement de date demandé, en attente des jours et des liens de son projet : `days` jours après `to`, sinon après la date enregistrée. */
interface Shift {
  projectId: string;
  itemId: string;
  to: string | null;
  days: number;
  byKeyboard: boolean;
  /** Jour de la barre posé sur `to` ; absent : son dernier. */
  held?: HeldBar;
  /** Bord tiré ; absent : la barre entière se déplace. */
  edge?: CalendarEdge;
}
interface Gestures {
  /** Projets dont une date vient de changer ici, le dernier d'abord : chacun garde sa phrase et son « Annuler ». */
  projects: readonly string[];
  /** Un geste au plus par élément, dans l'ordre ; déplacer puis tirer un bord en font deux. */
  queue: readonly Shift[];
}

/** `id` devient le projet du dernier geste. Deux projets restent, plus ceux qui attendent. */
function latestProject(id: string, { projects, queue }: Gestures): string[] {
  return [id, ...projects.filter((p) => p !== id).filter((p, i) => i === 0 || queue.some((s) => s.projectId === p))];
}

/** Ajoute un geste. Au clavier, les pas s'ajoutent à celui qui attend ; à la souris, le jour visé remplace tout. */
export function withGesture(now: Gestures, shift: Shift): Gestures {
  const { queue } = now;
  const last = queue.findLast((s) => s.itemId === shift.itemId);
  const waiting = last?.edge === shift.edge ? last : undefined;
  const next = waiting && shift.to === null ? { ...waiting, days: waiting.days + shift.days, byKeyboard: shift.byKeyboard } : shift;
  return {
    projects: latestProject(shift.projectId, now),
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

  const { entries, owners, late, blocked, undated, split } = useMemo(() => {
    const entries: PlacedEntry[] = [];
    const owners = new Map<string, ProjectTasks>();
    const late = new Set<string>();
    const blocked = new Map<string, string>();
    let undated = 0;
    /** Éléments découpés : aux dates de leurs sous-éléments, comme dans le calendrier de leur projet (D-1466). */
    const split = new Set<string>();
    for (const owner of projects) {
      const spans = projectSpans(owner.def, owner.items);
      for (const id of spans.parentIds) split.add(id);
      const pausesOf = leafPauses(owner.items);
      for (const task of owner.tasks) {
        const entry = placeEntry(owner.def, named(owner, task.item), spans.rolled(task.item) ? spans : undefined, pausesOf(task.item.id));
        if (!entry) {
          undated += 1;
          continue;
        }
        entries.push(entry);
        owners.set(entry.id, owner);
        if (task.late) late.add(entry.id);
        if (task.blocked !== null) blocked.set(entry.id, task.blocked);
      }
    }
    // Un même jour : les blocages, puis les retards, puis projet par projet.
    const rank = ({ id }: PlacedEntry) => (blocked.has(id) ? 0 : late.has(id) ? 1 : 2);
    return { entries: entries.sort((a, b) => rank(a) - rank(b)), owners, late, blocked, undated, split };
  }, [projects]);
  const ownerOf = (item: Item): ProjectTasks => owners.get(item.id)!;

  // Jours de l'équipe et absences des personnes montrées : les mêmes pour tous les projets.
  const { days, failed } = useTeamDays();
  const people = useMemo(() => new Set(entries.flatMap((e) => e.person ?? [])), [entries]);
  const markOf = (iso: string): DayMark | undefined => (days ? dayMark(iso, days.team, days.all, people) : undefined);

  const dragged = useRef<{ entry: PlacedEntry; held?: HeldBar } | null>(null);
  const [gestures, setGestures] = useState<Gestures>({ projects: [], queue: [] });
  /** Projet dont une pastille voyage : ses jours et ses liens se lisent pendant ce temps. */
  const [carried, setCarried] = useState<string | null>(null);
  const [refused, setRefused] = useState('');
  const ask = (item: Item, shift: Pick<Shift, 'to' | 'days' | 'held' | 'edge'>) => {
    // Un filtre ou un collègue a pu retirer l'élément pendant qu'il voyageait.
    const owner = owners.get(item.id);
    setRefused(owner ? '' : `${item.ref} n’est plus montré ici : sa date n’a pas changé.`);
    setAdded(null);
    if (owner) setGestures((now) => withGesture(now, { ...shift, projectId: owner.project.id, itemId: item.id, byKeyboard: shift.to === null }));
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
  const isWritable = (item: Item): boolean => {
    const owner = ownerOf(item);
    return itemWritable(owner.project, owner.def, item.typeKey);
  };
  const dragProps = (item: Item, held?: HeldBar) => ({
    draggable: isWritable(item),
    onDragStart: (e: DragEvent<HTMLElement>) => {
      const entry = entries.find((x) => x.id === item.id);
      if (!isWritable(item) || !entry) return e.preventDefault();
      dragged.current = { entry, ...(held ? { held } : {}) };
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', item.ref);
      setCarried(ownerOf(item).project.id);
    },
    onDragEnd: () => {
      dragged.current = null;
      setCarried(null);
    },
  });
  const canStretch = (item: Item): boolean => isWritable(item) && stretchRefusal(ownerOf(item).def, item) === null;
  const move: Pick<CalendarMove, 'cellProps' | 'chipProps' | 'tailProps' | 'canStretch' | 'stretch'> = {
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
        const taken = dragged.current;
        dragged.current = null;
        if (!taken) return;
        e.preventDefault();
        // Le jour visé, jamais un écart : la date a pu changer ailleurs pendant le voyage.
        const { entry, held } = taken;
        if (iso !== (held?.day ?? entry.end)) ask(entry.item, { to: iso, days: 0, ...(held ? { held } : {}) });
      },
    }),
    chipProps: (item) => {
      const owner = ownerOf(item);
      const writable = isWritable(item);
      return {
        ...dragProps(item),
        onKeyDown: (e) => {
          const longer = stretchDelta(e);
          const by = longer ?? keyDelta(e);
          if (by === null) return;
          e.preventDefault();
          if (writable) ask(item, { to: null, days: by, ...(longer === null ? {} : { edge: 'end' }) });
          else setRefused(`${owner.project.name} : ${itemReadOnlyReason(owner.project, owner.def, item.typeKey) ?? ''}`);
        },
        ...(writable ? { 'aria-keyshortcuts': canStretch(item) ? KEYSHORTCUTS_STRETCH : KEYSHORTCUTS } : {}),
      };
    },
    tailProps: dragProps,
    canStretch,
    stretch: (id, edge, to) => {
      const entry = entries.find((x) => x.id === id);
      if (entry && typeof to === 'string') ask(entry.item, { to, days: 0, edge });
    },
  };

  // Ajout dans une case, ou sur les jours parcourus à la souris (D-1387) : dans un projet que la personne peut modifier, celui du dernier ajout d'abord.
  const [adding, setAdding] = useState<AddDays | null>(null);
  const [told, setTold] = useState<Told | null>(null);
  const said = useCallback(() => setTold(null), []);
  const [added, setAdded] = useState<{ id: string; ref: string } | null>(null);
  const places = useMemo<AddPlace[]>(() => everyProject.map(({ project, def }) => ({ id: project.id, name: project.name, def, typeKeys: addTypes(def, typesShown(def, 'calendar'), (k) => itemWritable(project, def, k)) })), [everyProject]);
  const canAdd = placesFor(places, oneDay(today)).length > 0;
  const firstPlace = [addedIn, ...projects.map((p) => p.project.id)].find((id) => id !== null && projects.some((p) => p.project.id === id) && places.some((p) => p.id === id && p.typeKeys.length > 0)) ?? null;
  const pickDays = (days: { start: string; end: string }, at: string) => {
    const offered = placesFor(places, days).length > 0;
    setRefused(offered ? '' : NO_RANGE_TYPE);
    setAdding(offered ? { ...days, at } : null);
  };
  const addItem = async (days: AddDays, place: AddPlace, typeKey: string, title: string): Promise<string | null> => {
    const r = await createItem(call as unknown as GanttCall, { projectId: place.id, typeKey, title, fields: addFields(place.def, typeKey, days) });
    if (!r.ok) return r.why;
    addedIn = place.id;
    const ref = qualifiedRef(everyProject.find((p) => p.project.id === place.id)!.project, r.value.item.ref);
    setRefused('');
    setAdded({ id: r.value.item.id, ref });
    setTold({ projectId: place.id, text: addedText(ref, days), undo: r.value.undo });
    setGestures((now) => ({ ...now, projects: latestProject(place.id, now) }));
    return null;
  };
  // Un filtre de la page peut cacher ce qui vient d'être ajouté : la page le dit.
  const unseen = added !== null && !owners.has(added.id) && everyProject.some((p) => p.tasks.some((t) => t.item.id === added.id)) ? `Les filtres de la page cachent ${added.ref}.` : '';
  const addIn = (iso: string) => ({
    button: canAdd && (
      <button type="button" className="calendar-add" tabIndex={iso === today ? 0 : -1} aria-label={addName(dayLongName(iso))} title={addName(dayLongName(iso))} onClick={() => setAdding(oneDay(iso))}>
        +
      </button>
    ),
    form: adding?.at === iso && <DayAdd key={`${adding.start} ${adding.end}`} days={adding} places={placesFor(places, adding)} first={firstPlace} onAdd={(place, k, t) => addItem(adding, place, k, t)} onClose={() => setAdding(null)} />,
  });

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
  const fixed = { why: (item: Item) => (isWritable(item) && split.has(item.id) ? PARENT_FIXED : null), say: setRefused };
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
            <CalendarGrid {...common} tintOf={colorOf} mode={mode} anchor={anchor} entries={entries} markOf={markOf} move={move} fixed={fixed} markBefore={projectOf} add={addIn} onRange={canAdd ? pickDays : undefined} picked={adding} onOpen={open} onMore={setOpenDay} />
          )}
        </>
      )}
      {openDay !== null && <CalendarDayDialog {...common} iso={openDay} items={entriesOfDay(entries, openDay).map((e) => e.item)} before={projectOf} paused={pausedOfDay(entries, openDay)} onClose={() => setOpenDay(null)} onOpenItem={open} />}
      {failed && <p className="muted small">{DAYS_UNREAD}</p>}
      {mode !== 'list' && projects.length > 0 && <p className="muted small">{HINT}</p>}
      <p className="small all-tasks-refused" role="status">
        {refused || unseen}
      </p>
      {[...new Set([...gestures.projects, ...(carried ? [carried] : [])])].map((id) => {
        const data = everyProject.find((p) => p.project.id === id);
        return data && <ProjectDates key={id} data={data} latest={id === gestures.projects[0]} shift={gestures.queue.find((s) => s.projectId === id) ?? null} onTaken={taken} onUndone={undone} told={told?.projectId === id ? told : null} onTold={said} />;
      })}
    </div>
  );
}

/** Élément ajouté depuis ce calendrier : son projet le dit, avec « Annuler ». */
interface Told {
  projectId: string;
  text: string;
  undo: GanttUndo;
}

/** Gestes de date d'un projet : ceux de son propre calendrier. Un geste part quand ses jours et ses liens sont lus. */
function ProjectDates({ data, latest, shift, told, onTold, onTaken, onUndone }: { data: ProjectTasks; told: Told | null; onTold: () => void; /** Projet du dernier geste. */ latest: boolean; shift: Shift | null; onTaken: (shift: Shift) => void; onUndone: (projectId: string) => void }) {
  const { project, def, items } = data;
  const ctx = useMemo(() => ({ project, method: { definition: def }, items: items.map((i) => named(data, i)) }), [data, project, def, items]);
  const move = useCalendarMove(ctx, [...new Set(data.tasks.map((t) => t.item.typeKey))], '');
  // Avant toute autre touche : un pas ajouté à un geste déjà parti s'écrirait deux fois.
  useLayoutEffect(() => {
    if (!shift || !move.ready) return;
    onTaken(shift);
    const to = shift.to === null ? shift.days : addDays(shift.to, shift.days);
    if (shift.edge) move.stretch(shift.itemId, shift.edge, to, shift.byKeyboard);
    else if (typeof to === 'number') move.place(shift.itemId, to, shift.byKeyboard);
    else move.moveTo(shift.itemId, to, shift.byKeyboard, shift.held);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shift, move.ready]);
  useEffect(() => {
    if (!told) return;
    move.tell(told.text, told.undo);
    onTold();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [told]);
  useEffect(() => {
    if (move.undone > 0) onUndone(project.id);
  }, [move.undone, project.id, onUndone]);
  // Un projet précédent ne garde sa phrase que si elle offre encore « Annuler ».
  return latest || move.undoable ? move.bar : null;
}
