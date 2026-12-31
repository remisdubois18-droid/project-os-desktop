/**
 * Connexion par clé API en une étape (D-581) — fonctions pures : services proposés, modèles utiles à l'assistant et modèle
 * proposé. Aucun identifiant de modèle complet n'est écrit ici : tout vient de la liste **lue auprès du service** ; seules
 * des familles sont reconnues, et une liste inconnue reste entièrement proposée.
 */

import { findProvider } from './catalog';
import { runsElsewhere } from './endpoint';

export const KEY_SERVICE_IDS = ['anthropic', 'openai', 'gemini', 'mistral'] as const;
export type KeyServiceId = (typeof KEY_SERVICE_IDS)[number];

export interface KeyService {
  id: KeyServiceId;
  /** Nom de la connexion créée et du choix à l'écran. */
  label: string;
  /** Destinataire nommé dans l'accord. */
  company: string;
  /** Page du service où créer la clé. */
  keyPage: string;
  /** Ce qui distingue la clé de l'abonnement, en une phrase. */
  billing: string;
}

export const KEY_SERVICES: readonly KeyService[] = [
  { id: 'anthropic', label: 'Claude', company: 'Anthropic', keyPage: 'platform.claude.com', billing: 'Un abonnement Claude (Pro, Max…) ne suffit pas : il faut une clé API, facturée à part.' },
  { id: 'openai', label: 'OpenAI', company: 'OpenAI', keyPage: 'platform.openai.com', billing: 'Un abonnement ChatGPT (Plus, Pro…) ne suffit pas : il faut une clé API, facturée à part.' },
  { id: 'gemini', label: 'Gemini', company: 'Google', keyPage: 'aistudio.google.com', billing: 'La clé est facturée selon l’usage. Avec une clé gratuite, Google peut réutiliser vos textes.' },
  { id: 'mistral', label: 'Mistral', company: 'Mistral AI', keyPage: 'console.mistral.ai', billing: 'La clé est facturée selon l’usage. Mistral est une entreprise française.' },
];

/** Vrai si l'adresse est celle du service lui-même : sinon, ni la clé ni l'accord ne peuvent le nommer comme destinataire. */
export function isServiceAddress(id: string, url: string | null): boolean {
  const own = findProvider(id)?.defaultBaseUrl;
  try {
    return !!own && !!url && new URL(url).origin === new URL(own).origin;
  } catch {
    return false;
  }
}

export const keyService = (id: string): KeyService | null => KEY_SERVICES.find((s) => s.id === id) ?? null;

const NUMERIC = new Intl.Collator('en', { numeric: true });
/** Nom comparé sans sa date finale : « …-5-20260101 » est plus ancien que « …-5-6 ». */
const undated = (id: string) => id.replace(/-(?:\d{8}|\d{4}-\d{2}-\d{2})$/, '');
const newest = (ids: readonly string[]): string | null => [...ids].sort((a, b) => NUMERIC.compare(undated(b), undated(a)) || a.length - b.length)[0] ?? null;

/** Modèles qui ne répondent pas à une question écrite (son, image, recherche, classement…). */
const NOT_CHAT = /embed|moderation|audio|realtime|transcri|whisper|tts|speech|voxtral|image|imagen|dall-e|sora|veo|video|ocr|search|instruct|rerank|live|aqa/i;
/** Jamais utilisables pour une question, quel que soit le service (IA du poste comprise, où « instruct » est au contraire courant). */
const NEVER_CHAT = /embed|rerank|whisper|moderation/i;
/** Anciens modèles d'OpenAI (GPT-3.5, GPT-4 d'origine) écartés : leur réponse est plafonnée sous la limite demandée. */
const FAMILY: Readonly<Record<string, RegExp>> = { anthropic: /^claude-/, openai: /^(?:gpt-(?!3\.5|4(?:$|-))|chatgpt-|o\d)/, 'chatgpt-account': /./, gemini: /^gemini-/, mistral: /./ };

/** Modèles lus à proposer pour l'assistant ; si aucun n'est reconnu, toute la liste moins ceux qui ne répondent jamais. */
export function assistantModels(providerId: string, ids: readonly string[]): string[] {
  const usable = ids.filter((id) => !NEVER_CHAT.test(id));
  const family = FAMILY[providerId];
  if (!family) return usable;
  const kept = usable.filter((id) => family.test(id) && !NOT_CHAT.test(id));
  return kept.length ? kept : usable;
}

/** Familles proposées d'abord, dans cet ordre : un bon équilibre entre qualité, vitesse et prix. */
const PREFERRED: Readonly<Record<string, readonly RegExp[]>> = {
  anthropic: [/^claude-opus-/, /^claude-sonnet-/],
  openai: [/^gpt-[\d.]+-sol$/, /^gpt-[\d.]+$/, /^gpt-/],
  'chatgpt-account': [/^gpt-[\d.]+-sol$/, /^gpt-[\d.]+$/, /^gpt-/],
  gemini: [/^gemini-[\d.]+-flash$/, /^gemini-[\d.]+-(?!.*preview)/, /^gemini-/],
  mistral: [/^mistral-large-latest$/, /^mistral-large-/, /^mistral-small-/, /^mistral-/],
};

/**
 * Modèle proposé parmi les identifiants lus : dans la première famille présente, le numéro le plus élevé ; sinon le premier
 * de la liste ; `null` pour une liste vide. Toujours modifiable par la personne.
 */
export function preferredModel(providerId: string, ids: readonly string[]): string | null {
  const usable = assistantModels(providerId, ids);
  for (const family of PREFERRED[providerId] ?? []) {
    const found = newest(usable.filter((id) => family.test(id)));
    if (found) return found;
  }
  // Une IA de ce poste : d'abord un modèle qui y est vraiment (D-1397).
  return usable.find((id) => !runsElsewhere(id)) ?? usable[0] ?? null;
}
