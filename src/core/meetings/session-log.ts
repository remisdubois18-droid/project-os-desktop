/**
 * Journal de séance (mandat D-288, tranche r2-seance, RD-2c) : règle pure. Noyau : aucune lecture de base, aucun réseau.
 *
 * - **Heure → instant de l'enregistrement** : depuis `started_at` de la capture, pauses retirées ; l'instant se recale sur
 *   l'instant mesuré (`atMs`) de chaque intervalle. Pendant un intervalle : l'instant de la reprise. Jamais une heure
 *   inventée : un intervalle sans heure de début bloque tout instant au-delà de la durée enregistrée avant lui ; un
 *   intervalle resté ouvert (panne jusqu'à l'arrêt, interruption) bloque tout instant après son début ; une capture
 *   ancienne sans relevé des intervalles (`gaps` nul) n'en donne aucun.
 * - **Repères de séance** : un seul par point, la première entrée dans le point après le début de la capture ; le point
 *   courant au début de la capture a son repère à 0:00 (le texte d'un retour au point va au point d'avant : limite
 *   écrite). Un repère manuel n'est jamais remplacé ; un repère retiré n'est jamais reproposé ; aucun repère au-delà de la
 *   fin du texte.
 * - **Pièce projetée à un instant** : la dernière diapositive d'une pièce de la réunion affichée à cet instant.
 */
import type { SessionCaptureTiming, SessionLogEntry, SessionLogKind } from '../contracts/api/meetings';
import { SPOKEN_MARK_MAX_MS } from './spoken';

export type { SessionCaptureTiming, SessionLogEntry, SessionLogKind } from '../contracts/api/meetings';

/** Borne du journal par réunion (nombre d'entrées) : au-delà, la console n'écrit plus rien et la séance continue. */
export const SESSION_LOG_MAX_ENTRIES = 5000;

/**
 * Âge maximal de l'entrée qui fait d'un point le « point en cours au début de l'enregistrement » (repère à 0:00) : une Tenue
 * laissée ouverte la veille ne pose pas de repère sur la séance du jour.
 */
export const SESSION_START_WINDOW_MS = 4 * 3600 * 1000;

const time = (iso: string): number => Date.parse(iso);

/** Entrées triées par heure (tri stable : l'ordre d'écriture départage deux entrées à la même heure). */
const byTime = (entries: readonly SessionLogEntry[]): SessionLogEntry[] =>
  entries
    .map((e, i) => ({ e, i, t: time(e.at) }))
    .filter((x) => Number.isFinite(x.t))
    .sort((a, b) => a.t - b.t || a.i - b.i)
    .map((x) => x.e);

/** Instant de l'enregistrement (millisecondes) qui correspond à l'heure `at` ; `null` si aucun instant sûr n'existe. */
export function recordingOffsetMs(at: string, capture: SessionCaptureTiming): number | null {
  if (capture.gaps === null) return null;
  const t = time(at);
  const start = time(capture.startedAt);
  if (!Number.isFinite(t) || !Number.isFinite(start) || t < start) return null;
  let wall = start;
  let ms = 0;
  const gaps = capture.gaps.map((g, i) => ({ g, i })).sort((a, b) => a.g.atMs - b.g.atMs || a.i - b.i);
  for (const { g } of gaps) {
    const offset = ms + (t - wall);
    if (g.from === null) return offset < g.atMs ? offset : null;
    const from = time(g.from);
    if (!Number.isFinite(from)) return null;
    if (t < from) return Math.min(offset, g.atMs);
    if (g.to === null) return null;
    const to = time(g.to);
    if (!Number.isFinite(to)) return null;
    if (t < to) return g.atMs;
    wall = to;
    ms = g.atMs;
  }
  return ms + (t - wall);
}

/**
 * Heure qui pose le repère de séance de chaque point : la première entrée dans le point après le début de la capture, ou,
 * pour le point courant au début de la capture, sa dernière entrée avant (`atStart`). Un seul repère par point.
 */
export function sessionMarkTimes(entries: readonly SessionLogEntry[], capture: Pick<SessionCaptureTiming, 'startedAt'>): Map<string, { at: string; atStart: boolean }> {
  const start = time(capture.startedAt);
  const out = new Map<string, { at: string; atStart: boolean }>();
  if (!Number.isFinite(start)) return out;
  let current: SessionLogEntry | null = null;
  const after: SessionLogEntry[] = [];
  for (const e of byTime(entries)) {
    if (e.kind !== 'point' || !e.agendaId) continue;
    if (time(e.at) < start) current = start - time(e.at) <= SESSION_START_WINDOW_MS ? e : null;
    else after.push(e);
  }
  if (current) out.set(current.agendaId!, { at: current.at, atStart: true });
  for (const e of after) if (!out.has(e.agendaId!)) out.set(e.agendaId!, { at: e.at, atStart: false });
  return out;
}

