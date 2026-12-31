/**
 * Lecture de la réponse du fournisseur à une question de l'assistant Projet (UC-41, tranche ap-T1a ; fiche
 * `assistants-projet-admin` §2.2.1 « Réponse et sources », plan AP amendements A7, A10, A11). Fonction **pure**.
 *
 * - Le texte est du **texte brut** : rendu tel quel (aucun balisage interprété, retiré ni encodé), seuls les caractères
 *   de contrôle et les marques de sens d'écriture sont retirés.
 * - Une source n'est **vérifiée** que si sa référence est égale à l'une des références envoyées (jamais par
 *   sous-chaîne) ; seule une source vérifiée porte un objet.
 * - Toute autre clé que `answer` et `sources` est ignorée ici ; la clé `changements` (changements proposés, D-324) est lue à
 *   part par `readAskProposals` (`src/core/providers/ask-proposals.ts`).
 * - Aucun message du fournisseur n'est recopié dans un texte à garder.
 */
import { CONTROL_CHARS } from '../../../core/domain/text';
import { AssistantError, extractJsonObject } from '../../../core/providers';
import { withoutCutLabel } from '../../../core/providers/anonymize';
import { ANSWER_FIELD, openString } from '../../../core/providers/reply-text';
import type { ContextEntry } from './contexts/types';

export const ANSWER_MAX_CHARS = 20000;
const SOURCES_MAX = 50;
const INVENTED_SHOWN_MAX = 10;
/** Une ou plusieurs références entre crochets (« [A-12] », « [A-12, R-3] »). */
const REF_IN_PROSE = /\[([A-Za-z][A-Za-z0-9]{0,40}-\d+(?: ?[,;] ?[A-Za-z][A-Za-z0-9]{0,40}-\d+)*)\]/g;

export const NOTICE_SOURCE_NOT_PROOF = 'Une source citée montre d’où vient l’information, pas qu’elle est exacte.';
export const NOTICE_NO_VERIFIED_SOURCE = 'Aucune source vérifiée : cette réponse ne s’appuie sur aucun élément du projet envoyé.';
/** Mention propre à l'Administration (AP-FIN-B1) : ses sources sont des méthodes publiées, pas des éléments d'un projet. */
export const NOTICE_NO_VERIFIED_SOURCE_ADMIN = 'Aucune source vérifiée : cette réponse ne s’appuie sur aucune méthode publiée envoyée.';
/** Mention propre à « Tous les projets » (D-354) : ses sources sont des projets et des éléments trouvés dans plusieurs projets. */
export const NOTICE_NO_VERIFIED_SOURCE_PORTFOLIO = 'Aucune source vérifiée : cette réponse ne s’appuie sur aucun projet ni élément envoyé.';
export const WARNING_OFF_FORMAT = 'Réponse hors du format attendu.';
const WARNING_MAYBE_CUT = 'Réponse peut-être coupée avant sa fin.';
/** Le service a dit que la limite de longueur a arrêté la réponse (D-848). */
export const WARNING_CUT = 'Réponse coupée, à compléter : la limite de longueur a été atteinte. Reposez la question en demandant une réponse plus courte, ou augmentez le nombre maximal de jetons de la connexion.';
/** Réponse coupée, là où une partie ne vaut rien : aucun résultat rendu. */
export const REPLY_CUT = 'La réponse de l’assistant a été coupée par la limite de longueur : rien n’a été proposé. Demandez quelque chose de plus court, ou augmentez le nombre maximal de jetons de la connexion.';
/** Références écrites dans le texte et absentes de ce qui a été envoyé (D-848). */
export const warningUnknownRefs = (refs: readonly string[]): string =>
  refs.length > 1 ? `${refs.map((r) => `« ${r} »`).join(', ')} : ces références ne sont pas dans les éléments envoyés. Ne vous y fiez pas.` : `« ${refs[0]} » : cette référence n’est pas dans les éléments envoyés. Ne vous y fiez pas.`;
const WARNING_TRUNCATED = 'Réponse raccourcie à 20 000 caractères.';
export const FAILURE_EMPTY = 'La réponse de l’assistant est vide ou n’a pas le format attendu : rien n’a été gardé.';
export const FAILURE_NOT_KEPT = 'Échec de la demande à l’assistant : détail non conservé.';

