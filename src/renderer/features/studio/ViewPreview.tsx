/**
 * La vue, pendant qu'on la règle (D-912) : dix lignes d'exemple passent par les règles du projet (condition, période, tri, regroupement). Dans
 * une liste, on glisse les en-têtes pour ranger les colonnes et on y dépose une colonne de plus ; on clique sur une colonne pour trier.
 */
import { Fragment } from 'react';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../core/contracts/method';
import { dueKeyOf, startKeyOf } from '../../../core/domain/automation-dates';
import { addDays, dayNumber, toIsoDate } from '../../../core/domain/dates';
import { availableColumns, groupList } from '../../../core/domain/list-display';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { isRollupColumn } from '../../../core/domain/rollups';
import { isModuleColumn } from '../../../core/domain/view-columns';
import { scopeWords, startGroup, startOptions, startSorts, viewShows, viewStates } from '../../../core/domain/view-start';
import { viewCellText, viewColumn, viewColumnKeys, viewRows } from '../../../core/domain/view-table';
import { moveTo } from '../../../core/ui/drag-order';
import { exampleItems } from '../../../core/studio/view-example';
import { formatDate } from '../../components/dates';
import { Sign } from '../../components/icons';
import { useSortDrag, type SortItem } from '../../components/sort/use-sort-drag';
import { plural } from '../../components/text';
import { VIEW_KIND_LABELS } from './labels';
import './studio-souris.css';

/** Une colonne calculée par un module se lit dans un vrai projet : l'exemple le montre par un signe. */
const cell = (def: MethodDefinition, item: Item, key: string): string => viewCellText(def, item, key, null) || (isModuleColumn(key) || isRollupColumn(key) ? '…' : '');

