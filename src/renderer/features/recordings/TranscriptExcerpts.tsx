import type { TranscriptDetail } from '../../../core/contracts/api/recordings';
import { formatDateTime } from '../../components/ui';

/**
 * Citations des actions extraites d'une transcription (Q3, ADK9-6) : gardées sur ce poste, jamais dans les propositions ;
 * rendues seulement avec la transcription (`recordings.transcript`, MC30-M-1) et jamais pour une transcription supprimée
 * par la conservation (MC30-M-2).
 */
export function TranscriptExcerpts({ transcript }: { transcript: Pick<TranscriptDetail, 'excerpts' | 'deletedAt'> }) {
  if (transcript.deletedAt || transcript.excerpts.length === 0) return null;
  return (
    <details className="recordings-excerpts">
      <summary>Citations des actions extraites ({transcript.excerpts.length}) — gardées sur ce poste, jamais dans les propositions</summary>
      <ul>
        {transcript.excerpts.map((x) => (
          <li key={x.proposalId} className="small">
            « {x.excerpt} » <span className="muted">({formatDateTime(x.createdAt)})</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
