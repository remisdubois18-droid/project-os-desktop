/**
 * Invités d'une réunion, d'après les invitations parties par la messagerie du projet (D-588) : réponses lues sur demande dans
 * la boîte (lecture seule, rien n'est gardé) et annulation, pour tous ou pour une personne, après aperçu exact et accord.
 * Montré aussi quand la réunion est annulée : c'est alors que les invités sont à prévenir. Rien ne s'affiche sans invitation.
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { GuestReply } from '../../../core/connectors/mail/invited';
import type { MailReplies } from '../../../core/contracts/api/connectors-canaux';
import { useQuery } from '../../api/hooks';
import { afterInput, askPreview, attemptSend, consentOf, inputKeyOf, NOTHING, previewOf, withConsent, type SendInput, type SendState } from '../../components/send-by-mail/consent';
import { ExactPreview } from '../../components/send-by-mail/ExactPreview';
import { loadInvitation, loadReplies } from '../../components/send-by-mail/guests';
import { routesNotice } from '../../components/send-by-mail/routes';
import { Badge, Button, ErrorBanner, FormField, formatDateTime } from '../../components/ui';
import { useRunner } from '../../components/use-runner';

const REPLIES: Record<GuestReply['status'], { label: string; tone: string }> = {
  accepted: { label: 'Accepté', tone: 'success' },
  declined: { label: 'Refusé', tone: 'danger' },
  tentative: { label: 'Peut-être', tone: 'warning' },
  none: { label: 'Pas de réponse trouvée', tone: 'neutral' },
};

export function InvitationGuests({ accountId, meetingId, onCancelling }: { accountId: string; meetingId: string; /** Une annulation commence : l'avis de l'envoi d'avant n'a plus cours. */ onCancelling?: () => void }) {
  const uid = useId();
  const state = useQuery(() => loadInvitation(accountId, meetingId), [accountId, meetingId], routesNotice);
  const [replies, setReplies] = useState<MailReplies | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [who, setWho] = useState('all');
  const [body, setBody] = useState('');
  const [send, setSend] = useState<SendState>(NOTHING);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, error, run } = useRunner();

  const data = state.data;
  const invited = data?.invited ?? [];
  const dropped = data?.dropped ?? [];
  const uncertain = data?.uncertain ?? [];
  const to = who === 'all' ? invited : who === 'dropped' ? dropped : who === 'uncertain' ? uncertain : invited.filter((a) => a === who);
  const subject = `Annulé : ${data?.subject ?? ''}`.slice(0, 200);
  const what: SendInput = { kind: 'smtp', input: { id: accountId, to: [...to], subject, body: body.trim() ? body : subject, meetingId, cancelInvitation: true } };
  const key = inputKeyOf(what);
  const currentKey = useRef(key);
  currentKey.current = key;
  useEffect(() => setSend((s) => afterInput(s, key)), [key]);
  const preview = previewOf(send, key);

  if (state.error) return <ErrorBanner error={state.error} />;
  // Un refus ou une issue inconnue se dit toujours, même sans invité à montrer.
  if (!data || (invited.length === 0 && !notice && !error)) return null;
  const open = (target: string) => {
    setWho(target);
    setNotice(null);
    setCancelling(true);
    onCancelling?.();
  };
  const submit = () =>
    run(async () => {
      const attempt = await attemptSend(send, key, what);
      setSend(attempt.state);
      if (attempt.error) {
        // Issue inconnue : la trace le dit, la liste est relue pour montrer qui est à vérifier.
        state.reload();
        throw attempt.error;
      }
      if (!attempt.sent) return;
      setNotice(`Annulation envoyée à ${attempt.sent.data.to.join(', ')}.`);
      setCancelling(false);
      setBody('');
      state.reload();
    });
  return (
    <div className="send-mail" role="group" aria-label="Personnes déjà invitées" data-mail-guests>
      {invited.length > 0 && (
        <>
          <h4>Invités ({invited.length})</h4>
          <ul className="small send-mail-guests">
            {invited.map((a) => {
              const r = replies?.replies.find((x) => x.address === a);
              return (
                <li key={a} data-mail-guest={a}>
                  {a} {uncertain.includes(a) && <Badge tone="warning">Annulation : issue inconnue</Badge>} {r && <Badge tone={REPLIES[r.status].tone}>{REPLIES[r.status].label}</Badge>}
                  {r?.outdated && ' — réponse à une invitation plus ancienne'}
                  {r?.otherSender && ' — envoyée depuis une autre adresse, à vérifier'}
                </li>
              );
            })}
          </ul>
          {replies && (
            <p className="small muted">
              Lu dans « {replies.mailbox} » le {formatDateTime(replies.readAt)}. Ces réponses ne sont pas enregistrées.
              {replies.truncated ? ' La boîte contient beaucoup de messages : une réponse ancienne peut manquer.' : ''}
            </p>
          )}
          {dropped.length > 0 && (
            <p className="small" role="status" data-mail-dropped>
              Absents de la dernière invitation, mais pas encore prévenus : {dropped.join(', ')}.{' '}
              <Button size="sm" disabled={busy} onClick={() => open('dropped')}>
                Les prévenir…
              </Button>
            </p>
          )}
          {uncertain.length > 0 && (
            <p className="small" role="status" data-mail-uncertain>
              On ne sait pas si l’annulation est arrivée : {uncertain.join(', ')}. Vérifiez auprès de ces personnes, ou renvoyez l’annulation : la recevoir deux fois ne change rien.{' '}
              {!cancelling && (
                <Button size="sm" disabled={busy} onClick={() => open('uncertain')}>
                  Renvoyer l’annulation…
                </Button>
              )}
            </p>
          )}
          <div className="send-mail-actions">
            {data.mailbox !== null && (
              <Button disabled={busy} onClick={() => void run(async () => setReplies(await loadReplies(accountId, meetingId)))}>
                Lire les réponses
              </Button>
            )}
            {!cancelling && uncertain.length < invited.length && (
              <Button disabled={busy} onClick={() => open('all')}>
                Annuler l’invitation…
              </Button>
            )}
          </div>
        </>
      )}
      {cancelling && invited.length > 0 && (
        <div role="group" aria-label="Annuler l’invitation" className="send-mail-part">
          <FormField label="Personnes à prévenir" htmlFor={`${uid}-who`} hint="La réunion est retirée de leur agenda. Elle reste dans Project OS.">
            <select id={`${uid}-who`} value={who} onChange={(e) => setWho(e.target.value)}>
              <option value="all">Tous les invités ({invited.length})</option>
              {uncertain.length > 0 && <option value="uncertain">Annulation d’issue inconnue ({uncertain.length})</option>}
              {dropped.length > 0 && <option value="dropped">Absents de la dernière invitation ({dropped.length})</option>}
              {invited.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Texte de l’annulation" htmlFor={`${uid}-body`}>
            <textarea id={`${uid}-body`} rows={3} value={body} onChange={(e) => setBody(e.target.value)} />
          </FormField>
          <div className="send-mail-actions">
            <Button disabled={busy || to.length === 0} onClick={() => void run(async () => setSend(afterInput(await askPreview(key, what), currentKey.current)))}>
              Voir l’annulation exacte
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => setCancelling(false)}>
              Fermer
            </Button>
          </div>
          {preview && <ExactPreview preview={preview} consent={consentOf(send, key)} busy={busy} onConsent={(c) => setSend((s) => withConsent(s, key, c))} onSend={() => void submit()} />}
        </div>
      )}
      {notice && (
        <p role="status" className="small" data-mail-cancel-sent>
          {notice}
        </p>
      )}
      <ErrorBanner error={error} />
    </div>
  );
}
