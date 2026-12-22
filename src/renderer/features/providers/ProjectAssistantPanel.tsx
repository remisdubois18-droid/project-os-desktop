/**
 * Pièces communes des écrans d'assistant (UC-41, tranche ap-T5) : aperçu exact d'une demande (`PreviewView` : éléments,
 * requête, mention fixe, classes de données, coûts saisis ou « inconnu », types « non lisibles en entier » nommés),
 * textes fixes des échecs (jamais le message du fournisseur) et des blocages. Le panneau de l'assistant Projet est
 * devenu la conversation de `AssistantConversation.tsx` (chantier ASSISTANT-IA-CLAUDE).
 */
import { ProcessingPlace } from '../../components/processing-place';
import type { AskPreview } from '../../../core/contracts/api/providers';
import { AnonymizedPreview } from './AnonymizedPreview';
import { plural } from '../../components/text';

export const PICK_ACCOUNT_TEXT = 'Choisissez votre compte pour utiliser l’assistant.';

const FAILURES: Record<string, string> = {
  auth: 'Le fournisseur a refusé l’accès : vérifiez la clé enregistrée sur ce poste.',
  rate_limit: 'Le fournisseur limite l’utilisation pour le moment : réessayez plus tard.',
  not_found: 'Le fournisseur ne trouve pas le point d’accès ou le modèle : vérifiez la connexion.',
  bad_request: 'La demande n’a pas pu aboutir : la connexion, l’accord ou vos droits ont changé pendant l’envoi.',
  server: 'Le fournisseur a rencontré une erreur : réessayez plus tard.',
  invalid_response: 'La réponse du fournisseur est vide ou n’a pas le format attendu.',
  network: 'Le fournisseur n’a pas pu être joint : vérifiez l’adresse et le réseau.',
  timeout: 'Le fournisseur n’a pas répondu à temps : réessayez plus tard.',
  too_large: 'La demande est trop volumineuse pour le fournisseur : réduisez le périmètre.',
  redirect: 'Le fournisseur a répondu par une redirection, non suivie : vérifiez l’adresse.',
};

/** Texte fixe d'un échec d'envoi : jamais le message du fournisseur. */
export function failureText(kind: string | null): string {
  return (kind !== null ? FAILURES[kind] : undefined) ?? 'L’envoi a échoué. Rien n’a été gardé.';
}

/** Aperçu exact de la demande : tout ce qui partira, avant la confirmation. */
export function PreviewView({ preview }: { preview: AskPreview }) {
  return (
    <div className="providers-preview" aria-label="Données envoyées" data-ask-preview>
      <p>
        Destination : <strong>{preview.config.destination}</strong> — {preview.config.providerLabel}, modèle « {preview.config.model} ».{' '}
        {preview.config.sendsOutside ? 'Les données quittent ce poste.' : 'Les données restent sur ce poste.'}
      </p>
      <ProcessingPlace provider={preview.config.providerLabel} sendsOutside={preview.config.sendsOutside} destination={preview.config.destination} />
      <p className="small">Classes de données autorisées : {preview.dataKinds.map((k) => k.label).join(', ')}.</p>
      <div>
        <strong className="small">Éléments qui partent</strong>
        {preview.sent.length === 0 ? (
          <p className="small muted">Aucun élément du projet ne part.</p>
        ) : (
          <ul className="small">
            {preview.sent.map((s) => (
              <li key={s.label}>
                {s.label} : {s.count}
              </li>
            ))}
          </ul>
        )}
      </div>
      {preview.notSent.length > 0 && (
        <div>
          <strong className="small">Éléments qui ne partent pas</strong>
          <ul className="small">
            {preview.notSent.map((n) => (
              <li key={`${n.label}-${n.reason}`} data-not-sent={n.reason}>
                {n.reason === 'unreadable' ? `${n.label} — non lisible en entier : rien n’en est envoyé` : `${n.label} — ${plural(n.count, 'élément lisible', 'éléments lisibles')} au-delà de la limite de taille`}
              </li>
            ))}
          </ul>
        </div>
      )}
      <ul className="small muted">
        {preview.notices.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
      <AnonymizedPreview preview={preview} />
      <p className="small muted">
        {preview.request.method} {preview.request.url} · {preview.size} caractères · coûts et limites : {preview.costs || 'inconnu'}
      </p>
      <details className="providers-details">
        <summary>Contenu exact de la requête</summary>
        <pre className="providers-pre">{preview.request.body}</pre>
      </details>
    </div>
  );
}
