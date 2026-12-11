/**
 * Panneau « Envoyer le compte rendu (messagerie du projet) » de l'écran d'une réunion (chantier BAO-9, étape 2 ;
 * UC-32, UC-39) : une version **publiée** du compte rendu part en pièce jointe (Word ou page web) par la messagerie du
 * projet (SMTP), comme le fait déjà le panneau « Outlook ». Aucune voie nouvelle : `connectors.mailPreviewSend`, puis
 * `connectors.mailSend`.
 *
 * Toujours en deux temps : **aperçu exact** rendu par le serveur (le message tel qu'il partira, pièce comprise), puis
 * envoi avec la case d'accord cochée et l'empreinte de l'aperçu. L'état de l'aperçu et de l'accord est celui de la
 * boîte commune (`components/send-by-mail/consent.ts`) : il ne vaut que pour une entrée exacte et un compte ; toute
 * saisie changée, tout avis sur les comptes ou les droits, tout envoi (réussi ou refusé) le vide.
 *
 * Lectures sans trace : les voies viennent de `loadSendRoutes` (droit lu avant tout appel) ; la réunion n'est lue que
 * si une voie existe, par `callIfAllowed`. Le panneau ne rend rien sans messagerie du projet utilisable par ce compte.
 * Les adresses saisies ne sont gardées nulle part par l'écran.
 *
 * Relance D-264/D-265, étape R-1 : le champ « Texte » est prérempli d'une phrase type (`minutesMailBody`, aide
 * `components/send-by-mail/phrase.tsx`, la même que le panneau « Outlook »), modifiable ; rien n'est gardé.
 * Étape R-2 : la phrase réglée par le projet, sinon par l'espace (`useMinutesPhrases`, lue sans trace), passe avant celle du
 * produit ; la même lecture que le panneau « Outlook ».
 */
import { useEffect, useId, useRef, useState } from 'react';
import { M365_MINUTES_FORMATS } from '../../../core/contracts/api/connectors';
import { minutesReadState, type MinutesReadState } from '../../../core/connectors/microsoft/minutes-read';
import { MINUTES_FORMAT_LABELS, minutesMailBody, publicationDay, recipientsOf, sendBlock, type MinutesFormat, type MinutesPhraseSettings, type SendRoute } from '../../../core/connectors/send-choice';
import { toIsoDate } from '../../../core/domain/dates';
import { onAppEvent, toApiError, type AccountPin, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed } from '../../components/permissions';
import { afterInput, afterNotices, askPreview, attemptSend, consentOf, inputKeyOf, NOTHING, previewOf, withConsent, type SendInput, type SendState } from '../../components/send-by-mail/consent';
import { AddParticipants } from '../../components/send-by-mail/AddParticipants';
import { ExactPreview, sentNotice } from '../../components/send-by-mail/ExactPreview';
import { PhraseRestore, usePhraseBody } from '../../components/send-by-mail/phrase';
import { useRecipientsTarget } from '../../components/send-by-mail/recipients-reuse';
import { useMinutesPhrases } from '../../components/send-by-mail/PhraseSettings';
import { loadSendRoutes, routesNotice } from '../../components/send-by-mail/routes';
import '../../components/send-by-mail/send-by-mail.css';
import { Button, ErrorBanner, FormField, formatDateTime } from '../../components/ui';
import type { MeetingPanelContext } from '../types';

/** Version publiée proposée au choix. */
export interface PublishedVersion {
  version: number;
  publishedAt: string;
}

/** Phrase dite quand aucune version publiée ne peut être jointe, selon l'état de la lecture. */
export function noMinutesMessage(state: Exclude<MinutesReadState, 'published'>): string {
  if (state === 'reading') return 'Lecture des versions publiées du compte rendu en cours…';
  if (state === 'unreadable') return 'Le compte rendu de cette réunion n’a pas pu être lu : rien ne peut être envoyé d’ici.';
  return 'Aucune version publiée du compte rendu. Publiez le compte rendu avant de l’envoyer : un brouillon ne se joint pas.';
}

export function MinutesMailPanel({ ctx }: { ctx: MeetingPanelContext }) {
  const projectId = ctx.project.project.id;
  const routes = useQuery(() => loadSendRoutes(projectId), [projectId], routesNotice);
  const smtp = (routes.data?.routes ?? []).filter((r) => r.kind === 'smtp');
  // Aucune messagerie du projet utilisable par ce compte (ou lecture en cours ou en échec) : aucun bruit dans l'écran.
  if (smtp.length === 0) return null;
  const meeting = ctx.project.items.find((i) => i.id === ctx.meetingId);
  return (
    <MinutesMailCard
      projectId={projectId}
      projectName={ctx.project.project.name}
      projectCode={ctx.project.project.code}
      meetingId={ctx.meetingId}
      meetingTitle={meeting?.title ?? ''}
      editable={ctx.editable}
      routes={smtp}
      account={routes.data?.account}
    />
  );
}

