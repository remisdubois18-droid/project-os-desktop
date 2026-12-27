/** D-603 entre plusieurs ordinateurs d'une équipe : rien à l'arrivée d'un lot, une échéance traitée une seule fois, droit vérifié avant d'agir. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FlowSpec } from '../../src/core/contracts/api/flows';
import { teamScopeKey, type TeamAccess, type TeamDevice, type TeamProjectScope, type TeamScope } from '../../src/core/contracts/team';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { newId } from '../../src/core/domain/ids';
import { TeamState, type TeamActOp } from '../../src/core/team/acts';
import { TEAM_RUBRICS, type TeamProfileCells } from '../../src/core/team/profiles';
import { teamLawOf } from '../../src/backend/modules/team/rights/law';
import { provideTeam } from '../../src/backend/modules/team/rights/port';
import { TeamExchange, teamExchangeOf } from '../../src/backend/modules/team/transport/exchange';
import { creer, echanger, fermerPostes, lire, memeEtat, modifier, postes, suivre, type Poste } from '../helpers/postes';

/** Les lots passent ici de la main à la main ; seule la date du dernier échange se lit dans la boucle d'échange. */
let dernierEchange: string | null;
beforeEach(() => {
  dernierEchange = new Date().toISOString();
  vi.spyOn(TeamExchange.prototype, 'heardAt').mockImplementation(() => dernierEchange);
});
afterEach(() => {
  vi.restoreAllMocks();
  fermerPostes();
});

const today = toIsoDate(new Date());
const stateOf = (ops: readonly TeamActOp[]): TeamState =>
  new TeamState(ops, { teamId: 't', root: ops.find((o) => o.acts[0]?.kind === 'open')!.sha256 }, { device: () => true, seals: () => true });
const CLE = `${'A'.repeat(43)}=`;
const membre = (p: Poste): string => p.changes.register.writer()!.memberId;
const ordinateur = (p: Poste): TeamDevice => ({ id: p.deviceId, memberId: membre(p), label: `Portable ${p.nom}`, signKey: CLE, exchangeKey: CLE, proof: `${'A'.repeat(86)}==` });
const fiche = (p: Poste, admin: boolean) => ({ id: membre(p), name: p.nom, personId: null, admin });
const partout = (right: 'edit' | 'delete'): TeamProfileCells => Object.fromEntries(TEAM_RUBRICS.map((r) => [r, right]));

