/** D-533 : enveloppe signée d'un lot, clés des portées, remises et changements dus. Vraies clés, aucun réseau. */
import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { deviceCard, isDeviceCard, isSignedBy, openOp, readEnvelope, sealOp, teamIdOfKey, teamProofs } from '../../src/backend/modules/team/keys/envelope';
import { drawIdentity, type DeviceIdentity } from '../../src/backend/modules/team/keys/identity';
import { closeScopeKey, drawScopeKey, dueKeyTurns, KEY_TIMES, Keyring, openScopeKey, type KeyTurn, type PendingAct, type ScopeKey } from '../../src/backend/modules/team/keys/scope-keys';
import { TEAM_ENVELOPE_FORMAT, TEAM_ENVELOPE_VERSION, type TeamAct, type TeamHeader, type TeamOp, type TeamProjectScope, type TeamScope, type TeamSeal } from '../../src/core/contracts/team';
import { canonicalJson } from '../../src/core/domain/canonical';
import { newId } from '../../src/core/domain/ids';
import { TeamState, type TeamActOp } from '../../src/core/team/acts';

const TEAM = newId();
const ROOT = 'a'.repeat(64);
const draw = (): DeviceIdentity => drawIdentity(new MemorySecretStore(), TEAM);
const team: TeamScope = { kind: 'team' };

const headerOf = (me: DeviceIdentity, keyId: string, extra: Partial<TeamHeader> = {}): TeamHeader => ({
  format: TEAM_ENVELOPE_FORMAT, version: TEAM_ENVELOPE_VERSION, teamId: TEAM, scope: team, deviceId: me.deviceId, seq: 1, previous: null,
  stamp: `000000000000001:0000:${me.deviceId}`, seen: {}, teamSeen: {}, keyId, ...extra,
});
const opOf = (acts: TeamAct[] = []): TeamOp => ({ id: newId(), gestureId: newId(), memberId: newId(), method: 'essai', at: '2026-12-24T08:00:00.000Z', schema: 'b'.repeat(64), part: { n: 1, of: 1 }, rows: [], files: [], acts });

describe('enveloppe', () => {
  const me = draw();
  const { keyId, key } = drawScopeKey();
  const op = opOf();
  const sealed = sealOp(me, headerOf(me, keyId), op, key);

  it('se relit, se vérifie et s’ouvre', () => {
    const read = readEnvelope(sealed.bytes)!;
    expect(read.sha256).toBe(sealed.sha256);
    expect(isSignedBy(read.seal, me.signing.publicKey)).toBe(true);
    expect(openOp(read.envelope, key)).toEqual(op);
  });
  it('refuse une autre clé, un en-tête changé et une autre signature', () => {
    const { envelope } = readEnvelope(sealed.bytes)!;
    expect(openOp(envelope, drawScopeKey().key)).toBeNull();
    const moved = { ...envelope, header: { ...envelope.header, keyId: newId() } };
    expect(openOp(moved, key)).toBeNull();
    expect(isSignedBy(readEnvelope(Buffer.from(canonicalJson(moved)))!.seal, me.signing.publicKey)).toBe(false);
    expect(isSignedBy(sealed.seal, draw().signing.publicKey)).toBe(false);
  });
  it('n’admet qu’une seule écriture des mêmes octets', () => {
    const { envelope } = sealed;
    expect(readEnvelope(Buffer.from(JSON.stringify(envelope, null, 1)))).toBeNull();
    expect(readEnvelope(Buffer.concat([sealed.bytes, Buffer.from('\n')]))).toBeNull();
    expect(readEnvelope(Buffer.from('{}'))).toBeNull();
    expect(readEnvelope(Buffer.from([0xff, 0xfe]))).toBeNull();
  });
  it('ne ferme pas un lot au nom d’un autre ordinateur', () => {
    expect(() => sealOp(draw(), headerOf(me, keyId), op, key)).toThrow(/autre ordinateur/);
  });
});

