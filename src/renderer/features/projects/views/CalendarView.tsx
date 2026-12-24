/**
 * Vue Calendrier : objets placés à leur date (`calendarPlace`), par mois ou par semaine (T8). Un jour de repère (date ISO,
 * gardé en session par `view-display-memory.ts`) donne le mois ou la semaine affichés ; « +N autres » ouvre la liste du jour.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { ViewDef } from '../../../../core/contracts/method';
import { dayLongName, monthOf, shiftMonths, shiftWeeks, weekOf, weekTitle } from '../../../../core/domain/calendar-weeks';
import { calendarPlace, dayLanes, endingAfter, weekLanes, type WeekLanes } from '../../../../core/domain/calendar-spans';
import { dayMark, type DayMark } from '../../../../core/domain/day-marks';
import { formatDateFr, toIsoDate } from '../../../../core/domain/dates';
import { shownSpans } from '../../../../core/domain/wbs-rollup';
import { calendarFor } from '../../../../core/domain/workcal-resolve';
import { assigneeOf } from '../../../../core/reminders/compute';
import { DAYS_UNREAD, useProjectCalendars } from './use-project-calendars';
import { findType, stateCategory } from '../../../../core/domain/method-model';
import { Button } from '../../../components/ui';
import { Sign } from '../../../components/icons';
import { LateWords, blockedWords, overdueIds } from '../../../components/overdue';
import { plural } from '../../../components/text';
import { hasItemRight } from '../../../../core/domain/project-writable';
import type { ProjectContext, ViewExportScope } from '../../types';
import { typeColor } from './common';
import { ArchiveMention } from './KanbanArchivePanel';
import { ExportScopePublisher } from './export-scope-publisher';
import { KanbanFilterBar } from './KanbanFilterBar';
import { ViewHidesAll } from './FilterHidesAll';
import { viewStartFields } from './use-view-condition';
import { FILTER_EMPTY_CALENDAR, VIEW_EMPTY_DATED } from './kanban-filter-messages';
import { useViewFilter } from './use-shared-filter';
import { MilestoneWord } from '../milestones/MilestoneWord';
import { shownDateKey } from '../calendar-move/calendar-move-plan';
import { useCalendarMove } from '../calendar-move/use-calendar-move';
import { PARENT_FIXED } from '../gantt/gantt-messages';
import { CalendarDayDialog, useDayDialogFocus } from './CalendarDayDialog';
import {
  DAY_NAMES, MODE_GROUP, MODE_LIST, MODE_MONTH, OFF_DAY, addName, announceAdded, MODE_WEEK, NEXT_MONTH, NEXT_WEEK, PREVIOUS_MONTH, PREVIOUS_WEEK, START_FIXED, TODAY_BUTTON, laterTitle, moreName, moreText, weekHeader,
} from './calendar-messages';
import { CALENDAR_DEFAULT, useDisplay, type CalendarDisplay } from './view-display-memory';
import { CalendarList, DayAbsences, DayAdd, SpanTail, fixedChipProps, type CalendarEntry } from './CalendarParts';
import './calendar-week.css';
import './calendar-frise.css';

const MONTH_NAMES = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MAX_PER_DAY = 4;
/** Plafond de pastilles par jour dans la semaine (la ligne est plus haute : mesuré à 1280×813 px). */
const MAX_PER_DAY_WEEK = 10;
/** Lignes gardées aux éléments de plusieurs jours, sur celles d'une case : il reste toujours une place pour les autres. */
const LANES = 3;
const LANES_WEEK = 7;

/** Jours de barre à partir de `iso`, jusqu'à la veille de l'échéance ou au dimanche : la place du titre. */
function tailDays(iso: string, monday: string, end: string): number {
  const day = (d: string): number => Date.parse(`${d}T00:00:00Z`) / 86_400_000;
  return Math.min(day(end), day(monday) + 7) - day(iso);
}

