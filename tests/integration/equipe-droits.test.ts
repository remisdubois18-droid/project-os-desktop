/** D-535 : profils, partage et accès, puis refus de vrais gestes avant leur enregistrement. */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item, Project } from '../../src/core/contracts/entities';
import type { TeamCellRight, TeamProfileCells } from '../../src/core/team/profiles';
import { TEAM_RUBRICS } from '../../src/core/team/profiles';
import { testEnv, type TestEnv } from '../helpers/backend';
import { ANA, BO, BO_DEVICE, DEVICE, MY_DEVICE, scopeOf, TeamStory } from '../helpers/equipe-essai';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

async function world(o: { admin?: boolean } = {}): Promise<{ app: BackendApp; project: Project; team: TeamStory }> {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const project = await app.call('projects.create', { name: 'Déménagement', methodKey: 'builtin.simple' });
  return { app, project, team: new TeamStory(app.requireSession(), o) };
}
const everywhere = (right: TeamCellRight): TeamProfileCells => Object.fromEntries(TEAM_RUBRICS.map((r) => [r, right]));
const accessOf = (view: { access: { memberId: string; access: unknown }[] }, id: string) => view.access.find((a) => a.memberId === id)?.access;

describe('profils', () => {
  it('un administrateur crée, change et retire un profil', async () => {
    const { app, team } = await world({ admin: true });
    await app.call('team.saveProfile', { profileId: null, name: 'Budget', cells: { budget: 'edit' } });
    const [profile] = team.state.listProfiles();
    expect(profile).toMatchObject({ name: 'Budget', cells: { budget: 'edit' } });
    await expect(app.call('team.saveProfile', { profileId: null, name: 'budget', cells: {} })).rejects.toThrow('Un profil s’appelle déjà « Budget ».');
    const before = team.ops.length;
    await app.call('team.saveProfile', { profileId: profile!.id, name: 'Budget', cells: { budget: 'edit' } });
    expect(team.ops).toHaveLength(before); // rien n'a changé : rien ne part
    await app.call('team.saveProfile', { profileId: profile!.id, name: 'Finances', cells: { budget: 'delete' } });
    expect(team.state.listProfiles()).toMatchObject([{ id: profile!.id, name: 'Finances', cells: { budget: 'delete' } }]);
    await app.call('team.removeProfile', { profileId: profile!.id });
    expect(team.state.listProfiles()).toEqual([]);
    await expect(app.call('team.removeProfile', { profileId: profile!.id })).rejects.toThrow('n’existe plus');
  });
  it('un profil qui sert ne se retire pas, et son changement cite ce qui était déjà reçu', async () => {
    const { app, project, team } = await world({ admin: true });
    team.fromBo = 7;
    await app.call('team.saveProfile', { profileId: null, name: 'Budget', cells: { budget: 'edit' } });
    const profileId = team.state.listProfiles()[0]!.id;
    await app.call('team.shareProject', { projectId: project.id, access: [{ memberId: BO, access: { kind: 'profile', profileId } }] });
    await expect(app.call('team.removeProfile', { profileId })).rejects.toThrow('sert encore à un accès');
    team.fromBo = 9;
    await app.call('team.saveProfile', { profileId, name: 'Budget', cells: {} });
    const scope = scopeOf(project.id, MY_DEVICE);
    const at = (seq: number) => team.state.judge({ deviceId: BO_DEVICE, seq, scope, teamSeen: Object.fromEntries(team.ops.map((o) => [o.deviceId, team.ops.filter((x) => x.deviceId === o.deviceId).length])) });
    expect(at(7)).toEqual({ ok: false, reason: 'access' }); // avant le partage
    expect(at(9)).toEqual({ ok: true, memberId: BO, admin: false, access: { budget: 'edit' } });
    expect(at(10)).toEqual({ ok: true, memberId: BO, admin: false, access: {} });
  });
  it('les autres membres ne touchent pas aux profils', async () => {
    const { app, team } = await world();
    const profileId = team.profile('Budget', { budget: 'edit' });
    await expect(app.call('team.saveProfile', { profileId: null, name: 'X', cells: {} })).rejects.toThrow('réservé aux administrateurs');
    await expect(app.call('team.removeProfile', { profileId })).rejects.toThrow('réservé aux administrateurs');
  });
});