export interface ReadAnswerOptions {
  /** Références envoyées (`ContextEntry`) : seules ces références peuvent être vérifiées. */
  entries: readonly (Pick<ContextEntry, 'ref' | 'itemId'> & Partial<Pick<ContextEntry, 'projectId' | 'label'>>)[];
  /** Mention de contexte partiel, ajoutée au texte de la réponse. */
  partialNotice?: string | null;
  /**
   * Réponse en texte brut sans sources (« Réunion — résumé », C1) : le texte est lu tel quel, sans format JSON attendu,
   * sans avertissement de format ni mention « aucune source vérifiée » qui n'ont pas de sens ici.
   */
  plain?: boolean;
  /** Assistant interrogé : `administration` change seulement la mention « aucune source vérifiée » ; autrement, mention du Projet. */
  assistant?: 'project' | 'administration' | 'meeting-summary' | 'portfolio';
  /** La limite de longueur a arrêté la réponse avant sa fin. */
  truncated?: boolean;
  /** Réponse remise en forme par `mendedReply`. */
  mended?: Pick<MendedReply, 'open'> | null;
}

export interface ReadAnswer {
  text: string;
  sources: { ref: string; verified: boolean; itemId: string | null; projectId?: string; label?: string }[];
  notices: string[];
  warnings: string[];
  noVerifiedSource: boolean;
}

export type ReadAnswerResult = { ok: true; answer: ReadAnswer } | { ok: false; error: AssistantError };

/** `CONTROL_CHARS` sans changer son sens, avec le drapeau global (la constante partagée n'en porte pas). */
const CONTROLS = new RegExp(CONTROL_CHARS.source, 'g');
/**
 * Exception admise à CH-12 pour un texte long (Q1, D-274) : le retrait des marques de direction U+202A à U+202E et
 * U+2066 à U+2069, qui existait déjà, est gardé tel quel (R8, tranché par la coordination le 2026-11-27). Aucun autre
 * signe d'écriture n'est retiré (U+00AD, liants, U+200E, U+200F restent).
 */
const DIRECTION_MARKS = /[\u202A-\u202E\u2066-\u2069]/g;

const plain = (s: string) =>
  s
    .replace(/\r\n?/g, '\n')
    .replace(CONTROLS, (c) => (c === '\t' || c === '\n' ? c : c === '\u2028' || c === '\u2029' ? '\n' : ''))
    .replace(DIRECTION_MARKS, '');

const asRef = (v: unknown): string | null => {
  const raw = typeof v === 'string' ? v : v && typeof v === 'object' && typeof (v as { ref?: unknown }).ref === 'string' ? (v as { ref: string }).ref : null;
  if (raw === null) return null;
  const m = /^\[(.*)\]$/s.exec(raw.trim());
  const ref = (m ? m[1]! : raw).trim();
  return ref && ref.length <= 60 ? ref : null;
};

const refsInProse = (text: string): string[] => [...text.matchAll(REF_IN_PROSE)].flatMap((m) => m[1]!.split(/[,;]/).map((r) => r.trim()));

export interface MendedReply {
  /** La réponse, au format attendu : `answer`, et les références de `sources` qui se lisent. */
  text: string;
  /** Le texte n'a pas de fin : il a été coupé. */
  open: boolean;
}

/** Référence nue, comme un modèle les écrit parfois dans `sources`. */
const BARE_REF = /[A-Za-z][A-Za-z0-9]{0,40}-\d+/g;

/**
 * Réponse au format demandé, mais coupée ou mal écrite (D-1489) : la personne garde le texte qu'elle a lu pendant son arrivée. À appeler
 * avant de remettre les vraies valeurs : un nom qui porte un guillemet casserait la lecture. `null` : rien à reprendre, ou deux réponses
 * dans le même texte, entre lesquelles Project OS ne choisit pas. Des changements proposés mal écrits ne sont jamais repris.
 */
export function mendedReply(raw: string): MendedReply | null {
  const json = extractJsonObject(raw);
  if (json && typeof json === 'object') return null;
  const field = ANSWER_FIELD.exec(raw);
  if (!field) return null;
  const { text, end } = openString(raw, field.index + field[0].length);
  const rest = `${raw.slice(0, field.index)}\n${end === null ? '' : raw.slice(end + 1)}`;
  if (/"answer"\s*:/.test(rest)) return null;
  const listed = /"sources"\s*:/.exec(rest);
  const after = listed ? rest.slice(listed.index + listed[0].length) : '';
  const list = after.split(/"\w+"\s*:/, 1)[0]!;
  // Une référence coupée (« A-1 » pour « A-12 ») désignerait un autre élément.
  const sources = [...list.matchAll(BARE_REF)].filter((m) => m.index + m[0].length < after.length).map((m) => m[0]);
  return { text: JSON.stringify({ answer: end === null ? withoutCutLabel(text) : text, sources }), open: end === null };
}

