/**
 * Panneau « Outlook » de l'écran d'une réunion (chantiers CONN-M365 et CONN-M365-2 ; UC-29, UC-32 ; point d'extension
 * `meetingPanels`) : inviter les participants par Outlook et envoyer un courriel depuis le compte Microsoft 365 de la
 * personne, avec, si elle le veut, une version **publiée** du compte rendu en pièce jointe (Word ou page web). Toujours en deux temps : **aperçu exact**, puis envoi avec **accord explicite** ; un accord ne sert
 * qu'une fois ; la trace garde les destinataires et l'objet, jamais le texte.
 *
 * Le panneau ne rend rien tant qu'aucun compte Microsoft 365 n'est connecté sur ce poste (aucun bruit dans l'écran).
 */
import { useEffect, useId, useState } from 'react';
import { M365_MINUTES_FORMATS, type M365Account, type M365InvitePreview, type M365MailPreview } from '../../../../core/contracts/api/connectors';
import { invitationText, meetingWhen, requestFacts } from '../../../../core/connectors/invitation-when';
import { invitationSpan } from '../../../../core/connectors/microsoft/invitation';
import { mimeForDisplay } from '../../../../core/connectors/microsoft/mime';
import { minutesReadState, previewBlocked } from '../../../../core/connectors/microsoft/minutes-read';
import { minutesMailBody, publicationDay, recipientsOf } from '../../../../core/connectors/send-choice';
import { toIsoDate } from '../../../../core/domain/dates';
import { findType } from '../../../../core/domain/method-model';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { exceptProjectContent } from '../../../api/refresh';
import { InvitationFactsLine, InvitationGap, postZone, useInvitationTimes, useMeetingForInvitation } from '../../../components/send-by-mail/invitation-when';
import { PhraseRestore, usePhraseBody } from '../../../components/send-by-mail/phrase';
import { useRecipientsTarget } from '../../../components/send-by-mail/recipients-reuse';
import { useMinutesPhrases } from '../../../components/send-by-mail/PhraseSettings';
import { Button, ErrorBanner, FormField, formatDateTime } from '../../../components/ui';
import { plural } from '../../../components/text';
import type { MeetingPanelContext } from '../../types';
import { useRunner } from '../../../components/use-runner';

type M365MinutesFormat = (typeof M365_MINUTES_FORMATS)[number];

