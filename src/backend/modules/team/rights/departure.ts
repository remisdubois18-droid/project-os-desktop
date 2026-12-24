/** Ce que devient, sur cet ordinateur, un projet partagé que la personne ne suit plus : accès retiré, ou équipe quittée (D-548). */
import type { TeamProjectCopy, TeamRemovedView } from '../../../../core/contracts/api/team';
import type { ClosedProject } from '../../../../core/contracts/entities';
import { PosError } from '../../../../core/contracts/errors';
import { teamScopeKey, type TeamAct, type TeamProjectScope } from '../../../../core/contracts/team';
import { RETENTION_HOLDS_PORT, type RetentionHolds } from '../../../../core/retention/port';
import type { TeamActOp, TeamState } from '../../../../core/team/acts';
import type { WorkspaceSession } from '../../../workspace/session';
import { dropCopy, removeNotedFiles } from '../changes/copies';
import { teamChangesOf } from '../changes/service';
import { timeScopeOf } from '../changes/time-scope';
import { instantOf } from '../members/membership';
import { teamHere, type TeamHere } from './port';

/**
 * `waiting` : pas encore inscrit, ou sorti par un conflit entre ses ordinateurs, qu'un administrateur va trancher ; `device` : cet ordinateur seulement ;
 * `left` : la personne n'en a plus aucun dans l'équipe.
 */
function standingOf({ state, memberId, deviceId }: TeamHere): 'in' | 'waiting' | 'device' | 'left' {
  const devices = state.listDevices();
  const here = devices.find((d) => d.device.id === deviceId);
  if (!here) return 'waiting';
  if (!here.removed) return 'in';
  if (state.listConflicts().some((c) => c.memberId === memberId)) return 'waiting';
  return devices.some((d) => !d.removed && d.device.memberId === memberId) ? 'device' : 'left';
}

/** Lots de chaque état : relus une fois, même pour une longue liste de projets. */
const opsOf = new WeakMap<TeamState, readonly TeamActOp[]>();
function opsBehind(s: WorkspaceSession, state: TeamState): readonly TeamActOp[] {
  const known = opsOf.get(state) ?? teamChangesOf(s).teamOps().sort((a, b) => (a.stamp < b.stamp ? -1 : 1));
  opsOf.set(state, known);
  return known;
}

/** Depuis quand ces actes ferment. `closes` : cet acte ferme (vrai), rouvre (faux), ou n'y est pour rien (`null`). */
function closedSince(s: WorkspaceSession, { state }: TeamHere, closes: (act: TeamAct) => boolean | null): string | null {
  let since: string | null = null;
  for (const op of opsBehind(s, state)) {
    const refused = state.refusedActs.get(`${op.deviceId} ${op.seq}`) ?? [];
    for (const [i, act] of op.acts.entries()) {
      const now = refused.includes(i) ? null : closes(act);
      // Un retrait se redit pour se compléter : la première date compte.
      if (now !== null) since = now ? (since ?? op.stamp) : null;
    }
  }
  return since && instantOf(since);
}

/** L'équipe sans le retrait de cette personne, qui ferme tous ses accès : ce qu'elle avait juste avant s'y lit encore. */
const befores = new WeakMap<TeamState, TeamState>();
function beforeRemoval(s: WorkspaceSession, here: TeamHere): TeamState {
  const { state, memberId } = here;
  if (!state.listMembers().some((m) => m.id === memberId && m.removed)) return state;
  const known = befores.get(state) ?? here.stateOf(opsBehind(s, state).map((op) => ({ ...op, acts: op.acts.filter((act) => act.kind !== 'member-remove' || act.memberId !== memberId) })));
  befores.set(state, known);
  return known;
}
const wasOwner = (s: WorkspaceSession, here: TeamHere, scope: TeamProjectScope): boolean => beforeRemoval(s, here).accessOf(scope, here.memberId).kind === 'owner';

/** Pourquoi la copie d'ici, que l'équipe limite encore, ne se modifie plus. */
export function closedProject(s: WorkspaceSession, here: TeamHere, scope: TeamProjectScope): ClosedProject {
  const { memberId, deviceId } = here;
  const key = teamScopeKey(scope);
  const why = standingOf(here);
  if (why === 'waiting') return { why, at: null, removable: false };
  if (why === 'in') return { why: 'access', at: closedSince(s, here, (act) => (act.kind === 'access-set' && act.memberId === memberId && teamScopeKey(act.project) === key ? act.access.kind === 'none' : null)), removable: true };
  const at = closedSince(s, here, (act) => ((act.kind === 'member-remove' && act.memberId === memberId) || (act.kind === 'device-remove' && act.deviceId === deviceId) ? true : null));
  return { why, at, removable: !wasOwner(s, here, scope) };
}

/**
 * Équipe quittée : les projets dont la personne était responsable redeviennent les siens, sans rien envoyer. Au geste de quitter, et au passage qui
 * apprend un retrait ; sans effet ensuite. Un partage arrêté entre-temps rend sa copie à chacun, comme dans l'équipe.
 */
