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
import { invitationText, meetingWhen } from '../../../core/connectors/invitation-when';
import { invitationSpan } from '../../../core/connectors/microsoft/invitation';
import { recipientsOf, type SendRoute } from '../../../core/connectors/send-choice';
import type { MeetingHours } from '../../../core/contracts/api/meetings';
import { findType } from '../../../core/domain/method-model';
import { toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { afterInput, askPreview, attemptSend, consentOf, inputKeyOf, NOTHING, previewOf, withConsent, type SendInput, type SendState } from '../../components/send-by-mail/consent';
import { AddParticipants } from '../../components/send-by-mail/AddParticipants';
import { ExactPreview } from '../../components/send-by-mail/ExactPreview';
import { InvitationGap, postZone, useInvitationTimes, useMeetingForInvitation } from '../../components/send-by-mail/invitation-when';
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
  return <Invite ctx={ctx} routes={smtp} />;
}

/** La réunion n'est lue que si une messagerie peut envoyer. */
function Invite({ ctx, routes }: { ctx: MeetingPanelContext; routes: SendRoute[] }) {
  const meeting = ctx.project.items.find((i) => i.id === ctx.meetingId);
  const own = useMeetingForInvitation({ meetingId: ctx.meetingId, type: meeting ? findType(ctx.project.method.definition, meeting.typeKey) : undefined, fields: meeting?.fields });
  return (
    <InvitationMailForm
      projectId={ctx.project.project.id}
      meetingId={ctx.meetingId}
      meetingTitle={meeting?.title ?? ''}
      meetingDate={own.date}
      meetingHours={own.hours}
      meetingReading={own.reading}
      meetingPlace={own.place}
      accessLink={own.accessLink}
      editable={ctx.editable}
      routes={routes}
      timeZone={postZone()}
    />
  );
}

/** Contenu du panneau, une fois les voies lues. Exporté pour les essais de rendu. */
export function InvitationMailForm(props: {
  projectId?: string | undefined;
  meetingId: string;
  meetingTitle: string;
  /** Valeur du champ de date de la réunion, ses heures, leur lecture et son lieu (`invitation-when.ts`). */
  meetingDate: unknown;
  meetingHours?: MeetingHours | null;
  meetingReading?: 'reading' | 'unreadable' | null;
  meetingPlace?: string;
  accessLink?: string | null;
  editable: boolean;
  routes: SendRoute[];
  /** Fuseau de ce poste. */
  timeZone: string;
}) {
  const uid = useId();
  const times = useInvitationTimes(meetingWhen({ date: props.meetingDate, hours: props.meetingHours, reading: props.meetingReading, stationZone: props.timeZone }), props.timeZone);
  const { date, start, end, timeZone } = times.when;
  const [chosen, setChosen] = useState('');
  const [toText, setToText] = useState('');
  const [subject, setSubject] = useState(props.meetingTitle);
  // `null` : lieu de la réunion, suivi tant que la personne n'y touche pas.
  const [typedPlace, setTypedPlace] = useState<string | null>(null);
  const location = typedPlace ?? props.meetingPlace ?? '';
  // `null` : texte proposé, qui suit l'horaire et le lieu tant que la personne n'y touche pas.
  const [typedBody, setTypedBody] = useState<string | null>(null);
  const [state, setState] = useState<SendState>(NOTHING);
  const currentKey = useRef('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const route = props.routes.find((r) => r.accountId === chosen) ?? props.routes[0]!;
  const to = recipientsOf(toText);
  const span = invitationSpan(date, start, end);
  const body = typedBody ?? invitationText({ subject, span, timeZone, location, accessLink: props.accessLink ?? null });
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
        <p className="small">Cette réunion est annulée : aucune nouvelle invitation.</p>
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
              <input id={`${uid}-date`} type="date" value={date} onChange={(e) => times.set({ date: e.target.value })} />
            </FormField>
            <FormField label="Début" htmlFor={`${uid}-start`} hint={times.hint}>
              <input id={`${uid}-start`} type="time" value={start} onChange={(e) => times.set({ start: e.target.value })} />
            </FormField>
            <FormField label="Fin" htmlFor={`${uid}-end`} hint={span.nextDay ? 'La réunion finit le lendemain.' : undefined}>
              <input id={`${uid}-end`} type="time" value={end} onChange={(e) => times.set({ end: e.target.value })} />
            </FormField>
          </div>
          <InvitationGap times={times} disabled={busy} />
          <FormField label="Lieu" htmlFor={`${uid}-location`} hint="Salle, adresse ou lien de la visioconférence.">
            <input id={`${uid}-location`} value={location} onChange={(e) => setTypedPlace(e.target.value)} />
          </FormField>
          <FormField label="Texte de l’invitation" htmlFor={`${uid}-body`}>
            <textarea id={`${uid}-body`} rows={4} value={body} onChange={(e) => setTypedBody(e.target.value)} />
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
      {props.projectId && <InvitationGuests key={route.accountId} accountId={route.accountId} meetingId={props.meetingId} onCancelling={() => setNotice(null)} />}
    </section>
  );
}
