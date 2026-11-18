/**
 * Panneau « Outlook » de l'écran d'une réunion (chantier CONN-M365 ; UC-29, UC-32 ; point d'extension `meetingPanels`) :
 * inviter les participants par Outlook et envoyer un courriel (par exemple le compte rendu) depuis le compte Microsoft 365
 * de la personne. Toujours en deux temps : **aperçu exact**, puis envoi avec **accord explicite** ; un accord ne sert
 * qu'une fois ; la trace garde les destinataires et l'objet, jamais le texte.
 *
 * Le panneau ne rend rien tant qu'aucun compte Microsoft 365 n'est connecté sur ce poste (aucun bruit dans l'écran).
 */
import { useId, useState } from 'react';
import type { M365Account, M365InvitePreview, MailSendPreview } from '../../../../core/contracts/api/connectors';
import { invitationDefaults } from '../../../../core/connectors/microsoft/invitation';
import { findType } from '../../../../core/domain/method-model';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { Button, ErrorBanner, FormField, formatDateTime } from '../../../components/ui';
import { plural } from '../../../components/text';
import type { MeetingPanelContext } from '../../types';
import { splitAddresses, useRun } from './shared';

function Invite({ ctx, account, onSent }: { ctx: MeetingPanelContext; account: M365Account; onSent: () => void }) {
  const uid = useId();
  const meeting = ctx.project.items.find((i) => i.id === ctx.meetingId);
  const roles = meeting ? findType(ctx.project.method.definition, meeting.typeKey)?.roles : undefined;
  // Jour et heures repris de la réunion ; sans heure dans la réunion, aucune n'est inventée : elle est à saisir.
  const defaults = invitationDefaults(roles?.date ? meeting?.fields[roles.date] : undefined);
  const [subject, setSubject] = useState(meeting?.title ?? '');
  const [date, setDate] = useState(defaults.date);
  const [start, setStart] = useState(defaults.start);
  const [end, setEnd] = useState(defaults.end);
  const [location, setLocation] = useState('');
  const [attendees, setAttendees] = useState('');
  const [body, setBody] = useState('');
  const [preview, setPreview] = useState<M365InvitePreview | null>(null);
  const [consent, setConsent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, error, run] = useRun();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const input = {
    id: account.id,
    projectId: ctx.project.project.id,
    meetingId: ctx.meetingId,
    subject: subject.trim(),
    body,
    start: `${date}T${start}`,
    end: `${date}T${end}`,
    timeZone,
    ...(location.trim() ? { location: location.trim() } : {}),
    attendees: splitAddresses(attendees),
  };
  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPreview(null);
    setConsent(false);
  };
  return (
    <fieldset className="connectors-fieldset" data-m365-invite>
      <legend>Inviter par Outlook</legend>
      <FormField label="Objet" htmlFor={`${uid}-subject`}>
        <input id={`${uid}-subject`} value={subject} onChange={(e) => edit(setSubject)(e.target.value)} />
      </FormField>
      <FormField label="Date" htmlFor={`${uid}-date`}>
        <input id={`${uid}-date`} type="date" value={date} onChange={(e) => edit(setDate)(e.target.value)} />
      </FormField>
      <FormField label="Début" htmlFor={`${uid}-start`} hint={`Heures de ce poste (${timeZone}).${defaults.start ? '' : ' La réunion n’a pas d’heure dans Project OS : saisissez-la.'}`}>
        <input id={`${uid}-start`} type="time" value={start} onChange={(e) => edit(setStart)(e.target.value)} />
      </FormField>
      <FormField label="Fin" htmlFor={`${uid}-end`}>
        <input id={`${uid}-end`} type="time" value={end} onChange={(e) => edit(setEnd)(e.target.value)} />
      </FormField>
      <FormField label="Lieu" htmlFor={`${uid}-location`}>
        <input id={`${uid}-location`} value={location} onChange={(e) => edit(setLocation)(e.target.value)} />
      </FormField>
      <FormField label="Invités" htmlFor={`${uid}-attendees`} hint="Adresses séparées par des virgules.">
        <input id={`${uid}-attendees`} value={attendees} onChange={(e) => edit(setAttendees)(e.target.value)} />
      </FormField>
      <FormField label="Texte de l’invitation" htmlFor={`${uid}-body`}>
        <textarea id={`${uid}-body`} rows={4} value={body} onChange={(e) => edit(setBody)(e.target.value)} />
      </FormField>
      <Button disabled={busy || !subject.trim() || !date || !start || !end || !attendees.trim()} onClick={() => void run(async () => { setConsent(false); setNotice(null); setPreview(await call('connectors.m365InvitePreview', input)); })}>
        Voir l’invitation exacte
      </Button>
      {preview && (
        <div aria-label="Invitation exacte" className="connectors-mail-preview">
          <p className="small">
            Envoyée depuis {preview.from} par {preview.destination} — {plural(preview.attendees.length, 'invité', 'invités')} : {preview.attendees.join(', ')} — le {preview.start.replace('T', ' de ')} à {preview.end.slice(11)} ({preview.timeZone}) — {preview.size} octets. Outlook crée l’événement dans votre agenda et envoie l’invitation.
          </p>
          <pre className="small">{preview.request}</pre>
          <label className="connectors-check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> J’accepte que cette invitation soit envoyée à ces personnes depuis mon compte.
          </label>
          <Button
            variant="primary"
            disabled={busy || !consent}
            onClick={() =>
              void run(async () => {
                await call('connectors.m365InviteSend', { ...input, fingerprint: preview.fingerprint, consent: true });
                setPreview(null);
                setConsent(false);
                setNotice(`Invitation « ${preview.subject} » envoyée.`);
                onSent();
              })
            }
          >
            Envoyer l’invitation
          </Button>
        </div>
      )}
      {notice && (
        <p role="status" className="small">
          {notice}
        </p>
      )}
      <ErrorBanner error={error} />
    </fieldset>
  );
}

