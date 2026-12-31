/** D-1378 : la page de suivi d'un déploiement montre ses vagues et ses sites, avant l'avancement, sans blocage ni raison. */
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { FollowOptions } from '../../src/core/contracts/api/reports';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const STEPS = ['preparation', 'livraison', 'installation', 'verification', 'mise_en_service'];

async function setup(methodKey = 'pret.deploiement') {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Essai' });
  const ready = METHOD_LIBRARY.filter((e) => e.definition.key === methodKey).at(-1);
  if (ready) await app.call('methods.importDefinition', { definition: ready.definition });
  const p = await app.call('projects.create', { name: 'Postes neufs', methodKey });
  for (const i of await app.call('items.list', { projectId: p.id })) await app.call('items.delete', { id: i.id, rev: i.rev });
  const add = (typeKey: string, title: string, fields: Record<string, string | string[]> = {}) => app.call('items.create', { projectId: p.id, typeKey, title, fields });
  const look = (options?: FollowOptions) => app.call('report.followPage', { projectId: p.id, ...(options ? { options } : {}) });
  return { app, projectId: p.id, add, look };
}

describe('Page de suivi d’un déploiement (D-1378)', () => {
  it('dit les vagues, les sites et leurs nombres ; un blocage reste dans l’équipe', async () => {
    const w = await setup();
    const wave = await w.add('vague_deploiement', 'Vague 1', { debut: '2027-02-01', fin: '2027-02-12' });
    await w.add('site_a_deployer', 'Site A', { vague: wave.id, ...Object.fromEntries(STEPS.map((s, i) => [`${s}_fait`, `2027-02-0${i + 1}`])) });
    const b = await w.add('site_a_deployer', 'Site B', { vague: wave.id, preparation_fait: '2027-02-02', livraison_prevu: '2027-02-05', mise_en_service_prevu: '2027-02-09', raison_blocage: 'Local fermé', etapes_sans_objet: ['verification'] });
    await w.app.call('items.transition', { id: b.id, rev: b.rev, to: 'bloque', comment: 'Local fermé' });
    await w.add('site_a_deployer', 'Site C', { livraison_prevu: '2027-03-01' });

    const { parts, options, content } = await w.look();
    expect(parts).toContain('rollout');
    expect(options.parts).toContain('rollout');
    const [waves, sites] = content.lists;
    expect(waves).toMatchObject({ part: 'rollout', label: 'Vagues', lines: [{ title: 'Vague 1', date: '2027-02-01', until: '2027-02-12', detail: '1 terminé sur 2' }] });
    expect(sites).toMatchObject({ part: 'rollout', summary: '1 terminé sur 3' });
    expect(sites!.lines.map((l) => [l.title, l.date, l.state, l.detail])).toEqual([
      ['Site A', '2027-02-05', 'Terminé', undefined],
      ['Site B', '2027-02-09', 'En cours', '1 étape faite sur 4'],
      // Sa mise en service n'est pas prévue : la page n'en promet aucune.
      ['Site C', null, 'À venir', undefined],
    ]);
    const seen = await w.look();
    const target = join(mkdtempSync(join(tmpdir(), 'suivi-')), 'Suivi.html');
    await w.app.call('report.followWrite', { projectId: w.projectId, options: { ...seen.options, hidden: [b.id] }, seen: seen.seen, targetPath: target });
    const html = readFileSync(target, 'utf8');
    for (const t of ['Vagues', 'du 01/02/2027 au 12/02/2027', '1 terminé sur 3', 'Site A']) expect(html, t).toContain(t);
    for (const t of ['Site B', 'Local fermé', 'Bloqué']) expect(html, t).not.toContain(t);
    expect(html.indexOf('Vagues')).toBeLessThan(html.indexOf('Avancement'));
  });

  it('une page déjà réglée ne montre pas les sites sans que la personne le demande ; un projet sans déploiement ne propose rien', async () => {
    const w = await setup();
    const site = await w.add('site_a_deployer', 'Site A');
    const before: FollowOptions = { message: '', parts: ['progress'], hidden: [] };
    const target = join(mkdtempSync(join(tmpdir(), 'suivi-')), 'Suivi.html');
    await w.app.call('report.followWrite', { projectId: w.projectId, options: before, seen: (await w.look(before)).seen, targetPath: target });
    expect((await w.look()).content.lists).toEqual([]);
    // Cochée plus tard, chaque ligne se relit avant de partir.
    expect((await w.look({ ...before, parts: ['rollout', 'progress'] })).added).toEqual([site.id]);

    env.cleanup();
    const simple = await setup('builtin.simple');
    const page = await simple.look();
    expect(page.parts).not.toContain('rollout');
    expect(page.content.lists.some((l) => l.part === 'rollout')).toBe(false);
  });
});
