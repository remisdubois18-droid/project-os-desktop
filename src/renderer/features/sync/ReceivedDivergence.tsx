/**
 * Divergence visible avec le point (MC34-M-3, règle 1) : une opération acceptée au point (« le point fait foi ») que ce
 * poste n'a pas pu appliquer au rejeu reçu est consignée `failed` ; la ligne manque durablement ici. Jamais ignorée :
 * avertissement en tête du journal, avec chaque opération et son motif. Rien n'est corrigé ni renvoyé automatiquement.
 */
import type { SyncReceivedFailure } from '../../../core/contracts/api/sync';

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
