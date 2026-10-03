/**
 * Divergence visible avec le point (MC34-M-3, règle 1) : une opération acceptée au point (« le point fait foi ») que ce
 * poste n'a pas pu appliquer au rejeu reçu est consignée `failed` ; la ligne manque durablement ici. Jamais ignorée :
 * avertissement en tête du journal, avec chaque opération et son motif. Rien n'est corrigé ni renvoyé automatiquement.
 */
import type { SyncNode, SyncReceivedFailure } from '../../../core/contracts/api/sync';

export function ReceivedDivergence({ failed }: { failed: SyncReceivedFailure[] }) {
  if (failed.length === 0) return null;
  return (
    <div className="banner banner-warning" role="alert" aria-label="Écart avec le point">
      <strong>Écart avec le point</strong> : {failed.length} opération(s) acceptée(s) au point n’ont pas pu être appliquées sur ce poste. Ce
      poste ne reflète pas le point pour ces éléments (le point fait foi) ; rien n’est renvoyé au point.
      <ul className="small">
        {failed.map((f) => (
          <li key={f.id}>
            {f.method} — {f.accountName} (numéro {f.pointSeq} au point) : {f.error.message}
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
  // Nœud à l'ancien format (revue MC36-KS-4) : seule une réinscription confirme le titulaire.
  if (node.legacyNode) {
    return (
      <p className="small" role="note">
        Titulaire du jeton non confirmé : ce poste a été inscrit avant que le titulaire soit gardé avec son nœud. La file de ce poste n’est pas exécutée ;
        réinscription nécessaire pour exécuter la file.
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