function MinutesMailCard(props: { projectId: string; projectName: string; projectCode: string | null; meetingId: string; meetingTitle: string; editable: boolean; routes: SendRoute[]; account: AccountPin }) {
  // Versions publiées de cette réunion : seules elles se joignent. Lecture seulement si elle est permise à ce compte.
  const detail = useQuery(
    () => callIfAllowed('meetings.get', { meetingId: props.meetingId }, props.projectId),
    [props.meetingId, props.projectId],
    // Relue quand la réunion change (compte rendu publié) ou quand un compte ou un droit change.
    (n) => n.some((x) => x.entityId === props.meetingId || x.action.startsWith('access.') || x.entityKind.startsWith('access_')),
  );
  const versions = [...(detail.data?.minutesVersions ?? [])].sort((x, y) => y.version - x.version).map((v) => ({ version: v.version, publishedAt: v.publishedAt }));
  // Lecture non permise à ce compte (`null`) : dite « illisible », jamais « aucune version publiée ».
  const minutes: MinutesReadState = detail.data === null && !detail.loading ? 'unreadable' : minutesReadState({ loading: detail.loading, error: detail.error, data: detail.data ?? undefined });
  // Phrase réglée (R-2) : projet, sinon espace ; `null` (non lue ou sans droit de lecture) : la phrase du produit.
  const phrases = useMinutesPhrases(props.projectId);
  return <MinutesMailForm {...props} versions={versions} minutes={minutes} phrases={phrases} onReload={detail.reload} />;
}

