/**
 * Accords propres au poste (EC-46, D3-1 ; mission 4 du chantier N). Le nœud de ce poste et l'état de son inscription
 * sont lus par la méthode `sync.node` de K (A3L-3), jamais dans le coffre de `sync`. Règle :
 * - mode individuel, ou poste non inscrit : seuls les accords de l'espace (nœud `NULL`) sont en vigueur (D2-9) ;
 * - poste inscrit : seuls les accords donnés sur ce nœud ; un accord de l'espace ou d'un autre nœud est inerte ici
 *   (choix réversible, à revoir : un accord donné avant l'inscription est à redonner sur le poste inscrit) ;
 * - coffre indisponible ou illisible : aucun accord en vigueur, aucun accord donné, **aucun repli** sur l'accord de
 *   l'espace (A3L-4).
 */
import type { SyncNode } from '../../../core/contracts/api/sync';

export interface StationView {
  state: SyncNode['state'];
  node: string | null;
}

export const INDIVIDUAL_STATION: StationView = { state: 'individual', node: null };

/** Vrai si un accord donné sur `grantNode` (`null` : accord de l'espace) est en vigueur sur ce poste. */
export function grantOnStation(grantNode: string | null, station: StationView): boolean {
  switch (station.state) {
    case 'individual':
    case 'not-registered':
      return grantNode === null;
    case 'registered':
      return station.node !== null && grantNode === station.node;
    default:
      return false;
  }
}

/** Nœud à enregistrer pour un accord donné sur ce poste. */
export function grantNodeFor(station: StationView): string | null {
  return station.state === 'registered' ? station.node : null;
}

/** Motif de refus de tout accord quand le nœud de ce poste ne peut pas être lu ; `null` sinon. */
export function stationProblem(station: StationView): string | null {
  if (station.state === 'unavailable') return 'Le coffre de ce poste est indisponible : le nœud du poste ne peut pas être lu ; aucun accord d’extension n’est en vigueur ni ne peut être donné (aucun repli sur les accords de l’espace).';
  if (station.state === 'unreadable') return 'Le coffre de ce poste est illisible depuis son inscription : aucun accord d’extension n’est en vigueur ni ne peut être donné (aucun repli sur les accords de l’espace) ; réinscrivez le poste.';
  return null;
}
