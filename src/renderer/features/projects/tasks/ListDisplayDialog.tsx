/** Fenêtre « Affichage » d'une liste (D-561) : regrouper, choisir et ranger les colonnes, garder une vue sous un nom. Chaque choix s'applique aussitôt. */
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { MethodDefinition, ViewDef } from '../../../../core/contracts/method';
import { LEVELS_MAX, groupsOf, sortsOf, storedGroups, storedSorts, type ColumnSort } from '../../../../core/domain/list-levels';
import { availableColumns, groupChoices } from '../../../../core/domain/list-display';
import { viewColumn } from '../../../../core/domain/view-table';
import type { ListDisplay } from '../../../../core/ui/layout';
import { Sign } from '../../../components/icons';
import { Button, FormField, Modal } from '../../../components/ui';
import { setLook, useLook } from '../../../shell/looks';
import { viewNamed } from './list-views';
import type { ListDisplayState } from './use-list-display';
import './list-head.css';

/** Colonnes et regroupements proposés, dans l'ordre de la fenêtre. */
export interface ListChoices {
  columns: readonly { key: string; label: string }[];
  groups: readonly { key: string; label: string }[];
}
export const listChoices = (def: MethodDefinition, view: ViewDef, withLabels: boolean): ListChoices => ({
  columns: availableColumns(def, view).map((key) => ({ key, label: viewColumn(def, view, key).label })),
  groups: groupChoices(def, view, withLabels),
});

export interface ListDisplayDialogProps {
  choices: ListChoices;
  /** Colonnes affichées en ce moment, dans l'ordre. */
  columns: readonly string[];
  display: ListDisplay;
  /** Filtre en cours, gardé avec la vue. */
  stored: Pick<ListDisplay, 'filter' | 'project'>;
  state: ListDisplayState;
  onChange: (display: ListDisplay) => void;
  onReset: () => void;
  onClose: () => void;
  /** Faux : l'affichage n'a pas de lignes (galerie). */
  lines?: boolean;
}

/** Plusieurs niveaux d'un même choix, l'un sous l'autre. */
const Levels = ({ legend, children }: { legend: string; children: ReactNode }) => (
  <fieldset className="list-levels">
    <legend>{legend}</legend>
    {children}
  </fieldset>
);

