/**
 * Texte parlé d'une réunion, classé par point de l'ordre du jour (UC-32, chantier C1). Noyau pur : aucune lecture de
 * base, aucun réseau. Le classement est simple et déterministe : un passage appartient au point dont le repère est le
 * dernier repère inférieur ou égal à son début ; avant le premier repère, ou sans repère : « non classé ».
 */

import type { MinutesMode } from '../contracts/api/meetings';
import type { CollectionGap } from '../contracts/api/recordings';
import { gapSentence, gapSentences, localClock } from '../recordings/collection-gaps';
import { pushTo } from '../domain/grouping';

export { MINUTES_MODES, type MinutesMode } from '../contracts/api/meetings';

/** Saut de paragraphe quand l'écart entre deux passages atteint cette durée. Valeur de départ, jamais essayée sur de la vraie parole. */
export const SPOKEN_PARAGRAPH_GAP_MS = 2000;
/** Texte parlé repris dans un même brouillon : une section tient 200 000 caractères. Au-delà : refus, jamais de coupe. */
export const SPOKEN_MAX_CHARS = 150_000;
/** Borne d'un repère (100 heures) en millisecondes. */
export const SPOKEN_MARK_MAX_MS = 360_000_000;
/** Sections réservées (clés commençant par `_` : jamais en collision avec une clé de type de réunion). */
export const SPOKEN_SECTION_KEY = '_texte_parle';
export const AI_SUMMARY_SECTION_KEY = '_resume_ia';
export const SPOKEN_SECTION_TITLE = 'Texte parlé';
export const AI_SUMMARY_SECTION_TITLE = 'Résumé proposé par une IA';
export const SPOKEN_UNCLASSIFIED_TITLE = 'Texte parlé non classé';

export interface SpokenSegment {
  startMs: number;
  endMs: number;
  text: string;
  /** Mandat D-288, r2-seance : intervenant, seulement quand le passage le porte (balise `<v>` d'un VTT importé). */
  speaker?: string;
}

/** Transcription retenue pour un compte rendu, avec les repères de point posés dans cet enregistrement. */
export interface SpokenSource {
  recordingId: string;
  transcriptId: string;
  version: number;
  /** Empreinte du texte (jamais le texte lui-même) : seule entrée de l'empreinte de la source. */
  textSha256: string;
  segments: SpokenSegment[];
  /** Début de chaque point repéré dans l'enregistrement (millisecondes). */
  marks: { agendaId: string; startMs: number }[];
  /**
   * Mandat D-288, r2-seance (RD-4f) : intervalles non recueillis de la capture qui a produit l'enregistrement ; absent ou
   * vide : aucun (son ou transcription importés, capture sans intervalle).
   */
  gaps?: PlacedGap[];
}

/** Intervalle, et sa place dans des textes réunis (`placeMs`) : la phrase garde l'instant de son propre enregistrement. */
export type PlacedGap = CollectionGap & { placeMs?: number };

/** Voix sans nom : « Voix 1 », ou le numéro que donne l'outil d'une transcription importée. */
const NUMBERED_VOICE = /^(voix|speaker|intervenante?|participante?|locuteur|locutrice|orateur|oratrice)[ _-]?(\d{1,4})$/i;

/**
 * Réunit les textes de plusieurs enregistrements d'une même réunion, dans l'ordre donné (D-1409) : chacun est décalé à la suite du précédent, avec
 * ses repères et ses intervalles. Un point peut donc commencer deux fois : son texte se suit. Le début d'un enregistrement, avant son premier
 * repère, continue le point en cours à la fin du précédent. Une voix sans nom prend un numéro à la suite : « Voix 1 » n'est pas la même personne
 * d'un enregistrement à l'autre. Un seul texte : rendu tel quel, son empreinte ne change pas.
 */
