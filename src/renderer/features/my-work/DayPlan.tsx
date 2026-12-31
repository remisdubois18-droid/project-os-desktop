/**
 * « Mon plan du jour » (D-563, UC-16) : ce que la personne choisit de faire aujourd'hui, dans son ordre, avec la durée prévue. Un élément de
 * projet y reste un élément du projet (le cocher le termine) ; une tâche personnelle ne vit que là. Ce qui n'est pas fait suit au lendemain, avec
 * son heure s'il en a une. L'affichage « Heures » (D-1391) est au choix, à côté de cette liste.
 */
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { dayView, placesBack, reordered, type DayLine } from '../../../core/domain/day-plan';
import { spanText, workHours } from '../../../core/domain/day-hours';
import { DAY_MINUTES, dayLoad } from '../../../core/domain/day-load';
import { addDays } from '../../../core/domain/dates';
import type { MethodDefinition } from '../../../core/contracts/method';
import { qualifiedRef } from '../../../core/domain/qualified-ref';
import { repeatText } from '../../../core/domain/quick-repeat';
import { minutesText, readDuration, readMinutes, TOO_LONG } from '../../../core/domain/quick-add';
import { tracksTime } from '../../../core/timesheets/convert';
import { call, toApiError } from '../../api/client';
import { nearDay } from '../../components/dates';
import { focusNeighbourRow } from '../../components/gesture-focus';
import { Sign } from '../../components/icons';
import { MenuButton, type MenuEntry } from '../../components/Menu';
import { plural } from '../../components/text';
import { useToast } from '../../components/toast';
import { writeMyDay } from '../projects/time/my-day-store';
import type { MyDay, OwnTask } from '../../../core/contracts/api/myday';
import type { UpcomingStep } from '../../../core/runsheets/upcoming';
import { tickable, type MyWork } from './data';
import { usePrefs } from '../../shell/menu/usePreferences';
import { DayHours } from './DayHours';
import { DayLengthDialog, DayLoadLine, saveDay } from './DayLoad';
import { weekMeetings } from './MyWorkWeek';
import { CarryDayDialog } from './CarryDayDialog';
import { WeekReview } from './WeekReview';
import { DayDialog, HourDialog, OwnTaskDialog } from './DayDialogs';
import { OwnToProjectDialog } from './OwnToProjectDialog';
import { ItemCheck, MENU } from './ItemGestures';
import { QuickAdd } from './QuickAdd';
import { useDayPlace } from './use-day-place';
import './day-plan.css';
import './quotidien.css';

/** Remet une tâche supprimée à sa place : `before` est le plan tel qu'il était. Rend la raison si seule la place n'a pas pu revenir. */
async function putBack(t: OwnTask, l: DayLine, before: readonly DayLine[], today: string): Promise<string | null> {
  const back = await writeMyDay('myday.addTask', { title: t.title, dueOn: t.dueOn, high: t.high, minutes: t.minutes, day: l.day, start: t.start, repeat: t.doneAt === null ? t.repeat : null });
  try {
    if (t.doneAt !== null) await writeMyDay('myday.setTaskDone', { id: back.id, done: true });
    const { plan, order } = placesBack(before, await call('myday.get', undefined), l, back.id, today);
    if (plan.length > 0) await writeMyDay('myday.plan', { day: today, targets: plan.map(refOf) });
    if (order.length > 0) await writeMyDay('myday.order', { targets: order.map(refOf) });
    return null;
  } catch (e) {
    return toApiError(e).message;
  }
}
const refOf = (l: Pick<DayLine, 'kind' | 'id'>) => ({ kind: l.kind, id: l.id });

export interface DayPlanProps {
  work: MyWork;
  /** Même travail, blocages compris : pour le point de la semaine. */
  whole: MyWork;
  /** L'écran montre « Tous mes projets ». */
  everything: boolean;
  /** Travail dont les réunions comptent dans la journée. */
  attended: MyWork;
  day: MyDay;
  people: readonly string[];
  /** Étapes de déroulé du jour qui reviennent à la personne. */
  steps: readonly UpcomingStep[];
  onOpen: (projectId: string, itemId: string) => void;
  onMeeting: (projectId: string, meetingId: string) => void;
  onStep: (s: UpcomingStep) => void;
}

