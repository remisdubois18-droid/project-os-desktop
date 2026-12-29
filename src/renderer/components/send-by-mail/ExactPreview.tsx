/**
 * Aperçu exact d'un envoi et accord (chantier BAO-9) : ce que le serveur a rendu — expéditeur, destinataires, taille,
 * pièce jointe s'il y en a une, texte lu dans le message exact, puis le message exact lui-même (pièce masquée à
 * l'affichage seulement) — suivi de la case d'accord et du bouton « Envoyer ». Commun à la boîte « Envoyer par
 * courriel » (`SendByMail.tsx`) et au panneau de réunion « Envoyer le compte rendu (messagerie du projet) »
 * (`features/mailsend/`) : un seul rendu de l'aperçu, quelle que soit la voie.
 */
import { mimeForDisplay } from '../../../core/connectors/microsoft/mime';
import { MINUTES_FORMAT_NAMES, readableCalendar, readableMessage } from '../../../core/connectors/send-choice';
import { calendarFacts } from '../../../core/connectors/invitation-when';
import { plural } from '../text';
import { Button } from '../ui';
import type { Shown } from './consent';
import { InvitationFactsLine } from './invitation-when';

/** `others` : personnes qui reçoivent le même message, chacune le sien (D-1113). */
export function ExactPreview(props: { preview: Shown; others?: readonly string[]; consent: boolean; busy: boolean; onConsent: (checked: boolean) => void; onSend: () => void }) {
  const data = props.preview.data;
  const piece = data.attachment ?? null;
  const readable = readableMessage(data.message);
  // US-021 (D-353) : invitation portée par le message, montrée en clair avant l'accord.
  const calendar = readableCalendar(data.message);
  const facts = calendar === null || /^METHOD:CANCEL$/m.test(calendar) ? null : calendarFacts(calendar);
  return (
    <div aria-label="Message exact" className="send-mail-preview" data-send-mail-preview>
      <p className="small">
        Envoyé depuis {data.from} par {data.destination} — {plural(data.to.length, 'destinataire', 'destinataires')} : {data.to.join(', ')} — {data.size.toLocaleString('fr-FR')} octets
        {piece ? ', pièce jointe comprise' : ', sans pièce jointe'}
      </p>
      {props.others && props.others.length > 0 && (
        <p className="small" data-send-mail-others>
          <strong>Le même message part aussi, séparément, à {plural(props.others.length, 'autre personne', 'autres personnes')}</strong> : {props.others.join(', ')}. Personne ne voit l’adresse des autres.
        </p>
      )}
      {piece && (
        <p className="small" data-send-mail-piece>
          <strong>Pièce jointe</strong> : {piece.fileName} — {MINUTES_FORMAT_NAMES[piece.format]}, version {piece.version} du compte rendu publié, {piece.size.toLocaleString('fr-FR')} octets, empreinte SHA-256 {piece.sha256}.
          {piece.latestVersion > piece.version ? ` Attention : une version plus récente (version ${piece.latestVersion}) est publiée.` : ''}
        </p>
      )}
      {calendar !== null && (
        <div className="send-mail-readable" data-send-mail-calendar>
          <p className="small">
            <strong>{/^METHOD:CANCEL$/m.test(calendar) ? 'Annulation lue' : 'Invitation lue'} dans le message exact</strong> — ce que l’agenda des invités recevra
          </p>
          {facts && <InvitationFactsLine facts={facts} />}
          <pre tabIndex={0} className="small">{calendar}</pre>
        </div>
      )}
      {readable.body !== null && (
        <div className="send-mail-readable" data-send-mail-readable>
          <p className="small">
            <strong>Texte lu dans le message exact</strong> — Objet : {readable.subject ?? '(illisible)'}
          </p>
          <pre tabIndex={0} className="small">{readable.body}</pre>
        </div>
      )}
      <p className="small">
        <strong>Message exact, tel qu’il sera remis</strong>
      </p>
      <pre tabIndex={0} className="small" data-send-mail-exact>
        {mimeForDisplay(data.message)}
      </pre>
      <label className="send-mail-check">
        <input type="checkbox" checked={props.consent} onChange={(e) => props.onConsent(e.target.checked)} />{' '}
        {props.others && props.others.length > 0 ? `J’accepte que ce message soit envoyé à ces ${props.others.length + 1} personnes, une par une.` : piece ? 'J’accepte que ce message et sa pièce jointe soient envoyés à ces destinataires.' : 'J’accepte que ce message soit envoyé à ces destinataires.'}
      </label>
      <Button variant="primary" disabled={props.busy || !props.consent} onClick={props.onSend}>
        Envoyer
      </Button>
    </div>
  );
}

/** Phrase dite après un envoi abouti, pièce nommée s'il y en a une. */
export function sentNotice(sent: Shown): string {
  const joined = sent.data.attachment ?? null;
  return joined ? `Message « ${sent.data.subject} » envoyé avec la pièce jointe ${joined.fileName}.` : `Message « ${sent.data.subject} » envoyé.`;
}
