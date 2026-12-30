/**
 * Données à reconnaître par leur forme (D-847) et valeurs déjà connues comme à masquer (D-845). Fonctions pures, durée proportionnelle à la
 * taille du texte (SEC-N19) : chaque motif commence en tête de mot, chaque valeur connue est cherchée par son premier mot.
 */
import type { MaskKind } from './anonymize';

/** Valeur reconnue une fois comme à masquer : elle l'est aussi là où plus rien ne l'annonce. */
export interface SaidValue {
  text: string;
  kind: MaskKind;
}

/** Portée d'une donnée reconnue ; `key` : son identité (deux portées de même clé reçoivent la même étiquette). */
export interface ShapeHit {
  start: number;
  end: number;
  kind: MaskKind;
  key: string;
}

/* ---------------------------------------------------------------------------------------------------- Carte bancaire */

/** Carte écrite en groupes, ou collée (seize chiffres, quinze pour les cartes en 34 et 37 : un SIRET ou un IMEI n'en est pas une). */
const CARD = /(?<![\p{L}\p{N}.,/-])(?:[2-6]\d{3}(?:[ .-]\d{4}){3}(?:[ .-]\d{1,3})?|3[47]\d{2}[ .-]\d{6}[ .-]\d{5}|3[47]\d{13}|[2-6]\d{15})(?![\p{L}\p{N}])/gu;

/** Chiffre de contrôle d'une carte (Luhn) : une autre suite de chiffres n'est presque jamais prise. */
export function isCardNumber(written: string): boolean {
  const digits = written.replace(/\D/g, '');
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    const d = Number(digits[digits.length - 1 - i]);
    const x = i % 2 ? d * 2 : d;
    sum += x > 9 ? x - 9 : x;
  }
  return digits.length >= 13 && sum % 10 === 0;
}

/* ------------------------------------------------------------------------------------------------- Adresses secrètes */

