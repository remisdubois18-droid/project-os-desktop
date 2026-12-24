/** Versions signées de lots contestés, que les ordinateurs se montrent les uns aux autres (`TeamBook.shareVersions`). */
import { z } from 'zod';
import { teamScopeKey, teamSealSchema, type TeamAct } from '../../../../core/contracts/team';
import type { TeamState } from '../../../../core/team/acts';
import type { WorkspaceSession } from '../../../workspace/session';
import { sealDigest, type ReadEnvelope } from '../keys/envelope';
import type { Chain } from './chain';

const TEAM = 'team';
export const VERSIONS_LIMITS = { most: 50 };
const VERSIONS_BYTES = 8 * 1024 * 1024;

/** Versions tenues ici de lots que d'autres citent autrement. Une de chaque personne qui les cite, à tour de rôle : la note n'en porte qu'un nombre borné. */
export function contested({ db, chain, state, memberOf }: { db: WorkspaceSession['db']; chain: Chain; state: TeamState | null; memberOf: (deviceId: string) => string | null | undefined }): ReadEnvelope['seal'][] {
  const cited = new Map<string, Map<string, () => string | null>>();
  for (const w of db.all<{ scope: string; deviceId: string; seq: number }>("SELECT scope, device_id AS deviceId, seq FROM team_ops WHERE state = 'waiting' AND reason = 'fork' ORDER BY rowid")) {
    const text = chain.seal(w.scope, w.deviceId, w.seq);
    if (text === null) continue;
    const { header } = JSON.parse(text) as ReadEnvelope['seal'];
    for (const [scope, heads] of [[w.scope, header.seen], [TEAM, header.teamSeen]] as const) {
      for (const [deviceId, { seq, sha256 }] of Object.entries(heads)) {
        const here = chain.digest(scope, deviceId, seq);
        // Déjà prouvé : rien de plus à en dire, et la place sert à un autre.
        if (here === null || here === sha256 || state?.isForkedAt(scope, { deviceId, seq })) continue;
        const by = memberOf(w.deviceId) ?? '';
        const theirs = cited.get(by) ?? new Map<string, () => string | null>();
        if (theirs.size < VERSIONS_LIMITS.most) theirs.set(`${scope} ${deviceId} ${seq}`, () => chain.seal(scope, deviceId, seq));
        cited.set(by, theirs);
      }
    }
  }
  const seals = new Map<string, ReadEnvelope['seal']>();
  const lists = [...cited.values()].map((theirs) => [...theirs]);
  for (let i = 0; i < VERSIONS_LIMITS.most; i++) {
    for (const list of lists) {
      const [at, read] = list[i] ?? [];
      const seal = at !== undefined && !seals.has(at) && seals.size < VERSIONS_LIMITS.most ? read!() : null;
      if (seal !== null) seals.set(at!, JSON.parse(seal) as ReadEnvelope['seal']);
    }
  }
  return [...seals.values()];
}
/** Preuve qu'un ordinateur a signé deux lots sous un même numéro, avec la version tenue ici ; vide : rien à prouver. */
export function proofWith(chain: Chain, second: ReadEnvelope['seal']): TeamAct[] {
  const { scope, deviceId, seq } = second.header;
  const at = teamScopeKey(scope);
  const here = chain.digest(at, deviceId, seq);
  const first = here === null || here === sealDigest(second) ? null : chain.seal(at, deviceId, seq);
  return first === null ? [] : [{ kind: 'device-forked', first: JSON.parse(first) as ReadEnvelope['seal'], second }];
}

/** Scellés d'une note de `shareVersions` ; vide : illisible, ou rien d'utile. */
export function sealsIn(note: Buffer | null): ReadEnvelope['seal'][] {
  if (note === null || note.byteLength > VERSIONS_BYTES) return [];
  try {
    return z.array(teamSealSchema).max(VERSIONS_LIMITS.most).parse(JSON.parse(note.toString('utf8')));
  } catch {
    return [];
  }
}
