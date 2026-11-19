/**
 * Aperçu « ce qui part vers l'IA » (chantier IA-ANON, étape 1 ; UC-41) : le **texte exact** du message qui part, lisible
 * sans ouvrir le détail technique, étiquettes comprises pour une connexion en ligne. Rien n'est calculé ici : le texte
 * est celui du corps de la requête rendu par le serveur (`AskPreview.request.body`), seulement décodé. La table de
 * correspondance des étiquettes n'arrive jamais à l'écran.
 */
import type { AskPreview } from '../../../core/contracts/api/providers';
import { ADMIN_INTRO, LOCAL_INTRO, LOCAL_TITLE, MASKED_CHECK, MASKED_INTRO, MASKED_TITLE, sentTextOf } from './anonymize-texts';

export function AnonymizedPreview({ preview }: { preview: Pick<AskPreview, 'config' | 'assistant' | 'request'> }) {
  const outside = preview.config.sendsOutside;
  const admin = preview.assistant.kind === 'administration';
  // Tout envoi hors du poste est masqué, question de l'assistant « Administration » comprise (relance 1, I3).
  const masked = outside;
  const text = sentTextOf(preview.request.body) ?? preview.request.body;
  return (
    <div data-anonymized-preview={masked ? 'masque' : 'local'}>
      <strong className="small">{outside ? MASKED_TITLE : LOCAL_TITLE}</strong>
      <p className="small muted" data-anonymized-intro>
        {masked ? (admin ? ADMIN_INTRO : MASKED_INTRO) : LOCAL_INTRO}
      </p>
      {/* Un bloc `div` et non `pre` : l'aperçu garde un seul `pre`, celui du contenu technique de la requête. */}
      <div className="providers-pre" data-sent-text tabIndex={0} role="group" aria-label={outside ? MASKED_TITLE : LOCAL_TITLE}>
        {text}
      </div>
      {masked && (
        <p className="small" data-anonymized-check>
          {MASKED_CHECK}
        </p>
      )}
    </div>
  );
}
