/**
 * D-1091 : revenir à la version d'avant d'une méthode après avoir travaillé dans le projet. Le travail fait depuis reste ; ce que le
 * changement de version avait retiré est rendu, sauf là où quelqu'un a écrit entre-temps.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

/** Version 1.1.0 sans la description, sans la priorité « Haute » et sans le statut « Bloquée ». */
async function publishNext(edit: (def: MethodDefinition) => void = () => undefined): Promise<void> {
  const v2 = await app.call('methods.createDraft', { from: { key: 'org.evol', version: '1.0.0' } });
  const def = structuredClone(v2.definition);
  const action = def.objectTypes.find((t) => t.key === 'action')!;
  action.fields = action.fields.filter((f) => f.key !== 'description');
  action.fields.find((f) => f.key === 'priorite')!.options = [{ key: 'basse', label: 'Basse' }, { key: 'normale', label: 'Normale' }];
  delete action.roles?.description;
  const wf = def.workflows.find((w) => w.key === 'action')!;
  wf.states = wf.states.filter((s) => s.key !== 'bloquee');
  action.fields.push({ key: 'lieu', label: 'Lieu', type: 'text' });
  edit(def);
  await app.call('methods.updateDraft', { key: v2.key, version: v2.version, definition: def });
  await app.call('methods.publish', { key: v2.key, version: v2.version });
}

const rev = async (id: string) => (await app.call('projects.get', { id })).project.rev;

async function start() {
  const v1 = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.1.0' }, key: 'org.evol', name: 'Évolutive' });
  await app.call('methods.publish', { key: v1.key, version: v1.version });
  const p = await app.call('projects.create', { name: 'Évolution', methodKey: 'org.evol' });
  const make = async (title: string, description: string) => {
    const i = await app.call('items.create', { projectId: p.id, typeKey: 'action', title, fields: { priorite: 'haute', description } });
    return app.call('items.transition', { id: i.id, rev: i.rev, to: 'bloquee' });
  };
  const [a, b] = [await make('A', 'texte de A'), await make('B', 'texte de B')];
  await publishNext();
  const { migration } = await app.call('projects.migrate', { id: p.id, rev: await rev(p.id), toVersion: '1.1.0', stateMappings: { action: { bloquee: 'a_faire' } }, acceptDataLoss: true });
  return { p, a, b, migration };
}

