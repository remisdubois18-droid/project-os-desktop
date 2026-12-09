/**
 * Source exacte d'une proposition (mandat D-288, point 3 ; tranche r2-source, RD-3c) : règle pure. Noyau : aucune lecture de
 * base, aucun réseau.
 *
 * - **Instant** d'une proposition dans l'enregistrement : capture conservée qui a commencé en dernier avant l'heure de la
 *   proposition ; conversion heure → instant par la règle unique du journal de séance (`recordingOffsetMs`, CH-12). Jamais une
 *   heure inventée : avant la capture, dans un intervalle (pause, panne), après une interruption ou un intervalle resté ouvert,
 *   après la fin, ou capture sans relevé des intervalles → dit tel quel, sans instant.
 * - **Passage** autour d'un instant : passages qui touchent la fenêtre de ± `PASSAGE_WINDOW_MS` (choix à confirmer).
 * - **Citation** d'une action extraite : retrouvée dans les passages de la version citée (casse, ponctuation et espaces
 *   ignorés), sinon non retrouvée.
 * - **Pièce projetée** : la version gardée avec la proposition (B-4) prévaut ; sinon le journal de séance (`projectedAt`). À un
 *   instant de l'enregistrement : la dernière entrée de diapositives dont l'instant ne le dépasse pas.
 */
import type { PresentedSource, SessionCaptureTiming, SessionLogEntry } from '../contracts/api/meetings';
import type { CollectionGap } from '../contracts/api/recordings';
import { projectedAt, recordingOffsetMs } from './session-log';

/** Demi-largeur de la fenêtre du passage autour d'un instant (millisecondes). */
export const PASSAGE_WINDOW_MS = 15_000;

/** Capture du micro vue pour la source : enregistrement produit (`null` : en cours ou supprimée), heures et intervalles. */
export interface CaptureWindow {
  recordingId: string | null;
  startedAt: string;
  endedAt: string | null;
  /** `null` ou absent : capture ancienne sans relevé des intervalles. */
  gaps?: CollectionGap[] | null;
}

export type ProposalInstant =
  | { kind: 'at'; recordingId: string; ms: number }
  | { kind: 'before_capture' }
  | { kind: 'in_gap'; recordingId: string; gap: CollectionGap }
  | { kind: 'after_interruption'; recordingId: string }
  | { kind: 'after_end'; recordingId: string }
  | { kind: 'no_record'; recordingId: string }
  | { kind: 'none' };

const time = (iso: string | null | undefined): number => (iso ? Date.parse(iso) : Number.NaN);

/** Instant de l'heure `at` dans l'enregistrement d'une capture conservée ; sinon la raison, sans instant. */
export function proposalInstant(at: string, captures: readonly CaptureWindow[]): ProposalInstant {
  const t = time(at);
  const kept = captures.filter((c) => c.recordingId !== null && Number.isFinite(time(c.startedAt))).sort((a, b) => time(a.startedAt) - time(b.startedAt));
  if (!Number.isFinite(t) || kept.length === 0) return { kind: 'none' };
  const c = kept.filter((x) => time(x.startedAt) <= t).pop();
  if (!c) return { kind: 'before_capture' };
  const recordingId = c.recordingId!;
  if (c.gaps === null || c.gaps === undefined) return { kind: 'no_record', recordingId };
  if (c.endedAt && Number.isFinite(time(c.endedAt)) && t > time(c.endedAt)) return { kind: 'after_end', recordingId };
  for (const g of c.gaps) {
    if (g.from === null || !(time(g.from) <= t)) continue;
    if (g.to === null) return { kind: 'after_interruption', recordingId };
    if (t < time(g.to)) return { kind: 'in_gap', recordingId, gap: g };
  }
  const ms = recordingOffsetMs(at, { startedAt: c.startedAt, gaps: c.gaps });
  return ms === null ? { kind: 'after_interruption', recordingId } : { kind: 'at', recordingId, ms: Math.round(ms) };
}

export interface PassageRange {
  /** Rang du premier et du dernier passage (dans la liste de la version lue). */
  first: number;
  last: number;
  startMs: number;
  endMs: number;
}

/** Passage d'un texte transcrit (forme de `TranscriptionSegment`). */
export interface Timed {
  startMs: number;
  endMs: number;
  text: string;
  speaker?: string | null;
}

const range = (segments: readonly Timed[], first: number, last: number): PassageRange => ({
  first,
  last,
  startMs: Math.min(...segments.slice(first, last + 1).map((s) => s.startMs)),
  endMs: Math.max(...segments.slice(first, last + 1).map((s) => s.endMs)),
});

