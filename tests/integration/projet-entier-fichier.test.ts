/**
 * Un projet qui remplit chaque table reprise et chaque colonne `*_id` s'écrit, se relit et se reprend dans un autre Espace de travail, par le
 * fichier, par un prêt et son retour. Avant cet essai, une colonne nouvelle (série de réunions, D-566) rendait tout le fichier illisible.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { collectProject } from '../../src/backend/modules/projectfile/select';
import { poste, seedDemenagement, testEnv, type TestEnv } from './f1a-montage';
import { call, relayKit, type RelayKit } from './f3-montage';
import { pathIn, setDay, sql, takeAt } from './f3-retour-montage';
import { emptyPlaces, fillProject } from './projet-entier-montage';

let env: TestEnv | null = null;
let kit: RelayKit | null = null;
afterEach(() => {
  env?.cleanup();
  kit?.env.cleanup();
  env = kit = null;
});

/** Lignes du projet telles que le fichier les porte, sans les modèles de l'Espace de travail ni les numéros propres à chaque base. */
function rowsOf(app: BackendApp, projectId: string): Record<string, string[]> {
  const local = new Set(['document_details.template_id', 'document_versions.template_version_id', 'project_migrations.event_seq']);
  return Object.fromEntries(
    collectProject(app.requireSession().db, app.modules, projectId).tables
      .filter((t) => t.name !== 'events' && t.name !== 'workcal_project_copies')
      .map((t) => [t.name, t.rows.map((r) => JSON.stringify(r.filter((_, i) => !local.has(`${t.name}.${t.columns[i]}`)))).sort()]),
  );
}

describe('projet entier', () => {
  it('chaque table et chaque identifiant : écrit, relu, repris dans un autre Espace de travail', async () => {
    env = testEnv();
    const paul = (await poste(env, 'Paul')).app;
    const { projectId } = await seedDemenagement(paul, env);
    fillProject(paul, projectId);
    expect(emptyPlaces(paul, projectId)).toEqual([]);
    const filePath = join(env.root, 'entier.posprojet');
    await call(paul, 'projectfile.build', { projectId, filePath, plain: true });

    const marie = (await poste(env, 'Marie')).app;
    const documents = join(env.root, 'documents-de-Marie');
    mkdirSync(documents);
    await call(marie, 'documents.setFolder', { folderPath: documents });
    await call(marie, 'projectfile.recognize', { filePath, name: 'Paul' });
    const seen = await call(marie, 'projectfile.inspect', { filePath });
    expect(seen.blockers).toEqual([]);
    await call(marie, 'projectfile.apply', { filePath, expected: { bodySha256: seen.bodySha256, signerFingerprint: seen.signature.fingerprint } });
    expect(rowsOf(marie, projectId)).toEqual(rowsOf(paul, projectId));
  });

  it('prêté, repris, modifié, rendu, repris chez celui qui l’a prêté', async () => {
    kit = await relayKit();
    const { projectId } = kit.seed;
    fillProject(kit.paul.app, projectId);
    const gift = await call(kit.paul.app, 'projectfile.give', { projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    setDay(kit, '2026-11-02');
    await takeAt(pathIn(kit, gift), kit.marie);
    await call(kit.marie.app, 'items.create', { projectId, typeKey: 'action', title: 'Tâche de Marie' });
    const back = await call(kit.marie.app, 'projectfile.handBack', { projectId, plain: true });
    setDay(kit, '2026-11-03');
    expect((await takeAt(pathIn(kit, back), kit.paul)).mode).toBe('updated');
    expect(rowsOf(kit.paul.app, projectId)).toEqual(rowsOf(kit.marie.app, projectId));
  });

  it('prêté, vidé de ses éléments pour de bon, rendu : les mêmes lignes partent chez celui qui l’a prêté', async () => {
    kit = await relayKit();
    const { projectId } = kit.seed;
    const { paul, marie } = kit;
    fillProject(paul.app, projectId);
    const gift = await call(paul.app, 'projectfile.give', { projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    setDay(kit, '2026-11-02');
    await takeAt(pathIn(kit, gift), marie);
    for (const { id } of sql<{ id: string }>(marie, 'SELECT id FROM items WHERE project_id = ? AND deleted_at IS NULL', projectId)) await call(marie.app, 'items.delete', { id, rev: (await call(marie.app, 'items.get', { id })).rev });
    await call(marie.app, 'trash.empty', { projectId });
    const back = await call(marie.app, 'projectfile.handBack', { projectId, plain: true });
    setDay(kit, '2026-11-03');
    expect((await takeAt(pathIn(kit, back), paul)).mode).toBe('updated');
    expect(sql(paul, 'SELECT 1 FROM items WHERE project_id = ?', projectId)).toEqual([]);
    expect(rowsOf(paul.app, projectId)).toEqual(rowsOf(marie.app, projectId));
  });
});
