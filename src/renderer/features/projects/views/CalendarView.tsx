/**
 * Vue Calendrier : objets placés à leur date (rôle date, sinon échéance), par mois ou par semaine (T8). Un jour de repère (date ISO,
 * gardé en session par `view-display-memory.ts`) donne le mois ou la semaine affichés ; « +N autres » ouvre la liste du jour.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { ViewDef } from '../../../../core/contracts/method';
import { dayLongName } from '../../../../core/domain/calendar-weeks';
import { dayMark, type DayMark } from '../../../../core/domain/day-marks';
import { toIsoDate } from '../../../../core/domain/dates';
import { calendarFor } from '../../../../core/domain/workcal-resolve';
import { assigneeOf } from '../../../../core/reminders/compute';
import { DAYS_UNREAD, useProjectCalendars } from './use-project-calendars';
import { findType } from '../../../../core/domain/method-model';
import { useMeetingHours } from '../../../api/meeting-hours';
import { blockedWords, overdueIds } from '../../../components/overdue';
import { plural } from '../../../components/text';
import { hasItemRight } from '../../../../core/domain/project-writable';
import type { ProjectContext, ViewExportScope } from '../../types';
import { dateOf, typeColor } from './common';
import { ArchiveMention } from './KanbanArchivePanel';
import { ExportScopePublisher } from './export-scope-publisher';
import { KanbanFilterBar } from './KanbanFilterBar';
import { ViewHidesAll } from './FilterHidesAll';
import { viewStartFields } from './use-view-condition';
import { FILTER_EMPTY_CALENDAR, VIEW_EMPTY_DATED } from './kanban-filter-messages';
import { useViewFilter } from './use-shared-filter';
import { useCalendarMove } from '../calendar-move/use-calendar-move';
import { CalendarDayDialog, useDayDialogFocus } from './CalendarDayDialog';
import { CalendarArrows, CalendarGrid, CalendarModes, CalendarTitle, entriesOfDay, inDayOrder, listDays, placeEntry } from './CalendarGrid';
import { addName, announceAdded } from './calendar-messages';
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
  // Filtre commun des vues (TL3) : un élément masqué n'est pas placé ; le compte « sans date » ne compte que les éléments gardés.
  const filter = useViewFilter(ctx, view, viewItems);
  const { hours } = useMeetingHours(ctx.project.id, view.typeKeys.some((k) => findType(def, k)?.traits.includes('meeting')));
  const entries = useMemo(() => inDayOrder(filter.kept.flatMap((i) => placeEntry(def, i) ?? []), hours), [filter.kept, def, hours]);
  const undated = filter.kept.length - entries.length;

  // Jours non travaillés, fériés et absences des responsables du projet (D-557) ; non lus : le calendrier reste comme avant.
  const people = useMemo(() => new Set(viewItems.map((i) => assigneeOf(def, i)).filter((n): n is string => !!n)), [viewItems, def]);
  const { calendars: days, failed: daysUnread } = useProjectCalendars(ctx.project.id);
  const team = useMemo(() => (days ? calendarFor(null, days) : null), [days]);
  const markOf = (iso: string): DayMark | undefined => (days && team ? dayMark(iso, team, days, people) : undefined);
  const colorOf = (i: Item): string => typeColor(def, i.typeKey);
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
  const viewEmptied = filter.viewEmpties((i) => !!dateOf(def, i, 'date', 'due'));
  const placed = entries.length;
  // Ce que l'export peut offrir (TL3C, P2) : « affiché » = ce que le filtre retient, quel que soit le mois visible et le nombre de pastilles
  // par jour, éléments sans date compris (ils sont dans le fichier) ; « tout » = les éléments des types de la vue, archivés compris.
  const exportScope = useMemo<ViewExportScope>(
    () => ({ total: viewItems.length, shownIds: filter.kept.map((i) => i.id), filterActive: filter.narrowed, byView: filter.byView, archived: filter.archived, undated }),
    [viewItems, filter.kept, filter.narrowed, filter.byView, filter.archived, undated],
  );
  /** Bouton « + » d'une case et sa saisie. */
  const addIn = (iso: string) => ({
    button: move.can && addTypes.length > 0 && (
      <button type="button" className="calendar-add" tabIndex={iso === today ? 0 : -1} aria-label={addName(dayLongName(iso))} title={addName(dayLongName(iso))} onClick={() => setAddDay(iso)}>
        +
      </button>
    ),
    form: addDay === iso && <DayAdd iso={iso} def={def} typeKeys={addTypes} onAdd={(k, t) => addItem(iso, k, t)} onClose={() => setAddDay(null)} />,
  });

  return (
    <div className="view calendar" data-view={view.key} data-filter-frame="" {...filter.frameProps}>
      <ExportScopePublisher projectId={ctx.project.id} viewKey={view.key} scope={exportScope} />
      <KanbanFilterBar {...filter.barProps} />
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
        <CalendarList days={listDays(entries, anchor).map((d) => ({ ...d, mark: markOf(d.iso) }))} defOf={() => def} colorOf={colorOf} late={late} blocked={blocked} hours={hours} today={today} onOpen={(i) => ctx.openItem(i.id)} />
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
          colorOf={colorOf}
          hours={hours}
          add={addIn}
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
          onClose={closeDialog}
          onOpenItem={(i) => {
            setPendingItem(i.id);
            setOpenDay(null);
          }}
        />
      )}
      {daysUnread && <p className="muted small">{DAYS_UNREAD}</p>}
      {move.bar}
    </div>
  );
}
