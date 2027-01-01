/**
 * Vue Calendrier : objets placés à leur date (`calendarPlace`), par mois ou par semaine (T8). Un jour de repère (date ISO,
 * gardé en session par `view-display-memory.ts`) donne le mois ou la semaine affichés ; « +N autres » ouvre la liste du jour.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { ViewDef } from '../../../../core/contracts/method';
import { endingAfter } from '../../../../core/domain/calendar-spans';
import { dayLongName } from '../../../../core/domain/calendar-weeks';
import { dayMark, type DayMark } from '../../../../core/domain/day-marks';
import { toIsoDate } from '../../../../core/domain/dates';
import { leafPauses } from '../../../../core/domain/task-pauses';
import { shownSpans, spanTypeKeys } from '../../../../core/domain/wbs-rollup';
import { calendarFor } from '../../../../core/domain/workcal-resolve';
import { assigneeOf } from '../../../../core/reminders/compute';
import { DAYS_UNREAD, useProjectCalendars } from './use-project-calendars';
import { findType } from '../../../../core/domain/method-model';
import { useMeetingHours } from '../../../api/meeting-hours';
import { blockedWords, overdueIds } from '../../../components/overdue';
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
import { shownDateKey } from '../calendar-move/calendar-move-plan';
import { useCalendarMove } from '../calendar-move/use-calendar-move';
import { PARENT_FIXED } from '../gantt/gantt-messages';
import { CalendarDayDialog, useDayDialogFocus } from './CalendarDayDialog';
import { CalendarArrows, CalendarGrid, CalendarModes, CalendarTitle, entriesOfDay, inDayOrder, listDays, pausedOfDay, placeEntry, shownMonth } from './CalendarGrid';
import { addFields, addTypes, addedText, oneDay, placesFor, type AddDays, type AddPlace } from './calendar-add';
import { NO_RANGE_TYPE, START_FIXED, addName, laterTitle } from './calendar-messages';
import { CALENDAR_DEFAULT, useDisplay, type CalendarDisplay } from './view-display-memory';
import { CalendarList, DayAdd } from './CalendarParts';

export function CalendarView({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const now = new Date();
  const today = toIsoDate(now);
  // Jour de repère, mode : gardés pour la session et pour ce projet (jamais écrits) ; `anchor` nul = le jour courant.
  const [display, setDisplay] = useDisplay<CalendarDisplay>('calendar', ctx.project.id, view.key, CALENDAR_DEFAULT);
  const mode = display.mode;
  const anchor = display.anchor ?? today;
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
  const spans = useMemo(() => shownSpans(def, ctx.items, spanTypeKeys(def, view)), [def, ctx.items, view]);
  // Filtre commun des vues (TL3) : un élément masqué n'est pas placé ; le compte « sans date » ne compte que les éléments gardés.
  const filter = useViewFilter(ctx, view, viewItems);
  const { hours } = useMeetingHours(ctx.project.id, view.typeKeys.some((k) => findType(def, k)?.traits.includes('meeting')));
  const pausesOf = useMemo(() => {
    const keys = spanTypeKeys(def, view);
    return leafPauses(ctx.items.filter((i) => keys.includes(i.typeKey)));
  }, [def, ctx.items, view]);
  const entries = useMemo(() => inDayOrder(filter.kept.flatMap((i) => placeEntry(def, i, spans, pausesOf(i.id)) ?? []), hours), [filter.kept, def, spans, pausesOf, hours]);
  const undated = filter.kept.length - entries.length;
  const shown = shownMonth(anchor);

  // Jours non travaillés, fériés et absences des responsables du projet (D-557) ; non lus : le calendrier reste comme avant.
  const people = useMemo(() => new Set(viewItems.map((i) => assigneeOf(def, i)).filter((n): n is string => !!n)), [viewItems, def]);
  const { calendars: days, failed: daysUnread } = useProjectCalendars(ctx.project.id);
  const team = useMemo(() => (days ? calendarFor(null, days) : null), [days]);
  const markOf = (iso: string): DayMark | undefined => (days && team ? dayMark(iso, team, days, people) : undefined);
  const colorOf = (i: Item): string => typeColor(def, i.typeKey);
  /** Jours de l'ajout en cours : un seul (bouton « + »), ou ceux que la souris a parcourus (D-1387). */
  const [adding, setAdding] = useState<AddDays | null>(null);
  /** Types que la case peut créer : ceux de la vue qui ont une date ; les actions d'abord. */
  const places = useMemo<AddPlace[]>(() => [{ id: ctx.project.id, name: ctx.project.name, def, typeKeys: addTypes(def, view.typeKeys, (k) => hasItemRight(ctx.project, def, k)) }], [view.typeKeys, def, ctx.project]);
  const canAdd = move.can && placesFor(places, oneDay(today)).length > 0;
  const addItem = async (days: AddDays, typeKey: string, title: string): Promise<string | null> => {
    const r = await move.create({ projectId: ctx.project.id, typeKey, title, fields: { ...viewStartFields(ctx, view, typeKey), ...addFields(def, typeKey, days) } });
    if (!r.ok) return r.why;
    move.tell(addedText(r.value.item.ref, days), r.value.undo);
    return null;
  };

  // Pastille dont la date ne se change pas ici : la phrase est dite à part, l'annulation du geste d'avant reste offerte (comme dans le Gantt).
  const [fixedNote, setFixedNote] = useState('');
  useEffect(() => setFixedNote(''), [ctx.items]);
  const pickDays = (days: { start: string; end: string }, at: string) => {
    const offered = placesFor(places, days).length > 0;
    setFixedNote(offered ? '' : NO_RANGE_TYPE);
    setAdding(offered ? { ...days, at } : null);
  };
  const fixedWhy = (i: Item): string | null => (!move.canMove(i) ? null : spans.parentIds.has(i.id) ? PARENT_FIXED : shownDateKey(def, i) === null ? START_FIXED : null);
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
  const placed = entries.length;
  // Ce que l'export peut offrir (TL3C, P2) : « affiché » = ce que le filtre retient, quel que soit le mois visible et le nombre de pastilles
  // par jour, éléments sans date compris (ils sont dans le fichier) ; « tout » = les éléments des types de la vue, archivés compris.
  const { legend, byId } = filter.colors;
  const exportScope = useMemo<ViewExportScope>(
    () => ({ total: viewItems.length, shownIds: filter.kept.map((i) => i.id), filterActive: filter.narrowed, byView: filter.byView, archived: filter.archived, undated, colors: { legend, byId } }),
    [viewItems, filter.kept, filter.narrowed, filter.byView, filter.archived, undated, legend, byId],
  );
  /** Bouton « + » d'une case et sa saisie. */
  const addIn = (iso: string) => ({
    button: canAdd && (
      <button type="button" className="calendar-add" tabIndex={iso === today ? 0 : -1} aria-label={addName(dayLongName(iso))} title={addName(dayLongName(iso))} onClick={() => setAdding(oneDay(iso))}>
        +
      </button>
    ),
    form: adding?.at === iso && <DayAdd key={`${adding.start} ${adding.end}`} days={adding} places={placesFor(places, adding)} onAdd={(_, k, t) => addItem(adding, k, t)} onClose={() => setAdding(null)} />,
  });

  return (
    <div className="view calendar" data-view={view.key} data-filter-frame="" {...filter.frameProps}>
      <ExportScopePublisher projectId={ctx.project.id} viewKey={view.key} scope={exportScope} />
      <KanbanFilterBar {...filter.barProps} colors={filter.colors} />
      <ArchiveMention count={filter.archived} withExport={true} exportRule="choice" />
      <div className="view-toolbar">
        <CalendarArrows display={display} today={today} onDisplay={setDisplay} />
        <CalendarModes display={display} onDisplay={setDisplay} current={modeButton} />
        <CalendarTitle display={display} today={today} />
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
      {mode === 'list' ? (
        <CalendarList later={{ title: laterTitle(shown.name), entries: endingAfter(shown.key, entries.filter((e) => e.start < e.end)) }} days={listDays(entries, anchor).map((d) => ({ ...d, mark: markOf(d.iso) }))} defOf={() => def} colorOf={colorOf} tintOf={filter.colors.of} late={late} blocked={blocked} hours={hours} today={today} onOpen={(i) => ctx.openItem(i.id)} />
      ) : (
        <CalendarGrid
          mode={mode}
          anchor={anchor}
          today={today}
          entries={entries}
          defOf={() => def}
          late={late}
          blocked={blocked}
          markOf={markOf}
          move={move}
          fixed={{ why: fixedWhy, say: setFixedNote }}
          colorOf={colorOf}
          tintOf={filter.colors.of}
          hours={hours}
          add={addIn}
          onRange={canAdd ? pickDays : undefined}
          picked={adding}
          onOpen={(i) => ctx.openItem(i.id)}
          onMore={setOpenDay}
        />
      )}
      {openDay !== null && (
        <CalendarDayDialog
          iso={openDay}
          items={entriesOfDay(entries, openDay).map((e) => e.item)}
          defOf={() => def}
          colorOf={colorOf}
          late={late}
          blocked={blocked}
          hours={hours}
          paused={pausedOfDay(entries, openDay)}
          onClose={closeDialog}
          onOpenItem={(i) => {
            setPendingItem(i.id);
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
