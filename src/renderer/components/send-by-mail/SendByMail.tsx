/**
 * Boîte « Envoyer par courriel » commune (chantier BAO-9, étape 1 ; UC-39, UC-25, UC-32) : depuis un onglet, envoyer un
 * texte déjà rendu (objet et corps) par une **voie existante** : la messagerie du projet (SMTP) ou le compte Outlook de
 * la personne (Microsoft 365), selon ce qui est relié et permis. Jamais une seconde voie d'envoi.
 *
 * Toujours en deux temps : **aperçu exact** rendu par le serveur (le message tel qu'il partira), puis envoi avec la case
 * d'accord cochée et l'empreinte de l'aperçu. Tout changement (voie, destinataires, texte, pièce) efface l'aperçu et
 * l'accord. Les adresses des destinataires ne sont gardées nulle part par l'écran : ni stockage du navigateur, ni
 * préférence, ni reprise des traces ; la boîte refermée puis rouverte a un champ vide.
 *
 * L'envoi reste facultatif : sans voie, la boîte dit pourquoi ; « Copier » de l'onglet ne dépend pas d'elle.
 */
import { useId, useState } from 'react';
import { COMMUNICATION_VARIABLES } from '../../../core/communications';
import { M365_MINUTES_FORMATS, type M365MailPreview, type MailSendPreview } from '../../../core/contracts/api/connectors';
import { mimeForDisplay } from '../../../core/connectors/microsoft/mime';
import { citedMinutes, NO_ROUTE_MESSAGE, readableMessage, recipientsOf, sendBlock, type CitedMinutes, type SendRoute } from '../../../core/connectors/send-choice';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { plural } from '../text';
import { Button, ErrorBanner, FormField, Spinner } from '../ui';
import { loadSendRoutes } from './routes';
import './send-by-mail.css';

type MinutesFormat = (typeof M365_MINUTES_FORMATS)[number];
const FORMAT_LABELS: Record<MinutesFormat, string> = { docx: 'Document Word (.docx)', html: 'Page web (.html)' };
const FORMAT_NAMES: Record<MinutesFormat, string> = { docx: 'document Word', html: 'page web' };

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
  const routes = useQuery(
    () => loadSendRoutes(props.projectId),
    [props.projectId],
    (n) => n.some((x) => x.action.startsWith('connectors.') || x.action.startsWith('access.')),
  );
  return <SendByMailPanel {...props} routes={routes.data ?? (routes.loading ? null : [])} routesError={routes.error} />;
}

interface Shown {
  /** Entrée pour laquelle l'aperçu a été rendu : un aperçu ne vaut que pour elle. */
  key: string;
  kind: SendRoute['kind'];
  data: MailSendPreview | M365MailPreview;
}

/**
 * Contenu de la boîte, une fois les voies lues (`null` : lecture en cours). Exporté pour les essais de rendu.
 */
