/**
 * Avis de l'équipe (D-618), pour la personne de cet ordinateur : lus à la demande, comparés à ce qu'elle a déjà vu ici (`team_notices_seen`). Le
 * calcul est dans `core/team/notices.ts` ; ce fichier lui donne les faits et range ce qui est vu. Les noms se lisent au moment de répondre.
 */
import type { TeamNotice } from '../../../../core/contracts/api/team-life';
import { teamScopeKey } from '../../../../core/contracts/team';
import { accessIn, applyChanges, compareNotices, firstSeen, ME, startOf, type Change, type NoticeFacts, type RawNotice } from '../../../../core/team/notices';
import { checksumOf } from '../../../util/hash';
import type { WorkspaceSession } from '../../../workspace/session';
import type { ModuleContext } from '../../types';
import { keyText } from '../changes/register';
import { teamChangesOf } from '../changes/service';
import { teamMembersOf } from '../members/service';

interface Reading {
  facts: NoticeFacts;
  seen: Map<string, string>;
  teamId: string;
  names: ReadonlyMap<string, string>;
}

/** `null` : pas d'équipe, ou pas encore entré. */
function readingOf(s: WorkspaceSession, ctx: ModuleContext): Reading | null {
  const { membership } = teamMembersOf(s, ctx);
  const self = membership.self();
  const state = self?.status === 'active' ? membership.state() : null;
  if (!self || !state) return null;
  const { db } = s;
  const { register } = teamChangesOf(s);
  const projects = new Map(db.all<{ id: string; name: string; deleted_at: string | null }>('SELECT id, name, deleted_at FROM projects').map((p) => [p.id, p]));
  const followed = new Set(register.scopes().map((x) => x.key));
  const erasedBy = (id: string): string | null => db.get<{ d: string }>('SELECT device_id AS d FROM team_purged WHERE id = ? AND target = 1 ORDER BY stamp LIMIT 1', id)?.d ?? null;
  const facts: NoticeFacts = {
    state,
    ops: membership.ops(),
    memberId: self.member_id,
    deviceId: self.device_id,
    place(id, scope) {
      const project = projects.get(id);
      if (!project) return erasedBy(id) === null ? 'away' : 'erased';
      // Une copie venue autrement n'est pas suivie : rien de l'équipe n'y arrive.
      if (scope && !followed.has(teamScopeKey(scope))) return 'away';
      return project.deleted_at === null ? 'here' : 'trash';
    },
    placedBy(id, place, scope) {
      if (place === 'erased') return erasedBy(id);
      if (!scope) return null;
      const write = startOf(register.writes(teamScopeKey(scope), 'projects', keyText([id])), ({ cells }) => {
        const cell = cells.find((c) => c.column === 'deleted_at');
        return cell && 'value' in cell ? (cell.value !== null) === (place === 'trash') : null;
      });
      return write?.deviceId ?? null;
    },
  };
  const seen = new Map(db.all<{ subject: string; state: string }>('SELECT subject, state FROM team_notices_seen WHERE team_id = ? AND member_id = ?', self.team_id, self.member_id).map((r) => [r.subject, r.state]));
  return { facts, seen, teamId: self.team_id, names: new Map([...projects.values()].map((p) => [p.id, p.name])) };
}

/** Dans la transaction en cours. Ce qui avait été vu dans une autre équipe, ou sous une autre place, ne sert plus. */
function write(s: WorkspaceSession, { facts: { memberId }, teamId }: Reading, changes: readonly Change[]): void {
  s.db.run('DELETE FROM team_notices_seen WHERE team_id <> ? OR member_id <> ?', teamId, memberId);
  for (const [subject, now] of changes) {
    if (now === null) s.db.run('DELETE FROM team_notices_seen WHERE team_id = ? AND member_id = ? AND subject = ?', teamId, memberId, subject);
    else s.db.run('INSERT INTO team_notices_seen (team_id, member_id, subject, state) VALUES (?, ?, ?, ?) ON CONFLICT (team_id, member_id, subject) DO UPDATE SET state = excluded.state', teamId, memberId, subject, now);
  }
}

/** L'avis tel qu'il se lit : un projet de plus, un autre geste ou un autre auteur en font un avis neuf, que la personne n'a pas encore lu. */
const markOf = ({ kind, byMemberId, profileId, changes }: RawNotice): string => checksumOf([kind, byMemberId, profileId, changes]);

function show({ facts: { state }, names }: Reading, raw: RawNotice): TeamNotice {
  const profiles = new Map(state.listProfiles().map((p) => [p.id, p]));
  const access = raw.projectIds.length === 1 && raw.kind !== 'profile' ? accessIn(raw.changes[0]?.[1] ?? null) : null;
  const given = access?.kind === 'profile' ? profiles.get(access.profileId) : undefined;
  const profile = raw.profileId === null ? undefined : profiles.get(raw.profileId);
  return {
    mark: markOf(raw),
    kind: raw.kind,
    by: state.listMembers().find((m) => m.id === raw.byMemberId)?.name ?? null,
    teamName: state.name,
    projects: raw.projectIds.flatMap((id) => (names.has(id) ? [{ id, name: names.get(id)! }] : [])).sort((a, b) => a.name.localeCompare(b.name, 'fr')),
    count: raw.projectIds.length,
    access: access?.kind === 'owner' ? { kind: 'owner' } : given ? { kind: 'profile', name: given.name } : null,
    profile: profile ? { name: profile.name, cells: profile.cells } : null,
  };
}

/** Lecture seule : aucun avis n'est gardé, chacun est une différence avec ce qui a été vu. */
export function noticesOf(s: WorkspaceSession, ctx: ModuleContext): TeamNotice[] {
  const reading = readingOf(s, ctx);
  return reading ? compareNotices(reading.facts, reading.seen).notices.map((raw) => show(reading, raw)) : [];
}

/**
 * À chaque passage d'échange, une fois tout reçu et avant tout envoi : note ce qui n'a pas à être dit, dont les gestes de la personne. Un collègue ne
 * peut donc pas répondre à l'un d'eux avant qu'il soit noté.
 */
export function settleNotices(s: WorkspaceSession, ctx: ModuleContext): void {
  if (s.inBatch) return;
  const reading = readingOf(s, ctx);
  if (!reading) return;
  const changes = reading.seen.has(ME) ? compareNotices(reading.facts, reading.seen).quiet : firstSeen(reading.facts);
  if (changes.length > 0) s.tx(() => write(s, reading, changes));
}

/** « C'est vu », sur cet ordinateur seulement. L'avis a changé depuis son affichage : rien n'est marqué, et le nouveau est rendu. */
export function readNotice(s: WorkspaceSession, ctx: ModuleContext, mark: string): TeamNotice[] {
  return s.tx(() => {
    const reading = readingOf(s, ctx);
    if (!reading) return [];
    const { notices } = compareNotices(reading.facts, reading.seen);
    const raw = notices.find((n) => markOf(n) === mark);
    if (!raw) return notices.map((n) => show(reading, n));
    write(s, reading, raw.changes);
    return compareNotices(reading.facts, applyChanges(reading.seen, raw.changes)).notices.map((n) => show(reading, n));
  });
}
