/** Parties du Calendrier (D-557, UC-16) : suite d'une barre sur plusieurs jours, absences d'un jour, ajout dans une case, liste du mois. */
import { useState, type DragEvent, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { dayLongName } from '../../../../core/domain/calendar-weeks';
import { formatDateFr } from '../../../../core/domain/dates';
import type { DayMark } from '../../../../core/domain/day-marks';
import { findState, findType, findWorkflow, stateCategory } from '../../../../core/domain/method-model';
import { pausesText, type TaskPause } from '../../../../core/domain/task-pauses';
import type { MeetingHoursById } from '../../../api/meeting-hours';
import { Avatar } from '../../../components/Avatar';
import { MeetingTime } from '../../../components/MeetingTime';
import { BlockedTag, OverdueTag } from '../../../components/overdue';
import { keyDelta } from '../calendar-move/calendar-move-plan';
import { stretchDelta, type CalendarEdge } from '../calendar-move/calendar-stretch-plan';
import type { CalendarMove } from '../calendar-move/use-calendar-move';
import type { AddDays, AddPlace } from './calendar-add';
import { ADD_FIELD, ADD_PROJECT, ADD_TYPE, LIST_EMPTY, absentText, periodText } from './calendar-messages';
import { dueOr } from '../../../../core/domain/work-due';

export interface CalendarEntry {
  item: Item;
  start: string;
  end: string;
  person: string | null;
  /** Interruptions qui coupent cette période. */
  pauses?: readonly TaskPause[];
}

interface SpanTailProps {
  entry: CalendarEntry;
  def: MethodDefinition;
  color?: string | undefined;
  /** Couleur donnée par une condition (D-1092). */
  tint?: string | undefined;
  /** Marque devant le titre (le projet). */
  before?: ReactNode;
  first: boolean;
  /** Jours que le titre peut couvrir ; 0 : pas de titre dans cette case. */
  titled: number;
  /** Tâche interrompue ce jour-là : un pointillé au lieu de la barre. */
  paused?: boolean;
  /** Glisser par ce jour de la barre (D-1387). */
  drag?: Partial<ReturnType<CalendarMove['tailProps']>> | undefined;
  /** Bord de début, à tirer. */
  edge?: ReactNode;
  onOpen: () => void;
}

/** Suite d'une barre, les jours d'avant l'échéance : le titre au premier jour et au début de chaque semaine. Le lecteur d'écran lit la période sur la pastille. */
export function SpanTail({ entry, def, color, tint, before, first, titled, paused, drag, edge, onOpen }: SpanTailProps) {
  const { item } = entry;
  const cat = stateCategory(def, item.typeKey, item.state);
  return (
    <li aria-hidden="true" className="calendar-tail-line" data-span-of={item.id} data-item-color={paused ? undefined : tint}>
      <span className={`calendar-tail${first ? ' is-first' : ''}${paused ? ' is-paused' : cat === 'done' ? ' is-closed' : cat === 'cancelled' ? ' is-cancelled' : ''}`} style={{ borderLeftColor: first ? color : undefined }} title={`${item.ref} — ${item.title}${entry.pauses ? `, ${pausesText(entry.pauses)}` : ''}`} onClick={onOpen} {...drag}>
        {titled > 0 ? <span style={{ width: `${titled * 100}%` }}>{before}{item.title}</span> : ' '}
      </span>
      {edge}
    </li>
  );
}

/** Bord d'une barre, à tirer pour changer sa durée (D-1387). À la souris seulement : au clavier, Alt + Maj + flèche sur la pastille. */
export const BarEdge = ({ edge, onPull }: { edge: CalendarEdge; onPull: (e: PointerEvent<HTMLElement>) => void }) => <span aria-hidden="true" className={`calendar-edge is-${edge}`} onPointerDown={onPull} />;

/** Pastille dont la date ne se change pas ici, posé sur les gestes de `useCalendarMove` : glisser ou Alt + flèche dit pourquoi, rien d'autre. */
export function fixedChipProps(say: () => void) {
  return {
    onDragStart: (e: DragEvent<HTMLElement>) => {
      e.preventDefault();
      say();
    },
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      if (keyDelta(e) === null && stretchDelta(e) === null) return;
      e.preventDefault();
      say();
    },
    'aria-keyshortcuts': undefined,
  };
}

/** Personnes absentes ce jour-là : deux initiales au plus, tous les noms au survol et pour la lecture. */
export function DayAbsences({ mark }: { mark: DayMark | undefined }) {
  if (!mark || mark.absent.length === 0) return null;
  const text = absentText(mark.absent);
  return (
    <span className="calendar-absent" title={text} data-testid="calendar-absent">
      {mark.absent.slice(0, 2).map((a) => (
        <Avatar key={a.name} name={a.name} />
      ))}
      {mark.absent.length > 2 && <span aria-hidden="true">+{mark.absent.length - 2}</span>}
      <span className="sr-only">{text}</span>
    </span>
  );
}

interface DayAddProps {
  days: AddDays;
  /** Projets offerts, avec leurs types : un seul dans le calendrier d'un projet. */
  places: readonly AddPlace[];
  /** Projet choisi d'abord ; absent : le premier. */
  first?: string | null;
  onAdd: (place: AddPlace, typeKey: string, title: string) => Promise<string | null>;
  onClose: () => void;
}

