/**
 * Demande « ne rien conserver » adressée à un service d'IA en ligne (chantier IA-ANON, étape 2 ; UC-41 ; D-255, D-256)
 * — fonctions pures.
 *
 * Règle : un paramètre n'est ajouté à la requête **que s'il est documenté par le service** et relevé par le chantier ;
 * aucun paramètre n'est inventé ni envoyé « au cas où » (un service compatible peut refuser un champ inconnu).
 * - **OpenAI** (fournisseur `openai` du catalogue, protocole `openai`) : `store: false` dans le corps de
 *   `POST /chat/completions` (référence : https://platform.openai.com/docs/api-reference/chat/create ; conservation :
 *   https://platform.openai.com/docs/guides/your-data). Ce paramètre demande de ne pas garder la réponse pour les produits
 *   d'évaluation et de distillation du service ; il **ne désactive pas** toute conservation (journaux de détection
 *   d'abus, par exemple). Ce n'est donc **pas une garantie**, et aucun texte ne le promet.
 * - **Anthropic** : aucun paramètre de requête (https://platform.claude.com/docs/en/api/messages/create) ; l'absence de
 *   conservation se négocie par organisation (https://platform.claude.com/docs/en/manage-claude/api-and-data-retention).
 * - **Gemini**, **Azure OpenAI** et les autres services compatibles OpenAI (Mistral, xAI, DeepSeek, générique) : aucun
 *   paramètre **vérifié** par le chantier (pour Gemini et Azure, un champ `store` semble exister selon la version, sans
 *   lecture directe de la documentation possible depuis la session) : rien n'est envoyé, et l'aperçu le dit.
 * - Connexion de ce poste (Ollama, LM Studio, boucle locale) : jamais de paramètre, le corps ne change pas.
 */
import type { AssistantProtocol } from './catalog';

export interface RetentionPlan {
  /** Vrai : poser l'option `noRetention` de `EndpointSettings` (le protocole ajoute alors son paramètre documenté). */
  noRetention: boolean;
}

export function retentionPlan(target: { providerId: string; protocol: AssistantProtocol; sendsOutside: boolean }): RetentionPlan {
  return { noRetention: target.sendsOutside && target.providerId === 'openai' && target.protocol === 'openai' };
}

export const RETENTION_REQUESTED =
  'La demande « ne rien conserver » est envoyée à ce service avec la requête (paramètre « store: false »). Ce n’est pas une garantie : le service peut tout de même garder des données selon ses conditions, par exemple pour détecter les abus.';
export const RETENTION_NOT_SENT =
  'Aucune demande « ne rien conserver » n’est envoyée à ce service : cette version ne connaît pas de réglage vérifié pour lui ; ses conditions de conservation s’appliquent.';

/**
 * Ce que l'aperçu dit, **d'après le corps exact qui part** (jamais d'après une intention) : la demande y figure, ou non.
 * `null` pour une connexion de ce poste (rien ne sort).
 */
export function retentionNotice(body: string, sendsOutside: boolean): string | null {
  if (!sendsOutside) return null;
  let sent = false;
  try {
    const json: unknown = JSON.parse(body);
    sent = !!json && typeof json === 'object' && (json as { store?: unknown }).store === false;
  } catch {
    sent = false;
  }
  return sent ? RETENTION_REQUESTED : RETENTION_NOT_SENT;
}
