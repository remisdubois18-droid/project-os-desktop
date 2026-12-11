/**
 * Bloc « Envois » de l'écran d'une réunion (mandat D-288, tranche envois ; L2bis-E7 et E5 sans donnée personnelle
 * nouvelle) : **une seule liste** des envois de la réunion, par la messagerie du projet comme par Outlook — date, voie,
 * genre, objet, destinataires, version du compte rendu envoyée, issue — et, d'un clic, la reprise des destinataires d'un
 * envoi dans les formulaires d'envoi ouverts de la réunion (`recipients-reuse.ts`).
 *
 * Lectures sans trace (`callIfAllowed`) : comptes de messagerie du projet, traces de chaque compte, traces Outlook du
 * projet ; une lecture non permise à ce compte est omise, jamais tentée « pour voir ». Seules les traces rattachées à la
 * réunion sont montrées (`meetingSends`, noyau). Rien n'est rendu tant qu'aucun envoi n'est rattaché à la réunion.
 * Relu à chaque avis sur une messagerie, un compte ou un envoi Outlook, un compte ou un droit (`access.*`).
 */
import { useState } from 'react';
import type { MailSendTrace } from '../../../core/contracts/api/connectors';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { meetingSends, OUTCOME_UNKNOWN, sendOutcomeLabel, type MeetingSend } from '../../../core/connectors/send-choice';
import { useQuery } from '../../api/hooks';
import { callIfAllowed } from '../permissions';
import { Badge, Button, ErrorBanner, formatDateTime } from '../ui';
import { offerRecipients, useRecipientTargets } from './recipients-reuse';

/** Envois de la réunion lus sans trace ; une lecture non permise est omise. */
export async function loadMeetingSends(projectId: string, meetingId: string): Promise<MeetingSend[]> {
  const accounts = (await callIfAllowed('connectors.mailAccounts', { projectId }, projectId)) ?? [];
  const mail: {
    account: { id: string; label: string };
    sends: MailSendTrace[];
  }[] = [];
  for (const a of accounts.filter((x) => x.projectId === projectId)) {
    const sends = await callIfAllowed('connectors.mailSends', { id: a.id }, projectId);
    if (sends) mail.push({ account: { id: a.id, label: a.label }, sends });
  }
  const outlook = (await callIfAllowed('connectors.m365Sends', { projectId }, projectId)) ?? [];
  return meetingSends(meetingId, mail, outlook);
}

/** Avis après lequel la liste est relue. */
export function sendsNotice(notices: readonly Pick<ChangeNotice, 'action' | 'entityKind'>[]): boolean {
  return notices.some(
    (n) => n.entityKind === 'mail_account' || n.entityKind === 'm365_account' || n.entityKind === 'm365_send' || n.action.startsWith('access.') || n.entityKind.startsWith('access_'),
  );
}

export function MeetingSends({ projectId, meetingId }: { projectId: string; meetingId: string }) {
  const sends = useQuery(() => loadMeetingSends(projectId, meetingId), [projectId, meetingId], sendsNotice);
  const rows = sends.data ?? [];
  if (sends.error) return <ErrorBanner error={sends.error} />;
  if (rows.length === 0) return null;
  return <MeetingSendsList meetingId={meetingId} rows={rows} />;
}

/** Liste rendue, une fois les envois lus. Exportée pour les essais de rendu. */
export function MeetingSendsList({ meetingId, rows }: { meetingId: string; rows: readonly MeetingSend[] }) {
  const targets = useRecipientTargets(meetingId);
  const [notice, setNotice] = useState<string | null>(null);
  const reuse = (s: MeetingSend) => {
    const filled = offerRecipients(meetingId, s.recipients);
    setNotice(
      filled.length
        ? `Destinataires repris dans : ${filled.join(', ')}. Vérifiez-les : rien ne part sans l’aperçu exact et votre accord.`
        : 'Aucun formulaire d’envoi n’est ouvert pour cette réunion.',
    );
  };
  return (
    <section className="card meetings-sends" aria-labelledby={`envois-${meetingId}`} data-meeting-sends={meetingId}>
      <h3 id={`envois-${meetingId}`}>Envois ({rows.length})</h3>
      <p className="small muted">Messagerie du projet et Outlook. Les traces gardent les destinataires et l’objet, jamais le texte.</p>
      <ul className="small">
        {rows.map((send) => (
          <li key={`${send.route}-${send.id}`} data-meeting-send={send.outcome} data-send-route={send.route}>
            <strong>{formatDateTime(send.at)}</strong> — {send.via}, {send.kind === 'invitation' ? 'invitation' : 'courriel'} « {send.subject} » par {send.by}{' '}
            <Badge tone={send.outcome === 'sent' ? 'success' : 'warning'}>{send.outcome === 'sent' ? 'Envoyé' : (send.error ?? '').startsWith(OUTCOME_UNKNOWN) ? 'Issue inconnue' : 'Échec'}</Badge>
            <div className="small" data-send-recipients>
              {send.recipients.length > 1 ? 'Destinataires' : 'Destinataire'} : {send.recipients.join(', ')}
            </div>
            <div className="small" data-send-minutes>
              {send.minutesVersion !== null ? `${send.outcome === 'sent' ? 'Compte rendu envoyé' : 'Compte rendu joint'} : version ${send.minutesVersion} (${send.attachment})` : send.attachment ? `Pièce jointe : ${send.attachment}` : 'Sans compte rendu joint'}
            </div>
            {send.outcome === 'failed' && (
              <div className="small" data-send-outcome>
                {sendOutcomeLabel(send)}
              </div>
            )}
            {targets !== '' && (
              <div>
                <Button size="sm" onClick={() => reuse(send)}>
                  Reprendre ces destinataires
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {notice && (
        <p role="status" className="small" data-send-reused>
          {notice}
        </p>
      )}
    </section>
  );
}
