/**
 * Titre d'une colonne du tableau (TL2) : un bouton qui ouvre un champ pour renommer sur place. Entrée enregistre, Échap annule,
 * quitter le champ enregistre si le nom est valide ; un nom invalide laisse le champ ouvert avec son message lié et le focus
 * dedans (jamais de perte silencieuse). Une seule règle (`validateColumnLabel`) et une seule écriture (`board.updateColumn`,
 * valeur absolue : le dernier qui écrit gagne, comme dans la fenêtre « Colonnes »). Le nom n'est jamais tronqué.
 */
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { validateColumnLabel } from '../../../../core/domain/board';
import { call, toApiError } from '../../../api/client';
import { RENAME_FIELD, RENAME_GONE, renameButtonName } from './kanban-menu-messages';

export interface KanbanColumnTitleProps {
  projectId: string;
  columnId: string;
  label: string;
  editing: boolean;
  /** Renommer est permis (droit lu sans trace, projet actif, colonne non provisoire). */
  canRename: boolean;
  onStart: () => void;
  /** Fin du champ : enregistré, inchangé, annulé ou colonne disparue. */
  onDone: () => void;
}

export function KanbanColumnTitle({ projectId, columnId, label, editing, canRename, onStart, onDone }: KanbanColumnTitleProps) {
  if (!canRename) return <>{label}</>;
  if (!editing) {
    return (
      <button type="button" className="kanban-col-title" data-testid="kanban-col-title" aria-label={renameButtonName(label)} onClick={onStart}>
        {label}
      </button>
    );
  }
  return <TitleEditor projectId={projectId} columnId={columnId} label={label} onDone={onDone} />;
}

function TitleEditor({ projectId, columnId, label, onDone }: Pick<KanbanColumnTitleProps, 'projectId' | 'columnId' | 'label' | 'onDone'>) {
  const [value, setValue] = useState(label);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const settled = useRef(false);
  const busy = useRef(false);
  const messageId = useId();

  useLayoutEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  const finish = () => {
    settled.current = true;
    onDone();
  };

  const save = async () => {
    if (settled.current || busy.current) return;
    const check = validateColumnLabel(input.current?.value ?? value);
    if (!check.ok) {
      setError(check.message);
      input.current?.focus();
      return;
    }
    if (check.label === label) {
      finish();
      return;
    }
    busy.current = true;
    try {
      await call('board.updateColumn', { projectId, id: columnId, label: check.label });
      finish();
    } catch (e) {
      const err = toApiError(e);
      busy.current = false;
      setError(err.code === 'NOT_FOUND' ? RENAME_GONE : (err.reasons?.[0] ?? err.message));
      input.current?.focus();
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void save();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      finish();
    }
  };

  return (
    <span className="kanban-col-rename">
      <input
        ref={input}
        type="text"
        aria-label={RENAME_FIELD}
        value={value}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        {...(error ? { 'aria-describedby': messageId } : {})}
        onChange={(e) => {
          setValue(e.target.value);
          setError('');
        }}
        onKeyDown={onKeyDown}
        onBlur={() => void save()}
      />
      {error && (
        <span id={messageId} className="kanban-col-rename-error small" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
