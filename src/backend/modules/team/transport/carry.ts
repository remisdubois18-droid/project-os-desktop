/**
 * L'équipe change de sorte de place (D-541) : ce que l'ancienne a de plus est porté dans la nouvelle. Se rejoue sans dommage : ce qui est déjà arrivé
 * n'est pas repris. Les lots d'ici repartent d'eux-mêmes au passage suivant ; ceux des autres ne passent que vers un serveur, par un administrateur,
 * et le serveur contrôle la signature de leur auteur.
 */
import { PosError } from '../../../../core/contracts/errors';
import type { TeamCarried } from '../../../../core/contracts/api/team';
import { TEAM_BLOB_KINDS, TeamTransportError, type TeamHead, type TeamTransport } from '../../../../core/contracts/team';
import { isSignedBy, readEnvelope } from '../keys/envelope';
import type { TeamDoor } from './server/door';
import { ServerTransport } from './server/transport';

export async function carryTeam(from: TeamTransport, to: TeamTransport, door: TeamDoor, signal: AbortSignal): Promise<TeamCarried> {
  let heads: TeamHead[];
  try {
    heads = await from.heads(signal);
  } catch (e) {
    // L'ancienne place ne répond plus : c'est souvent la raison du changement.
    if (e instanceof TeamTransportError && e.reason === 'away') return 'nothing';
    throw e;
  }
  let isWhole = true;
  heads.sort((a, b) => Number(b.scope === 'team') - Number(a.scope === 'team'));
  if (to instanceof ServerTransport && door.isAdmin()) {
    const there = new Map((await to.heads(signal)).map((h) => [`${h.deviceId} ${h.scope}`, h.seq]));
    for (const head of heads) isWhole = (await carryLots(from, to, head, there.get(`${head.deviceId} ${head.scope}`) ?? null, door.signKeyOf(head.deviceId), signal)) && isWhole;
  }
  // Une demande d'entrée se retrouve par son code ; seul un administrateur porte celles des autres.
  const kinds = TEAM_BLOB_KINDS.filter((kind) => kind !== 'join' || door.isAdmin());
  for (const scope of new Set(['team', ...heads.map((h) => h.scope)])) {
    for (const kind of kinds) {
      const already = new Set((await to.listBlobs(scope, kind, signal)).map((b) => b.name));
      for (const { name } of await from.listBlobs(scope, kind, signal)) {
        const bytes = already.has(name) ? null : await from.getBlob({ scope, kind, name }, signal);
        if (bytes !== null) await to.putBlob({ scope, kind, name }, bytes, signal);
      }
    }
  }
  return isWhole ? 'whole' : 'partly';
}

/** Vrai : rien n'est resté en arrière. */
async function carryLots(from: TeamTransport, to: ServerTransport, { scope, deviceId, first, seq }: TeamHead, last: number | null, signKey: string | null, signal: AbortSignal): Promise<boolean> {
  // Sans clé connue, le serveur ne pourrait rien contrôler. Un trou entre les deux places : l'auteur redéposera les siens.
  if (signKey === null || (last !== null && first > last + 1)) return true;
  try {
    for (let next = Math.max(first, (last ?? 0) + 1); next <= seq; ) {
      const envelopes = await from.read({ scope, deviceId, from: next, to: seq }, signal);
      if (envelopes.length === 0) return false;
      // Qui écrit dans le dossier peut y glisser un faux : ce qui le précède passe, et rien après.
      const wrong = envelopes.findIndex((bytes) => {
        const read = readEnvelope(bytes);
        return !read || !isSignedBy(read.seal, signKey);
      });
      const sound = wrong < 0 ? envelopes : envelopes.slice(0, wrong);
      if (sound.length > 0) await to.bring(scope, signKey, next, sound, signal);
      if (wrong >= 0) return false;
      next += envelopes.length;
    }
    return true;
  } catch (e) {
    // Lots abîmés, mal formés ou retirés entre-temps d'un seul ordinateur : les autres passent.
    if (e instanceof TeamTransportError ? e.reason === 'away' : !PosError.is(e) || e.code !== 'VALIDATION') throw e;
    return false;
  }
}