/** Contenu du panneau, une fois les voies et les versions lues. Exporté pour les essais de rendu. */
export function MinutesMailForm(props: {
  /** Mandat D-288, suites-cr (D-310 Q6) : projet de la réunion, pour lire ses participants (« Ajouter les participants »). */
  projectId?: string | undefined;
  meetingId: string;
  meetingTitle: string;
  projectName: string;
  projectCode: string | null;
  editable: boolean;
  routes: SendRoute[];
  account: AccountPin;
  versions: PublishedVersion[];
  minutes: MinutesReadState;
  /** Phrases réglées (R-2) ; absentes : la phrase du produit ; `reading` : le champ attend leur lecture (m5). */
  phrases?: (MinutesPhraseSettings & { reading?: boolean }) | null;
  onReload: () => void;
}) {
  const uid = useId();
  const { routes, versions } = props;
  const [chosen, setChosen] = useState('');
  const [toText, setToText] = useState('');
  const [subject, setSubject] = useState(props.meetingTitle ? `Compte rendu — ${props.meetingTitle}` : '');
  // `null` : la dernière version publiée (choix par défaut).
  const [picked, setPicked] = useState<number | null>(null);
  const [format, setFormat] = useState<MinutesFormat>('docx');
  const [state, setState] = useState<SendState>(NOTHING);
  const currentKey = useRef('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const route = routes.find((r) => r.accountId === chosen) ?? routes[0]!;
  const latest = versions[0]?.version ?? null;
  const version = picked !== null && versions.some((v) => v.version === picked) ? picked : latest;
  // Phrase type : la version citée est celle jointe ; le texte la suit tant que la personne n'y a pas touché.
  const text = usePhraseBody(
    minutesMailBody({ projectName: props.projectName, projectCode: props.projectCode, meetingTitle: props.meetingTitle, version, publishedAt: publicationDay(versions.find((v) => v.version === version)?.publishedAt), today: toIsoDate(new Date()) }, props.phrases),
    props.phrases?.reading === true,
  );
  const body = text.body;
  const to = recipientsOf(toText);
  const block = version === null ? null : sendBlock({ subject, body, pending: [] }, to);
  const what: SendInput = { kind: 'smtp', input: { id: route.accountId, to, subject: subject.trim(), body, meetingId: props.meetingId, ...(version !== null ? { minutes: { version, format } } : {}) } };
  const inputKey = inputKeyOf(props.account, what);
  currentKey.current = inputKey;
  const preview = previewOf(state, inputKey);
  const consent = consentOf(state, inputKey);

  // Mandat D-288, tranche envois (L2bis-E5) : « Reprendre ces destinataires » du bloc « Envois » remplit ce champ (saisie
  // ordinaire : l'aperçu et l'accord sont vidés comme pour toute saisie changée).
  useRecipientsTarget(props.meetingId, 'Envoyer le compte rendu (messagerie du projet)', (r) => setToText(r.join(', ')), props.editable && version !== null);
  // Toute saisie changée (compte, destinataires, objet, texte, version, format) vide l'aperçu et l'accord, pour de bon.
  useEffect(() => setState((s) => afterInput(s, inputKey)), [inputKey]);
  // Tout avis sur les comptes ou les droits (`access.*`) vide l'aperçu et l'accord.
  useEffect(() => onAppEvent('data.changed', (notices) => setState((s) => afterNotices(s, notices))), []);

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
      // Jamais d'aperçu sans pièce depuis ce panneau : il envoie le compte rendu, pas un texte seul.
      if (block || version === null) return;
      setNotice(null);
      setState(NOTHING);
      const next = await askPreview(props.account, inputKey, what);
      // La saisie a pu changer pendant l'attente : l'aperçu d'une autre entrée n'est pas gardé.
      setState(afterInput(next, currentKey.current));
    });
  const send = () =>
    run(async () => {
      if (version === null) return;
      const attempt = await attemptSend(state, props.account, inputKey, what);
      setState(attempt.state);
      if (attempt.error) throw attempt.error;
      if (!attempt.sent) return;
      setToText('');
      setNotice(sentNotice(attempt.sent));
    });

  return (
    <section className="card" aria-label="Messagerie du projet : envoi du compte rendu de cette réunion" data-mailsend-meeting={props.meetingId}>
      <h3>Envoyer le compte rendu (messagerie du projet)</h3>
      {!props.editable ? (
        <p className="small">Cette réunion est annulée : aucun envoi n’est proposé.</p>
      ) : (
        <div className="send-mail" role="group" aria-label="Envoyer le compte rendu par la messagerie du projet">
          <p className="small">Une version publiée du compte rendu part en pièce jointe. Rien n’est envoyé sans l’aperçu exact du message et votre accord. Les adresses saisies ne sont pas gardées par cet écran.</p>
          {routes.length > 1 ? (
            <FormField label="Envoyer par" htmlFor={`${uid}-route`}>
              <select id={`${uid}-route`} value={route.accountId} onChange={(e) => setChosen(e.target.value)}>
                {routes.map((r) => (
                  <option key={r.accountId} value={r.accountId}>
                    {r.label}
                  </option>
                ))}
              </select>
            </FormField>
          ) : (
            <p className="small" data-mailsend-route>
              Envoi par : {route.label}
            </p>
          )}
          {version === null ? (
            <div className="send-mail-actions" data-mailsend-no-minutes>
              <span className="small" role="status" data-mailsend-minutes={props.minutes}>
                {noMinutesMessage(props.minutes === 'published' ? 'none' : props.minutes)}
              </span>
              <Button disabled={busy || props.minutes === 'reading'} onClick={props.onReload}>
                Relire les versions publiées
              </Button>
            </div>
          ) : (
            <>
              <FormField label="Destinataires" htmlFor={`${uid}-to`} hint="Adresses complètes, séparées par des virgules.">
                <input id={`${uid}-to`} value={toText} autoComplete="off" onChange={(e) => setToText(e.target.value)} />
              </FormField>
              {/* Mandat D-288, suites-cr (D-310 Q6) : adresses connues des participants. */}
              {props.projectId && <AddParticipants projectId={props.projectId} meetingId={props.meetingId} value={toText} onChange={setToText} disabled={busy} />}
              <FormField label="Objet" htmlFor={`${uid}-subject`}>
                <input id={`${uid}-subject`} value={subject} onChange={(e) => setSubject(e.target.value)} />
              </FormField>
              <FormField label="Texte" htmlFor={`${uid}-body`} hint="Texte du message, envoyé tel quel, en texte brut. Le compte rendu publié est joint.">
                <textarea id={`${uid}-body`} rows={5} value={body} disabled={props.phrases?.reading === true} onChange={(e) => text.edit(e.target.value)} />
              </FormField>
              <PhraseRestore touched={text.touched} disabled={busy} onRestore={text.restore} />
              <FormField label="Compte rendu à joindre" htmlFor={`${uid}-version`} hint="Seule une version publiée se joint, jamais le brouillon.">
                <select id={`${uid}-version`} value={version} onChange={(e) => setPicked(Number(e.target.value))}>
                  {versions.map((v) => (
                    <option key={v.version} value={v.version}>
                      Version {v.version}, publiée le {formatDateTime(v.publishedAt)}
                      {v.version === latest ? ' (la dernière)' : ''}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Format de la pièce jointe" htmlFor={`${uid}-format`}>
                <select id={`${uid}-format`} value={format} onChange={(e) => setFormat(e.target.value as MinutesFormat)}>
                  {M365_MINUTES_FORMATS.map((f) => (
                    <option key={f} value={f}>
                      {MINUTES_FORMAT_LABELS[f]}
                    </option>
                  ))}
                </select>
              </FormField>
              {block && (
                <p className="small send-mail-block" role="note" data-send-mail-block>
                  {block}
                </p>
              )}
              <div className="send-mail-actions">
                <Button disabled={busy || block !== null} onClick={() => void requestPreview()}>
                  Voir le message exact
                </Button>
              </div>
              {preview && <ExactPreview preview={preview} consent={consent} busy={busy} onConsent={(checked) => setState((st) => withConsent(st, inputKey, checked))} onSend={() => void send()} />}
            </>
          )}
          {notice && (
            <p role="status" className="small" data-send-mail-sent>
              {notice}
            </p>
          )}
          <ErrorBanner error={error} />
        </div>
      )}
    </section>
  );
}
