/**
 * Affichage « Heures » de « Mon plan du jour » (D-1391, UC-16), au choix à côté de la liste : les lignes du plan à leur heure, les réunions et les
 * étapes de déroulé du jour déjà placées, qui ne se déplacent pas d'ici. Ce qui n'a pas d'heure reste à côté, dans « Sans heure ».
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { DAY_END, endOf, hourText, lanesOf, minuteOf, moved, NOMINAL, openHours, overlapsOf, placeAll, shownHours, SNAP, stretched, type Span } from '../../../core/domain/day-hours';
import type { DayLine } from '../../../core/domain/day-plan';
import { clockText, minutesText } from '../../../core/domain/quick-add';
import { clockIn } from '../../../core/meetings/order';
import type { UpcomingStep } from '../../../core/runsheets/upcoming';
import { Sign } from '../../components/icons';
import { plural } from '../../components/text';
import { useToast } from '../../components/toast';
import { useMinute } from '../../components/use-minute';
import type { WeekDay } from './MyWorkWeek';
import type { DayPlacing } from './use-day-place';
import { useHoursDrag, type Grabbed } from './use-hours-drag';
import './day-hours.css';

/** Chevauchements dits un par un ; au-delà, leur nombre. */
const SAID = 3;

interface Block extends Span {
  id: string;
  what: 'task' | 'meeting' | 'step';
  title: string;
  /** Durée connue ; sinon la hauteur montrée n'engage à rien. */
  sized: boolean;
  done: boolean;
  line: DayLine | null;
  /** Ce que la ligne est, quand elle ne se déplace pas. */
  note: string | null;
  open: () => void;
}

export interface DayHoursProps {
  today: string;
  lines: readonly DayLine[];
  meetings: WeekDay['meetings'];
  steps: readonly UpcomingStep[];
  placing: DayPlacing;
  /** Heures de travail de la personne ; `off` : jour, matin ou après-midi non travaillé. */
  work: Span;
  /** Durée de la journée de travail : l'écart avec les heures est la pause. */
  length: number;
  off: 'day' | 'am' | 'pm' | null;
  /** Ligne à reprendre au clavier une fois posée ou retirée par une fenêtre. */
  focusLine: { current: string | null };
  onWorkHours: () => void;
  onLine: (l: DayLine) => void;
  onMeeting: (projectId: string, meetingId: string) => void;
  onStep: (s: UpcomingStep) => void;
  check: (l: DayLine) => ReactNode;
  menu: (l: DayLine) => ReactNode;
}

const OFF_TEXT = { day: 'Vous ne travaillez pas aujourd’hui.', am: 'Vous ne travaillez pas ce matin.', pm: 'Vous ne travaillez pas cet après-midi.' };
const NOON = 12 * 60;

/** Minute d'aujourd'hui où tombe un instant : 0 s'il est d'un jour d'avant, la fin du jour s'il est d'après. */
function minuteToday(at: string, today: string): number {
  const { date, time } = clockIn(new Date(at));
  return date < today ? 0 : date > today ? DAY_END : minuteOf(time);
}
const range = (b: Pick<Block, 'from' | 'to' | 'sized'>) => (b.sized ? `${hourText(b.from)} – ${hourText(b.to)}` : hourText(b.from));

