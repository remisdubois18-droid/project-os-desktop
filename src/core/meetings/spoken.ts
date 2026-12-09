/**
 * Texte parlé d'une réunion, classé par point de l'ordre du jour (UC-32, chantier C1). Noyau pur : aucune lecture de
 * base, aucun réseau. Le classement est simple et déterministe : un passage appartient au point dont le repère est le
 * dernier repère inférieur ou égal à son début ; avant le premier repère, ou sans repère : « non classé ».
 */

import type { MinutesMode } from '../contracts/api/meetings';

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

/** Texte d'un groupe de passages : espace entre passages, saut de paragraphe si l'écart atteint le seuil. */
function joinSegments(list: SpokenSegment[]): string {
  let out = '';
  let prev: SpokenSegment | null = null;
  for (const s of list) {
    const text = s.text.trim();
    if (!text) continue;
    if (prev) out += s.startMs - prev.endMs >= SPOKEN_PARAGRAPH_GAP_MS ? '\n\n' : ' ';
    out += text;
    prev = s;
  }
  return out
    .split('\n\n')
    .flatMap((paragraph) => wrapParagraph(paragraph))
    .join('\n\n');
}

/**
 * Classe les passages par point. `agenda` donne l'ordre du jour (ordre significatif) ; deux repères au même instant :
 * le dernier point dans l'ordre du jour reçoit le texte. Passages hors ordre : triés par début (tri stable).
 */
export function classifySpoken(segments: SpokenSegment[], agenda: { id: string }[], marks: { agendaId: string; startMs: number }[]): ClassifiedSpoken {
  const order = new Map(agenda.map((p, i) => [p.id, i]));
  const placed = marks.filter((m) => order.has(m.agendaId)).sort((a, b) => a.startMs - b.startMs || order.get(a.agendaId)! - order.get(b.agendaId)!);
  const sorted = segments.map((s, i) => ({ s, i })).sort((a, b) => a.s.startMs - b.s.startMs || a.i - b.i).map((x) => x.s);
  const groups = new Map<string, SpokenSegment[]>();
  const loose: SpokenSegment[] = [];
  for (const seg of sorted) {
    let owner: string | null = null;
    for (const m of placed) {
      if (m.startMs <= seg.startMs) owner = m.agendaId;
      else break;
    }
    if (owner === null) loose.push(seg);
    else groups.set(owner, [...(groups.get(owner) ?? []), seg]);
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

export const TEAM_NOTES_ONLY = 'Espace d’équipe : seul le brouillon tiré de vos notes est proposé (le texte parlé et le résumé restent sur le poste).';
export const NO_TRANSCRIPT_FALLBACK = 'Aucune transcription : brouillon tiré de vos notes';

/**
 * Mode effectif : équipe → notes ; pas de transcription → notes et raison ; sinon le choix de la réunion, sinon le
 * défaut de la personne, sinon notes. `ia` ne demande pas de transcription pour être choisi (la section reste vide).
 */
export function effectiveMinutesMode(a: { team: boolean; chosen: MinutesMode | null; defaultMode: MinutesMode | null; hasTranscript: boolean }): EffectiveMode {
  const wanted = a.chosen ?? a.defaultMode ?? 'notes';
  if (a.team) return { mode: 'notes', fallback: wanted === 'notes' ? null : TEAM_NOTES_ONLY };
  if (wanted === 'transcription' && !a.hasTranscript) return { mode: 'notes', fallback: NO_TRANSCRIPT_FALLBACK };
  return { mode: wanted, fallback: null };
}
