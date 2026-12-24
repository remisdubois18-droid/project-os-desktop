/**
 * Clés des portées d'une équipe (D-533) : 32 octets au hasard, remis à chaque ordinateur sous une enveloppe que lui seul ouvre (X25519 éphémère,
 * HKDF-SHA-256, AES-256-GCM). Aucune clé de portée n'est écrite en clair : cet ordinateur les retrouve dans les actes `key-turn` reçus, avec sa clé
 * d'échange. L'identifiant d'une clé est tiré d'elle : une fausse clé remise sous un identifiant connu se voit.
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { TEAM_LIMITS, teamKeyText, teamScopeKey, type TeamAct, type TeamDevice, type TeamScope } from '../../../../core/contracts/team';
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

  /** `tried` : remises déjà essayées, justes ou non. Un trousseau neuf ne les rouvre pas toutes. */
  constructor(private readonly tried = new Map<string, Buffer | null>()) {}

  get size(): number {
    return [...this.keys.values()].reduce((n, keys) => n + keys.size, 0);
  }
  hold(scope: TeamScope, { keyId, key }: ScopeKey): void {
    const at = teamScopeKey(scope);
    this.keys.set(at, (this.keys.get(at) ?? new Map<string, Buffer>()).set(keyId, key));
  }
  keysOf(scope: TeamScope): Buffer[] {
    return [...(this.keys.get(teamScopeKey(scope))?.values() ?? [])];
  }
  get(scope: TeamScope, keyId: string): Buffer | null {
    return this.keys.get(teamScopeKey(scope))?.get(keyId) ?? null;
  }
  /** Prend les clés remises par ces actes, acceptés ou non : une clé juste relit ce qu'elle a fermé, quel que soit le sort de l'acte. */
  learn(identity: DeviceIdentity, acts: Iterable<TeamAct>): void {
    for (const act of acts) {
      if (act.kind !== 'key-turn' || this.get(act.scope, act.keyId)) continue;
      // Une seule remise par ordinateur : un acte qui en compte des centaines pour le même ne ferait que ralentir.
      const wrap = act.for.find((w) => w.deviceId === identity.deviceId);
      if (!wrap) continue;
      const at = [identity.deviceId, teamScopeKey(act.scope), act.keyId, wrap.ephemeral, wrap.iv, wrap.data, wrap.tag].join(' ');
      let key = this.tried.get(at);
      if (key === undefined) this.tried.set(at, (key = openScopeKey(identity, act.scope, act.keyId, wrap)));
      if (key) this.hold(act.scope, { keyId: act.keyId, key });
    }
  }
  /** Clé qui ferme les prochains lots de cette portée ; `null` : à changer, ou pas encore reçue ici. Il faut attendre. */
  current(state: TeamState, scope: TeamScope): ScopeKey | null {
    const keyId = state.usableKeyId(scope);
    const key = keyId === null ? null : this.get(scope, keyId);
    return keyId !== null && key ? { keyId, key } : null;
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
  /** Clés qui ont fermé les lots reçus d'une portée. */
  closers(scope: TeamScope): readonly string[];
  /** Actes reçus, pas encore jugés, et leur auteur. */
  pending(): readonly PendingAct[];
}

export interface PendingAct {
  by: string;
  act: TeamAct;
  /** Lu ici pour la première fois à cet instant (`performance.now`). */
  since?: number;
}

/** Au-delà, la clé qu'un responsable a tirée dans un lot qui attend toujours se transmet, sauf à ceux qu'il écarte peut-être. */
export const KEY_TIMES = { drawnMs: 3_600_000 };

