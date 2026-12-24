/**
 * L'équipe change de sorte de place (D-541) : ce que l'ancienne a de plus est porté dans la nouvelle. Se rejoue sans dommage : ce qui est déjà arrivé
 * n'est pas repris. Les lots d'ici repartent d'eux-mêmes au passage suivant ; ceux des autres ne passent que vers un serveur, par un administrateur,
 * et le serveur contrôle la signature de leur auteur. `bringBack` remet ce que l'ancienne a perdu.
 */
import { PosError } from '../../../../core/contracts/errors';
import type { TeamCarried } from '../../../../core/contracts/api/team';
import { TEAM_BLOB_KINDS, TeamTransportError, type TeamHead, type TeamTransport } from '../../../../core/contracts/team';
import { isLotOf } from '../keys/envelope';
import { isOneDevice } from './folder/causes';
import { FolderTransport } from './folder/transport';
import type { InBase, TeamLedger } from './ledger';
import type { TeamDoor } from './server/door';
import { ServerTransport } from './server/transport';

/** `stays` : contenus qui ne valent qu'à l'ancienne place (`TeamLedger.localNames`). */
export async function carryTeam(teamId: string, from: TeamTransport, to: TeamTransport, door: TeamDoor, signal: AbortSignal, stays: ReadonlySet<string> = new Set()): Promise<TeamCarried> {
  let heads: TeamHead[];
  try {
    heads = await from.heads(signal);
  } catch (e) {
    // L'ancienne place ne répond plus : c'est souvent la raison du changement.
    if (e instanceof TeamTransportError && e.reason === 'away') return 'nothing';
    throw e;
  }
  // Le dossier d'un ordinateur qui ne se lit pas ne figure pas dans la liste : l'équipe d'ici sait jusqu'où il est allé.
  // Les derniers lots de celui-ci peuvent n'être pas encore partis : ils iront à la nouvelle place.
  const [team, me] = [door.access(), door.identity()?.deviceId];
  const isIn = (id: string): boolean => team?.devices.some((d) => d.id === id) ?? false;
  const reached = new Map(heads.filter((h) => h.scope === 'team').map((h) => [h.deviceId, h.seq]));
  let isWhole = Object.entries(team?.seen ?? {}).every(([id, seq]) => (id === me ? reached.has(id) : (reached.get(id) ?? 0) >= seq));
  heads.sort((a, b) => Number(b.scope === 'team') - Number(a.scope === 'team'));
  if (to instanceof ServerTransport && door.isAdmin()) {
    const there = new Map((await to.heads(signal)).map((h) => [`${h.deviceId} ${h.scope}`, h.seq]));
    for (const head of heads) isWhole = (await carryLots(teamId, from, to, head, there.get(`${head.deviceId} ${head.scope}`) ?? null, { signKey: door.signKeyOf(head.deviceId), isIn: isIn(head.deviceId) }, signal)) && isWhole;
  }
  // Une demande d'entrée se retrouve par son code ; seul un administrateur porte celles des autres.
  const kinds = TEAM_BLOB_KINDS.filter((kind) => kind !== 'join' || door.isAdmin());
  for (const scope of new Set(['team', ...heads.map((h) => h.scope)])) {
    for (const kind of kinds) {
      const already = new Set((await to.listBlobs(scope, kind, signal)).map((b) => b.name));
      const names = await unlessOneDevice(() => from.listBlobs(scope, kind, signal));
      if (names === null) isWhole = false;
      for (const { name } of names ?? []) {
        if (already.has(name) || stays.has(name)) continue;
        const bytes = await unlessOneDevice(() => from.getBlob({ scope, kind, name }, signal));
        if (bytes === null) isWhole = false;
        else await to.putBlob({ scope, kind, name }, bytes, signal);
      }
    }
  }
  return isWhole ? 'whole' : 'partly';
}

/** Ce qui ne touche que le dossier d'un ordinateur n'arrête pas les autres ; `null` : resté en arrière. */
async function unlessOneDevice<T>(work: () => Promise<T>): Promise<T | null> {
  try {
    return await work();
  } catch (e) {
    if (isOneDevice(e)) return null;
    throw e;
  }
}

/** Vrai : rien n'est resté en arrière. */
async function carryLots(teamId: string, from: TeamTransport, to: ServerTransport, { scope, deviceId, first, seq }: TeamHead, last: number | null, { signKey, isIn }: { signKey: string | null; isIn: boolean }, signal: AbortSignal): Promise<boolean> {
  // Sans clé connue, le serveur ne pourrait rien contrôler.
  if (signKey === null) return last !== null && last >= seq;
  // Un trou entre les deux places : l'auteur redéposera les siens, s'il est encore de l'équipe.
  if (last !== null && first > last + 1) return isIn;
  try {
    for (let next = Math.max(first, (last ?? 0) + 1); next <= seq; ) {
      const envelopes = await from.read({ scope, deviceId, from: next, to: seq }, signal);
      if (envelopes.length === 0) return false;
      // Qui écrit dans le dossier peut y glisser un faux : ce qui le précède passe, et rien après.
      const wrong = envelopes.findIndex((bytes, i) => !isLotOf(bytes, { teamId, deviceId, scope, seq: next + i, signKey }));
      const sound = wrong < 0 ? envelopes : envelopes.slice(0, wrong);
      if (sound.length > 0) await to.bring(scope, signKey, next, sound, signal);
      if (wrong >= 0) return false;
      next += envelopes.length;
    }
    return true;
  } catch (e) {
    if (!isOneSuite(e)) throw e;
    return false;
  }
}
/** Lots abîmés, mal formés ou retirés entre-temps d'un seul ordinateur : les autres passent. */
const isOneSuite = (e: unknown): boolean => (e instanceof TeamTransportError ? e.reason !== 'away' || isOneDevice(e) : PosError.is(e) && e.code === 'VALIDATION');

/**
 * Place perdue ou vidée (D-546) : chacun y redépose ses lots. Ceux d'un ordinateur parti de l'équipe, ou pas encore revenu à cette place, y sont remis par
 * un autre qui les a reçus, tels que leur auteur les a signés ; vers un serveur, par celui d'un administrateur. Le reste du temps, rien ne manque.
 */
export async function bringBack(ledger: TeamLedger, transport: TeamTransport, heads: readonly TeamHead[], door: TeamDoor | undefined, signal: AbortSignal, local: InBase): Promise<void> {
  if (!(transport instanceof FolderTransport || (transport instanceof ServerTransport && door?.isAdmin()))) return;
  const missing = await local(() => ledger.missing?.(heads) ?? []);
  if (missing.length === 0) return;
  const here = new Set((await transport.signs(signal)).map((s) => s.deviceId));
  for (const lots of missing.filter((m) => m.isGone || !here.has(m.deviceId))) {
    try {
      for (let { from } = lots; ; ) {
        const envelopes = await local(() => ledger.resend!({ ...lots, from }));
        if (envelopes.length === 0) break;
        await transport.bring(lots.scope, lots.signKey, from, envelopes, signal);
        from += envelopes.length;
      }
    } catch (e) {
      if (!isOneSuite(e)) throw e;
    }
  }
}
