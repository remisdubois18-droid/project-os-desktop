/** Saisies d'ici jamais envoyées, mises de côté quand l'identité de cet ordinateur change (`team_unsent`), puis redonnées. */
import { PosError } from '../../../../core/contracts/errors';
import type { WorkspaceSession } from '../../../workspace/session';
import type { TeamMembers } from '../members/service';
import type { AsideOp, TeamChanges } from './engine';

export function putAside(s: WorkspaceSession, ops: ReturnType<TeamChanges['setAside']>): void {
  for (const { reason, ...op } of ops) s.db.run('INSERT INTO team_unsent (op, reason) VALUES (?, ?)', JSON.stringify(op), reason);
}

/**
 * Parti sans l'avoir envoyé, puis revenu : l'ancien ordinateur est encore inscrit chez les autres, il se retire d'ici. Entré comme une autre personne, on ne le
 * peut pas : un administrateur retire l'ancienne.
 */
export function removeLeft(s: WorkspaceSession, membership: TeamMembers['membership']): void {
  for (const { n, op } of s.db.all<{ n: number; op: string }>("SELECT n, op FROM team_unsent WHERE json_extract(op, '$.left') IS NOT NULL")) {
    const { left } = JSON.parse(op) as { left: string };
    s.tx(() => {
      const here = membership.state()?.listDevices().find((d) => d.device.id === left);
      if (here && !here.removed && here.device.memberId === membership.self()?.member_id) membership.commit('team.removeDevice', [{ kind: 'device-remove', deviceId: left, cut: membership.receivedFrom(left) }]);
      s.db.run('DELETE FROM team_unsent WHERE n = ?', n);
    });
  }
}

/** Redonne les saisies mises de côté. Une saisie que ses droits ne permettent plus reste de côté, avec la raison. */
export function giveAgain(s: WorkspaceSession, changes: TeamChanges): void {
  for (const { n, op: text } of s.db.all<{ n: number; op: string }>('SELECT n, op FROM team_unsent WHERE reason IS NULL ORDER BY n')) {
    const op = JSON.parse(text) as AsideOp | { left: string };
    if ('left' in op) continue;
    if (!changes.register.isOpen(op.scope)) continue;
    try {
      s.tx(() => {
        changes.giveAgain(op);
        s.db.run('DELETE FROM team_unsent WHERE n = ?', n);
      });
    } catch (e) {
      if (!PosError.is(e)) throw e;
      s.tx(() => s.db.run('UPDATE team_unsent SET reason = ? WHERE n = ?', e.message, n));
    }
  }
}
