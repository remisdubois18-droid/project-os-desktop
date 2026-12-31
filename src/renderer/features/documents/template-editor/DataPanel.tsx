/**
 * Panneau « Insérer une donnée » (D-622) : les données du projet, dites par leur libellé. Un clic pose le champ au curseur et le relie ;
 * la personne n'écrit jamais « {{…}} ». Une liste devient un tableau dont la dernière ligne se répète.
 */
import { useMemo, useState, type ReactNode } from 'react';
import type { Binding, ListFilter, ListSourceOption, SourceCatalog, SourceOption } from '../../../../core/contracts/api/documents';
import { LIST_FILTERS } from '../../../../core/contracts/api/documents';
import { LIST_COLUMN_SOURCE } from '../../../../core/documents/sources';
import type { DataChoice, ListChoice } from '../../../../core/documents/template-slots';
import { Sign } from '../../../components/icons';
import { DATA_DRAG } from '../../../components/rich-editor/page/drag-types';
import { Button, FormField, Spinner } from '../../../components/ui';
import { FILTER_LABELS } from '../common';
import { pushTo } from '../../../../core/domain/grouping';

const plain = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** « Projet — Nom » dans le groupe « Projet » s'affiche « Nom » ; le nom entier reste celui du bouton. */
const short = (o: SourceOption) => (o.label.startsWith(`${o.group} — `) ? o.label.slice(o.group.length + 3) : o.label);

function ListForm({ list, maxColumns, onPlace }: { list: ListSourceOption; maxColumns: number; onPlace: (choice: ListChoice) => void }) {
  const [chosen, setChosen] = useState<readonly string[]>(() => list.columns.slice(0, Math.min(4, maxColumns)).map((c) => c.source));
  const [filter, setFilter] = useState<ListFilter>('all');
  const full = chosen.length >= maxColumns;
  const columns: DataChoice[] = chosen.flatMap((s) => list.columns.filter((c) => c.source === s).map(({ source, label }) => ({ source, label })));
  const id = `template-list-${list.typeKey}`;
  return (
    <div className="template-list-form">
      <fieldset>
        <legend className="small">Colonnes du tableau{full ? ` (${maxColumns} au plus)` : ''}</legend>
        {list.columns.map((c) => {
          const on = chosen.includes(c.source);
          return (
            <label key={c.source} className="checkbox small">
              <input type="checkbox" checked={on} disabled={!on && full} onChange={() => setChosen((x) => (on ? x.filter((s) => s !== c.source) : [...x, c.source]))} /> {c.label}
            </label>
          );
        })}
      </fieldset>
      <FormField label="Lignes à montrer" htmlFor={id}>
        <select id={id} value={filter} onChange={(e) => setFilter(e.target.value as ListFilter)}>
          {LIST_FILTERS.map((f) => (
            <option key={f} value={f}>{FILTER_LABELS[f]}</option>
          ))}
        </select>
      </FormField>
      <Button size="sm" disabled={columns.length === 0} onClick={() => onPlace({ typeKey: list.typeKey, label: list.label, filter, columns })}>
        Placer ce tableau
      </Button>
    </div>
  );
}

export interface DataPanelProps {
  /** `undefined` : lecture en cours ; `null` : le modèle n'a pas encore de données (`choose` propose d'en choisir). */
  catalog: SourceCatalog | null | undefined;
  choose: ReactNode;
  /** Champs déjà placés, avec leur donnée. */
  placed: readonly Binding[];
  /** Champs écrits à la main et reliés à rien. */
  unlinked: readonly string[];
  /** Colonnes au plus d'un tableau ; 0 : une liste ne se place pas dans ce fichier. */
  maxColumns: number;
  /** Une donnée se glisse aussi dans la page. */
  draggable?: boolean;
  onValue: (choice: DataChoice) => void;
  onList: (choice: ListChoice) => void;
}

export function DataPanel({ catalog, choose, placed, unlinked, maxColumns, draggable = false, onValue, onList }: DataPanelProps) {
  const [query, setQuery] = useState('');
  const groups = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean);
    const found = (text: string) => words.every((w) => plain(text).includes(w));
    const values = new Map<string, SourceOption[]>();
    for (const o of catalog?.scalars ?? []) if (o.source !== LIST_COLUMN_SOURCE && found(`${o.group} ${o.label}`)) pushTo(values, o.group, o);
    return { values: [...values], lists: (catalog?.lists ?? []).filter((l) => found(l.label)) };
  }, [catalog, query]);
  const searching = query.trim() !== '';
  return (
    <section className="template-data" aria-label="Données du projet" data-testid="template-data">
      <h2>Données du projet</h2>
      {catalog === undefined && <Spinner />}
      {catalog === null && choose}
      {catalog && (
        <>
          <p className="small muted">{draggable ? 'Cliquez sur une donnée pour la placer au curseur, ou glissez-la dans la page.' : 'Cliquez dans le modèle, puis sur la donnée à y placer.'} Elle sera remplie pour chaque projet.</p>
          <FormField label="Rechercher une donnée" htmlFor="template-data-search">
            <input id="template-data-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="nom, échéance, budget…" />
          </FormField>
          {groups.values.length + groups.lists.length === 0 && <p className="small" role="status">Aucune donnée ne porte ce nom.</p>}
          {groups.values.map(([group, options], i) => (
            <details key={`${group}${searching}`} open={searching || i === 0}>
              <summary>{group}</summary>
              <ul>
                {options.map((o) => (
                  <li key={o.source}>
                    <button type="button" className="template-value" title={o.label} aria-label={`Placer : ${o.label}`} data-source={o.source} draggable={draggable} onDragStart={(e) => { e.dataTransfer.setData(DATA_DRAG, JSON.stringify({ source: o.source, label: o.label })); e.dataTransfer.effectAllowed = 'copy'; }} onMouseDown={draggable ? undefined : (e) => e.preventDefault()} onClick={() => onValue({ source: o.source, label: o.label })}>
                      {short(o)}
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          ))}
          {maxColumns > 0 && groups.lists.length > 0 && (
            <section aria-label="Listes">
              <h3>Listes du projet, en tableau</h3>
              {groups.lists.map((l) => (
                <details key={l.typeKey} data-list={l.typeKey}>
                  <summary>{l.label}</summary>
                  <ListForm list={l} maxColumns={maxColumns} onPlace={onList} />
                </details>
              ))}
            </section>
          )}
        </>
      )}
      {placed.length > 0 && (
        <details className="template-placed" data-testid="template-placed">
          <summary>Données déjà placées ({placed.length})</summary>
          <ul>
            {placed.map((b) => (
              <li key={b.slot} className="small">
                {b.kind === 'list' ? `Liste « ${b.label} »` : b.label}
              </li>
            ))}
          </ul>
        </details>
      )}
      {unlinked.length > 0 && (
        <p className="small template-unlinked" role="status">
          <Sign kind="warning" /> À relier avant de publier : {unlinked.map((s) => `{{${s}}}`).join(', ')}.
        </p>
      )}
    </section>
  );
}