describe('D-1091 : revenir à la version d’avant après avoir travaillé', () => {
  it('rend ce qui avait été retiré, garde le travail, et peut encore s’annuler', async () => {
    const { p, a, b, migration } = await start();
    expect((await app.call('projects.migrations', { id: p.id }))[0]).toMatchObject({ revertible: true });
    expect((await app.call('projects.migrations', { id: p.id }))[0]!.back).toBeUndefined();

    // Travail fait depuis : B change de priorité et de statut, C est nouveau et utilise le nouveau champ.
    const b1 = await app.call('items.get', { id: b.id });
    const b2 = await app.call('items.update', { id: b.id, rev: b1.rev, title: 'B retouché', fields: { priorite: 'basse' } });
    await app.call('items.transition', { id: b.id, rev: b2.rev, to: 'annulee' });
    const c = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'C', fields: { lieu: 'Hall', priorite: 'normale' } });

    const [record] = await app.call('projects.migrations', { id: p.id });
    expect(record).toMatchObject({ id: migration.id, revertible: false, back: { key: 'org.evol', version: '1.0.0' } });
    const plan = await app.call('projects.migrationPlan', { id: p.id, toVersion: '1.0.0', back: migration.id });
    expect(plan.blocking).toEqual([]);
    expect(plan.stateMappings).toEqual([]);
    expect(plan.dataLoss.map((d) => [d.ref, d.field, d.value])).toEqual([[c.ref, 'lieu', 'Hall']]);
    expect(plan.givenBack!.map((g) => `${g.ref} ${g.label} ${g.shown}`).sort()).toEqual([
      `${a.ref} Description texte de A`,
      `${a.ref} Priorité Haute`,
      `${a.ref} Statut Bloquée`,
      `${b.ref} Description texte de B`,
    ]);
    // Rien n'est écrit par l'examen ; la perte du nouveau champ se confirme.
    expect((await app.call('items.get', { id: a.id })).fields.description).toBeUndefined();
    await expect(app.call('projects.migrate', { id: p.id, rev: await rev(p.id), toVersion: '1.0.0', back: migration.id })).rejects.toMatchObject({ code: 'VALIDATION' });

    const done = await app.call('projects.migrate', { id: p.id, rev: await rev(p.id), toVersion: '1.0.0', back: migration.id, acceptDataLoss: true });
    expect(done.project.methodVersion).toBe('1.0.0');
    expect(await app.call('items.get', { id: a.id })).toMatchObject({ state: 'bloquee', fields: { description: 'texte de A', priorite: 'haute' } });
    expect(await app.call('items.get', { id: b.id })).toMatchObject({ title: 'B retouché', state: 'annulee', fields: { description: 'texte de B', priorite: 'basse' } });
    expect(await app.call('items.get', { id: c.id })).toMatchObject({ title: 'C', fields: { priorite: 'normale' } });
    const [ev] = await app.call('history.list', { entityId: a.id, limit: 1 });
    expect(ev!.changes).toContainEqual({ field: 'fields.description', before: null, after: 'texte de A' });

    // Le retour est un changement de version comme un autre : il s'annule tant que rien n'a bougé.
    expect(done.migration.revertible).toBe(true);
    await app.call('projects.revertMigration', { id: p.id, rev: done.project.rev, migrationId: done.migration.id });
    expect((await app.call('items.get', { id: c.id })).fields.lieu).toBe('Hall');
    expect((await app.call('projects.migrations', { id: p.id })).find((m) => m.id === migration.id)).toMatchObject({ back: { version: '1.0.0' } });
  });

  it('ne remplace pas ce qui a été touché puis remis comme le passage l’avait laissé', async () => {
    const { p, a, migration } = await start();
    const first = await app.call('items.get', { id: a.id });
    const filled = await app.call('items.update', { id: a.id, rev: first.rev, fields: { priorite: 'normale' } });
    const emptied = await app.call('items.update', { id: a.id, rev: filled.rev, fields: { priorite: null } });
    const moved = await app.call('items.transition', { id: a.id, rev: emptied.rev, to: 'en_cours' });
    await app.call('items.transition', { id: a.id, rev: moved.rev, to: 'a_faire' });
    await app.call('projects.migrate', { id: p.id, rev: await rev(p.id), toVersion: '1.0.0', back: migration.id });
    const item = await app.call('items.get', { id: a.id });
    expect(item.state).toBe('a_faire');
    expect(item.fields.priorite).toBeUndefined();
    expect(item.fields.description).toBe('texte de A');
  });

  it('fonctionne vers une version archivée, un élément supprimé définitivement compris', async () => {
    const { p, a, b, migration } = await start();
    const now = await app.call('items.get', { id: b.id });
    await app.call('items.delete', { id: b.id, rev: now.rev });
    await app.call('methods.deprecate', { key: 'org.evol', version: '1.0.0', reason: 'Remplacée' });
    await expect(app.call('projects.migrationPlan', { id: p.id, toVersion: '1.0.0' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('projects.migrate', { id: p.id, rev: await rev(p.id), toVersion: '1.0.0', back: migration.id });
    expect((await app.call('items.get', { id: a.id })).fields.description).toBe('texte de A');
  });

  it('revient d’une copie à la méthode d’origine ; un autre changement que le dernier est refusé', async () => {
    const { p, migration } = await start();
    const copy = await app.call('methods.createDraft', { from: { key: 'org.evol', version: '1.1.0' }, key: 'org.copie', name: 'Copie' });
    await app.call('methods.publish', { key: copy.key, version: copy.version });
    const second = await app.call('projects.migrate', { id: p.id, rev: await rev(p.id), toKey: 'org.copie', toVersion: copy.version });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Après' });
    await expect(app.call('projects.migrationPlan', { id: p.id, toVersion: '1.0.0', back: migration.id })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('projects.migrate', { id: p.id, rev: await rev(p.id), toVersion: '1.0.0', back: second.migration.id })).rejects.toMatchObject({ code: 'CONFLICT' });
    const back = await app.call('projects.migrate', { id: p.id, rev: await rev(p.id), toVersion: '1.1.0', back: second.migration.id });
    expect(back.project).toMatchObject({ methodKey: 'org.evol', methodVersion: '1.1.0' });
    expect((await app.call('items.list', { projectId: p.id })).length).toBe(3);
  });

  it('une case laissée vide, calculée par la version suivante, revient vide, et c’est annoncé (D-1279)', async () => {
    const v1 = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.1.0' }, key: 'org.calcul', name: 'Calcul' });
    const premiere = structuredClone(v1.definition);
    premiere.objectTypes.find((t) => t.key === 'action')!.fields.push({ key: 'suivi', label: 'À suivre', type: 'boolean' }, { key: 'jour', label: 'Jour dit', type: 'text' });
    await app.call('methods.updateDraft', { key: v1.key, version: v1.version, definition: premiere });
    await app.call('methods.publish', { key: v1.key, version: v1.version });
    const p = await app.call('projects.create', { name: 'Calculs', methodKey: v1.key });
    const item = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'A', fields: { jour: '2027-03-04' } });
    const v2 = await app.call('methods.createDraft', { from: { key: v1.key, version: v1.version } });
    const seconde = structuredClone(v2.definition);
    const champs = seconde.objectTypes.find((t) => t.key === 'action')!.fields;
    champs.find((f) => f.key === 'suivi')!.formula = { value: true };
    champs.find((f) => f.key === 'jour')!.type = 'date';
    await app.call('methods.updateDraft', { key: v2.key, version: v2.version, definition: seconde });
    await app.call('methods.publish', { key: v2.key, version: v2.version });
    const { migration } = await app.call('projects.migrate', { id: p.id, rev: await rev(p.id), toVersion: v2.version });
    expect((await app.call('items.get', { id: item.id })).fields).toMatchObject({ suivi: true, jour: '2027-03-04' });
    // Un travail fait depuis : le retour simple n'est plus possible, le retour après travail l'est.
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'B' });

    const plan = await app.call('projects.migrationPlan', { id: p.id, toVersion: v1.version, back: migration.id });
    expect(plan.givenBack!.map((g) => `${g.ref} ${g.label} ${g.shown}`)).toEqual([`${item.ref} À suivre vide`, `${item.ref} Jour dit 2027-03-04`]);
    await app.call('projects.migrate', { id: p.id, rev: await rev(p.id), toVersion: v1.version, back: migration.id, acceptDataLoss: true });
    const { fields } = await app.call('items.get', { id: item.id });
    expect(fields.jour).toBe('2027-03-04');
    expect('suivi' in fields).toBe(false);
  });
});