/** Passages qui touchent la fenêtre `[ms - w, ms + w]` ; `null` si aucun, ou si le texte n'a aucun repère de temps. */
export function passageAround(segments: readonly Timed[], ms: number, windowMs: number = PASSAGE_WINDOW_MS): PassageRange | null {
  if (!textHasTimings(segments)) return null;
  const hit = segments.flatMap((s, i) => (s.endMs >= ms - windowMs && s.startMs <= ms + windowMs ? [i] : []));
  return hit.length ? range(segments, hit[0]!, hit.at(-1)!) : null;
}

/**
 * Texte avec repères de temps : au moins un passage a une durée. Même règle que `MinutesSourceRecording.hasTimings` (écrite par le
 * service des réunions, `minutesSource` ; passage demandé pour qu'il la lise ici) ; un passage de durée nulle d'un texte horodaté
 * garde son instant. Texte importé sans horodatage : jamais d'instant dit (relance 1, R5 ; relance 2, R3).
 */
export function textHasTimings(segments: readonly Timed[]): boolean {
  return segments.some((s) => s.endMs > s.startMs);
}

/** Texte comparé : minuscules, lettres et chiffres seulement, un espace entre les mots. */
const words = (s: string): string =>
  s
    .toLocaleLowerCase('fr-FR')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/**
 * Passages qui portent la citation, mots entiers ; `null` si elle n'y est pas, si elle est vide, ou si elle s'y trouve plusieurs
 * fois (aucun passage choisi au hasard).
 */
export function findQuote(segments: readonly Timed[], excerpt: string): PassageRange | null {
  const wanted = words(excerpt);
  if (!wanted) return null;
  let text = '';
  const owner: number[] = [];
  segments.forEach((s, i) => {
    const w = words(s.text);
    if (!w) return;
    if (text) {
      text += ' ';
      owner.push(i);
    }
    text += w;
    for (let k = 0; k < w.length; k++) owner.push(i);
  });
  const padded = ` ${text} `;
  const needle = ` ${wanted} `;
  const hit = padded.indexOf(needle);
  if (hit < 0 || padded.indexOf(needle, hit + 1) >= 0) return null;
  // `hit` dans le texte bordé d'espaces : le premier caractère du mot cherché est au rang `hit` du texte.
  return range(segments, owner[hit]!, owner[hit + wanted.length - 1]!);
}

export interface PieceShown {
  attachmentId: string;
  fileName: string | null;
  sha256: string | null;
  slide: number | null;
}

/** Pièce projetée à l'heure `at` : la version gardée avec la proposition (B-4), sinon le journal de séance. */
export function pieceAt(presented: PresentedSource | null | undefined, entries: readonly SessionLogEntry[], at: string): PieceShown | null {
  if (presented) return { attachmentId: presented.attachmentId, fileName: presented.fileName, sha256: presented.sha256, slide: presented.slide };
  return projectedAt(entries, at);
}

/**
 * Pièce de la réunion projetée à l'instant `ms` de l'enregistrement : la dernière entrée de diapositives dont l'instant (règle
 * `recordingOffsetMs` ; entrée d'avant la capture : avant tout instant) ne dépasse pas `ms`. Une entrée sans instant sûr est
 * écartée. Capture sans relevé des intervalles, fermeture des diapositives, document du projet ou aucune entrée : `null`.
 */
export function pieceAtMs(entries: readonly SessionLogEntry[], capture: SessionCaptureTiming, ms: number): PieceShown | null {
  // Capture sans relevé des intervalles : aucune entrée n'a d'instant sûr ; rien n'est dit (relecture, constat 3).
  if (capture.gaps === null) return null;
  const start = time(capture.startedAt);
  let last: { e: SessionLogEntry; offset: number; i: number } | null = null;
  entries.forEach((e, i) => {
    if (e.kind !== 'slide' && e.kind !== 'slides_closed') return;
    const t = time(e.at);
    if (!Number.isFinite(t)) return;
    const offset = t < start ? -1 : recordingOffsetMs(e.at, capture);
    if (offset === null || offset > ms) return;
    if (!last || offset > last.offset || (offset === last.offset && (t > time(last.e.at) || (t === time(last.e.at) && i > last.i)))) last = { e, offset, i };
  });
  const found = last as { e: SessionLogEntry } | null;
  if (!found || found.e.kind !== 'slide' || !found.e.attachmentId || found.e.slide === null) return null;
  return { attachmentId: found.e.attachmentId, fileName: found.e.fileName, sha256: found.e.sha256, slide: found.e.slide };
}
