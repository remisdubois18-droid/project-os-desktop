/**
 * Saisie d'une information dans sa case (D-561) : un choix s'enregistre dès qu'il est fait, un texte ou une date à Entrée ou en quittant
 * la case. Échap laisse la valeur d'avant.
 * Un choix parcouru au clavier attend Entrée ou la sortie de la case : chaque flèche n'est pas une décision.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { FieldValue, Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { displayValue } from '../../../../core/domain/fields';
import { findState, findWorkflow } from '../../../../core/domain/method-model';
import { useDirtyGuard } from '../../../components/leave-guard';
import { FieldInput, type ReferenceOption } from '../../../components/FieldInput';
import { usePeople } from '../../../components/people-context';
import { editableField } from './list-edit';

export interface CellEdit {
  column: string;
  /** Libellé du statut, clé de l'étape, ou valeur du champ. */
  value: FieldValue;
  /** Valeur montrée à l'ouverture de la case. */
  from: FieldValue;
}

export interface ListCellEditorProps {
  item: Item;
  def: MethodDefinition;
  column: string;
  /** Éléments que propose un champ « lien vers un élément ». */
  references: (item: Item, refType: string | undefined) => ReferenceOption[];
  onSave: (item: Item, edit: CellEdit) => Promise<boolean>;
  /** `refocus` : la main revient à la case (clavier) ; sinon la personne est déjà ailleurs. */
  onDone: (refocus: boolean) => void;
}

export function ListCellEditor({ item, def, column, references, onSave, onDone }: ListCellEditorProps) {
  const id = useId();
  const frame = useRef<HTMLSpanElement>(null);
  const field = editableField(def, item, column);
  const flow = findWorkflow(def, item.typeKey);
  // Figée à l'ouverture : une valeur changée ailleurs entre-temps n'est pas écrasée par une case qu'on quitte.
  const now: FieldValue = column === 'state' ? (findState(flow, item.state)?.label ?? null) : column === 'phase' ? (item.phase ?? null) : (item.fields[column] ?? null);
  const [start] = useState<FieldValue>(now);
  const [draft, setDraft] = useState<FieldValue>(start);
  // Une seule écriture : Entrée ferme la case, ce qui la quitte aussi.
  const over = useRef(false);
  const byKeyboard = useRef(false);
  const refused = useRef<FieldValue | undefined>(undefined);
  const [unreadable, setUnreadable] = useState(false);
  // Refusée parce que la valeur a changé ailleurs : la nouvelle est montrée, et seule Entrée la remplace.
  const [wasRefused, setWasRefused] = useState(false);
  const changed = wasRefused && field !== null && (now ?? '') !== (start ?? '');
  const people = usePeople();
  const picks = column === 'state' || column === 'phase' || field?.type === 'enum' || field?.type === 'reference' || (field?.type === 'person' && people !== null) || field?.type === 'boolean';
  const dirty = (draft ?? '') !== (start ?? '');
  const save = async (value: FieldValue, refocus: boolean): Promise<boolean> => {
    if (over.current) return true;
    // Une date ou un nombre à moitié tapés se lisent « vide » : ne pas effacer la valeur enregistrée.
    if (frame.current?.querySelector('input')?.validity.badInput) {
      setUnreadable(true);
      return false;
    }
    over.current = true;
    const ok = (value ?? '') === ((changed ? now : start) ?? '') || (await onSave(item, { column, value, from: changed ? now : start }));
    // Un choix refusé ne reste pas dans la case : il serait redemandé à chaque sortie. Un texte, lui, reste à corriger.
    if (ok || picks) onDone(refocus);
    else {
      over.current = false;
      refused.current = value;
      setWasRefused(true);
    }
    return ok;
  };
  const cancel = () => {
    over.current = true;
    onDone(true);
  };
  useDirtyGuard(() => dirty && !over.current, () => save(draft, false));
  useEffect(() => {
    const input = frame.current?.querySelector<HTMLElement>('select, input');
    input?.focus();
    if (input instanceof HTMLInputElement && (input.type === 'text' || input.type === 'number' || input.type === 'url')) input.select();
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      cancel();
    } else if ((e.target as HTMLElement).closest('[data-person-add]')) {
      // Le nom d'une nouvelle personne a ses propres touches.
    } else if (e.key === 'Enter') {
      e.preventDefault();
      void save(draft, true);
    } else if ((e.target as HTMLElement).tagName === 'SELECT' && e.key !== 'Tab') byKeyboard.current = true;
  };
  const pick = (value: FieldValue) => {
    setDraft(value);
    if (!byKeyboard.current) void save(value, true);
  };
  const options = column === 'state' ? (flow?.states ?? []).map((s) => ({ value: s.label, label: s.label })) : [{ value: '', label: '—' }, ...def.phases.map((p) => ({ value: p.key, label: p.label }))];
  return (
    <span
      ref={frame}
      className="list-cell-editor"
      onKeyDown={onKeyDown}
      onPointerDown={() => (byKeyboard.current = false)}
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget)) return;
        // Un nom en cours d'ajout ne s'enregistre pas en partant.
        if (!changed && !frame.current?.querySelector('[data-person-add]') && (refused.current === undefined || refused.current !== draft)) void save(draft, false);
      }}
    >
      <label className="sr-only" htmlFor={id}>
        {field?.label ?? (column === 'state' ? 'Statut' : 'Étape')} de {item.ref}
      </label>
      {field ? (
        <FieldInput id={id} def={field} value={draft} siblings={item.fields} {...(field.type === 'reference' ? { referenceOptions: references(item, field.refType) } : {})} onChange={picks ? pick : setDraft} />
      ) : (
        <select id={id} value={typeof draft === 'string' ? draft : ''} onChange={(e) => pick(e.target.value || null)}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
      {changed && (
        <span className="small error" role="alert" data-testid="cell-changed">
          Vaut maintenant {(now ?? '') === '' ? '(vide)' : `« ${displayValue(field, now)} »`}. Entrée la remplace, Échap la garde.
        </span>
      )}
      {unreadable && (
        <span className="small error" role="alert">
          Valeur incomplète. Échap garde l’ancienne.
        </span>
      )}
    </span>
  );
}
