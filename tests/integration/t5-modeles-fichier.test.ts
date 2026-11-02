/**
 * T5b, étape 6 (UC-42, F1A, F1B, F3, A5, D-61 (4)) : les modèles de carte voyagent avec le **fichier du projet** (signé, version 2), la
 * sauvegarde, la restauration (et la restauration comme copie) et le projet supprimé puis restauré. Un fichier fabriqué à la main avec
 * une ligne de modèle forgée (`card_template_id` qui n'est pas un identifiant ou qui pend, `project_id` étranger) est refusé **en
 * entier** ; un fichier fabriqué avant la migration n'est plus applicable ; les colonnes que F1A ne contrôle pas (`fields`, `title`,
 * `text`, `label_name`, `type_key`, `position`) sont acceptées à l'entrée (limite écrite) et **lues sans exception**. Modèles :
 * `t4-sauvegarde`, `f1a-montage`. Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { HOSTILE_CANARY, cell, forge, hostileKit, poste, setCell, seedTableauLibre, sql, table, testEnv, type Kit, type TestEnv } from './f1a-montage';

let env: TestEnv | undefined;
let kit: Kit | undefined;
afterEach(() => {
  env?.cleanup();
  kit?.env.cleanup();
  env = undefined;
  kit = undefined;
});

const PW = 'mot-de-passe-de-test';
const call = (a: BackendApp, m: string, p?: unknown): Promise<any> => (a.call as (m: string, p?: unknown) => Promise<any>).call(a, m, p);
const TABLES = ['board_card_templates', 'board_card_template_labels', 'board_card_template_entries'];
const ROWS = (a: BackendApp) => JSON.stringify(TABLES.map((t) => sql(a, `SELECT * FROM "${t}" ORDER BY ${t === 'board_card_template_labels' ? 'card_template_id, label_name' : 'id'}`)));
const NOW = (a: BackendApp) => ROWS(a);

async function populate(a: BackendApp) {
  const board = await seedTableauLibre(a);
  const first = await call(a, 'board.saveTemplate', { projectId: board.projectId, typeKey: 'carte', title: 'Premier modèle', fields: {}, labelNames: ['Urgent', 'Client'], entries: ['Case 1', 'Case 2'] });
  const second = await call(a, 'board.saveTemplate', { projectId: board.projectId, typeKey: 'carte', title: 'Second modèle', fields: {}, labelNames: [], entries: ['Seule case'] });
  await call(a, 'board.archiveTemplate', { projectId: board.projectId, id: second.id, typeKey: 'carte' });
  return { ...board, firstId: first.id as string, secondId: second.id as string };
}
const readTemplates = async (a: BackendApp, projectId: string) => (await call(a, 'board.getTemplates', { projectId })).templates as { id: string; title: string; usable: boolean; entries: string[]; labelNames: string[]; archivedAt: string | null }[];

describe('sauvegarde et restauration', () => {
  it('chiffrée, sur une nouvelle installation : les trois tables sont identiques ; la restauration comme copie aussi ; les modèles se lisent', async () => {
    env = testEnv();
    const app1 = env.makeApp({ settingsDir: join(env.root, 'reglages-poste1') });
    await app1.call('workspace.create', { directory: join(env.workspacesDir, 'source'), name: 'Espace à sauvegarder' });
    const board = await populate(app1);
    const before = NOW(app1);
    expect(JSON.parse(before).map((t: unknown[]) => t.length)).toEqual([2, 2, 3]);
    const archive = join(env.root, 'archive.posbackup');
    await app1.call('backup.create', { destination: archive, password: PW });
    app1.dispose();
    const app2 = env.makeApp({ settingsDir: join(env.root, 'reglages-poste2'), defaultUserName: 'Dominique' });
    expect(await app2.call('backup.inspect', { path: archive, password: PW })).toMatchObject({ valid: true, migrationsToApply: [] });
    const target = join(env.root, 'restauration', 'espace');
    await app2.call('backup.restore', { path: archive, directory: target, password: PW });
    await app2.call('workspace.open', { directory: target });
    expect(ROWS(app2)).toBe(before);
    const read = await readTemplates(app2, board.projectId);
    expect(read.map((t) => [t.title, t.usable, t.archivedAt !== null])).toEqual([['Premier modèle', true, false], ['Second modèle', true, true]]);
    expect(read[0]!.entries).toEqual(['Case 1', 'Case 2']);
    const copie = join(env.root, 'copies', 'c1');
    const res = await app2.call('backup.restore', { path: archive, directory: copie, copy: {}, password: PW });
    await app2.call('workspace.open', { directory: res.directory });
    expect(ROWS(app2)).toBe(before);
  }, 120_000);
});

describe('fichier du projet (F1A, F1B version 2) et projet supprimé (A5)', () => {
  it('un projet donné garde ses modèles : le fichier signé les contient, le receveur les retrouve et les lit', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const board = await populate(a);
    const out = join(kit.env.root, 'recus', 'tableau.posprojet');
    await call(a, 'projectfile.build', { projectId: board.projectId, filePath: out, plain: true });
    const good = readFileSync(out);
    const body = JSON.parse(good.subarray(good.indexOf(10) + 1).toString('utf8'));
    expect(JSON.parse(good.subarray(0, good.indexOf(10)).toString('utf8')).formatVersion).toBe(2);
    expect(table(body, 'board_card_templates').rows).toHaveLength(2);
    expect(table(body, 'board_card_template_labels').rows).toHaveLength(2);
    expect(table(body, 'board_card_template_entries').rows).toHaveLength(3);
    const insp = await kit.inspectOk(out);
    await call(b, 'projectfile.apply', { filePath: out, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    const read = await readTemplates(b, board.projectId);
    expect(read.map((t) => t.title).sort()).toEqual(['Premier modèle', 'Second modèle']);
    expect(read.find((t) => t.title === 'Premier modèle')).toMatchObject({ usable: true, entries: ['Case 1', 'Case 2'], archivedAt: null });
    expect([...read.find((t) => t.title === 'Premier modèle')!.labelNames].sort()).toEqual(['Client', 'Urgent']);
    expect(ROWS(b)).toBe(ROWS(a));
  }, 180_000);

  it('fichier forgé : card_template_id qui n’est pas un identifiant ou qui pend, project_id étranger, identifiant de modèle forgé : refusé en entier', async () => {
    kit = await hostileKit();
    const { a } = kit;
    const board = await populate(a);
    const out = join(kit.env.root, 'recus', 'tableau.posprojet');
    await call(a, 'projectfile.build', { projectId: board.projectId, filePath: out, plain: true });
    const good = readFileSync(out);
    const withTable = (name: string, mutate: (t: ReturnType<typeof table>) => void) => kit!.put(forge(good, (body) => mutate(table(body, name))));
    for (const name of ['board_card_template_entries', 'board_card_template_labels']) {
      for (const bad of ['../x', '..\\x', '', 'pas-un-uuid', HOSTILE_CANARY, '__proto__']) await kit.refused(withTable(name, (t) => setCell(t, 0, 'card_template_id', bad)), 'hostile');
      // Pendant : un identifiant bien formé qui ne désigne aucun modèle du fichier.
      await kit.refused(withTable(name, (t) => setCell(t, 0, 'card_template_id', '0198a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b')), 'hostile');
    }
    for (const name of TABLES) await kit.refused(withTable(name, (t) => setCell(t, 0, 'project_id', kit!.bOther.projectId)), 'hostile');
    await kit.refused(withTable('board_card_templates', (t) => setCell(t, 0, 'id', 'pas-un-uuid')), 'hostile');
    await kit.refused(withTable('board_card_template_entries', (t) => setCell(t, 0, 'id', '../../x')), 'hostile');
    // Un modèle du fichier dont une case désignait un modèle retiré du fichier : la case pend.
    await kit.refused(kit.put(forge(good, (body) => { const t = table(body, 'board_card_templates'); t.rows.splice(0, 1); })), 'hostile');
    expect(cell(table(JSON.parse(good.subarray(good.indexOf(10) + 1).toString('utf8')), 'board_card_templates'), 0, 'project_id')).toBe(board.projectId);
  }, 240_000);

  it('un fichier fabriqué avant la migration n’est plus applicable après (schéma différent) ; un fichier fabriqué sans les trois tables aussi', async () => {
    kit = await hostileKit();
    const { a } = kit;
    const board = await populate(a);
    const out = join(kit.env.root, 'recus', 'tableau.posprojet');
    await call(a, 'projectfile.build', { projectId: board.projectId, filePath: out, plain: true });
    const good = readFileSync(out);
    await kit.refused(kit.put(forge(good, (_b, h) => { h.schema.migrations = h.schema.migrations.filter((m: string) => m !== 'boards.0008_card_templates'); })), 'schema_differs');
    await kit.refused(kit.put(forge(good, (body) => { body.tables = body.tables.filter((t: { name: string }) => !TABLES.includes(t.name)); })), ['schema_differs', 'hostile', 'altered']);
  }, 240_000);

  it('colonnes que F1A ne contrôle pas : fichier accepté (limite écrite), puis lu sans exception — modèle « inutilisable », texte nettoyé, bornes tenues', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const board = await populate(a);
    const out = join(kit.env.root, 'recus', 'tableau.posprojet');
    await call(a, 'projectfile.build', { projectId: board.projectId, filePath: out, plain: true });
    const good = readFileSync(out);
    // Plus strict que prévu (constat) : F1A refuse déjà une cellule de 5 Mo et un titre à caractère de contrôle ; ces deux cas sont refusés en entier.
    await kit.refused(kit.put(forge(good, (body) => setCell(table(body, 'board_card_templates'), 0, 'fields', JSON.stringify({ description: 'x'.repeat(5 * 1024 * 1024) })))), 'hostile');
    await kit.refused(kit.put(forge(good, (body) => setCell(table(body, 'board_card_templates'), 0, 'title', 'Titre\u0000\u202Eretourné'))), 'hostile');
    const forged = kit.put(
      forge(good, (body) => {
        const templates = table(body, 'board_card_templates');
        const entries = table(body, 'board_card_template_entries');
        const labels = table(body, 'board_card_template_labels');
        // Modèle 0 : champs au-delà de la borne de lecture (150 000 signes) ; modèle 1 : JSON invalide et type inconnu.
        setCell(templates, 0, 'fields', JSON.stringify({ description: 'x'.repeat(150_000) }));
        setCell(templates, 1, 'fields', '{pas du json');
        setCell(templates, 1, 'type_key', 'type-inconnu');
        // Texte hostile dans une case et un nom d'étiquette ; positions répétées.
        setCell(entries, 0, 'text', 'Case\u0007\u200B hostile');
        setCell(entries, 1, 'text', 'Case 2');
        setCell(entries, 0, 'position', 0);
        setCell(entries, 1, 'position', 0);
        setCell(labels, 0, 'label_name', 'Nom\u202E\nd’étiquette');
      }),
    );
    const insp = await kit.inspectOk(forged);
    await call(b, 'projectfile.apply', { filePath: forged, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    const read = await readTemplates(b, board.projectId);
    expect(read).toHaveLength(2);
    // Aucune exception ; les deux modèles aux champs hors bornes ou illisibles sont marqués inutilisables.
    expect(read.every((t) => !t.usable)).toBe(true);
    for (const t of read) expect(JSON.stringify(t)).not.toMatch(/\\u0000|\\u202e|\\u0007|\\u200b/i);
  }, 240_000);

  it('texte hostile seul (case, nom d’étiquette, positions répétées) : fichier accepté, modèle lu et nettoyé — jamais de contrôle, de bidirectionnel ni de largeur nulle', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const board = await populate(a);
    const out = join(kit.env.root, 'recus', 'tableau.posprojet');
    await call(a, 'projectfile.build', { projectId: board.projectId, filePath: out, plain: true });
    const good = readFileSync(out);
    const forged = kit.put(
      forge(good, (body) => {
        const entries = table(body, 'board_card_template_entries');
        const labels = table(body, 'board_card_template_labels');
        for (let i = 0; i < entries.rows.length; i++) setCell(entries, i, 'position', 0);
        setCell(entries, 0, 'text', 'Case\u0007\u200B nettoyée\u202E');
        setCell(labels, 0, 'label_name', 'Nom\u202E\nd’étiquette');
      }),
    );
    const insp = await kit.inspectOk(forged);
    await call(b, 'projectfile.apply', { filePath: forged, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    const read = await readTemplates(b, board.projectId);
    expect(read).toHaveLength(2);
    expect(read.every((t) => t.usable)).toBe(true);
    const text = JSON.stringify(read);
    expect(text).not.toMatch(/\\u0000|\\u0007|\\u202e|\\u200b/i);
    for (const t of read) {
      for (const e of t.entries) expect(e).toBe(e.replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '').trim());
      for (const n of t.labelNames) expect(n).not.toMatch(/[\n\u202E]/);
    }
    expect(read.flatMap((t) => t.entries)).toContain('Case nettoyée');
    expect(read.flatMap((t) => t.labelNames)).toContain('Nomd’étiquette');
  }, 240_000);

  it('projet supprimé puis restauré (A5) : les modèles sont intacts', async () => {
    env = testEnv();
    const { app } = await poste(env, 'Paul');
    const board = await populate(app);
    const before = ROWS(app);
    const p = (await call(app, 'projects.get', { id: board.projectId })).project;
    const del = await call(app, 'projects.delete', { id: p.id, rev: p.rev });
    expect(ROWS(app)).toBe(before);
    await call(app, 'projects.restore', { id: p.id, rev: del.rev });
    expect(ROWS(app)).toBe(before);
    expect((await readTemplates(app, board.projectId)).map((t) => t.title)).toEqual(['Premier modèle', 'Second modèle']);
  }, 120_000);
});