describe('fiche d’un ordinateur', () => {
  it('n’est juste que pour son équipe, son membre et sa clé', () => {
    const [me, other] = [draw(), draw()];
    const card = deviceCard(me, newId(), 'Portable');
    expect(isDeviceCard(TEAM, card)).toBe(true);
    expect(isDeviceCard(newId(), card)).toBe(false);
    expect(isDeviceCard(TEAM, { ...card, memberId: newId() })).toBe(false);
    expect(isDeviceCard(TEAM, { ...card, exchangeKey: other.exchange.publicKey })).toBe(false);
    expect(isDeviceCard(TEAM, { ...card, signKey: other.signing.publicKey })).toBe(false);
  });
  it('preuve d’un double : signée par l’ordinateur cité, sinon rien', () => {
    const [me, other] = [draw(), draw()];
    const { keyId, key } = drawScopeKey();
    const seal = (by: DeviceIdentity): TeamSeal => sealOp(by, headerOf(by, keyId), opOf(), key).seal;
    const proofs = teamProofs(TEAM, (id) => (id === me.deviceId ? me.signing.publicKey : null));
    expect(proofs.seals(seal(me), seal(me))).toBe(true);
    expect(proofs.seals(seal(me), seal(other))).toBe(false);
    expect(proofs.seals(seal(me), { ...seal(other), header: seal(me).header })).toBe(false);
  });
});

describe('clé remise à un ordinateur', () => {
  const [me, other] = [draw(), draw()];
  const card = deviceCard(me, newId(), 'Portable');
  const drawn = drawScopeKey();
  const wrap = closeScopeKey(drawn, { teamId: TEAM, scope: team }, card);

  it('ne s’ouvre que chez lui, pour cette portée et cette clé', () => {
    expect(openScopeKey(me, team, drawn.keyId, wrap)?.equals(drawn.key)).toBe(true);
    expect(openScopeKey(other, team, drawn.keyId, wrap)).toBeNull();
    expect(openScopeKey(other, team, drawn.keyId, { ...wrap, deviceId: other.deviceId })).toBeNull();
    expect(openScopeKey(me, { kind: 'admins' }, drawn.keyId, wrap)).toBeNull();
    expect(openScopeKey(me, team, newId(), wrap)).toBeNull();
    expect(openScopeKey(me, team, drawn.keyId, { ...wrap, tag: randomBytes(16).toString('base64') })).toBeNull();
  });
  it('une autre clé annoncée sous le même identifiant se voit', () => {
    const fake = closeScopeKey({ keyId: drawn.keyId, key: randomBytes(32) }, { teamId: TEAM, scope: team }, card);
    expect(openScopeKey(me, team, drawn.keyId, fake)).toBeNull();
    expect(teamIdOfKey(drawn.key)).toBe(drawn.keyId);
  });
});

/** Une équipe à vraies clés, où tous reçoivent tout. */
class Crew {
  readonly ops: TeamActOp[] = [];
  readonly people = new Map<string, { memberId: string; identity: DeviceIdentity }>();
  private clock = 100;
  constructor() {
    const ana = this.add('ana');
    this.write('ana', [{ kind: 'open', name: 'Équipe', member: { id: ana.memberId, name: 'ana', personId: null, admin: true }, device: this.card('ana') }], ROOT);
    this.settle('ana');
  }
  add(name: string, memberId = newId()) {
    const person = { memberId, identity: draw() };
    this.people.set(name, person);
    return person;
  }
  card = (name: string) => deviceCard(this.people.get(name)!.identity, this.people.get(name)!.memberId, name);
  id = (name: string) => this.people.get(name)!.memberId;
  device = (name: string) => this.people.get(name)!.identity.deviceId;
  write(name: string, acts: TeamAct[], sha256?: string): void {
    const deviceId = this.device(name);
    const seq = this.ops.filter((o) => o.deviceId === deviceId).length + 1;
    const seen = Object.fromEntries([...new Set(this.ops.map((o) => o.deviceId))].filter((d) => d !== deviceId).map((d) => [d, this.ops.filter((o) => o.deviceId === d).length] as const).map(([d, n]) => [d, { seq: n, sha256: this.ops.filter((o) => o.deviceId === d)[n - 1]!.sha256 }]));
    this.ops.push({ deviceId, seq, sha256: sha256 ?? `${deviceId}-${seq}`, stamp: String((this.clock += 1)).padStart(6, '0'), seen, acts });
  }
  state = () => new TeamState(this.ops, { teamId: TEAM, root: ROOT }, teamProofs(TEAM, () => null));
  ring(name: string): Keyring {
    const ring = new Keyring();
    ring.learn(this.people.get(name)!.identity, this.ops.flatMap((o) => o.acts));
    return ring;
  }
  due(name: string): KeyTurn[] {
    const { identity, memberId } = this.people.get(name)!;
    return [...dueKeyTurns({ state: this.state(), ops: this.ops, ring: this.ring(name), identity, memberId, closers: () => [], pending: () => [] })];
  }
  settle(name: string): KeyTurn[] {
    const due = this.due(name);
    if (due.length > 0) this.write(name, due);
    return due;
  }
  join(name: string, admin = false): this {
    const { memberId } = this.add(name);
    this.write('ana', [{ kind: 'member-add', member: { id: memberId, name, personId: null, admin } }, { kind: 'device-add', device: this.card(name) }]);
    this.settle('ana');
    return this;
  }
  current = (name: string, scope: TeamScope) => this.ring(name).current(this.state(), scope)?.keyId ?? null;
}

