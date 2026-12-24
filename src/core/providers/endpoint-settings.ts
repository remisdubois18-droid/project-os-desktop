/**
 * Réglages d'envoi d'une connexion d'assistant, en un seul endroit (D-580) : nom de la limite de longueur, demande de non
 * conservation, limite et délai par défaut selon le service. Fonctions pures : le test, la vérification, l'aperçu et l'envoi
 * partent ainsi exactement de la même façon.
 */
import type { ProviderDescriptor } from './catalog';
import { CLAUDE_MAX_TOKENS, CLAUDE_TEST_MAX_TOKENS, CLAUDE_TIMEOUT_SECONDS } from './claude';
import type { EndpointSettings } from './protocols';
import { retentionPlan } from './retention';

/** Limite et délai d'une IA du poste ou d'une adresse libre (modèles modestes, petite mémoire). */
export const LOCAL_MAX_TOKENS = 2048;
export const LOCAL_TIMEOUT_SECONDS = 60;
/** Services en ligne compatibles OpenAI : place pour la réflexion, sous la limite connue de leurs modèles. */
export const COMPATIBLE_MAX_TOKENS = 8000;

/** Azure : le modèle déployé n'est pas connu, et certains plafonnent leur réponse à cette longueur. */
export const AZURE_MAX_TOKENS = 4096;

/** Version d'API Azure (`AAAA-MM-JJ`, suffixe `-preview` éventuel) à partir de laquelle la limite change de nom. */
const AZURE_COMPLETION_TOKENS_SINCE = '2024-12-01';

function usesCompletionTokens(d: ProviderDescriptor, apiVersion: string | null | undefined): boolean {
  if (d.id === 'openai') return true;
  if (d.protocol !== 'azure-openai') return false;
  const date = /^(\d{4}-\d{2}-\d{2})/.exec(apiVersion?.trim() ?? '')?.[1];
  // Une version sans date (« v1 », « preview ») est plus récente que les versions datées.
  return date === undefined || date >= AZURE_COMPLETION_TOKENS_SINCE;
}

/** Réglages du point d'accès pour construire une requête (sans secret). */
export function endpointSettings(d: ProviderDescriptor, p: { url: string; model: string; apiVersion?: string | null | undefined; sendsOutside: boolean }): EndpointSettings {
  return {
    baseUrl: p.url,
    model: p.model,
    apiVersion: p.apiVersion ?? null,
    noRetention: d.protocol !== null && retentionPlan({ providerId: d.id, protocol: d.protocol, sendsOutside: p.sendsOutside }).noRetention,
    completionTokens: usesCompletionTokens(d, p.apiVersion),
  };
}

/** Limite et délai sans réglage saisi : les modèles en ligne réfléchissent avant de répondre, et cela compte dans la limite. */
export function defaultLimits(d: ProviderDescriptor): { maxTokens: number; timeoutSeconds: number } {
  if (d.runsLocally || d.id === 'generic' || d.capability !== 'assistant') return { maxTokens: LOCAL_MAX_TOKENS, timeoutSeconds: LOCAL_TIMEOUT_SECONDS };
  const compatible = d.protocol === 'openai' && d.id !== 'openai';
  return { maxTokens: d.protocol === 'azure-openai' ? AZURE_MAX_TOKENS : compatible ? COMPATIBLE_MAX_TOKENS : CLAUDE_MAX_TOKENS, timeoutSeconds: CLAUDE_TIMEOUT_SECONDS };
}

/** Limite de la courte demande du test de connexion (la réflexion compte aussi). */
export function testMaxTokens(d: ProviderDescriptor): number {
  return d.runsLocally || d.id === 'generic' ? 16 : CLAUDE_TEST_MAX_TOKENS;
}
