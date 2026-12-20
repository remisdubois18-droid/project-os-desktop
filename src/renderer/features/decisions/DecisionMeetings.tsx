/**
 * Cellules « Pourquoi » et « Réunion » des décisions saisies comme éléments, dans le registre des décisions du projet (BAO-11, étape 3 ;
 * rangées dans le registre par l'audit du 18/12/2026, REG-04 : la section « Décisions » du RAID n'est plus qu'un lien). Les liens sont lus
 * par `call` ; « Lier » et « Délier » n'existent que si `links.create` / `links.delete` sont permis (`canWrite`, toujours
 * acquis en V1 sur un projet modifiable). L'écran ne propose que des éléments de trait `meeting` du projet : le serveur, lui, accepte tout élément du
 * projet pour ce genre de lien (limite écrite au journal de BAO-11).
 */
import { useState, type ReactNode } from 'react';
import type { DecisionRow, Decisions } from '../../../core/raid';
import { meetingChoices } from '../../../core/raid';
import { formatDateFr } from '../../../core/domain/dates';
import { Button, ErrorBanner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { linkMeeting, unlinkMeeting } from './decision-links';

export interface DecisionRights {
  create: boolean;
  remove: boolean;
}

function MeetingCell({ ctx, row, rights }: { ctx: ProjectContext; row: DecisionRow; rights: DecisionRights }) {
  const [choosing, setChoosing] = useState(false);
  const [choice, setChoice] = useState('');
  const [error, setError] = useState<{ message: string } | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      setChoosing(false);
      setChoice('');
    } catch (e) {
      setError(e as { message: string });
    }
  };
  const choices = meetingChoices(ctx.method.definition, ctx.items, row.meetings.map((m) => m.meetingId));
  return (
    <div className="decision-meetings" data-decision-cell="reunion">
      {row.meetings.length === 0 && <span className="muted small">Aucune réunion liée</span>}
      {row.meetings.map((m) => (
        <div key={m.linkId} className="decision-meeting">
          {m.known ? (
            <button type="button" className="link-button" onClick={() => ctx.openItem(m.meetingId)}>
              {m.ref} {m.title}
            </button>
          ) : (
            <span>
              {m.ref} {m.title}
            </span>
          )}
          {m.date && <span className="small muted"> ({formatDateFr(m.date)})</span>}{' '}
          {rights.remove && (
            <Button size="sm" aria-label={`Délier ${row.ref} de ${m.ref}`} onClick={() => void run(() => unlinkMeeting(m.linkId))}>
              Délier
            </Button>
          )}
        </div>
      ))}
      {rights.create &&
        (choosing ? (
          <div className="decision-link-form">
            <label htmlFor={`decision-meeting-${row.id}`}>Réunion de {row.ref}</label>{' '}
            <select id={`decision-meeting-${row.id}`} value={choice} onChange={(e) => setChoice(e.target.value)}>
              <option value="">— choisir —</option>
              {choices.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.ref} {c.title}
                  {c.date ? ` (${formatDateFr(c.date)})` : ''}
                </option>
              ))}
            </select>{' '}
            <Button size="sm" disabled={!choice} onClick={() => void run(() => linkMeeting(ctx.project.id, row.id, choice))}>
              Lier
            </Button>{' '}
            <Button size="sm" onClick={() => setChoosing(false)}>
              Annuler
            </Button>
          </div>
        ) : (
          choices.length > 0 && (
            <Button size="sm" onClick={() => setChoosing(true)}>
              Lier à une réunion
            </Button>
          )
        ))}
      <ErrorBanner error={error} title="Lien non enregistré." />
    </div>
  );
}

/**
 * Cellules propres d'une décision saisie comme élément, pour le registre : « Pourquoi » manquant signalé (sinon le texte du registre) et
 * réunion liée avec « Lier à une réunion » / « Délier ». `null` : la ligne n'est pas une décision lue ici (jalon, visa…).
 */
export function decisionItemCells(ctx: ProjectContext, d: Decisions, rights: DecisionRights): (itemId: string) => { reason?: ReactNode; meetings?: ReactNode } | null {
  const byId = new Map(d.rows.map((r) => [r.id, r]));
  return (itemId) => {
    const row = byId.get(itemId);
    if (!row) return null;
    return {
      ...(row.missingReason
        ? {
            reason: (
              <span className="decision-missing" data-decision-cell="pourquoi-manquant">
                « {row.reasonLabel ?? d.reasonLabel} » manquant
              </span>
            ),
          }
        : {}),
      ...(d.linksRead ? { meetings: <MeetingCell ctx={ctx} row={row} rights={rights} /> } : {}),
    };
  };
}
