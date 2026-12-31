/**
 * Réponse reçue au fur et à mesure (D-1395) : lecture d'un flux d'événements (`data: {…}`), sans réseau.
 *
 * Deux lectures du même flux : `PartialReply` suit le texte pendant qu'il arrive, pour l'écran seulement ; à la fin,
 * `completionOfStream` rend la même forme qu'une réponse reçue d'un bloc, et c'est elle qui est lue, vérifiée et gardée.
 */

const asObject = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Texte suivi pendant la réception : au-delà, l'écran n'avance plus, la réponse complète si. */
const PARTIAL_MAX_CHARS = 100_000;

/** Corps écrit en événements : première ligne utile « data: », « event: », « id: », « retry: » ou un commentaire. */
export const isEventStream = (body: string): boolean => /^\s*(?:(?:data|event|id|retry):|:)/.test(body);

function eventOf(line: string): Record<string, unknown> | null {
  if (!line.startsWith('data:')) return null;
  try {
    return asObject(JSON.parse(line.slice(5)));
  } catch {
    // « [DONE] », ou une ligne illisible : rien à en lire.
    return null;
  }
}

/** Événements JSON d'un corps complet, dans l'ordre. */
export const eventsOf = (body: string): Record<string, unknown>[] =>
  body
    .split(/\r?\n/)
    .map(eventOf)
    .filter((e) => e !== null);

const contentText = (content: unknown): string =>
  typeof content === 'string' ? content : (Array.isArray(content) ? content : []).map(asObject).map((b) => (b.type === 'text' && typeof b.text === 'string' ? b.text : '')).join('');

const firstChoice = (event: Record<string, unknown>): Record<string, unknown> => asObject(Array.isArray(event.choices) ? event.choices[0] : null);

/** Texte ajouté par un événement : « chat/completions », ou API Responses. */
function deltaOf(event: Record<string, unknown>): string {
  if (event.type === 'response.output_text.delta') return typeof event.delta === 'string' ? event.delta : '';
  return contentText(asObject(firstChoice(event).delta).content);
}

/** Suite d'événements « chat/completions » remise sous la forme d'une réponse d'un bloc. */
export interface StreamedCompletion {
  /** Forme de `POST /chat/completions` sans flux. */
  completion: Record<string, unknown>;
  /** Le modèle a dit pourquoi il s'arrêtait : la réponse est entière. */
  ended: boolean;
  /** Erreur annoncée au milieu du flux. */
  error: unknown;
}

export function completionOfStream(body: string): StreamedCompletion {
  let content = '';
  let refusal = '';
  let finish: string | null = null;
  let model: string | null = null;
  let usage: unknown = null;
  let error: unknown = null;
  for (const event of eventsOf(body)) {
    if (event.error) error ??= event.error;
    const choice = firstChoice(event);
    const refused = asObject(choice.delta).refusal;
    content += contentText(asObject(choice.delta).content);
    if (typeof refused === 'string') refusal += refused;
    if (typeof choice.finish_reason === 'string' && choice.finish_reason) finish = choice.finish_reason;
    if (typeof event.model === 'string' && event.model) model = event.model;
    // Le décompte arrive après la fin, dans un événement sans texte.
    if (event.usage) usage = event.usage;
  }
  return { completion: { model, choices: [{ message: { content: content || null, ...(refusal ? { refusal } : {}) }, finish_reason: finish }], usage }, ended: finish !== null, error };
}

/** Texte produit par un événement, réflexion d'un modèle comprise (`reasoning` chez Ollama, `reasoning_content` chez LM Studio). */
function producedBy(event: Record<string, unknown>): { text: string; thought: boolean } {
  const text = deltaOf(event);
  if (text) return { text, thought: false };
  const delta = asObject(firstChoice(event).delta);
  const thought = [delta.reasoning, delta.reasoning_content].find((v) => typeof v === 'string' && v !== '');
  return { text: typeof thought === 'string' ? thought : '', thought: thought !== undefined };
}

