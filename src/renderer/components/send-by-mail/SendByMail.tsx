/**
 * Boîte « Envoyer par courriel » commune (chantier BAO-9, étapes 1 et 2 ; UC-39, UC-25, UC-32) : depuis un onglet, envoyer un
 * texte déjà rendu (objet et corps) par une **voie existante** : la messagerie du projet (SMTP) ou le compte Outlook de
 * la personne (Microsoft 365), selon ce qui est relié et permis. Jamais une seconde voie d'envoi.
 *
 * Toujours en deux temps : **aperçu exact** rendu par le serveur (le message tel qu'il partira), puis envoi avec la case
 * d'accord cochée et l'empreinte de l'aperçu. Tout changement (voie, destinataires, texte, pièce, compte du poste, avis
 * sur les comptes ou les droits) efface l'aperçu et l'accord, comme un envoi refusé (`consent.ts`). L'aperçu et l'envoi
 * partent sous le compte pour lequel les voies ont été décidées (`routes.ts`, D-116). Les adresses des destinataires ne sont gardées nulle part par l'écran : ni stockage du navigateur, ni
 * préférence, ni reprise des traces ; la boîte refermée puis rouverte a un champ vide.
 *
 * Étape 2 : le compte rendu publié de la réunion citée se joint par les deux voies (case à cocher, rien d'office).
 *
 * L'envoi reste facultatif : sans voie, la boîte dit pourquoi ; « Copier » de l'onglet ne dépend pas d'elle.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { COMMUNICATION_VARIABLES } from '../../../core/communications';
import { M365_MINUTES_FORMATS } from '../../../core/contracts/api/connectors';
import { citedMinutes, MINUTES_FORMAT_LABELS, NO_ROUTE_MESSAGE, recipientsOf, sendBlock, type CitedMinutes, type MinutesFormat, type SendRoute } from '../../../core/connectors/send-choice';
import { onAppEvent, toApiError, type AccountPin, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, Spinner } from '../ui';
import { afterInput, afterNotices, askPreview, attemptSend, consentOf, inputKeyOf, NOTHING, previewOf, withConsent, type SendInput, type SendState } from './consent';
import { AddParticipants } from './AddParticipants';
import { ExactPreview, sentNotice } from './ExactPreview';
import { loadSendRoutes, routesNotice } from './routes';
import './send-by-mail.css';


/** Ce que l'onglet donne : le texte au format « Mail (objet + corps) », ses valeurs à compléter, la réunion citée. */
export interface SendByMailProps {
  projectId: string;
  /** `renderCommunication(…, 'mail')` : objet et corps envoyés tels qu'ils sont montrés. */
  mail: { subject: string; body: string };
  missing: readonly string[];
  unknown: readonly string[];
  /** Réunion citée par la communication (`null` : aucune) et réunions dont le compte rendu est publié. */
  meetingId: string | null;
  published: readonly { id: string; title: string; version: number }[];
}

/** Libellés des valeurs « à compléter », avec les mêmes mots que l'onglet. */
export function pendingLabels(missing: readonly string[], unknown: readonly string[]): string[] {
  const label = (name: string) => COMMUNICATION_VARIABLES.find((v) => v.name === name)?.label ?? name;
  return [...missing.map(label), ...unknown.map((u) => `« ${u} » (valeur inconnue)`)];
}

