/**
 * Mouvements de l'enveloppe lus de l'historique du projet (registres-12). La suppression définitive d'une ligne efface la trace du report ou de
 * l'effet qu'elle portait : la demande est alors proposée à nouveau, mais l'enveloppe, elle, n'a pas été remise. Fonctions pures.
 */
import { isPurgedEventData } from '../trash';
import type { HistoryEvent } from '../contracts/entities';

const cents = (n: number): number => Math.round(n * 100);

/** `change` : demande dont la trace suit le mouvement ; `erased` : cette trace a été effacée avec sa ligne ; `null` : aucune trace (geste à la main, annulation). */
export interface EnvelopeMove {
  seq: number;
  delta: number;
  change: { id: string } | 'erased' | null;
}

/** Changements de l'enveloppe, du plus ancien au plus récent ; `events` : événements du projet lui-même. */
export function envelopeChanges(events: readonly HistoryEvent[], field: string): { seq: number; delta: number }[] {
  return events
    .flatMap((e) => {
      const c = e.entityKind === 'project' ? e.changes.find((x) => x.field === `fields.${field}`) : undefined;
      return typeof c?.before === 'number' && typeof c.after === 'number' ? [{ seq: e.seq, delta: (cents(c.after) - cents(c.before)) / 100 }] : [];
    })
    .sort((a, b) => a.seq - b.seq);
}

/**
 * Trace posée avec le mouvement `seq`, dans le même geste : enveloppe, puis la ligne créée s'il y en a une, puis le lien. `next` : événements qui
 * suivent ; un autre changement de la fiche du projet, ou d'un élément déjà là, ferme la recherche.
 */
export function traceAfter(next: readonly HistoryEvent[], seq: number, kinds: ReadonlySet<string>): EnvelopeMove['change'] {
  const created = new Set<string>();
  for (const e of [...next].filter((x) => x.seq > seq).sort((a, b) => a.seq - b.seq)) {
    if (e.entityKind === 'project') return null;
    if (e.entityKind === 'item' && e.action === 'created') created.add(e.entityId);
    if (e.entityKind === 'item' && !created.has(e.entityId)) return null;
    if (e.entityKind !== 'link') continue;
    if (e.action !== 'created') return null;
    if (isPurgedEventData(e.data)) return 'erased';
    const d = e.data as { fromId?: unknown; kind?: unknown } | null;
    return typeof d?.fromId === 'string' && typeof d.kind === 'string' && kinds.has(d.kind) ? { id: d.fromId } : null;
  }
  return null;
}

/** L'enveloppe porte-t-elle déjà ce mouvement (hausse d'un report, baisse d'une économie), jamais remis depuis ? */
export function envelopeAlreadyMoved(moves: readonly EnvelopeMove[], changeId: string, delta: number): boolean {
  let kept = 0;
  for (const m of moves) {
    const own = m.change === 'erased' || (m.change !== null && m.change.id === changeId);
    if (cents(m.delta) === cents(delta)) kept += own ? 1 : 0;
    else if (cents(m.delta) === -cents(delta) && (own || m.change === null)) kept = Math.max(0, kept - 1);
  }
  return kept > 0;
}