export function CalendarView({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const now = new Date();
  const today = toIsoDate(now);
  // Jour de repère, mode : gardés pour la session et pour ce projet (jamais écrits) ; `anchor` nul = le jour courant.
  const [display, setDisplay] = useDisplay<CalendarDisplay>('calendar', ctx.project.id, view.key, CALENDAR_DEFAULT);
  const mode = display.mode;
  const anchor = display.anchor ?? today;
  const month = useMemo(() => monthOf(anchor), [anchor]);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [pendingItem, setPendingItem] = useState<string | null>(null);
  const modeButton = useRef<HTMLButtonElement>(null);
  // La fenêtre est un état d'écran : remise à zéro au changement de projet ou de vue.
  useEffect(() => {
    setOpenDay(null);
    setPendingItem(null);
  }, [ctx.project.id, view.key]);
  // Retard : règle du noyau (R1).
  const late = useMemo(() => overdueIds(def, ctx.items, today), [def, ctx.items, today]);
  const blocked = useMemo(() => blockedWords(def, ctx.items, today), [def, ctx.items, today]);
  // Glisser une date (BAO-26, étape 3) : gestionnaires et message rendus par `calendar-move/`.
  const move = useCalendarMove(ctx, view.typeKeys);

  const viewItems = useMemo(() => ctx.items.filter((x) => view.typeKeys.includes(x.typeKey)), [ctx.items, view.typeKeys]);
  // Période montrée (D-557) : l'arbre est celui du Planning, pour qu'un parent ait ici les dates que la Frise et le Gantt lui donnent, même si
  // le Calendrier ne montre pas ses sous-éléments.
  const spans = useMemo(() => shownSpans(def, ctx.items, (def.views.find((v) => v.kind === 'timeline') ?? view).typeKeys), [def, ctx.items, view]);
  // Filtre commun des vues (TL3) : un élément masqué n'est pas placé ; le compte « sans date » ne compte que les éléments gardés.
  const filter = useViewFilter(ctx, view, viewItems);
  const { byDate, undated, long } = useMemo(() => {
    const map = new Map<string, Item[]>();
    // D-557 : éléments de plusieurs jours, du début au jour de la pastille.
    const long: (CalendarEntry & { id: string })[] = [];
    let none = 0;
    for (const i of filter.kept) {
      const place = calendarPlace(def, i, spans);
      if (!place) {
        none++;
        continue;
      }
      const { start, day } = place;
      map.set(day, [...(map.get(day) ?? []), i]);
      if (start < day) long.push({ id: i.id, item: i, start, end: day, person: assigneeOf(def, i) });
    }
    return { byDate: map, undated: none, long };
  }, [filter.kept, def, spans]);

  // Jours non travaillés, fériés et absences des responsables du projet (D-557) ; non lus : le calendrier reste comme avant.
  const people = useMemo(() => new Set(viewItems.map((i) => assigneeOf(def, i)).filter((n): n is string => !!n)), [viewItems, def]);
  const { calendars: days, failed: daysUnread } = useProjectCalendars(ctx.project.id);
  const team = useMemo(() => (days ? calendarFor(null, days) : null), [days]);
  const markOf = (iso: string): DayMark | undefined => (days && team ? dayMark(iso, team, days, people) : undefined);
  const isAction = (typeKey: string): boolean => findType(def, typeKey)?.traits.includes('action') === true;
  const [addDay, setAddDay] = useState<string | null>(null);
  /** Types que la case peut créer : ceux de la vue qui ont une date ; les actions d'abord. */
  const addTypes = useMemo(
    () => view.typeKeys.filter((k) => dateKeyOf(k) !== null && hasItemRight(ctx.project, def, k)).sort((a, b) => Number(isAction(b)) - Number(isAction(a))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view.typeKeys, def, ctx.project],
  );
  function dateKeyOf(typeKey: string): string | null {
    const roles = findType(def, typeKey)?.roles;
    return roles?.date ?? roles?.due ?? null;
  }
  const addItem = async (iso: string, typeKey: string, title: string): Promise<string | null> => {
    const r = await move.create({ projectId: ctx.project.id, typeKey, title, fields: { ...viewStartFields(ctx, view, typeKey), [dateKeyOf(typeKey)!]: iso } });
    if (!r.ok) return r.why;
    move.tell(announceAdded(r.value.item.ref, dayLongName(iso)), r.value.undo);
    return null;
  };

  // Pastille dont la date ne se change pas ici : la phrase est dite à part, l'annulation du geste d'avant reste offerte (comme dans le Gantt).
  const [fixedNote, setFixedNote] = useState('');
  useEffect(() => setFixedNote(''), [ctx.items]);
  const fixedWhy = (i: Item): string | null => (!move.canMove(i) ? null : spans.parentIds.has(i.id) ? PARENT_FIXED : shownDateKey(def, i) === null ? START_FIXED : null);

  const week = weekOf(anchor);
  const first = new Date(month.y, month.m, 1);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(month.y, month.m, 1 - offset);
  const cells = Array.from({ length: 42 }, (_, k) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + k));
  const weeks = [0, 1, 2, 3, 4, 5].map((w) => cells.slice(w * 7, w * 7 + 7)).filter((w, idx) => idx < 5 || w[0]!.getMonth() === month.m);
  const shift = (delta: number) => setDisplay({ mode, anchor: mode === 'week' ? shiftWeeks(anchor, delta) : shiftMonths(anchor, delta) });
  const title = mode === 'week' ? weekTitle(anchor) : `${MONTH_NAMES[month.m]} ${month.y}`;
  const setMode = (next: CalendarDisplay['mode']) => setDisplay({ mode: next, anchor: display.anchor });
  /** Mode « Liste » : jours du mois qui portent un élément, dans l'ordre ; ce qui finit après le mois est à part. */
  const monthKey = `${month.y}-${String(month.m + 1).padStart(2, '0')}`;
  const listDays = [...byDate.keys()]
    .filter((iso) => iso.slice(0, 7) === monthKey)
    .sort()
    .map((iso) => ({ iso, mark: markOf(iso), entries: byDate.get(iso)!.map((item) => long.find((e) => e.id === item.id) ?? { item, start: iso, end: iso, person: assigneeOf(def, item) }) }));
  const moreSelector = useCallback((iso: string) => `[data-date="${iso}"] .calendar-more`, []);
  useDayDialogFocus(openDay, modeButton, moreSelector);
  const closeDialog = useCallback(() => setOpenDay(null), []);
  // Ouvrir un élément depuis la fenêtre : la fenêtre se ferme d'abord (le focus revient au bouton), puis la fiche s'ouvre seule.
  useEffect(() => {
    if (openDay === null && pendingItem !== null) {
      ctx.openItem(pendingItem);
      setPendingItem(null);
    }
  }, [openDay, pendingItem, ctx]);

  // Un élément daté est celui que la vue sait placer, comme `byDate`.
  const viewEmptied = filter.viewEmpties((i) => spans.of(i) !== null);
  const placed = filter.kept.length - undated;
  // Ce que l'export peut offrir (TL3C, P2) : « affiché » = ce que le filtre retient, quel que soit le mois visible et le nombre de pastilles
  // par jour, éléments sans date compris (ils sont dans le fichier) ; « tout » = les éléments des types de la vue, archivés compris.
  const exportScope = useMemo<ViewExportScope>(
    () => ({ total: viewItems.length, shownIds: filter.kept.map((i) => i.id), filterActive: filter.narrowed, byView: filter.byView, archived: filter.archived, undated }),
    [viewItems, filter.kept, filter.narrowed, filter.byView, filter.archived, undated],
  );
  const dayCell = (iso: string, dayOfMonth: number, outside: boolean, cap: number, lanes: WeekLanes, monday: string) => {
    const all = byDate.get(iso) ?? [];
    const slots = dayLanes(iso, long, lanes);
    // Un élément qui finit ici est à sa ligne ; les autres suivent, dans la place qui reste.
    const list = all.filter((i) => !lanes.laneOf.has(i.id));
    const room = Math.max(0, cap - slots.length);
    const unseen = Math.max(0, list.length - room) + long.filter((e) => lanes.hidden.has(e.id) && e.start <= iso && iso < e.end).length;
    const mark = markOf(iso);
    return (
      <td key={iso} className={`${outside ? 'outside' : ''} ${iso === today ? 'today' : ''}${mark?.off === 'full' ? ' is-off' : ''}`} data-date={iso} {...move.cellProps(iso)}>
        <div className="calendar-day-head">
          <div className="calendar-day-number">{dayOfMonth}</div>
          {mark?.off === 'full' && !mark.holiday && <span className="sr-only">{OFF_DAY}</span>}
          {mark?.holiday && (
            <span className="calendar-holiday" title={mark.holiday}>
              {mark.holiday}
            </span>
          )}
          <DayAbsences mark={mark} />
          {move.can && addTypes.length > 0 && (
            <button type="button" className="calendar-add" tabIndex={iso === today ? 0 : -1} aria-label={addName(dayLongName(iso))} title={addName(dayLongName(iso))} onClick={() => setAddDay(iso)}>
              +
            </button>
          )}
        </div>
        {addDay === iso && <DayAdd iso={iso} def={def} typeKeys={addTypes} onAdd={(k, t) => addItem(iso, k, t)} onClose={() => setAddDay(null)} />}
        <ul className="calendar-items">
          {[...slots, ...list.slice(0, room)].map((slot, k) => {
            if (slot === null) return <li key={`vide-${k}`} className="calendar-gap" aria-hidden="true" />;
            const entry = 'item' in slot ? slot : null;
            const i = entry ? entry.item : (slot as Item);
            if (entry && entry.end !== iso) return <SpanTail key={i.id} entry={entry} def={def} first={entry.start === iso} titled={entry.start === iso || iso === monday ? tailDays(iso, monday, entry.end) : 0} onOpen={() => ctx.openItem(i.id)} />;
            const cat = stateCategory(def, i.typeKey, i.state);
            const fixed = fixedWhy(i);
            return (
              <li key={i.id} data-item-ref={i.ref} className={entry && iso !== monday ? 'is-lane-end' : undefined}>
                <button
                  type="button"
                  className={`calendar-chip ${cat === 'done' || cat === 'cancelled' ? 'closed' : ''}${late.has(i.id) ? ' is-overdue' : ''}${blocked.has(i.id) ? ' is-blocked' : ''}`}
                  style={{ borderLeftColor: typeColor(def, i.typeKey) }}
                  onClick={() => ctx.openItem(i.id)}
                  {...move.chipProps(i)}
                  {...(fixed === null ? {} : fixedChipProps(() => setFixedNote(fixed)))}
                  title={`${i.ref} — ${i.title}${blocked.has(i.id) ? ` (${blocked.get(i.id)!.toLowerCase()})` : ''}${late.has(i.id) ? ' (en retard)' : ''}`}
                >
                  {/* Marque avant le titre : jamais coupée par l'ellipse (MC69-U-3). */}
                  {blocked.has(i.id) && <span className="blocked-word" data-blocked="true"><Sign kind="blocked" />{blocked.get(i.id)} </span>}
                  {late.has(i.id) && (
                    <span className={blocked.has(i.id) ? 'sr-only' : 'overdue-word'} data-overdue="true">
                      <LateWords due={iso} today={today} />{' '}
                    </span>
                  )}
                  <MilestoneWord def={def} typeKey={i.typeKey} />
                  <span className="ref">{i.ref}</span> <span className="calendar-chip-title">{i.title}</span>
                  {entry && <span className="sr-only"> depuis le {formatDateFr(entry.start)}</span>}
                </button>
              </li>
            );
          })}
          {unseen > 0 && (
            <li className="small muted">
              {/* Le texte visible reste « +N autres » ; le nom accessible y ajoute le jour. Ouvre la liste complète du jour. */}
              <button type="button" className="calendar-more" aria-label={moreName(unseen, dayLongName(iso))} onClick={() => setOpenDay(iso)}>
                {moreText(unseen)}
              </button>
            </li>
          )}
        </ul>
      </td>
    );
  };

  return (
    <div className="view calendar" data-view={view.key} data-filter-frame="" {...filter.frameProps}>
      <ExportScopePublisher projectId={ctx.project.id} viewKey={view.key} scope={exportScope} />
      <KanbanFilterBar {...filter.barProps} />
      <ArchiveMention count={filter.archived} withExport={true} exportRule="choice" />
      <div className="view-toolbar">
        <Button size="sm" onClick={() => shift(-1)} aria-label={mode === 'week' ? PREVIOUS_WEEK : PREVIOUS_MONTH}>
          ‹
        </Button>
        <Button size="sm" onClick={() => setDisplay({ mode, anchor: null })}>
          {TODAY_BUTTON}
        </Button>
        <Button size="sm" onClick={() => shift(1)} aria-label={mode === 'week' ? NEXT_WEEK : NEXT_MONTH}>
          ›
        </Button>
        <span className="calendar-mode" role="group" aria-label={MODE_GROUP}>
          {/* Boutons natifs : le composant commun ne passe pas de référence ; le focus de repli va au bouton du mode courant. */}
          <button type="button" className="btn btn-secondary btn-sm" ref={mode === 'month' ? modeButton : undefined} aria-pressed={mode === 'month'} onClick={() => setMode('month')}>
            {MODE_MONTH}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" ref={mode === 'week' ? modeButton : undefined} aria-pressed={mode === 'week'} onClick={() => setMode('week')}>
            {MODE_WEEK}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" ref={mode === 'list' ? modeButton : undefined} aria-pressed={mode === 'list'} onClick={() => setMode('list')}>
            {MODE_LIST}
          </button>
        </span>
        <h2 className="calendar-title" aria-live="polite">
          {title}
        </h2>
        <span className="legend">
          {view.typeKeys.map((k) => (
            <span key={k} className="legend-item">
              <span className="legend-swatch" style={{ background: typeColor(def, k) }} />
              {findType(def, k)?.pluralLabel}
            </span>
          ))}
        </span>
        {undated > 0 && <span className="muted small">{plural(undated, 'élément sans date non affiché', 'éléments sans date non affichés')}</span>}
      </div>
      {viewEmptied && <ViewHidesAll text={VIEW_EMPTY_DATED} condition={filter.barProps.condition} />}
      {filter.active && !viewEmptied && viewItems.length > 0 && placed === 0 && (
        <p className="muted small" role="status" data-testid="view-filter-empty">
          {FILTER_EMPTY_CALENDAR}
        </p>
      )}
      {/* Cadre défilant (UI-12) : la grille garde ~80 px par jour plutôt que d'écraser le texte ; la barre
          d'outils au-dessus ne défile pas avec. Focalisable (D-336, RGAA 7.3) : en fenêtre étroite, le défilement se fait aussi
          au clavier quand aucune case n'a de contrôle. */}
      {mode === 'list' ? (
        <CalendarList days={listDays} later={{ title: laterTitle(title), entries: endingAfter(monthKey, long) }} def={def} late={late} blocked={blocked} today={today} onOpen={ctx.openItem} />
      ) : (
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
            <tr>{week.days.map((iso) => dayCell(iso, Number(iso.slice(8, 10)), false, MAX_PER_DAY_WEEK, weekLanes(week.days, long, LANES_WEEK), week.days[0]!))}</tr>
          ) : (
            weeks.map((weekCells, w) => {
              const isos = weekCells.map(toIsoDate);
              const lanes = weekLanes(isos, long, LANES);
              return <tr key={w}>{weekCells.map((day, k) => dayCell(isos[k]!, day.getDate(), day.getMonth() !== month.m, MAX_PER_DAY, lanes, isos[0]!))}</tr>;
            })
          )}
        </tbody>
      </table>
      </div>
      )}
      {openDay !== null && (
        <CalendarDayDialog
          iso={openDay}
          items={[...(byDate.get(openDay) ?? []), ...long.filter((e) => e.start <= openDay && openDay < e.end).map((e) => e.item)]}
          def={def}
          late={late}
          blocked={blocked}
          onClose={closeDialog}
          onOpenItem={(id) => {
            setPendingItem(id);
            setOpenDay(null);
          }}
        />
      )}
      {daysUnread && <p className="muted small">{DAYS_UNREAD}</p>}
      <span className="muted small" role="status" data-testid="calendar-fixed-note">
        {fixedNote}
      </span>
      {move.bar}
    </div>
  );
}