export interface SessionMark {
  agendaId: string;
  startMs: number;
  at: string;
  atStart: boolean;
}

/**
 * Repères posés par la séance pour l'enregistrement de cette capture, triés par instant. `agendaIds` : points de l'ordre du
 * jour (un point retiré n'a pas de repère) ; `endMs` : fin du texte ; `manual` : points qui ont un repère posé à la main
 * (prioritaire) ; `manualMs` : instants de ces repères manuels — un repère de séance au même instant n'est pas proposé (au
 * classement, il prendrait le texte du point repéré à la main) ; `refused` : points dont le repère a été retiré.
 */
export function sessionMarks(
  entries: readonly SessionLogEntry[],
  capture: SessionCaptureTiming,
  opts: { agendaIds: readonly string[]; endMs: number; manual: ReadonlySet<string>; manualMs?: ReadonlySet<number>; refused: ReadonlySet<string> },
): SessionMark[] {
  if (capture.gaps === null) return [];
  const order = new Map(opts.agendaIds.map((id, i) => [id, i]));
  const out: SessionMark[] = [];
  for (const [agendaId, { at, atStart }] of sessionMarkTimes(entries, capture)) {
    if (!order.has(agendaId) || opts.manual.has(agendaId) || opts.refused.has(agendaId)) continue;
    const startMs = atStart ? 0 : recordingOffsetMs(at, capture);
    if (startMs === null || startMs > opts.endMs || startMs > SPOKEN_MARK_MAX_MS || opts.manualMs?.has(Math.round(startMs))) continue;
    out.push({ agendaId, startMs: Math.round(startMs), at, atStart });
  }
  return out.sort((a, b) => a.startMs - b.startMs || order.get(a.agendaId)! - order.get(b.agendaId)!);
}

/** Pièce de la réunion projetée et diapositive affichée à l'heure `at` ; `null` si rien, ou un document du projet. */
export function projectedAt(entries: readonly SessionLogEntry[], at: string): { attachmentId: string; fileName: string | null; sha256: string | null; slide: number } | null {
  const t = time(at);
  if (!Number.isFinite(t)) return null;
  let last: SessionLogEntry | null = null;
  for (const e of byTime(entries)) {
    if (time(e.at) > t) break;
    if (e.kind === 'slide' || e.kind === 'slides_closed') last = e;
  }
  if (!last || last.kind !== 'slide' || !last.attachmentId || last.slide === null) return null;
  return { attachmentId: last.attachmentId, fileName: last.fileName, sha256: last.sha256, slide: last.slide };
}

/**
 * Vrai si l'entrée proposée répète la dernière entrée écrite (même nature, même point, même pièce, même diapositive). Relance 1
 * (D1) : avec l'heure `at` de la nouvelle entrée, une dernière entrée plus ancienne que `SESSION_START_WINDOW_MS` n'est pas une
 * répétition — l'entrée est réécrite, pour que le point en cours au début d'un enregistrement fait plus tard garde son repère à 0:00.
 */
export function sameAsLast(
  entries: readonly SessionLogEntry[],
  next: { kind: SessionLogKind; agendaId: string | null; attachmentId: string | null; slide: number | null },
  at?: string,
): boolean {
  const last = entries[entries.length - 1];
  if (!last || last.kind !== next.kind || last.agendaId !== next.agendaId || last.attachmentId !== next.attachmentId || last.slide !== next.slide) return false;
  return at === undefined || time(at) - time(last.at) <= SESSION_START_WINDOW_MS;
}

/**
 * Entrées utiles à l'enregistrement d'une capture (relance 1, D5) : celles qui suivent `started_at - SESSION_START_WINDOW_MS`, plus
 * la dernière entrée de diapositives (diapositive ou fermeture) d'avant, pour la pièce projetée à un instant. Les repères calculés
 * sur ces entrées sont ceux calculés sur tout le journal (une entrée plus ancienne n'en pose aucun).
 */
export function entriesForCapture(entries: readonly SessionLogEntry[], capture: Pick<SessionCaptureTiming, 'startedAt'>): SessionLogEntry[] {
  const start = time(capture.startedAt);
  if (!Number.isFinite(start)) return [];
  const cutoff = start - SESSION_START_WINDOW_MS;
  const sorted = byTime(entries);
  const kept = sorted.filter((e) => time(e.at) >= cutoff);
  const slides = (e: SessionLogEntry) => e.kind === 'slide' || e.kind === 'slides_closed';
  // Dernière entrée de diapositives d'avant la fenêtre : seulement si aucune entrée de diapositives de la fenêtre ne précède le début.
  if (kept.some((e) => slides(e) && time(e.at) <= start)) return kept;
  const before = sorted.filter((e) => time(e.at) < cutoff && slides(e)).pop();
  return before ? [before, ...kept] : kept;
}
