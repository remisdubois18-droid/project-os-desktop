/** D-1376, D-1377 : la date de l'événement tient l'étape du jour J ; un incident sait quand il est signalé, à résoudre et résolu. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { toIsoDate } from '../../src/core/domain/dates';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Essai' });
});
afterEach(() => env.cleanup());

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
});

describe('D-1377 — un incident daté', () => {
  const today = toIsoDate(new Date());
  const incident = async (fields: Record<string, string> = {}) => {
    await install('pret.services', '2.7.0');
    const p = await app.call('projects.create', { name: 'Messagerie', methodKey: 'pret.services' });
    return app.call('items.create', { projectId: p.id, typeKey: 'incident', title: 'Envoi impossible', fields });
  };

  it('signalé aujourd’hui d’office, ou le jour écrit ; un délai avant le signalement est refusé', async () => {
    expect((await incident()).fields.signale_le).toBe(today);
    const p = (await app.call('projects.list', {}))[0]!;
    const make = (fields: Record<string, string>) => app.call('items.create', { projectId: p.id, typeKey: 'incident', title: 'X', fields });
    expect((await make({ signale_le: '2026-01-05' })).fields.signale_le).toBe('2026-01-05');
    await expect(make({ signale_le: '2026-01-05', a_resoudre_avant: '2026-01-04' })).rejects.toMatchObject({ code: 'VALIDATION' });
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
