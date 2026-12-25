/**
 * Aperçu « ce qui part vers l'IA » (chantier IA-ANON, étape 1 ; UC-41), le même pour tous les assistants : le **texte exact** du
 * message qui part, lisible sans ouvrir le détail technique, étiquettes comprises pour une connexion en ligne. Rien n'est
 * calculé ici : le texte est celui du corps de la requête rendu par le serveur, seulement décodé. La table de correspondance des
 * étiquettes n'arrive jamais à l'écran.
 */
import { ADMIN_INTRO, LOCAL_INTRO, LOCAL_TITLE, MASKED_CHECK, MASKED_INTRO, MASKED_TITLE, sentTextOf } from './texts';
import { SentText } from './SentText';

export interface PreviewedRequest {
  config: { sendsOutside: boolean };
  assistant: { kind: string };
  request: { body: string };
  /** Texte long : une requête par partie ; absent, `request` est la seule. */
  requests?: readonly { body: string }[];
}

export function AnonymizedPreview({ preview }: { preview: PreviewedRequest }) {
  const outside = preview.config.sendsOutside;
  const admin = preview.assistant.kind === 'administration';
  // Tout envoi hors du poste est masqué, question de l'assistant « Administration » comprise (relance 1, I3).
  const masked = outside;
  const parts = (preview.requests?.length ? preview.requests : [preview.request]).map((r) => sentTextOf(r.body) ?? r.body);
  return (
    <div data-anonymized-preview={masked ? 'masque' : 'local'}>
      <strong className="small">{outside ? MASKED_TITLE : LOCAL_TITLE}</strong>
      <p className="small muted" data-anonymized-intro>
        {masked ? (admin ? ADMIN_INTRO : MASKED_INTRO) : LOCAL_INTRO}
      </p>
      {parts.map((text, i) => (
        <div key={i} data-sent-part={i + 1}>
          {parts.length > 1 && (
            <p className="small muted">
              Partie {i + 1} sur {parts.length}
            </p>
          )}
          <SentText text={text} outside={outside} />
        </div>
      ))}
      {masked && (
        <p className="small" data-anonymized-check>
          {MASKED_CHECK}
        </p>
      )}
    </div>
  );
}