/** Bouton « Envoyer par courriel » ; la boîte n'existe que tant qu'elle est ouverte (rien n'est gardé à la fermeture). */
export function SendByMail(props: SendByMailProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button aria-expanded={open} onClick={() => setOpen((o) => !o)} data-send-mail-toggle>
        Envoyer par courriel
      </Button>
      {open && <SendByMailBox {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

function SendByMailBox(props: SendByMailProps & { onClose: () => void }) {
  const routes = useQuery(() => loadSendRoutes(props.projectId), [props.projectId], routesNotice);
  return <SendByMailPanel {...props} routes={routes.data?.routes ?? (routes.loading ? null : [])} account={routes.data?.account} routesError={routes.error} />;
}

/**
 * Contenu de la boîte, une fois les voies lues (`null` : lecture en cours). Exporté pour les essais de rendu.
 * `account` : compte pour lequel les voies ont été décidées (`routes.ts`) ; l'aperçu, l'accord et l'envoi ne valent que
 * pour lui (`consent.ts`).
 */
export function SendByMailPanel(props: SendByMailProps & { routes: SendRoute[] | null; account?: AccountPin; routesError?: ApiError | null; onClose: () => void }) {
  const uid = useId();
  const { routes } = props;
  const [chosen, setChosen] = useState('');
  const [toText, setToText] = useState('');
  const [attach, setAttach] = useState(false);
  const [format, setFormat] = useState<MinutesFormat>('docx');
  const [state, setState] = useState<SendState>(NOTHING);
  const currentKey = useRef('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const keyOf = (r: SendRoute) => `${r.kind}:${r.accountId}`;
  const route = routes?.find((r) => keyOf(r) === chosen) ?? routes?.[0] ?? null;
  const cited: CitedMinutes | null = citedMinutes(props.meetingId, props.published);
  const to = recipientsOf(toText);
  const pending = pendingLabels(props.missing, props.unknown);
  const block = sendBlock({ subject: props.mail.subject, body: props.mail.body, pending }, to);
  const base = { id: route?.accountId ?? '', to, subject: props.mail.subject.trim(), body: props.mail.body };
  // Étape 2 : le compte rendu publié de la réunion citée se joint par les deux voies.
  const minutes = cited && attach ? { version: cited.version, format } : null;
  const what: SendInput =
    route?.kind === 'outlook'
      ? { kind: 'outlook', input: { ...base, projectId: props.projectId, ...(cited ? { meetingId: cited.meetingId } : {}), ...(minutes ? { minutes } : {}) } }
      : { kind: 'smtp', input: { ...base, ...(cited && minutes ? { meetingId: cited.meetingId, minutes } : {}) } };
  const inputKey = inputKeyOf(props.account, what);
  currentKey.current = inputKey;
  const preview = previewOf(state, inputKey);
  const consent = consentOf(state, inputKey);

  // Toute saisie changée (voie, destinataires, texte, pièce, compte) vide l'aperçu et l'accord, pour de bon.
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
      if (block) return;
      setNotice(null);
      setState(NOTHING);
      const next = await askPreview(props.account, inputKey, what);
      // La saisie a pu changer pendant l'attente : l'aperçu d'une autre entrée n'est pas gardé.
      setState(afterInput(next, currentKey.current));
    });
  const send = () =>
    run(async () => {
      const attempt = await attemptSend(state, props.account, inputKey, what);
      setState(attempt.state);
      if (attempt.error) throw attempt.error;
      if (!attempt.sent) return;
      setToText('');
      setNotice(sentNotice(attempt.sent));
    });

  const close = (
    <Button size="sm" onClick={props.onClose}>
      Fermer
    </Button>
  );
  if (routes === null) {
    return (
      <div className="send-mail" data-send-mail="lecture">
        <Spinner label="Lecture des messageries reliées…" />
      </div>
    );
  }
  if (routes.length === 0 || route === null) {
    return (
      <div className="send-mail" data-send-mail={props.routesError ? 'lecture-impossible' : 'aucune-voie'}>
        {props.routesError ? (
          <ErrorBanner error={props.routesError} title="Les messageries reliées n’ont pas pu être lues." />
        ) : (
          <p role="status" className="small">
            {NO_ROUTE_MESSAGE}
          </p>
        )}
        <div className="send-mail-actions">{close}</div>
      </div>
    );
  }

  return (
    <div className="send-mail" data-send-mail="boite" role="group" aria-label="Envoyer par courriel">
      <p className="small">Rien n’est envoyé sans l’aperçu exact du message et votre accord. Les adresses saisies ne sont pas gardées par cet écran.</p>
      {routes.length > 1 ? (
        <FormField label="Envoyer par" htmlFor={`${uid}-route`}>
          <select id={`${uid}-route`} value={keyOf(route)} onChange={(e) => setChosen(e.target.value)}>
            {routes.map((r) => (
              <option key={keyOf(r)} value={keyOf(r)}>
                {r.label}
              </option>
            ))}
          </select>
        </FormField>
      ) : (
        <p className="small" data-send-mail-route={route.kind}>
          Envoi par : {route.label}
        </p>
      )}
      <FormField label="Destinataires" htmlFor={`${uid}-to`} hint="Adresses complètes, séparées par des virgules.">
        <input id={`${uid}-to`} value={toText} autoComplete="off" onChange={(e) => setToText(e.target.value)} />
      </FormField>
      {/* Mandat D-288, suites-cr (D-310 Q6) : adresses connues des participants de la réunion citée. */}
      {cited && <AddParticipants projectId={props.projectId} meetingId={cited.meetingId} value={toText} onChange={setToText} disabled={busy} />}
      {cited && (
        <div className="send-mail-piece">
          <label className="send-mail-check">
            <input type="checkbox" checked={attach} onChange={(e) => setAttach(e.target.checked)} /> Joindre le compte rendu publié de « {cited.title} » (version {cited.version})
          </label>
          {attach && (
            <FormField label="Format de la pièce jointe" htmlFor={`${uid}-format`}>
              <select id={`${uid}-format`} value={format} onChange={(e) => setFormat(e.target.value as MinutesFormat)}>
                {M365_MINUTES_FORMATS.map((f) => (
                  <option key={f} value={f}>
                    {MINUTES_FORMAT_LABELS[f]}
                  </option>
                ))}
              </select>
            </FormField>
          )}
        </div>
      )}
      {block && (
        <p className="small send-mail-block" role="note" data-send-mail-block>
          {block}
        </p>
      )}
      <div className="send-mail-actions">
        <Button disabled={busy || block !== null} onClick={() => void requestPreview()}>
          Voir le message exact
        </Button>
        {close}
      </div>
      {preview && <ExactPreview preview={preview} consent={consent} busy={busy} onConsent={(checked) => setState((st) => withConsent(st, inputKey, checked))} onSend={() => void send()} />}
      {notice && (
        <p role="status" className="small" data-send-mail-sent>
          {notice}
        </p>
      )}
      <ErrorBanner error={error} />
    </div>
  );
}
