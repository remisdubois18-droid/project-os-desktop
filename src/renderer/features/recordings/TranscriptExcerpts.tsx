import { useState } from 'react';
import type { TranscriptDetail } from '../../../core/contracts/api/recordings';
import { findQuote, textHasTimings } from '../../../core/meetings/proposal-source';
import { durationClock } from '../../../core/recordings/collection-gaps';
import { Button, formatDateTime } from '../../components/ui';

/**
 * Citations des actions extraites d'une transcription (Q3, ADK9-6) : gardées sur ce poste, jamais dans les propositions ;
 * rendues seulement avec la transcription (`recordings.transcript`, MC30-M-1) et jamais pour une transcription supprimée
 * par la conservation (MC30-M-2).
 *
 * Mandat D-288, tranche r2-source (RD-3c) : avec les passages de la version citée, chaque citation dit où elle se trouve
 * (« 00:12:30–00:12:41 ») et **Lire le passage** montre le texte de ces passages ; une citation absente du texte est dite
 * « passage non retrouvé dans la version n ». Rien n'est deviné.
 */
export function TranscriptExcerpts({ transcript }: { transcript: Pick<TranscriptDetail, 'excerpts' | 'deletedAt'> & Partial<Pick<TranscriptDetail, 'segments' | 'version'>> }) {
  const [open, setOpen] = useState<string | null>(null);
  if (transcript.deletedAt || transcript.excerpts.length === 0) return null;
  const segments = transcript.segments;
  const timed = segments ? textHasTimings(segments) : false;
  return (
    <details className="recordings-excerpts">
      <summary>Citations des actions extraites ({transcript.excerpts.length}) — gardées sur ce poste, jamais dans les propositions</summary>
      <ul>
        {transcript.excerpts.map((x) => {
          const range = segments ? findQuote(segments, x.excerpt) : null;
          return (
            <li key={x.proposalId} className="small" data-excerpt-for={x.proposalId}>
              « {x.excerpt} » <span className="muted">({formatDateTime(x.createdAt)})</span>
              {segments && range && (
                <>
                  {' '}
                  <span data-excerpt-range>
                    — {timed ? `${durationClock(range.startMs)}–${durationClock(range.endMs)}` : 'texte sans repère de temps'}
                  </span>{' '}
                  <Button size="sm" variant="ghost" aria-expanded={open === x.proposalId} onClick={() => setOpen(open === x.proposalId ? null : x.proposalId)}>
                    Lire le passage
                  </Button>
                  {open === x.proposalId && (
                    <blockquote className="recordings-excerpt-passage" data-excerpt-passage>
                      {segments
                        .slice(range.first, range.last + 1)
                        .map((s) => `${timed ? `${durationClock(s.startMs)} ` : ''}${s.speaker ? `${s.speaker} : ` : ''}${s.text}`)
                        .join('\n')}
                    </blockquote>
                  )}
                </>
              )}
              {segments && !range && <span className="muted"> — {transcript.version !== undefined ? `passage non retrouvé dans cette version (${transcript.version})` : 'passage non retrouvé dans ce texte'}</span>}
            </li>
          );
        })}
      </ul>
    </details>
  );
}
