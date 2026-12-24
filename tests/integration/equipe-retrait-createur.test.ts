/** D-545 : un administrateur retire quelqu'un nommé avant lui, la personne qui a créé l'équipe comprise. Règle : `docs/decisions/D-545.md`. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { teamDueTurns } from '../helpers/equipe-retraits';
import { testEnv, type TestEnv } from '../helpers/backend';
import { admit, passAll, SharedPlace, TestPost } from '../helpers/equipe';

let env: TestEnv;
let place: SharedPlace;
let ana: TestPost;
let bo: TestPost;
let cy: TestPost;
const post = (name: string) => new TestPost(env, place, name).start();
const idOf = (p: TestPost) => p.members.membership.self()!.member_id;
const device = (p: TestPost) => p.members.membership.self()!.device_id;
const names = async (p: TestPost) => (await p.view()).members.map((m) => m.name);
const lots = () => [...place.lots.values()].flat().length;
/** Envoie ce que ce poste a écrit, sans rien recevoir : les autres le lisent avant qu'il ne les lise. */
const send = (p: TestPost) => p.log.send(place.transport(device(p)), AbortSignal.timeout(5_000));
const remove = (by: TestPost, whom: TestPost) => by.call('team.removeMember', { memberId: idOf(whom) });
const keyOf = (p: TestPost) => p.members.membership.ring().current(p.members.membership.state()!, { kind: 'team' })?.keyId ?? null;

beforeEach(async () => {
  env = testEnv();
  place = new SharedPlace();
  ana = await post('ana');
  await ana.call('team.create', { name: 'Équipe projets', memberName: 'Ana', personId: null, deviceLabel: 'Portable', folderPath: '/equipe' });
  await ana.pass();
  bo = await post('bo');
  cy = await post('cy');
  await admit(ana, bo, { kind: 'new', name: 'Bo', personId: null, admin: true });
  await admit(ana, cy, { kind: 'new', name: 'Cy', personId: null, admin: true });
  await passAll([ana, bo, cy]);
});
afterEach(() => env.cleanup());

describe('retirer la personne qui a créé l’équipe', () => {
  it('un autre administrateur la retire : elle l’apprend, sait par qui, et l’équipe continue sous une clé neuve', async () => {
    expect((await bo.view()).members.map((m) => [m.name, m.founder])).toEqual([['Ana', true], ['Bo', false], ['Cy', false]]);
    const before = keyOf(bo);
    await remove(bo, ana);
    expect(await names(bo)).toEqual(['Bo', 'Cy']);
    await passAll([bo, cy, ana]);
    expect(await names(cy)).toEqual(['Bo', 'Cy']);
    const shown = await ana.call('team.overview');
    expect(shown).toMatchObject({ kind: 'removed', teamName: 'Équipe projets', removedBy: 'Bo' });
    expect(Math.abs(Date.parse((shown as { removedAt: string }).removedAt) - Date.now())).toBeLessThan(60_000);
    expect(keyOf(bo)).not.toBe(before);
    expect([keyOf(cy), keyOf(ana)]).toEqual([keyOf(bo), null]);
    await expect(ana.call('team.removeMember', { memberId: idOf(bo) })).rejects.toThrow(/ne fait pas partie/);
    // Ceux qui restent continuent de tout faire.
    await cy.call('team.setAdmin', { memberId: idOf(cy), admin: true });
    await expect(bo.call('team.setAdmin', { memberId: idOf(cy), admin: false })).resolves.toBeDefined();
  });

  it('son ordinateur se retire aussi, et un rang ne se retire toujours que par quelqu’un nommé avant', async () => {
    await expect(cy.call('team.setAdmin', { memberId: idOf(ana), admin: false })).rejects.toThrow(/nommé avant/);
    await expect(cy.call('team.setAdmin', { memberId: idOf(bo), admin: false })).rejects.toThrow(/nommé avant/);
    await cy.call('team.removeDevice', { deviceId: device(ana) });
    await passAll([cy, bo, ana]);
    expect(await ana.call('team.overview')).toMatchObject({ kind: 'removed', removedBy: 'Cy' });
    expect((await bo.view()).members.map((m) => [m.name, m.devices.length])).toEqual([['Ana', 0], ['Bo', 1], ['Cy', 1]]);
  });

  it('elle peut aussi partir d’elle-même ; un autre la retire ensuite, et l’invite de nouveau', async () => {
    await remove(ana, ana);
    await passAll([ana, bo, cy]);
    expect(await ana.call('team.overview')).toMatchObject({ kind: 'removed', removedBy: null });
    expect((await bo.view()).members.map((m) => [m.name, m.devices.length])).toEqual([['Ana', 0], ['Bo', 1], ['Cy', 1]]);
    // Ajouter un ordinateur à quelqu'un nommé avant soi donnerait son rang à qui le tient.
    await expect(bo.call('team.invite', { who: { kind: 'member', memberId: idOf(ana) } })).rejects.toThrow(/retirez-la, puis invitez-la/);
    await remove(bo, ana);
    await passAll([bo, cy]);
    await admit(bo, ana, { kind: 'new', name: 'Ana', personId: null, admin: true });
    expect((await ana.view()).members.map((m) => [m.name, m.founder, m.devices.length])).toEqual([['Ana', false, 1], ['Bo', false, 1], ['Cy', false, 1]]);
  });

  it('chaque ordinateur qui l’apprend l’écrit une seule fois, sans jamais répondre à un autre', async () => {
    const start = lots();
    await remove(bo, ana);
    await passAll([bo, cy, bo], 1);
    // Le retrait et la clé neuve de Bo ; l'accusé de réception de Cy.
    const after = lots();
    expect(place.lots.get(`team ${device(cy)}`)!.length).toBeGreaterThan(0);
    expect(after).toBeGreaterThan(start + 1);
    await passAll([bo, cy, ana, cy, bo], 4);
    expect(lots()).toBe(after);
  });

  it('retirée, elle prétend avoir retiré l’autre d’abord : son lot arrive trop tard, et ne compte pas', async () => {
    await remove(bo, ana);
    await send(bo);
    // Ana n'a encore rien reçu : son geste part après, de bonne foi ou non.
    await passAll([cy], 2);
    await remove(ana, bo);
    await send(ana);
    await passAll([cy, bo, cy, ana]);
    for (const p of [bo, cy]) {
      expect(await names(p)).toEqual(['Bo', 'Cy']);
      expect((await p.view()).disputes).toEqual([]);
    }
    // Elle ne reçoit plus rien, l'avis de Cy compris : pour elle, tout reste en suspens, sans aucun pouvoir.
    expect((await ana.view()).disputes[0]!.parties.map((x) => x.name).sort()).toEqual(['Ana', 'Bo']);
    await expect(ana.call('team.setAdmin', { memberId: idOf(cy), admin: false })).rejects.toThrow(/retirés l’un l’autre/);
    expect(ana.members.membership.ring().get({ kind: 'team' }, keyOf(bo)!)).toBeNull();
  });
});