describe('remises et changements dus', () => {
  it('l’ouverture crée les clés de l’équipe et des administrateurs, une fois', () => {
    const crew = new Crew();
    expect(crew.current('ana', team)).not.toBeNull();
    expect(crew.current('ana', { kind: 'admins' })).not.toBeNull();
    expect(crew.due('ana')).toEqual([]);
  });
  it('un nouveau membre reçoit la clé de l’équipe, pas celle des administrateurs', () => {
    const crew = new Crew().join('bo');
    expect(crew.current('bo', team)).toBe(crew.current('ana', team));
    expect(crew.current('bo', { kind: 'admins' })).toBeNull();
    expect(crew.state().keyIdsOf(team)).toHaveLength(1);
    expect(crew.due('bo')).toEqual([]);
  });
  it('après un retrait, la clé change, et la personne retirée ne reçoit pas la neuve', () => {
    const crew = new Crew().join('bo').join('cy');
    const before = crew.current('bo', team);
    crew.write('ana', [{ kind: 'member-remove', memberId: crew.id('bo'), cut: {} }]);
    expect(crew.due('cy')).toEqual([]);
    expect(crew.settle('ana').map((a) => a.scope.kind)).toEqual(['team']);
    expect(crew.current('ana', team)).not.toBe(before);
    expect(crew.current('cy', team)).toBe(crew.current('ana', team));
    expect(crew.current('bo', team)).toBeNull();
    expect(crew.ring('bo').get(team, before!)).not.toBeNull();
    expect(crew.due('ana')).toEqual([]);
  });
  it('un administrateur redevenu membre perd la clé des administrateurs, et garde celle de l’équipe', () => {
    const crew = new Crew().join('bo', true);
    const [shared, reserved] = [crew.current('bo', team), crew.current('bo', { kind: 'admins' })];
    expect(reserved).toBe(crew.current('ana', { kind: 'admins' }));
    crew.write('ana', [{ kind: 'member-admin', memberId: crew.id('bo'), admin: false, cut: {} }]);
    expect(crew.settle('ana').map((a) => a.scope.kind)).toEqual(['admins']);
    expect(crew.current('ana', { kind: 'admins' })).not.toBe(reserved);
    expect(crew.current('bo', team)).toBe(shared);
  });
  it('un second ordinateur reçoit aussi les anciennes clés, depuis le premier', () => {
    const crew = new Crew().join('bo').join('cy');
    crew.write('ana', [{ kind: 'member-remove', memberId: crew.id('cy'), cut: {} }]);
    crew.settle('ana');
    crew.add('bo2', crew.id('bo'));
    crew.write('bo', [{ kind: 'device-add', device: crew.card('bo2') }]);
    crew.settle('bo');
    const known = crew.state().keyIdsOf(team);
    expect(known).toHaveLength(2);
    expect(known.map((id) => crew.ring('bo2').get(team, id) !== null)).toEqual([true, true]);
  });
  it('un membre qui remet une fausse clé ne prive personne : un administrateur la remet', () => {
    const crew = new Crew().join('bo');
    crew.add('ana2', crew.id('ana'));
    crew.write('ana', [{ kind: 'device-add', device: crew.card('ana2') }]);
    const keyId = crew.current('ana', team)!;
    crew.write('bo', [{ kind: 'key-turn', scope: team, keyId, for: [closeScopeKey({ keyId, key: randomBytes(32) }, { teamId: TEAM, scope: team }, crew.card('ana2'))] }]);
    expect(crew.state().refusedActs.size).toBe(0);
    expect(crew.current('ana2', team)).toBeNull();
    crew.settle('ana');
    expect(crew.current('ana2', team)).toBe(keyId);
  });
  it('un projet partagé a ses clés, tenues par son responsable ; l’accès retiré les fait changer', () => {
    const crew = new Crew().join('bo').join('cy');
    const project: TeamProjectScope = { kind: 'project', id: newId(), by: crew.device('bo') };
    const profileId = newId();
    crew.write('ana', [{ kind: 'profile-set', profile: { id: profileId, name: 'Lecture', cells: {} }, cut: {} }]);
    crew.write('bo', [{ kind: 'project-share', project }, { kind: 'access-set', project, memberId: crew.id('cy'), access: { kind: 'profile', profileId }, cut: {} }]);
    expect(crew.settle('bo').map((a) => a.scope.kind)).toEqual(['project', 'time']);
    const before = crew.current('cy', project);
    expect(before).toBe(crew.current('bo', project));
    crew.write('bo', [{ kind: 'access-set', project, memberId: crew.id('cy'), access: { kind: 'none' }, cut: {} }]);
    expect(crew.due('cy')).toEqual([]);
    crew.settle('bo');
    expect(crew.current('bo', project)).not.toBe(before);
    expect(crew.current('cy', project)).toBeNull();
    expect(crew.due('bo')).toEqual([]);
  });
  it('la personne qui a partagé un projet, et un administrateur, refont les remises d’un autre responsable', () => {
    const crew = new Crew().join('bo').join('eve').join('cy');
    const project: TeamProjectScope = { kind: 'project', id: newId(), by: crew.device('bo') };
    const profileId = newId();
    crew.write('ana', [{ kind: 'profile-set', profile: { id: profileId, name: 'Lecture', cells: {} }, cut: {} }]);
    crew.write('bo', [{ kind: 'project-share', project }, { kind: 'access-set', project, memberId: crew.id('eve'), access: { kind: 'owner' }, cut: {} }]);
    crew.settle('bo');
    const keyId = crew.current('bo', project)!;
    crew.write('bo', [{ kind: 'access-set', project, memberId: crew.id('cy'), access: { kind: 'profile', profileId }, cut: {} }]);
    crew.write('eve', [{ kind: 'key-turn', scope: project, keyId, for: [closeScopeKey({ keyId, key: randomBytes(32) }, { teamId: TEAM, scope: project }, crew.card('cy'))] }]);
    expect(crew.current('cy', project)).toBeNull();
    crew.settle('bo');
    expect(crew.current('cy', project)).toBe(keyId);
    expect(['bo', 'eve', 'cy'].flatMap((n) => crew.due(n))).toEqual([]);
    // Une clé tirée par Eve, fausse pour Cy : Bo la lui remet, une fois.
    crew.write('bo', [{ kind: 'access-set', project, memberId: crew.id('ana'), access: { kind: 'profile', profileId }, cut: {} }]);
    crew.settle('bo');
    const drawn = drawScopeKey();
    const wraps = ['eve', 'bo', 'ana', 'cy'].map((n) => closeScopeKey(n === 'cy' ? { ...drawn, key: randomBytes(32) } : drawn, { teamId: TEAM, scope: project }, crew.card(n)));
    crew.write('eve', [{ kind: 'key-turn', scope: project, keyId: drawn.keyId, for: wraps }]);
    expect(crew.ring('cy').get(project, drawn.keyId)).toBeNull();
    crew.settle('ana');
    expect(crew.ring('cy').get(project, drawn.keyId)?.equals(drawn.key)).toBe(true);
    for (let i = 0; i < 2; i++) for (const n of ['ana', 'bo', 'eve', 'cy']) crew.settle(n);
    expect(['ana', 'bo', 'eve', 'cy'].flatMap((n) => crew.due(n))).toEqual([]);
  });
  describe('clé tirée dans un lot qui attend toujours', () => {
    const partage = () => {
      const crew = new Crew().join('bo').join('eve').join('cy');
      const project: TeamProjectScope = { kind: 'project', id: newId(), by: crew.device('ana') };
      crew.write('ana', [{ kind: 'project-share', project }, ...['eve', 'cy'].map((n): TeamAct => ({ kind: 'access-set', project, memberId: crew.id(n), access: { kind: 'owner' }, cut: {} }))]);
      crew.settle('ana');
      const key = drawScopeKey();
      const remises = (acts: PendingAct[], par = 'eve', since = performance.now() - KEY_TIMES.drawnMs): string[] => {
        const { identity, memberId } = crew.people.get('ana')!;
        const ring: Keyring = crew.ring('ana');
        ring.hold(project, key as ScopeKey);
        const draw: PendingAct = { by: crew.device(par), act: { kind: 'key-turn', scope: project, keyId: key.keyId, for: [closeScopeKey(key, { teamId: TEAM, scope: project }, crew.card('ana'))] }, since };
        return [...dueKeyTurns({ state: crew.state(), ops: crew.ops, ring, identity, memberId, closers: (s) => (s.kind === 'project' ? [key.keyId] : []), pending: () => [draw, ...acts] })].flatMap((t) => t.for.map((w) => w.deviceId));
      };
      return { crew, project, remises };
    };
    it('ne part pas tout de suite, puis part, sauf vers ceux que son auteur écarte peut-être', () => {
      const { crew, project, remises } = partage();
      expect(remises([], 'eve', performance.now())).toEqual([]);
      expect(remises([]).sort()).toEqual([crew.device('eve'), crew.device('cy')].sort());
      const ecarte: TeamAct = { kind: 'access-set', project, memberId: crew.id('cy'), access: { kind: 'none' }, cut: {} };
      expect(remises([{ by: crew.device('eve'), act: ecarte }])).toEqual([crew.device('eve')]);
      // Qui n'est pas responsable n'arrête rien en l'écrivant.
      expect(remises([{ by: crew.device('bo'), act: ecarte }])).toHaveLength(2);
    });
    it('celle d’un administrateur attend son jugement', () => {
      expect(partage().remises([], 'ana')).toEqual([]);
    });
  });
  it('des milliers de clés tirées dans un projet ne retardent pas celles des autres', () => {
    const crew = new Crew().join('bo').join('eve').join('cy');
    const [deEve, deBo] = ['eve', 'bo'].map((n): TeamProjectScope => ({ kind: 'project', id: newId(), by: crew.device(n) })) as [TeamProjectScope, TeamProjectScope];
    const donne = (project: TeamProjectScope, n: string): TeamAct => ({ kind: 'access-set', project, memberId: crew.id(n), access: { kind: 'owner' }, cut: {} });
    crew.write('eve', [{ kind: 'project-share', project: deEve }, donne(deEve, 'bo'), donne(deEve, 'cy')]);
    crew.settle('eve');
    crew.write('bo', [{ kind: 'project-share', project: deBo }]);
    crew.settle('bo');
    crew.write('eve', Array.from({ length: 300 }, () => drawScopeKey()).map((k): TeamAct => ({ kind: 'key-turn', scope: deEve, keyId: k.keyId, for: ['eve', 'bo'].map((n) => closeScopeKey(k, { teamId: TEAM, scope: deEve }, crew.card(n))) })));
    crew.write('bo', [donne(deBo, 'cy')]);
    const due = crew.due('bo');
    expect(due.length).toBeGreaterThan(300);
    expect(due.slice(0, 4).map((t) => ('id' in t.scope ? t.scope.id : ''))).toContain(deBo.id);
  });
  it('deux administrateurs changent la clé en même temps : tous retombent sur la même', () => {
    const crew = new Crew().join('bo', true).join('cy').join('dan');
    crew.write('ana', [{ kind: 'member-remove', memberId: crew.id('cy'), cut: {} }]);
    const [a, b] = [crew.due('ana'), crew.due('bo')];
    crew.write('ana', a);
    crew.write('bo', b);
    expect(new Set(['ana', 'bo', 'dan'].map((n) => crew.current(n, team))).size).toBe(1);
    expect(crew.current('ana', team)).not.toBeNull();
    expect([...crew.due('ana'), ...crew.due('bo')]).toEqual([]);
  });
  it('deux retraits qui ne se sont pas vus : chaque clé neuve a servi à l’autre personne retirée, il en faut une troisième', () => {
    const crew = new Crew().join('bo', true).join('cy').join('dan');
    const before = [...crew.ops];
    crew.write('ana', [{ kind: 'member-remove', memberId: crew.id('cy'), cut: {} }]);
    crew.settle('ana');
    const byAna = crew.ops.splice(before.length);
    crew.write('bo', [{ kind: 'member-remove', memberId: crew.id('dan'), cut: {} }]);
    crew.settle('bo');
    crew.ops.push(...byAna);
    expect(crew.current('ana', team)).toBeNull();
    crew.settle('ana');
    expect(crew.current('bo', team)).toBe(crew.current('ana', team));
    expect(crew.current('ana', team)).not.toBeNull();
    expect([crew.current('cy', team), crew.current('dan', team)]).toEqual([null, null]);
    expect([...crew.due('ana'), ...crew.due('bo')]).toEqual([]);
  });
  it('un ordinateur retiré ne remet plus rien', () => {
    const crew = new Crew().join('bo', true);
    crew.write('ana', [{ kind: 'member-remove', memberId: crew.id('bo'), cut: {} }]);
    expect(crew.due('bo')).toEqual([]);
  });
});