function ListPreview({ def, view, rows, today, onChange }: { def: MethodDefinition; view: ViewDef; rows: Item[]; today: string; onChange: (view: ViewDef) => void }) {
  const columns = viewColumnKeys(def, view);
  const addable = availableColumns(def, view).filter((c) => !columns.includes(c));
  const labelOf = (key: string) => viewColumn(def, view, key).label;
  const place = (key: string, index: number): string => {
    const others = columns.filter((c) => c !== key);
    const next = moveTo([...others, key], others.length, index);
    if (next.join('\n') !== columns.join('\n')) onChange({ ...view, columns: next });
    return `Colonne « ${labelOf(key)} » : place ${next.indexOf(key) + 1} sur ${next.length}.`;
  };
  const sort = useSortDrag({
    onDrop: (item, { index }) => place(item.id, index),
    onStep: (item, delta) => {
      const to = columns.indexOf(item.id) + delta;
      return to < 0 || to >= columns.length ? undefined : place(item.id, to);
    },
  });
  const item = (key: string): SortItem => ({ id: key, kind: 'column', label: labelOf(key) });
  const { sort: by } = view;
  const sortable = startSorts(def, view);
  /** Un clic trie, un deuxième inverse, un troisième rend l'ordre des références. */
  const sortBy = (key: string) => {
    const { sort: _s, ...rest } = view;
    onChange(by?.key !== key ? { ...rest, sort: { key, dir: 'asc' } } : by.dir === 'asc' ? { ...rest, sort: { key, dir: 'desc' } } : rest);
  };
  const groups = groupList({ def, view, items: rows, by: startGroup(def, view), today }) ?? [{ key: '', label: '', items: rows }];
  return (
    <div {...sort.rootProps}>
      <div className="view-preview-scroll">
        <table className="table view-preview-table" aria-label="Aperçu de la vue">
          <thead>
            <tr data-sort-side="" {...sort.zoneProps('columns', 'column')}>
              {columns.map((key) => (
                <th key={key} scope="col" aria-sort={by?.key === key ? (by.dir === 'asc' ? 'ascending' : 'descending') : undefined} {...sort.itemProps(key)} {...sort.grab(item(key))}>
                  <span className="view-preview-head">
                    {sort.grip(item(key), `Déplacer la colonne « ${labelOf(key)} »`)}
                    {sortable.includes(key) ? (
                      <button type="button" className="composer-name" data-sort-through="" title="Trier" onClick={sort.unlessDragged(() => sortBy(key))}>
                        {labelOf(key)}
                        {by?.key === key && <Sign kind={by.dir === 'asc' ? 'up' : 'down'} />}
                      </button>
                    ) : (
                      <span>{labelOf(key)}</span>
                    )}
                    <button type="button" className="view-preview-remove" aria-label={`Ôter la colonne « ${labelOf(key)} »`} disabled={columns.length === 1} onClick={() => onChange({ ...view, columns: columns.filter((c) => c !== key) })}>
                      <Sign kind="no" />
                    </button>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <Fragment key={g.key}>
                {g.label && (
                  <tr className="view-preview-group">
                    <th scope="rowgroup" colSpan={columns.length}>
                      {g.label} <span className="muted small">{g.items.length}</span>
                    </th>
                  </tr>
                )}
                {g.items.map((i) => (
                  <tr key={i.id}>
                    {columns.map((key) => (
                      <td key={key}>{cell(def, i, key)}</td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {addable.length > 0 && (
        <div className="composer-palette" role="group" aria-label="Colonnes à ajouter">
          <span className="composer-palette-title">Ajouter une colonne</span>
          {addable.map((key) => (
            <button key={key} type="button" className="composer-chip" title="Glisser dans le tableau, ou cliquer pour ajouter à la fin" {...sort.grab(item(key))} onClick={sort.unlessDragged(() => sort.say(place(key, columns.length)))}>
              {labelOf(key)}
            </button>
          ))}
        </div>
      )}
      {sort.layer}
    </div>
  );
}

function BoardPreview({ def, view, rows }: { def: MethodDefinition; view: ViewDef; rows: Item[] }) {
  // Deux types peuvent avoir les mêmes mots avec des clés à eux : le libellé fait la colonne.
  const labels = [...new Set(viewStates(def, view).map((s) => s.label))];
  const stateOf = (i: Item) => findWorkflow(def, i.typeKey)?.states.find((s) => s.key === i.state)?.label;
  const columns = labels.length > 0 ? labels.map((label) => ({ label, items: rows.filter((i) => stateOf(i) === label) })) : [{ label: 'Cartes', items: rows }];
  const by = view.groupBy;
  const lanes = by && by !== 'none' ? (groupList({ def, view, items: rows, by, today: toIsoDate(new Date()) }) ?? []).filter((g) => g.label) : [];
  const board = (items: readonly Item[]) => (
    <div className="view-preview-board">
      {columns.map((c) => (
        <div key={c.label} className="view-preview-column">
          <strong>{c.label}</strong>
          {c.items.filter((i) => items.includes(i)).map((i) => (
            <div key={i.id} className="view-preview-card">
              {i.title}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
  if (lanes.length === 0) return board(rows);
  return (
    <>
      {lanes.map((g) => (
        <div key={g.key}>
          <div className="muted small">{g.label}</div>
          {board(g.items)}
        </div>
      ))}
    </>
  );
}

const dateAt = (item: Item, key: string | null): string | null => (key && typeof item.fields[key] === 'string' ? (item.fields[key] as string) : null);

function TimelinePreview({ def, rows }: { def: MethodDefinition; rows: Item[] }) {
  const bars = rows.flatMap((item) => {
    const type = findType(def, item.typeKey);
    const end = dateAt(item, dueKeyOf(type));
    const start = dateAt(item, startKeyOf(type)) ?? end;
    return start && end ? [{ item, start: dayNumber(start), end: Math.max(dayNumber(start), dayNumber(end)), text: start === end ? formatDate(end) : `${formatDate(start)} au ${formatDate(end)}` }] : [];
  });
  if (rows.length === 0) return null;
  if (bars.length === 0) return <p className="muted small">Aucune barre : choisissez l’« Échéance » du type, dans « Identité et usages ».</p>;
  const from = Math.min(...bars.map((b) => b.start));
  const span = Math.max(...bars.map((b) => b.end)) - from + 1;
  return (
    <ul className="view-preview-bars">
      {bars.map((b) => (
        <li key={b.item.id}>
          <span>{b.item.title}</span>
          <span className="view-preview-track">
            <span className="view-preview-bar" style={{ left: `${((b.start - from) / span) * 100}%`, width: `${((b.end - b.start + 1) / span) * 100}%` }} />
          </span>
          <span className="muted small">{b.text}</span>
        </li>
      ))}
    </ul>
  );
}

function CalendarPreview({ def, rows, today }: { def: MethodDefinition; rows: Item[]; today: string }) {
  // Deux semaines entières autour d'aujourd'hui, du lundi au dimanche.
  const monday = addDays(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7));
  const days = Array.from({ length: 21 }, (_, i) => addDays(monday, i - 7));
  const on = (day: string) => rows.filter((i) => dateAt(i, dueKeyOf(findType(def, i.typeKey))) === day);
  return (
    <div className="view-preview-calendar">
      {['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'].map((d) => (
        <strong key={d} className="small">
          {d}
        </strong>
      ))}
      {days.map((day) => (
        <div key={day} data-today={day === today || undefined}>
          <span className="muted small">{Number(day.slice(8))}</span>
          {on(day).map((i) => (
            <div key={i.id} className="view-preview-card">
              {i.title}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function ViewPreview({ def, view, onChange }: { def: MethodDefinition; view: ViewDef; onChange: (view: ViewDef) => void }) {
  const today = toIsoDate(new Date());
  const all = exampleItems(def, view, today);
  const inScope = all.filter((i) => viewShows(def, view, i, today));
  const rows = viewRows(def, view, inScope, startOptions(def, view), null);
  const hidden = all.length - rows.length;
  const words = scopeWords(def, view);
  const columns = viewColumnKeys(def, view);
  return (
    <section className="studio-preview view-preview" aria-label={`Aperçu de la vue ${view.label}`} data-view-preview={view.kind}>
      <div className="view-preview-title">
        <strong>{view.label || VIEW_KIND_LABELS[view.kind]}</strong>
        <span className="muted small">
          Aperçu avec des exemples{hidden > 0 && ` · ${plural(hidden, 'exemple caché', 'exemples cachés')}${words ? ` (montre : ${words})` : ''}`}
        </span>
      </div>
      {all.length === 0 ? (
        <p className="muted small">Cochez au moins un type : ses éléments paraîtront ici.</p>
      ) : (
        <>
          {rows.length === 0 && <p className="muted small">Aucun exemple ne répond à ce que la vue demande.</p>}
          {view.kind === 'list' && <ListPreview def={def} view={view} rows={rows} today={today} onChange={onChange} />}
          {view.kind === 'kanban' && <BoardPreview def={def} view={view} rows={rows} />}
          {view.kind === 'timeline' && <TimelinePreview def={def} rows={rows} />}
          {view.kind === 'calendar' && <CalendarPreview def={def} rows={rows} today={today} />}
          {view.kind === 'gallery' && (
            <div className="view-preview-gallery">
              {rows.map((i) => (
                <div key={i.id} className="view-preview-card">
                  <div className="view-preview-image">
                    <Sign kind="image" />
                  </div>
                  <strong>{i.title}</strong>
                  {columns
                    .filter((c) => c !== 'title')
                    .map((c) => [c, cell(def, i, c)] as const)
                    .filter(([, text]) => text)
                    .map(([c, text]) => (
                      <div key={c} className="small">
                        <span className="muted">{viewColumn(def, view, c).label} :</span> {text}
                      </div>
                    ))}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