describe('partage et accès', () => {
  it('qui partage est responsable, nomme et retire, sans jamais laisser le projet sans responsable', async () => {
    const { app, project, team } = await world();
    const profileId = team.profile('Budget', { budget: 'edit' });
    expect(await app.call('team.project', { projectId: project.id })).toMatchObject({ shared: false, mine: null, canManage: true });
    const shared = await app.call('team.shareProject', { projectId: project.id, access: [{ memberId: BO, access: { kind: 'profile', profileId } }] });
    expect(shared).toMatchObject({ shared: true, canManage: true, canNameOwners: true });
    expect([accessOf(shared, team.me), accessOf(shared, BO), accessOf(shared, ANA)]).toEqual([{ kind: 'owner' }, { kind: 'profile', profileId }, { kind: 'none' }]);
    await expect(app.call('team.shareProject', { projectId: project.id, access: [] })).rejects.toThrow('déjà partagé');
    await expect(app.call('team.setAccess', { projectId: project.id, memberId: team.me, access: { kind: 'none' } })).rejects.toThrow('son propre accès');
    const named = await app.call('team.setAccess', { projectId: project.id, memberId: BO, access: { kind: 'owner' } });
    expect(accessOf(named, BO)).toEqual({ kind: 'owner' });
    expect(accessOf(await app.call('team.setAccess', { projectId: project.id, memberId: BO, access: { kind: 'none' } }), BO)).toEqual({ kind: 'none' });
  });
  it('un administrateur ne laisse pas non plus un projet sans responsable', async () => {
    const { app, project, team } = await world({ admin: true });
    await app.call('team.shareProject', { projectId: project.id, access: [] });
    const leave = () => app.call('team.setAccess', { projectId: project.id, memberId: team.me, access: { kind: 'none' } });
    await expect(leave()).rejects.toThrow('aucun responsable');
    await app.call('team.setAccess', { projectId: project.id, memberId: BO, access: { kind: 'owner' } });
    expect(accessOf(await leave(), team.me)).toEqual({ kind: 'none' });
  });
  it('un collègue qui partage sa copie sans rien ouvrir à la personne ne limite pas le projet qu’elle tient', async () => {
    const { app, project, team } = await world();
    team.shareFromAna(project.id, { kind: 'none' });
    expect((await app.call('projects.get', { id: project.id })).project.teamRights).toBeUndefined();
    expect(await app.call('team.shareProject', { projectId: project.id, access: [] })).toMatchObject({ shared: true, canNameOwners: true });
    // Un accès donné puis retiré, lui, laisse le projet en lecture.
    const other = await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
    team.shareFromAna(other.id, { kind: 'owner' });
    team.write(DEVICE, [{ kind: 'access-set', project: scopeOf(other.id, DEVICE), memberId: team.me, access: { kind: 'none' }, cut: {} }]);
    expect((await app.call('projects.get', { id: other.id })).project.teamRights).toMatchObject({ owner: false, rights: { taches: 'read' } });
  });
  it('un projet partagé une seconde fois ne rouvre pas ses anciens accès', async () => {
    const { app, project, team } = await world();
    const profileId = team.profile('Budget', { budget: 'edit' });
    await app.call('team.shareProject', { projectId: project.id, access: [{ memberId: BO, access: { kind: 'profile', profileId } }] });
    expect(await app.call('team.unshareProject', { projectId: project.id })).toMatchObject({ shared: false });
    const again = await app.call('team.shareProject', { projectId: project.id, access: [{ memberId: ANA, access: { kind: 'profile', profileId } }] });
    expect([accessOf(again, BO), accessOf(again, ANA)]).toEqual([{ kind: 'none' }, { kind: 'profile', profileId }]);
  });
  it('un responsable nommé règle les accès, mais ne nomme personne et n’arrête pas le partage', async () => {
    const { app, project, team } = await world();
    team.shareFromAna(project.id, { kind: 'owner' });
    const profileId = team.profile('Budget', { budget: 'edit' });
    expect(await app.call('team.project', { projectId: project.id })).toMatchObject({ canManage: true, canNameOwners: false });
    await app.call('team.setAccess', { projectId: project.id, memberId: BO, access: { kind: 'profile', profileId } });
    await expect(app.call('team.setAccess', { projectId: project.id, memberId: BO, access: { kind: 'owner' } })).rejects.toThrow('nomment ou retirent un responsable');
    await expect(app.call('team.unshareProject', { projectId: project.id })).rejects.toThrow('arrêtent le partage');
  });
  it('un membre qui n’est pas responsable ne règle aucun accès ; un projet dans la corbeille ne se partage pas', async () => {
    const { app, project, team } = await world();
    team.share(project.id, everywhere('delete'));
    await expect(app.call('team.setAccess', { projectId: project.id, memberId: BO, access: { kind: 'none' } })).rejects.toThrow('personne responsable du projet');
    const other = await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
    await app.call('projects.delete', { id: other.id, rev: other.rev });
    await expect(app.call('team.shareProject', { projectId: other.id, access: [] })).rejects.toThrow('corbeille');
  });
  it('sans équipe, rien n’est limité et rien ne se partage', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Seul' });
    const project = await app.call('projects.create', { name: 'Libre', methodKey: 'builtin.simple' });
    expect((await app.call('projects.get', { id: project.id })).project.teamRights).toBeUndefined();
    expect(await app.call('team.project', { projectId: project.id })).toMatchObject({ shared: false, canManage: false });
    await expect(app.call('team.shareProject', { projectId: project.id, access: [] })).rejects.toThrow('pas d’équipe');
  });
});