/** Ajout dans une case, sur un jour ou sur ceux que la souris a parcourus : un titre, Entrée. Échap ou un champ vide quitté referme. */
export function DayAdd({ days: { start, end }, places, first, onAdd, onClose }: DayAddProps) {
  const [title, setTitle] = useState('');
  const [placeId, setPlaceId] = useState(first);
  const place = places.find((p) => p.id === placeId) ?? places[0]!;
  const [chosen, setTypeKey] = useState('');
  const typeKey = place.typeKeys.includes(chosen) ? chosen : place.typeKeys[0]!;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <form
      className="calendar-add-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (busy || title.trim() === '') return;
        setBusy(true);
        void onAdd(place, typeKey, title.trim()).then((why) => {
          setBusy(false);
          if (why === null) onClose();
          else setError(why);
        });
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        onClose();
      }}
      onBlur={(e) => {
        if (!busy && title.trim() === '' && !e.currentTarget.contains(e.relatedTarget)) onClose();
      }}
    >
      <input type="text" autoFocus maxLength={500} value={title} placeholder="Titre, puis Entrée" aria-label={`${ADD_FIELD}, ${start === end ? dayLongName(end) : periodText(start, end)}`} onChange={(e) => setTitle(e.target.value)} />
      {start !== end && <span className="muted small">{`Du ${formatDateFr(start)} au ${formatDateFr(end)}`}</span>}
      {places.length > 1 && (
        <select value={place.id} aria-label={ADD_PROJECT} onChange={(e) => setPlaceId(e.target.value)}>
          {places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      )}
      {place.typeKeys.length > 1 && (
        <select value={typeKey} aria-label={ADD_TYPE} onChange={(e) => setTypeKey(e.target.value)}>
          {place.typeKeys.map((k) => (
            <option key={k} value={k}>
              {findType(place.def, k)?.label ?? k}
            </option>
          ))}
        </select>
      )}
      {error && (
        <span role="alert" className="small">
          {error}
        </span>
      )}
    </form>
  );
}

interface CalendarListProps {
  days: { iso: string; mark: DayMark | undefined; entries: CalendarEntry[] }[];
  /** Éléments en cours pendant le mois qui finissent après : aucun jour du mois n'est le leur, le mois les dessine pourtant. */
  later?: { title: string; entries: CalendarEntry[] };
  defOf: (item: Item) => MethodDefinition;
  colorOf?: (item: Item) => string;
  /** Couleur donnée par une condition (D-1092) ; un élément bloqué garde son rouge, comme dans la grille. */
  tintOf?: (itemId: string) => string | undefined;
  /** Marque devant le titre, à la place de la référence, qui reste lue (le projet, quand la liste en mélange plusieurs). */
  before?: (item: Item) => ReactNode;
  late: ReadonlySet<string>;
  blocked: ReadonlyMap<string, string>;
  /** Heures des réunions, écrites devant leur titre. */
  hours?: MeetingHoursById | undefined;
  today: string;
  onOpen: (item: Item) => void;
}

/** Mode « Liste » : ce qui dépasse le mois, puis les jours du mois qui portent quelque chose, dans l'ordre, chaque élément sur sa ligne. */
export function CalendarList({ days, later, defOf, colorOf, tintOf, before, late, blocked, hours, today, onOpen }: CalendarListProps) {
  if (days.length === 0 && !later?.entries.length) return <p className="muted">{LIST_EMPTY}</p>;
  const line = ({ item: i, end, person, pauses }: CalendarEntry, period: string | null) => {
    const state = findState(findWorkflow(defOf(i), i.typeKey), i.state);
    const closed = state?.category === 'done' || state?.category === 'cancelled';
    return (
      <li key={i.id} data-item-ref={i.ref} data-item-id={i.id} data-item-color={blocked.has(i.id) ? undefined : tintOf?.(i.id)}>
        <button type="button" className={closed ? 'closed' : undefined} style={{ borderLeftColor: colorOf?.(i) }} onClick={() => onOpen(i)}>
          <Avatar name={person} />
          <span className="calendar-list-title">
            {before?.(i)}
            <MeetingTime hours={hours?.get(i.id)} date={end} />
            {i.title} <span className={before ? 'sr-only' : 'ref'}>{i.ref}</span>
          </span>
          {period !== null && <span className="muted">{[period, pausesText(pauses ?? [])].filter(Boolean).join(', ')}</span>}
          {blocked.has(i.id) ? <BlockedTag label={blocked.get(i.id)!} /> : late.has(i.id) ? <OverdueTag due={dueOr(defOf(i), i, end) ?? undefined} who={person} projectId={i.projectId} /> : <span className="muted">{state?.label}</span>}
        </button>
      </li>
    );
  };
  return (
    <ol className="calendar-list" data-testid="calendar-list">
      {later && later.entries.length > 0 && (
        <li>
          <h3>{later.title}</h3>
          <ul>{later.entries.map((e) => line(e, `du ${formatDateFr(e.start)} au ${formatDateFr(e.end)}`))}</ul>
        </li>
      )}
      {days.map((d) => (
        <li key={d.iso} className={d.iso === today ? 'is-today' : undefined}>
          <h3>
            {dayLongName(d.iso)}
            {d.iso === today && <span className="badge">Aujourd’hui</span>}
            {d.mark?.holiday && <span className="muted">{d.mark.holiday}</span>}
            <DayAbsences mark={d.mark} />
          </h3>
          <ul>{d.entries.map((e) => line(e, e.start < e.end ? `depuis le ${formatDateFr(e.start)}` : null))}</ul>
        </li>
      ))}
    </ol>
  );
}