export function DayPlan({ work, whole, everything, attended, day: data, people, steps, onOpen, onMeeting, onStep }: DayPlanProps) {
  const { today } = work;
  const toast = useToast();
  const [dragged, setDragged] = useState<string | null>(null);
  const [moving, setMoving] = useState<DayLine | null>(null);
  const [editing, setEditing] = useState<DayLine | null>(null);
  const [sending, setSending] = useState<DayLine | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [carrying, setCarrying] = useState(false);
  const [timing, setTiming] = useState<DayLine | null>(null);
  const [sizing, setSizing] = useState(false);
  const view = dayView(data, today);
  const prefs = usePrefs();
  const chosen = prefs?.day ?? { minutes: DAY_MINUTES, view: 'list' as const };
  const [display, setDisplay] = useState(chosen.view);
  useEffect(() => setDisplay(chosen.view), [chosen.view]);
  const length = chosen.minutes;
  const placing = useDayPlace(data, today);
  const meetings = weekMeetings(attended).filter(({ m }) => m.date === today);
  const met = new Set(meetings.map(({ m }) => m.item.id));
  const load = dayLoad(view.today, meetings.map(({ m }) => ({ id: m.item.id, hours: m.hours })), length);
  // Rien à dire d'une journée sans durée connue, ni d'un jour non travaillé.
  const loaded = load.planned + load.meetings > 0 && !work.daysOff?.includes(today);
  const defOf = (projectId: string): MethodDefinition | null => work.projects.find((p) => p.project.id === projectId)?.def ?? null;
  const act = (fn: () => Promise<unknown>, failed: string) => void fn().catch((e: unknown) => toast.error(failed, [toApiError(e).message]));
  /** Ligne d'où part un geste de menu : le bouton « … » a le focus à ce moment, avant toute fenêtre. */
  const from = useRef<Element | null>(null);
  const leaving = (fn: () => void) => () => {
    from.current = document.activeElement;
    focusNeighbourRow(from.current, MENU);
    fn();
  };
  /** Affichage « Heures » : ligne dont le titre reprend le clavier après la fenêtre de l'heure. */
  const focusLine = useRef<string | null>(null);
  const show = (next: 'list' | 'hours') => {
    setDisplay(next);
    // Un réglage qui ne s'enregistre pas ne retient pas l'affichage demandé.
    if (prefs?.canSave) act(() => saveDay(prefs, { ...prefs.day, view: next }), 'L’affichage n’est pas gardé');
  };
  const planFor = (l: DayLine, day: string) => act(() => writeMyDay('myday.plan', { day, targets: [refOf(l)] }), 'Votre plan n’a pas changé');
  const order = (next: DayLine[] | null) => {
    if (!next) return;
    act(async () => {
      // Une tâche arrivée à son échéance n'a pas encore de place dans le plan : elle en prend une avant d'être rangée.
      const loose = next.filter((l) => l.day === null);
      if (loose.length > 0) await writeMyDay('myday.plan', { day: today, targets: loose.map(refOf) });
      await writeMyDay('myday.order', { targets: next.map(refOf) });
    }, 'L’ordre n’a pas changé');
  };
  const remove = (l: DayLine, list: readonly DayLine[]) =>
    act(async () => {
      const t = await writeMyDay('myday.removeTask', { id: l.id });
      toast.success(`« ${t.title} » est supprimée.`, { actions: [{ label: 'Annuler', run: () => act(async () => {
        const lost = await putBack(t, l, list, today);
        if (lost) toast.error('La tâche est revenue, mais pas à sa place', [lost]);
      }, 'La tâche n’est pas revenue') }] });
    }, 'Rien n’a été supprimé');

  const entriesOf = (l: DayLine, list: readonly DayLine[], inPlan: boolean): MenuEntry[] => {
    const at = list.indexOf(l);
    // Dans l'affichage « Heures », l'heure fait l'ordre.
    const ranked = inPlan && display === 'list';
    const timed = l.item && !l.done && tracksTime(defOf(l.item.projectId) ?? NO_METHOD, l.item.typeKey);
    return [
      ...(inPlan ? [] : [{ key: 'today', label: 'Faire aujourd’hui', onSelect: leaving(() => planFor(l, today)) }]),
      ...(l.done ? [] : [{ key: 'tomorrow', label: 'Faire demain', onSelect: leaving(() => planFor(l, addDays(today, 1))) }, { key: 'day', label: 'Choisir un jour…', onSelect: leaving(() => setMoving(l)) }]),
      // L'heure tient à un jour ; une réunion garde la sienne, dans sa fiche (D-1391).
      ...(!l.done && !met.has(l.id) && (inPlan || l.day !== null || l.dueOn !== null) ? [{ key: 'hour', label: l.start === null ? 'Choisir l’heure…' : 'Changer l’heure…', onSelect: () => setTiming(l) }] : []),
      ...(timed ? [{ key: 'timer', label: 'Démarrer le minuteur', onSelect: () => act(() => writeMyDay('myday.startTimer', { itemId: l.id }), 'Le minuteur n’a pas démarré') }] : []),
      ...(ranked && at > 0 ? [{ key: 'up', label: 'Monter', separatorBefore: true, onSelect: () => order(reordered(list, l.id, list[at - 1]!.id)) }] : []),
      ...(ranked && at < list.length - 1 ? [{ key: 'down', label: 'Descendre', separatorBefore: at === 0, onSelect: () => order(reordered(list, l.id, list[at + 1]!.id)) }] : []),
      ...(l.own ? [{ key: 'edit', label: 'Modifier…', separatorBefore: true, onSelect: () => setEditing(l) }] : []),
      ...(l.own && !l.done ? [{ key: 'to-project', label: 'Mettre dans un projet…', onSelect: leaving(() => setSending(l)) }] : []),
      // À son échéance, une tâche personnelle revient d'elle-même dans le plan : la retirer ne ferait rien, « Faire demain » la déplace.
      ...(l.day !== null && !(l.own && inPlan && l.dueOn !== null && l.dueOn <= today) ? [{ key: 'out', label: 'Retirer du plan', separatorBefore: !l.own, onSelect: leaving(() => act(() => writeMyDay('myday.unplan', refOf(l)), 'Votre plan n’a pas changé')) }] : []),
      ...(l.own ? [{ key: 'remove', label: 'Supprimer', onSelect: leaving(() => remove(l, list)) }] : []),
    ];
  };
  /** Dans un projet partagé, une case ne se montre que si la personne peut terminer l'élément. */
  const writableHere = (projectId: string, id: string): boolean => work.projects.find((p) => p.project.id === projectId)?.writable?.has(id) ?? true;
  const checkOf = (l: DayLine, inPlan: boolean): ReactNode => {
    const def = l.item ? defOf(l.item.projectId) : null;
    return l.own ? (
      <input
        type="checkbox"
        className="task-check"
        aria-label={`Terminer « ${l.title} »`}
        checked={l.done}
        onChange={(e) => {
          const done = e.target.checked;
          act(async () => {
            await writeMyDay('myday.setTaskDone', { id: l.id, done });
            if (done && inPlan && l.day !== today) await writeMyDay('myday.plan', { day: today, targets: [refOf(l)] });
          }, 'La tâche n’a pas changé');
        }}
      />
    ) : (
      l.item && def && <ItemCheck projectId={l.item.projectId} def={def} itemId={l.id} checkable={tickable(def, l.item) && writableHere(l.item.projectId, l.id)} name={qualifiedRef({ code: l.item.projectCode }, l.item.ref)} checked={l.done} onDone={() => (inPlan && l.day !== today ? writeMyDay('myday.plan', { day: today, targets: [refOf(l)] }) : Promise.resolve())} />
    );
  };
  const menuOf = (l: DayLine, list: readonly DayLine[], inPlan: boolean): ReactNode => <MenuButton size="sm" bare floating label={<Sign kind="more" />} ariaLabel={`Actions pour « ${l.title} »`} entries={entriesOf(l, list, inPlan)} />;
  const openLine = (l: DayLine) => (l.item ? onOpen(l.item.projectId, l.id) : setEditing(l));
  const row = (l: DayLine, list: readonly DayLine[], inPlan: boolean): ReactNode => {
    const late = !l.done && l.dueOn !== null && l.dueOn < today;
    const notes = [
      l.start === null ? null : spanText(l.start, l.minutes),
      l.item?.projectName,
      l.day !== null && l.day < today ? (l.day === addDays(today, -1) ? 'prévu hier' : `prévu le ${nearDay(l.day, today)}`) : null,
      !inPlan && l.day !== null && l.day > today ? (l.day === addDays(today, 1) ? 'prévu demain' : `prévu le ${nearDay(l.day, today)}`) : null,
      l.own?.repeat && !l.done ? repeatText(l.own.repeat) : null,
      l.dueOn ? (l.dueOn === today ? 'à rendre aujourd’hui' : `échéance ${nearDay(l.dueOn, today)}`) : null,
    ].filter(Boolean);
    const dragProps = inPlan && !l.done
      ? {
          draggable: true,
          onDragStart: (e: DragEvent) => {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', l.title);
            setDragged(l.id);
          },
          onDragEnd: () => setDragged(null),
        }
      : {};
    return (
      <li
        key={`${l.kind}:${l.id}`}
        className={`day-line${l.done ? ' is-done' : ''}${dragged === l.id ? ' is-dragged' : ''}`}
        data-day-line={l.item?.ref ?? 'own'}
        {...dragProps}
        onDragOver={(e) => {
          if (dragged && inPlan) e.preventDefault();
        }}
        onDrop={(e) => {
          if (!dragged || !inPlan) return;
          e.preventDefault();
          order(reordered(list, dragged, l.id));
          setDragged(null);
        }}
      >
        {checkOf(l, inPlan)}
        <button type="button" className="link-button day-line-name" onClick={() => openLine(l)}>
          {l.item && <span className="ref">{qualifiedRef({ code: l.item.projectCode }, l.item.ref)}</span>} {l.title}
        </button>
        <span className="small muted day-line-notes">
          {late && <strong className="my-work-late">En retard · </strong>}
          {l.own?.high && !l.done && <strong className="day-line-high">Priorité haute{notes.length > 0 ? ' · ' : ''}</strong>}
          {notes.join(' · ')}
        </span>
        {l.done ? <span className="small muted day-line-minutes">{l.minutes === null ? '' : minutesText(l.minutes)}</span> : <MinutesField line={l} />}
        {menuOf(l, list, inPlan)}
      </li>
    );
  };
  const left = view.today.filter((l) => !l.done).length;
  return (
    <section className="day-plan" aria-labelledby="day-plan-title" data-testid="day-plan">
      <h2 id="day-plan-title">
        Mon plan du jour
        {left > 0 && <span className="cockpit-count">{left}</span>}
        {view.minutes > 0 && (
          <span className="day-plan-total" data-testid="day-plan-total">
            {minutesText(view.minutes)} à faire{view.unknown > 0 && `, ${view.unknown} sans durée`}
          </span>
        )}
      </h2>
      {loaded && <DayLoadLine load={load} length={length} onLength={() => setSizing(true)} />}
      <QuickAdd work={work} people={people} today={today} onOpen={onOpen} />
      {(view.today.length > 0 || display === 'hours') && (
        <span className="view-choice day-plan-view" role="group" aria-label="Affichage du plan du jour">
          <button type="button" className="btn btn-secondary btn-sm" aria-pressed={display === 'list'} onClick={() => show('list')}>
            Liste
          </button>
          <button type="button" className="btn btn-secondary btn-sm" aria-pressed={display === 'hours'} onClick={() => show('hours')}>
            Heures
          </button>
        </span>
      )}
      {display === 'hours' ? (
        <DayHours
          today={today}
          lines={view.today}
          meetings={meetings}
          steps={steps}
          placing={placing}
          work={workHours(chosen.hours, length)}
          length={length}
          off={work.daysOff?.includes(today) ? 'day' : (work.halfOff ?? null)}
          focusLine={focusLine}
          onWorkHours={() => setSizing(true)}
          onLine={openLine}
          onMeeting={onMeeting}
          onStep={onStep}
          check={(l) => checkOf(l, true)}
          menu={(l) => menuOf(l, view.today, true)}
        />
      ) : (
        view.today.length > 0 && <ul className="day-lines">{view.today.map((l) => row(l, view.today, true))}</ul>
      )}
      {left === 0 && view.today.length > 0 && <p className="muted small">Tout est fait. Bravo.</p>}
      {view.later.length > 0 && (
        <details className="day-plan-fold">
          <summary>Plus tard ({view.later.length})</summary>
          <ul className="day-lines">{view.later.map((l) => row(l, view.later, false))}</ul>
        </details>
      )}
      {view.done.length > 0 && (
        <details className="day-plan-fold">
          <summary>{plural(view.done.length, 'tâche personnelle terminée', 'tâches personnelles terminées')}</summary>
          <ul className="day-lines">{view.done.map((l) => row(l, view.done, false))}</ul>
        </details>
      )}
      <button type="button" className="link-button small day-plan-review" onClick={() => setReviewing(true)}>
        Faire le point sur la semaine
      </button>
      <button type="button" className="link-button small day-plan-review" onClick={() => setCarrying(true)}>
        Emporter ma journée
      </button>
      {carrying && <CarryDayDialog work={whole} everything={everything} day={data} onClose={() => setCarrying(false)} />}
      {reviewing && (
        <WeekReview
          work={whole}
          meetings={attended}
          day={data}
          length={length}
          onClose={() => setReviewing(false)}
          onOpen={(projectId, itemId) => {
            setReviewing(false);
            onOpen(projectId, itemId);
          }}
        />
      )}
      {moving && <DayDialog title="Quel jour ?" subject={moving.title} from={today} off={work.offAhead} confirm="Placer ce jour-là" onPick={(day) => {
            focusNeighbourRow(from.current, MENU);
            planFor(moving, day);
          }} onClose={() => setMoving(null)} />}
      {timing && <HourDialog subject={timing.title} at={{ start: timing.start, minutes: timing.minutes }} onPick={(to) => {
            focusLine.current = timing.id;
            placing.place(timing, to);
          }} onClose={() => setTiming(null)} />}
      {sizing && <DayLengthDialog day={chosen} onClose={() => setSizing(false)} />}
      {editing?.own && <OwnTaskDialog task={editing.own} onClose={() => setEditing(null)} />}
      {sending?.own && <OwnToProjectDialog line={sending} task={sending.own} work={work} onOpen={onOpen} onClose={() => setSending(null)} />}
    </section>
  );
}

