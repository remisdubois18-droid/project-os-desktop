/**
 * CH-91 / SEC-01 — limites documentées tenues par essai (chantier de vérification, pas de refonte).
 * Chaque assertion échoue si la limite vérifiée disparaît : elle devra être retirée délibérément,
 * avec la documentation qui la porte (`docs/securite/SEC91_LIMITES_VERIFIEES.md`).
 *
 * - ~~`sync_received` n'a pas de colonne `account_id`~~ — **levée par CH-99** (`sync.0015_received_account`) :
 *   le bloc ci-dessous est gardé comme garde-fou inverse — la colonne portée à l'écriture et le filtre par
 *   identifiant (deux comptes homonymes séparés, `sec-b17-journal-compte.test.ts`) ne doivent pas régresser ;
 * - une archive héritée en clair (`*.zip` pré-CH-85) reste acceptée à l'inspection et à la
 *   restauration, avec le constat de compatibilité explicite (`archive.ts`, « format ZIP hérité ») ;
 * - les exports JSON/CSV matérialisent le document entier en mémoire : vérifié à la lecture
 *   (`export.ts`, `audit.ts`, `crypto.ts` `encryptPayload`), non assertable par essai — rappelé ici.
 */
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
});
afterEach(() => env.cleanup());

describe('sync_received avec account_id (limite SEC-01 levée par CH-99, garde-fou)', () => {
  it('la table porte l’identifiant du compte en plus du nom, comme sync_ops', () => {
    const db = app.requireSession().db;
    const received = db.all<{ name: string }>('PRAGMA table_info(sync_received)').map((c) => c.name);
    // `account_id` est ajoutée en fin de table par l'ALTER de `sync.0015` (ordre SQLite des colonnes ajoutées).
    expect(received).toEqual(['id', 'point_seq', 'method', 'account_name', 'outcome', 'error', 'received_at', 'account_id']);
    expect(db.all<{ name: string }>('PRAGMA table_info(sync_ops)').map((c) => c.name)).toContain('account_id');
    // Les entités des opérations reçues gardent l'identifiant dans une table dédiée (source du remplissage EC-56).
    expect(db.all<{ name: string }>('PRAGMA table_info(sync_received_entities)').map((c) => c.name)).toContain('account_id');
  });
});

describe('archive héritée en clair acceptée (compatibilité pré-CH-85)', () => {
  it('.zip en clair : inspection valide, constat de compatibilité explicite, restauration possible', async () => {
    await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    const archive = join(env.root, 'sorties', 'heritage.zip');
    mkdirSync(join(env.root, 'sorties'), { recursive: true });
    const info = await app.call('backup.create', { destination: archive });
    expect(info.encrypted).toBe(false);
    expect(existsSync(archive)).toBe(true);

    const inspection = await app.call('backup.inspect', { path: archive });
    expect(inspection).toMatchObject({ valid: true, encrypted: false, workspace: { name: 'Espace' } });
    expect(inspection.checks.join('\n')).toMatch(/non chiffrée.*acceptée pour compatibilité/i);

    const restored = await app.call('backup.restore', { path: archive, directory: join(env.root, 'restaure'), copy: {} });
    expect(restored.workspace.name).toBe('Espace (copie)');
    expect(restored.workspace.id).not.toBe(inspection.workspace.id);
  });
});