export function joinSpoken(sources: readonly SpokenSource[]): SpokenSource | null {
  if (sources.length < 2) return sources[0] ?? null;
  const out: SpokenSource = { recordingId: '', transcriptId: '', version: 0, textSha256: '', segments: [], marks: [], gaps: [] };
  const all = (read: (s: SpokenSource) => string) => sources.map(read).join('+');
  let from = 0;
  let voices = 0;
  for (const s of sources) {
    let end = 0;
    let most = voices;
    for (const x of s.segments) {
      const voice = NUMBERED_VOICE.exec(x.speaker ?? '');
      if (voice) most = Math.max(most, voices + Number(voice[2]));
      out.segments.push({ ...x, startMs: x.startMs + from, endMs: x.endMs + from, ...(voice && voices > 0 ? { speaker: `${voice[1]} ${voices + Number(voice[2])}` } : {}) });
      end = Math.max(end, x.endMs);
    }
    for (const g of s.gaps ?? []) {
      out.gaps!.push({ ...g, placeMs: g.atMs + from });
      end = Math.max(end, g.atMs);
    }
    // Un repère placé après la fin (texte remplacé par un plus court) ne tombe pas dans l'enregistrement suivant.
    for (const m of s.marks) if (m.startMs <= end) out.marks.push({ agendaId: m.agendaId, startMs: m.startMs + from });
    from += end + SPOKEN_PARAGRAPH_GAP_MS;
    voices = most;
  }
  const { gaps, ...rest } = out;
  return { ...rest, recordingId: all((s) => s.recordingId), transcriptId: all((s) => s.transcriptId), version: Math.max(...sources.map((s) => s.version)), textSha256: all((s) => s.textSha256), ...(gaps!.length ? { gaps: gaps! } : {}) };
}

export interface ClassifiedSpoken {
  /** Texte par point (clé : identifiant du point), uniquement les points qui en ont. */
  byPoint: Map<string, string>;
  unclassified: string;
  /** Nombre de caractères repris au total. */
  characters: number;
}

/** Longueur au-delà de laquelle un paragraphe est coupé : l'impression refuse une cellule de plus de 32 767 caractères. */
export const SPOKEN_PARAGRAPH_MAX_CHARS = 2000;

/** Coupe un texte trop long en paragraphes d'au plus `max` caractères, à une fin de phrase si possible, sinon à une espace. */
export function wrapParagraph(text: string, max = SPOKEN_PARAGRAPH_MAX_CHARS): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const head = rest.slice(0, max);
    let cut = Math.max(head.lastIndexOf('. '), head.lastIndexOf('? '), head.lastIndexOf('! ')) + 1;
    if (cut < max / 2) cut = head.lastIndexOf(' ');
    if (cut < max / 2) cut = max;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/** Phrase « Propos non recueillis » placée dans le texte parlé : un paragraphe à elle seule, à l'instant `atMs`. */
interface GapLine {
  gap: true;
  startMs: number;
  text: string;
}
type SpokenLine = (SpokenSegment & { gap?: false }) | GapLine;

/**
 * Phrases des intervalles (règle unique `gapSentences`, CH-12), chacune avec l'instant de l'intervalle qui la porte. Les
 * phrases rendues forment une sous-suite des intervalles : chacune est rattachée, dans l'ordre, au premier intervalle restant
 * dont la phrase est la même.
 */
export function placedGapSentences(gaps: readonly PlacedGap[] | null | undefined, clock: (iso: string) => string = localClock): GapLine[] {
  if (!gaps?.length) return [];
  const out: GapLine[] = [];
  let i = 0;
  for (const text of gapSentences(gaps, clock)) {
    while (i < gaps.length && gapSentence(gaps[i]!, clock) !== text) i++;
    if (i >= gaps.length) break;
    out.push({ gap: true, startMs: gaps[i]!.placeMs ?? gaps[i]!.atMs, text });
    i++;
  }
  return out;
}

/**
 * Texte d'un groupe de passages : espace entre passages, saut de paragraphe si l'écart atteint le seuil. Mandat D-288,
 * r2-seance : « Nom : » ouvre le texte d'un intervenant porté par le passage, et un nouveau paragraphe à chaque changement
 * d'intervenant (jamais « inconnu ») ; une phrase d'intervalle forme un paragraphe à elle seule.
 */
