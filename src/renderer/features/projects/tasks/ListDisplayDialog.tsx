/** Fenêtre « Affichage » d'une liste (D-561) : regrouper, choisir et ranger les colonnes, garder une vue sous un nom. Chaque choix s'applique aussitôt. */
import { useRef, useState, type FormEvent } from 'react';
import type { MethodDefinition, ViewDef } from '../../../../core/contracts/method';
import { availableColumns, groupChoices } from '../../../../core/domain/list-display';
import { viewColumn } from '../../../../core/domain/view-table';
import type { ListDisplay } from '../../../../core/ui/layout';
import { Sign } from '../../../components/icons';
import { Button, FormField, Modal } from '../../../components/ui';
import { setLook, useLook } from '../../../shell/looks';
import { viewNamed } from './list-views';
import type { ListDisplayState } from './use-list-display';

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
        <select id="list-group-by" value={display.groupBy} onChange={(e) => onChange({ ...display, groupBy: e.target.value })}>
          {choices.groups.map((g) => (
            <option key={g.key} value={g.key}>
              {g.label}
            </option>
          ))}
        </select>
      </FormField>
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
