/**
 * « Mois précédents » (« Occurrences précédentes ») : les occurrences rangées d'une échéance qui se répète, **en lecture** (T11b, D-112). Chaque
 * occurrence est la carte telle qu'elle était quand elle a été cochée « Terminé » : échéance, commentaires, cases. Rien ne s'écrit d'ici ; pour
 * en reprendre une, on la restaure depuis les cartes archivées du tableau (T4), ou on annule l'avance juste après. Un compte qui ne lit pas une
 * carte ne voit pas ses commentaires ni ses cases (lecture par `callIfAllowed`, aucun refus inscrit). Titres et textes rendus par React, sans interprétation.
 */
import { useState } from 'react';
import type { DueOccurrenceRecord } from '../../../../core/contracts/api/automations';
import type { Checklist } from '../../../../core/contracts/api/checklists';
import type { CommentThread } from '../../../../core/contracts/api/comments';
import type { Item } from '../../../../core/contracts/entities';
import { formatDateFr } from '../../../../core/domain/dates';
import type { RepeatUnit } from '../../../../core/domain/automation-dates';
import { useQuery } from '../../../api/hooks';
import { callIfAllowed } from '../../../components/permissions';
import { Button, Modal } from '../../../components/ui';
import { DUE_PREVIOUS_CLOSE, DUE_PREVIOUS_NONE, DUE_PREVIOUS_OPEN, DUE_PREVIOUS_READ_ONLY, DUE_PREVIOUS_RESTORED, previousLink } from './automation-due-messages';
import './automation.css';

interface Detail {
  item: Item | null;
  comments: CommentThread | null;
  checklist: Checklist | null;
}

async function readOccurrence(projectId: string, cardId: string): Promise<Detail> {
  const item = await callIfAllowed('items.get', { id: cardId }, projectId).catch(() => null);
  const comments = item ? await callIfAllowed('comment.list', { itemId: cardId }, projectId).catch(() => null) : null;
  const checklist = item ? await callIfAllowed('checklist.list', { itemId: cardId }, projectId).catch(() => null) : null;
  return { item, comments, checklist };
}

function OccurrenceBody({ projectId, o }: { projectId: string; o: DueOccurrenceRecord }) {
  const q = useQuery(() => readOccurrence(projectId, o.cardId), [projectId, o.cardId]);
  const d = q.data;
  if (!d) return <p className="small muted">…</p>;
  if (!d.item) return <p className="small muted">Cette occurrence n’est pas lisible avec votre compte.</p>;
  const comments = (d.comments?.comments ?? []).filter((c) => c.deletedAt === null);
  const entries = d.checklist?.entries ?? [];
  return (
    <div className="due-occurrence-body" data-testid="due-occurrence-body">
      <p className="small">
        <strong>{d.item.title}</strong> — échéance {formatDateFr(o.dueOn)}
      </p>
      {comments.length === 0 ? <p className="small muted">Aucun commentaire.</p> : (
        <ul className="due-occurrence-comments">
          {comments.map((c) => (
            <li key={c.id} className="small">
              <span className="muted">{c.authorName} : </span>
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

export function DueOccurrencesDialog({ projectId, unit, occurrences, onClose }: { projectId: string; unit: RepeatUnit; occurrences: DueOccurrenceRecord[]; onClose: () => void }) {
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
              {openId === o.id && <OccurrenceBody projectId={projectId} o={o} />}
            </li>
          ))}
        </ul>
        <Button onClick={onClose}>{DUE_PREVIOUS_CLOSE}</Button>
      </div>
    </Modal>
  );
}
