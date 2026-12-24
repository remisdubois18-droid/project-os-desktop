/**
 * Choix d'une synchronisation gardés quand l'analyse est refaite. Même règle que l'agenda dans les deux sens
 * (`agenda/review.ts`, `keepChoices`). Calcul pur.
 */
import type { ConnectorAnalysis, ConnectorResolution, ConnectorRowDecision, ConnectorSyncRow, SyncChoices } from '../../../core/contracts/api/connectors';

type Read = Pick<ConnectorAnalysis, 'first' | 'rows' | 'problems'>;

/** Ce que la personne a vu en choisissant ; le numéro de ligne d'un objet suivi peut bouger sans rien changer pour elle. */
const seen = (r: ConnectorSyncRow): string => JSON.stringify({ ...r, line: null });

/**
 * `before` et `after` sont lues avec les mêmes choix. Une ligne identique garde le sien ; une ligne changée revient à ce qui
 * est proposé, et se compte (`redo`) pour être dite. Une ligne nouvelle du fichier est connue par son numéro : si elle n'est
 * plus à sa place, son choix est à refaire. Un objet disparu n'a plus rien à choisir.
 */
export function keepSyncChoices(before: Read, after: Read, c: SyncChoices): { choices: SyncChoices; redo: number } {
  // Lecture empêchée (fichier absent, outil injoignable) : rien à comparer, les choix attendent la prochaine.
  if (after.rows.length === 0 && after.problems.length > 0) return { choices: c, redo: 0 };
  // Première synchronisation faite entre-temps : les mêmes mots n'ont plus le même effet.
  const now = new Map(before.first === after.first ? after.rows.map((r) => [r.id, seen(r)]) : []);
  const present = new Set(after.rows.map((r) => r.id));
  const rows: Record<string, ConnectorRowDecision> = {};
  const conflicts: Record<string, ConnectorResolution> = {};
  let redo = 0;
  for (const r of before.rows) {
    const decision = c.rows?.[r.id];
    const solved = r.changes.flatMap((x) => {
      const v = x.conflictId ? c.conflicts?.[x.conflictId] : undefined;
      return v ? [[x.conflictId!, v] as const] : [];
    });
    if (!decision && solved.length === 0) continue;
    if (now.get(r.id) === seen(r)) {
      if (decision) rows[r.id] = decision;
      for (const [id, v] of solved) conflicts[id] = v;
    } else if (present.has(r.id) || r.id.startsWith('line:')) redo += 1;
  }
  return { choices: { rows, conflicts }, redo };
}

/** Nombre de choix faits. */
export const countChoices = (c: SyncChoices): number => Object.keys(c.rows ?? {}).length + Object.keys(c.conflicts ?? {}).length;
