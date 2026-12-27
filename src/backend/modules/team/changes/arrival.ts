/**
 * Entrée d'un Espace de travail déjà rempli dans une équipe (D-619). Au premier passage où l'équipe se lit :
 * - les jours de travail communs réglés ici laissent la place à ceux de l'équipe. Mêlés aux siens, ils ne compteraient pas pareil sur chaque ordinateur ;
 *   ils restent écrits au Journal, et « À vérifier » le dit ;
 * - la charte des documents réglée ici fait de même (D-690) ;
 * - la capacité que la personne a réglée pour elle-même l'emporte sur celle qu'un autre avait notée pour elle.
 */
import { PosError } from '../../../../core/contracts/errors';
import { formatAmount } from '../../../../core/finance/format';
import type { Db } from '../../../db/sqlite';
import type { Migration } from '../../../db/migrations';
import type { WorkspaceSession } from '../../../workspace/session';
import { parseJson } from '../../../util/json';
import { dropCharter } from '../../documents/charter';
import { dropTeamDays, teamDayLines } from '../../workcal/service';
import { keyText, type Register } from './register';

export const arrivalMigrations: Migration[] = [
  {
    id: 'team.0207_arrival',
    description: 'Mode équipe : jours de travail remplacés à l’entrée dans l’équipe, et capacité que la personne avait réglée pour elle-même',
    up(db) {
      // `Arrival` ; vide si l'entrée n'a rien remplacé. Part avec le reste quand cet ordinateur change d'équipe.
      db.exec('ALTER TABLE team_book ADD COLUMN arrival TEXT CHECK (arrival IS NULL OR json_valid(arrival))');
    },
  },
];

const TEAM = 'team';

interface Capacity {
  unit: string;
  period: 'week' | 'month';
  capacity: number;
}
interface Arrival {
  /** `null` : déjà comparées à ce que l'équipe en disait. */
  capacities: Capacity[] | null;
  /** Événement du Journal qui garde les jours d'avant ; `null` : aucun, ou les mêmes que ceux de l'équipe. */
  days: string | null;
}

const arrivalOf = (db: Db): Arrival | null => parseJson<Arrival | null>(db.get<{ arrival: string | null }>('SELECT arrival FROM team_book')?.arrival ?? null, null);
const keep = (db: Db, a: Arrival): void => void db.run('UPDATE team_book SET arrival = ?', a.capacities === null && a.days === null ? null : JSON.stringify(a));

/** Rien de l'équipe n'a encore été jugé ici, et ce n'est pas cet ordinateur qui l'a créée. */
export function isArriving(db: Db, deviceId: string): boolean {
  return db.get("SELECT 1 AS x FROM team_ops WHERE scope = ? AND state <> 'waiting' AND (device_id <> ? OR acts <> '[]') LIMIT 1", TEAM, deviceId) === undefined;
}

/** Sa fiche : celle dite « moi », sinon celle qui porte son nom. */
const ownCard = (s: WorkspaceSession): string | undefined =>
  (s.db.get<{ id: string }>('SELECT id FROM people WHERE me = 1') ?? s.db.get<{ id: string }>('SELECT id FROM people WHERE name = ?', s.actor.name))?.id;

/** Dans la transaction qui juge les premiers lots, avant de les montrer. */
export function arrive(s: WorkspaceSession): void {
  const { db } = s;
  const capacities = db.all<Capacity>('SELECT unit, period, capacity FROM resources_capacities WHERE person_id = ? ORDER BY unit, period', ownCard(s) ?? null);
  const before = teamDayLines(db);
  dropTeamDays(db);
  dropCharter(s);
  const days =
    before.length === 0
      ? null
      : s.record({
          projectId: null,
          entityKind: 'workcal_team',
          entityId: 'workcal_team',
          action: 'workcal.team_aside',
          changes: [{ field: 'days', before, after: null }],
          data: { summary: `Entrée dans l’équipe : les jours de travail réglés ici laissent la place à ceux de l’équipe. Avant : ${before.join(' ; ')}` },
        }).id;
  if (capacities.length > 0 || days !== null) keep(db, { capacities, days });
}

/** Jours de travail d'ici que l'équipe a remplacés, s'ils disaient autre chose que les siens ce jour-là. */
export function daysLaidAside(db: Db): { id: string; at: string; before: string[] } | null {
  const a = arrivalOf(db);
  return a?.days && a.capacities === null ? linesOf(db, a.days) : null;
}
function linesOf(db: Db, id: string): { id: string; at: string; before: string[] } | null {
  const e = db.get<{ at: string; changes: string }>('SELECT at, changes FROM events WHERE id = ?', id);
  return e ? { id, at: e.at, before: parseJson<{ before: string[] }[]>(e.changes, [])[0]?.before ?? [] } : null;
}

/** Une fois la fiche du membre en place, donc l'équipe lue : dit si ses jours sont autres, et lui envoie comme une saisie la capacité que la personne avait réglée pour elle-même. */
export function settleArrival(s: WorkspaceSession, register: Register, mine: string | null): void {
  const { db } = s;
  const a = arrivalOf(db);
  if (!a || a.capacities === null || mine === null) return;
  const card = db.get<{ id: string; name: string }>('SELECT id, name FROM people WHERE id = ? AND me = 1', mine);
  if (!card) return;
  const { capacities, days } = a;
  s.tx(() => {
    keep(db, { capacities: null, days: days !== null && JSON.stringify(linesOf(db, days)?.before) !== JSON.stringify(teamDayLines(db)) ? days : null });
  });
  try {
    s.tx(() => {
      for (const c of capacities) sayCapacity(s, register, card, c);
    });
  } catch (e) {
    // Refusée : l'échange continue, et la personne peut encore la saisir.
    if (!PosError.is(e)) throw e;
  }
}

function sayCapacity(s: WorkspaceSession, register: Register, card: { id: string; name: string }, { unit, period, capacity }: Capacity): void {
  const { db } = s;
  const key = [card.id, unit, period];
  const now = db.get<{ capacity: number }>('SELECT capacity FROM resources_capacities WHERE person_id = ? AND unit = ? AND period = ?', ...key)?.capacity;
  const said = register.writes(TEAM, 'resources_capacities', keyText(key));
  // L'équipe la connaît déjà ainsi, ou la même personne l'a dite depuis un autre de ses ordinateurs.
  if (said.length > 0 && (now === capacity || said.some((w) => register.op(TEAM, w)?.memberId === register.writer()?.memberId))) return;
  db.run(
    `INSERT INTO resources_capacities (person_id, unit, period, capacity, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (person_id, unit, period) DO UPDATE SET capacity = excluded.capacity, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
    ...key, capacity, s.now(), s.actor.name,
  );
  s.record({
    projectId: null,
    entityKind: 'resource_capacity',
    entityId: card.id,
    action: 'resources.capacity_set',
    changes: [{ field: 'capacity', before: now ?? null, after: capacity }],
    data: { summary: `Capacité de ${card.name} : ${formatAmount(capacity)} ${unit} par ${period === 'week' ? 'semaine' : 'mois'}, réglée avant l’entrée dans l’équipe${now === undefined || now === capacity ? '' : ` (au lieu de ${formatAmount(now)})`}`, person: card.name, unit, period },
  });
}