describe('plusieurs projets ouverts d’un seul geste à une personne', () => {
  const three = async (o: { admin?: boolean } = {}) => {
    const w = await world(o);
    const others = [await w.app.call('projects.create', { name: 'Archives', methodKey: 'builtin.simple' }), await w.app.call('projects.create', { name: 'Accueil', methodKey: 'builtin.simple' })];
    const ids = [w.project, ...others].map((p) => p.id);
    for (const projectId of ids) await w.app.call('team.shareProject', { projectId, access: [] });
    const budget = { kind: 'profile' as const, profileId: w.team.profile('Budget', { budget: 'edit' }) };
    const given = () => Promise.all(ids.map(async (projectId) => accessOf(await w.app.call('team.project', { projectId }), BO)));
    return { ...w, ids, budget, given };
  };
  const none = { kind: 'none' as const };

  it('un seul lot, et le dernier choix vaut pour un projet cité deux fois ; rien à changer, rien ne part', async () => {
    const { app, team, ids, budget, given } = await three();
    const before = team.ops.length;
    const access = [{ projectId: ids[0]!, access: none }, ...ids.map((projectId) => ({ projectId, access: budget }))];
    await app.call('team.setMemberAccess', { memberId: BO, access });
    expect(await given()).toEqual([budget, budget, budget]);
    expect(team.ops).toHaveLength(before + 1);
    await app.call('team.setMemberAccess', { memberId: BO, access });
    expect(team.ops).toHaveLength(before + 1);
  });

  it('un projet refusé : aucun accès ne change', async () => {
    const { app, team, ids, budget, given } = await three();
    const fromAna = await app.call('projects.create', { name: 'Projet d’Ana', methodKey: 'builtin.simple' });
    team.shareFromAna(fromAna.id, { kind: 'owner' });
    const before = team.ops.length;
    const change = (projectId: string, access: typeof budget | { kind: 'owner' }) => app.call('team.setMemberAccess', { memberId: BO, access: [{ projectId: ids[0]!, access: budget }, { projectId, access }] });
    // Responsable, mais ce n'est pas lui qui a partagé : il ne nomme pas d'autre responsable.
    await expect(change(fromAna.id, { kind: 'owner' })).rejects.toThrow('nomment ou retirent un responsable');
    await expect(change(ids[1]!, { ...budget, profileId: fromAna.id })).rejects.toThrow('Ce profil n’existe plus.');
    // Simple membre du projet d'Ana : il n'en règle rien.
    team.shareFromAna(fromAna.id, budget);
    await expect(change(fromAna.id, budget)).rejects.toThrow('personne responsable du projet');
    expect(await given()).toEqual([none, none, none]);
    expect(team.ops).toHaveLength(before + 1); // le seul lot est celui d'Ana
  });

  it('le projet qui resterait sans responsable est nommé', async () => {
    const { app, team, ids } = await three({ admin: true });
    await app.call('team.setAccess', { projectId: ids[0]!, memberId: BO, access: { kind: 'owner' } });
    const before = team.ops.length;
    await expect(app.call('team.setMemberAccess', { memberId: team.me, access: [ids[0]!, ids[1]!].map((projectId) => ({ projectId, access: none })) })).rejects.toThrow('Il ne resterait aucun responsable pour « Archives ». Nommez d’abord une autre personne.');
    expect(team.ops).toHaveLength(before);
  });
});

