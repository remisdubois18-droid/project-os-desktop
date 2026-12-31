/** D-1376, D-1377 : la date de l'événement tient l'étape du jour J ; un incident sait quand il est signalé, à résoudre et résolu. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { toIsoDate } from '../../src/core/domain/dates';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { performProjectCopy, type CopyCall } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Essai' });
});
afterEach(() => env.cleanup());

const callOf = (a: BackendApp): CopyCall => (m, p) => (a.call as (m: string, p?: unknown) => Promise<unknown>)(m, p);
const copyOf = async (sourceId: string, typeKeys: string[], dates: Parameters<typeof performProjectCopy>[1]['dates']) => {
  const out = await performProjectCopy(callOf(app), { sourceId, name: 'Copie', typeKeys, dates });
  expect(out.refusal).toBeNull();
  expect(out.result!.failure).toBeNull();
  return out.result!.project!.id;
};
const install = async (key: string, version: string) => app.call('methods.importDefinition', { definition: METHOD_LIBRARY.find((e) => e.definition.key === key && e.definition.version === version)!.definition });

describe('D-1376 — la date de l’événement', () => {
  const planned = async (id: string) => (await app.call('phases.overview', { projectId: id })).phases.find((p) => p.key === 'jour_j')?.plannedEnd ?? null;
  const sheet = async (id: string, fields: Record<string, string | null>) => app.call('projects.update', { id, rev: (await app.call('projects.get', { id })).project.rev, fields });

  it('donnée à la création, puis changée, elle porte la fin de l’étape « Jour J » ; une date choisie à la main reste', async () => {
    await install('pret.evenement', '1.2.0');
    const { id } = await app.call('projects.create', { name: 'Portes ouvertes', methodKey: 'pret.evenement', fields: { date_fin: '2027-03-12' } });
    expect(await planned(id)).toBe('2027-03-12');
    await sheet(id, { date_fin: '2027-03-19' });
    expect(await planned(id)).toBe('2027-03-19');
    await app.call('phases.plan', { projectId: id, phaseKey: 'jour_j', plannedEnd: '2027-03-20', previousPlannedEnd: '2027-03-19' });
    await sheet(id, { date_fin: '2027-04-02' });
    expect(await planned(id)).toBe('2027-03-20');
  });
  it('sans date à la création, elle se pose dès qu’elle est connue, et se retire avec elle', async () => {
    await install('pret.evenement', '1.2.0');
    const { id } = await app.call('projects.create', { name: 'Forum', methodKey: 'pret.evenement' });
    expect(await planned(id)).toBeNull();
    await sheet(id, { date_fin: '2027-05-04' });
    expect(await planned(id)).toBe('2027-05-04');
    await sheet(id, { date_fin: null });
    expect(await planned(id)).toBeNull();
  });
  it('copie décalée : la fiche et le jalon disent le même jour, et le jalon suit encore la fiche', async () => {
    await install('pret.evenement', '1.2.0');
    const { id } = await app.call('projects.create', { name: 'Salon', methodKey: 'pret.evenement', fields: { date_fin: '2027-03-12' } });
    const copy = await copyOf(id, [], { mode: 'shift', days: 364 });
    expect((await app.call('projects.get', { id: copy })).project.fields.date_fin).toBe('2028-03-10');
    expect(await planned(copy)).toBe('2028-03-10');
    await sheet(copy, { date_fin: '2028-03-17' });
    expect(await planned(copy)).toBe('2028-03-17');
    const same = await copyOf(id, [], { mode: 'keep' });
    expect(await planned(same)).toBe('2027-03-12');
    const cleared = await copyOf(id, [], { mode: 'clear' });
    expect([(await app.call('projects.get', { id: cleared })).project.fields.date_fin ?? null, await planned(cleared)]).toEqual([null, null]);
  });
  it('copie d’un projet dont la date a une valeur de départ dans la méthode : elle aboutit', async () => {
    const def = structuredClone(METHOD_LIBRARY.find((e) => e.definition.key === 'pret.evenement' && e.definition.version === '1.2.0')!.definition);
    def.key = 'essai.evenement';
    def.projectFields.find((f) => f.key === 'date_fin')!.defaultValue = '2027-01-15';
    await app.call('methods.importDefinition', { definition: def });
    const { id } = await app.call('projects.create', { name: 'Fête', methodKey: def.key });
    expect(await planned(id)).toBe('2027-01-15');
    await sheet(id, { date_fin: null });
    await app.call('phases.plan', { projectId: id, phaseKey: 'jour_j', plannedEnd: '2027-02-01', previousPlannedEnd: null });
    expect(await planned(await copyOf(id, [], { mode: 'keep' }))).toBe('2027-02-01');
  });
  it('projet passé à la version qui suit la date : le jalon vide la reçoit, et le retour à l’ancienne version reste permis', async () => {
    await install('pret.evenement', '1.1.0');
    await install('pret.evenement', '1.2.0');
    const p = await app.call('projects.create', { name: 'Gala', methodKey: 'pret.evenement', methodVersion: '1.1.0', fields: { date_fin: '2027-06-18' } });
    expect(await planned(p.id)).toBeNull();
    const { project, migration } = await app.call('projects.migrate', { id: p.id, rev: p.rev, toVersion: '1.2.0' });
    expect(await planned(p.id)).toBe('2027-06-18');
    await app.call('projects.revertMigration', { id: p.id, rev: project.rev, migrationId: migration.id });
    expect(await planned(p.id)).toBeNull();
    const again = (await app.call('projects.get', { id: p.id })).project;
    await app.call('phases.plan', { projectId: p.id, phaseKey: 'jour_j', plannedEnd: '2027-06-20', previousPlannedEnd: null });
    await app.call('projects.migrate', { id: p.id, rev: again.rev, toVersion: '1.2.0' });
    expect(await planned(p.id)).toBe('2027-06-20');
  });
});

describe('D-1377 — un incident daté', () => {
  const today = toIsoDate(new Date());
  const incident = async (fields: Record<string, string> = {}) => {
    await install('pret.services', '2.7.0');
    const p = await app.call('projects.create', { name: 'Messagerie', methodKey: 'pret.services' });
    return app.call('items.create', { projectId: p.id, typeKey: 'incident', title: 'Envoi impossible', fields });
  };

  it('signalé aujourd’hui d’office, ou le jour écrit ; un délai avant le signalement ne bloque pas', async () => {
    expect((await incident()).fields.signale_le).toBe(today);
    const p = (await app.call('projects.list', {}))[0]!;
    const make = (fields: Record<string, string>) => app.call('items.create', { projectId: p.id, typeKey: 'incident', title: 'X', fields });
    expect((await make({ signale_le: '2026-01-05' })).fields.signale_le).toBe('2026-01-05');
    expect((await make({ signale_le: '2026-01-05', a_resoudre_avant: '2026-01-04' })).fields.a_resoudre_avant).toBe('2026-01-04');
  });
  it('un incident copié ou repris d’ailleurs ne se dit pas signalé aujourd’hui', async () => {
    const old = await incident({ signale_le: '2026-01-05', a_resoudre_avant: '2026-01-07' });
    const copy = await copyOf(old.projectId, ['incident'], { mode: 'keep' });
    const [copied] = await app.call('items.list', { projectId: copy });
    expect(copied!.title).toBe('Envoi impossible');
    expect(copied!.fields.signale_le ?? null).toBeNull();
    const sourcePath = join(env.root, 'incidents.csv');
    writeFileSync(sourcePath, 'Titre;À résoudre avant le\nRepris du classeur;17/01/2026\n', 'utf8');
    const target = { target: { projectId: old.projectId }, sourcePath, typeKey: 'incident' };
    const seen = await app.call('imports.preview', target);
    expect(seen.rows.map((r) => [r.status, r.warnings])).toEqual([['create', []]]);
    await app.call('imports.execute', { ...target, fingerprint: seen.fingerprint });
    const taken = (await app.call('items.list', { projectId: old.projectId })).find((i) => i.title === 'Repris du classeur')!;
    expect([taken.fields.signale_le ?? null, taken.fields.a_resoudre_avant]).toEqual([null, '2026-01-17']);
  });
  it('résolu : le jour s’écrit seul, le temps passé et le délai tenu se calculent', async () => {
    const early = await incident({ signale_le: '2026-01-05', a_resoudre_avant: '2026-01-07', resolution: 'Serveur relancé' });
    const go = async (id: string, to: string) => app.call('items.transition', { id, rev: (await app.call('items.get', { id })).rev, to, comment: 'Fait' });
    await go(early.id, 'en_cours');
    const done = await go(early.id, 'resolu');
    expect(done.fields.resolu_le).toBe(today);
    const fixed = await app.call('items.update', { id: done.id, rev: done.rev, fields: { resolu_le: '2026-01-06' } });
    expect(fixed.fields).toMatchObject({ resolu_en: 1, delai_tenu: 'oui' });
    const late = await app.call('items.update', { id: done.id, rev: fixed.rev, fields: { resolu_le: '2026-01-09' } });
    expect(late.fields).toMatchObject({ resolu_en: 4, delai_tenu: 'non' });
  });
});
