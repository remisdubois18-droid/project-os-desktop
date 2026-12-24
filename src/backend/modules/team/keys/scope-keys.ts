/**
 * Clés des portées d'une équipe (D-533) : 32 octets au hasard, remis à chaque ordinateur sous une enveloppe que lui seul ouvre (X25519 éphémère,
 * HKDF-SHA-256, AES-256-GCM). Aucune clé de portée n'est écrite en clair : cet ordinateur les retrouve dans les actes `key-turn` reçus, avec sa clé
 * d'échange. L'identifiant d'une clé est tiré d'elle : une fausse clé remise sous un identifiant connu se voit.
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { teamKeyText, teamScopeKey, type TeamAct, type TeamDevice, type TeamScope } from '../../../../core/contracts/team';
import type { TeamActOp, TeamState } from '../../../../core/team/acts';
import { agree, drawPair } from './curves';
import { teamIdOfKey } from './envelope';
import type { DeviceIdentity } from './identity';

export type KeyTurn = Extract<TeamAct, { kind: 'key-turn' }>;
type Wrap = KeyTurn['for'][number];

const KEY_BYTES = 32;
const wrapKey = (shared: Uint8Array, text: Buffer): Buffer => Buffer.from(hkdfSync('sha256', shared, Buffer.alloc(0), text, KEY_BYTES));

export interface ScopeKey {
  keyId: string;
  key: Buffer;
}
export function drawScopeKey(): ScopeKey {
  const key = randomBytes(KEY_BYTES);
  return { keyId: teamIdOfKey(key), key };
}

/** Enferme une clé pour un ordinateur. `teamKeyText` porte l'équipe, la portée, la clé, le destinataire et la partie éphémère : rien ne se déplace. */
export function closeScopeKey({ keyId, key }: ScopeKey, at: { teamId: string; scope: TeamScope }, to: Pick<TeamDevice, 'id' | 'exchangeKey'>): Wrap {
  const ephemeral = drawPair('x25519');
  const text = Buffer.from(teamKeyText({ ...at, keyId, deviceId: to.id, ephemeral: ephemeral.publicKey }), 'utf8');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', wrapKey(agree(ephemeral, to.exchangeKey), text), iv);
  cipher.setAAD(text);
  const data = Buffer.concat([cipher.update(key), cipher.final()]);
  return { deviceId: to.id, ephemeral: ephemeral.publicKey, iv: iv.toString('base64'), data: data.toString('base64'), tag: cipher.getAuthTag().toString('base64') };
}

/** `null` : pour un autre ordinateur, une autre portée, abîmée, ou pas la clé annoncée. */
export function openScopeKey(identity: DeviceIdentity, scope: TeamScope, keyId: string, wrap: Wrap): Buffer | null {
  if (wrap.deviceId !== identity.deviceId) return null;
  try {
    const text = Buffer.from(teamKeyText({ teamId: identity.teamId, scope, keyId, deviceId: wrap.deviceId, ephemeral: wrap.ephemeral }), 'utf8');
    const decipher = createDecipheriv('aes-256-gcm', wrapKey(agree(identity.exchange, wrap.ephemeral), text), Buffer.from(wrap.iv, 'base64'), { authTagLength: 16 });
    decipher.setAAD(text);
    decipher.setAuthTag(Buffer.from(wrap.tag, 'base64'));
    const key = Buffer.concat([decipher.update(Buffer.from(wrap.data, 'base64')), decipher.final()]);
    return teamIdOfKey(key) === keyId ? key : null;
  } catch {
    return null;
  }
}

/** Les clés de portée que cet ordinateur sait ouvrir. En mémoire seulement. */
export class Keyring {
  private readonly keys = new Map<string, Map<string, Buffer>>();

  hold(scope: TeamScope, { keyId, key }: ScopeKey): void {
    const at = teamScopeKey(scope);
    this.keys.set(at, (this.keys.get(at) ?? new Map<string, Buffer>()).set(keyId, key));
  }
  get(scope: TeamScope, keyId: string): Buffer | null {
    return this.keys.get(teamScopeKey(scope))?.get(keyId) ?? null;
  }
  /** Prend les clés remises par ces actes, acceptés ou non : une clé juste relit ce qu'elle a fermé, quel que soit le sort de l'acte. */
  learn(identity: DeviceIdentity, acts: Iterable<TeamAct>): void {
    for (const act of acts) {
      if (act.kind !== 'key-turn' || this.get(act.scope, act.keyId)) continue;
      for (const wrap of act.for) {
        const key = openScopeKey(identity, act.scope, act.keyId, wrap);
        if (key) this.hold(act.scope, { keyId: act.keyId, key });
      }
    }
  }
  /** Clé qui ferme les prochains lots de cette portée ; `null` : aucune reçue, il faut attendre. */
  current(state: TeamState, scope: TeamScope): ScopeKey | null {
    const keyId = state.keyIdsOf(scope).at(-1);
    const key = keyId === undefined ? null : this.get(scope, keyId);
    return key ? { keyId: keyId!, key } : null;
  }
}

