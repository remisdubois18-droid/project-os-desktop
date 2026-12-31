/**
 * Mesure d'une IA de ce poste (D-1397) et aide au choix d'un modèle : texte d'essai inventé, vitesses, temps attendu pour une
 * question sur un projet. Fonctions pures, sans réseau ; aucun texte de l'espace n'entre dans l'essai.
 */
import type { AssistantRequest } from './protocols';

/** Taille du texte d'essai : assez pour mesurer la lecture, assez court pour tenir dans le plus petit contexte courant (4 096 jetons). */
const PROBE_CHARS = 4000;
const PROBE_MAX_TOKENS = 160;
/** Longueur habituelle d'une réponse à une question, et place prise en plus par un modèle qui réfléchit d'abord. */
const ANSWER_TOKENS = 300;
const THINKING_TOKENS = 1000;

const WORK = ['préparer la salle', 'relire le document', 'appeler le fournisseur', 'vérifier le matériel', 'envoyer le compte rendu'];

const probeLine = (i: number): string => `[A-${i}] Action ${i} | ${WORK[i % WORK.length]} | état : ${i % 3 ? 'à faire' : 'terminé'} | échéance : ${1 + (i % 28)} mars | personne : équipe ${1 + (i % 6)}\n`;

/** Demande courte, qui charge le modèle s'il ne l'est pas. `nonce` : évite qu'une demande déjà lue soit reprise de la mémoire du logiciel. */
export const wakeRequest = (nonce: string): AssistantRequest => ({ system: `Essai ${nonce}. Réponds en français.`, messages: [{ role: 'user', content: 'Réponds « prêt ».' }], maxTokens: 16 });

/** Demande chronométrée. */
export function probeRequest(nonce: string): AssistantRequest {
  let list = '';
  for (let i = 1; list.length < PROBE_CHARS; i++) list += probeLine(i);
  return { system: `Essai ${nonce}. Réponds en français.`, messages: [{ role: 'user', content: `Voici une liste inventée.\n${list}\nRésume cette liste en cinq phrases.` }], maxTokens: PROBE_MAX_TOKENS };
}

export const requestChars = (r: AssistantRequest): number => r.system.length + r.messages.reduce((n, m) => n + m.content.length, 0);

/** Ce que la demande chronométrée a donné. */
export interface ProbeResult {
  chars: number;
  /** Du départ au premier texte produit. */
  firstMs: number;
  /** Du premier au dernier texte produit. */
  writeMs: number;
  /** Jetons écrits après le premier. */
  written: number;
  inputTokens: number | null;
  thinks: boolean;
}

export interface AiSpeed {
  /** Caractères lus par seconde. */
  readPerSecond: number;
  /** Jetons (environ trois quarts de mot) écrits par seconde. */
  writePerSecond: number;
  /** Jetons par caractère de texte. */
  tokensPerChar: number;
  thinks: boolean;
}

/** Part habituelle en français, quand le logiciel ne donne pas son décompte. */
const USUAL_TOKENS_PER_CHAR = 0.35;

export const speedOf = (p: ProbeResult): AiSpeed => ({
  readPerSecond: p.chars / (Math.max(p.firstMs, 1) / 1000),
  writePerSecond: p.written / (Math.max(p.writeMs, 1) / 1000),
  tokensPerChar: p.inputTokens ? p.inputTokens / p.chars : USUAL_TOKENS_PER_CHAR,
  thinks: p.thinks,
});

export interface AiEstimate {
  /** Taille de la demande, en caractères et en jetons (réponse comprise). */
  chars: number;
  tokens: number;
  /** Secondes avant le premier mot de la réponse, puis jusqu'au dernier. */
  firstSeconds: number;
  totalSeconds: number;
  /** La demande tient dans le contexte du modèle ; `null` : contexte inconnu. */
  fits: boolean | null;
}

/** Temps attendu pour une demande de `chars` caractères ; `context` : nombre de jetons que le modèle garde en tête, réponse comprise. */
export function estimateOf(speed: AiSpeed, chars: number, context: number | null): AiEstimate {
  const thinking = speed.thinks ? THINKING_TOKENS / speed.writePerSecond : 0;
  const firstSeconds = chars / speed.readPerSecond + thinking;
  const tokens = Math.ceil(chars * speed.tokensPerChar) + ANSWER_TOKENS + (speed.thinks ? THINKING_TOKENS : 0);
  return { chars, tokens, firstSeconds, totalSeconds: firstSeconds + ANSWER_TOKENS / speed.writePerSecond, fits: context === null ? null : tokens <= context };
}

/** Durée attendue, dite sans fausse précision. */
export function aboutDuration(seconds: number): string {
  if (seconds < 10) return 'moins de 10 secondes';
  if (seconds <= 90) return `environ ${Math.ceil(seconds / 5) * 5} secondes`;
  return `environ ${Math.ceil(seconds / 60)} minutes`;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const listIn = (v: unknown, key: string): Record<string, unknown>[] => (isObject(v) && Array.isArray(v[key]) ? v[key].filter(isObject) : []);
const lengthOf = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : null);
/** Ollama ajoute « :latest » à un modèle nommé sans étiquette. */
const sameModel = (a: unknown, model: string): boolean => a === model || a === `${model}:latest`;

/** Contexte du modèle chargé, lu dans la liste du logiciel : `/api/ps` d'Ollama ou `/api/v1/models` de LM Studio. */
export function loadedContext(list: unknown, model: string): number | null {
  for (const m of listIn(list, 'models')) {
    if (sameModel(m.name, model) || sameModel(m.model, model)) return lengthOf(m.context_length);
    const instances = listIn(m, 'loaded_instances');
    const own = instances.find((i) => i.id === model) ?? (m.key === model ? instances[0] : undefined);
    if (own) return isObject(own.config) ? lengthOf(own.config.context_length) : null;
  }
  return null;
}

/** Modèle conseillé selon la mémoire du poste : noms et tailles relevés le 30 décembre 2026 dans la bibliothèque d'Ollama. */
export interface ModelAdvice {
  /** Mémoire du poste à partir de laquelle ce conseil vaut, en Go. */
  from: number;
  model: string;
  sizeGb: number;
  use: string;
}

/** Ministral 3 : écrit en français, licence libre (Apache 2.0), répond sans longue réflexion. */
export const MODEL_ADVICE: readonly ModelAdvice[] = [
  { from: 24, model: 'ministral-3:14b', sizeGb: 9, use: 'les meilleures réponses des trois, à réserver à un poste avec une carte graphique' },
  { from: 12, model: 'ministral-3:8b', sizeGb: 6, use: 'un bon équilibre pour questionner un projet' },
  { from: 0, model: 'ministral-3:3b', sizeGb: 3, use: 'des questions simples, à relire de près' },
];

export const adviceFor = (memoryGb: number): ModelAdvice => MODEL_ADVICE.find((a) => memoryGb >= a.from)!;

/** Contexte à régler pour qu'une question sur un grand projet tienne (60 000 caractères de données, réponse comprise). */
export const ADVISED_CONTEXT = 32_768;