function joinSegments(list: SpokenLine[]): string {
  const paragraphs: string[] = [];
  let prev: SpokenLine | null = null;
  for (const s of list) {
    const text = s.text.trim();
    if (!text) continue;
    if (s.gap) {
      paragraphs.push(text);
      prev = s;
      continue;
    }
    const speakerChanged = !prev || prev.gap || (prev.speaker ?? null) !== (s.speaker ?? null);
    const named = s.speaker && (speakerChanged || prev?.gap) ? `${s.speaker} : ${text}` : text;
    if (!prev || prev.gap || speakerChanged || s.startMs - prev.endMs >= SPOKEN_PARAGRAPH_GAP_MS) paragraphs.push(named);
    else paragraphs[paragraphs.length - 1] += ` ${named}`;
    prev = s;
  }
  return paragraphs.flatMap((paragraph) => wrapParagraph(paragraph)).join('\n\n');
}

/**
 * Classe les passages par point. `agenda` donne l'ordre du jour (ordre significatif) ; deux repères au même instant :
 * le dernier point dans l'ordre du jour reçoit le texte. Passages hors ordre : triés par début (tri stable).
 * Mandat D-288, r2-seance : les phrases des intervalles non recueillis (`gaps`) sont classées par leur instant comme un
 * passage, avant un passage qui commence au même instant ; une interruption tombe donc à la fin du point courant.
 */
export function classifySpoken(
  segments: SpokenSegment[],
  agenda: { id: string }[],
  marks: { agendaId: string; startMs: number }[],
  gaps?: readonly PlacedGap[] | null,
  clock: (iso: string) => string = localClock,
): ClassifiedSpoken {
  const order = new Map(agenda.map((p, i) => [p.id, i]));
  const placed = marks.filter((m) => order.has(m.agendaId)).sort((a, b) => a.startMs - b.startMs || order.get(a.agendaId)! - order.get(b.agendaId)!);
  const lines: SpokenLine[] = [...placedGapSentences(gaps, clock), ...segments];
  const sorted = lines
    .map((s, i) => ({ s, i }))
    .sort((a, b) => a.s.startMs - b.s.startMs || (a.s.gap ? 0 : 1) - (b.s.gap ? 0 : 1) || a.i - b.i)
    .map((x) => x.s);
  const groups = new Map<string, SpokenLine[]>();
  const loose: SpokenLine[] = [];
  for (const seg of sorted) {
    let owner: string | null = null;
    for (const m of placed) {
      if (m.startMs <= seg.startMs) owner = m.agendaId;
      else break;
    }
    if (owner === null) loose.push(seg);
    else pushTo(groups, owner, seg);
  }
  const byPoint = new Map<string, string>();
  let characters = 0;
  for (const p of agenda) {
    const text = joinSegments(groups.get(p.id) ?? []);
    if (!text) continue;
    byPoint.set(p.id, text);
    characters += text.length;
  }
  const unclassified = joinSegments(loose);
  characters += unclassified.length;
  return { byPoint, unclassified, characters };
}

/** Phrase de refus quand le texte parlé dépasse la borne ; `null` si le texte tient. */
export function spokenTooLong(characters: number): string | null {
  return characters > SPOKEN_MAX_CHARS
    ? `Le texte parlé (${characters.toLocaleString('fr-FR')} caractères) dépasse ce qu’un compte rendu peut contenir (${SPOKEN_MAX_CHARS.toLocaleString('fr-FR')} caractères). Rien n’a été coupé : choisissez « mes notes » ou le résumé par une IA.`
    : null;
}

export interface EffectiveMode {
  mode: MinutesMode;
  /** Raison, dite à l'écran, quand le mode effectif n'est pas celui demandé ; `null` sinon. */
  fallback: string | null;
}

export const NO_TRANSCRIPT_FALLBACK = 'Aucune transcription : brouillon tiré de vos notes';

/**
 * Mode effectif : pas de transcription → notes et raison ; sinon le choix de la réunion, sinon le
 * défaut de la personne, sinon notes. `ia` ne demande pas de transcription pour être choisi (la section reste vide).
 */
export function effectiveMinutesMode(a: { chosen: MinutesMode | null; defaultMode: MinutesMode | null; hasTranscript: boolean }): EffectiveMode {
  const wanted = a.chosen ?? a.defaultMode ?? 'notes';
  if (wanted === 'transcription' && !a.hasTranscript) return { mode: 'notes', fallback: NO_TRANSCRIPT_FALLBACK };
  return { mode: wanted, fallback: null };
}