/** Toutes les portées de l'équipe : elle-même, ses administrateurs, chaque projet partagé et ses temps. */
export const scopesOf = (state: TeamState): TeamScope[] => [{ kind: 'team' }, { kind: 'admins' }, ...state.listProjects().flatMap((p): TeamScope[] => [p, { ...p, kind: 'time' }])];

export interface KeyDuty {
  state: TeamState;
  ops: readonly TeamActOp[];
  ring: Keyring;
  identity: DeviceIdentity;
  memberId: string;
}

/**
 * Remises et changements de clé que cet ordinateur doit faire, d'après l'état de l'équipe et non d'après le geste : un retrait reçu en même temps
 * qu'une remise se rattrape ainsi de lui-même.
 * - Une clé est à changer si elle manque, ou si un ordinateur qui n'a plus droit à la portée l'a reçue. Seul un administrateur ou un responsable la change.
 * - Toute clé tenue ici est à remettre aux ordinateurs qui ont droit à la portée et ne l'ont pas reçue, les anciennes comprises (relire l'historique).
 *
 * Ne compte comme remise que celle faite par cet ordinateur, un administrateur ou un responsable : un membre pourrait sinon priver un autre de la clé en
 * lui remettant une fausse. Les clés neuves entrent dans `ring` : à rappeler avec un `ring` neuf si le geste est annulé.
 */
export function dueKeyTurns({ state, ops, ring, identity, memberId }: KeyDuty): KeyTurn[] {
  const { teamId, deviceId } = identity;
  const me = state.listMembers().find((m) => m.id === memberId);
  if (!me || me.removed || state.listDevices().find((d) => d.device.id === deviceId)?.removed !== false) return [];
  const members = new Map(state.listDevices().map(({ device }) => [device.id, device.memberId]));
  const admins = new Set(state.listMembers().filter((m) => m.admin && !m.removed).map((m) => m.id));
  const turns = ops.flatMap((op) => {
    const refused = state.refusedActs.get(`${op.deviceId} ${op.seq}`) ?? [];
    return op.acts.flatMap((act, i) => (act.kind === 'key-turn' && !refused.includes(i) ? [{ act, by: op.deviceId }] : []));
  });

  return scopesOf(state).flatMap((scope) => {
    const owns = (id: string | undefined): boolean => id !== undefined && (admins.has(id) || ((scope.kind === 'project' || scope.kind === 'time') && state.accessOf({ ...scope, kind: 'project' }, id).kind === 'owner'));
    const readers = state.readersOf(scope);
    const allowed = new Set(readers.map((d) => d.id));
    const mine = turns.filter(({ act }) => teamScopeKey(act.scope) === teamScopeKey(scope));
    const given = (keyId: string, trusted: boolean) => new Set(mine.filter(({ act, by }) => act.keyId === keyId && (!trusted || by === deviceId || owns(members.get(by)))).flatMap(({ act }) => act.for.map((w) => w.deviceId)));
    const known = state.keyIdsOf(scope);
    const last = known.at(-1);
    const due: KeyTurn[] = [];
    const turn = (key: ScopeKey, to: readonly TeamDevice[]) => void (to.length > 0 && due.push({ kind: 'key-turn', scope, keyId: key.keyId, for: to.map((d) => closeScopeKey(key, { teamId, scope }, d)) }));

    if (allowed.has(deviceId)) {
      for (const keyId of known) {
        const key = ring.get(scope, keyId);
        const has = given(keyId, true);
        if (key) turn({ keyId, key }, readers.filter((d) => !has.has(d.id)));
      }
    }
    if (owns(memberId) && readers.length > 0 && (last === undefined || [...given(last, false)].some((id) => !allowed.has(id)))) {
      const next = drawScopeKey();
      if (allowed.has(deviceId)) ring.hold(scope, next);
      turn(next, readers);
    }
    return due;
  });
}