const URL_WRITTEN = /(?<![\p{L}\p{N}])https?:\/\/[^\s<>"«»‹›|]+/giu;
const under = (host: string, parent: string) => host === parent || host.endsWith(`.${parent}`);
/** Paramètre d'adresse qui porte une clé ou un jeton. */
const SECRET_PARAM = /[?&#](?:key|token|sig|signature|secret|password|pwd|api[_-]?key|access[_-]?token|auth|code)=[^&\s]{6,}/i;

/** Adresse qui donne un accès à elle seule : canal d'un outil de discussion, identifiants avant le serveur, clé en paramètre. */
function isSecretUrl(written: string): boolean {
  const m = /^https?:\/\/([^/?#]*)([^?#]*)/i.exec(written);
  if (!m) return false;
  const authority = m[1]!;
  const at = authority.lastIndexOf('@');
  if (at > 0 && authority.slice(0, at).includes(':')) return true;
  const host = authority.slice(at + 1).replace(/:\d+$/, '').toLowerCase();
  const path = m[2]!;
  if ((host === 'hooks.slack.com' || host === 'hooks.slack-gov.com') && path.length > 1) return true;
  if ((under(host, 'discord.com') || under(host, 'discordapp.com')) && /^\/api\/(?:v\d+\/)?webhooks\//i.test(path)) return true;
  if (under(host, 'webhook.office.com') || (under(host, 'outlook.office.com') && /^\/webhook/i.test(path))) return true;
  // Mattermost, Rocket.Chat : « /hooks/ » puis un code long.
  if (/\/hooks\/[^/]{12,}/.test(path)) return true;
  return SECRET_PARAM.test(written);
}

/* ---------------------------------------------------------------------------------------------- Clés et couples d'accès */

/** Clé secrète de quarante signes sans annonce : majuscules, minuscules et chiffres mêlés. */
const BARE_KEY = /(?<![\w/+=-])[A-Za-z0-9/+]{40}(?![\w/+=-])/g;
/** « login admin / Soleil2026! » : la valeur après la barre, si elle mêle lettres et chiffres. */
const LOGIN_PAIR = /(?<![\p{L}\p{N}])(?:logins?|identifiants?|users?|usernames?)[ \t]{0,3}[:=]?[ \t]{0,3}[^\s/|]{1,64}[ \t]{0,3}\/[ \t]{0,3}(?<value>[^\s|]{3,200})/giu;
/** Numéro d'un titre d'identité, annoncé (« passeport 12AB34567 », « CNI n° X4RTBPFW4 ») : huit à quinze signes, deux chiffres au moins (D-1265). */
const ID_PAPER = /(?<![\p{L}\p{N}])(?:[Pp]asseports?|PASSEPORT|(?:[Cc]artes?|CARTE) (?:nationales? |NATIONALE )?[dD]['’](?:identit[ée]|IDENTIT[EÉ])|CNI|(?:[Tt]itres?|[Cc]artes?) de s[ée]jour|[Pp]ermis de conduire)(?:[ \u00A0\u202F]{0,3}(?:fran[çc]aise?|n[°ºo]\.?|num[ée]ro|est|[:=,]))*[ \u00A0\u202F]{0,3}(?<value>\d{2} ?[A-Za-z]{2} ?\d{5}|[A-Z0-9]{8,15})(?![\p{L}\p{N}])/gu;
/** Signes de ponctuation qui ferment une phrase après la valeur. */
const TRAIL = /[.,;:)\]»”"'’]+$/u;

/** Ne ressemble pas à un mot ordinaire : chiffre, signe, ou capitale après la première lettre (un « ! » final ne compte pas). */
export function looksSecret(value: string): boolean {
  const core = value.replace(/[!?]+$/u, '');
  return /\p{N}/u.test(core) || /[^\p{L}\p{N}'’-]/u.test(core) || /^.+\p{Lu}/u.test(core);
}

export function shapeHits(text: string): ShapeHit[] {
  const hits: ShapeHit[] = [];
  for (const m of text.matchAll(CARD)) if (isCardNumber(m[0])) hits.push({ start: m.index, end: m.index + m[0].length, kind: 'identifier', key: `carte:${m[0].replace(/\D/g, '')}` });
  for (const m of text.matchAll(URL_WRITTEN)) {
    const url = m[0].replace(TRAIL, '');
    if (isSecretUrl(url)) hits.push({ start: m.index, end: m.index + url.length, kind: 'secret', key: url });
  }
  for (const m of text.matchAll(BARE_KEY)) if (/[A-Z]/.test(m[0]) && /[a-z]/.test(m[0]) && /\d/.test(m[0])) hits.push({ start: m.index, end: m.index + m[0].length, kind: 'secret', key: m[0] });
  for (const m of text.matchAll(ID_PAPER)) {
    const value = m.groups!.value!;
    const start = m.index + m[0].length - value.length;
    if (value.replace(/\D/g, '').length >= 2) hits.push({ start, end: start + value.length, kind: 'identifier', key: `titre:${value.replace(/ /g, '')}` });
  }
  for (const m of text.matchAll(LOGIN_PAIR)) {
    const value = m.groups!.value!.replace(TRAIL, '');
    const start = m.index + m[0].length - m.groups!.value!.length;
    if (value.length >= 8 && /\p{L}/u.test(value) && /\p{N}/u.test(value)) hits.push({ start, end: start + value.length, kind: 'secret', key: value });
  }
  return hits;
}

/* ---------------------------------------------------------------------------------------- Valeurs déjà reconnues (D-845) */

/** Longueurs essayées à partir d'un même premier mot : la durée reste bornée (les plus courtes sont gardées). */
const LENGTHS_MAX = 48;
const WORDS = /[\p{L}\p{N}]+/gu;
const isWordChar = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c);

/**
 * Une valeur assez particulière pour être masquée partout. Les autres (mot de passe fait d'un mot ordinaire, code de quatre chiffres, montant)
 * ne le sont que dans les échanges rappelés, où l'annonce a pu disparaître : ailleurs, elles masqueraient des mots courants.
 */
function everywhere(v: SaidValue): boolean {
  if (v.kind === 'amount') return false;
  if (v.kind === 'person') return true;
  if (v.kind !== 'secret') return v.text.length >= 4;
  // Une capitale intérieure ne suffit pas : c'est aussi l'écriture d'un nom de logiciel.
  return v.text.length >= 4 && looksSecret(v.text.toLowerCase()) && !/^\d{1,5}$/.test(v.text);
}

/**
 * Apparitions des valeurs données, en mots entiers et telles qu'écrites. `recalled` : portée des échanges rappelés, où toute valeur est prise.
 * `keyOf` donne l'identité d'une valeur (celle de l'apparition reconnue dans le texte, s'il y en a une).
 */
export function saidHits(text: string, values: readonly SaidValue[], recalled: readonly [number, number] | null, keyOf: (v: SaidValue) => string): ShapeHit[] {
  /** Premier mot → longueurs et valeurs qui commencent par lui. */
  const byWord = new Map<string, { lengths: number[]; found: Map<string, { value: SaidValue; lead: number }> }>();
  for (const value of values) {
    const first = value.text.length >= 3 ? new RegExp(WORDS.source, 'u').exec(value.text) : null;
    if (!first) continue;
    const slot = byWord.get(first[0]) ?? { lengths: [], found: new Map() };
    if (slot.found.has(value.text)) continue;
    slot.found.set(value.text, { value, lead: first.index });
    byWord.set(first[0], slot);
  }
  if (byWord.size === 0) return [];
  for (const slot of byWord.values()) slot.lengths = [...new Set([...slot.found.values()].map((f) => f.value.text.length * 256 + Math.min(f.lead, 255)))].sort((a, b) => b - a).slice(-LENGTHS_MAX);
  const hits: ShapeHit[] = [];
  for (const m of text.matchAll(WORDS)) {
    const slot = byWord.get(m[0]);
    if (!slot) continue;
    for (const packed of slot.lengths) {
      const start = m.index - (packed % 256);
      const end = start + Math.floor(packed / 256);
      if (start < 0 || end > text.length) continue;
      const found = slot.found.get(text.slice(start, end));
      if (!found || (isWordChar(text[end - 1]) && isWordChar(text[end]))) continue;
      if (!everywhere(found.value) && !(recalled && start >= recalled[0] && end <= recalled[1])) continue;
      hits.push({ start, end, kind: found.value.kind, key: keyOf(found.value) });
      break;
    }
  }
  return hits;
}