/**
 * Remises et changements de clé que cet ordinateur doit faire, d'après l'état de l'équipe et non d'après le geste : un retrait reçu en même temps
 * qu'une remise se rattrape ainsi de lui-même.
 * - Une clé neuve est à tirer si aucune n'est employable (`usableKeyId`), ou si celle en service, remise ici, est fausse. Seul la tire un administrateur ou
 *   un responsable qui lit la portée : qui tire une clé la connaît.
 * - Toute clé tenue ici est à remettre aux ordinateurs qui ont droit à la portée et ne l'ont pas reçue, les anciennes comprises (relire l'historique).
 * - Qui remet une clé sans la tirer ne se nomme pas : elle ne se met pas en service pour autant (`TeamState`).
 * - De même pour une clé que l'équipe ne reconnaît pas, si elle a fermé un lot lu ici (`closers`) : ce lot, cité par les suivants, arrêterait sinon ceux à
 *   qui son auteur ne l'a pas remise. L'acte est refusé, mais la clé s'apprend quand même (`Keyring.learn`). Un simple membre ne la remet qu'à ceux qui
 *   peuvent en tirer une, et qui la remettront aux autres. Personne ne la remet tant qu'un administrateur ou un responsable l'a peut-être tirée dans un lot
 *   qui attend : ce lot écarte peut-être quelqu'un. Après `KEY_TIMES.drawnMs`, celle d'un simple responsable part, sauf vers ceux qu'un acte en attente vise :
 *   il arrêterait sinon le projet en ne la remettant qu'à quelques-uns.
 * - Chaque portée à son tour, la clé en service d'abord : qui tire des milliers de clés dans son projet ne retarde pas les autres.
 *
 * Ne compte comme remise que celle faite par cet ordinateur, un administrateur ou un responsable : un membre pourrait sinon priver un autre de la clé en
 * lui remettant une fausse. Un administrateur, et la personne qui a partagé le projet, ne se fient qu'à leurs propres remises et à celles des administrateurs : ils
 * refont donc celles des autres responsables. Les clés neuves entrent dans `ring` : à rappeler avec un `ring` neuf si le geste est annulé.
 */
