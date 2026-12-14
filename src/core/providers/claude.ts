/**
 * Connexion simplifiée à Claude (API Anthropic) — chantier ASSISTANT-IA-CLAUDE (EP-15 de l'audit du 2026-12-11).
 * Fonctions pures : réglages de départ de la connexion et choix du modèle proposé parmi ceux **lus auprès du
 * fournisseur** (aucun identifiant de modèle n'est écrit ici : la liste vient toujours de l'API).
 */

/** Fournisseur du catalogue utilisé par la connexion simplifiée. */
export const CLAUDE_PROVIDER_ID = 'anthropic';
/** Nom donné à la connexion créée par la connexion simplifiée. */
export const CLAUDE_CONNECTION_LABEL = 'Claude';
/**
 * Nombre maximal de jetons produits par réponse : les modèles récents réfléchissent avant de répondre et cette
 * réflexion compte dans la limite ; 2 048 (réglage par défaut des autres connexions) couperait des réponses.
 */
export const CLAUDE_MAX_TOKENS = 16_000;
/** Délai d'une demande (secondes) : une réponse longue sans flux peut prendre plus d'une minute. */
export const CLAUDE_TIMEOUT_SECONDS = 180;
/** Limite de jetons du test de connexion d'une connexion Anthropic (la réflexion compte aussi). */
export const CLAUDE_TEST_MAX_TOKENS = 1024;

/** Familles de modèles proposées d'abord, dans cet ordre (la plus capable, puis la plus rapide). */
const PREFERRED_FAMILIES = ['claude-opus-', 'claude-sonnet-'] as const;

const NUMERIC = new Intl.Collator('en', { numeric: true });

/**
 * Modèle proposé parmi les identifiants lus (la liste gardée est triée par nom, pas par date) : dans la première famille
 * présente (« Opus », puis « Sonnet »), l'identifiant de numéro le plus élevé (tri numérique : `…-5-5` avant `…-5`, avant
 * `…-4-8`) ; sans ces familles, le premier de la liste ; `null` pour une liste vide. Toujours modifiable par la personne.
 */
export function preferredClaudeModel(ids: readonly string[]): string | null {
  for (const family of PREFERRED_FAMILIES) {
    const found = ids.filter((id) => id.startsWith(family)).sort((a, b) => NUMERIC.compare(b, a));
    if (found.length) return found[0]!;
  }
  return ids[0] ?? null;
}
