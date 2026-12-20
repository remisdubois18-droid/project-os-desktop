/**
 * D-397 (audit du 2026-12-16, DATA-N12 et DATA-N11) : Journal chaîné par empreinte et gardes JSON qui dispensent l'ouverture de
 * relire toutes les valeurs JSON. Réécriture hors du logiciel simulée par SQL direct, protections levées puis remises à l'identique
 * (le cas que le contrôle d'avant déclarait « tout va bien »).
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Db } from '../../src/backend/db/sqlite';
import { withProtectionsLifted } from '../../src/backend/modules/trash/purge';
import { extendEventChain, verifyEventChain } from '../../src/backend/workspace/event-chain';
import { jsonColumnsToScan } from '../../src/backend/workspace/integrity';
import { CORE_JSON_COLUMNS } from '../../src/backend/workspace/json-guards';
import { METHOD_KEY, poste, signerOf, testEnv as montage, type TestEnv as MontageEnv } from './f1a-montage';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | null = null;
let env2: MontageEnv | null = null;
afterEach(() => {
  env?.cleanup();
  env2?.cleanup();
  env = env2 = null;
});

async function workspace() {
  env = testEnv();
  const app = env.makeApp();
  const directory = join(env.workspacesDir, 'chaine');
  await app.call('workspace.create', { directory, name: 'Journal chaîné' });
  const project = await app.call('projects.create', { name: 'Projet chaîné', methodKey: 'builtin.simple' });
  const item = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Première', fields: { priorite: 'haute' } });
  await app.call('items.update', { id: item.id, rev: item.rev, title: 'Première, renommée' });
  return { app, directory, project, item, db: () => app.requireSession().db };
}

const integrity = (app: BackendApp) => app.call('backup.auditIntegrity');

describe('D-397 : chaîne d’empreintes du Journal', () => {
  it('espace neuf : chaque ligne chaînée, contenu vérifié, empreinte de fin donnée', async () => {
    const { app, db } = await workspace();
    const events = db().get<{ n: number }>('SELECT count(*) AS n FROM events')!.n;
    expect(events).toBeGreaterThan(2);
    expect(db().get<{ n: number }>('SELECT count(*) AS n FROM event_chain')!.n).toBe(events);
    const r = await integrity(app);
    expect(r.ok).toBe(true);
    expect(r.chain).toMatchObject({ altered: 0, unchained: 0, purged: 0 });
    expect(r.chain!.head).toMatch(/^[0-9a-f]{64}$/);
    expect(r.messages.join(' ')).toContain('Contenu vérifié : chaque ligne correspond à son code de contrôle.');
  });

  it('une ligne réécrite, protections remises à l’identique : vue et datée (le contrôle d’avant disait « ok »)', async () => {
    const { app, db } = await workspace();
    const target = db().get<{ seq: number }>("SELECT seq FROM events WHERE action LIKE '%update%' OR action LIKE '%updated%' ORDER BY seq LIMIT 1")
      ?? db().get<{ seq: number }>('SELECT seq FROM events ORDER BY seq DESC LIMIT 1')!;
    db().transaction(() => withProtectionsLifted(db(), () => db().run('UPDATE events SET actor_name = ? WHERE seq = ?', 'Quelqu’un d’autre', target.seq)));
    const r = await integrity(app);
    expect(r.protections).toEqual({ noUpdate: true, noDelete: true });
    expect(r.missing).toBe(0);
    expect(r.ok).toBe(false);
    expect(r.chain).toMatchObject({ altered: 1, unchained: 0 });
    expect(r.messages.join(' ')).toContain(`1 ligne ne correspond plus à son code de contrôle (réécrite hors du logiciel : ligne n° ${target.seq})`);
  });

  it('un contenu réécrit (changements d’une ligne) est vu, une seule ligne comptée', async () => {
    const { app, db } = await workspace();
    const first = db().get<{ seq: number }>(`SELECT seq FROM events WHERE changes <> '[]' ORDER BY seq LIMIT 1`)!;
    db().transaction(() => withProtectionsLifted(db(), () => db().run(`UPDATE events SET changes = '[]' WHERE seq = ?`, first.seq)));
    const r = await integrity(app);
    expect(r.chain).toMatchObject({ altered: 1, unchained: 0 });
    expect(verifyEventChain(db()).firstAlteredSeq).toBe(first.seq);
  });

  it('une ligne ajoutée hors du logiciel reste hors chaîne, même après une écriture suivante du logiciel', async () => {
    const { app, db, project } = await workspace();
    db().run(
      `INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data, correlation_id)
       VALUES ('ajout-exterieur', '2026-01-01T00:00:00.000Z', NULL, 'Inconnu', ?, 'project', ?, 'updated', '[]', NULL, NULL)`,
      project.id,
      project.id,
    );
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Après l’ajout' });
    const r = await integrity(app);
    expect(r.ok).toBe(false);
    expect(r.chain).toMatchObject({ altered: 0, unchained: 1 });
    expect(r.messages.join(' ')).toContain('1 ligne est hors de la chaîne des codes de contrôle');
  });

  it('suppression définitive : contenu remplacé par un jeton, empreinte d’origine gardée, contrôle vert', async () => {
    const { app, db, project } = await workspace();
    const doomed = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'À effacer' });
    await app.call('items.delete', { id: doomed.id, rev: (await app.call('items.get', { id: doomed.id })).rev });
    const res = await app.call('trash.purge', { projectId: project.id, targets: [{ kind: 'item', id: doomed.id }] });
    expect(res).toBeTruthy();
    const r = await integrity(app);
    expect(r.ok).toBe(true);
    expect(r.chain!.purged).toBeGreaterThan(0);
    expect(r.chain).toMatchObject({ altered: 0, unchained: 0 });
    expect(r.messages.join(' ')).toMatch(/par une suppression définitive, code de contrôle d’origine gardé/);
    expect(db().get('SELECT 1 AS x FROM sqlite_master WHERE name = ?', 'events_no_update')).toBeTruthy();
  });

  it('faux jeton de suppression posé hors du logiciel : vu comme une réécriture', async () => {
    const { app, db } = await workspace();
    const target = db().get<{ seq: number }>(`SELECT seq FROM events WHERE changes <> '[]' ORDER BY seq LIMIT 1`)!;
    db().transaction(() =>
      withProtectionsLifted(db(), () => db().run(`UPDATE events SET changes = '[]', data = ? WHERE seq = ?`, JSON.stringify({ purged: 'suppression-inventee' }), target.seq)),
    );
    const r = await integrity(app);
    expect(r.ok).toBe(false);
    expect(r.chain).toMatchObject({ altered: 1, purged: 0 });
  });

  it('suppression d’un élément puis effacement du projet entier : contrôle vert', async () => {
    const { app, project } = await workspace();
    const doomed = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'À effacer d’abord' });
    // Ligne hors du projet qui cite l'élément : elle garde le jeton de la première suppression.
    await app.call('items.delete', { id: doomed.id, rev: (await app.call('items.get', { id: doomed.id })).rev });
    await app.call('trash.purge', { projectId: project.id, targets: [{ kind: 'item', id: doomed.id }] });
    expect((await integrity(app)).ok).toBe(true);
    const cur = await app.call('projects.get', { id: project.id });
    await app.call('projects.delete', { id: project.id, rev: cur.project.rev });
    await app.call('trash.purgeProject', { projectId: project.id, confirmName: 'Projet chaîné' });
    const r = await integrity(app);
    expect(r.chain).toMatchObject({ altered: 0, unchained: 0 });
    expect(r.ok).toBe(true);
  });

  it('empreinte notée : identique tant que rien n’est recalculé, différente après une chaîne recalculée', async () => {
    const { app, db, project, directory } = await workspace();
    const first = await integrity(app);
    const noted = { seq: first.chain!.headSeq!, head: first.chain!.head!.slice(0, 16) };
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Plus tard' });
    const same = await app.call('backup.auditIntegrity', { compareAt: noted });
    expect(same.compared).toEqual({ seq: noted.seq, found: true, same: true });
    expect(same.ok).toBe(true);
    // Quelqu'un réécrit une ligne et recalcule toute la chaîne avec la même formule : le contrôle seul ne voit rien…
    db().transaction(() =>
      withProtectionsLifted(db(), () => {
        db().run('UPDATE events SET actor_name = ? WHERE seq = 1', 'Faussaire');
        db().exec('DELETE FROM event_chain');
        extendEventChain(db());
      }),
    );
    await app.call('workspace.close');
    await app.call('workspace.open', { directory });
    expect((await integrity(app)).chain).toMatchObject({ altered: 0, unchained: 0 });
    // … mais l'empreinte notée diffère.
    const diff = await app.call('backup.auditIntegrity', { compareAt: noted });
    expect(diff.compared).toEqual({ seq: noted.seq, found: true, same: false });
    expect(diff.ok).toBe(false);
    expect(diff.messages.join(' ')).toContain('diffère de celui que vous avez noté');
  });

  it('mise à jour d’un espace d’avant : toutes les lignes existantes chaînées, gardes posées après relecture', async () => {
    const { app, directory, db } = await workspace();
    // Retour à l'état d'avant `core.0022_event_chain` (base d'une version antérieure).
    db().exec('DROP TABLE event_chain');
    for (const t of Object.keys(CORE_JSON_COLUMNS)) db().exec(`DROP TRIGGER ${t}_json_guard_insert; DROP TRIGGER ${t}_json_guard_update;`);
    db().run('DELETE FROM _migrations WHERE id = ?', 'core.0022_event_chain');
    const events = db().get<{ n: number }>('SELECT count(*) AS n FROM events')!.n;
    await app.call('workspace.close');
    await app.call('workspace.open', { directory });
    expect(db().get<{ n: number }>('SELECT count(*) AS n FROM event_chain')!.n).toBeGreaterThanOrEqual(events);
    const r = await integrity(app);
    expect(r.ok).toBe(true);
    expect(r.chain).toMatchObject({ altered: 0, unchained: 0 });
    expect(jsonColumnsToScan(db())).toEqual([]);
  });

  it('fichier de projet repris sur un autre poste : lignes reprises chaînées, contrôle vert des deux côtés', async () => {
    env2 = montage();
    const paul = await poste(env2, 'Paul');
    const marie = await poste(env2, 'Marie');
    await paul.app.call('projectfile.createSigner', {});
    const project = await paul.app.call('projects.create', { name: 'Voyage chaîné', code: 'VCH', methodKey: METHOD_KEY });
    await paul.app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Carte voyageuse' });
    const out = join(env2.root, 'recus');
    mkdirSync(out, { recursive: true });
    const file = join(out, 'voyage.posprojet');
    await paul.app.call('projectfile.build', { projectId: project.id, filePath: file, plain: true });
    const sha = (await marie.app.call('projectfile.inspect', { filePath: file })).bodySha256;
    await marie.app.call('projectfile.apply', { filePath: file, expected: { bodySha256: sha, signerFingerprint: await signerOf(marie.app, file) } });
    for (const app of [paul.app, marie.app]) {
      const r = await integrity(app);
      expect(r.chain).toMatchObject({ altered: 0, unchained: 0 });
      expect(r.ok).toBe(true);
    }
  });
});

describe('D-397 : gardes JSON, l’ouverture ne relit plus les valeurs JSON', () => {
  const corrupt = (db: Db, id: string) => db.run('UPDATE items SET fields = ? WHERE id = ?', '{"description":"coupé"', id);

  it('la base refuse toute valeur JSON illisible ou de mauvaise forme ; aucune table relue à l’ouverture', async () => {
    const { db, item } = await workspace();
    expect(jsonColumnsToScan(db())).toEqual([]);
    expect(() => corrupt(db(), item.id)).toThrow(/JSON_INVALID/);
    expect(() => db().run(`UPDATE items SET fields = '[]' WHERE id = ?`, item.id)).toThrow(/JSON_INVALID/);
    expect(() => db().run(`UPDATE items SET origin = 'pas du json' WHERE id = ?`, item.id)).toThrow(/JSON_INVALID/);
  });

  it('garde retirée (outil extérieur) : la table est relue entièrement et la valeur abîmée bloque l’ouverture', async () => {
    const { app, directory, db, item } = await workspace();
    db().exec('DROP TRIGGER items_json_guard_update');
    expect(jsonColumnsToScan(db())).toEqual(['items']);
    corrupt(db(), item.id);
    await app.call('workspace.close');
    await expect(app.call('workspace.open', { directory })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', details: { integrity: 'json', table: 'items', column: 'fields' } });
  });

  it('garde retirée puis remise à l’identique : l’ouverture ne relit pas, la sauvegarde relit tout et refuse', async () => {
    const { app, db, item } = await workspace();
    const guard = db().get<{ sql: string }>("SELECT sql FROM sqlite_master WHERE name = 'items_json_guard_update'")!.sql;
    db().exec('DROP TRIGGER items_json_guard_update');
    corrupt(db(), item.id);
    db().exec(guard);
    expect(jsonColumnsToScan(db())).toEqual([]);
    await expect(app.call('backup.create', { destination: join(env!.root, 'refusee.zip') })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', details: { integrity: 'json' } });
  });

  it('garde au texte modifié : tenue pour absente', async () => {
    const { db } = await workspace();
    db().exec('DROP TRIGGER projects_json_guard_insert');
    db().exec(`CREATE TRIGGER projects_json_guard_insert BEFORE INSERT ON projects WHEN 0 BEGIN SELECT RAISE(ABORT, 'x'); END`);
    expect(jsonColumnsToScan(db())).toEqual(['projects']);
  });
});
