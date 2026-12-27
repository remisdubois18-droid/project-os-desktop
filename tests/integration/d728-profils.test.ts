/** D-728 à D-730 (UC-18, UC-16) : profils à pourvoir, compétences, profil confié à une personne ; contre la vraie partie locale. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';
import { nameEverywhere } from '../helpers/noms-partout';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const METHOD = pilotageSimpleMethod();
const DEV = 'Développeur';

async function world() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await a.call('methods.importDefinition', { definition: METHOD });
  return a;
}
const card = async (a: BackendApp, name: string) => (await a.call('people.list')).people.find((p) => p.name === name)!;
const person = async (a: BackendApp, name: string) => (await a.call('people.add', { name })).people.find((p) => p.name === name)!.id;
const profile = async (a: BackendApp, name = DEV) => (await a.call('people.ensureProfile', { name })).people.find((p) => p.name === name)!.id;
const project = async (a: BackendApp, name: string) => (await a.call('projects.create', { name, methodKey: METHOD.key, fields: {} })).id;
const action = (a: BackendApp, projectId: string, title: string, responsable: string) => a.call('items.create', { projectId, typeKey: 'action', title, fields: { responsable, charge: 5 } });
const who = async (a: BackendApp, id: string) => (await a.call('items.get', { id })).fields.responsable;

describe('D-728 : profils à pourvoir', () => {
  it('s’inscrit, se redemande sans doublon, et refuse le nom d’une personne', async () => {
    const a = await world();
    const id = await profile(a);
    expect(await profile(a)).toBe(id);
    expect((await a.call('people.list')).people).toEqual([{ id, name: DEV, aliases: [], me: false, profile: true }]);
    await person(a, 'Nadia');
    await expect(a.call('people.ensureProfile', { name: 'Nadia' })).rejects.toThrow('déjà une personne');
  });

  it('se choisit comme une personne dès la création, dans le même lot', async () => {
    const a = await world();
    const { id: batch } = ((await a.invoke('batch.begin', {})) as { data: { id: string } }).data;
    expect(await a.invoke('people.ensureProfile', { name: DEV }, { batch })).toMatchObject({ ok: true });
    const made = (await a.invoke('projects.create', { name: 'Alpha', methodKey: METHOD.key, fields: {} }, { batch })) as { ok: true; data: { id: string } };
    expect(await a.invoke('items.create', { projectId: made.data.id, typeKey: 'action', title: 'Coder', fields: { responsable: DEV } }, { batch })).toMatchObject({ ok: true });
    expect(await a.invoke('batch.commit', { id: batch }, { batch })).toMatchObject({ ok: true });
    expect(await card(a, DEV)).toMatchObject({ profile: true });
    expect((await a.call('people.list')).people).toHaveLength(1);
  });

  it('devient une personne et inversement, sauf « moi »', async () => {
    const a = await world();
    const id = await profile(a);
    await expect(a.call('people.setMe', { id })).rejects.toThrow('n’est encore personne');
    expect((await a.call('people.setProfile', { id, profile: false })).people[0]!.profile).toBeUndefined();
    await a.call('people.setMe', { id });
    await expect(a.call('people.setProfile', { id, profile: true })).rejects.toThrow('est la vôtre');
  });

  it('ne se fusionne pas avec une personne, ne note pas d’heures', async () => {
    const a = await world();
    const id = await profile(a);
    const nadia = await person(a, 'Nadia');
    await expect(a.call('people.merge', { keep: 'Nadia', absorb: DEV, confirmed: true })).rejects.toThrow('ne se fusionne pas');
    await expect(a.call('people.merge', { keep: DEV, absorb: 'Nadia', confirmed: true })).rejects.toThrow('ne se fusionne pas');
    const p = await project(a, 'Alpha');
    const item = await action(a, p, 'Coder', DEV);
    const entries = [{ itemId: item.id, day: '2026-11-16', quantity: 1 }];
    await expect(a.call('timesheets.setFor', { projectId: p, personId: id, entries })).rejects.toThrow('profil à pourvoir');
    await a.call('timesheets.setFor', { projectId: p, personId: nadia, entries });
  });
});

describe('D-728 : cas repris d’une relecture', () => {
  it('redemandé sous son ancien nom, rien ne change ; son propre nom et une personne qui a noté des heures sont refusés', async () => {
    const a = await world();
    const id = await profile(a);
    await a.call('people.rename', { id, name: 'Développeur web' });
    expect((await a.call('people.ensureProfile', { name: DEV })).people.map((p) => p.name)).toEqual(['Développeur web']);
    await expect(a.call('people.ensureProfile', { name: a.requireSession().actor.name })).rejects.toThrow('votre nom');
    const nadia = await person(a, 'Nadia');
    const p = await project(a, 'Alpha');
    const item = await action(a, p, 'Coder', 'Nadia');
    await a.call('timesheets.setFor', { projectId: p, personId: nadia, entries: [{ itemId: item.id, day: '2026-11-16', quantity: 1 }] });
    await expect(a.call('people.setProfile', { id: nadia, profile: true })).rejects.toThrow('déjà noté des heures');
  });

  it('défaire la fusion de deux profils rend un profil', async () => {
    const a = await world();
    const [dev, web] = [await profile(a), await profile(a, 'Web')];
    await a.call('people.rename', { id: web, name: 'Intégrateur' });
    await a.call('people.merge', { keep: DEV, absorb: 'Intégrateur', confirmed: true });
    await a.call('people.unmerge', { id: dev, alias: 'Intégrateur' });
    expect((await a.call('people.list')).people.map((p) => [p.name, p.profile])).toEqual([[DEV, true], ['Intégrateur', true]]);
  });

  it('un élément à la corbeille change de personne en entier ; il ne compte pas dans ce que le projet attend', async () => {
    const a = await world();
    const [dev, nadia] = [await profile(a), await person(a, 'Nadia')];
    const alpha = await project(a, 'Alpha');
    const [gone, kept] = [await action(a, alpha, 'Jeté', DEV), await action(a, alpha, 'Coder', DEV)];
    await a.call('resources.assign', { projectId: alpha, itemId: gone.id, parts: [{ personId: dev, percent: 60 }] });
    await a.call('items.delete', { id: gone.id, rev: (await a.call('items.get', { id: gone.id })).rev });
    expect((await a.call('people.openProfiles'))[0]!.projects[0]).toMatchObject({ items: 1, assignments: 0 });
    await a.call('people.fillProfile', { projectId: alpha, from: dev, to: nadia });
    expect([await who(a, gone.id), await who(a, kept.id)]).toEqual(['Nadia', 'Nadia']);
    expect(a.requireSession().db.all('SELECT person_id, percent FROM resources_assignments')).toEqual([{ person_id: nadia, percent: 60 }]);
  });

  it('les rôles de tous les projets se lisent une seule fois, quel que soit le nombre de projets et de profils', async () => {
    const a = await world();
    for (const n of ['A', 'B', 'C', 'D']) await project(a, n);
    for (const n of ['P1', 'P2', 'P3']) await profile(a, n);
    const { db } = a.requireSession();
    const all = vi.spyOn(db, 'all');
    await a.call('people.openProfiles');
    expect(all.mock.calls.filter(([sql]) => sql.includes('role_assignments IS NOT NULL'))).toHaveLength(1);
  });
});

describe('D-729 : compétences', () => {
  it('remplacées en entier, écrites comme ailleurs, réunies par une fusion, effacées avec la fiche', async () => {
    const a = await world();
    const [nadia, bruno] = [await person(a, 'Nadia Benali'), await person(a, 'Bruno')];
    await a.call('people.setSkills', { id: nadia, skills: ['Java', 'SQL'] });
    await a.call('people.setSkills', { id: bruno, skills: ['java', 'Réseau', 'JAVA'] });
    expect((await card(a, 'Bruno')).skills).toEqual(['Java', 'Réseau']);
    // Seule fiche à l'écrire : la nouvelle écriture vaut.
    await a.call('people.setSkills', { id: bruno, skills: ['réseau', 'Java'] });
    expect((await card(a, 'Bruno')).skills).toEqual(['Java', 'réseau']);
    await a.call('people.merge', { keep: 'Nadia Benali', absorb: 'Bruno', confirmed: true });
    expect((await card(a, 'Nadia Benali')).skills).toEqual(['Java', 'réseau', 'SQL']);
    await a.call('people.setSkills', { id: nadia, skills: [] });
    expect((await card(a, 'Nadia Benali')).skills).toBeUndefined();
    await a.call('people.setSkills', { id: nadia, skills: ['SQL'] });
    await a.call('people.remove', { id: nadia });
    expect(a.requireSession().db.all('SELECT * FROM people_skills')).toEqual([]);
    await expect(a.call('people.setSkills', { id: nadia, skills: ['SQL'] })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('n’entrent pas dans le Journal, et se lisent dans « Tout ce qui la concerne »', async () => {
    const a = await world();
    const id = await person(a, 'Nadia');
    await a.call('people.setSkills', { id, skills: ['Soudure'] });
    expect(JSON.stringify(a.requireSession().db.all('SELECT data, changes FROM events'))).not.toContain('Soudure');
    expect(JSON.stringify(await a.call('people.everything', { id }))).toContain('Soudure');
  });
});

describe('D-730 : confier un profil', () => {
  it('remplace le profil dans un seul projet, éléments terminés et parts compris', async () => {
    const a = await world();
    const [dev, nadia] = [await profile(a), await person(a, 'Nadia')];
    const [alpha, beta] = [await project(a, 'Alpha'), await project(a, 'Beta')];
    const [coder, ailleurs] = [await action(a, alpha, 'Coder', DEV), await action(a, beta, 'Coder aussi', DEV)];
    await a.call('resources.assign', { projectId: alpha, itemId: coder.id, parts: [{ personId: dev, percent: 60 }, { personId: nadia, percent: 30 }] });
    expect(await a.call('people.openProfiles')).toEqual([
      {
        personId: dev,
        projects: [
          { projectId: alpha, name: 'Alpha', items: 1, elsewhere: 0, assignments: 1, writable: true },
          { projectId: beta, name: 'Beta', items: 1, elsewhere: 0, assignments: 0, writable: true },
        ],
      },
    ]);
    const left = await a.call('people.fillProfile', { projectId: alpha, from: dev, to: nadia });
    expect(left[0]!.projects.map((p) => p.name)).toEqual(['Beta']);
    expect([await who(a, coder.id), await who(a, ailleurs.id)]).toEqual(['Nadia', DEV]);
    expect((await a.call('resources.project', { projectId: alpha })).items.find((i) => i.itemId === coder.id)!.parts).toEqual([{ personId: nadia, name: 'Nadia', percent: 90 }]);
    expect(await card(a, DEV)).toMatchObject({ id: dev, profile: true });
    const log = a.requireSession().db.all<{ data: string }>("SELECT data FROM events WHERE action = 'people.profile_filled'");
    expect(log.map((e) => JSON.parse(e.data).summary)).toEqual([`Profil « ${DEV} » confié à « Nadia »`]);
    await expect(a.call('people.fillProfile', { projectId: alpha, from: dev, to: nadia })).rejects.toThrow('n’est plus cité');
  });

  it('partout où le projet citait le profil ; le portefeuille et les recherches gardées ne changent pas', async () => {
    const a = await world();
    const dev = await profile(a);
    // Un profil ne note pas d'heures ; l'arbitrage et la demande de visa restent des traces de ce qui a été dit.
    const own = new Set(['temps passé', 'arbitrage', 'visa', 'sondage']);
    const { projectId } = await nameEverywhere(a, (place) => (own.has(place) ? `Autre ${place}` : DEV));
    const nadia = await person(a, 'Nadia');
    const db = a.requireSession().db;
    const cited = (table: string) => db.all<Record<string, unknown>>(`SELECT * FROM ${table}`).filter((r) => JSON.stringify(r).includes(DEV)).length;
    const all = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '%fts%'").map((t) => t.name);
    const before = new Map(all.map((t) => [t, cited(t)]));
    await a.call('people.fillProfile', { projectId, from: dev, to: nadia });
    const kept = all.filter((t) => cited(t) > 0 && t !== 'events');
    expect(kept).toEqual(['proposals', 'portfolio_programs', 'portfolio_goals', 'portfolio_requests', 'ui_preferences', 'workcal_people', 'people']);
    for (const t of kept) expect([t, cited(t)]).toEqual([t, before.get(t)]);
  }, 60_000);

  it('refuse une fiche qui n’est pas un profil, un autre profil, un projet clôturé, et ne change alors rien', async () => {
    const a = await world();
    const [dev, test, nadia] = [await profile(a), await profile(a, 'Architecte'), await person(a, 'Nadia')];
    const alpha = await project(a, 'Alpha');
    const item = await action(a, alpha, 'Coder', DEV);
    await expect(a.call('people.fillProfile', { projectId: alpha, from: nadia, to: dev })).rejects.toThrow('n’est plus un profil');
    await expect(a.call('people.fillProfile', { projectId: alpha, from: dev, to: test })).rejects.toThrow('Choisissez une personne');
    const { project: p } = await a.call('projects.get', { id: alpha });
    await a.call('projects.close', { id: alpha, rev: p.rev, kind: 'approved', comment: 'Fini' });
    expect((await a.call('people.openProfiles')).find((o) => o.personId === dev)!.projects).toMatchObject([{ name: 'Alpha', writable: false }]);
    await expect(a.call('people.fillProfile', { projectId: alpha, from: dev, to: nadia })).rejects.toMatchObject({ code: expect.any(String) });
    expect(await who(a, item.id)).toBe(DEV);
  });

  it('ni le profil ni la personne ne sont nommés dans la copie sans noms', async () => {
    const a = await world();
    const [dev, nadia] = [await profile(a, 'Xaboq Zuboq'), await person(a, 'Xakiq Zukiq')];
    const alpha = await project(a, 'Alpha');
    await action(a, alpha, 'Coder', 'Xaboq Zuboq');
    await a.call('people.fillProfile', { projectId: alpha, from: dev, to: nadia });
    const db = a.requireSession().db;
    db.run("UPDATE items SET fields = '{}'");
    for (const t of ['people_aliases', 'people_cited', 'people_skills', 'people']) db.run(`DELETE FROM ${t}`);
    const destination = join(env!.root, 'copie.json');
    await a.call('backup.exportData', { destination, plain: true, privacy: { anonymizeOthers: true } });
    expect(readFileSync(destination, 'utf8')).not.toMatch(/Zuboq|Zukiq/);
  });
});
