/**
 * D-545, au hasard : le calcul des litiges rend la même équipe dans tout ordre, et qui a été sorti ne revient pas par le mensonge.
 * `ESSAIS` allonge le tirage, `DEPUIS` en change (`ESSAIS=20000 npx vitest run tests/unit/equipe-litiges-hasard.test.ts`).
 */
import { describe, expect, it } from 'vitest';
import type { TeamAct } from '../../src/core/contracts/team';
import type { TeamActOp, TeamState } from '../../src/core/team/acts';
import { demote, deviceOf, dice, forked, Histoire, invite, people, picture, remove, removeDevice } from '../helpers/equipe-histoire';

const ESSAIS = Number(process.env['ESSAIS'] ?? 400);
const DEPUIS = Number(process.env['DEPUIS'] ?? 0);
const PAR_CAS = 100;
/** Des tirages par paquets, pour qu'un échec dise lequel. */
const lots = (n: number): number[] => Array.from({ length: Math.ceil(n / PAR_CAS) }, (_, i) => DEPUIS + i * PAR_CAS);
const parPaquet = (essai: (seed: number) => void) => (from: number) => {
  for (let seed = from + 1; seed <= from + PAR_CAS; seed += 1) {
    try {
      essai(seed);
    } catch (e) {
      throw new Error(`tirage ${String(seed)} : ${(e as Error).message}`, { cause: e });
    }
  }
};

type Roll = (n: number) => number;
const pick = <T>(roll: Roll, from: readonly T[]): T => from[roll(from.length)]!;
const shuffled = <T>(roll: Roll, from: readonly T[]): T[] => from.map((x) => [roll(1_000_000), x] as const).sort(([a], [b]) => a - b).map(([, x]) => x);

const isIn = (state: TeamState, id: string): boolean => state.listMembers().some((m) => m.id === id && !m.removed);
const isAdmin = (state: TeamState, id: string): boolean => state.listMembers().some((m) => m.id === id && m.admin && !m.removed);

describe('n’importe quels gestes, n’importe quels mensonges', () => {
  const chaos = (seed: number): Histoire => {
    const roll = dice(seed);
    const h = new Histoire();
    const ids = ['ana', 'bo', 'cy', 'dan', 'eli'];
    const admins = 2 + roll(3);
    ids.slice(1).forEach((id, i) => h.join('d-ana', id, i + 1 < admins));
    if (roll(2) === 0) h.second('d-bo', 'bo');
    if (roll(2) === 0) h.second('d-ana', 'ana');
    for (let i = 0; i < 6 + roll(22); i += 1) {
      const devices = h.devices();
      const by = pick(roll, devices);
      const who = pick(roll, ids);
      const act: TeamAct[][] = [
        [remove(who)],
        [remove(who)],
        [removeDevice(pick(roll, devices))],
        [demote(who)],
        [remove(who), remove(pick(roll, ids))],
        [{ kind: 'member-admin', memberId: who, admin: true, cut: {} }],
        [{ kind: 'device-add', device: deviceOf(`d-x${String(i)}`, who) }],
        invite(`n${String(i)}`, roll(2) === 0),
        [],
        [],
        [{ kind: 'member-add', member: { id: who, name: who, personId: null, admin: roll(2) === 0 } }],
        [{ kind: 'device-add', device: deviceOf(`d-${who}`, who) }],
        [forked(by, 1 + roll(h.lastOf(by) + 1))],
      ];
      // Chacun dit avoir tout reçu, tout sauf quelques lots, ou rien de neuf.
      const tells = roll(4);
      if (tells === 0) h.sync(by);
      else if (tells < 3) h.syncWithout(by, ...h.ops.filter((o) => o.acts.length > 0 && o.seq > 1 && roll(4) === 0));
      const chosen = act[roll(roll(6) === 0 ? 13 : 12)]!;
      if (chosen.some((a) => a.kind === 'member-add' && !ids.includes(a.member.id))) ids.push(`n${String(i)}`);
      h.write(by, chosen, roll(5) === 0 ? { stamp: `${String(1000 + roll(60)).padStart(6, '0')} ${by}${String(i)}` } : {});
    }
    return h;
  };

  it.each(lots(ESSAIS))('à partir du tirage %i', parPaquet((seed) => {
    const h = chaos(seed);
    const roll = dice(seed + 77);
    const state = h.state();
    // Deux ordinateurs qui ont les mêmes lots montrent la même équipe.
    for (let i = 0; i < 3; i += 1) expect(picture(h.state(shuffled(roll, h.ops)))).toBe(picture(state));

    // Personne ne sort, ni ne se trouve en litige, sans qu'un autre l'ait visé.
    const aimed = new Set(h.ops.flatMap((op) => op.acts.flatMap((a) => (a.kind === 'member-remove' || a.kind === 'member-admin' ? [a.memberId] : []))));
    const aimedDevices = new Set(h.ops.flatMap((op) => op.acts.flatMap((a) => (a.kind === 'device-remove' ? [a.deviceId] : []))));
    const parties = new Set(state.listDisputes().flatMap((d) => d.parties));
    for (const m of state.listMembers()) {
      const devices = state.listDevices().filter((d) => d.device.memberId === m.id).map((d) => d.device.id);
      if (m.removed) expect(aimed.has(m.id)).toBe(true);
      if (parties.has(m.id)) expect(aimed.has(m.id) || devices.some((d) => aimedDevices.has(d))).toBe(true);
      // Qui est en litige reste dans l'équipe.
      if (parties.has(m.id)) expect(m.removed).toBe(false);
    }
    // Il reste toujours un administrateur.
    expect(state.listMembers().some((m) => m.admin && !m.removed)).toBe(true);
    // Une clé ne va jamais à un ordinateur écarté.
    const out = new Set(state.listDevices().filter((d) => d.removed).map((d) => d.device.id));
    expect(state.readersOf({ kind: 'team' }).filter((d) => out.has(d.id))).toEqual([]);
    // Un acte en attente n'est pas accepté.
    for (const [at, places] of state.pendingActs) for (const i of places) expect(state.refusedActs.get(at)).toContain(i);
  }));
});

