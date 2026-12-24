/**
 * Vue Calendrier : objets placés à leur date (rôle date, sinon échéance), par mois ou par semaine (T8). Un jour de repère (date ISO,
 * gardé en session par `view-display-memory.ts`) donne le mois ou la semaine affichés ; « +N autres » ouvre la liste du jour.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { ViewDef } from '../../../../core/contracts/method';
import { dayLongName, monthOf, shiftMonths, shiftWeeks, weekOf, weekTitle } from '../../../../core/domain/calendar-weeks';
import { toIsoDate } from '../../../../core/domain/dates';
import { findType, stateCategory } from '../../../../core/domain/method-model';
import { Button } from '../../../components/ui';
import { Sign } from '../../../components/icons';
import { LateWords, blockedWords, overdueIds } from '../../../components/overdue';
import { plural } from '../../../components/text';
import type { ProjectContext, ViewExportScope } from '../../types';
import { dateOf, typeColor } from './common';
import { ArchiveMention } from './KanbanArchivePanel';
import { ExportScopePublisher } from './export-scope-publisher';
import { KanbanFilterBar } from './KanbanFilterBar';
import { ViewHidesAll } from './FilterHidesAll';
import { FILTER_EMPTY_CALENDAR, VIEW_EMPTY_DATED } from './kanban-filter-messages';
import { useViewFilter } from './use-shared-filter';
import { MilestoneWord } from '../milestones/MilestoneWord';
import { useCalendarMove } from '../calendar-move/use-calendar-move';
import { CalendarDayDialog, useDayDialogFocus } from './CalendarDayDialog';
import {
  DAY_NAMES, MODE_GROUP, MODE_MONTH, MODE_WEEK, NEXT_MONTH, NEXT_WEEK, PREVIOUS_MONTH, PREVIOUS_WEEK, TODAY_BUTTON, moreName, moreText, weekHeader,
} from './calendar-messages';
import { CALENDAR_DEFAULT, useDisplay, type CalendarDisplay } from './view-display-memory';
import './calendar-week.css';

const MONTH_NAMES = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MAX_PER_DAY = 4;
/** Plafond de pastilles par jour dans la semaine (la ligne est plus haute : mesuré à 1280×813 px). */
const MAX_PER_DAY_WEEK = 10;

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
  const move = useCalendarMove(ctx);

  const viewItems = useMemo(() => ctx.items.filter((x) => view.typeKeys.includes(x.typeKey)), [ctx.items, view.typeKeys]);
  // Filtre commun des vues (TL3) : un élément masqué n'est pas placé ; le compte « sans date » ne compte que les éléments gardés.
  const filter = useViewFilter(ctx, view, viewItems);
  const { byDate, undated } = useMemo(() => {
    const map = new Map<string, Item[]>();
    let none = 0;
    for (const i of filter.kept) {
      const d = dateOf(def, i, 'date', 'due');
      if (!d) {
        none++;
        continue;
      }
      map.set(d, [...(map.get(d) ?? []), i]);
    }
    return { byDate: map, undated: none };
  }, [filter.kept, def]);

  const week = weekOf(anchor);
  const first = new Date(month.y, month.m, 1);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(month.y, month.m, 1 - offset);
  const cells = Array.from({ length: 42 }, (_, k) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + k));
  const weeks = [0, 1, 2, 3, 4, 5].map((w) => cells.slice(w * 7, w * 7 + 7)).filter((w, idx) => idx < 5 || w[0]!.getMonth() === month.m);
  const shift = (delta: number) => setDisplay({ mode, anchor: mode === 'week' ? shiftWeeks(anchor, delta) : shiftMonths(anchor, delta) });
  const title = mode === 'week' ? weekTitle(anchor) : `${MONTH_NAMES[month.m]} ${month.y}`;
  const setMode = (next: CalendarDisplay['mode']) => setDisplay({ mode: next, anchor: display.anchor });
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
  const placed = filter.kept.length - undated;
  // Ce que l'export peut offrir (TL3C, P2) : « affiché » = ce que le filtre retient, quel que soit le mois visible et le nombre de pastilles
  // par jour, éléments sans date compris (ils sont dans le fichier) ; « tout » = les éléments des types de la vue, archivés compris.
  const exportScope = useMemo<ViewExportScope>(
    () => ({ total: viewItems.length, shownIds: filter.kept.map((i) => i.id), filterActive: filter.narrowed, byView: filter.byView, archived: filter.archived, undated }),
    [viewItems, filter.kept, filter.narrowed, filter.byView, filter.archived, undated],
  );
  const dayCell = (iso: string, dayOfMonth: number, outside: boolean, cap: number) => {
    const list = byDate.get(iso) ?? [];
    return (
      <td key={iso} className={`${outside ? 'outside' : ''} ${iso === today ? 'today' : ''}`} data-date={iso} {...move.cellProps(iso)}>
        <div className="calendar-day-number">{dayOfMonth}</div>
        <ul className="calendar-items">
          {list.slice(0, cap).map((i) => {
            const cat = stateCategory(def, i.typeKey, i.state);
            return (
              <li key={i.id} data-item-ref={i.ref}>
                <button
                  type="button"
                  className={`calendar-chip ${cat === 'done' || cat === 'cancelled' ? 'closed' : ''}${late.has(i.id) ? ' is-overdue' : ''}${blocked.has(i.id) ? ' is-blocked' : ''}`}
                  style={{ borderLeftColor: typeColor(def, i.typeKey) }}
                  onClick={() => ctx.openItem(i.id)}
                  {...move.chipProps(i)}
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
                </button>
              </li>
            );
          })}
          {list.length > cap && (
            <li className="small muted">
              {/* Le texte visible reste « +N autres » ; le nom accessible y ajoute le jour. Ouvre la liste complète du jour. */}
              <button type="button" className="calendar-more" aria-label={moreName(list.length - cap, dayLongName(iso))} onClick={() => setOpenDay(iso)}>
                {moreText(list.length - cap)}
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
            <tr>{week.days.map((iso) => dayCell(iso, Number(iso.slice(8, 10)), false, MAX_PER_DAY_WEEK))}</tr>
          ) : (
            weeks.map((weekCells, w) => (
              <tr key={w}>
                {weekCells.map((day) => dayCell(toIsoDate(day), day.getDate(), day.getMonth() !== month.m, MAX_PER_DAY))}
              </tr>
            ))
          )}
        </tbody>
      </table>
      </div>
      {openDay !== null && (
        <CalendarDayDialog
          iso={openDay}
          items={byDate.get(openDay) ?? []}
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
      {move.bar}
    </div>
  );
}