export function SendByMailPanel(props: SendByMailProps & { routes: SendRoute[] | null; routesError?: ApiError | null; onClose: () => void }) {
  const uid = useId();
  const { routes } = props;
  const [chosen, setChosen] = useState('');
  const [toText, setToText] = useState('');
  const [attach, setAttach] = useState(false);
  const [format, setFormat] = useState<MinutesFormat>('docx');
  const [shown, setShown] = useState<Shown | null>(null);
  const [consentFor, setConsentFor] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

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
  if (routes.length === 0) {
    return (
      <div className="send-mail" data-send-mail="aucune-voie">
        <p role="status" className="small">
          {NO_ROUTE_MESSAGE}
        </p>
        <ErrorBanner error={props.routesError} />
        <div className="send-mail-actions">{close}</div>
      </div>
    );
  }

  const keyOf = (r: SendRoute) => `${r.kind}:${r.accountId}`;
  const route = routes.find((r) => keyOf(r) === chosen) ?? routes[0]!;
  const cited: CitedMinutes | null = citedMinutes(props.meetingId, props.published);
  const to = recipientsOf(toText);
  const pending = pendingLabels(props.missing, props.unknown);
  const block = sendBlock({ subject: props.mail.subject, body: props.mail.body, pending }, to);
  const base = { id: route.accountId, to, subject: props.mail.subject.trim(), body: props.mail.body };
  const minutes = route.kind === 'outlook' && cited && attach ? { version: cited.version, format } : null;
  const outlookInput = { ...base, projectId: props.projectId, ...(cited ? { meetingId: cited.meetingId } : {}), ...(minutes ? { minutes } : {}) };
  const inputKey = JSON.stringify(route.kind === 'smtp' ? ['smtp', base] : ['outlook', outlookInput]);
  const preview = shown && shown.key === inputKey ? shown : null;
  const consent = preview !== null && consentFor === inputKey;
  const piece = preview && 'attachment' in preview.data ? preview.data.attachment : null;
  const readable = preview ? readableMessage(preview.data.message) : null;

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
  const askPreview = () =>
    run(async () => {
      if (block) return;
      setNotice(null);
      setShown(null);
      setConsentFor(null);
      const data = route.kind === 'smtp' ? await call('connectors.mailPreviewSend', base) : await call('connectors.m365MailPreview', outlookInput);
      setShown({ key: inputKey, kind: route.kind, data });
    });
  const send = () =>
    run(async () => {
      // Sans aperçu valable pour cette entrée, ni case cochée : aucun appel d'envoi.
      if (!preview || !consent) return;
      const fingerprint = preview.data.fingerprint;
      if (preview.kind === 'smtp') await call('connectors.mailSend', { ...base, fingerprint, consent: true });
      else await call('connectors.m365MailSend', { ...outlookInput, fingerprint, consent: true });
      setShown(null);
      setConsentFor(null);
      setToText('');
      setNotice(piece ? `Message « ${preview.data.subject} » envoyé avec la pièce jointe ${piece.fileName}.` : `Message « ${preview.data.subject} » envoyé.`);
    });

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
      {route.kind === 'outlook' && cited && (
        <div className="send-mail-piece">
          <label className="send-mail-check">
            <input type="checkbox" checked={attach} onChange={(e) => setAttach(e.target.checked)} /> Joindre le compte rendu publié de « {cited.title} » (version {cited.version})
          </label>
          {attach && (
            <FormField label="Format de la pièce jointe" htmlFor={`${uid}-format`}>
              <select id={`${uid}-format`} value={format} onChange={(e) => setFormat(e.target.value as MinutesFormat)}>
                {M365_MINUTES_FORMATS.map((f) => (
                  <option key={f} value={f}>
                    {FORMAT_LABELS[f]}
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
        <Button disabled={busy || block !== null} onClick={() => void askPreview()}>
          Voir le message exact
        </Button>
        {close}
      </div>
      {preview && (
        <div aria-label="Message exact" className="send-mail-preview" data-send-mail-preview>
          <p className="small">
            Envoyé depuis {preview.data.from} par {preview.data.destination} — {plural(preview.data.to.length, 'destinataire', 'destinataires')} : {preview.data.to.join(', ')} —{' '}
            {preview.data.size.toLocaleString('fr-FR')} octets{preview.kind === 'outlook' ? (piece ? ', pièce jointe comprise' : ', sans pièce jointe') : ''}
          </p>
          {piece && (
            <p className="small" data-send-mail-piece>
              <strong>Pièce jointe</strong> : {piece.fileName} — {FORMAT_NAMES[piece.format]}, version {piece.version} du compte rendu publié, {piece.size.toLocaleString('fr-FR')} octets, empreinte SHA-256 {piece.sha256}.
              {piece.latestVersion > piece.version ? ` Attention : une version plus récente (version ${piece.latestVersion}) est publiée.` : ''}
            </p>
          )}
          {readable && readable.body !== null && (
            <div className="send-mail-readable" data-send-mail-readable>
              <p className="small">
                <strong>Texte lu dans le message exact</strong> — Objet : {readable.subject ?? '(illisible)'}
              </p>
              <pre className="small">{readable.body}</pre>
            </div>
          )}
          <p className="small">
            <strong>Message exact, tel qu’il sera remis</strong>
          </p>
          <pre className="small" data-send-mail-exact>
            {mimeForDisplay(preview.data.message)}
          </pre>
          <label className="send-mail-check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsentFor(e.target.checked ? inputKey : null)} />{' '}
            {piece ? 'J’accepte que ce message et sa pièce jointe soient envoyés à ces destinataires.' : 'J’accepte que ce message soit envoyé à ces destinataires.'}
          </label>
          <Button variant="primary" disabled={busy || !consent} onClick={() => void send()}>
            Envoyer
          </Button>
        </div>
      )}
      {notice && (
        <p role="status" className="small" data-send-mail-sent>
          {notice}
        </p>
      )}
      <ErrorBanner error={error} />
    </div>
  );
}
