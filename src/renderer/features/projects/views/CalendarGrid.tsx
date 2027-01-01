/**
 * Grille du calendrier (mois ou semaine), commune au calendrier d'un projet (T8, D-557) et à celui de tous les projets (D-615) : pastilles à leur
 * date, barres sur plusieurs jours, jours non travaillés, « +N autres ». Elle ne lit et n'écrit rien : les vues lui donnent éléments et gestes.
 */
import { useMemo, type ReactNode, type Ref } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { compareMeetings } from '../../../../core/meetings/order';
import { calendarPlace, dayLanes, tailTitle, weekLanes, type WeekLanes } from '../../../../core/domain/calendar-spans';
import { dayLongName, monthOf, shiftMonths, shiftWeeks, weekOf, weekTitle } from '../../../../core/domain/calendar-weeks';
import { formatDateFr, toIsoDate } from '../../../../core/domain/dates';
import type { DayMark } from '../../../../core/domain/day-marks';
import { lastDay } from '../../../../core/domain/last-day';
import { stateCategory } from '../../../../core/domain/method-model';
import { pausedOn, pausesIn, pausesText, type TaskPause } from '../../../../core/domain/task-pauses';
import type { ShownSpans } from '../../../../core/domain/wbs-rollup';
import { planningSpan } from '../../../../core/domain/workday-spans';
import { pushTo } from '../../../../core/domain/grouping';
import { assigneeOf } from '../../../../core/reminders/compute';
import type { MeetingHoursById } from '../../../api/meeting-hours';
import { Sign } from '../../../components/icons';
import { MeetingTime } from '../../../components/MeetingTime';
import { LiveTitle } from '../../../components/live-title';
import { LateWords } from '../../../components/overdue';
import { Button } from '../../../components/ui';
import type { CalendarEdge } from '../calendar-move/calendar-stretch-plan';
import type { CalendarMove } from '../calendar-move/use-calendar-move';
import { MilestoneWord } from '../milestones/MilestoneWord';
import { BarEdge, DayAbsences, SpanTail, fixedChipProps, type CalendarEntry } from './CalendarParts';
import {
  DAY_NAMES, MODE_GROUP, MODE_LIST, MODE_MONTH, MODE_WEEK, NEXT_MONTH, NEXT_WEEK, OFF_DAY, PREVIOUS_MONTH, PREVIOUS_WEEK, TODAY_BUTTON, moreName, moreText, weekHeader,
} from './calendar-messages';
import { dateOf } from './common';
import { useCalendarPointer, type DayRange } from './use-calendar-pointer';
import type { CalendarDisplay } from './view-display-memory';
import './calendar-week.css';
import './calendar-frise.css';

const MONTH_NAMES = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MAX_PER_DAY = 4;
/** Plafond de pastilles par jour dans la semaine (la ligne est plus haute : mesuré à 1280×813 px). */
const MAX_PER_DAY_WEEK = 10;
/** Lignes gardées aux éléments de plusieurs jours, sur celles d'une case : il reste toujours une place pour les autres. */
const LANES = 3;
const LANES_WEEK = 7;

export interface PlacedEntry extends CalendarEntry {
  id: string;
}

/**
 * Entrée d'un élément à la date que la vue montre (rôle date, sinon échéance) ; un élément de plusieurs jours commence plus tôt (D-557). `null` : sans
 * date. Avec `spans` (le calendrier d'un projet, qui connaît l'arbre) : un parent a les dates de ses sous-éléments, un seul début suffit (`calendarPlace`).
 * `pauses` : ses interruptions (`leafPauses`).
 */
