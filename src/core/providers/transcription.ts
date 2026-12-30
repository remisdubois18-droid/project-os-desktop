/**
 * Adaptateur de transcription (mission 2, UC-31 ; D2-7) : API « audio/transcriptions » compatible OpenAI — requête
 * `multipart/form-data` (modèle, format de réponse détaillé, langue facultative, fichier audio), lecture des segments
 * horodatés. Fonctions pures, sans réseau (le transport borné unique est celui de `transport.ts`).
 */
import { AssistantError, httpError, type UploadRequestSpec } from './protocols';
import type { TranscriptionRequest, TranscriptionResult, TranscriptionSegment } from './catalog';

/** Taille maximale d'un audio envoyé à un moteur externe (octets), affichée avant l'envoi ; un service peut en accepter moins (`uploadLimit`). */
export const TRANSCRIPTION_MAX_UPLOAD_BYTES = 100 * 1024 * 1024;

export interface TranscriptionSettings {
  baseUrl: string;
  model: string;
  /** Modèle dont le service a refusé la réponse avec les heures : le texte seul lui est demandé ensuite (D-1255). */
  untimedModel?: string | undefined;
}

const hostOf = (baseUrl: string): string => {
  try {
    return new URL(baseUrl.trim()).hostname.toLowerCase();
  } catch {
    return '';
  }
};

/** Taille acceptée par le service de cette adresse. OpenAI compte aussi le reste de la demande : une petite marge lui est laissée. */
export function uploadLimit(baseUrl: string | null | undefined): { maxBytes: number; text: string } {
  if (hostOf(baseUrl ?? '') === 'api.openai.com') return { maxBytes: 25 * 1024 * 1024 - 64 * 1024, text: 'moins de 25 Mo' };
  return { maxBytes: TRANSCRIPTION_MAX_UPLOAD_BYTES, text: `${TRANSCRIPTION_MAX_UPLOAD_BYTES / 1024 / 1024} Mo au plus` };
}

/**
 * Ce qui se demande à ce service (D-1255) : `detailed`, passages avec leurs heures (`verbose_json`) ; `segments`, la même chose à la
 * façon de Mistral, voix comprises ; `text`, le texte seul, quand le modèle ne rend rien d'autre.
 */
export type TranscriptionReply = 'detailed' | 'segments' | 'text';
export function replyAskedOf(s: TranscriptionSettings): TranscriptionReply {
  if (hostOf(s.baseUrl) === 'api.mistral.ai') return 'segments';
  const model = s.model.trim();
  return /(?:^|\/)gpt-(?:[\w.]+-)*transcribe/i.test(model) || s.untimedModel === model ? 'text' : 'detailed';
}

/** Le service refuse la réponse avec les heures : seule cette cause fait demander ensuite le texte seul. */
export const refusesTimes = (status: number, bodyText: string): boolean => (status === 400 || status === 422) && /response_format|verbose_json/i.test(bodyText);

const enc = new TextEncoder();