/** Événements d'un flux, au fil des morceaux : ils arrivent coupés n'importe où, même au milieu d'une lettre accentuée. */
class EventReader {
  readonly #decoder = new TextDecoder();
  /** Ligne pas encore finie, en morceaux : elle n'est relue qu'une fois, à sa fin. */
  #rest: string[] = [];

  read(chunk: Uint8Array): Record<string, unknown>[] {
    const lines = this.#decoder.decode(chunk, { stream: true }).split('\n');
    const open = lines.pop()!;
    if (lines.length) {
      lines[0] = this.#rest.join('') + lines[0]!;
      this.#rest = [];
    }
    if (open) this.#rest.push(open);
    return lines.map(eventOf).filter((e) => e !== null);
  }
}

/** Montre d'une réponse au fur et à mesure (D-1397) : premier et dernier texte produits, et décompte annoncé. Rien du texte n'est gardé. */
export class ReplyClock {
  readonly #events = new EventReader();
  first: number | null = null;
  last = 0;
  chars = 0;
  /** Morceaux de texte reçus après le premier. */
  steps = 0;
  /** Le modèle réfléchit avant de répondre. */
  thinks = false;
  inputTokens: number | null = null;
  outputTokens: number | null = null;

  push(chunk: Uint8Array, now: number): void {
    for (const event of this.#events.read(chunk)) {
      const usage = asObject(event.usage);
      if (typeof usage.prompt_tokens === 'number') this.inputTokens = usage.prompt_tokens;
      if (typeof usage.completion_tokens === 'number') this.outputTokens = usage.completion_tokens;
      const { text, thought } = producedBy(event);
      if (!text) continue;
      this.thinks ||= thought || text.includes('<think>');
      this.chars += text.length;
      if (this.first === null) this.first = now;
      else this.steps++;
      this.last = now;
    }
  }
}

/** Texte suivi pendant la réception. */
export class PartialReply {
  readonly #events = new EventReader();
  #text = '';

  get text(): string {
    return this.#text;
  }

  push(chunk: Uint8Array): void {
    if (this.#text.length >= PARTIAL_MAX_CHARS) return;
    for (const event of this.#events.read(chunk)) this.#text += deltaOf(event);
  }
}

const ESCAPES: Readonly<Record<string, string>> = { n: '\n', t: '\t', r: '', b: '', f: '' };

/** Début d'un texte JSON encore ouvert, jusqu'à son guillemet de fin ou à ce qui est arrivé. */
function openString(s: string): string {
  let out = '';
  for (let i = 0; i < s.length && s[i] !== '"'; i++) {
    if (s[i] !== '\\') {
      out += s[i];
      continue;
    }
    const e = s[++i];
    if (e === undefined) break;
    if (e !== 'u') {
      out += ESCAPES[e] ?? e;
      continue;
    }
    const code = s.slice(i + 1, i + 5);
    if (!/^[0-9a-fA-F]{4}$/.test(code)) break;
    out += String.fromCharCode(parseInt(code, 16));
    i += 4;
  }
  // Moitié d'un signe sur deux : l'autre moitié n'est pas encore arrivée.
  return out.replace(/[\uD800-\uDBFF]$/, '');
}

/**
 * Ce qui se lit déjà d'une réponse en cours : le champ `answer` du format demandé, sans ses signes de mise en forme. Un texte écrit
 * hors du format ne se lit qu'à la fin : rien ne le distingue encore de la réflexion du modèle, qui ne se montre jamais.
 */
export function partialAnswer(raw: string): string {
  // Certains modèles n'écrivent que la balise de fin de leur réflexion.
  const end = raw.search(/<\/think>/i);
  if (end < 0 && /^\s*<think>/i.test(raw)) return '';
  const text = end < 0 ? raw : raw.slice(end + '</think>'.length);
  const field = /"answer"\s*:\s*"/.exec(text);
  return field ? openString(text.slice(field.index + field[0].length)).trim() : '';
}
