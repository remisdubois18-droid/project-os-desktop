/**
 * États d'un fournisseur ou d'un connecteur (décision R-26 du propriétaire : « un connecteur non testé n'est jamais
 * affiché fonctionnel » ; conception `docs/conception/FOURNISSEURS.md` §4.1) :
 *
 * - `designed` : **conçu** — décrit, jamais activable ;
 * - `simulated` : **à essayer avec votre compte** — un test automatisé du dépôt l'exerce contre un serveur local simulé,
 *   sans identifiant réel ; activable, mais la compatibilité avec le service réel reste **à vérifier**. L'écran dit ce qu'il
 *   reste à faire à la personne ; la preuve est dans `evidence` et dans la documentation ;
 * - `verified` : **vérifié sur un compte réel** — seulement après une vérification complète réussie, lancée par la
 *   personne sur son propre compte depuis l'application (`providers.verify`, D-346) et gardée datée dans l'espace ;
 *   jamais écrit dans ce catalogue ni par un chantier.
 *
 * Un moteur ou un connecteur de ce poste n'a ni serveur ni compte : son état testé se dit « à essayer sur ce poste ».
 */
export const PROVIDER_STATUSES = ['designed', 'simulated', 'verified'] as const;
export type ProviderStatus = (typeof PROVIDER_STATUSES)[number];

export const PROVIDER_STATUS_LABELS: Record<ProviderStatus, string> = {
  designed: 'conçu',
  simulated: 'à essayer avec votre compte',
  verified: 'vérifié sur un compte réel',
};

/** Libellé de l'état testé de ce qui fonctionne sur ce poste, sans compte (IA du poste, fichier local). */
export const LOCAL_TESTED_LABEL = 'à essayer sur ce poste';

/** Libellé d'une IA vérifiée sur ce poste (adresse locale : aucun compte chez un fournisseur). */
export const VERIFIED_ON_STATION_LABEL = 'vérifié sur ce poste';

/** Libellé de l'état vérifié avec sa date, au jour du poste (JJ/MM/AAAA) ; `onStation` : IA de ce poste. */
export function verifiedLabel(at: string, onStation = false): string {
  const t = new Date(at);
  const two = (n: number) => String(n).padStart(2, '0');
  const day = Number.isNaN(t.getTime()) ? at.slice(0, 10) : `${two(t.getDate())}/${two(t.getMonth() + 1)}/${t.getFullYear()}`;
  return `${onStation ? VERIFIED_ON_STATION_LABEL : PROVIDER_STATUS_LABELS.verified} le ${day}`;
}

/** Seul un état testé permet l'activation ; un fournisseur « conçu » ne l'est jamais. */
export function isActivatable(status: ProviderStatus): boolean {
  return status === 'simulated' || status === 'verified';
}

/** Preuve d'une vérification sur un compte réel (état `verified`) : jamais inventée, tirée d'une vérification réussie (D-346). */
export interface RealAccountVerification {
  date: string;
  by: string;
  note: string;
}

/** Raison lisible du refus d'activation d'un fournisseur non testé. */
export function notActivatableReason(label: string, status: ProviderStatus): string | null {
  if (isActivatable(status)) return null;
  return `« ${label} » est seulement ${PROVIDER_STATUS_LABELS[status]} : il n’est pas encore disponible et ne peut pas être activé.`;
}