const prefixOf = (ref: string): string => ref.slice(0, ref.lastIndexOf('-'));

export function readAnswer(raw: string, options: ReadAnswerOptions): ReadAnswerResult {
  if (options.plain) {
    let text = plain(raw).trim();
    if (!text) return { ok: false, error: new AssistantError('invalid_response', FAILURE_EMPTY) };
    const warnings: string[] = options.truncated ? [WARNING_CUT] : [];
    if (text.length > ANSWER_MAX_CHARS) {
      text = text.slice(0, ANSWER_MAX_CHARS);
      warnings.push(WARNING_TRUNCATED);
    }
    return { ok: true, answer: { text, sources: [], notices: [], warnings, noVerifiedSource: false } };
  }
  const known = new Map(options.entries.map((e) => [e.ref, e]));
  const warnings: string[] = options.truncated ? [WARNING_CUT] : [];
  let text: string;
  let refs: string[];

  const json = extractJsonObject(raw);
  if (json && typeof json === 'object' && !Array.isArray(json)) {
    const o = json as Record<string, unknown>;
    if (typeof o.answer !== 'string') return { ok: false, error: new AssistantError('invalid_response', FAILURE_EMPTY) };
    text = plain(o.answer).trim();
    // Les références du texte comptent aussi : une source oubliée est vérifiée, une référence inventée est montrée comme telle (D-848).
    refs = [...(Array.isArray(o.sources) ? o.sources : []).map(asRef).filter((r): r is string => r !== null), ...refsInProse(text)];
    if (options.mended && !options.truncated) warnings.push(WARNING_OFF_FORMAT, ...(options.mended.open ? [WARNING_MAYBE_CUT] : []));
  } else {
    text = plain(raw).trim();
    warnings.push(WARNING_OFF_FORMAT);
    // Un JSON commencé et coupé (`maxTokens`) n'est pas une réponse sourcée : aucune source n'est relevée.
    if (/^(```|\{)/.test(text)) {
      if (!options.truncated) warnings.push(WARNING_MAYBE_CUT);
      refs = [];
    } else {
      refs = refsInProse(text);
    }
  }
  if (!text) return { ok: false, error: new AssistantError('invalid_response', FAILURE_EMPTY) };
  if (text.length > ANSWER_MAX_CHARS) {
    text = text.slice(0, ANSWER_MAX_CHARS);
    warnings.push(WARNING_TRUNCATED);
  }
  const sentRefs = new Set([...known.keys()].map((r) => r.toUpperCase()));
  const prefixes = new Set([...sentRefs].map(prefixOf));
  // « [ISO-27001] » n'est pas une référence : seul un préfixe envoyé, ou d'une ou deux lettres, en annonce une.
  const invented = [...new Set(refsInProse(text))].filter((ref) => !sentRefs.has(ref.toUpperCase()) && (prefixes.has(prefixOf(ref.toUpperCase())) || prefixOf(ref).length <= 2));
  if (invented.length > 0) warnings.push(warningUnknownRefs(invented.slice(0, INVENTED_SHOWN_MAX)));
  if (options.partialNotice) text = `${text}\n\n${options.partialNotice}`;

  const sources = [...new Set(refs)].slice(0, SOURCES_MAX).map((ref) => {
    const entry = known.get(ref);
    if (!entry) return { ref, verified: false, itemId: null };
    // Sources de l'assistant « Tous les projets » (D-354) : projet et désignation de l'entrée envoyée, jamais tirés de la réponse.
    return { ref, verified: true, itemId: entry.itemId ?? null, ...(entry.projectId ? { projectId: entry.projectId } : {}), ...(entry.label ? { label: entry.label } : {}) };
  });
  const noVerifiedSource = !sources.some((s) => s.verified);
  const notices = [NOTICE_SOURCE_NOT_PROOF, ...(noVerifiedSource ? [options.assistant === 'administration' ? NOTICE_NO_VERIFIED_SOURCE_ADMIN : options.assistant === 'portfolio' ? NOTICE_NO_VERIFIED_SOURCE_PORTFOLIO : NOTICE_NO_VERIFIED_SOURCE] : [])];
  return { ok: true, answer: { text, sources, notices, warnings, noVerifiedSource } };
}

/** Texte à garder dans une trace pour un échec : jamais le message du fournisseur (`kept` seulement). */
export function keptFailureText(error: unknown): string {
  return error instanceof AssistantError ? error.kept : FAILURE_NOT_KEPT;
}
