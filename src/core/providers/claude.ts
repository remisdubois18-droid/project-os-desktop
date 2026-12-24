/**
 * Limites d'une demande à l'API Anthropic (D-318), reprises pour les autres services en ligne (D-580, `endpoint-settings.ts`).
 * Le modèle proposé et les services branchés par clé sont dans `key-services.ts` (D-581).
 */

/**
 * Nombre maximal de jetons produits par réponse : les modèles récents réfléchissent avant de répondre et cette
 * réflexion compte dans la limite ; 2 048 (réglage par défaut des autres connexions) couperait des réponses.
 */
export const CLAUDE_MAX_TOKENS = 16_000;
/** Délai d'une demande (secondes) : une réponse longue sans flux peut prendre plus d'une minute. */
export const CLAUDE_TIMEOUT_SECONDS = 180;
/** Limite de jetons du test de connexion d'une connexion Anthropic (la réflexion compte aussi). */
export const CLAUDE_TEST_MAX_TOKENS = 1024;