describe('ce que la personne peut faire, dit par le projet', () => {
  it('le projet porte les droits de la personne ; la Lecture partout refuse tout geste, avec sa raison', async () => {
    const { app, project, team } = await world();
    team.share(project.id, { budget: 'edit' });
    const rights = (await app.call('projects.get', { id: project.id })).project.teamRights;
    expect(rights).toMatchObject({ owner: false, rights: { budget: 'edit', taches: 'read' } });
    expect((await app.call('projects.list', {})).find((p) => p.id === project.id)?.teamRights).toEqual(rights);
    team.share(project.id, {});
    await expect(app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'X', fields: {} })).rejects.toThrow(/lecture/i);
  });
});

describe('refus avant l’enregistrement', () => {
  const setup = async (cells: TeamProfileCells) => {
    const w = await world();
    const item = (await w.app.call('items.create', { projectId: w.project.id, typeKey: 'action', title: 'Trier les cartons', fields: {} })) as Item;
    const other = (await w.app.call('items.create', { projectId: w.project.id, typeKey: 'action', title: 'Louer un camion', fields: {} })) as Item;
    w.team.share(w.project.id, cells);
    return { ...w, item, other, titles: async () => (await w.app.call('items.list', { projectId: w.project.id })).filter((i) => !i.deletedAt).map((i) => i.title).sort() };
  };
  const RIGHT = /Modification|Suppression/;

  it('Tâches en Modification : créer et changer, pas supprimer ni archiver ; rien n’est écrit d’un geste refusé', async () => {
    const { app, project, item, titles } = await setup({ taches: 'edit' });
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Appeler', fields: {} });
    const changed = await app.call('items.update', { id: item.id, rev: item.rev, title: 'Trier' });
    await app.call('comment.add', { itemId: item.id, text: 'Fait à moitié' });
    await app.call('label.create', { projectId: project.id, name: 'Urgent', color: 'bleu' });
    const events = app.requireSession().db.all('SELECT id FROM events').length;
    await expect(app.call('items.delete', { id: item.id, rev: changed.rev })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/Suppression/) });
    await expect(app.call('board.archiveCards', { projectId: project.id, viewKey: 'kanban', itemIds: [item.id] })).rejects.toThrow(/Suppression/);
    await expect(app.call('items.create', { projectId: project.id, typeKey: 'risque', title: 'Pluie', fields: {} })).rejects.toThrow(RIGHT);
    expect(await titles()).toEqual(['Appeler', 'Louer un camion', 'Trier']);
    expect(app.requireSession().db.all('SELECT id FROM events')).toHaveLength(events);
  });
  it('Tâches en Suppression : la corbeille s’ouvre dans les deux sens', async () => {
    const { app, item, titles } = await setup({ taches: 'delete' });
    const gone = await app.call('items.delete', { id: item.id, rev: item.rev });
    expect(await titles()).toEqual(['Louer un camion']);
    await app.call('items.restore', { id: item.id, rev: (gone as Item | undefined)?.rev ?? item.rev + 1 });
    expect(await titles()).toHaveLength(2);
  });
  it('clôturer le projet reste à la personne responsable', async () => {
    const { app, project } = await setup(everywhere('delete'));
    const fresh = (await app.call('projects.get', { id: project.id })).project;
    await expect(app.call('projects.delete', { id: project.id, rev: fresh.rev })).rejects.toThrow('responsable');
    await expect(app.call('projects.close', { id: project.id, rev: fresh.rev, kind: 'approved', comment: 'Fini' })).rejects.toThrow('responsable');
  });
  it('un geste en plusieurs étapes est jugé en entier : rien n’en reste s’il est refusé', async () => {
    const { app, project, item, titles } = await setup({ taches: 'edit' });
    const { id } = await app.call('batch.begin');
    const inLot = (method: string, params: unknown) => app.invoke(method, params, { batch: id });
    expect(await inLot('items.create', { projectId: project.id, typeKey: 'action', title: 'Dans le lot', fields: {} })).toMatchObject({ ok: true });
    expect(await inLot('items.delete', { id: item.id, rev: item.rev })).toMatchObject({ ok: true });
    await expect(app.call('batch.commit', { id })).rejects.toThrow(/Suppression/);
    expect(await titles()).toEqual(['Louer un camion', 'Trier les cartons']);
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Ensuite', fields: {} });
    expect(await titles()).toHaveLength(3);
  });
});
