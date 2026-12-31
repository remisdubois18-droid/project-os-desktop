/**
 * Réglages d'envoi d'une connexion d'assistant, en un seul endroit (D-580) : nom de la limite de longueur, demande de non
 * conservation, limite et délai par défaut selon le service. Fonctions pures : le test, la vérification, l'aperçu et l'envoi
 * partent ainsi exactement de la même façon.
 */
import type { ProviderDescriptor } from './catalog';
import { CLAUDE_MAX_TOKENS, CLAUDE_TEST_MAX_TOKENS, CLAUDE_TIMEOUT_SECONDS } from './claude';
import type { EndpointSettings } from './protocols';
import { retentionPlan } from './retention';

/** Limite et délai d'une IA du poste ou d'une adresse libre (modèles modestes, petite mémoire, souvent sans carte graphique : D-1266). */
export const LOCAL_MAX_TOKENS = 2048;
export const LOCAL_TIMEOUT_SECONDS = 300;
/** Connexion de transcription : son vrai délai suit la durée du son (`service.ts`). */
const TRANSCRIPTION_TIMEOUT_SECONDS = 60;
/** Services en ligne compatibles OpenAI : place pour la réflexion, sous la limite connue de leurs modèles. */
export const COMPATIBLE_MAX_TOKENS = 8000;

/** Délai du test de connexion d'un service en ligne, et d'une lecture de la liste des modèles. */
export const TEST_TIMEOUT_SECONDS = 30;
/** Claude Code démarre avant de répondre. */
const CLAUDE_CODE_TEST_SECONDS = 120;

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
    // Une IA de ce poste écrit lentement : sa réponse se lit pendant qu'elle arrive (D-1395).
    stream: d.runsLocally || !p.sendsOutside,
  };
}

/** Limite et délai sans réglage saisi : les modèles en ligne réfléchissent avant de répondre, et cela compte dans la limite. */
export function defaultLimits(d: ProviderDescriptor): { maxTokens: number; timeoutSeconds: number } {
  if (d.capability !== 'assistant') return { maxTokens: LOCAL_MAX_TOKENS, timeoutSeconds: TRANSCRIPTION_TIMEOUT_SECONDS };
  if (d.runsLocally || d.id === 'generic') return { maxTokens: LOCAL_MAX_TOKENS, timeoutSeconds: LOCAL_TIMEOUT_SECONDS };
  const compatible = d.protocol === 'openai' && d.id !== 'openai';
  return { maxTokens: d.protocol === 'azure-openai' ? AZURE_MAX_TOKENS : compatible ? COMPATIBLE_MAX_TOKENS : CLAUDE_MAX_TOKENS, timeoutSeconds: CLAUDE_TIMEOUT_SECONDS };
}

/** Limite de la courte demande du test de connexion : une IA qui réfléchit avant de répondre y passe d'abord, sur ce poste aussi (D-1266). */
export const testMaxTokens = (chosen: number | undefined): number => Math.max(CLAUDE_TEST_MAX_TOKENS, chosen ?? 0);

/** Délai du test : court pour un service en ligne ; une IA de ce poste ou du réseau charge d'abord son modèle, et garde le délai de la connexion. */
export function testTimeoutSeconds(d: ProviderDescriptor, onStation: boolean, chosen: number | undefined): number {
  const own = chosen ?? defaultLimits(d).timeoutSeconds;
  if (d.protocol === 'claude-code') return Math.max(Math.min(own, TEST_TIMEOUT_SECONDS), CLAUDE_CODE_TEST_SECONDS);
  return onStation || d.runsLocally ? own : Math.min(own, TEST_TIMEOUT_SECONDS);
}