const NO_METHOD = { modules: undefined } as unknown as MethodDefinition;

/** Durée prévue, écrite sur place : « 45 min », « 1 h 30 » ; vide, elle s'efface. */
function MinutesField({ line }: { line: DayLine }) {
  const toast = useToast();
  const kept = line.minutes === null ? '' : minutesText(line.minutes);
  const [text, setText] = useState(kept);
  // Enregistrée ici ou ailleurs, la durée relue remplace le texte sans refaire le champ, qui garde donc le focus.
  useEffect(() => setText(kept), [kept]);
  const save = () => {
    const minutes = text.trim() === '' ? null : readMinutes(text);
    if (text.trim() !== '' && minutes === null) {
      setText(kept);
      return readDuration(text) === null ? toast.error('Durée illisible', ['Écrivez par exemple 45 min ou 1 h 30.']) : toast.error('La durée n’a pas changé', [TOO_LONG]);
    }
    if (minutes === line.minutes) return setText(minutes === null ? '' : minutesText(minutes));
    writeMyDay('myday.setMinutes', { ...refOf(line), minutes }).catch((e: unknown) => toast.error('La durée n’a pas changé', [toApiError(e).message]));
  };
  return (
    <input
      type="text"
      className="day-line-minutes"
      aria-label={`Durée prévue de « ${line.title} »`}
      placeholder="Durée"
      autoComplete="off"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Enter') save();
        if (e.key === 'Escape') setText(kept);
      }}
    />
  );
}
