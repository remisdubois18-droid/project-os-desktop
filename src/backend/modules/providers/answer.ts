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
import type { ContextEntry } from './contexts/types';

export const ANSWER_MAX_CHARS = 20000;
const SOURCES_MAX = 50;
const REF_IN_PROSE = /\[([A-Za-z][A-Za-z0-9]*-\d+)\]/g;

export const NOTICE_SOURCE_NOT_PROOF = 'Une source citée montre d’où vient l’information, pas qu’elle est exacte.';
export const NOTICE_NO_VERIFIED_SOURCE = 'Aucune source vérifiée : cette réponse ne s’appuie sur aucun élément du projet envoyé.';
/** Mention propre à l'Administration (AP-FIN-B1) : ses sources sont des méthodes publiées, pas des éléments d'un projet. */
export const NOTICE_NO_VERIFIED_SOURCE_ADMIN = 'Aucune source vérifiée : cette réponse ne s’appuie sur aucune méthode publiée envoyée.';
/** Mention propre à « Tous les projets » (D-354) : ses sources sont des projets et des éléments trouvés dans plusieurs projets. */
export const NOTICE_NO_VERIFIED_SOURCE_PORTFOLIO = 'Aucune source vérifiée : cette réponse ne s’appuie sur aucun projet ni élément envoyé.';
export const WARNING_OFF_FORMAT = 'Réponse hors du format attendu.';
const WARNING_MAYBE_CUT = 'Réponse peut-être coupée avant sa fin.';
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

export function readAnswer(raw: string, options: ReadAnswerOptions): ReadAnswerResult {
  if (options.plain) {
    let text = plain(raw).trim();
    if (!text) return { ok: false, error: new AssistantError('invalid_response', FAILURE_EMPTY) };
    const warnings: string[] = [];
    if (text.length > ANSWER_MAX_CHARS) {
      text = text.slice(0, ANSWER_MAX_CHARS);
      warnings.push(WARNING_TRUNCATED);
    }
    return { ok: true, answer: { text, sources: [], notices: [], warnings, noVerifiedSource: false } };
  }
  const known = new Map(options.entries.map((e) => [e.ref, e]));
  const warnings: string[] = [];
  let text: string;
  let refs: string[];

  const json = extractJsonObject(raw);
  if (json && typeof json === 'object' && !Array.isArray(json)) {
    const o = json as Record<string, unknown>;
    if (typeof o.answer !== 'string') return { ok: false, error: new AssistantError('invalid_response', FAILURE_EMPTY) };
    text = plain(o.answer).trim();
    refs = (Array.isArray(o.sources) ? o.sources : []).map(asRef).filter((r): r is string => r !== null);
  } else {
    text = plain(raw).trim();
    warnings.push(WARNING_OFF_FORMAT);
    // Un JSON commencé et coupé (`maxTokens`) n'est pas une réponse sourcée : aucune source n'est relevée.
    if (/^(```|\{)/.test(text)) {
      warnings.push(WARNING_MAYBE_CUT);
      refs = [];
    } else {
      refs = [...text.matchAll(REF_IN_PROSE)].map((m) => m[1]!);
    }
  }
  if (!text) return { ok: false, error: new AssistantError('invalid_response', FAILURE_EMPTY) };
  if (text.length > ANSWER_MAX_CHARS) {
    text = text.slice(0, ANSWER_MAX_CHARS);
    warnings.push(WARNING_TRUNCATED);
  }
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