export function DayHours({ today, lines, meetings, steps, placing, work, length, off, focusLine, onWorkHours, onLine, onMeeting, onStep, check, menu }: DayHoursProps) {
  const [whole, setWhole] = useState(false);
  const hint = useId();
  const root = useRef<HTMLDivElement>(null);
  const toast = useToast();
  const now = clockIn(new Date(useMinute()));

  const met = new Set(meetings.map(({ m }) => m.item.id));
  // Une réunion rangée dans le plan se montre une fois, à ses heures à elle.
  const own = lines.filter((l) => !met.has(l.id));
  const task = (l: DayLine): Block | null => {
    const { start, minutes } = placing.shown(l);
    if (start === null) return null;
    const from = minuteOf(start);
    return { id: l.id, what: 'task', title: l.title, from, to: endOf(from, minutes), sized: minutes !== null, done: l.done, line: l, note: null, open: () => onLine(l) };
  };
  const blocks: Block[] = [
    ...own.flatMap((l) => task(l) ?? []),
    ...meetings.flatMap(({ p, m }): Block[] => {
      if (!m.hours) return [];
      const from = minuteOf(m.hours.start);
      const to = minuteOf(m.hours.end);
      return [{ id: m.item.id, what: 'meeting', title: m.item.title, from, to: to > from ? to : endOf(from, null), sized: to > from, done: false, line: null, note: `Réunion · ${p.project.name}`, open: () => onMeeting(p.project.id, m.item.id) }];
    }),
    ...steps.map((s): Block => {
      const from = Math.min(DAY_END - SNAP, minuteToday(s.at, today));
      const to = minuteToday(s.until, today);
      return { id: s.stepId, what: 'step', title: s.title, from, to: to > from ? to : endOf(from, null), sized: to > from, done: false, line: null, note: `Étape de déroulé · ${s.sheetTitle}`, open: () => onStep(s) };
    }),
  ].sort((a, b) => a.from - b.from || a.to - b.to || a.id.localeCompare(b.id));
  const loose = own.filter((l) => placing.shown(l).start === null);
  const toPlace = loose.filter((l) => !l.done);
  const untimed = meetings.filter(({ m }) => !m.hours);

  const hours = whole ? { from: 0, to: DAY_END } : shownHours(work, blocks);
  const drag = useHoursDrag(hours, (what, spot) => {
    const l = own.find((x) => x.id === what.id);
    if (!l) return;
    const { minutes } = placing.shown(l);
    if (spot === 'none') placing.place(l, { start: null, minutes });
    else placing.place(l, { start: clockText(spot.from), minutes: what.stretch ? spot.to - spot.from : minutes });
  });
  const { held } = drag;
  const lanes = lanesOf(blocks);
  // Sans durée prévue, une ligne ne chevauche que ce qui dure déjà à son heure ; deux étapes de déroulé se suivent dans le leur.
  const clashes = overlapsOf(blocks.filter((b) => !b.done).map((b) => ({ ...b, to: b.sized ? b.to : b.from + 1 }))).filter(({ a, b }) => a.what !== 'step' || b.what !== 'step');
  const clashing = new Set(clashes.flatMap(({ a, b }) => [a.id, b.id]));

  const place = ({ from, to }: Span): CSSProperties => ({ top: `calc(var(--hour) * ${(from - hours.from) / 60})`, height: `calc(var(--hour) * ${Math.max(SNAP, to - from) / 60})` });
  const beside = (id: string): CSSProperties => {
    const { lane, lanes: n } = lanes.get(id) ?? { lane: 0, lanes: 1 };
    return { left: `${(lane / n) * 100}%`, width: `calc(${100 / n}% - 2px)` };
  };
  const shades: Span[] = off === 'day' ? [hours] : [{ from: hours.from, to: off === 'am' ? Math.max(work.from, NOON) : work.from }, { from: off === 'pm' ? Math.min(work.to, NOON) : work.to, to: hours.to }].filter((s) => s.to > s.from);

  // Une ligne posée plus tôt ou plus tard change de rang dans la page, et la touche perdrait son titre.
  const typing = useRef<string | null>(null);
  const focus = (id: string) => root.current?.querySelector<HTMLElement>(`[data-hours-line="${CSS.escape(id)}"] [data-hours-name]`)?.focus();
  useLayoutEffect(() => {
    if (typing.current) focus(typing.current);
    typing.current = null;
  });
  useEffect(() => {
    if (!focusLine.current) return;
    focus(focusLine.current);
    focusLine.current = null;
  });
  const onKeys = (l: DayLine) => (e: KeyboardEvent) => {
    const dir = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (dir === 0 || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const { start, minutes } = placing.shown(l);
    const from = minuteOf(start!);
    const length = minutes ?? NOMINAL;
    const to = e.shiftKey ? { start: start!, minutes: stretched(from, length, dir) } : { start: clockText(moved(from, length, dir)), minutes };
    if (to.start === start && (to.minutes ?? NOMINAL) === length) return;
    typing.current = l.id;
    placing.place(l, to, true);
  };

  /** « Placer mes tâches » (D-1565) : dans l'ordre du plan, sans déplacer ce qui a déjà son heure. */
  const placeLoose = () => {
    // L'heure du clic, pas celle du dernier affichage.
    const at = clockIn(new Date());
    const found = placeAll(toPlace.map((l) => ({ id: l.id, minutes: placing.shown(l).minutes })), blocks.filter((b) => !b.done), openHours(work, length, off, at.date === today ? minuteOf(at.time) : 0));
    const moves = toPlace.flatMap((line) => (found.has(line.id) ? [{ line, start: clockText(found.get(line.id)!) }] : []));
    const left = toPlace.length - moves.length;
    if (moves.length === 0) return toast.info(`Plus assez de temps libre aujourd’hui${off === 'pm' ? '' : ` dans vos heures, qui finissent à ${hourText(work.to)}`} : rien n’a changé.`);
    typing.current = moves[0]!.line.id;
    placing.placeAll(moves, left === 0 ? '' : `${plural(left, 'tâche ne tient pas et reste', 'tâches ne tiennent pas et restent')} sans heure.`);
  };

  const grabbed = (l: DayLine, stretch = false): Grabbed => {
    const { start, minutes } = placing.shown(l);
    return { id: l.id, from: start === null ? null : minuteOf(start), length: minutes ?? NOMINAL, stretch };
  };
  const name = (l: DayLine, describe: boolean): ReactNode => (
    <button
      type="button"
      className="link-button hours-name"
      data-hours-name=""
      title={l.title}
      {...(describe ? { 'aria-describedby': hint, onKeyDown: onKeys(l) } : {})}
      onClick={() => {
        if (!drag.wasDragged()) onLine(l);
      }}
    >
      {l.title}
    </button>
  );
  const dragged = held && own.find((l) => l.id === held.id);
  const aimed = held?.spot && held.spot !== 'none' ? held.spot : null;
  return (
    <div className="day-hours" ref={root} data-testid="day-hours">
      <p className="small muted day-hours-head">
        <span>
          Vos heures :{' '}
          <button type="button" className="link-button" title="Changer vos heures de travail" onClick={onWorkHours}>
            {hourText(work.from)} – {hourText(work.to)}
          </button>
          {off && ` · ${OFF_TEXT[off]}`}
        </span>
        {(whole || hours.from > 0 || hours.to < DAY_END) && (
          <button type="button" className="link-button" onClick={() => setWhole(!whole)}>
            {whole ? 'Montrer mes heures' : 'Montrer les 24 heures'}
          </button>
        )}
      </p>
      <div role="status" className={clashes.length > 0 ? 'small day-hours-clash' : undefined} data-testid="day-hours-clash">
        {clashes.length > 0 && (
          <>
            <Sign kind="warning" /> {clashes.slice(0, SAID).map(({ a, b, from }) => `« ${a.title} » et « ${b.title} » se chevauchent à ${hourText(from)}.`).join(' ')}
            {clashes.length > SAID && ` Et ${plural(clashes.length - SAID, 'autre chevauchement', 'autres chevauchements')}.`}
          </>
        )}
      </div>
      <div className="day-hours-parts">
        <div className="hours" style={{ '--shown': (hours.to - hours.from) / 60 } as CSSProperties}>
          <div className="hours-axis" aria-hidden="true">
            {Array.from({ length: (hours.to - hours.from) / 60 }, (_, i) => (
              <span key={i}>{hours.from / 60 + i} h</span>
            ))}
          </div>
          <div className={`hours-body${held ? ' is-aimed' : ''}`} ref={drag.body}>
            {shades.map((shade) => (
              <div key={shade.from} className="hours-off" style={place(shade)} aria-hidden="true" />
            ))}
            <ul aria-label="À leur heure">
              {blocks.map((b) => {
                const l = b.line && !b.done ? b.line : null;
                return (
                  <li
                    key={`${b.what}:${b.id}`}
                    className={`hours-block is-${b.what}${b.done ? ' is-done' : ''}${clashing.has(b.id) ? ' is-clashing' : ''}${b.sized ? '' : ' is-unsized'}${b.to - b.from <= NOMINAL ? ' is-short' : ''}${b.to - b.from <= SNAP ? ' is-tiny' : ''}${held?.id === b.id ? ' is-held' : ''}`}
                    data-hours-line={b.id}
                    data-from={hourText(b.from)}
                    style={{ ...place(b), ...beside(b.id) }}
                    {...(l ? { onPointerDown: (e) => drag.grab(e, grabbed(l)) } : {})}
                  >
                    {b.line && check(b.line)}
                    {b.line ? name(b.line, !b.done) : <button type="button" className="link-button hours-name" title={`${b.title} (${b.note}). Se déplace dans sa fiche.`} onClick={b.open}>{b.title}</button>}
                    <span className="small hours-when">
                      {clashing.has(b.id) && <Sign kind="warning" />} {range(b)}
                      {b.note && ` · ${b.note}`}
                    </span>
                    {b.line && menu(b.line)}
                    {l && <span className="hours-stretch" aria-hidden="true" title="Allonger ou raccourcir" onPointerDown={(e) => drag.grab(e, grabbed(l, true))} />}
                  </li>
                );
              })}
            </ul>
            {aimed && dragged && (
              <div className="hours-ghost" style={place(aimed)} aria-hidden="true">
                {hourText(aimed.from)} – {hourText(aimed.to)} · {dragged.title}
              </div>
            )}
            {now.date === today && minuteOf(now.time) >= hours.from && minuteOf(now.time) <= hours.to && <div className="hours-now" style={{ top: place({ from: minuteOf(now.time), to: 0 }).top }} aria-hidden="true" />}
          </div>
        </div>
        <div className={`day-hours-loose${held?.spot === 'none' ? ' is-aimed' : ''}`} ref={drag.side}>
          <h3>Sans heure</h3>
          {toPlace.length > 0 && (
            <button type="button" className="btn btn-secondary btn-sm day-hours-place" title="Dans vos heures encore libres, à la suite. Sans durée prévue, une tâche compte une demi-heure." onClick={placeLoose}>
              Placer mes tâches
            </button>
          )}
          {loose.length + untimed.length === 0 && <p className="small muted">{blocks.length > 0 ? 'Tout a son heure.' : 'Rien au plan du jour.'}</p>}
          <ul>
            {loose.map((l) => (
              <li key={`${l.kind}:${l.id}`} className={`hours-loose${l.done ? ' is-done' : ''}${held?.id === l.id ? ' is-held' : ''}`} data-hours-line={l.id} {...(l.done ? {} : { onPointerDown: (e) => drag.grab(e, grabbed(l)) })}>
                {check(l)}
                {name(l, false)}
                {menu(l)}
                {placing.shown(l).minutes !== null && <span className="small muted hours-when">{minutesText(placing.shown(l).minutes!)}</span>}
              </li>
            ))}
            {untimed.map(({ p, m }) => (
              <li key={m.item.id} className="hours-loose is-meeting" data-hours-line={m.item.id}>
                <button type="button" className="link-button hours-name" onClick={() => onMeeting(p.project.id, m.item.id)}>
                  {m.item.title}
                </button>
                <span className="small muted hours-when">Réunion, toute la journée</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p id={hint} className={blocks.some((b) => b.line) ? 'sr-only' : 'small muted'}>
        Glissez une tâche à son heure, ou prenez « Choisir l’heure » dans son menu. Au clavier, sur son titre, les flèches haut et bas la déplacent, et l’allongent avec Maj.
      </p>
    </div>
  );
}
