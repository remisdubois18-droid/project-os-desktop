/**
 * « Mois précédents » (« Occurrences précédentes ») : les occurrences rangées d'une échéance qui se répète, **en lecture** (T11b, D-112). Chaque
 * occurrence est la carte telle qu'elle était quand elle a été cochée « Terminé » : échéance, commentaires, cases. Rien ne s'écrit d'ici ; pour
 * en reprendre une, on la restaure depuis les cartes archivées du tableau (T4), ou on annule l'avance juste après. Commentaires et cases lus
 * par `call`. Titres et textes rendus par React, sans interprétation.
 */
import { useState } from 'react';
import type { DueOccurrenceRecord } from '../../../../core/contracts/api/automations';
import { commentGroups } from '../../../../core/domain/card-notes';
import { formatDateFr } from '../../../../core/domain/dates';
import type { RepeatUnit } from '../../../../core/domain/automation-dates';
import { useQuery } from '../../../api/hooks';
import { call } from '../../../api/client';
import { Button, ErrorBanner, Modal } from '../../../components/ui';
import { DUE_PREVIOUS_CLOSE, DUE_PREVIOUS_NONE, DUE_PREVIOUS_OPEN, DUE_PREVIOUS_READ_ONLY, DUE_PREVIOUS_RESTORED, previousLink } from './automation-due-messages';
import './automation.css';

function OccurrenceBody({ o }: { o: DueOccurrenceRecord }) {
  const item = useQuery(() => call('items.get', { id: o.cardId }), [o.cardId]);
  // Lues à part : des commentaires ou des cases non lus (dits par l'encart de la fenêtre) ne cachent pas l'occurrence.
  const thread = useQuery(() => call('comment.list', { itemId: o.cardId }), [o.cardId]);
  const checklist = useQuery(() => call('checklist.list', { itemId: o.cardId }), [o.cardId]);
  if (item.error) return <ErrorBanner error={item.error} title="Cette occurrence n’a pas pu être lue." />;
  if (!item.data || thread.loading || checklist.loading) return <p className="small muted">…</p>;
  // Chaque réponse suit son commentaire (D-1390).
  const comments = commentGroups(thread.data?.comments ?? []).flatMap((g) => [g.root, ...g.replies]).filter((c) => c.deletedAt === null);
  const entries = checklist.data?.entries ?? [];
  return (
    <div className="due-occurrence-body" data-testid="due-occurrence-body">
      <p className="small">
        <strong>{item.data.title}</strong> — échéance {formatDateFr(o.dueOn)}
      </p>
      {comments.length === 0 ? !thread.failed && <p className="small muted">Aucun commentaire.</p> : (
        <ul className="due-occurrence-comments">
          {comments.map((c) => (
            <li key={c.id} className="small">
              <span className="muted">{c.replyTo ? `Réponse, ${c.authorName}` : c.authorName} : </span>
              {c.text}
            </li>
          ))}
        </ul>
      )}
      {entries.length > 0 && (
        <ul className="due-occurrence-entries" aria-label="Cases">
          {entries.map((e) => (
            <li key={e.id} className="small">
              <span aria-hidden="true">{e.done ? '☑' : '☐'}</span> <span className="sr-only">{e.done ? 'Cochée : ' : 'Non cochée : '}</span>
              {e.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function DueOccurrencesDialog({ unit, occurrences, onClose }: { unit: RepeatUnit; occurrences: DueOccurrenceRecord[]; onClose: () => void }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <Modal title={previousLink(unit)} onClose={onClose}>
      <div className="automation-dialog" data-testid="due-occurrences">
        <p className="small muted">{DUE_PREVIOUS_READ_ONLY}</p>
        {occurrences.length === 0 ? <p className="muted">{DUE_PREVIOUS_NONE}</p> : null}
        <ul className="automation-list">
          {occurrences.map((o) => (
            <li key={o.id} className="automation-row" data-testid="due-occurrence" data-undone={o.undone ? 'true' : 'false'}>
              <span className="automation-row-title">
                {formatDateFr(o.dueOn)}
                {o.undone ? ` — ${DUE_PREVIOUS_RESTORED}` : ''}
              </span>
              <Button size="sm" aria-expanded={openId === o.id} onClick={() => setOpenId(openId === o.id ? null : o.id)} aria-label={`${DUE_PREVIOUS_OPEN} : ${formatDateFr(o.dueOn)}`}>
                {DUE_PREVIOUS_OPEN}
              </Button>
              {openId === o.id && <OccurrenceBody o={o} />}
            </li>
          ))}
        </ul>
        <Button onClick={onClose}>{DUE_PREVIOUS_CLOSE}</Button>
      </div>
    </Modal>
  );
}
