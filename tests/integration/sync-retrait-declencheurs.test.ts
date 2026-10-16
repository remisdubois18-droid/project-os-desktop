/**
 * K-L1a (MC88-N-2, MC88-M-1) : le retrait générique des tables propres au poste lève puis recrée, dans la même
 * transaction, les déclencheurs `BEFORE DELETE` encore présents dans une archive d'avant leur retrait par migration
 * (`connector_syncs_no_delete` de connectors.0001, retiré par connectors.0004 ; `extension_runs_no_delete` de
 * extensions.0002, retiré par extensions.0007) ; toute autre erreur (ex. un déclencheur `AFTER DELETE` gardé) est
 * nommée « table X refusée (cause) » et annule toute la transaction.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { PosError } from '../../src/core/contracts/errors';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { removeStationData } from '../../src/backend/modules/sync/station';
import { openPointWorkspace } from '../../src/backend/sync-server/authority';
import { workspacePaths } from '../../src/backend/workspace/layout';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | null = null;
afterEach(() => {
  env?.cleanup();
  env = null;
});

// Texte exact des déclencheurs historiques, repris des migrations figées connectors.0001 et extensions.0002.
const HISTORIC_TRIGGERS = `
CREATE TRIGGER IF NOT EXISTS connector_syncs_no_delete BEFORE DELETE ON connector_syncs BEGIN
  SELECT RAISE(ABORT, 'IMMUTABLE: la trace d’une synchronisation ne se supprime pas');
END;
CREATE TRIGGER IF NOT EXISTS extension_runs_no_delete BEFORE DELETE ON extension_runs BEGIN
  SELECT RAISE(ABORT, 'IMMUTABLE: une exécution tracée ne se supprime pas');
END;
`;

const count = (x: BackendApp, t: string) => x.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`)!.n;
const triggerSql = (db: { get<T>(sql: string, ...p: unknown[]): T | undefined }, name: string) =>
  db.get<{ sql: string }>(`SELECT sql FROM sqlite_master WHERE type = 'trigger' AND name = ?`, name)?.sql ?? null;

/** Poste d'origine avec une synchronisation de tableur tracée (une ligne dans chaque table propre au poste de M). */
async function originWithSync(root: string) {
  const a = env!.makeApp({ settingsDir: join(root, 'reglages-a'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Camille', secrets: new MemorySecretStore() });
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  await a.call('items.create', { projectId, typeKey: 'action', title: 'Relancer le prestataire', fields: {} });
  mkdirSync(join(root, 'echange'), { recursive: true });
  const c = await a.call('connectors.create', {
    projectId,
    kind: 'spreadsheet',
    label: 'Suivi partagé',
    filePath: join(root, 'echange', 'suivi.csv'),
    spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' }] },
  });
  const an = await a.call('connectors.analyse', { id: c.id });
  await a.call('connectors.apply', { id: c.id, fingerprint: an.fingerprint });
  return { a, projectId };
}

describe('retrait générique face aux déclencheurs BEFORE DELETE (K-L1a)', () => {
  it('archive d’avant extensions.0007/connectors.0004 : premier démarrage du point réussit, déclencheurs recréés à l’identique', async () => {
    env = testEnv();
    const root = env.root;
    const { a } = await originWithSync(root);
    for (const t of ['connector_connections', 'connector_links', 'connector_syncs']) expect(count(a, t), t).toBeGreaterThan(0);
    // L'archive simulée date d'avant les migrations qui retiraient ces déclencheurs : recréés avec leur texte exact.
    a.requireSession().db.exec(HISTORIC_TRIGGERS);
    const want = {
      connector_syncs_no_delete: triggerSql(a.requireSession().db, 'connector_syncs_no_delete'),
      extension_runs_no_delete: triggerSql(a.requireSession().db, 'extension_runs_no_delete'),
    };
    expect(want.connector_syncs_no_delete).not.toBeNull();
    expect(want.extension_runs_no_delete).not.toBeNull();
    await a.call('access.enableTeam', { confirm: true });
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });

    const P = env.makeApp({ settingsDir: join(root, 'reglages-p'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Point', secrets: new MemorySecretStore() });
    await openPointWorkspace(P, join(root, 'point'), archive);

    for (const t of ['connector_connections', 'connector_links', 'connector_syncs', 'extension_runs', 'extension_calls', 'extension_grants']) {
      expect(count(P, t), t).toBe(0);
    }
    const pdb = P.requireSession().db;
    expect(triggerSql(pdb, 'connector_syncs_no_delete')).toBe(want.connector_syncs_no_delete);
    expect(triggerSql(pdb, 'extension_runs_no_delete')).toBe(want.extension_runs_no_delete);
    // Déclencheur non-DELETE : jamais levé.
    expect(triggerSql(pdb, 'connector_syncs_no_update')).not.toBeNull();
    for (const t of ['connector_connections', 'connector_links', 'connector_syncs']) expect(count(a, t), t).toBeGreaterThan(0);
  });

  it('déclencheur AFTER DELETE gardé : son refus est nommé « table X refusée (cause) » et rien n’est retiré', async () => {
    env = testEnv();
    const root = env.root;
    const { a } = await originWithSync(root);
    const before = Object.fromEntries(['connector_connections', 'connector_links', 'connector_syncs'].map((t) => [t, count(a, t)]));
    for (const [t, n] of Object.entries(before)) expect(n, t).toBeGreaterThan(0);
    const archive = join(root, 'copie.zip');
    await a.call('backup.create', { destination: archive });
    // Espace restauré fermé (copie, comme la préparation du point) : appel direct du retrait.
    // CH-80 / constat D-2 : une archive portant un objet de schéma inattendu est refusée à la restauration —
    // le déclencheur simulé est donc injecté **après** la restauration, directement dans la copie,
    // pour exercer le retrait générique face à un AFTER DELETE (couvert par ailleurs : restauration
    // refusée, voir sec-d2-objets-schema.test.ts).
    const restored = join(root, 'restaure');
    await a.call('backup.restore', { path: archive, directory: restored });
    const rdb = new SqliteDb(workspacePaths(restored).db);
    try {
      rdb.exec(`
CREATE TRIGGER refus_simule AFTER DELETE ON connector_syncs BEGIN
  SELECT RAISE(ABORT, 'refus simulé');
END;
`);
    } finally {
      rdb.close();
    }

    let err: unknown;
    try {
      await removeStationData(restored, BACKEND_MODULES);
    } catch (e) {
      err = e;
    }
    expect(PosError.is(err)).toBe(true);
    expect((err as PosError).code).toBe('VALIDATION');
    expect((err as Error).message).toContain('table connector_syncs refusée');
    expect((err as Error).message).toContain('refus simulé');

    // Transaction annulée : aucune ligne retirée d'aucune table, déclencheur toujours là.
    const db = new SqliteDb(workspacePaths(restored).db, { readOnly: true });
    try {
      for (const [t, n] of Object.entries(before)) {
        expect(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`)!.n, t).toBe(n);
      }
      expect(triggerSql(db, 'refus_simule')).not.toBeNull();
    } finally {
      db.close();
    }
  });
});
