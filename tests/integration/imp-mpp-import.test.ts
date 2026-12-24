/**
 * IMP-MPP (UC-06) — `.mpp` lu par l'assistant d'import comme le `.xml` et le `.mpx` (`imports.preview`,
 * `imports.execute`) : mêmes correspondances, contrôles, empreinte et traces. Les titres portent les marques de preuve de
 * la matrice (`formats:mpp:preview`, `formats:mpp:import`).
 *
 * Exige le composant préparé et les fichiers d'essai de MPXJ (`npm run prepare:mpp -- --echantillons`, JDK 21) ; absents,
 * les essais réels s'ignorent (rien n'est prouvé) ; PROJECT_OS_REQUIRE_MPP=1 en fait un échec. Fichiers d'essai jamais
 * versionnés (docs/formats/MPP.md).
 */
import { copyFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, type TestContext } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportSettings } from '../../src/core/contracts/api/imports';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const samples = resolve('build/mpp-echantillons');
function requireMpp(context: TestContext): void {
  if (existsSync(join(resolve('build/mpp'), 'component.json')) && existsSync(join(samples, 'mpp14relations.mpp'))) return;
  const why = 'composant .mpp ou fichiers d’essai absents (build/mpp, build/mpp-echantillons ; npm run prepare:mpp -- --echantillons, JDK 21)';
  if (process.env.PROJECT_OS_REQUIRE_MPP === '1') throw new Error(`PROJECT_OS_REQUIRE_MPP=1 : ${why}.`);
  context.skip(`${why} : essai .mpp réel non exécuté, rien n’est prouvé`);
}

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach((context) => requireMpp(context));
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Plannings fictifs' });
  const method = pilotageSimpleMethod();
  method.objectTypes.find((t) => t.key === 'action')!.fields.push(
    { key: 'predecesseurs', label: 'Prédécesseurs', type: 'text' },
    { key: 'liens_types', label: 'Types des liens', type: 'text' },
    { key: 'liens_decalages', label: 'Décalages des liens', type: 'text' },
  );
  await app.call('methods.importDefinition', { definition: method });
  projectId = (await app.call('projects.create', { name: 'Reprise', methodKey: method.key })).id;
});
afterEach(() => env?.cleanup());

const preview = (sourcePath: string, settings?: ImportSettings) =>
  app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action', ...(settings ? { settings } : {}) });
const actions = async () => (await app.call('items.list', { projectId })).filter((i) => i.typeKey === 'action');
const copy = (name: string, as = name) => { const p = join(env.root, as); copyFileSync(join(samples, name), p); return p; };
const TARGETS: Record<string, string> = { Nom: 'title', Début: 'field:debut', Fin: 'field:echeance', Prédécesseurs: 'field:predecesseurs', 'Types des liens': 'field:liens_types', 'Décalages des liens': 'field:liens_decalages' };

describe('.mpp par l’assistant d’import', () => {
  it.each(['mpp9relations.mpp', 'mpp12relations.mpp', 'mpp14relations.mpp'])('%s : tâches lues (formats:mpp:preview) puis importées avec dates et liens typés (formats:mpp:import)', async (name) => {
    const path = copy(name, 'planning.mpp');
    const p = await preview(path);
    expect(p.source).toMatchObject({ fileName: 'planning.mpp', sheets: ['Tâches', 'Ressources'], sheet: 'Tâches', dataRows: 5 });
    expect(p.problems).toEqual([]);
    expect(p.columns.map((c) => c.header)).toEqual(expect.arrayContaining(['Nom', 'Début', 'Fin', 'Durée (h)', 'Jalon', 'Prédécesseurs', 'Types des liens', 'Décalages des liens', 'Noms des ressources']));
    const mapping = p.columns.map((c) => TARGETS[c.header] ?? '');
    const p2 = await preview(path, { mapping });
    expect(p2.problems).toEqual([]);
    const batch = await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', fingerprint: p2.fingerprint, settings: { mapping } });
    expect(batch.counts).toMatchObject({ created: 5, error: 0 });
    const byTitle = new Map((await actions()).map((i) => [i.title, i.fields]));
    expect(byTitle.get('Task 1')).toMatchObject({ debut: '2006-09-21', echeance: '2006-09-21' });
    expect(byTitle.get('Task 3')).toMatchObject({ predecesseurs: '2SS', liens_types: 'SS', liens_decalages: '+1 j' });
    expect(byTitle.get('Task 4')).toMatchObject({ predecesseurs: '3FF', liens_types: 'FF', liens_decalages: '0 j' });
    expect(byTitle.get('Task 5')).toMatchObject({ predecesseurs: '4SF', liens_types: 'SF' });
  });

  it('table des ressources d’un .mpp (Project 98) choisie comme une feuille (formats:mpp:preview)', async () => {
    const path = copy('sample98.mpp');
    const r = await preview(path, { sheet: 'Ressources' });
    expect(r.source.sheet).toBe('Ressources');
    // Dans un planning, « N° » est un numéro de ligne, jamais une référence : seul le nom est proposé.
    expect(r.rows.map((x) => x.cells[0]?.raw)).toEqual(['First Resource', 'Second Resource']);
    expect(r.columns.map((c) => c.header)).toContain('Initiales');
    expect((await preview(path, { sheet: 'Autre' })).problems).toContainEqual(expect.stringContaining('Table inconnue'));
  });

  it('fichier modifié entre l’aperçu et l’import : empreinte différente, rien n’est importé', async () => {
    const path = copy('mpp9relations.mpp', 'planning.mpp');
    const p = await preview(path);
    const mapping = p.columns.map((c) => TARGETS[c.header] ?? '');
    const p2 = await preview(path, { mapping });
    copyFileSync(join(samples, 'mpp14relations.mpp'), path);
    await expect(app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', fingerprint: p2.fingerprint, settings: { mapping } })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await actions()).toEqual([]);
  });

  it('fichier protégé et faux .mpp : refus clairs à l’aperçu, aucune écriture', async () => {
    const locked = copy('password-protected-mpp9.mpp');
    await expect(preview(locked)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('protégé par un mot de passe') });
    const fake = join(env.root, 'faux.mpp');
    writeFileSync(fake, Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(2048, 0x41)]));
    await expect(preview(fake)).rejects.toMatchObject({ message: expect.stringContaining('n’est pas pris en charge') });
    expect(await actions()).toEqual([]);
  });
});
