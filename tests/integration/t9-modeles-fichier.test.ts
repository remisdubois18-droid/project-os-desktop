/**
 * T9b : un modèle de tableau n'est la donnée d'aucun projet. Le fichier du projet n'en contient aucun ; la table est classée « propre au poste » ;
 * la sauvegarde puis la restauration de l'espace les gardent ; rejoindre une équipe (`sync.join`, qui vide les tables propres au poste) les efface.
 * Ces résultats sont ceux que l'écran, le guide et les Limites affirment (fiche T9, choix 6 et leçon 8).
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { removeStationData } from '../../src/backend/modules/sync/station';
import { DB_FILE } from '../../src/backend/workspace/layout';
import type { BoardContent } from '../../src/core/domain/board-model';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());
const content: BoardContent = { columns: [{ name: 'MARQUE-COLONNE-DU-MODELE', limit: null }], intake: null, labels: [], templates: [], cards: [] };
const call = (a: BackendApp, m: string, p?: unknown): Promise<any> => (a.call as (m: string, p?: unknown) => Promise<any>).call(a, m, p);

describe('T9b : le fichier du projet ne contient aucun modèle de tableau', () => {
  it('même liste de tables et aucun texte du modèle, avec ou sans modèles ; aucun identifiant de plus', async () => {
    const project = await app.call('projects.create', { name: 'P', methodKey: 'builtin.board' });
    mkdirSync(join(env.root, 'sortie'), { recursive: true });
    const build = async (name: string) => {
      const path = join(env.root, 'sortie', `${name}.posprojet`);
      await call(app, 'projectfile.build', { projectId: project.id, filePath: path, plain: true });
      return readFileSync(path, 'utf8');
    };
    const sans = await build('sans');
    const { id } = await app.call('boardmodel.save', { name: 'NOM-DU-MODELE-SECRET', content });
    const avec = await build('avec');
    const tablesOf = (text: string) => (JSON.parse(text.slice(text.indexOf('\n') + 1)).tables as { name: string }[]).map((t) => t.name).sort();
    expect(tablesOf(avec)).toEqual(tablesOf(sans));
    expect(tablesOf(avec)).not.toContain('board_models');
    expect(avec).not.toContain('MARQUE-COLONNE-DU-MODELE');
    expect(avec).not.toContain('NOM-DU-MODELE-SECRET');
    expect(avec).not.toContain(id);
  });
  it('la table est déclarée propre au poste, la méthode non captée', () => {
    const m = BACKEND_MODULES.find((x) => x.id === 'boardmodels')!;
    expect(m.replication).toEqual({ stationTables: ['board_models'], uncapturedMethods: ['boardmodel.*'] });
    expect(m.tableScopes).toBeUndefined();
  });
});

describe('T9b : sauvegarde, restauration, jonction à une équipe', () => {
  it('la sauvegarde puis la restauration de l’espace gardent les modèles (archivés compris)', async () => {
    const a = await app.call('boardmodel.save', { name: 'Gardé', content });
    const b = await app.call('boardmodel.save', { name: 'Archivé', content });
    await app.call('boardmodel.archive', { id: b.id });
    const archive = join(env.root, 'sauvegarde.zip');
    const copy = join(env.root, 'restauration');
    await app.call('backup.create', { destination: archive });
    await app.call('backup.restore', { path: archive, directory: copy });
    const db = new SqliteDb(join(copy, DB_FILE));
    const rows = db.all<{ id: string; archived_at: string | null }>('SELECT id, archived_at FROM board_models ORDER BY created_at, id');
    db.close();
    expect(rows.map((r) => [r.id, r.archived_at !== null])).toEqual([[a.id, false], [b.id, true]]);
  });
  it('rejoindre une équipe (`sync.join`) vide les tables propres au poste : les modèles disparaissent de la copie jointe', async () => {
    await app.call('boardmodel.save', { name: 'Avant la jonction', content });
    const archive = join(env.root, 'etat-initial.zip');
    const copy = join(env.root, 'copie');
    await app.call('backup.create', { destination: archive });
    await app.call('backup.restore', { path: archive, directory: copy });
    expect((await removeStationData(copy, BACKEND_MODULES)).tables).toMatchObject({ board_models: 1 });
    const db = new SqliteDb(join(copy, DB_FILE));
    expect(db.get<{ n: number }>('SELECT count(*) AS n FROM board_models')!.n).toBe(0);
    db.close();
    // L'espace d'origine, lui, garde son modèle.
    expect((await app.call('boardmodel.list', {})).models.map((m) => m.name)).toEqual(['Avant la jonction']);
  });
  it('le passage de l’espace individuel à l’équipe : les modèles du compte `local` ne suivent pas le premier compte', async () => {
    await app.call('boardmodel.save', { name: 'Individuel', content });
    await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' });
    expect(await app.call('boardmodel.list', {})).toEqual({ available: true, models: [] });
    const rows = app.requireSession().db.all<{ account_key: string }>('SELECT account_key FROM board_models');
    expect(rows).toEqual([{ account_key: 'local' }]);
  });
});