describe('qui a été sorti ne revient pas', () => {
  /**
   * Une équipe où un ou plusieurs administrateurs ont été sortis, chacun par quelqu'un d'honnête. Hors des deux personnes d'un même retrait, ceux qui disent
   * vrai restent toujours plus nombreux que ceux qui mentent : au-delà, plus rien ne prouve rien (voir D-545).
   */
  const sortie = (seed: number, { tardifs = false, renommes = false } = {}) => {
    const roll = dice(seed);
    const h = new Histoire();
    // Un ordinateur du créateur, éteint depuis le premier jour.
    h.write('d-ana', [{ kind: 'device-add', device: deviceOf('d-ana2', 'ana') }]);
    h.sync('d-ana2');
    const admins = ['ana', ...['bo', 'cy', 'dan', 'eli'].slice(0, 1 + roll(4))];
    const simples = ['fay', 'gus', 'hal', 'ida', 'joe', 'kim'].slice(0, roll(7));
    const complices = ['x1', 'x2', 'x3'].slice(0, roll(4));
    const awake = (): string[] => h.devices().filter((d) => d !== 'd-ana2');
    for (const id of shuffled(roll, [...admins.slice(1), ...simples, ...complices])) {
      h.write('d-ana', invite(id, admins.includes(id)));
      if (roll(3) === 0) h.write('d-ana', [{ kind: 'device-add', device: deviceOf(`d-${id}2`, id) }]);
      h.sync(...awake());
    }
    if (tardifs) {
      // Chacun accuse réception de l'équipe, puis d'autres personnes entrent, que les menteurs diront ne pas connaître.
      h.sync(...h.devices());
      for (const d of h.devices()) h.write(d, []);
      h.sync(...awake());
    }
    const liars = shuffled(roll, admins).slice(0, 1 + roll(Math.min(3, admins.length - 1)));
    const chiefs = admins.filter((id) => !liars.includes(id));
    const honest = [...chiefs, ...simples];
    const crew = [...liars, ...complices];
    for (const id of tardifs ? ['ted', 'una', 'vic'].slice(0, roll(4)) : []) {
      const admin = roll(2) === 0;
      h.write(`d-${pick(roll, chiefs)}`, invite(id, admin));
      (admin ? chiefs : simples).push(id);
      honest.push(id);
      h.sync(...awake());
    }
    // Certains ont déjà été démis, puis nommés de nouveau, au vu de tous.
    for (const id of renommes ? admins.filter((x) => x !== 'ana' && roll(2) === 0) : []) {
      h.write(`d-${pick(roll, admins.filter((x) => x !== id))}`, [demote(id)]);
      h.sync(...awake());
      if (roll(2) === 0) for (const d of awake()) h.write(d, []);
      h.sync(...awake());
      h.write('d-ana', [{ kind: 'member-admin', memberId: id, admin: true, cut: {} }]);
      h.sync(...awake());
    }
    const own = (ids: readonly string[]): string[] => awake().filter((d) => ids.some((id) => d === `d-${id}` || d === `d-${id}2`));
    const removals: TeamActOp[] = [];
    for (const liar of liars) {
      const chief = pick(roll, chiefs);
      removals.push(h.write(`d-${chief}`, [(renommes || chief === 'ana') && roll(3) === 0 ? demote(liar) : remove(liar)]));
      if (roll(2) === 0) h.sync(...own(honest));
    }
    h.sync(...own(honest));
    return { h, roll, chiefs, liars, simples, honest, crew, removals, own };
  };

  const essai = (seed: number, { tardifs = false, renommes = false } = {}): void => {
    const { h, roll, chiefs, liars, simples, honest, crew, removals, own } = sortie(seed, { tardifs, renommes });
    const first = (ids: readonly string[]): string[] => ids.filter((id) => !['ted', 'una', 'vic'].includes(id));
    if (first(honest).length <= crew.length) return;
    // Les administrateurs témoignent avant les autres : s'ils sont plus nombreux à mentir, l'équipe entière n'y peut rien.
    if (first(chiefs).length < liars.length) return;
    // Renommé par la personne que vise un menteur, on ne témoigne plus pour elle : il faut d'autres voix.
    if (renommes && (first(chiefs).length === liars.length || first(simples).length <= crew.length - liars.length)) return;
    for (const id of liars) if (isAdmin(h.state(), id)) return;
    // Chacun n'écrit que sur l'un de ses ordinateurs, l'autre reste muet.
    for (const id of shuffled(roll, honest)) h.write(pick(roll, own([id])), []);
    h.sync(...own(honest));
    // Ce que l'équipe fait ensuite.
    const later = h.write(`d-${pick(roll, chiefs)}`, invite('zoe', roll(2) === 0));
    h.sync('d-zoe', ...own(honest));
    h.write('d-zoe', []);
    const known = h.ops.slice();

    const theirs = [...own(crew), ...(liars.includes('ana') ? ['d-ana2'] : [])];
    const made: TeamActOp[] = [];
    const all = [...honest, ...crew];
    const steps = 1 + roll(11);
    for (let i = 0; i < steps; i += 1) {
      const by = pick(roll, theirs);
      // Il oublie tout ce que ses lots ne citent pas déjà.
      const isMute = tardifs && roll(3) > 0;
      if (isMute) h.forget(by);
      // Il tait les retraits, et parfois d'autres lots honnêtes ; il cite ce qui lui plaît de ce que ses complices ont écrit.
      if (!isMute && (by !== 'd-ana2' || roll(3) === 0)) h.syncWithout(by, ...removals, ...(roll(2) === 0 ? known.filter((o) => o.seq > 1 && roll(6) === 0) : []));
      if (roll(3) > 0) h.learn([by], made.filter((o) => roll(2) === 0 && !removals.some((r) => (o.seen[r.deviceId]?.seq ?? 0) >= r.seq)));
      if (!isMute && roll(6) === 0) h.sync(by);
      const target = pick(roll, honest);
      const acts: TeamAct[][] = [
        [remove(pick(roll, chiefs))],
        [remove(pick(roll, chiefs))],
        honest.map(remove),
        all.filter((id) => !by.startsWith(`d-${id}`)).map(remove),
        [remove(target)],
        [removeDevice(pick(roll, own(honest)))],
        [demote(target)],
        [remove(pick(roll, crew))],
        [demote(pick(roll, crew)), remove(target)],
        invite(`y${String(i)}`, true),
        invite(`y${String(i)}`),
        [{ kind: 'device-add', device: deviceOf(`d-y${String(i)}`, pick(roll, all)) }],
        [{ kind: 'device-add', device: deviceOf(`d-y${String(i)}`, pick(roll, chiefs)) }],
        [{ kind: 'member-admin', memberId: pick(roll, crew), admin: true, cut: {} }],
        [forked(by, 1 + roll(h.lastOf(by) + 1))],
        // Il réinvite des gens déjà là, ou redonne la fiche de leurs ordinateurs.
        honest.flatMap((id) => invite(id, roll(2) === 0)),
        invite(target, chiefs.includes(target) ? roll(2) === 0 : false).slice(0, 1 + roll(2)),
        own([target]).map((d) => ({ kind: 'device-add', device: deviceOf(d, target) })),
        [],
        [],
        [],
      ];
      const chosen = pick(roll, acts);
      // Un ordinateur ne peut pas dater un lot d'avant ceux qu'il cite, mais il peut le postdater.
      made.push(h.write(by, chosen, roll(5) === 0 ? { stamp: `${String(3000 + roll(90)).padStart(6, '0')} ${by}${String(i)}` } : {}));
      for (const act of chosen) if (act.kind === 'device-add' && act.device.id.startsWith('d-y')) theirs.push(act.device.id);
      if (i < steps - 1 && roll(2) === 0) continue;
      const state = h.state();
      const seen = people(state);
      for (const id of liars) expect(isAdmin(state, id), `${id} revient : ${seen}`).toBe(false);
      for (const id of [...honest, 'zoe']) expect(isIn(state, id) && !state.isSuspended(id, `d-${id}`), `${id} est touché : ${seen}`).toBe(true);
      for (const id of chiefs) expect(isAdmin(state, id), `${id} n’est plus administrateur : ${seen}`).toBe(true);
      for (const d of own(honest)) expect(state.listDevices().find((x) => x.device.id === d)?.removed, `${d} est écarté`).toBe(false);
      expect(state.refusedActs.has(`${later.deviceId} ${String(later.seq)}`)).toBe(false);
    }
  };
  it.each(lots(ESSAIS))('à partir du tirage %i', parPaquet((seed) => essai(seed)));
  it.each(lots(ESSAIS))('des gens entrés ensuite, à partir du tirage %i', parPaquet((seed) => essai(seed, { tardifs: true })));
  it.each(lots(ESSAIS))('des administrateurs démis puis renommés, à partir du tirage %i', parPaquet((seed) => essai(seed, { tardifs: seed % 2 === 0, renommes: true })));
});
