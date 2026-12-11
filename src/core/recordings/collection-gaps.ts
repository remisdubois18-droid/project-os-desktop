/**
 * Propos non recueillis pendant une capture du micro (mandat D-288, point 4 ; RD-4f, partie collecte) : règle pure des
 * intervalles que Project OS mesure lui-même (pause, panne du micro, capture interrompue) et de leur phrase. Une seule
 * règle (CH-12) : le compte rendu la reprendra (tranche R-2).
 *
 * Jamais une heure inventée : un intervalle sans heure de début dit la durée déjà enregistrée ; une capture ancienne
 * sans relevé (`NULL`) ne fait rien dire.
 */
import type { CollectionGap, CollectionGapKind } from '../contracts/api/recordings';

export type { CollectionGap, CollectionGapKind } from '../contracts/api/recordings';

const KINDS: readonly CollectionGapKind[] = ['pause', 'panne', 'interruption'];
const LABELS: Record<CollectionGapKind, string> = { pause: 'pause', panne: 'panne du micro', interruption: 'capture interrompue' };

const isOpen = (g: CollectionGap) => g.to === null && g.kind !== 'interruption';

/** Ouvre un intervalle (pause ou panne) à l'heure `from`, après `atMs` millisecondes déjà enregistrées. */
export function openGap(gaps: readonly CollectionGap[], kind: 'pause' | 'panne', from: string, atMs: number): CollectionGap[] {
  return [...gaps, { kind, from, to: null, atMs: Math.max(0, Math.round(atMs)) }];
}

/** Ferme le dernier intervalle ouvert (reprise, arrêt) ; sans intervalle ouvert, rien ne change. */
export function closeGap(gaps: readonly CollectionGap[], to: string): CollectionGap[] {
  const i = gaps.findLastIndex(isOpen);
  if (i < 0) return [...gaps];
  return gaps.map((g, j) => (j === i ? { ...g, to } : g));
}

/**
 * Capture interrompue (fermeture, arrêt brutal) : l'intervalle ouvert garde `to: null` et l'interruption reprend son
 * heure de début ; sinon l'heure `from` mesurée par l'appelant, ou `null` si elle n'est pas connue.
 */
export function interruptGaps(gaps: readonly CollectionGap[], atMs: number, from: string | null = null): CollectionGap[] {
  const open = gaps.findLast(isOpen);
  return [...gaps, { kind: 'interruption', from: open ? open.from : from, to: null, atMs: open ? open.atMs : Math.max(0, Math.round(atMs)) }];
}

/** Heure locale « HH:MM » d'un instant ISO. */
export function localClock(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Durée « hh:mm:ss ». */
export function durationClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

/** Phrase d'un intervalle. */
export function gapSentence(g: CollectionGap, clock: (iso: string) => string = localClock): string {
  const label = LABELS[g.kind];
  if (g.from === null) return `Propos non recueillis après ${durationClock(g.atMs)} d’enregistrement (${label})`;
  if (g.to === null) return `Propos non recueillis à partir de ${clock(g.from)} (${label})`;
  return `Propos non recueillis de ${clock(g.from)} à ${clock(g.to)} (${label})`;
}

/**
 * Phrases des intervalles, dans l'ordre. Une pause ou une panne restée ouverte puis suivie de l'interruption de la
 * capture n'est dite qu'une fois, par l'interruption (« à partir de 10:12 (capture interrompue) »).
 */
export function gapSentences(gaps: readonly CollectionGap[] | null | undefined, clock: (iso: string) => string = localClock): string[] {
  if (!gaps) return [];
  return gaps
    .filter((g, i) => !(isOpen(g) && gaps.slice(i + 1).some((x) => x.kind === 'interruption' && x.from === g.from)))
    .map((g) => gapSentence(g, clock));
}

/** Lecture de la colonne `recording_captures.gaps` : `NULL` (aucun relevé) reste `null` ; un élément mal formé est écarté. */
export function parseGaps(raw: string | null | undefined): CollectionGap[] | null {
  if (raw === null || raw === undefined) return null;
  let list: unknown;
  try {
    list = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  const iso = (v: unknown): v is string | null => v === null || (typeof v === 'string' && v.length <= 40);
  return list.flatMap((e): CollectionGap[] => {
    if (typeof e !== 'object' || e === null) return [];
    const { kind, from, to, atMs } = e as Record<string, unknown>;
    if (!KINDS.includes(kind as CollectionGapKind) || !iso(from) || !iso(to) || typeof atMs !== 'number' || !Number.isFinite(atMs) || atMs < 0) return [];
    return [{ kind: kind as CollectionGapKind, from, to, atMs }];
  });
}
