/** Parties du Calendrier (D-557, UC-16) : suite d'une barre sur plusieurs jours, absences d'un jour, ajout dans une case, liste du mois. */
import { useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { dayLongName } from '../../../../core/domain/calendar-weeks';
import { formatDateFr } from '../../../../core/domain/dates';
import type { DayMark } from '../../../../core/domain/day-marks';
import { compareMeetings } from '../../../../core/meetings/order';
import type { MeetingHoursById } from '../../../api/meeting-hours';
import { MeetingTime } from '../../../components/MeetingTime';
import { findState, findType, findWorkflow, stateCategory } from '../../../../core/domain/method-model';
import { Avatar } from '../../../components/Avatar';
import { BlockedTag, OverdueTag } from '../../../components/overdue';
import { typeColor } from './common';
import { ADD_FIELD, ADD_TYPE, LIST_EMPTY, absentText } from './calendar-messages';

export interface CalendarEntry {
  item: Item;
  start: string;
  end: string;
  person: string | null;
}

/** Éléments d'un jour : ceux qui durent la journée d'abord, dans leur ordre, puis les réunions à heures, dans l'ordre commun. */
export function inDayOrder(date: string, items: readonly Item[], hours: MeetingHoursById): Item[] {
  const at = (i: Item) => ({ date, hours: hours.get(i.id), ref: i.ref });
  return [...items].sort((a, b) => (hours.has(a.id) || hours.has(b.id) ? compareMeetings(at(a), at(b)) : 0));
}

/** Suite d'une barre, les jours d'avant l'échéance : le titre au premier jour et au début de chaque semaine. Le lecteur d'écran lit la période sur la pastille. */
export function SpanTail({ entry, def, first, titled, onOpen }: { entry: CalendarEntry; def: MethodDefinition; first: boolean; /** Jours que le titre peut couvrir ; 0 : pas de titre dans cette case. */ titled: number; onOpen: () => void }) {
  const { item } = entry;
  const cat = stateCategory(def, item.typeKey, item.state);
  return (
    <li aria-hidden="true" className="calendar-tail-line">
      <span className={`calendar-tail${first ? ' is-first' : ''}${cat === 'done' || cat === 'cancelled' ? ' is-closed' : ''}`} style={{ borderLeftColor: first ? typeColor(def, item.typeKey) : undefined }} title={`${item.ref} — ${item.title}`} onClick={onOpen}>
        {titled > 0 ? <span style={{ width: `${titled * 100}%` }}>{item.title}</span> : ' '}
      </span>
    </li>
  );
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

/** Ajout dans une case : un titre, Entrée. Échap ou un champ vide quitté referme. */
export function DayAdd({ iso, def, typeKeys, onAdd, onClose }: { iso: string; def: MethodDefinition; typeKeys: readonly string[]; onAdd: (typeKey: string, title: string) => Promise<string | null>; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [typeKey, setTypeKey] = useState(typeKeys[0]!);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <form
      className="calendar-add-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (busy || title.trim() === '') return;
        setBusy(true);
        void onAdd(typeKey, title.trim()).then((why) => {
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
      <input type="text" autoFocus maxLength={500} value={title} placeholder="Titre, puis Entrée" aria-label={`${ADD_FIELD}, ${dayLongName(iso)}`} onChange={(e) => setTitle(e.target.value)} />
      {typeKeys.length > 1 && (
        <select value={typeKey} aria-label={ADD_TYPE} onChange={(e) => setTypeKey(e.target.value)}>
          {typeKeys.map((k) => (
            <option key={k} value={k}>
              {findType(def, k)?.label ?? k}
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

/** Mode « Liste » : les jours du mois qui portent quelque chose, dans l'ordre, chaque élément sur sa ligne. */
export function CalendarList({ days, def, late, blocked, hours, today, onOpen }: { days: { iso: string; mark: DayMark | undefined; entries: CalendarEntry[] }[]; def: MethodDefinition; late: ReadonlySet<string>; blocked: ReadonlyMap<string, string>; hours?: MeetingHoursById; today: string; onOpen: (id: string) => void }) {
  if (days.length === 0) return <p className="muted">{LIST_EMPTY}</p>;
  return (
    <ol className="calendar-list" data-testid="calendar-list">
      {days.map((d) => (
        <li key={d.iso} className={d.iso === today ? 'is-today' : undefined}>
          <h3>
            {dayLongName(d.iso)}
            {d.iso === today && <span className="badge">Aujourd’hui</span>}
            {d.mark?.holiday && <span className="muted">{d.mark.holiday}</span>}
            <DayAbsences mark={d.mark} />
          </h3>
          <ul>
            {d.entries.map(({ item: i, start, person }) => {
              const state = findState(findWorkflow(def, i.typeKey), i.state);
              const closed = state?.category === 'done' || state?.category === 'cancelled';
              return (
                <li key={i.id} data-item-ref={i.ref}>
                  <button type="button" className={closed ? 'closed' : undefined} style={{ borderLeftColor: typeColor(def, i.typeKey) }} onClick={() => onOpen(i.id)}>
                    <Avatar name={person} />
                    <span className="calendar-list-title">
                      <MeetingTime hours={hours?.get(i.id)} />
                      {i.title} <span className="ref">{i.ref}</span>
                    </span>
                    {start < d.iso && <span className="muted">depuis le {formatDateFr(start)}</span>}
                    {blocked.has(i.id) ? <BlockedTag label={blocked.get(i.id)!} /> : late.has(i.id) ? <OverdueTag due={d.iso} /> : <span className="muted">{state?.label}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ol>
  );
}
