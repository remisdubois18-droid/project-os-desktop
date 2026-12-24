/**
 * Panneau « Inviter par la messagerie du projet » de l'écran d'une réunion (audit du 2026-12-11, constat INT-04, US-021,
 * D-353). Jusqu'ici seul Outlook (Microsoft 365) envoyait une invitation ; sans compte Microsoft 365, la personne n'avait
 * aucun moyen d'inviter depuis Project OS. Ce panneau envoie, par la messagerie du projet (SMTP), un message qui porte
 * l'invitation (`text/calendar; method=REQUEST`) : Outlook, Thunderbird ou Gmail la montrent comme une invitation à
 * accepter ou refuser.
 *
 * Aucune voie nouvelle : `connectors.mailPreviewSend` puis `connectors.mailSend` avec le champ `invitation`, aperçu exact
 * et accord explicite (boîte commune `components/send-by-mail/consent.ts`, mêmes règles que l'envoi du compte rendu).
 * Le panneau ne rend rien sans messagerie du projet. Date, heures, lieu et lien suivent la réunion tant que la personne n'y a
 * pas touché (`invitationFields`, la même règle que pour Outlook).
 */
import { useEffect, useId, useRef, useState } from 'react';
import { invitationFields, invitationHoursHint, invitationMeeting, invitationSpan, typeInvitation, type InvitationField, type InvitationMeeting, type InvitationTyped } from '../../../core/connectors/microsoft/invitation';
import { recipientsOf, type SendRoute } from '../../../core/connectors/send-choice';
import { findType } from '../../../core/domain/method-model';
import { call, toApiError, type ApiError } from '../../api/client';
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
  return <MeetingInvitationMail ctx={ctx} routes={smtp} />;
}

/** Lit la réunion (heures, lien) seulement quand le panneau a une voie d'envoi. */
function MeetingInvitationMail({ ctx, routes }: { ctx: MeetingPanelContext; routes: SendRoute[] }) {
  const item = ctx.project.items.find((i) => i.id === ctx.meetingId);
  const detail = useQuery(() => call('meetings.get', { meetingId: ctx.meetingId }), [ctx.meetingId]);
  const meeting = invitationMeeting(item && findType(ctx.project.method.definition, item.typeKey), item, detail);
  return (
    <InvitationMailForm
      projectId={ctx.project.project.id}
      meetingId={ctx.meetingId}
      meetingTitle={item?.title ?? ''}
      meetingDate={meeting.date}
      hours={meeting.hours}
      place={meeting.place}
      accessLink={meeting.accessLink}
      editable={ctx.editable}
      routes={routes}
      timeZone={Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'}
    />
  );
}

/** Contenu du panneau, une fois les voies lues. Exporté pour les essais de rendu. */
export function InvitationMailForm(props: {
  projectId?: string | undefined;
  meetingId: string;
  meetingTitle: string;
  /** Valeur du champ de date de la réunion. */
  meetingDate: unknown;
  hours?: InvitationMeeting['hours'];
  place?: string;
  accessLink?: string | null;
  editable: boolean;
  routes: SendRoute[];
  /** Fuseau de ce poste ; celui de la réunion passe avant. */
  timeZone: string;
}) {
  const uid = useId();
  const meeting: InvitationMeeting = { date: props.meetingDate, hours: props.hours ?? null, place: props.place ?? '', accessLink: props.accessLink ?? null };
  const [chosen, setChosen] = useState('');
  const [toText, setToText] = useState('');
  const [subject, setSubject] = useState(props.meetingTitle);
  const [typed, setTyped] = useState<InvitationTyped>({});
  const [state, setState] = useState<SendState>(NOTHING);
  const currentKey = useRef('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const route = props.routes.find((r) => r.accountId === chosen) ?? props.routes[0]!;
  const to = recipientsOf(toText);
  const { date, start, end, timeZone, location, body } = invitationFields(meeting, typed, props.timeZone);
  const edit = (field: InvitationField, value: string) => setTyped((t) => typeInvitation(t, field, value, timeZone));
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
      invitation: { start: span.start, end: span.end, timeZone, ...(location.trim() ? { location: location.trim() } : {}) },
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
          <FormField label="Date" htmlFor={`${uid}-date`}>
            <input id={`${uid}-date`} type="date" value={date} onChange={(e) => edit('date', e.target.value)} />
          </FormField>
          <FormField label="Début" htmlFor={`${uid}-start`} hint={invitationHoursHint(meeting, timeZone, props.timeZone)}>
            <input id={`${uid}-start`} type="time" value={start} onChange={(e) => edit('start', e.target.value)} />
          </FormField>
          <FormField label="Fin" htmlFor={`${uid}-end`} hint={span.nextDay ? 'La réunion finit le lendemain.' : undefined}>
            <input id={`${uid}-end`} type="time" value={end} onChange={(e) => edit('end', e.target.value)} />
          </FormField>
          <FormField label="Lieu" htmlFor={`${uid}-location`} hint="Salle, adresse ou lien de la visioconférence.">
            <input id={`${uid}-location`} value={location} onChange={(e) => edit('location', e.target.value)} />
          </FormField>
          <FormField label="Texte de l’invitation" htmlFor={`${uid}-body`}>
            <textarea id={`${uid}-body`} rows={4} value={body} onChange={(e) => edit('body', e.target.value)} />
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
