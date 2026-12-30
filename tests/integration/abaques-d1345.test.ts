/** D-1345 à D-1347 — un abaque est un modèle de l'espace : gardé, corrigé, versionné, exporté, proposé à l'équipe. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { WorkTemplateContent } from '../../src/core/work-templates';
import { testEnv, type TestEnv } from '../helpers/backend';
import { ana, equipeAssemblee, projetPartage, tour } from '../helpers/equipe-assemblee';

const grid = (load: number): WorkTemplateContent => ({ kind: 'abacus', unit: 'j', note: '', sizes: ['Petite', 'Grande'], levels: ['Simple'], loads: [[load], [null]] });

describe('sur un ordinateur', () => {
  let env: TestEnv;
  let app: BackendApp;
  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  });
  afterEach(() => env.cleanup());

  it('se garde, se corrige, revient à une version, s’exporte et se relit', async () => {
    const made = await app.call('worktemplate.create', { title: 'Écrans', content: grid(1) });
    expect(made).toMatchObject({ kind: 'abacus', parts: 2, shared: false });
    expect(await app.call('worktemplate.list', { kind: 'abacus' })).toHaveLength(1);
    expect(await app.call('worktemplate.list', { kind: 'page' })).toEqual([]);
    await app.call('worktemplate.update', { id: made.id, content: grid(2), rev: made.rev });
    const [kept] = await app.call('template.versions', { family: 'work', id: made.id });
    expect((await app.call('template.readVersion', { versionId: kept!.id })).outline).toContain('Petite : Simple 1 j');
    const said = JSON.stringify(app.currentSession!.db.all("SELECT data FROM events WHERE entity_kind = 'work_template'"));
    expect(said).toContain('Abaque « Écrans » créé');
    const filePath = join(env.workspacesDir, 'ecrans.posmodele');
    await app.call('template.exportFile', { family: 'work', id: made.id, targetPath: filePath });
    expect(readFileSync(filePath, 'utf8')).toContain('Petite : Simple 2 j');
    expect(await app.call('template.readFile', { filePath })).toMatchObject({ title: 'Écrans' });
  });

  it('une grille incohérente est refusée, avec sa raison', async () => {
    const wrong = { kind: 'abacus', unit: 'j', note: '', sizes: ['Petite', 'petite'], levels: ['Simple'], loads: [[1], [2]] } as WorkTemplateContent;
    await expect(app.call('worktemplate.create', { title: 'X', content: wrong })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('deux tailles') });
    expect(await app.call('worktemplate.list', {})).toEqual([]);
  });
});

describe('dans une équipe', () => {
  equipeAssemblee();
  it('proposé à l’équipe, il arrive chez les collègues ; deux corrections en même temps se lisent dans « À vérifier »', async () => {
    const { bo } = await projetPartage();
    const m = await ana.call('worktemplate.create', { title: 'Écrans', content: grid(1) });
    await tour(ana, bo);
    expect(await bo.call('worktemplate.list', {})).toEqual([]);
    const s = await ana.call('worktemplate.share', { id: m.id });
    await tour(ana, bo);
    const chezBo = await bo.call('worktemplate.read', { id: m.id });
    expect(chezBo.content).toEqual(grid(1));
    await ana.call('worktemplate.update', { id: m.id, content: grid(3), rev: s.rev });
    await bo.call('worktemplate.update', { id: m.id, content: grid(5), rev: chezBo.rev });
    await tour(ana, bo, ana, bo);
    const vus = JSON.stringify(await ana.call('team.review', {}));
    expect(vus).toContain('Petite : Simple 3 j');
    expect(vus).toContain('Petite : Simple 5 j');
  }, 120_000);
});