/** Nom de fichier sûr dans un en-tête de partie (guillemets et retours à la ligne retirés). */
function safeName(name: string): string {
  return name.replace(/["\r\n\\]/g, '_').slice(0, 200) || 'audio';
}

/** Position de `needle` dans `hay` à partir de `from`, ou -1 (coût proportionnel à la taille de `hay` × `needle`). */
function indexOfBytes(hay: Uint8Array, needle: Uint8Array, from = 0): number {
  const first = needle[0]!;
  outer: for (let i = hay.indexOf(first, from); i !== -1 && i <= hay.length - needle.length; i = hay.indexOf(first, i + 1)) {
    for (let j = 1; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
}

/**
 * Frontière multipart déterministe à partir du contenu (requête reproductible, aucune dépendance au hasard) ; elle ne
 * doit jamais apparaître dans l'audio (RFC 2046). Base tirée de l'empreinte ; si la base apparaît, variante
 * `<base>x<n>z` avec le plus petit `n` absent. Un seul parcours de l'audio (M2R1-M-4) : chaque occurrence de la base
 * est lue une fois et marque le `n` qu'elle porte ; le délimiteur `z` empêche qu'une variante soit le début d'une autre.
 */
export function boundaryFor(audio: Uint8Array): string {
  let h = 2166136261;
  for (let i = 0; i < audio.length; i += Math.max(1, Math.floor(audio.length / 4096))) h = Math.imul(h ^ audio[i]!, 16777619) >>> 0;
  const base = `----ProjectOS${h.toString(16)}${audio.length.toString(16)}`;
  const needle = enc.encode(base);
  const used = new Set<number>();
  let found = false;
  for (let i = indexOfBytes(audio, needle); i !== -1; i = indexOfBytes(audio, needle, i + 1)) {
    found = true;
    let k = i + needle.length;
    if (audio[k] !== 0x78 /* x */) continue;
    let n = 0;
    const start = ++k;
    while (k < audio.length && k - start < 9 && audio[k]! >= 0x30 && audio[k]! <= 0x39) n = n * 10 + (audio[k++]! - 0x30);
    if (k > start && audio[k] === 0x7a /* z */) used.add(n);
  }
  if (!found) return base;
  let n = 1;
  while (used.has(n)) n++;
  return `${base}x${n}z`;
}

/** Requête d'envoi d'un audio : nom, type et langue viennent de la demande de transcription (`catalog.ts`, D2-7). */
export function buildTranscriptionRequest(
  settings: TranscriptionSettings,
  secret: string | null,
  audio: Uint8Array,
  req: Pick<TranscriptionRequest, 'fileName' | 'mimeType' | 'language'>,
): UploadRequestSpec {
  const { fileName, mimeType, language } = req;
  if (!settings.model.trim()) throw new AssistantError('bad_request', 'Choisissez ou saisissez un modèle de transcription.');
  const limit = uploadLimit(settings.baseUrl);
  if (audio.length > limit.maxBytes) throw new AssistantError('too_large', `L’audio dépasse la taille maximale d’envoi (${limit.text}) : rien n’a été envoyé.`);
  const boundary = boundaryFor(audio);
  const field = (name: string, value: string) => enc.encode(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`);
  const reply = replyAskedOf(settings);
  const parts: Uint8Array[] = [field('model', settings.model)];
  if (reply === 'segments') parts.push(field('timestamp_granularities', 'segment'), field('diarize', 'true'));
  else parts.push(field('response_format', reply === 'text' ? 'json' : 'verbose_json'));
  // `gpt-transcribe` a remplacé `language` par une liste et refuse l'ancien champ.
  if (language) parts.push(field(/(?:^|\/)gpt-transcribe/i.test(settings.model.trim()) ? 'languages[]' : 'language', language));
  parts.push(enc.encode(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${safeName(fileName)}"\r\nContent-Type: ${mimeType}\r\n\r\n`), audio, enc.encode(`\r\n--${boundary}--\r\n`));
  const total = parts.reduce((n, p) => n + p.length, 0);
  const body = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    body.set(p, at);
    at += p.length;
  }
  const headers: Record<string, string> = { 'content-type': `multipart/form-data; boundary=${boundary}`, accept: 'application/json' };
  if (secret) headers.authorization = `Bearer ${secret}`;
  return { method: 'POST', url: `${settings.baseUrl.replace(/\/+$/, '')}/audio/transcriptions`, headers, body };
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function parseTranscriptionResponse(status: number, bodyText: string, requestedModel: string): TranscriptionResult {
  // Message du moteur dans `message` (rendu à l'appelant seulement) ; `kept`, seul texte gardé, n'en reprend rien : un
  // moteur peut recopier une partie de ce qu'il a reçu (sonde P10, `httpError`).
  if (status < 200 || status >= 300) throw httpError(status, bodyText);
  let j: Record<string, unknown>;
  try {
    const parsed = JSON.parse(bodyText) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('forme');
    j = parsed as Record<string, unknown>;
  } catch {
    throw new AssistantError('invalid_response', 'Réponse du moteur de transcription illisible (JSON attendu) : rien n’a été enregistré.');
  }
  const text = typeof j.text === 'string' ? j.text.trim() : null;
  const raw = Array.isArray(j.segments) ? j.segments : [];
  const segments: TranscriptionSegment[] = [];
  // Un repère de voix (« speaker_1 ») n'est pas un nom : « Voix 1 », comme sur ce poste (D-1073).
  const voices = new Map<string, string>();
  const voiceOf = (id: string) => voices.get(id) ?? voices.set(id, `Voix ${voices.size + 1}`).get(id)!;
  for (const s of raw) {
    if (!s || typeof s !== 'object') continue;
    const o = s as Record<string, unknown>;
    const start = num(o.start);
    const end = num(o.end);
    if (typeof o.text !== 'string' || start === null || end === null) continue;
    segments.push({ startMs: Math.round(start * 1000), endMs: Math.round(end * 1000), text: o.text.trim(), speaker: typeof o.speaker === 'string' ? o.speaker : typeof o.speaker_id === 'string' && o.speaker_id ? voiceOf(o.speaker_id) : null });
  }
  if (text === null && segments.length === 0) throw new AssistantError('invalid_response', 'Réponse du moteur de transcription sans texte : rien n’a été enregistré.');
  const full = text ?? segments.map((s) => s.text).join(' ');
  return {
    language: typeof j.language === 'string' ? j.language : null,
    text: full,
    segments: segments.length ? segments : [{ startMs: 0, endMs: Math.round((num(j.duration) ?? 0) * 1000), text: full, speaker: null }],
    model: typeof j.model === 'string' && j.model ? j.model : requestedModel,
  };
}
