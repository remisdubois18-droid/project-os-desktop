/**
 * « Nouveau tableau » (TL1, UC-05 en partie) : un champ ouvert sur place, un nom, Entrée. Crée un projet de méthode « Tableau libre »
 * (dernière version publiée), sans choix de méthode ; aucune colonne n'est créée. Un verrou pris au premier envoi évite le double
 * envoi (Entrée deux fois, double clic, clic puis Entrée : un seul tableau) et reste pris après un succès, jusqu'à la navigation.
 * Le focus revient au bouton qui a ouvert le champ (en-tête ou état vide) après Échap ou « Annuler ».
 */
import { useRef, useState, type FormEvent } from 'react';
import { call, toApiError } from '../../api/client';
import { Button } from '../../components/ui';
import { NEW_BOARD_CANCEL, NEW_BOARD_FIELD, NEW_BOARD_HELP, NEW_BOARD_SUBMIT, validateBoardName } from './new-board-messages';

export interface NewBoardFieldProps {
  /** Le champ se ferme sans création. */
  onClose: () => void;
  /** Le tableau est créé : la page ouvre l'onglet Kanban. */
  onCreated: (projectId: string) => void;
  /** Bouton qui a ouvert le champ : il reprend le focus à la fermeture. */
  trigger: HTMLElement | null;
}

export function NewBoardField({ onClose, onCreated, trigger }: NewBoardFieldProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const busy = useRef(false);
  const input = useRef<HTMLInputElement>(null);

  const close = () => {
    onClose();
    trigger?.focus();
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy.current) return;
    const check = validateBoardName(name);
    if (!check.ok) {
      setError(check.message);
      input.current?.focus();
      return;
    }
    busy.current = true;
    setError('');
    try {
      const project = await call('projects.create', { name: check.name, methodKey: 'builtin.board' });
      onCreated(project.id);
    } catch (err) {
      busy.current = false;
      setError(toApiError(err).message);
      input.current?.focus();
    }
  };

  return (
    <form
      className="new-board-field"
      data-testid="new-board-field"
      onSubmit={(e) => void submit(e)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          close();
        }
      }}
    >
      <label htmlFor="new-board-name">{NEW_BOARD_FIELD}</label>
      <div className="input-row">
        <input
          id="new-board-name"
          ref={input}
          type="text"
          value={name}
          autoFocus
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
          aria-describedby={error ? 'new-board-help new-board-error' : 'new-board-help'}
          aria-invalid={error ? true : undefined}
        />
        <Button type="submit" variant="primary">
          {NEW_BOARD_SUBMIT}
        </Button>
        <Button type="button" onClick={close}>
          {NEW_BOARD_CANCEL}
        </Button>
      </div>
      <p id="new-board-help" className="muted small">
        {NEW_BOARD_HELP}
      </p>
      {error && (
        <p id="new-board-error" className="field-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
