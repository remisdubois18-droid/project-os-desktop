/**
 * Ajout de colonnes à un tableau libre (D1B, UC-16) : « + Ajouter une colonne » au bout du tableau, et, tant que le tableau n'a
 * aucune colonne, l'invite « Commencer avec À faire, En cours, Fait » (un seul appel, une seule ligne au Journal). Un verrou
 * pris à l'instant du clic évite le double envoi : un double clic donne trois colonnes, pas six. Le rang est envoyé en valeur
 * absolue : après la dernière colonne ; le service ne le calcule jamais.
 */
import { useRef, useState, type FormEvent } from 'react';
import { validateColumnLabel, type FreeColumn } from '../../../../core/domain/board';
import { rankForColumnMove } from '../../../../core/domain/board';
import { call, toApiError } from '../../../api/client';
import { Button } from '../../../components/ui';
import { useToast } from '../../../components/toast';
import {
  ADD_COLUMN,
  ADD_COLUMN_CANCEL,
  ADD_COLUMN_FIELD,
  ADD_COLUMN_OPEN,
  ADD_COLUMN_SUBMIT,
  FREE_EMPTY,
  FREE_START,
  FREE_START_COLUMNS,
  ORDER_IMPOSSIBLE,
} from './kanban-columns-messages';

export interface KanbanAddColumnProps {
  projectId: string;
  viewKey: string;
  /** Colonnes réelles du tableau (la colonne provisoire n'en est pas une). */
  columns: readonly FreeColumn[];
  /** Le tableau n'a aucune colonne : l'invite est affichée. */
  provisional: boolean;
  /** Pour l'essai de rendu statique : le champ est ouvert d'emblée. */
  defaultOpen?: boolean;
}

export function KanbanAddColumn({ projectId, viewKey, columns, provisional, defaultOpen = false }: KanbanAddColumnProps) {
  const toast = useToast();
  const [open, setOpen] = useState(defaultOpen);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const busy = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const last = [...columns].sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : a.id < b.id ? -1 : 1)).map((c) => c.rank);

  const locked = async (action: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await action();
    } catch (e) {
      const err = toApiError(e);
      toast.error(err.message, err.reasons);
    } finally {
      busy.current = false;
    }
  };

  const start = () =>
    locked(async () => {
      const ranks: string[] = [];
      for (let i = 0; i < FREE_START_COLUMNS.length; i++) {
        const next = rankForColumnMove(ranks, ranks.length);
        if (!next.ok) throw new Error(ORDER_IMPOSSIBLE);
        ranks.push(next.rank);
      }
      await call('board.createColumns', { projectId, viewKey, columns: FREE_START_COLUMNS.map((label, i) => ({ label, rank: ranks[i]! })) });
    });

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    const check = validateColumnLabel(name);
    if (!check.ok) {
      setError(check.message);
      return;
    }
    const where = rankForColumnMove(last, last.length);
    if (!where.ok) {
      setError(ORDER_IMPOSSIBLE);
      return;
    }
    setError('');
    await locked(async () => {
      await call('board.createColumn', { projectId, viewKey, label: check.label, rank: where.rank });
      setName('');
      input.current?.focus();
    });
  };

  return (
    <div className="kanban-add-column" data-testid="kanban-add-column">
      {provisional && (
        <div className="kanban-add-column-invite">
          <p className="small">{FREE_EMPTY}</p>
          <Button size="sm" variant="primary" data-testid="kanban-start-columns" onClick={() => void start()}>
            {FREE_START}
          </Button>
        </div>
      )}
      {open ? (
        <form
          className="kanban-add-column-form"
          onSubmit={(e) => void submit(e)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              setOpen(false);
              setName('');
              setError('');
            }
          }}
        >
          <label htmlFor="kanban-add-column-field">{ADD_COLUMN_FIELD}</label>
          <input id="kanban-add-column-field" ref={input} type="text" value={name} autoFocus autoComplete="off" onChange={(e) => setName(e.target.value)} aria-invalid={error ? true : undefined} />
          {error && (
            <p className="kanban-quick-add-error small" role="alert">
              {error}
            </p>
          )}
          <div className="kanban-quick-add-actions">
            <Button type="submit" size="sm" variant="primary">
              {ADD_COLUMN_SUBMIT}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setOpen(false);
                setName('');
                setError('');
              }}
            >
              {ADD_COLUMN_CANCEL}
            </Button>
          </div>
        </form>
      ) : (
        <Button size="sm" variant="ghost" data-testid="kanban-add-column-open" onClick={() => setOpen(true)}>
          {provisional ? ADD_COLUMN : ADD_COLUMN_OPEN}
        </Button>
      )}
    </div>
  );
}
