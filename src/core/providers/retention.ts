/**
 * Paramètre « store: false » transmis à un service d'IA en ligne (chantier IA-ANON, étape 2 ; UC-41 ; D-255, D-256 ;
 * relance 1, I4) — fonctions pures.
 *
 * **État : non vérifié.** La documentation officielle des services n'a pas pu être lue depuis les sessions du chantier
 * (sites non joignables) : rien ici n'est présenté comme établi. Ce que le code fait, et rien de plus :
 * - **OpenAI** (fournisseur `openai` du catalogue, protocole `openai`, connexion hors du poste) : le champ
 *   `store: false` est ajouté au corps de `POST /chat/completions`. **Effet non vérifié** : d'après des extraits de
 *   recherche non relus mot pour mot, il concernerait la mise à disposition de la réponse dans des outils du service,
 *   et **ne change pas la conservation ordinaire du service** (journaux, détection d'abus). Ce n'est pas la demande
 *   « ne rien conserver » du propriétaire, et aucun texte ne le prétend. À relire et à citer avant toute autre phrase :
 *   `RETENTION_VERIFIED.openai` passe à vrai seulement après lecture de la documentation officielle, adresse citée ici.
 * - **Anthropic** : aucun champ ajouté (seule documentation lue directement par le chantier, session du 2026-11-18 :
 *   https://platform.claude.com/docs/en/api/messages/create ; la conservation se règle par organisation,
 *   https://platform.claude.com/docs/en/manage-claude/api-and-data-retention).
 * - **Gemini**, **Azure OpenAI** et les autres services compatibles OpenAI (Mistral, xAI, DeepSeek, générique) : aucun
 *   champ ajouté (rien de vérifié), et l'aperçu le dit.
 * - Connexion de ce poste (Ollama, LM Studio, boucle locale) : jamais de champ ajouté, le corps ne change pas.
 * Aucun champ n'est inventé ni envoyé « au cas où » (un service compatible peut refuser un champ inconnu).
 */
import type { AssistantProtocol } from './catalog';

export interface RetentionPlan {
  /** Vrai : poser l'option `noRetention` de `EndpointSettings` (le protocole `openai` ajoute alors `store: false` ; effet non vérifié). */
  noRetention: boolean;
}

export function retentionPlan(target: { providerId: string; protocol: AssistantProtocol; sendsOutside: boolean }): RetentionPlan {
  return { noRetention: target.sendsOutside && target.providerId === 'openai' && target.protocol === 'openai' };
}

/**
 * Documentation officielle lue et citée, par service : **faux tant qu'elle ne l'est pas**. Tant que c'est faux, les
 * textes de l'aperçu et du guide disent « non vérifié » (essai `ia-anon-relance1-conservation`).
 */
export const RETENTION_VERIFIED: Readonly<Record<'openai', boolean>> = { openai: false };

export const RETENTION_REQUESTED =
  'Le paramètre « store: false » est transmis à ce service avec la requête. Son effet est non vérifié : la documentation officielle du service n’a pas été lue pour cette version. Il ne change pas la conservation ordinaire du service, dont les conditions s’appliquent ; ce n’est pas une garantie.';
export const RETENTION_NOT_SENT =
  'Aucune demande « ne rien conserver » n’est envoyée à ce service : cette version ne connaît pas de réglage vérifié pour lui ; ses conditions de conservation s’appliquent.';

/**
 * Ce que l'aperçu dit, **d'après le corps exact qui part** (jamais d'après une intention) : le paramètre y figure, ou non.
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