export function placeEntry(def: MethodDefinition, item: Item, spans?: ShownSpans, pauses?: readonly TaskPause[]): PlacedEntry | null {
  const place = placeOf(def, item, spans);
  const shown = place ? pausesIn(place, pauses) : [];
  return place && { id: item.id, item, ...place, person: assigneeOf(def, item), ...(shown.length > 0 ? { pauses: shown } : {}) };
}
function placeOf(def: MethodDefinition, item: Item, spans: ShownSpans | undefined): { start: string; end: string } | null {
  if (spans) {
    const place = calendarPlace(def, item, spans);
    return place && { start: place.start, end: place.day };
  }
  const last = lastDay(def, item);
  if (last) return { start: last.start, end: last.end };
  const end = dateOf(def, item, 'date', 'due');
  if (!end) return null;
  const span = planningSpan(def, item);
  return { start: span && span.start < span.end && span.end === end ? span.start : end, end };
}
/** Même jour : ce qui dure la journée garde sa place, puis viennent les réunions à heures, dans l'ordre commun. Les autres jours ne bougent pas. */
export function inDayOrder(entries: readonly PlacedEntry[], hours: MeetingHoursById): readonly PlacedEntry[] {
  if (hours.size === 0) return entries;
  const at = (e: PlacedEntry) => ({ date: e.end, hours: hours.get(e.id), ref: e.item.ref });
  const days = new Map<string, PlacedEntry[]>();
  for (const e of entries) pushTo(days, e.end, e);
  for (const list of days.values()) list.sort((a, b) => (hours.has(a.id) || hours.has(b.id) ? compareMeetings(at(a), at(b)) : 0));
  return entries.map((e) => days.get(e.end)!.shift()!);
}
/** Éléments d'un jour : ceux qui y finissent, puis ceux qui le traversent. */
export const entriesOfDay = (entries: readonly PlacedEntry[], iso: string): PlacedEntry[] => [...entries.filter((e) => e.end === iso), ...entries.filter((e) => e.start <= iso && iso < e.end)];
/** Éléments interrompus ce jour-là. */
export const pausedOfDay = (entries: readonly PlacedEntry[], iso: string): ReadonlySet<string> => new Set(entries.filter((e) => pausedOn(iso, e.pauses)).map((e) => e.id));

/** Mois affiché : sa clé (« AAAA-MM ») et son nom (« mars 2027 »). */
export function shownMonth(anchor: string): { key: string; name: string } {
  const { y, m } = monthOf(anchor);
  return { key: `${y}-${String(m + 1).padStart(2, '0')}`, name: `${MONTH_NAMES[m]} ${y}` };
}

/** Mode « Liste » : jours du mois affiché où un élément finit, dans l'ordre. */
export function listDays(entries: readonly PlacedEntry[], anchor: string): { iso: string; entries: PlacedEntry[] }[] {
  const month = shownMonth(anchor).key;
  const days = new Map<string, PlacedEntry[]>();
  for (const e of entries) if (e.end.slice(0, 7) === month) pushTo(days, e.end, e);
  return [...days].sort(([a], [b]) => (a < b ? -1 : 1)).map(([iso, list]) => ({ iso, entries: list }));
}

interface NavProps {
  display: CalendarDisplay;
  today: string;
  onDisplay: (next: CalendarDisplay) => void;
}

/** Période précédente, aujourd'hui, période suivante. */
export function CalendarArrows({ display: { mode, anchor }, today, onDisplay }: NavProps) {
  const shift = (delta: number) => onDisplay({ mode, anchor: mode === 'week' ? shiftWeeks(anchor ?? today, delta) : shiftMonths(anchor ?? today, delta) });
  return (
    <>
      <Button size="sm" onClick={() => shift(-1)} aria-label={mode === 'week' ? PREVIOUS_WEEK : PREVIOUS_MONTH}>
        ‹
      </Button>
      <Button size="sm" onClick={() => onDisplay({ mode, anchor: null })}>
        {TODAY_BUTTON}
      </Button>
      <Button size="sm" onClick={() => shift(1)} aria-label={mode === 'week' ? NEXT_WEEK : NEXT_MONTH}>
        ›
      </Button>
    </>
  );
}

