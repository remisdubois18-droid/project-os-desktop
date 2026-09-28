/**
 * États d'un fournisseur ou d'un connecteur (décision R-26 du propriétaire : « un connecteur non testé n'est jamais
 * affiché fonctionnel » ; conception `docs/conception/FOURNISSEURS.md` §4.1) :
 *
 * - `designed` : **conçu** — décrit, jamais activable ;
 * - `simulated` : **testé sur serveur simulé** — un test automatisé du dépôt l'exerce contre un serveur local simulé,
 *   sans identifiant réel ; activable, mais la compatibilité avec le service réel reste **à vérifier** ;
 * - `verified` : **vérifié sur un compte réel** — seulement après une recette consignée avec le propriétaire (jamais
 *   par un chantier).
 *
 * Un connecteur par fichier local n'a pas de serveur : son état testé se dit « testé (tests automatisés du dépôt) ».
 */
export const PROVIDER_STATUSES = ['designed', 'simulated', 'verified'] as const;
export type ProviderStatus = (typeof PROVIDER_STATUSES)[number];

export const PROVIDER_STATUS_LABELS: Record<ProviderStatus, string> = {
  designed: 'conçu',
  simulated: 'testé sur serveur simulé',
  verified: 'vérifié sur un compte réel',
};

/** Libellé de l'état testé d'un connecteur sans serveur (fichier local). */
export const LOCAL_TESTED_LABEL = 'testé (tests automatisés du dépôt)';

/** Seul un état testé permet l'activation ; un fournisseur « conçu » ne l'est jamais. */
export function isActivatable(status: ProviderStatus): boolean {
  return status === 'simulated' || status === 'verified';
}

/** Recette consignée sur un compte réel (état `verified`) : jamais inventée, fournie par le propriétaire. */
export interface RealAccountVerification {
  date: string;
  by: string;
  note: string;
}

/** Raison lisible du refus d'activation d'un fournisseur non testé. */
export function notActivatableReason(label: string, status: ProviderStatus): string | null {
  if (isActivatable(status)) return null;
  return `« ${label} » est seulement ${PROVIDER_STATUS_LABELS[status]} : aucun test automatisé ne l’exerce encore, il ne peut pas être activé.`;
}