describe('deux administrateurs se retirent l’un l’autre', () => {
  /** Personne n'a reçu un retrait avant l'autre. */
  const cross = async () => {
    await remove(bo, ana);
    await remove(ana, bo);
    await send(bo);
    await send(ana);
  };

  it('tous deux restent, toute l’équipe le voit, et le tiers départage', async () => {
    await cross();
    await passAll([cy, ana, bo]);
    for (const p of [ana, bo, cy]) {
      const view = await p.view();
      expect(view.members.map((m) => m.name)).toEqual(['Ana', 'Bo', 'Cy']);
      expect(view.disputes).toHaveLength(1);
      const [dispute] = view.disputes;
      expect(dispute!.parties.map((x) => [x.name, x.device]).sort()).toEqual([['Ana', null], ['Bo', null]]);
      expect(dispute!.removals.map((r) => [r.by.name, r.target.name, r.device]).sort()).toEqual([['Ana', 'Bo', null], ['Bo', 'Ana', null]]);
      expect([dispute!.canSettle, dispute!.voterNames]).toEqual([p === cy, ['Cy']]);
    }
    // Leurs décisions d'administrateur attendent.
    await expect(ana.call('team.setAdmin', { memberId: idOf(cy), admin: false })).rejects.toThrow(/retirés l’un l’autre/);
    await remove(cy, ana);
    await passAll([cy, ana, bo]);
    for (const p of [bo, cy]) {
      expect(await names(p)).toEqual(['Bo', 'Cy']);
      expect((await p.view()).disputes).toEqual([]);
    }
    expect((await ana.call('team.overview')).kind).toBe('removed');
    await bo.call('team.setAdmin', { memberId: idOf(cy), admin: false });
  });

  it('l’un des deux part de lui-même : l’autre reste, et retrouve ses pouvoirs', async () => {
    await cross();
    await passAll([cy, ana, bo]);
    await remove(ana, ana);
    await passAll([ana, bo, cy]);
    for (const p of [bo, cy]) {
      const view = await p.view();
      expect(view.disputes).toEqual([]);
      expect(view.members.find((m) => m.name === 'Bo')!.devices).toHaveLength(1);
    }
    await bo.call('team.setAdmin', { memberId: idOf(cy), admin: false });
    expect((await ana.call('team.overview')).kind).toBe('removed');
  });

  it('en attendant, les échanges se taisent : ni clé neuve en boucle, ni lot de plus', async () => {
    await cross();
    await passAll([cy, ana, bo], 4);
    const before = lots();
    await passAll([cy, ana, bo], 4);
    expect(lots()).toBe(before);
    expect(teamDueTurns([ana, bo, cy])).toEqual([0, 0, 0]);
  });

  it('à deux seulement, personne ne départage : l’écran le dit, et tous deux lisent encore', async () => {
    await remove(ana, cy);
    await passAll([ana, bo, cy]);
    await cross();
    await passAll([ana, bo]);
    for (const p of [ana, bo]) expect((await p.view()).disputes.map((d) => [d.canSettle, d.voterNames])).toEqual([[false, []]]);
    expect(keyOf(ana)).toBe(keyOf(bo));
  });
});