/** Mois, semaine ou liste. Boutons natifs : le composant commun ne passe pas de référence ; le focus de repli va au bouton du mode courant. */
export function CalendarModes({ display: { mode, anchor }, onDisplay, current }: Omit<NavProps, 'today'> & { current: Ref<HTMLButtonElement> }) {
  const button = (key: CalendarDisplay['mode'], label: string) => (
    <button type="button" className="btn btn-secondary btn-sm" ref={mode === key ? current : undefined} aria-pressed={mode === key} onClick={() => onDisplay({ mode: key, anchor })}>
      {label}
    </button>
  );
  return (
    <span className="calendar-mode view-choice" role="group" aria-label={MODE_GROUP}>
      {button('month', MODE_MONTH)}
      {button('week', MODE_WEEK)}
      {button('list', MODE_LIST)}
    </span>
  );
}

/** Mois ou semaine affichés, annoncés à chaque changement, pas à l'ouverture. */
export function CalendarTitle({ display: { mode, anchor }, today }: Omit<NavProps, 'onDisplay'>) {
  return (
    <LiveTitle as="h2" className="calendar-title">
      {mode === 'week' ? weekTitle(anchor ?? today) : shownMonth(anchor ?? today).name}
    </LiveTitle>
  );
}

export interface CalendarGridProps {
  mode: 'month' | 'week';
  /** Jour qui donne le mois ou la semaine affichés. */
  anchor: string;
  today: string;
  entries: readonly PlacedEntry[];
  defOf: (item: Item) => MethodDefinition;
  late: ReadonlySet<string>;
  /** Éléments bloqués et le mot de leur statut. */
  blocked: ReadonlyMap<string, string>;
  /** Jour non travaillé, férié, absences ; rien si les jours ne sont pas lus. */
  markOf: (iso: string) => DayMark | undefined;
  move: Pick<CalendarMove, 'cellProps' | 'chipProps'> & Partial<Pick<CalendarMove, 'tailProps' | 'canStretch' | 'stretch'>>;
  /** Pourquoi la date de cette pastille ne se change pas ici, dit quand on essaie ; `null` : elle se change. */
  fixed?: { why: (item: Item) => string | null; say: (why: string) => void };
  /** Couleur du trait à gauche d'un élément ; absente : la couleur principale. */
  colorOf?: (item: Item) => string;
  /** Couleur donnée par une condition (D-1092) ; la légende de la vue dit laquelle. */
  tintOf?: (itemId: string) => string | undefined;
  /** Marque devant le titre, à la place de la référence, qui reste lue (le projet, quand la grille en mélange plusieurs). */
  markBefore?: (item: Item) => ReactNode;
  /** Heures des réunions, écrites devant leur titre. */
  hours?: MeetingHoursById | undefined;
  /** Ajout dans une case : son bouton dans l'en-tête du jour, sa saisie dessous. */
  add?: (iso: string) => { button: ReactNode; form: ReactNode };
  /** Jours vides parcourus à la souris (D-1387) ; `at` : la case du lâcher. Absent : rien ne s'ajoute ici. */
  onRange?: ((days: DayRange, at: string) => void) | undefined;
  /** Jours de l'ajout en cours de saisie, laissés marqués. */
  picked?: DayRange | null;
  onOpen: (item: Item) => void;
  onMore: (iso: string) => void;
}

