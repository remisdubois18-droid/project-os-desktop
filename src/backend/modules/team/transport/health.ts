/** État du dossier partagé, pour les administrateurs de l'équipe (D-1042) : ce que cet ordinateur en a lu. Rien n'y est écrit. */
import type { TeamActiveView, TeamHealthDevice, TeamHealthView } from '../../../../core/contracts/api/team';
import { PosError } from '../../../../core/contracts/errors';
import type { TeamState } from '../../../../core/team/acts';
import type { ModuleContext } from '../../types';
import type { WorkspaceSession } from '../../../workspace/session';
import { schemaOf } from '../changes/engine';
import { overviewOf } from '../members/service';
import { teamHere } from '../rights/port';
import type { TeamExchange } from './exchange';

/** Sans aucun signe pendant ce temps, un ordinateur est à regarder. Des congés d'été n'y suffisent pas. */
export const SILENT_MS = 45 * 24 * 3600_000;

type Seen = Awaited<ReturnType<TeamExchange['state']>>;
const RANK = { damaged: 0, silent: 1, never: 1, ok: 2 } as const;

/** Ordinateurs dont le dernier envoi vient d'une autre version que celle d'ici, et sa date. Ils ont pu être mis à jour depuis sans rien écrire. */
function otherVersions(s: WorkspaceSession): Map<string, string> {
  const last = s.db.all<{ id: string; version: string; at: string; stamp: string }>("SELECT device_id AS id, schema AS version, at, MAX(stamp) AS stamp FROM team_ops WHERE schema <> '' GROUP BY device_id");
  const here = schemaOf(s.db);
  return new Map(last.filter((l) => l.version !== here).map((l) => [l.id, l.at]));
}

export function teamHealth(team: Pick<TeamActiveView, 'members'>, state: Pick<TeamState, 'listDevices' | 'listMembers'>, seen: Seen, now: number, others: ReadonlyMap<string, string> = new Map()): TeamHealthView {
  const weightOf = (id: string): number | null => (seen.weights === null ? null : (seen.weights.of.get(id)?.total ?? 0));
  const isOld = (at: string): boolean => now - Date.parse(at) >= SILENT_MS;
  const devices = team.members.flatMap((m) =>
    m.devices.map((d): TeamHealthDevice => {
      const quiet = d.here ? 'ok' : d.lastSeenAt === null ? (isOld(d.addedAt) ? 'never' : 'ok') : isOld(d.lastSeenAt) ? 'silent' : 'ok';
      return { id: d.id, label: d.label, memberName: m.name, here: d.here, removed: false, lastSeenAt: d.lastSeenAt, bytes: weightOf(d.id), state: seen.damaged.has(d.id) ? 'damaged' : quiet, otherVersionAt: d.here ? null : (others.get(d.id) ?? null) };
    }),
  );
  const present = new Set(devices.map((d) => d.id));
  const known = new Map(state.listDevices().map((d) => [d.device.id, d]));
  const names = new Map(state.listMembers().map((m) => [m.id, m.name]));
  for (const id of new Set([...(seen.weights?.of.keys() ?? []), ...seen.damaged])) {
    const device = known.get(id);
    const bytes = weightOf(id);
    if (present.has(id) || (!bytes && !seen.damaged.has(id))) continue;
    devices.push({ id, label: device?.label ?? null, memberName: device ? (names.get(device.device.memberId) ?? null) : null, here: false, removed: true, lastSeenAt: null, bytes, state: seen.damaged.has(id) ? 'damaged' : 'ok', otherVersionAt: null });
  }
  const sum = (of: 'total' | 'files'): number => [...seen.weights!.of.values()].reduce((n, w) => n + w[of], 0);
  return {
    place: seen.place,
    measure: seen.weights && { at: seen.weights.at, bytes: sum('total'), files: sum('files') },
    rereadAt: seen.rereadAt,
    devices: devices.sort((a, b) => RANK[a.state] - RANK[b.state] || Number(a.removed) - Number(b.removed) || (b.bytes ?? 0) - (a.bytes ?? 0) || `${a.memberName} ${a.label}`.localeCompare(`${b.memberName} ${b.label}`, 'fr')),
    expected: seen.expected,
  };
}

export async function readTeamHealth(ctx: ModuleContext, look: () => Promise<Seen>): Promise<TeamHealthView> {
  const session = ctx.requireSession();
  const admin = (): TeamActiveView => {
    const team = overviewOf(session, ctx);
    if (team.kind !== 'active' || !team.admin) throw new PosError('FORBIDDEN', 'L’état du dossier de l’équipe se lit par un administrateur de l’équipe.', { reason: 'teamActs' });
    return team;
  };
  admin();
  const seen = await look();
  // Relu après la mesure : elle a pu durer.
  return teamHealth(admin(), teamHere(session)!.state, seen, Date.parse(session.clockNow()), otherVersions(session));
}
