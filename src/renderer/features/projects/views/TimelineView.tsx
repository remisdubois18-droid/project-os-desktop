/** Vue Planning (frise) : période de chaque objet selon les rôles start/due/date de la méthode. */
import { useMemo } from 'react';
import type { ViewDef } from '../../../../core/contracts/method';
import { addDays, dayNumber, formatDateFr, fromDayNumber, toIsoDate } from '../../../../core/domain/dates';
import { stateCategory } from '../../../../core/domain/method-model';
import { OverdueTag, overdueIds } from '../../../components/overdue';
import type { ProjectContext, ViewExportScope } from '../../types';
import { isCopy } from '../copy-text';
import { dateOf, refNumber } from './common';
import { ArchiveMention } from './KanbanArchivePanel';
import { ExportScopePublisher } from './export-scope-publisher';
import { KanbanFilterBar } from './KanbanFilterBar';
import { FILTER_EMPTY_PLANNING } from './kanban-filter-messages';
import { useViewFilter } from './use-shared-filter';

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export function TimelineView({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const copy = isCopy(ctx.project);
  const today = toIsoDate(new Date());
  // Retard : règle du noyau (R1).
  const late = overdueIds(def, ctx.items, today);
  const viewItems = ctx.items.filter((i) => view.typeKeys.includes(i.typeKey));
  // Filtre commun des vues (TL3) : une ligne masquée n'est pas rendue ; « Non planifiés » ne liste que les éléments gardés.
  const filter = useViewFilter(ctx, view.typeKeys, viewItems);
  const items = [...filter.kept].sort((a, b) => refNumber(a.ref) - refNumber(b.ref));

  // Ce que l'export peut offrir (TL3C) : tout ce que le filtre retient est affiché (lignes datées et « Non planifiés »).
  const exportScope = useMemo<ViewExportScope>(
    () => ({ total: viewItems.length, shownIds: filter.kept.map((i) => i.id), filterActive: filter.active, archived: filter.archived }),
    [viewItems.length, filter.kept, filter.active, filter.archived],
  );

  const rows = useMemo(
    () =>
      items.map((i) => {
        const start = dateOf(def, i, 'start', 'date', 'due');
        const end = dateOf(def, i, 'due', 'date', 'start');
        if (!start || !end) return { item: i, start: null, end: null };
        return start <= end ? { item: i, start, end } : { item: i, start: end, end: start };
      }),
    [items, def],
  );
  const planned = rows.filter((r): r is { item: (typeof items)[number]; start: string; end: string } => !!r.start && !!r.end);
  const unplanned = rows.filter((r) => !r.start);

  const first = planned.reduce((m, r) => (r.start < m ? r.start : m), today);
  const last = planned.reduce((m, r) => (r.end > m ? r.end : m), today);
  const from = dayNumber(addDays(first, -3));
  const to = Math.max(dayNumber(addDays(last, 7)), from + 34);
  const days = to - from + 1;
  const dayWidth = days <= 120 ? 26 : days <= 365 ? 10 : 4;
  const width = days * dayWidth;

  const months: { label: string; left: number; width: number }[] = [];
  for (let d = from; d <= to; d++) {
    const iso = fromDayNumber(d);
    const label = `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
    const lastMonth = months[months.length - 1];
    if (lastMonth && lastMonth.label === label) lastMonth.width += dayWidth;
    else months.push({ label, left: (d - from) * dayWidth, width: dayWidth });
  }

  return (
    <div className="view timeline" data-view={view.key} data-filter-frame="" {...filter.frameProps}>
      <ExportScopePublisher projectId={ctx.project.id} viewKey={view.key} scope={exportScope} />
      <KanbanFilterBar {...filter.barProps} />
      <ArchiveMention count={filter.archived} withExport={true} exportRule="choice" />
      {planned.length === 0 &&
        (filter.active && viewItems.length > 0 && unplanned.length === 0 ? (
          <p className="muted" role="status" data-testid="view-filter-empty">
            {FILTER_EMPTY_PLANNING}
          </p>
        ) : copy ? (
          <p className="muted">Aucun élément daté dans votre périmètre.</p>
        ) : (
          <p className="muted">Aucun élément daté. Renseignez un début ou une échéance pour l’afficher au planning.</p>
        ))}
      <div className="timeline-scroll" role="region" aria-label="Planning" tabIndex={0}>
        <div className="timeline-grid" style={{ width: width + 260 }}>
          <div className="timeline-header">
            <div className="timeline-label-col" />
            <div className="timeline-scale" style={{ width }}>
              {months.map((m) => (
                <div key={m.label + m.left} className="timeline-month" style={{ left: m.left, width: m.width }}>
                  {m.label}
                </div>
              ))}
              {dayWidth >= 20 &&
                Array.from({ length: days }, (_, k) => {
                  const iso = fromDayNumber(from + k);
                  const dow = new Date(`${iso}T12:00:00`).getDay();
                  return (
                    <div key={iso} className={`timeline-day ${dow === 0 || dow === 6 ? 'weekend' : ''}`} style={{ left: k * dayWidth, width: dayWidth }}>
                      {Number(iso.slice(8, 10))}
                    </div>
                  );
                })}
            </div>
          </div>
          <div className="timeline-body">
            <div className="timeline-today" style={{ left: 260 + (dayNumber(today) - from) * dayWidth + dayWidth / 2 }} aria-hidden="true" />
            {planned.map(({ item, start, end }) => {
              const left = (dayNumber(start) - from) * dayWidth;
              const w = (dayNumber(end) - dayNumber(start) + 1) * dayWidth;
              const cat = stateCategory(def, item.typeKey, item.state) ?? 'todo';
              return (
                <div key={item.id} className="timeline-row" data-item-ref={item.ref}>
                  <div className="timeline-label-col">
                    {/* Marque avant le titre : jamais coupée par l'ellipse (MC69-U-3). */}
                    {late.has(item.id) && <OverdueTag compact />}
                    <button type="button" className="link-button" onClick={() => ctx.openItem(item.id)}>
                      <span className="ref">{item.ref}</span> {item.title}
                    </button>
                  </div>
                  <div className="timeline-track" style={{ width }}>
                    <button
                      type="button"
                      className={`timeline-bar cat-${cat}${late.has(item.id) ? ' is-overdue' : ''}`}
                      style={{ left, width: Math.max(w, 8) }}
                      title={`${item.ref} — ${item.title} : ${formatDateFr(start)} → ${formatDateFr(end)}`}
                      aria-label={`${item.ref} ${item.title}, du ${formatDateFr(start)} au ${formatDateFr(end)}${late.has(item.id) ? ', en retard' : ''}`}
                      onClick={() => ctx.openItem(item.id)}
                    >
                      {w > 60 ? item.title : ''}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {unplanned.length > 0 && (
        <section className="unplanned">
          <h3>Non planifiés ({unplanned.length})</h3>
          <ul>
            {unplanned.map(({ item }) => (
              <li key={item.id}>
                <button type="button" className="link-button" onClick={() => ctx.openItem(item.id)}>
                  <span className="ref">{item.ref}</span> {item.title}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
