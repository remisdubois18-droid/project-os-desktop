/**
 * Lieu du traitement et cadre contractuel d'une connexion d'IA (constat FDP-07, audit du 21/12/2026) : montrés dans la
 * liste des services, la fenêtre d'accord et chaque aperçu avant envoi, pour qu'un transfert hors de l'Union européenne
 * (États-Unis, Chine) ne passe jamais inaperçu. Lu dans le catalogue (`core/providers/catalog.ts`) ; une adresse autre que
 * celle proposée par le fournisseur rend « selon l'adresse saisie ». Information seulement : rien n'est bloqué ici.
 * V-14 : composant commun, montré aussi avant l'envoi d'une voix (enregistrements) et d'un résumé de compte rendu (réunions).
 */
import { hostOfDestination, PROCESSING_CAVEAT, PROCESSING_CONTRACT_SHORT, PROCESSING_ZONE_SHORT, processingLines, processingPlaceOf, type ProcessingInfo } from '../../core/providers/catalog';
import './processing-place.css';

export interface PlaceInput {
  /** Identifiant ou libellé du fournisseur. */
  provider: string;
  sendsOutside: boolean;
  /** Destination affichée (« hors du poste : hôte »), ou adresse saisie. */
  destination?: string | null;
  baseUrl?: string | null;
}

function hostOf(input: PlaceInput): string | null {
  if (input.baseUrl) {
    try {
      return new URL(input.baseUrl.trim()).host.toLowerCase();
    } catch {
      return null;
    }
  }
  return input.destination ? hostOfDestination(input.destination) : null;
}

export function placeOf(input: PlaceInput): ProcessingInfo {
  return processingPlaceOf({ provider: input.provider, sendsOutside: input.sendsOutside, host: hostOf(input) });
}

/** Phrases complètes (aperçu, accord). Rien pour un traitement sur ce poste : l'écran le dit déjà. */
export function ProcessingPlace(props: PlaceInput) {
  const info = placeOf(props);
  if (info.zone === 'station') return null;
  return (
    <div className={`small providers-processing${info.zone === 'china' || info.zone === 'depends' ? ' providers-processing-warn' : ''}`} data-processing-zone={info.zone} data-processing-contract={info.contract}>
      {processingLines(info).map((line) => (
        <p key={line}>{line}</p>
      ))}
      <p className="muted">{PROCESSING_CAVEAT}</p>
    </div>
  );
}

/** Libellé court (tableaux). */
export function ProcessingPlaceShort(props: PlaceInput) {
  const info = placeOf(props);
  return (
    <span data-processing-zone={info.zone}>
      {PROCESSING_ZONE_SHORT[info.zone]}
      {PROCESSING_CONTRACT_SHORT[info.contract] && <span className="small muted"> · {PROCESSING_CONTRACT_SHORT[info.contract]}</span>}
    </span>
  );
}
