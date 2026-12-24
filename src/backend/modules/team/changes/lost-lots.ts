/** Lots des autres que la place de l'équipe a perdus, et que cet ordinateur peut remettre à la place de leur auteur (D-546). */
import { TeamTransportError, type TeamHead, type TeamTransport } from '../../../../core/contracts/team';
import type { TeamActOp, TeamState } from '../../../../core/team/acts';
import { isDeviceCard, readEnvelope } from '../keys/envelope';
import type { MissingLots } from '../transport/ledger';
import type { Chain } from './chain';

export function lostLots(p: { heads: readonly TeamHead[]; state: TeamState; ops: readonly TeamActOp[]; chain: Chain; scopes: readonly string[]; teamId: string; own: string; isMine: (deviceId: string) => boolean }): MissingLots[] {
  const there = new Map(p.heads.map((h) => [`${h.scope} ${h.deviceId}`, h]));
  const devices = new Map(p.state.listDevices().map((d) => [d.device.id, d]));
  // Entré, puis sorti sans laisser de trace par un geste croisé : ses lots ne comptent plus, mais d'autres les citent, et un nouvel arrivant les attendrait.
  const dropped = new Map(p.ops.flatMap((op) => op.acts).flatMap((act) => (act.kind === 'device-add' && !devices.has(act.device.id) && isDeviceCard(p.teamId, act.device) ? [[act.device.id, act.device.signKey] as const] : [])));
  return p.scopes.flatMap((scope) =>
    Object.entries(p.chain.heads(scope)).flatMap(([deviceId, { seq }]) => {
      const known = devices.get(deviceId);
      const head = there.get(`${scope} ${deviceId}`);
      const signKey = known?.device.signKey ?? dropped.get(deviceId);
      if (signKey === undefined || deviceId === p.own || (head?.seq ?? 0) >= seq) return [];
      // Une autre version de cet ordinateur : la suite d'ici ne s'y raccorde pas.
      if (head && p.chain.digest(scope, deviceId, head.seq) !== head.sha256) return [];
      return [{ scope, deviceId, signKey, from: (head?.seq ?? 0) + 1, isGone: known === undefined || known.removed || p.isMine(deviceId) }];
    }));
}

/** Dernier lot d'ici que le transport a tel quel, et ceux qui suivent chez lui. */
export async function firstDifference(head: TeamHead, transport: TeamTransport, signal: AbortSignal, ownDigest: (seq: number) => Promise<string | null>): Promise<{ kept: number; rest: Uint8Array[] }> {
  const { scope, deviceId, seq } = head;
  let kept = head.first - 1;
  const rest: Uint8Array[] = [];
  for (let from = head.first; from <= seq; ) {
    const lots = await transport.read({ scope, deviceId, from, to: seq }, signal);
    if (lots.length === 0) throw new TeamTransportError('damaged', 'Le dossier de l’équipe ne rend pas tous les envois de cet ordinateur.', from - 1);
    for (const [i, bytes] of lots.entries()) {
      const same = rest.length === 0 && (await ownDigest(from + i)) === readEnvelope(bytes)?.sha256;
      if (same) kept = from + i;
      else rest.push(bytes);
    }
    from += lots.length;
  }
  return { kept, rest };
}
