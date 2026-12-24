/**
 * L'équipe change de sorte de place (D-541) : ce que l'ancienne a de plus est porté dans la nouvelle. Se rejoue sans dommage : ce qui est déjà arrivé
 * n'est pas repris. Les lots d'ici repartent d'eux-mêmes au passage suivant ; ceux des autres ne passent que vers un serveur, par un administrateur,
 * et le serveur contrôle la signature de leur auteur.
 */
import { TEAM_BLOB_KINDS, TeamTransportError, type TeamHead, type TeamTransport } from '../../../../core/contracts/team';
import type { TeamDoor } from './server/door';
import { ServerTransport } from './server/transport';

export async function carryTeam(from: TeamTransport, to: TeamTransport, door: TeamDoor, signal: AbortSignal): Promise<void> {
  let heads: TeamHead[];
  try {
    heads = await from.heads(signal);
  } catch (e) {
    // L'ancienne place ne répond plus : c'est souvent la raison du changement.
    if (e instanceof TeamTransportError && e.reason === 'away') return;
    throw e;
  }
  heads.sort((a, b) => Number(b.scope === 'team') - Number(a.scope === 'team'));
  if (to instanceof ServerTransport && door.isAdmin()) {
    const there = new Map((await to.heads(signal)).map((h) => [`${h.deviceId} ${h.scope}`, h.seq]));
    for (const head of heads) await carryLots(from, to, head, there.get(`${head.deviceId} ${head.scope}`) ?? null, door.signKeyOf(head.deviceId), signal);
  }
  for (const scope of new Set(['team', ...heads.map((h) => h.scope)])) {
    for (const kind of TEAM_BLOB_KINDS) {
      const already = new Set((await to.listBlobs(scope, kind, signal)).map((b) => b.name));
      for (const { name } of await from.listBlobs(scope, kind, signal)) {
        const bytes = already.has(name) ? null : await from.getBlob({ scope, kind, name }, signal);
        if (bytes !== null) await to.putBlob({ scope, kind, name }, bytes, signal);
      }
    }
  }
}

async function carryLots(from: TeamTransport, to: ServerTransport, { scope, deviceId, first, seq }: TeamHead, last: number | null, signKey: string | null, signal: AbortSignal): Promise<void> {
  // Sans clé connue, le serveur ne pourrait rien contrôler. Un trou entre les deux places : l'auteur redéposera les siens.
  if (signKey === null || (last !== null && first > last + 1)) return;
  try {
    for (let next = Math.max(first, (last ?? 0) + 1); next <= seq; ) {
      const envelopes = await from.read({ scope, deviceId, from: next, to: seq }, signal);
      if (envelopes.length === 0) return;
      await to.bring(scope, signKey, next, envelopes, signal);
      next += envelopes.length;
    }
  } catch (e) {
    // Lots abîmés ou retirés entre-temps d'un seul ordinateur : les autres passent.
    if (!(e instanceof TeamTransportError) || e.reason === 'away') throw e;
  }
}
