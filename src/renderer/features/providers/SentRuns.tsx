/**
 * « Envois » : tout ce qui est parti vers une IA pour un projet (questions, résumés, « Réunion — actions »), ou pour « Tous mes projets »
 * (UC-41). Deux traces du poste, réunies et triées de la plus récente à la plus ancienne ; aucun contenu, ni question ni réponse.
 */
import { useEffect } from 'react';
import type { AskRun, AssistantRun } from '../../../core/contracts/api/providers';
import { askTask } from '../../../core/providers/ask';
import { useQuery } from '../../api/hooks';
import { plural } from '../../components/text';
import { formatDateTime } from '../../components/ui';
import { onUsageChanged } from './conversation-parts';
import { failureText } from './ProjectAssistantPanel';

export interface SentRun {
  id: string;
  at: string;
  by: string;
  /** Ce qui a été demandé (« Question sur le projet »). */
  task: string;
  connection: string;
  model: string;
  destination: string;
  sentChars: number;
  failed: boolean;
  result: string;
}

/** Réunit les deux traces, la plus récente d'abord. */
export function sentRuns(runs: readonly AssistantRun[], asks: readonly AskRun[]): SentRun[] {
  const answered = (r: AskRun) => (r.counts.proposals ? `Réponse reçue, ${plural(r.counts.proposals, 'proposition', 'propositions')}` : 'Réponse reçue');
  return [
    ...runs.map((r) => ({
      ...{ id: r.id, at: r.at, by: r.by, connection: r.configLabel, model: r.model, destination: r.destination, sentChars: r.sentChars },
      task: askTask('meeting.actions')!.label,
      failed: r.outcome === 'failed',
      result: r.outcome === 'failed' ? `Échec : ${r.error}` : plural(r.proposalIds.length, 'proposition', 'propositions'),
    })),
    ...asks.map((r) => ({
      ...{ id: r.id, at: r.at, by: r.by, connection: r.configLabel, model: r.model, destination: r.destination, sentChars: r.counts.sentChars },
      task: askTask(r.task)?.label ?? r.task,
      failed: r.outcome === 'failed',
      result: r.outcome === 'answered' ? answered(r) : r.errorKind === 'cancelled' ? failureText('cancelled') : `Échec : ${failureText(r.errorKind)}`,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
}

/**
 * Cadre « Envois ». `scope` : ce que lit `read` (projet, ou « tous »). `quietWhenEmpty` : rien à l'écran tant que rien n'est parti.
 * Une question n'écrit rien au Journal : la conversation prévient quand elle finit (`onUsageChanged`).
 */
export function SentRuns({ read, scope, title = 'Envois', unread, quietWhenEmpty = false }: { read: () => Promise<SentRun[]>; scope: string; title?: string; unread: string; quietWhenEmpty?: boolean }) {
  const runs = useQuery(read, [scope], (n) => n.some((x) => x.entityKind === 'provider_run'));
  const { reload } = runs;
  useEffect(() => onUsageChanged(reload), [reload]);
  const list = runs.data ?? [];
  const failed = !!runs.error && !runs.data;
  if (quietWhenEmpty && !failed && list.length === 0) return null;
  return (
    <section className="card" aria-label={title} data-sent-runs={scope}>
      <h2>{title}</h2>
      {failed ? (
        <p className="small providers-error" data-unreadable="runs">
          {unread}
        </p>
      ) : list.length === 0 ? (
        <p className="muted small">Aucun envoi.</p>
      ) : (
        <table aria-label={title} className="table providers-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Assistant</th>
              <th>Destination</th>
              <th>Envoyé</th>
              <th>Résultat</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id}>
                <td>
                  {formatDateTime(r.at)} · {r.by}
                </td>
                <td>
                  {r.task} · {r.connection} ({r.model})
                </td>
                <td>{r.destination}</td>
                <td>{r.sentChars} caractères</td>
                <td>{r.failed ? <span className="providers-error">{r.result}</span> : r.result}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