function Invite({ ctx, account }: { ctx: MeetingPanelContext; account: M365Account }) {
  const uid = useId();
  const meeting = ctx.project.items.find((i) => i.id === ctx.meetingId);
  // Jour, heures, fuseau et lieu repris de la réunion ; sans heure dans la réunion, aucune n'est inventée : elle est à saisir.
  const own = useMeetingForInvitation({ meetingId: ctx.meetingId, type: meeting ? findType(ctx.project.method.definition, meeting.typeKey) : undefined, fields: meeting?.fields });
  const stationZone = postZone();
  const times = useInvitationTimes(meetingWhen({ ...own, stationZone }), stationZone);
  const { date, start, end, timeZone } = times.when;
  const [subject, setSubject] = useState(meeting?.title ?? '');
  const [typedPlace, setTypedPlace] = useState<string | null>(null);
  const location = typedPlace ?? own.place;
  const [attendees, setAttendees] = useState('');
  // `null` : texte proposé, qui suit l'horaire et le lieu tant que la personne n'y touche pas.
  const [typedBody, setTypedBody] = useState<string | null>(null);
  // D-358 : réunion Teams créée avec l'événement (lien pour rejoindre ajouté par Microsoft à l'invitation).
  const [teams, setTeams] = useState(false);
  const [joinUrl, setJoinUrl] = useState<string | null>(null);
  const [shown, setShown] = useState<{ key: string; data: M365InvitePreview } | null>(null);
  const [consent, setConsent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, error, run } = useRunner();
  const span = invitationSpan(date, start, end);
  const body = typedBody ?? invitationText({ subject, span, timeZone, location, accessLink: own.accessLink });
  const input = {
    id: account.id,
    projectId: ctx.project.project.id,
    meetingId: ctx.meetingId,
    subject: subject.trim(),
    body,
    start: span.start,
    end: span.end,
    timeZone,
    ...(location.trim() ? { location: location.trim() } : {}),
    attendees: recipientsOf(attendees),
    ...(teams ? { teams: true } : {}),
  };
  // Un aperçu et un accord ne valent que pour ce qui a été montré : une saisie, ou un changement de la réunion, les vide.
  const key = JSON.stringify(input);
  const preview = shown?.key === key ? shown.data : null;
  const clear = () => {
    setShown(null);
    setConsent(false);
  };
  useEffect(clear, [key]);
  const facts = preview ? requestFacts(preview.request) : null;
  // Mandat D-288, tranche envois (L2bis-E5) : « Reprendre ces destinataires » remplit aussi les invités.
  useRecipientsTarget(ctx.meetingId, 'Outlook (invitation)', (r) => setAttendees(r.join(', ')));
  return (
    <fieldset className="connectors-fieldset" data-m365-invite>
      <legend>Inviter par Outlook</legend>
      <FormField label="Objet" htmlFor={`${uid}-subject`}>
        <input id={`${uid}-subject`} value={subject} onChange={(e) => setSubject(e.target.value)} />
      </FormField>
      <FormField label="Date" htmlFor={`${uid}-date`}>
        <input id={`${uid}-date`} type="date" value={date} onChange={(e) => times.set({ date: e.target.value })} />
      </FormField>
      <div className="connectors-line">
        <FormField label="Début" htmlFor={`${uid}-start`} hint={times.hint}>
          <input id={`${uid}-start`} type="time" value={start} onChange={(e) => times.set({ start: e.target.value })} />
        </FormField>
        <FormField label="Fin" htmlFor={`${uid}-end`} hint={span.nextDay ? 'La réunion finit le lendemain.' : undefined}>
          <input id={`${uid}-end`} type="time" value={end} onChange={(e) => times.set({ end: e.target.value })} />
        </FormField>
      </div>
      <InvitationGap times={times} disabled={busy} />
      <FormField label="Lieu" htmlFor={`${uid}-location`}>
        <input id={`${uid}-location`} value={location} onChange={(e) => setTypedPlace(e.target.value)} />
      </FormField>
      <FormField label="Invités" htmlFor={`${uid}-attendees`} hint="Adresses séparées par des virgules.">
        <input id={`${uid}-attendees`} value={attendees} onChange={(e) => setAttendees(e.target.value)} />
      </FormField>
      <FormField label="Texte de l’invitation" htmlFor={`${uid}-body`}>
        <textarea id={`${uid}-body`} rows={4} value={body} onChange={(e) => setTypedBody(e.target.value)} />
      </FormField>
      <label className="connectors-check">
        <input type="checkbox" checked={teams} onChange={(e) => setTeams(e.target.checked)} /> Réunion Teams (Microsoft ajoute le lien pour rejoindre à l’invitation de chaque invité)
      </label>
      <Button disabled={busy || !subject.trim() || !date || !start || !end || !attendees.trim()} onClick={() => void run(async () => { setConsent(false); setNotice(null); setShown({ key, data: await call('connectors.m365InvitePreview', input) }); })}>
        Voir l’invitation exacte
      </Button>
      {preview && (
        <div aria-label="Invitation exacte" className="connectors-mail-preview">
          <p className="small">
            Envoyée depuis {preview.from} par {preview.destination} — {plural(preview.attendees.length, 'invité', 'invités')} : {preview.attendees.join(', ')} — {preview.size} octets. Outlook crée l’événement dans votre agenda et envoie l’invitation.
            {preview.teams ? ' Avec une réunion Teams : le lien pour la rejoindre sera créé par Microsoft à l’envoi.' : ''}
          </p>
          {facts && <InvitationFactsLine facts={facts} />}
          <pre className="small">{preview.request}</pre>
          <label className="connectors-check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> J’accepte que cette invitation soit envoyée à ces personnes depuis mon compte.
          </label>
          <Button
            variant="primary"
            disabled={busy || !consent}
            onClick={() =>
              void run(async () => {
                const trace = await call('connectors.m365InviteSend', { ...input, fingerprint: preview.fingerprint, consent: true });
                clear();
                setJoinUrl(trace.joinUrl);
                setNotice(`Invitation « ${preview.subject} » envoyée.${preview.teams && !trace.joinUrl ? ' Microsoft n’a pas rendu de lien Teams : vérifiez l’événement dans Outlook.' : ''}`);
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
      {joinUrl && (
        <FormField label="Lien pour rejoindre la réunion Teams" htmlFor={`${uid}-join`} hint="Déjà envoyé aux invités dans l’invitation.">
          <input id={`${uid}-join`} readOnly value={joinUrl} onFocus={(e) => e.currentTarget.select()} data-m365-join />
        </FormField>
      )}
      <ErrorBanner error={error} />
    </fieldset>
  );
}

const FORMAT_LABELS: Record<M365MinutesFormat, string> = { docx: 'Document Word (.docx)', pdf: 'Document PDF (.pdf)', html: 'Page web (.html)' };
const FORMAT_NAMES: Record<M365MinutesFormat, string> = { docx: 'document Word', pdf: 'document PDF', html: 'page web' };

function Mail({ ctx, account }: { ctx: MeetingPanelContext; account: M365Account }) {
  const uid = useId();
  const meeting = ctx.project.items.find((i) => i.id === ctx.meetingId);
  // Versions publiées du compte rendu de cette réunion : seules elles se joignent (jamais le brouillon).
  const detail = useQuery(() => call('meetings.get', { meetingId: ctx.meetingId }), [ctx.meetingId]);
  const versions = [...(detail.data?.minutesVersions ?? [])].sort((x, y) => y.version - x.version);
  const latest = versions[0]?.version ?? null;
  const minutes = minutesReadState(detail);
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState(meeting ? `Compte rendu — ${meeting.title}` : '');
  // Identifiant, car un numéro peut changer ; `null` : la dernière version publiée (choix par défaut) ; '' : ne rien joindre.
  const [picked, setPicked] = useState<string | null>(null);
  const [format, setFormat] = useState<M365MinutesFormat>('docx');
  const [preview, setPreview] = useState<M365MailPreview | null>(null);
  const [consent, setConsent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, error, run } = useRunner();
  const chosen = picked === '' ? undefined : (versions.find((v) => v.id === picked) ?? versions[0]);
  const version = chosen?.version ?? null;
  // Phrase type de BAO-9 (relance D-264/D-265, R-1 ; Q6 : la même que la messagerie du projet), modifiable ; sans pièce
  // jointe (« Ne rien joindre »), la variante qui n'en parle pas. Le texte la suit tant que la personne n'y a pas touché.
  // R-2 (Q6) : la même phrase réglée (projet, sinon espace) que la messagerie du projet, lue sans trace.
  const phrases = useMinutesPhrases(ctx.project.project.id);
  const text = usePhraseBody(
    minutesMailBody({ projectName: ctx.project.project.name, projectCode: ctx.project.project.code, meetingTitle: meeting?.title ?? '', version, publishedAt: publicationDay(versions.find((v) => v.version === version)?.publishedAt), today: toIsoDate(new Date()) }, phrases),
    phrases.reading,
  );
  const body = text.body;
  const input = {
    id: account.id,
    projectId: ctx.project.project.id,
    meetingId: ctx.meetingId,
    to: recipientsOf(to),
    subject: subject.trim(),
    body,
    ...(version !== null ? { minutes: { version, ...(chosen ? { minutesId: chosen.id } : {}), format } } : {}),
  };
  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPreview(null);
    setConsent(false);
  };
  const piece = preview?.attachment ?? null;
  // Mandat D-288, tranche envois (L2bis-E5) : « Reprendre ces destinataires » du bloc « Envois » remplit ce champ ; comme
  // toute saisie, l'aperçu et l'accord sont vidés.
  useRecipientsTarget(ctx.meetingId, 'Outlook (courriel)', (r) => edit(setTo)(r.join(', ')));
  return (
    <fieldset className="connectors-fieldset" data-m365-mail>
      <legend>Envoyer un courriel depuis mon compte</legend>
      <FormField label="Destinataires" htmlFor={`${uid}-to`} hint="Adresses séparées par des virgules.">
        <input id={`${uid}-to`} value={to} onChange={(e) => edit(setTo)(e.target.value)} />
      </FormField>
      <FormField label="Objet" htmlFor={`${uid}-subject`}>
        <input id={`${uid}-subject`} value={subject} onChange={(e) => edit(setSubject)(e.target.value)} />
      </FormField>
      <FormField label="Texte" htmlFor={`${uid}-body`} hint="Texte du message, envoyé tel quel, en texte brut. Le compte rendu publié se joint ci-dessous.">
        <textarea id={`${uid}-body`} rows={6} value={body} disabled={phrases.reading} onChange={(e) => edit(text.edit)(e.target.value)} />
      </FormField>
      <PhraseRestore touched={text.touched} disabled={busy} onRestore={() => edit(text.restore)(undefined)} />
      {versions.length > 0 ? (
        <>
          <FormField label="Compte rendu à joindre" htmlFor={`${uid}-version`} hint="Seule une version publiée se joint, jamais le brouillon.">
            <select id={`${uid}-version`} value={version ?? 0} onChange={(e) => edit(setPicked)(versions.find((v) => v.version === Number(e.target.value))?.id ?? '')}>
              {versions.map((v) => (
                <option key={v.version} value={v.version}>
                  Version {v.version}, publiée le {formatDateTime(v.publishedAt)}
                  {v.version === latest ? ' (la dernière)' : ''}
                </option>
              ))}
              <option value={0}>Ne rien joindre</option>
            </select>
          </FormField>
          {version !== null && (
            <FormField label="Format de la pièce jointe" htmlFor={`${uid}-format`}>
              <select id={`${uid}-format`} value={format} onChange={(e) => edit(setFormat)(e.target.value as M365MinutesFormat)}>
                {M365_MINUTES_FORMATS.map((f) => (
                  <option key={f} value={f}>
                    {FORMAT_LABELS[f]}
                  </option>
                ))}
              </select>
            </FormField>
          )}
        </>
      ) : (
        <div className="connectors-actions" data-m365-no-minutes>
          <span className="small" role="status" data-m365-minutes={minutes}>
            {minutes === 'reading'
              ? 'Lecture des versions publiées du compte rendu en cours…'
              : minutes === 'unreadable'
                ? 'Le compte rendu de cette réunion n’a pas pu être lu : aucune pièce ne sera jointe.'
                : 'Aucune version publiée du compte rendu. Publiez le compte rendu avant de l’envoyer en pièce jointe ; d’ici là, le courriel part sans pièce.'}
          </span>
          <Button disabled={busy || minutes === 'reading'} onClick={detail.reload}>
            Relire les versions publiées
          </Button>
        </div>
      )}
      <Button disabled={previewBlocked({ busy, to, subject, body, minutes })} onClick={() => void run(async () => { setConsent(false); setNotice(null); setPreview(null); setPreview(await call('connectors.m365MailPreview', input)); })}>
        Voir le message exact
      </Button>
      {preview && (
        <div aria-label="Message exact" className="connectors-mail-preview">
          <p className="small">
            Envoyé depuis {preview.from} par {preview.destination} — {plural(preview.to.length, 'destinataire', 'destinataires')} : {preview.to.join(', ')} — {preview.size.toLocaleString('fr-FR')} octets
            {piece ? ', pièce jointe comprise' : ', sans pièce jointe'}
          </p>
          {piece && (
            <p className="small" data-m365-piece>
              <strong>Pièce jointe</strong> : {piece.fileName} — {FORMAT_NAMES[piece.format]}, version {piece.version} du compte rendu publié, {piece.size.toLocaleString('fr-FR')} octets, empreinte SHA-256 {piece.sha256}.
              {piece.latestVersion > piece.version ? ` Attention : une version plus récente (version ${piece.latestVersion}) est publiée.` : ''}
            </p>
          )}
          <pre className="small">{mimeForDisplay(preview.message)}</pre>
          <label className="connectors-check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> {piece ? 'J’accepte que ce message et sa pièce jointe soient envoyés à ces destinataires depuis mon compte.' : 'J’accepte que ce message soit envoyé à ces destinataires depuis mon compte.'}
          </label>
          <Button
            variant="primary"
            disabled={busy || !consent}
            onClick={() =>
              void run(async () => {
                await call('connectors.m365MailSend', { ...input, fingerprint: preview.fingerprint, consent: true });
                setPreview(null);
                setConsent(false);
                setNotice(piece ? `Message « ${preview.subject} » envoyé avec la pièce jointe ${piece.fileName}.` : `Message « ${preview.subject} » envoyé.`);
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
  const accounts = useQuery(() => call('connectors.m365Accounts', undefined), [], exceptProjectContent);
  const [accountId, setAccountId] = useState('');
  const connected = (accounts.data ?? []).filter((a) => a.mine && a.state === 'connected' && (a.uses.invitation || a.uses.mail));
  // Aucun compte connecté relié par ce poste (`mine`), ou lecture vide : le panneau ne rend rien.
  if (connected.length === 0) return null;
  const account = connected.find((a) => a.id === accountId) ?? connected[0]!;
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
      {!ctx.editable && <p className="small">Cette réunion est annulée : ni nouvelle invitation ni courriel ici. Pour prévenir les personnes déjà invitées, annulez l’événement dans Outlook.</p>}
      {ctx.editable && account.uses.invitation && <Invite key={`i-${account.id}`} ctx={ctx} account={account} />}
      {ctx.editable && account.uses.mail && <Mail key={`m-${account.id}`} ctx={ctx} account={account} />}
    </section>
  );
}