/** Ana ouvre l'équipe ; `avant` règle le projet avant qu'elle le partage. Bao reçoit ces droits. */
async function equipe(cells: TeamProfileCells, avant: (a: Poste, projet: string) => Promise<unknown> = () => Promise.resolve()) {
  const liste = (await postes('Ana', 'Bao')) as [Poste, Poste];
  const [a, b] = liste;
  const projet = (await a.app.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
  await avant(a, projet);
  for (const p of liste) {
    const nextRef = (scope: TeamScope) => ({ deviceId: p.deviceId, seq: (p.changes.received()[teamScopeKey(scope)]?.[p.deviceId] ?? 0) + 1, scope, teamSeen: p.changes.received().team! });
    provideTeam(p.s, () => ({ state: stateOf(p.changes.teamOps()), memberId: membre(p), deviceId: p.deviceId, stateOf, nextRef }) as never);
    p.changes.useLaw(teamLawOf(p.s));
    teamExchangeOf(p.s, {} as never);
  }
  a.changes.act([{ kind: 'open', name: 'Équipe', member: fiche(a, true), device: ordinateur(a) }]);
  a.changes.act([{ kind: 'member-add', member: fiche(b, false) }, { kind: 'device-add', device: ordinateur(b) }]);
  const scope = a.changes.shareProject(projet) as TeamProjectScope;
  const donner = (droits: TeamProfileCells | null): void => {
    const profileId = newId();
    const access: TeamAccess = droits ? { kind: 'profile', profileId } : { kind: 'none' };
    const recus = a.changes.heads(teamScopeKey(scope))[b.deviceId];
    const cut = { [teamScopeKey(scope)]: recus ? { [b.deviceId]: recus } : {} };
    a.changes.act([...(droits ? [{ kind: 'profile-set' as const, profile: { id: profileId, name: `Profil ${profileId}`, cells: droits }, cut: {} }] : []), { kind: 'access-set', project: scope, memberId: membre(b), access, cut }]);
  };
  donner(cells);
  suivre([b], scope);
  echanger(liste);
  return { a, b, liste, projet, scope, donner };
}

const regler = (p: Poste, projectId: string, spec: Pick<FlowSpec, 'when' | 'then'>, more: object = {}) => p.app.call('flow.save', { projectId, name: 'Essai', spec: { typeKey: 'action', only: [], ...spec }, ...more });
const etat = (p: Poste, projectId: string) => p.app.call('flow.list', { projectId });
const echeance = (p: Poste) => p.app.call('flow.runDue', {});
const commentaires = async (p: Poste, itemId: string) => (await p.app.call('comment.list', { itemId })).comments.map((c) => c.text);
const refus = (p: Poste) => p.s.db.all("SELECT reason FROM team_ops WHERE state = 'refused'");
const JOUR_J: Pick<FlowSpec, 'when' | 'then'> = { when: { kind: 'due', days: 0 }, then: [{ kind: 'comment', text: 'C’est aujourd’hui' }] };
const dater = async (p: Poste, projet: string, on = today) => {
  const it = await creer(p, projet, 'À dater');
  await modifier(p, it.id, { fields: { echeance: on } });
  return it.id;
};

describe('D-603 — automatismes en équipe', () => {
  it('un geste reçu ne réveille aucun automatisme : il a déjà agi là où il a été fait', async () => {
    const { a, b, liste, projet, scope } = await equipe(partout('edit'));
    await regler(a, projet, { when: { kind: 'created' }, then: [{ kind: 'comment', text: 'Bienvenue' }, { kind: 'create', typeKey: 'action', title: 'Suite : {titre}', days: null, samePerson: false, child: false }] });
    echanger(liste);
    const it = await creer(b, projet, 'De Bao');
    echanger(liste);
    expect(await commentaires(a, it.id)).toEqual(['Bienvenue']);
    expect((await a.app.call('items.list', { projectId: projet })).map((i) => i.title).sort()).toEqual(['De Bao', 'Suite : De Bao']);
    expect((await etat(a, projet)).runs).toHaveLength(1);
    memeEtat(liste, scope);
    expect(liste.flatMap(refus)).toEqual([]);
  }, 60_000);

  it('une échéance n’est traitée que par l’ordinateur du dernier réglage, même avant tout échange', async () => {
    const { a, b, liste, projet, scope } = await equipe(partout('edit'));
    const id = await dater(a, projet);
    await regler(a, projet, JOUR_J);
    echanger(liste);
    expect((await etat(a, projet)).flows[0]!.duty).toEqual({ by: 'here', waiting: false });
    expect((await etat(b, projet)).flows[0]!.duty).toEqual({ by: 'other', owner: 'Ana', label: 'Portable Ana' });
    // Les deux s'ouvrent avant de s'échanger quoi que ce soit.
    expect([await echeance(b), await echeance(a)]).toEqual([{ done: 0, failed: 0, waiting: false }, { done: 1, failed: 0, waiting: false }]);
    echanger(liste);
    expect(await commentaires(b, id)).toEqual(['C’est aujourd’hui']);
    // Bao prend le relais : ce qui est déjà traité ne se refait pas, la suite est pour lui.
    const f = (await etat(b, projet)).flows[0]!;
    expect((await b.app.call('flow.takeOver', { projectId: projet, id: f.id, rev: f.rev })).flows[0]!.duty).toEqual({ by: 'here', waiting: false });
    expect(await echeance(b)).toEqual({ done: 0, failed: 0, waiting: false });
    const autre = await dater(b, projet);
    echanger(liste);
    expect([await echeance(a), await echeance(b)]).toEqual([{ done: 0, failed: 0, waiting: false }, { done: 1, failed: 0, waiting: false }]);
    echanger(liste);
    expect(await commentaires(a, autre)).toEqual(['C’est aujourd’hui']);
    memeEtat(liste, scope);
    expect(liste.flatMap(refus)).toEqual([]);
  }, 60_000);

  it('réglé avant le partage, ou par quelqu’un qui a perdu l’accès : l’ordinateur qui a partagé s’en charge', async () => {
    const { a, b, liste, projet, donner } = await equipe(partout('edit'), (p, id) => regler(p, id, JOUR_J));
    expect((await etat(a, projet)).flows[0]!.duty).toEqual({ by: 'here', waiting: false });
    expect((await etat(b, projet)).flows[0]!.duty).toMatchObject({ by: 'other', owner: 'Ana' });
    const f = (await etat(b, projet)).flows[0]!;
    await b.app.call('flow.takeOver', { projectId: projet, id: f.id, rev: f.rev });
    echanger(liste);
    expect((await etat(a, projet)).flows[0]!.duty).toMatchObject({ by: 'other', owner: 'Bao' });
    donner(null);
    const id = await dater(a, projet);
    expect((await etat(a, projet)).flows[0]!.duty).toEqual({ by: 'here', waiting: false });
    expect(await echeance(a)).toEqual({ done: 1, failed: 0, waiting: false });
    expect(await commentaires(a, id)).toHaveLength(1);
  }, 60_000);

  it('sans le droit d’écrire, l’automatisme se tait et le geste de la personne reste', async () => {
    const { a, b, liste, projet, scope } = await equipe({ taches: 'edit' });
    await regler(a, projet, { when: { kind: 'created' }, then: [{ kind: 'comment', text: 'Avant' }, { kind: 'create', typeKey: 'risque', title: 'Risque de {titre}', days: null, samePerson: false, child: false }] });
    echanger(liste);
    const it = await creer(b, projet, 'De Bao');
    expect(await commentaires(b, it.id)).toEqual([]);
    expect((await etat(b, projet)).runs[0]).toMatchObject({ status: 'failed', detail: expect.stringContaining('la Modification sur « Risques »') });
    echanger(liste);
    expect(lire(a, it.id).title).toBe('De Bao');
    expect((await etat(a, projet)).runs[0]).toMatchObject({ status: 'failed' });
    memeEtat(liste, scope);
    expect(liste.flatMap(refus)).toEqual([]);
  }, 60_000);

  it('la Modification suffit pour régler de nouveau et pour que les vieilles traces partent ; supprimer demande la Suppression', async () => {
    const { a, b, liste, projet, scope } = await equipe(partout('edit'));
    await dater(a, projet);
    await regler(a, projet, JOUR_J);
    await echeance(a);
    echanger(liste);
    const f = (await etat(b, projet)).flows[0]!;
    await regler(b, projet, { ...JOUR_J, when: { kind: 'due', days: -1 } }, { id: f.id, rev: f.rev });
    expect(b.s.db.all('SELECT * FROM flow_due')).toEqual([]);
    const item = (await a.app.call('items.list', { projectId: projet }))[0]!.id;
    a.s.tx(() => {
      for (let i = 0; i < 1000; i++) a.s.db.run("INSERT INTO flow_runs (id, project_id, flow, flow_name, item, status, detail, at) VALUES (?, ?, ?, 'Essai', ?, 'done', '', '2020-01-01T00:00:00.000Z')", newId(), projet, f.id, item);
    });
    echanger(liste);
    await regler(b, projet, { when: { kind: 'created' }, then: [{ kind: 'comment', text: 'Vu' }] });
    await creer(b, projet, 'Une de plus');
    expect(b.s.db.get('SELECT COUNT(*) AS n FROM flow_runs')).toEqual({ n: 1000 });
    const g = (await etat(b, projet)).flows[0]!;
    await expect(b.app.call('flow.remove', { projectId: projet, id: g.id, rev: g.rev })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    echanger(liste);
    memeEtat(liste, scope);
    expect(liste.flatMap(refus)).toEqual([]);
  }, 120_000);

  it('une échéance dont le jour vient ensuite est traitée une fois pour toute l’équipe', async () => {
    const { a, b, liste, projet } = await equipe(partout('edit'));
    await regler(b, projet, { ...JOUR_J, when: { kind: 'due', days: -3 } });
    const id = await dater(a, projet, addDays(today, 2));
    echanger(liste);
    expect([await echeance(a), await echeance(b), await echeance(b)].map((r) => r.done)).toEqual([0, 1, 0]);
    echanger(liste);
    expect(await commentaires(a, id)).toHaveLength(1);
  }, 60_000);

  it('à heure fixe (D-705) : un seul message pour toute l’équipe, et un seul passage pour chaque élément', async () => {
    const { a, b, liste, projet, scope, donner } = await equipe(partout('edit'));
    const it = await creer(a, projet, 'Ouverte');
    echanger(liste);
    const JOURS = { unit: 'week', days: [0, 1, 2, 3, 4, 5, 6] } as const;
    const quand = (each: boolean): FlowSpec['when'] => ({ kind: 'schedule', every: { ...JOURS, days: [...JOURS.days] }, at: '00:00', each });
    await regler(b, projet, { when: quand(false), then: [{ kind: 'message', subject: 'Point', body: 'Bonjour' }] });
    await regler(b, projet, { when: quand(true), then: [{ kind: 'comment', text: 'Chaque jour' }] });
    // Réglés la veille.
    b.s.tx(() => {
      b.s.db.run('UPDATE flows SET since = ?', `${addDays(today, -1)}T12:00`);
      b.s.db.run("UPDATE items SET created_at = '2020-01-01T00:00:00.000Z'");
    });
    echanger(liste);
    expect((await etat(a, projet)).flows.map((f) => f.duty)).toMatchObject([{ by: 'other', owner: 'Bao' }, { by: 'other', owner: 'Bao' }]);
    expect((await echeance(a)).done).toBe(0);
    expect((await echeance(b)).done).toBe(2);
    echanger(liste);
    // Relayé ensuite, un autre ordinateur sait que ces moments sont traités.
    for (const f of (await etat(a, projet)).flows) await a.app.call('flow.takeOver', { projectId: projet, id: f.id, rev: f.rev });
    expect((await echeance(a)).done).toBe(0);
    expect(await commentaires(a, it.id)).toEqual(['Chaque jour']);
    expect(await a.app.call('communications.list', { projectId: projet })).toHaveLength(1);
    echanger(liste);
    memeEtat(liste, scope);
    // Sans la Modification du pilotage, un message ne se prépare pas : la charge ne lui revient pas.
    donner({ taches: 'edit' });
    echanger(liste);
    const [message, commentaire] = (await etat(b, projet)).flows;
    await expect(b.app.call('flow.takeOver', { projectId: projet, id: message!.id, rev: message!.rev })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect([message!.duty, commentaire!.duty]).toMatchObject([{ by: 'other', owner: 'Ana' }, { by: 'other', owner: 'Ana' }]);
    expect(liste.flatMap(refus)).toEqual([]);
  }, 60_000);

  it('de retour après une absence, l’ordinateur attend l’échange : il ne refait pas ce que son remplaçant a fait', async () => {
    const { a, b, liste, projet } = await equipe(partout('edit'));
    const id = await dater(a, projet);
    await regler(a, projet, JOUR_J);
    echanger(liste);
    const f = (await etat(b, projet)).flows[0]!;
    await b.app.call('flow.takeOver', { projectId: projet, id: f.id, rev: f.rev });
    expect(await echeance(b)).toEqual({ done: 1, failed: 0, waiting: false });
    for (const ancien of [null, new Date(Date.now() - 20 * 60_000).toISOString()]) {
      dernierEchange = ancien;
      expect(await echeance(a)).toEqual({ done: 0, failed: 0, waiting: true });
    }
    expect((await etat(a, projet)).flows[0]!.duty).toEqual({ by: 'here', waiting: true });
    echanger(liste);
    dernierEchange = new Date().toISOString();
    expect(await echeance(a)).toEqual({ done: 0, failed: 0, waiting: false });
    expect(await commentaires(a, id)).toEqual(['C’est aujourd’hui']);
  }, 60_000);

  it('les échéances ne reviennent jamais à une personne qui ne pourrait pas agir, et corriger un nom n’en change pas', async () => {
    const { a, b, liste, projet, donner } = await equipe({ pilotage: 'edit' });
    await regler(a, projet, JOUR_J);
    echanger(liste);
    let f = (await etat(b, projet)).flows[0]!;
    await expect(b.app.call('flow.takeOver', { projectId: projet, id: f.id, rev: f.rev })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('« Tâches »') });
    // Régler de nouveau le déclencheur demande aussi ce droit (D-535).
    const veille = () => regler(b, projet, { ...JOUR_J, when: { kind: 'due', days: -1 } }, { id: f.id, rev: f.rev });
    await expect(veille()).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('« Tâches »') });
    expect((await etat(b, projet)).flows[0]!.duty).toMatchObject({ by: 'other', owner: 'Ana' });
    donner(partout('edit'));
    echanger(liste);
    await veille();
    echanger(liste);
    // Ce droit retiré ensuite, l'ordinateur qui a partagé le projet reprend les échéances.
    donner({ pilotage: 'edit' });
    echanger(liste);
    expect((await etat(b, projet)).flows[0]!.duty).toMatchObject({ by: 'other', owner: 'Ana' });
    donner(partout('edit'));
    echanger(liste);
    expect(liste.flatMap(refus)).toEqual([]);
    expect((await etat(a, projet)).flows[0]!.duty).toMatchObject({ by: 'other', owner: 'Bao' });
    f = (await etat(a, projet)).flows[0]!;
    await a.app.call('flow.save', { projectId: projet, id: f.id, rev: f.rev, name: 'Nom corrigé', spec: f.spec! });
    expect((await etat(a, projet)).flows[0]!.duty).toMatchObject({ by: 'other', owner: 'Bao' });
  }, 60_000);

  it('les refus d’une personne n’épuisent pas la limite de l’heure des autres', async () => {
    const { a, b, liste, projet } = await equipe({ taches: 'edit' });
    await regler(a, projet, { when: { kind: 'created' }, then: [{ kind: 'create', typeKey: 'risque', title: 'Risque', days: null, samePerson: false, child: false }] });
    echanger(liste);
    for (let i = 0; i < 101; i++) await creer(b, projet, `Tâche ${i}`);
    echanger(liste);
    await creer(a, projet, 'D’Ana');
    expect((await etat(a, projet)).runs[0]).toMatchObject({ itemTitle: 'D’Ana', status: 'done' });
  }, 120_000);
});
