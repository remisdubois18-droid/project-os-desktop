/**
 * AUD-4 — message d’une valeur de statut inconnue dans l’aperçu de l’import : la colonne est déjà indiquée à part
 * (« Erreur (Statut) : … »), la phrase ne répète pas « Statut : » (comme pour les autres champs). Via l’API réelle.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

describe('valeur de statut inconnue', () => {
  it('l’erreur de la ligne ne répète pas le nom de la colonne', async () => {
    const path = join(env.root, 'statuts.csv');
    writeFileSync(path, 'Intitulé;Statut\nTâche un;Fini\n');
    const p = await app.call('imports.preview', { target: { projectId }, sourcePath: path, typeKey: 'action' });
    const error = p.rows[0]!.errors[0]!;
    expect(error.column).toBe('Statut');
    expect(error.message).toBe('valeur inconnue « Fini » (valeurs : À faire, En cours, Bloquée, Terminée, Annulée). Choisissez une correspondance.');
  });
});
