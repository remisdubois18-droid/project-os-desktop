/** Listes à cocher ouvertes sur la carte (D-554) : lues à l'ouverture, cochées sans ouvrir la fiche. */
import { useState } from 'react';
import type { Checklist } from '../../../../core/contracts/api/checklists';
import { call, toApiError } from '../../../api/client';
import { refusal } from '../../../api/refusal';
import { useQuery } from '../../../api/hooks';
import { useToast } from '../../../components/toast';

export function KanbanCardChecklist({ id, itemId, itemRef, readOnly }: { id: string; itemId: string; itemRef: string; readOnly: boolean }) {
  const toast = useToast();
  const [fresh, setFresh] = useState<Checklist | null>(null);
  /** Coche déjà montrée, pas encore enregistrée : la case répond tout de suite et garde le focus. */
  const [saving, setSaving] = useState<{ entry: string; done: boolean } | null>(null);
  const read = useQuery(
    () => call('checklist.list', { itemId }).then((list) => (setFresh(null), list)),
    [itemId],
    (notices) => notices.some((n) => n.entityKind === 'checklist'),
  );
  const list = fresh ?? read.data;
  const toggle = async (entry: string, done: boolean) => {
    if (saving) return;
    setSaving({ entry, done });
    try {
      setFresh(await call('checklist.toggle', { id: entry, done }));
    } catch (e) {
      const { title, lines } = refusal(toApiError(e));
      toast.error(title, lines);
    } finally {
      setSaving(null);
    }
  };
  if (!list) return read.failed ? <p className="small muted">Les cases n’ont pas pu être lues.</p> : null;
  return (
    <div id={id} className="kanban-card-checklist small" role="group" aria-label={`Cases de ${itemRef}`} data-testid="kanban-card-checklist">
      {list.lists
        .filter((l) => l.entries.length > 0)
        .map((l) => (
          <div key={l.id}>
            {list.lists.length > 1 && <p className="muted">{l.title}</p>}
            {l.entries.map((entry) => {
              const done = saving?.entry === entry.id ? saving.done : entry.done;
              return (
                <label key={entry.id} data-checked={done}>
                  <input type="checkbox" checked={done} disabled={readOnly} onChange={(e) => void toggle(entry.id, e.target.checked)} />
                  <span>{entry.text}</span>
                </label>
              );
            })}
          </div>
        ))}
    </div>
  );
}