export function releaseProjects(s: WorkspaceSession): void {
  const here = teamHere(s);
  const standing = here && standingOf(here);
  if (!here || standing === 'in' || standing === 'waiting') return;
  const changes = teamChangesOf(s);
  const shared = new Set(here.state.listProjects().map(teamScopeKey));
  const freed = changes.register.scopes().flatMap(({ key, scope }) => (scope.kind === 'project' && (!shared.has(key) || (standing === 'left' && wasOwner(s, here, scope))) ? [scope] : []));
  if (freed.length === 0) return;
  // Parti de lui-même : ce qui était fermé part encore, juste avant son départ.
  const quit = opsBehind(s, here.state).some((op) => op.deviceId === here.deviceId && op.acts.some((act) => act.kind === 'device-remove' && act.deviceId === here.deviceId));
  s.tx(() => {
    for (const scope of freed) {
      changes.unfollow(teamScopeKey(scope));
      for (const key of [scope, timeScopeOf(scope)].map(teamScopeKey)) forgetAfter(s, key, here.deviceId, quit ? closedUpTo(s, key, here.deviceId) : sentUpTo(s, key));
    }
  });
}

const sentUpTo = (s: WorkspaceSession, scope: string): number => s.db.get<{ seq: number }>('SELECT seq FROM team_sent WHERE scope = ?', scope)?.seq ?? 0;

const closedUpTo = (s: WorkspaceSession, scope: string, deviceId: string): number =>
  s.db.get<{ seq: number | null }>('SELECT max(seq) AS seq FROM team_ops WHERE scope = ? AND device_id = ? AND sha256 IS NOT NULL', scope, deviceId)?.seq ?? 0;

/** Les lots qui ne partiront pas quittent le registre, pas le projet : au retour, il diffère de celui de l'équipe et reste donc à part (`TeamChanges.resume`). */
function forgetAfter(s: WorkspaceSession, scope: string, deviceId: string, seq: number): void {
  const { register } = teamChangesOf(s);
  for (const table of ['team_purged', 'team_ops']) s.db.run(`DELETE FROM ${table} WHERE scope = ? AND device_id = ? AND seq > ?`, scope, deviceId, seq);
  const last = register.op(scope, { deviceId, seq });
  if (last) register.setHead(scope, deviceId, { seq, sha256: last.sha256, stamp: last.stamp, ...register.seensOf(scope, last)! });
  else s.db.run('DELETE FROM team_heads WHERE scope = ? AND device_id = ?', scope, deviceId);
}

/** Avant de retirer la copie : saisies d'ici que l'équipe n'a jamais eues, et dossier des documents, qui reste à sa place. */
export function projectCopyOf(s: WorkspaceSession, { deviceId }: TeamHere, scope: TeamProjectScope): TeamProjectCopy {
  const unsent = new Set([scope, timeScopeOf(scope)].map(teamScopeKey).flatMap((key) => [
    ...s.db.all<{ id: string }>('SELECT DISTINCT gesture_id AS id FROM team_ops WHERE scope = ? AND device_id = ? AND seq > ?', key, deviceId, sentUpTo(s, key)),
    ...s.db.all<{ id: string }>("SELECT json_extract(op, '$.gestureId') AS id FROM team_unsent WHERE json_extract(op, '$.scope') = ?", key),
  ]).map((r) => r.id)).size;
  return { unsent, folder: s.db.get<{ folder: string }>('SELECT folder FROM project_folders WHERE project_id = ?', scope.id)?.folder ?? null };
}

/** « Retirer de cet ordinateur… » : jamais un projet ouvert à la personne, ni le sien. */
export function dropProjectCopy(s: WorkspaceSession, projectId: string): void {
  s.projects.get(projectId); // NOT_FOUND
  if (!s.teamRightsOf?.(s, projectId)?.closed?.removable) throw new PosError('FORBIDDEN', 'Seul un projet de l’équipe qui ne vous est plus ouvert se retire de cet ordinateur. Rien n’a changé.');
  const held = s.service<RetentionHolds>(RETENTION_HOLDS_PORT, () => ({ reason: () => null })).reason(projectId);
  if (held !== null) throw new PosError('FORBIDDEN', `Ce projet est gelé (motif : ${held}) : dégelez-le dans « Durées de conservation » avant de le retirer. Rien n’a changé.`);
  dropCopy(s, projectId);
  removeNotedFiles(s);
}

/** Après la sortie : les projets de l'équipe encore ici, ceux de la personne d'abord. */
export function projectsLeft(s: WorkspaceSession): Pick<TeamRemovedView, 'projects' | 'elsewhere'> {
  const here = teamHere(s);
  if (!here) return { projects: [] };
  const { register } = teamChangesOf(s);
  const standing = standingOf(here);
  const projects = here.state.listProjects().flatMap((scope) => {
    const row = s.db.get<{ name: string }>('SELECT name FROM projects WHERE id = ? AND deleted_at IS NULL', scope.id);
    if (!row) return [];
    if (register.isOpen(teamScopeKey(scope))) return [{ id: scope.id, name: row.name, free: false, removable: closedProject(s, here, scope).removable }];
    return standing === 'left' && wasOwner(s, here, scope) ? [{ id: scope.id, name: row.name, free: true, removable: false }] : [];
  });
  return {
    projects: projects.sort((a, b) => Number(b.free) - Number(a.free) || a.name.localeCompare(b.name, 'fr')),
    ...(standing === 'device' && { elsewhere: true }),
  };
}
