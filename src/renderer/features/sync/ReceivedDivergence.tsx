/**
 * Divergence visible avec le point (MC34-M-3, règle 1) : une opération acceptée au point (« le point fait foi ») que ce
 * poste n'a pas pu appliquer au rejeu reçu est consignée `failed` ; la ligne manque durablement ici. Jamais ignorée :
 * avertissement en tête du journal, avec chaque opération et son motif. Rien n'est corrigé ni renvoyé automatiquement.
 */
import type { SyncJournal, SyncNode, SyncReceivedFailure } from '../../../core/contracts/api/sync';
import { plural } from '../../components/text';

/**
 * Poste plus ancien (DOC-1a, D-51) : une opération sur les documents (`documents.record*`) que ce poste ne connaît pas
 * est sautée au rejeu ; l'écran le dit en clair (« mettez ce poste à jour »), pas par un nom d'opération interne.
 */
const isUnknownDocumentOperation = (f: SyncReceivedFailure): boolean => f.method.startsWith('documents.record') && f.error.code === 'UNSUPPORTED';
export const OLD_STATION_MESSAGE = 'Ce poste doit être mis à jour : une opération sur les documents n’a pas pu être appliquée.';

export function ReceivedDivergence({ failed }: { failed: SyncReceivedFailure[] }) {
  if (failed.length === 0) return null;
  return (
    <div className="banner banner-warning" role="alert" aria-label="Écart avec le point">
      <strong>Écart avec le point</strong> : {plural(failed.length, 'opération acceptée', 'opérations acceptées')} au point {failed.length > 1 ? 'n’ont' : 'n’a'} pas pu être {failed.length > 1 ? 'appliquées' : 'appliquée'} sur ce poste. Ce
      poste ne reflète pas le point pour {failed.length > 1 ? 'ces éléments' : 'cet élément'} (le point fait foi) ; rien n’est renvoyé au point.
      <ul className="small">
        {failed.map((f) => (
          <li key={f.id}>
            {isUnknownDocumentOperation(f) ? (
              <>
                {OLD_STATION_MESSAGE} ({f.accountName}, numéro {f.pointSeq} au point)
              </>
            ) : (
              <>
                {f.method} — {f.accountName} (numéro {f.pointSeq} au point) : {f.error.message}
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Contenus partagés non déposés et éléments de file gardés (revue MC37-KD-2) : présentés avec leur motif, jamais tus.
 */
export function ContentProblems({ contents }: { contents: SyncJournal['contents'] }) {
  if (!contents || (contents.deposits.length === 0 && contents.outbox.length === 0)) return null;
  return (
    <div className="banner banner-warning" role="note" aria-label="Contenus partagés et file">
      <strong>Contenus partagés et file de ce poste</strong>
      <ul className="small">
        {contents.deposits.map((d) => (
          <li key={d.shareId}>
            Partage {d.shareId} : {d.state === 'refused' ? 'dépôt du contenu refusé' : 'dépôt à refaire'} — {d.error ?? 'motif inconnu'}
          </li>
        ))}
        {contents.outbox.map((o) => (
          <li key={o.elementId}>
            {o.method} ({o.outcome === 'done' ? 'exécuté' : 'gardé'}) : {o.error}
            {o.refusal && o.refusal !== o.error ? ` — dernier refus : ${o.refusal}` : ''}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Titulaire du jeton non confirmé (revue MC32-K-3) : poste inscrit, nouveau jeton pas encore confirmé par le point. La
 * file de ce poste n'est pas exécutée ; la synchronisation suivante confirme le titulaire s'il est le compte de
 * l'inscription, sinon une réinscription est nécessaire.
 */
export function HolderNotice({ node }: { node: SyncNode }) {
  if (node.state !== 'registered' || node.tokenAccountId) return null;
  // Nœud à l'ancien format (revues MC36-KS-4, MC37-KF-1) : la synchronisation le confirme si le compte rendu par le point
  // est celui de l'inscription ; sinon, réinscription (revue MC38-K36-3).
  if (node.legacyNode) {
    return (
      <p className="small" role="note">
        Titulaire du jeton non confirmé : ce poste a été inscrit avant que le titulaire soit gardé avec son nœud. La file de ce poste n’est pas exécutée.
        Synchronisez : le point le confirme si le jeton est celui du compte qui a inscrit ce poste ; sinon, réinscription nécessaire pour exécuter la file.
      </p>
    );
  }
  return (
    <p className="small" role="note">
      Titulaire du jeton non confirmé par le point : la file de ce poste n’est pas exécutée. Synchronisez : le point le confirme si le jeton est celui du
      compte qui a inscrit ce poste ; sinon, réinscription nécessaire pour exécuter la file.
    </p>
  );
}
