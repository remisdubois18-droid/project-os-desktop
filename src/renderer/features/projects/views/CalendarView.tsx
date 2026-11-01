/** Vue Calendrier mensuel : objets placés à leur date (rôle date, sinon échéance). */
import { useMemo, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { ViewDef } from '../../../../core/contracts/method';
import { toIsoDate } from '../../../../core/domain/dates';
import { findType, stateCategory } from '../../../../core/domain/method-model';
import { Button } from '../../../components/ui';
import { overdueIds } from '../../../components/overdue';
import { plural } from '../../../components/text';
import type { ProjectContext, ViewExportScope } from '../../types';
import { dateOf, typeColor } from './common';
import { ArchiveMention } from './KanbanArchivePanel';
import { ExportScopePublisher } from './export-scope-publisher';
import { KanbanFilterBar } from './KanbanFilterBar';
import { FILTER_EMPTY_CALENDAR } from './kanban-filter-messages';
import { useViewFilter } from './use-shared-filter';

const MONTH_NAMES = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DAY_NAMES = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
const MAX_PER_DAY = 4;

export function CalendarView({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const now = new Date();
  const [month, setMonth] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const today = toIsoDate(now);
  // Retard : règle du noyau (R1).
  const late = useMemo(() => overdueIds(def, ctx.items, today), [def, ctx.items, today]);

  const viewItems = useMemo(() => ctx.items.filter((x) => view.typeKeys.includes(x.typeKey)), [ctx.items, view.typeKeys]);
  // Filtre commun des vues (TL3) : un élément masqué n'est pas placé ; le compte « sans date » ne compte que les éléments gardés.
  const filter = useViewFilter(ctx, view.typeKeys, viewItems);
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

  const first = new Date(month.y, month.m, 1);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(month.y, month.m, 1 - offset);
  const cells = Array.from({ length: 42 }, (_, k) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + k));
  const weeks = [0, 1, 2, 3, 4, 5].map((w) => cells.slice(w * 7, w * 7 + 7)).filter((w, idx) => idx < 5 || w[0]!.getMonth() === month.m);
  const shift = (delta: number) => setMonth(({ y, m }) => ({ y: m + delta < 0 ? y - 1 : m + delta > 11 ? y + 1 : y, m: (m + delta + 12) % 12 }));

  const placed = filter.kept.length - undated;
  // Ce que l'export peut offrir (TL3C, P2) : « affiché » = ce que le filtre retient, quel que soit le mois visible et le nombre de pastilles
  // par jour, éléments sans date compris (ils sont dans le fichier) ; « tout » = les éléments des types de la vue, archivés compris.
  const exportScope = useMemo<ViewExportScope>(
    () => ({ total: viewItems.length, shownIds: filter.kept.map((i) => i.id), filterActive: filter.active, archived: filter.archived, undated }),
    [viewItems, filter.kept, filter.active, filter.archived, undated],
  );
  return (
    <div className="view calendar" data-view={view.key} data-filter-frame="" {...filter.frameProps}>
      <ExportScopePublisher projectId={ctx.project.id} viewKey={view.key} scope={exportScope} />
      <KanbanFilterBar {...filter.barProps} />
      <ArchiveMention count={filter.archived} withExport={true} exportRule="choice" />
      <div className="view-toolbar">
        <Button size="sm" onClick={() => shift(-1)} aria-label="Mois précédent">
          ‹
        </Button>
        <Button size="sm" onClick={() => setMonth({ y: now.getFullYear(), m: now.getMonth() })}>
          Aujourd’hui
        </Button>
        <Button size="sm" onClick={() => shift(1)} aria-label="Mois suivant">
          ›
        </Button>
        <h2 className="calendar-title" aria-live="polite">
          {MONTH_NAMES[month.m]} {month.y}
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
      {filter.active && viewItems.length > 0 && placed === 0 && (
        <p className="muted small" role="status" data-testid="view-filter-empty">
          {FILTER_EMPTY_CALENDAR}
        </p>
      )}
      {/* Cadre défilant (UI-12) : la grille garde ~80 px par jour plutôt que d'écraser le texte ; la barre
          d'outils au-dessus ne défile pas avec. */}
      <div className="calendar-wrap">
      <table className="calendar-grid">
        <thead>
          <tr>
            {DAY_NAMES.map((d) => (
              <th key={d} scope="col">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, w) => (
            <tr key={w}>
              {week.map((day) => {
                const iso = toIsoDate(day);
                const list = byDate.get(iso) ?? [];
                const outside = day.getMonth() !== month.m;
                return (
                  <td key={iso} className={`${outside ? 'outside' : ''} ${iso === today ? 'today' : ''}`} data-date={iso}>
                    <div className="calendar-day-number">{day.getDate()}</div>
                    <ul className="calendar-items">
                      {list.slice(0, MAX_PER_DAY).map((i) => {
                        const cat = stateCategory(def, i.typeKey, i.state);
                        return (
                          <li key={i.id} data-item-ref={i.ref}>
                            <button
                              type="button"
                              className={`calendar-chip ${cat === 'done' || cat === 'cancelled' ? 'closed' : ''}${late.has(i.id) ? ' is-overdue' : ''}`}
                              style={{ borderLeftColor: typeColor(def, i.typeKey) }}
                              onClick={() => ctx.openItem(i.id)}
                              title={`${i.ref} — ${i.title}${late.has(i.id) ? ' (en retard)' : ''}`}
                            >
                              {/* Marque avant le titre : jamais coupée par l'ellipse (MC69-U-3). */}
                              {late.has(i.id) && <span className="overdue-word" data-overdue="true">En retard </span>}
                              <span className="ref">{i.ref}</span> {i.title}
                            </button>
                          </li>
                        );
                      })}
                      {list.length > MAX_PER_DAY && <li className="small muted">+{plural(list.length - MAX_PER_DAY, 'autre', 'autres')}</li>}
                    </ul>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