export function CalendarGrid({ mode, anchor, today, entries, defOf, late, blocked, markOf, move, fixed, colorOf, tintOf, markBefore, hours, add, onRange, picked, onOpen, onMore }: CalendarGridProps) {
  const pointer = useCalendarPointer();
  const marked = pointer.range ?? (picked && picked.start < picked.end ? picked : null);
  const month = monthOf(anchor);
  const week = weekOf(anchor);
  const byDate = useMemo(() => {
    const map = new Map<string, PlacedEntry[]>();
    for (const e of entries) {
      const list = map.get(e.end);
      if (list) list.push(e);
      else map.set(e.end, [e]);
    }
    return map;
  }, [entries]);
  const long = useMemo(() => entries.filter((e) => e.start < e.end), [entries]);

  const first = new Date(month.y, month.m, 1);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(month.y, month.m, 1 - offset);
  const cells = Array.from({ length: 42 }, (_, k) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + k));
  const weeks = [0, 1, 2, 3, 4, 5].map((w) => cells.slice(w * 7, w * 7 + 7)).filter((w, idx) => idx < 5 || w[0]!.getMonth() === month.m);

  const dayCell = (iso: string, dayOfMonth: number, outside: boolean, cap: number, lanes: WeekLanes, days: readonly string[]) => {
    const slots = dayLanes(iso, long, lanes);
    // Un élément qui finit ici est à sa ligne ; les autres suivent, dans la place qui reste.
    const list = (byDate.get(iso) ?? []).filter((e) => !lanes.laneOf.has(e.id));
    const room = Math.max(0, cap - slots.length);
    const unseen = Math.max(0, list.length - room) + long.filter((e) => lanes.hidden.has(e.id) && e.start <= iso && iso < e.end).length;
    const mark = markOf(iso);
    const adding = add?.(iso);
    /** Bord à tirer. Lâché sur place, il ouvre la fiche comme le reste de la barre ; la pastille du jour garde le focus. */
    const edgeOf = (entry: PlacedEntry, edge: CalendarEdge) => (
      <BarEdge
        key={edge}
        edge={edge}
        onPull={(e) => {
          const chip = e.currentTarget.parentElement?.querySelector<HTMLElement>('.calendar-chip');
          pointer.pull(e, entry, edge, (to) => move.stretch!(entry.id, edge, to, false), () => {
            chip?.focus();
            onOpen(entry.item);
          });
        }}
      />
    );
    return (
      <td key={iso} className={`${outside ? 'outside' : ''} ${iso === today ? 'today' : ''}${mark?.off === 'full' ? ' is-off' : ''}`} data-date={iso} data-range={marked && marked.start <= iso && iso <= marked.end ? 'true' : undefined} onPointerDown={onRange && ((e) => pointer.pick(e, iso, onRange))} {...move.cellProps(iso)}>
        <div className="calendar-day-head">
          <div className="calendar-day-number">{dayOfMonth}</div>
          {mark?.off === 'full' && !mark.holiday && <span className="sr-only">{OFF_DAY}</span>}
          {mark?.holiday && (
            <span className="calendar-holiday" title={mark.holiday}>
              {mark.holiday}
            </span>
          )}
          <DayAbsences mark={mark} />
          {adding?.button}
        </div>
        {adding?.form}
        <ul className="calendar-items">
          {[...slots, ...list.slice(0, room)].map((entry, k) => {
            if (entry === null) return <li key={`vide-${k}`} className="calendar-gap" aria-hidden="true" />;
            const i = entry.item;
            const def = defOf(i);
            const spans = entry.start < entry.end;
            const titled = spans ? tailTitle(days, entry, entry.pauses) : null;
            const paused = pausesText(entry.pauses ?? []);
            const before = markBefore?.(i);
            const why = fixed?.why(i) ?? null;
            const pulls = why === null && move.stretch !== undefined && move.canStretch?.(i) === true;
            if (entry.end !== iso) {
              const first = entry.start === iso;
              const drag = move.tailProps && { ...move.tailProps(i, { day: iso, start: entry.start, end: entry.end }), ...(why === null ? {} : { onDragStart: fixedChipProps(() => fixed!.say(why)).onDragStart }) };
              return <SpanTail key={i.id} entry={entry} def={def} color={colorOf?.(i)} tint={blocked.has(i.id) ? undefined : tintOf?.(i.id)} before={before} first={first} titled={titled?.day === iso ? titled.days : 0} paused={pausedOn(iso, entry.pauses)} drag={drag} edge={first && pulls && edgeOf(entry, 'start')} onOpen={() => onOpen(i)} />;
            }
            const cat = stateCategory(def, i.typeKey, i.state);
            // Bout d'une barre : le titre est déjà écrit au début. Sans ligne libre, ou si la semaine n'a avant lui que des jours d'arrêt, la pastille dit tout.
            return (
              <li key={i.id} data-item-ref={i.ref} data-item-id={i.id} data-item-color={blocked.has(i.id) ? undefined : tintOf?.(i.id)} className={lanes.laneOf.has(i.id) ? `is-lane${titled === null ? '' : ' is-lane-end'}` : undefined}>
                <button
                  type="button"
                  className={`calendar-chip ${cat === 'done' || cat === 'cancelled' ? `closed is-${cat}` : ''}${late.has(i.id) ? ' is-overdue' : ''}${blocked.has(i.id) ? ' is-blocked' : ''}`}
                  style={{ borderLeftColor: colorOf?.(i) }}
                  onClick={() => onOpen(i)}
                  {...move.chipProps(i)}
                  {...(why === null ? {} : fixedChipProps(() => fixed!.say(why)))}
                  title={`${i.ref} — ${i.title}${blocked.has(i.id) ? ` (${blocked.get(i.id)!.toLowerCase()})` : ''}${late.has(i.id) ? ' (en retard)' : ''}${paused ? `, ${paused}` : ''}`}
                >
                  {/* Marque avant le titre : jamais coupée par l'ellipse (MC69-U-3). */}
                  {blocked.has(i.id) && <span className="blocked-word" data-blocked="true"><Sign kind="blocked" />{blocked.get(i.id)} </span>}
                  {late.has(i.id) && (
                    <span className={blocked.has(i.id) ? 'sr-only' : 'overdue-word'} data-overdue="true">
                      <LateWords due={iso} who={assigneeOf(def, i)} today={today} short />{' '}
                    </span>
                  )}
                  <MilestoneWord def={def} typeKey={i.typeKey} />
                  {before}
                  <MeetingTime hours={hours?.get(i.id)} date={entry.end} />
                  <span className={before ? 'sr-only' : 'ref'}>{i.ref}</span> <span className="calendar-chip-title">{i.title}</span>
                  {spans && <span className="sr-only"> depuis le {formatDateFr(entry.start)}{paused && `, ${paused}`}</span>}
                </button>
                {pulls && [!spans && edgeOf(entry, 'start'), edgeOf(entry, 'end')]}
              </li>
            );
          })}
          {unseen > 0 && (
            <li className="small muted">
              {/* Le texte visible reste « +N autres » ; le nom accessible y ajoute le jour. Ouvre la liste complète du jour. */}
              <button type="button" className="calendar-more" aria-label={moreName(unseen, dayLongName(iso))} onClick={() => onMore(iso)}>
                {moreText(unseen)}
              </button>
            </li>
          )}
        </ul>
      </td>
    );
  };

  return (
    /* Cadre défilant (UI-12) : la grille garde ~80 px par jour plutôt que d'écraser le texte ; la barre d'outils au-dessus ne défile pas avec.
       Focalisable (D-336, RGAA 7.3) : en fenêtre étroite, le défilement se fait aussi au clavier quand aucune case n'a de contrôle. */
    <div className="calendar-wrap" tabIndex={0} role="region" aria-label="Grille du calendrier">
      <table aria-label="Calendrier" className={mode === 'week' ? 'calendar-grid calendar-week-grid' : 'calendar-grid'}>
        <thead>
          <tr>
            {mode === 'week'
              ? week.days.map((iso, k) => (
                  <th key={iso} scope="col" aria-label={dayLongName(iso)}>
                    {weekHeader(DAY_NAMES[k]!, Number(iso.slice(8, 10)))}
                  </th>
                ))
              : DAY_NAMES.map((d) => (
                  <th key={d} scope="col">
                    {d}
                  </th>
                ))}
          </tr>
        </thead>
        <tbody>
          {mode === 'week' ? (
            <tr>{week.days.map((iso) => dayCell(iso, Number(iso.slice(8, 10)), false, MAX_PER_DAY_WEEK, weekLanes(week.days, long, LANES_WEEK), week.days))}</tr>
          ) : (
            weeks.map((weekCells, w) => {
              const isos = weekCells.map(toIsoDate);
              const lanes = weekLanes(isos, long, LANES);
              return <tr key={w}>{weekCells.map((day, k) => dayCell(isos[k]!, day.getDate(), day.getMonth() !== month.m, MAX_PER_DAY, lanes, isos))}</tr>;
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
