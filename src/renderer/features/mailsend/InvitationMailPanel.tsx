/**
 * Panneau « Inviter par la messagerie du projet » de l'écran d'une réunion (audit du 2026-12-11, constat INT-04, US-021,
 * D-353). Jusqu'ici seul Outlook (Microsoft 365) envoyait une invitation ; sans compte Microsoft 365, la personne n'avait
 * aucun moyen d'inviter depuis Project OS. Ce panneau envoie, par la messagerie du projet (SMTP), un message qui porte
 * l'invitation (`text/calendar; method=REQUEST`) : Outlook, Thunderbird ou Gmail la montrent comme une invitation à
 * accepter ou refuser.
 *
 * Aucune voie nouvelle : `connectors.mailPreviewSend` puis `connectors.mailSend` avec le champ `invitation`, aperçu exact
 * et accord explicite (boîte commune `components/send-by-mail/consent.ts`, mêmes règles que l'envoi du compte rendu).
 * Le panneau ne rend rien sans messagerie du projet.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { invitationDefaults, invitationSpan } from '../../../core/connectors/microsoft/invitation';
import { recipientsOf, type SendRoute } from '../../../core/connectors/send-choice';
import { findType } from '../../../core/domain/method-model';
import { toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { afterInput, askPreview, attemptSend, consentOf, inputKeyOf, NOTHING, previewOf, withConsent, type SendInput, type SendState } from '../../components/send-by-mail/consent';
import { AddParticipants } from '../../components/send-by-mail/AddParticipants';
import { ExactPreview } from '../../components/send-by-mail/ExactPreview';
import { useRecipientsTarget } from '../../components/send-by-mail/recipients-reuse';
import { loadSendRoutes, routesNotice } from '../../components/send-by-mail/routes';
import '../../components/send-by-mail/send-by-mail.css';
import { Button, ErrorBanner, FormField } from '../../components/ui';
import { InvitationGuests } from './InvitationGuests';
import type { MeetingPanelContext } from '../types';

export function InvitationMailPanel({ ctx }: { ctx: MeetingPanelContext }) {
  const projectId = ctx.project.project.id;
  const routes = useQuery(() => loadSendRoutes(projectId), [projectId], routesNotice);
  const smtp = (routes.data?.routes ?? []).filter((r) => r.kind === 'smtp');
  if (smtp.length === 0) return null;
  const meeting = ctx.project.items.find((i) => i.id === ctx.meetingId);
  const roles = meeting ? findType(ctx.project.method.definition, meeting.typeKey)?.roles : undefined;
  return (
    <InvitationMailForm
      projectId={projectId}
      meetingId={ctx.meetingId}
      meetingTitle={meeting?.title ?? ''}
      meetingDate={roles?.date ? meeting?.fields[roles.date] : undefined}
      editable={ctx.editable}
      routes={smtp}
      timeZone={Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'}
    />
  );
}

/** Contenu du panneau, une fois les voies lues. Exporté pour les essais de rendu. */
export function InvitationMailForm(props: {
  projectId?: string | undefined;
  meetingId: string;
  meetingTitle: string;
  /** Valeur du champ de date de la réunion : jour et, s'il y en a, heure proposés (`invitationDefaults`). */
  meetingDate: unknown;
  editable: boolean;
  routes: SendRoute[];
  timeZone: string;
}) {
  const uid = useId();
  const defaults = invitationDefaults(props.meetingDate);
  const [chosen, setChosen] = useState('');
  const [toText, setToText] = useState('');
  const [subject, setSubject] = useState(props.meetingTitle);
  const [date, setDate] = useState(defaults.date);
  const [start, setStart] = useState(defaults.start);
  const [end, setEnd] = useState(defaults.end);
  const [location, setLocation] = useState('');
  const [body, setBody] = useState('');
  const [state, setState] = useState<SendState>(NOTHING);
  const currentKey = useRef('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const route = props.routes.find((r) => r.accountId === chosen) ?? props.routes[0]!;
  const to = recipientsOf(toText);
  const span = invitationSpan(date, start, end);
  const ready = subject.trim() !== '' && date !== '' && start !== '' && end !== '' && to.length > 0;
  const what: SendInput = {
    kind: 'smtp',
    input: {
      id: route.accountId,
      to,
      subject: subject.trim(),
      // Le texte est exigé par l'envoi : sans saisie, le titre de la réunion le remplace.
      body: body.trim() ? body : subject.trim() || ' ',
      meetingId: props.meetingId,
      invitation: { start: span.start, end: span.end, timeZone: props.timeZone, ...(location.trim() ? { location: location.trim() } : {}) },
    },
  };
  const inputKey = inputKeyOf(what);
  currentKey.current = inputKey;
  const preview = previewOf(state, inputKey);
  const consent = consentOf(state, inputKey);

  useRecipientsTarget(props.meetingId, 'Inviter par la messagerie du projet', (r) => setToText(r.join(', ')), props.editable);
  useEffect(() => setState((s) => afterInput(s, inputKey)), [inputKey]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  const requestPreview = () =>
    run(async () => {
      if (!ready) return;
      setNotice(null);
      setState(NOTHING);
      const next = await askPreview(inputKey, what);
      setState(afterInput(next, currentKey.current));
    });
  const send = () =>
    run(async () => {
      const attempt = await attemptSend(state, inputKey, what);
      setState(attempt.state);
      if (attempt.error) throw attempt.error;
      if (!attempt.sent) return;
      setToText('');
      setNotice(`Invitation « ${attempt.sent.data.subject} » envoyée.`);
    });

  return (
    <section className="card" aria-label="Messagerie du projet : invitation à cette réunion" data-mailsend-invite={props.meetingId}>
      <h3>Inviter par la messagerie du projet</h3>
      {!props.editable ? (
        <p className="small">Cette réunion est annulée : aucun envoi n’est proposé.</p>
      ) : (
        <div className="send-mail" role="group" aria-label="Inviter par la messagerie du projet">
          <p className="small">Les invités reçoivent une invitation qu’ils peuvent accepter ou refuser dans leur agenda (Outlook, Thunderbird, Gmail…). Rien n’est envoyé sans l’aperçu exact et votre accord.</p>
          {props.routes.length > 1 ? (
            <FormField label="Envoyer par" htmlFor={`${uid}-route`}>
              <select id={`${uid}-route`} value={route.accountId} onChange={(e) => setChosen(e.target.value)}>
                {props.routes.map((r) => (
                  <option key={r.accountId} value={r.accountId}>
                    {r.label}
                  </option>
                ))}
              </select>
            </FormField>
          ) : (
            <p className="small">Envoi par : {route.label}</p>
          )}
          <FormField label="Invités" htmlFor={`${uid}-to`} hint="Adresses complètes, séparées par des virgules.">
            <input id={`${uid}-to`} value={toText} autoComplete="off" onChange={(e) => setToText(e.target.value)} />
          </FormField>
          {props.projectId && <AddParticipants projectId={props.projectId} meetingId={props.meetingId} value={toText} onChange={setToText} disabled={busy} />}
          <FormField label="Objet" htmlFor={`${uid}-subject`}>
            <input id={`${uid}-subject`} value={subject} onChange={(e) => setSubject(e.target.value)} />
          </FormField>
          <div className="send-mail-line">
            <FormField label="Date" htmlFor={`${uid}-date`}>
              <input id={`${uid}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </FormField>
            <FormField label="Début" htmlFor={`${uid}-start`} hint={`Heures de ce poste (${props.timeZone}).${defaults.start ? '' : ' La réunion n’a pas d’heure dans Project OS : saisissez-la.'}`}>
              <input id={`${uid}-start`} type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            </FormField>
            <FormField label="Fin" htmlFor={`${uid}-end`} hint={span.nextDay ? 'La réunion finit le lendemain.' : undefined}>
              <input id={`${uid}-end`} type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
            </FormField>
          </div>
          <FormField label="Lieu" htmlFor={`${uid}-location`} hint="Salle, adresse ou lien de la visioconférence.">
            <input id={`${uid}-location`} value={location} onChange={(e) => setLocation(e.target.value)} />
          </FormField>
          <FormField label="Texte de l’invitation" htmlFor={`${uid}-body`}>
            <textarea id={`${uid}-body`} rows={4} value={body} onChange={(e) => setBody(e.target.value)} />
          </FormField>
          <div className="send-mail-actions">
            <Button disabled={busy || !ready} onClick={() => void requestPreview()}>
              Voir l’invitation exacte
            </Button>
          </div>
          {preview && <ExactPreview preview={preview} consent={consent} busy={busy} onConsent={(checked) => setState((st) => withConsent(st, inputKey, checked))} onSend={() => void send()} />}
          {notice && (
            <p role="status" className="small" data-send-mail-sent>
              {notice}
            </p>
          )}
          <ErrorBanner error={error} />
        </div>
      )}
      {props.projectId && <InvitationGuests key={route.accountId} accountId={route.accountId} meetingId={props.meetingId} />}
    </section>
  );
}