export function* dueKeyTurns({ state, ops, ring, identity, memberId, closers, pending }: KeyDuty): Generator<KeyTurn> {
  const { teamId, deviceId } = identity;
  const me = state.listMembers().find((m) => m.id === memberId);
  if (!me || me.removed || state.listDevices().find((d) => d.device.id === deviceId)?.removed !== false) return;
  const members = new Map(state.listDevices().map(({ device }) => [device.id, device.memberId]));
  const admins = new Set(state.listMembers().filter((m) => m.admin && !m.removed).map((m) => m.id));
  const turns = ops.flatMap((op) => {
    const refused = state.refusedActs.get(`${op.deviceId} ${op.seq}`) ?? [];
    return op.acts.flatMap((act, i) => (act.kind === 'key-turn' && (!refused.includes(i) || !state.keyIdsOf(act.scope).includes(act.keyId)) ? [{ act, by: op.deviceId }] : []));
  });

  const turnsOf = new Map<string, typeof turns>();
  for (const t of turns) {
    const at = teamScopeKey(t.act.scope);
    const there = turnsOf.get(at);
    if (there) there.push(t);
    else turnsOf.set(at, [t]);
  }
  const waiting = pending();
  function* turn(scope: TeamScope, key: ScopeKey, to: readonly TeamDevice[]): Generator<KeyTurn> {
    for (let i = 0; i < to.length; i += TEAM_LIMITS.devices) yield { kind: 'key-turn', scope, keyId: key.keyId, for: to.slice(i, i + TEAM_LIMITS.devices).map((d) => closeScopeKey(key, { teamId, scope }, d)) };
  }

  const duties = scopesOf(state).flatMap((scope) => {
    const readers = state.readersOf(scope);
    if (!readers.some((d) => d.id === deviceId)) return [];
    const at = teamScopeKey(scope);
    const owners = new Map<string, boolean>();
    const owns = (id: string | undefined): boolean => {
      if (id === undefined) return false;
      const known = owners.get(id) ?? (admins.has(id) || ((scope.kind === 'project' || scope.kind === 'time') && state.accessOf({ ...scope, kind: 'project' }, id).kind === 'owner'));
      owners.set(id, known);
      return known;
    };
    const refersTo = admins.has(memberId) || ('by' in scope && members.get(scope.by) === memberId) ? (id: string | undefined) => id === memberId || (id !== undefined && admins.has(id)) : owns;
    const given = new Map<string, Set<string>>();
    for (const { act, by } of turnsOf.get(at) ?? []) {
      if (by !== deviceId && !refersTo(members.get(by))) continue;
      const has = given.get(act.keyId) ?? new Set<string>();
      for (const w of act.for) has.add(w.deviceId);
      given.set(act.keyId, has);
    }
    return [{ scope, at, readers, owns, given, known: new Set(state.keyIdsOf(scope)) }];
  });
  type Duty = (typeof duties)[number];
  const hand = function* ({ scope, readers, given }: Duty, keyId: string, may: (d: TeamDevice) => boolean): Generator<KeyTurn> {
    const key = ring.get(scope, keyId);
    if (key) yield* turn(scope, { keyId, key }, readers.filter((d) => d.id !== deviceId && !given.get(keyId)?.has(d.id) && may(d)));
  };

  // L'appelant s'arrête quand son lot est plein : les clés neuves partent d'abord, celles que l'équipe ne reconnaît pas en dernier.
  for (const { scope, readers, owns } of duties) {
    const usable = state.usableKeyId(scope);
    const isFalse = usable !== null && state.isHeldBy(scope, usable, deviceId) && !ring.get(scope, usable);
    if (!owns(memberId) || (usable !== null && !isFalse)) continue;
    const next = drawScopeKey();
    ring.hold(scope, next);
    // Lui d'abord : c'est à cela qu'une clé neuve se reconnaît.
    yield* turn(scope, next, [...readers].sort((a, b) => Number(b.id === deviceId) - Number(a.id === deviceId)));
  }
  yield* inTurn(duties.map(function* (duty) {
    const usable = state.usableKeyId(duty.scope);
    for (const keyId of new Set([...(usable === null ? [] : [usable]), ...[...duty.known].reverse()])) yield* hand(duty, keyId, () => true);
  }));
  yield* inTurn(duties.map(function* (duty) {
    const { scope, at, owns, known } = duty;
    const drawn = new Map<string, { since: number; admin: boolean }>();
    for (const { by, act, since = Infinity } of waiting) {
      if (act.kind !== 'key-turn' || teamScopeKey(act.scope) !== at || !owns(members.get(by))) continue;
      const before = drawn.get(act.keyId);
      drawn.set(act.keyId, { since: Math.min(since, before?.since ?? Infinity), admin: before?.admin === true || admins.has(members.get(by)!) });
    }
    const aimed = waiting.filter(({ by, act }) => owns(members.get(by)) || (act.kind === 'device-remove' && members.get(by) === members.get(act.deviceId))).map((p) => p.act);
    for (const keyId of closers(scope)) {
      const draw = drawn.get(keyId);
      if (known.has(keyId) || (draw && (draw.admin || !(performance.now() - draw.since >= KEY_TIMES.drawnMs)))) continue;
      yield* hand(duty, keyId, (d) => (owns(memberId) || owns(d.memberId)) && !(draw && aimed.some((act) => mayExclude(act, scope, d))));
    }
  }));
}

/** Cet acte ôte peut-être la lecture de cette portée à cet ordinateur. */
function mayExclude(act: TeamAct, scope: TeamScope, { id, memberId }: TeamDevice): boolean {
  const project = 'id' in scope ? scope.id : null;
  switch (act.kind) {
    case 'member-remove':
    case 'member-admin':
      return act.memberId === memberId;
    case 'device-remove':
      return act.deviceId === id;
    case 'device-forked':
      return act.first.header.deviceId === id;
    case 'access-set':
      return act.project.id === project && act.memberId === memberId;
    case 'project-unshare':
      return act.project.id === project;
    case 'profile-set':
    case 'profile-remove':
      return true;
    default:
      return false;
  }
}

/** Un de chacun, à tour de rôle, jusqu'au bout. */
function* inTurn<T>(lists: readonly Generator<T>[]): Generator<T> {
  for (let left = lists; left.length > 0; ) {
    const more: Generator<T>[] = [];
    for (const list of left) {
      const next = list.next();
      if (next.done) continue;
      yield next.value;
      more.push(list);
    }
    left = more;
  }
}