export function ListDisplayDialog({ choices, columns, display, stored, state, onChange, onReset, onClose, lines = true }: ListDisplayDialogProps) {
  const [name, setName] = useState('');
  const [full, setFull] = useState(false);
  const running = useRef(false);
  const rows = useLook('rows');
  const nameField = useRef<HTMLInputElement>(null);
  const taken = viewNamed(state.saved, name);
  const warning = taken ? `Une vue « ${taken.name} » existe déjà : elle sera remplacée.` : '';
  const labelOf = (key: string) => choices.columns.find((c) => c.key === key)?.label ?? key;
  const rest = choices.columns.filter((c) => !columns.includes(c.key));
  const setColumns = (next: string[]) => onChange({ ...display, columns: next });
  const sorts = sortsOf(display);
  const groups = groupsOf(display);
  const moreGroups = choices.groups.filter((g) => g.key !== 'none' && g.key !== groups[0]);
  const setSorts = (next: readonly ColumnSort[]) => {
    const { sortThen: _then, ...rest } = display;
    onChange({ ...rest, ...storedSorts(sortsOf({ sort: next[0]!, sortThen: next.slice(1) })) });
  };
  /** « Aucun » en premier retire tout ; un niveau vidé remonte les suivants. */
  const setGroups = (next: readonly string[]) => {
    const { groupThen: _then, ...rest } = display;
    onChange({ ...rest, ...storedGroups(next[0] === 'none' ? [] : [...new Set(next.filter(Boolean))]) });
  };
  const swap = (at: number, by: 1 | -1) => {
    const next = [...columns];
    [next[at], next[at + by]] = [next[at + by]!, next[at]!];
    setColumns(next);
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || running.current) return;
    running.current = true;
    const done = await state.saveAs(name, { ...display, columns: [...columns], ...stored });
    running.current = false;
    setFull(done === 'full');
    if (done === 'saved') setName('');
  };
  const forget = (gone: string) => {
    // Le bouton utilisé va disparaître : le focus reste dans la fenêtre.
    nameField.current?.focus();
    void state.forget(gone);
  };
  return (
    <Modal
      title="Affichage de la liste"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onReset}>Revenir à l’affichage de départ</Button>
          <Button onClick={onClose}>
            Fermer
          </Button>
        </>
      }
    >
      <FormField label="Regrouper par" htmlFor="list-group-by">
        <select id="list-group-by" value={display.groupBy} onChange={(e) => setGroups([e.target.value, ...groups.slice(1)])}>
          {choices.groups.map((g) => (
            <option key={g.key} value={g.key}>
              {g.label}
            </option>
          ))}
        </select>
      </FormField>
      {groups.length > 0 && moreGroups.length > 0 && (
        <Levels legend="Puis, dans chaque groupe">
          {[...groups.slice(1), ...(groups.length < LEVELS_MAX ? [''] : [])].map((g, i) => (
            <div key={i}>
              <span aria-hidden="true">puis par</span>
              <select aria-label={`Regrouper aussi par, niveau ${i + 2}`} value={g} onChange={(e) => setGroups([...groups.slice(0, i + 1), e.target.value, ...groups.slice(i + 2)])}>
                <option value="">Rien de plus</option>
                {choices.groups
                  .filter((c) => c.key !== 'none' && (c.key === g || !groups.includes(c.key)))
                  .map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
              </select>
            </div>
          ))}
        </Levels>
      )}
      <Levels legend="Trier par">
        {[...sorts, ...(sorts.length < LEVELS_MAX ? [null] : [])].map((s, i) => (
          <div key={i}>
            {i > 0 && <span aria-hidden="true">puis par</span>}
            <select
              aria-label={i === 0 ? 'Trier par' : `Trier aussi par, niveau ${i + 1}`}
              value={s?.key ?? ''}
              onChange={(e) => setSorts([...sorts.slice(0, i), ...(e.target.value ? [{ key: e.target.value, dir: 1 as const }] : []), ...sorts.slice(i + 1)])}
            >
              {i > 0 && <option value="">Rien de plus</option>}
              {choices.columns
                .filter((c) => c.key === s?.key || !sorts.some((x) => x.key === c.key))
                .map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
            </select>
            {s && (
              <Button size="sm" variant="ghost" aria-label={`${labelOf(s.key)}, ${s.dir === 1 ? 'ordre croissant : passer en décroissant' : 'ordre décroissant : passer en croissant'}`} onClick={() => setSorts(sorts.map((x, at) => (at === i ? { ...x, dir: x.dir === 1 ? -1 : 1 } : x)))}>
                <Sign kind={s.dir === 1 ? 'up' : 'down'} />
              </Button>
            )}
          </div>
        ))}
      </Levels>
      <fieldset className="list-columns">
        <legend>Colonnes</legend>
        <ul>
          {columns.map((c, at) => {
            const label = labelOf(c);
            return (
              <li key={c}>
                <label className="checkbox">
                  <input type="checkbox" checked disabled={c === 'title'} onChange={() => setColumns(columns.filter((x) => x !== c))} />
                  {label}
                </label>
                <span className="list-columns-move">
                  <Button size="sm" variant="ghost" aria-label={`Avancer ${label}`} atEdge={at === 0} onClick={() => swap(at, -1)}>
                    <Sign kind="up" />
                  </Button>
                  <Button size="sm" variant="ghost" aria-label={`Reculer ${label}`} atEdge={at === columns.length - 1} onClick={() => swap(at, 1)}>
                    <Sign kind="down" />
                  </Button>
                </span>
              </li>
            );
          })}
          {rest.map((c) => (
            <li key={c.key}>
              <label className="checkbox">
                <input type="checkbox" checked={false} onChange={() => setColumns([...columns, c.key])} />
                {c.label}
              </label>
            </li>
          ))}
        </ul>
        {display.widths && (
          <Button size="sm" variant="ghost" onClick={() => onChange({ ...display, widths: undefined })}>
            Largeurs automatiques
          </Button>
        )}
      </fieldset>
      {lines && (
        <label className="checkbox list-tight">
          <input type="checkbox" checked={rows === 'tight'} onChange={(e) => setLook('rows', e.target.checked ? 'tight' : 'normal')} />
          Lignes serrées, dans toutes les listes de ce poste
        </label>
      )}
      <form className="list-saved" onSubmit={(e) => void save(e)}>
        <FormField label="Enregistrer cette vue sous le nom" htmlFor="list-save-name" hint={warning || 'Colonnes, regroupement, tri, éléments masqués et filtre en cours.'} error={full && !taken ? 'Vous avez déjà 20 vues pour cette liste. Supprimez-en une d’abord.' : undefined}>
          <input ref={nameField} id="list-save-name" type="text" maxLength={60} value={name} disabled={!state.keeps} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <span className="sr-only" role="status">
          {warning}
        </span>
        <Button type="submit" disabled={!name.trim() || !state.keeps}>
          {taken ? 'Remplacer la vue' : 'Enregistrer la vue'}
        </Button>
      </form>
      {state.saved.length > 0 && (
        <ul className="list-saved-names" aria-label="Vues enregistrées">
          {state.saved.map((s) => (
            <li key={s.name}>
              <button type="button" className="link-button" onClick={() => onChange(s.display)}>
                {s.name}
              </button>
              <Button size="sm" variant="ghost" aria-label={`Supprimer la vue ${s.name}`} onClick={() => forget(s.name)}>
                Supprimer
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
