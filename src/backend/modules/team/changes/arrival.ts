/**
 * Entrée d'un Espace de travail déjà rempli dans une équipe (D-619). Au premier passage où l'équipe se lit :
 * - les jours de travail communs réglés ici laissent la place à ceux de l'équipe. Mêlés aux siens, ils ne compteraient pas pareil sur chaque ordinateur ;
 *   ils restent écrits au Journal, et « À vérifier » le dit ;
 * - la capacité que la personne a réglée pour elle-même l'emporte sur celle qu'un autre avait notée pour elle.
 */
import { formatAmount } from '../../../../core/finance/format';
import type { Db } from '../../../db/sqlite';
import type { Migration } from '../../../db/migrations';
import type { WorkspaceSession } from '../../../workspace/session';
import { parseJson } from '../../../util/json';
import { dropTeamDays, teamDayLines } from '../../workcal/service';
import { keyText, type Register } from './register';

export const arrivalMigrations: Migration[] = [
  {
    id: 'team.0206_arrival',
    description: 'Mode équipe : capacité que la personne avait réglée pour elle-même avant d’entrer dans l’équipe',
    up(db) {
      // Vidée dès que la fiche du membre est là.
      db.exec('ALTER TABLE team_book ADD COLUMN own_capacities TEXT CHECK (own_capacities IS NULL OR json_valid(own_capacities))');
    },
  },
];

const TEAM = 'team';
const DAYS_LAID_ASIDE = 'workcal.team_aside';

/** Rien de l'équipe n'a encore été jugé ici, et ce n'est pas cet ordinateur qui l'a créée. */
export function isArriving(db: Db, deviceId: string): boolean {
  return db.get("SELECT 1 AS x FROM team_ops WHERE scope = ? AND state <> 'waiting' AND (device_id <> ? OR acts <> '[]') LIMIT 1", TEAM, deviceId) === undefined;
}

/** Dans la transaction qui juge les premiers lots, avant de les montrer. */
export function arrive(s: WorkspaceSession): void {
  const { db } = s;
  const capacities = db.all<Capacity>('SELECT unit, period, capacity FROM resources_capacities WHERE person_id = (SELECT id FROM people WHERE me = 1) ORDER BY unit, period');
  if (capacities.length > 0) db.run('UPDATE team_book SET own_capacities = ?', JSON.stringify(capacities));
  const before = teamDayLines(db);
  dropTeamDays(db);
  if (before.length === 0) return;
  s.record({
    projectId: null,
    entityKind: 'workcal_team',
    entityId: 'workcal_team',
    action: DAYS_LAID_ASIDE,
    changes: [{ field: 'days', before, after: null }],
    data: { summary: `Entrée dans l’équipe : les jours de travail réglés ici laissent la place à ceux de l’équipe. Avant : ${before.join(' ; ')}` },
  });
}

/** Jours de travail d'ici que l'équipe a remplacés, s'ils disaient autre chose que les siens. */
export function daysLaidAside(db: Db): { id: string; at: string; before: string[] } | null {
  const e = db.get<{ id: string; at: string; changes: string }>('SELECT id, at, changes FROM events WHERE action = ? ORDER BY seq DESC LIMIT 1', DAYS_LAID_ASIDE);
  const before = e ? (parseJson<{ before: string[] }[]>(e.changes, [])[0]?.before ?? []) : [];
  return e && JSON.stringify(before) !== JSON.stringify(teamDayLines(db)) ? { id: e.id, at: e.at, before } : null;
}

interface Capacity {
  unit: string;
  period: 'week' | 'month';
  capacity: number;
}

/** Une fois la fiche du membre en place : la capacité qu'il avait réglée pour lui-même repart à l'équipe, comme une saisie. */
export function sayOwnCapacities(s: WorkspaceSession, register: Register, mine: string | null): void {
  const { db } = s;
  const text = db.get<{ own: string | null }>('SELECT own_capacities AS own FROM team_book')?.own ?? null;
  const memberId = register.writer()?.memberId;
  const card = mine === null || memberId === undefined ? undefined : db.get<{ id: string; name: string }>('SELECT id, name FROM people WHERE id = ? AND me = 1', mine);
  if (text === null || !card) return;
  s.tx(() => {
    for (const { unit, period, capacity } of parseJson<Capacity[]>(text, [])) {
      const key = [card.id, unit, period];
      const now = db.get<{ capacity: number }>('SELECT capacity FROM resources_capacities WHERE person_id = ? AND unit = ? AND period = ?', ...key)?.capacity;
      // Déjà dite par la même personne, depuis un autre de ses ordinateurs.
      if (now === capacity || register.writes(TEAM, 'resources_capacities', keyText(key)).some((w) => register.op(TEAM, w)?.memberId === memberId)) continue;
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
        data: { summary: `Capacité de ${card.name} : ${formatAmount(capacity)} ${unit} par ${period === 'week' ? 'semaine' : 'mois'}, réglée avant l’entrée dans l’équipe${now === undefined ? '' : ` (au lieu de ${formatAmount(now)})`}`, person: card.name, unit, period },
      });
    }
    db.run('UPDATE team_book SET own_capacities = NULL');
  });
}
