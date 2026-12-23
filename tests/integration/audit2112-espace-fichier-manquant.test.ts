/**
 * FSE-14 (audit du 21/12/2026) : il manque un fichier dans le dossier d'un espace, ou son fichier d'identité est abîmé. Avant :
 * « Ce dossier ne contient pas d'espace de travail » alors que les données étaient là, sans rien proposer. Attendu : le fichier
 * manquant est nommé, `details.restore` fait proposer « Restaurer une sauvegarde… », et l'espace reste ouvrable d'un clic dans la
 * liste des espaces récents (l'ouverture dit alors ce qui manque).
 */
import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DB_FILE, MANIFEST_FILE } from '../../src/backend/workspace/layout';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let dir: string;
beforeEach(async () => {
  env = testEnv();
  dir = join(env.workspacesDir, 'dsi');
  const app = env.makeApp();
  await app.call('workspace.create', { directory: dir, name: 'Espace DSI' });
  app.dispose();
});
afterEach(() => env.cleanup());

type Refusal = { code: string; message: string; details: { file?: string; restore?: boolean } };

async function refusal(directory: string): Promise<Refusal> {
  const app = env.makeApp();
  try {
    await app.call('workspace.open', { directory });
  } catch (e) {
    return e as Refusal;
  } finally {
    app.dispose();
  }
  throw new Error('ouverture acceptée');
}

describe('FSE-14 : fichier de l’espace absent ou abîmé', () => {
  it.each([MANIFEST_FILE, DB_FILE])('« %s » absent : le fichier est nommé, la sauvegarde proposée, l’espace reste dans la liste', async (file) => {
    renameSync(join(dir, file), join(env.root, 'mis-de-cote'));
    const e = await refusal(dir);
    expect(e).toMatchObject({ code: 'WORKSPACE_INVALID', details: { file, restore: true } });
    expect(e.message).toContain(`« ${file} »`);
    expect(e.message).toContain('Restaurer une sauvegarde…');
    expect(e.message).not.toContain('ne contient pas d’Espace de travail');

    const app = env.makeApp();
    expect(await app.call('workspace.recent')).toEqual([expect.objectContaining({ name: 'Espace DSI', available: true })]);
    // Le fichier remis à sa place, l'espace s'ouvre : le refus n'a rien changé.
    renameSync(join(env.root, 'mis-de-cote'), join(dir, file));
    expect(await app.call('workspace.open', { directory: dir })).toMatchObject({ name: 'Espace DSI' });
  });

  it.each([
    ['texte coupé', '{"formatVersion":1,"na'],
    ['contenu sans rapport', '{"bonjour":true}'],
  ])('fichier d’identité abîmé (%s) : dit abîmé, sauvegarde proposée', async (_, content) => {
    writeFileSync(join(dir, MANIFEST_FILE), content);
    const e = await refusal(dir);
    expect(e).toMatchObject({ code: 'WORKSPACE_INVALID', details: { file: MANIFEST_FILE, restore: true } });
    expect(e.message).toContain('est abîmé');
  });

  it('dossier sans rapport : dit « pas un espace », sans proposer de sauvegarde ; les deux fichiers partis : plus disponible', async () => {
    const autre = join(env.root, 'photos');
    mkdirSync(autre);
    const e = await refusal(autre);
    expect(e.message).toContain('ne contient pas d’Espace de travail');
    expect(e.details.restore).toBeUndefined();

    for (const f of [MANIFEST_FILE, DB_FILE]) rmSync(join(dir, f));
    const app = env.makeApp();
    expect(await app.call('workspace.recent')).toEqual([expect.objectContaining({ available: false })]);
  });
});