function Mail({ ctx, account, onSent }: { ctx: MeetingPanelContext; account: M365Account; onSent: () => void }) {
  const uid = useId();
  const meeting = ctx.project.items.find((i) => i.id === ctx.meetingId);
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState(meeting ? `Compte rendu — ${meeting.title}` : '');
  const [body, setBody] = useState('');
  const [preview, setPreview] = useState<MailSendPreview | null>(null);
  const [consent, setConsent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, error, run] = useRun();
  const input = { id: account.id, projectId: ctx.project.project.id, meetingId: ctx.meetingId, to: splitAddresses(to), subject: subject.trim(), body };
  const edit = (set: (v: string) => void) => (v: string) => {
    set(v);
    setPreview(null);
    setConsent(false);
  };
  return (
    <fieldset className="connectors-fieldset" data-m365-mail>
      <legend>Envoyer un courriel depuis mon compte</legend>
      <FormField label="Destinataires" htmlFor={`${uid}-to`} hint="Adresses séparées par des virgules.">
        <input id={`${uid}-to`} value={to} onChange={(e) => edit(setTo)(e.target.value)} />
      </FormField>
      <FormField label="Objet" htmlFor={`${uid}-subject`}>
        <input id={`${uid}-subject`} value={subject} onChange={(e) => edit(setSubject)(e.target.value)} />
      </FormField>
      <FormField label="Texte" htmlFor={`${uid}-body`} hint="Collez ici le compte rendu ou le texte à envoyer : il est envoyé tel quel, en texte brut.">
        <textarea id={`${uid}-body`} rows={6} value={body} onChange={(e) => edit(setBody)(e.target.value)} />
      </FormField>
      <Button disabled={busy || !to.trim() || !subject.trim() || !body.trim()} onClick={() => void run(async () => { setConsent(false); setNotice(null); setPreview(await call('connectors.m365MailPreview', input)); })}>
        Voir le message exact
      </Button>
      {preview && (
        <div aria-label="Message exact" className="connectors-mail-preview">
          <p className="small">
            Envoyé depuis {preview.from} par {preview.destination} — {plural(preview.to.length, 'destinataire', 'destinataires')} — {preview.size} octets
          </p>
          <pre className="small">{preview.message}</pre>
          <label className="connectors-check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> J’accepte que ce message soit envoyé à ces destinataires depuis mon compte.
          </label>
          <Button
            variant="primary"
            disabled={busy || !consent}
            onClick={() =>
              void run(async () => {
                await call('connectors.m365MailSend', { ...input, fingerprint: preview.fingerprint, consent: true });
                setPreview(null);
                setConsent(false);
                setNotice(`Message « ${preview.subject} » envoyé.`);
                onSent();
              })
            }
          >
            Envoyer
          </Button>
        </div>
      )}
      {notice && (
        <p role="status" className="small">
          {notice}
        </p>
      )}
      <ErrorBanner error={error} />
    </fieldset>
  );
}

export function MicrosoftMeetingPanel({ ctx }: { ctx: MeetingPanelContext }) {
  const uid = useId();
  const accounts = useQuery(() => call('connectors.m365Accounts'), []);
  const projectId = ctx.project.project.id;
  const sends = useQuery(() => call('connectors.m365Sends', { projectId }), [projectId]);
  const [accountId, setAccountId] = useState('');
  const connected = (accounts.data ?? []).filter((a) => a.mine && a.state === 'connected' && (a.uses.invitation || a.uses.mail));
  // Aucun compte connecté relié par le compte actif (ou lecture refusée par ses droits) : le panneau ne rend rien.
  if (connected.length === 0) return null;
  const account = connected.find((a) => a.id === accountId) ?? connected[0]!;
  const mine = (sends.data ?? []).filter((s) => s.meetingId === ctx.meetingId);
  return (
    <section className="card" aria-label="Outlook : invitation et courriel pour cette réunion" data-m365-meeting={ctx.meetingId}>
      <h3>Outlook</h3>
      {connected.length > 1 && (
        <FormField label="Compte Microsoft 365" htmlFor={`${uid}-account`}>
          <select id={`${uid}-account`} value={account.id} onChange={(e) => setAccountId(e.target.value)}>
            {connected.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label} ({a.username})
              </option>
            ))}
          </select>
        </FormField>
      )}
      <p className="small">Depuis le compte {account.username}. Rien n’est envoyé sans l’aperçu exact et votre accord.</p>
      {!ctx.editable && <p className="small">Cette réunion est annulée : aucun envoi n’est proposé.</p>}
      {ctx.editable && account.uses.invitation && <Invite key={`i-${account.id}`} ctx={ctx} account={account} onSent={sends.reload} />}
      {ctx.editable && account.uses.mail && <Mail key={`m-${account.id}`} ctx={ctx} account={account} onSent={sends.reload} />}
      {mine.length > 0 && (
        <details>
          <summary>Envois pour cette réunion ({mine.length})</summary>
          <ul className="small">
            {mine.map((s) => (
              <li key={s.id}>
                {formatDateTime(s.at)} par {s.by} — {s.kind === 'invitation' ? 'invitation' : 'courriel'} « {s.subject} » à {s.recipients.join(', ')} — {s.outcome === 'sent' ? 'envoyé' : `échec : ${s.error ?? ''}`}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
