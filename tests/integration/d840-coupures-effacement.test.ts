/**
 * Coupures et effacement (audit du 29/12/2026), sur l'API réelle :
 * - D-840 : la marque « Espace de travail ouvert » abîmée se reprend après confirmation, jamais d'office ;
 * - D-842, D-843 : journal vidé à chaque geste, retiré à la fermeture ; règles inconnues de la base retirées à l'ouverture ;
 * - D-841 : un fichier effacé que le système retient est noté, dit, puis retiré à l'ouverture suivante.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { setAsideOrphans } from '../../src/backend/workspace/orphan-files';
import { openWorkspaceDbWithPassword, testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let dir: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'WS' });
});
afterEach(() => env.cleanup());
const db = () => app.requireSession().db;

describe('marque « ouvert » illisible (D-840)', () => {
  const nonce = '01234567-89ab-cdef-0123-456789abcdef';
  const lock = () => join(dir, '.project-os.lock');
  const pose = (content: string | Buffer, name = `${nonce}.json`) => {
    mkdirSync(lock());
    writeFileSync(join(lock(), name), content);
  };
  const refusal = async (params: Record<string, unknown> = {}) => {
    const r = await app.invoke('workspace.open', { directory: dir, ...params });
    if (r.ok) throw new Error('ouverture acceptée');
    return r.error;
  };

  /** Ce que l'écran cite pour reprendre ; `null` : aucune reprise proposée. */
  const offered = (error: { details?: unknown }) => {
    const d = error.details as { host?: string; since?: string; canTakeOver?: boolean; damaged?: boolean; user?: unknown } | undefined;
    return d?.host && d.since && d.canTakeOver ? { host: d.host, since: d.since, damaged: d.damaged, user: d.user } : null;
  };

  it.each([['vide', ''], ['remplie de zéros', Buffer.alloc(200)], ['coupée', '{"pid":12,"ho']])('%s : refusée d’abord, reprise après confirmation, inscrite au Journal', async (_, content) => {
    await app.call('workspace.close');
    pose(content);
    const error = await refusal();
    expect(error.code).toBe('WORKSPACE_LOCKED');
    const shown = offered(error)!;
    expect(shown).toMatchObject({ damaged: true, user: null });
    // Rien n'a bougé avant la confirmation.
    expect(readdirSync(lock())).toEqual([`${nonce}.json`]);
    await app.call('workspace.open', { directory: dir, takeOverLock: { host: shown.host, since: shown.since } });
    const taken = (await app.call('history.list', { limit: 20 })).filter((e) => e.action === 'lock_taken_over');
    expect(taken).toHaveLength(1);
    expect(JSON.stringify(taken[0]!.data)).toContain('illisible');
    expect(JSON.stringify(taken[0]!.data)).not.toContain(nonce);
  });

  it('une confirmation ne vaut que pour la marque affichée', async () => {
    await app.call('workspace.close');
    pose('');
    const shown = offered(await refusal())!;
    rmSync(lock(), { recursive: true });
    const other = 'fedcba98-7654-3210-fedc-ba9876543210.json';
    pose('', other);
    const again = await refusal({ takeOverLock: { host: shown.host, since: shown.since } });
    expect(again.details).toMatchObject({ changed: true, damaged: true });
    expect(readdirSync(lock())).toEqual([other]);
  });

  it('une ouverture qui échoue après la reprise remet la marque telle quelle', async () => {
    await app.call('workspace.close');
    pose('{"pid":12,"ho');
    const shown = offered(await refusal())!;
    writeFileSync(join(dir, 'workspace.sqlite'), Buffer.alloc(8192, 7));
    expect((await refusal({ takeOverLock: { host: shown.host, since: shown.since } })).code).toBe('WORKSPACE_INVALID');
    expect(readFileSync(join(lock(), `${nonce}.json`), 'utf8')).toBe('{"pid":12,"ho');
  });

  it.skipIf(process.platform === 'win32')('un lien à la place de la marque : jamais suivi, refusé sans reprise proposée', async () => {
    await app.call('workspace.close');
    const elsewhere = join(env.root, 'ailleurs.txt');
    writeFileSync(elsewhere, '');
    mkdirSync(lock());
    symlinkSync(elsewhere, join(lock(), `${nonce}.json`));
    expect(offered(await refusal())).toBeNull();
    expect(readdirSync(lock())).toEqual([`${nonce}.json`]);
  });

  it('un contenu lisible mais inconnu, ou deux marques, restent refusés sans reprise proposée', async () => {
    await app.call('workspace.close');
    pose('{"format":"plus récent"}');
    expect(offered(await refusal())).toBeNull();
    writeFileSync(join(lock(), `${nonce}.json`), '');
    writeFileSync(join(lock(), 'fedcba98-7654-3210-fedc-ba9876543210.json'), '');
    expect(offered(await refusal())).toBeNull();
  });
});

describe('fichiers d’un élément effacé (D-841)', () => {
  /** Élément en corbeille avec une pièce jointe ; rend le chemin de la pièce sur le disque. */
  async function trashed(): Promise<{ projectId: string; id: string; path: string; rel: string }> {
    const projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
    const item = await app.call('items.create', { projectId, typeKey: 'action', title: 'À effacer' });
    const source = join(env.root, 'piece.txt');
    writeFileSync(source, 'Contenu à effacer');
    await app.call('cardfile.add', { itemId: item.id, sourcePath: source });
    await app.call('items.delete', { id: item.id, rev: (await app.call('items.get', { id: item.id })).rev });
    const rel = db().get<{ p: string }>('SELECT relative_path AS p FROM card_files WHERE item_id = ?', item.id)!.p;
    return { projectId, id: item.id, rel, path: join(dir, ...rel.split('/')) };
  }
  /** Fichier que le système refuse de retirer, sur tous les systèmes et sous tout compte : un dossier plein du même nom. */
  function hold(path: string): () => void {
    rmSync(path, { force: true });
    mkdirSync(path);
    writeFileSync(join(path, 'tenu'), '');
    return () => {
      rmSync(path, { recursive: true });
      writeFileSync(path, 'Contenu à effacer');
    };
  }

  it('retenu : dit à la personne, puis retiré à l’ouverture suivante avec son dossier', async () => {
    const t = await trashed();
    expect(existsSync(t.path)).toBe(true);
    const release = hold(t.path);
    const res = await app.call('trash.purge', { projectId: t.projectId, targets: [{ kind: 'item', id: t.id }] });
    expect(res.filesLeft).toEqual([t.rel]);
    expect(await app.call('trash.filesLeft', {})).toEqual({ count: 1 });
    release();
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: dir });
    expect(existsSync(t.path)).toBe(false);
    expect(existsSync(join(dir, 'files', 'cards', t.id))).toBe(false);
    expect(await app.call('trash.filesLeft', {})).toEqual({ count: 0 });
  });

  it('élément revenu entre-temps : son fichier n’est pas touché', async () => {
    const t = await trashed();
    db().run("INSERT INTO trash_pending_files (purge_id, erased_id, kind, path) VALUES ('p', ?, 'file', ?)", t.id, t.rel);
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: dir });
    expect(existsSync(t.path)).toBe(true);
    expect(await app.call('trash.filesLeft', {})).toEqual({ count: 0 });
  });

  it('retenu puis relâché : jamais déplacé parmi les fichiers sans propriétaire, où il serait oublié', async () => {
    const { id, rel, path } = await trashed();
    db().run("INSERT INTO trash_pending_files (purge_id, erased_id, kind, path) VALUES ('p', 'parti', 'file', ?)", rel);
    db().run('DELETE FROM card_files WHERE item_id = ?', id);
    const later = new Date(Date.now() + 48 * 3600_000);
    expect(setAsideOrphans(db(), dir, later).moved).toBe(0);
    expect(existsSync(path)).toBe(true);
    db().run('DELETE FROM trash_pending_files');
    expect(setAsideOrphans(db(), dir, later).moved).toBe(1);
  });

  it('ancienne copie mise de côté : reprise aussi, jamais hors de son dossier', async () => {
    const aside = join(dir, 'fichiers-mis-de-cote', 'essai');
    mkdirSync(aside, { recursive: true });
    writeFileSync(join(aside, 'copie.txt'), 'x');
    writeFileSync(join(env.root, 'dehors.txt'), 'x');
    for (const path of ['fichiers-mis-de-cote/essai/copie.txt', 'fichiers-mis-de-cote/../../../dehors.txt']) db().run("INSERT INTO trash_pending_files (purge_id, erased_id, kind, path) VALUES ('p', 'p', 'file', ?)", path);
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: dir });
    expect(existsSync(join(aside, 'copie.txt'))).toBe(false);
    expect(existsSync(join(env.root, 'dehors.txt'))).toBe(true);
  });
});

describe('base (D-842, D-843)', () => {
  it('le journal est vidé à chaque geste, et retiré à la fermeture', async () => {
    expect(db().get('PRAGMA journal_mode')).toEqual({ journal_mode: 'truncate' });
    expect(db().get('PRAGMA synchronous')).toEqual({ synchronous: 2 });
    expect(db().get('PRAGMA trusted_schema')).toEqual({ trusted_schema: 0 });
    const journal = join(dir, 'workspace.sqlite-journal');
    await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
    expect(statSync(journal).size).toBe(0);
    await app.call('workspace.close');
    expect(existsSync(journal)).toBe(false);
  });

  it('une règle inconnue est retirée, une règle changée est remise, et le Journal le dit ; sinon rien n’est noté', async () => {
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: dir });
    const noted = async () => (await app.call('history.list', { limit: 50 })).filter((e) => e.action === 'schema_rules_removed');
    expect(await noted()).toEqual([]);
    const rules = () => db().all("SELECT type, name, sql FROM sqlite_master WHERE type IN ('trigger', 'view') ORDER BY type, name");
    const before = rules();
    db().exec('CREATE VIEW en_trop AS SELECT 1 AS x');
    db().exec('CREATE TRIGGER en_trop_aussi AFTER INSERT ON projects BEGIN SELECT 1; END');
    db().exec('DROP TRIGGER events_no_update');
    db().exec('CREATE TRIGGER events_no_update BEFORE UPDATE ON events BEGIN SELECT 1; END');
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: dir });
    expect(rules()).toEqual(before);
    expect(await noted()).toHaveLength(1);
    expect((await noted())[0]!.data).toMatchObject({ count: 3 });
  });
});

it('règle inconnue et mise à jour en attente : la copie de sécurité d’avant se restaure (D-843)', async () => {
  const given = join(__dirname, '../fixtures/espaces-livres/0.9.1-complet');
  const words = JSON.parse(readFileSync(`${given}.json`, 'utf8')) as { motDePasseSauvegarde: string; motDePasseEspace: string };
  const old = join(env.root, 'ancien');
  await app.call('workspace.close');
  await app.call('backup.restore', { path: `${given}.posbackup`, directory: old, password: words.motDePasseSauvegarde });
  const raw = openWorkspaceDbWithPassword(old, words.motDePasseEspace);
  raw.exec('CREATE TRIGGER en_trop AFTER INSERT ON projects BEGIN SELECT 1; END');
  raw.close();
  await app.call('workspace.open', { directory: old, password: words.motDePasseEspace });
  expect((await app.call('history.list', { limit: 200 })).filter((e) => e.action === 'schema_rules_removed')).toHaveLength(1);
  const auto = join(old, 'files', 'backup', 'auto');
  const copy = readdirSync(auto).find((n) => n.startsWith('avant-migration-') && n.endsWith('.posbackup'))!;
  await app.call('workspace.close');
  await app.call('backup.restore', { path: join(auto, copy), directory: join(env.root, 'retour'), workspacePassword: words.motDePasseEspace });
  expect(existsSync(join(env.root, 'retour', 'workspace.sqlite'))).toBe(true);
}, 60_000);

describe('clés du poste, base vide, disque plein (D-844)', () => {
  const PW = 'essai-chiffrement';
  const keysFile = () => join(env.settingsDir, 'workspace-keys.json');
  const setAside = () => readdirSync(env.settingsDir).filter((n) => n.startsWith('workspace-keys.json.abime-'));

  it.each([['vide', ''], ['rempli de zéros', Buffer.alloc(64)]])('fichier des clés %s : le mot de passe ouvre, l’ancien fichier est mis de côté', async (_, content) => {
    const protegee = join(env.workspacesDir, 'protegee');
    await app.call('workspace.close');
    await app.call('workspace.create', { directory: protegee, name: 'P', password: PW, rememberOnStation: true });
    await app.call('workspace.close');
    writeFileSync(keysFile(), content);
    const again = env.makeApp();
    await expect(again.call('workspace.open', { directory: protegee })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { passwordSet: true } });
    expect(setAside()).toEqual([]);
    await again.call('workspace.open', { directory: protegee, password: PW, rememberOnStation: true });
    expect(setAside()).toHaveLength(1);
    await again.call('workspace.close');
    await again.call('workspace.open', { directory: protegee });
    again.dispose();
  });

  it('fichier des clés abîmé, Espace de travail sans mot de passe : la vraie raison est dite', async () => {
    await app.call('workspace.close');
    writeFileSync(join(env.settingsDir, 'workspace-keys.json'), '');
    const r = await env.makeApp().invoke('workspace.open', { directory: dir });
    expect(r.ok ? '' : r.error.message).toContain('fichier des clés de ce poste est abîmé');
  });

  it('fichier des clés d’une autre version : refusé et intact, il porte peut-être toutes les clés', async () => {
    await app.call('workspace.close');
    writeFileSync(keysFile(), '{"version":9,"keys":{}}');
    await expect(env.makeApp().call('workspace.open', { directory: dir })).rejects.toThrow(/d’une version inconnue : il n’a pas été modifié/);
    expect(readFileSync(keysFile(), 'utf8')).toBe('{"version":9,"keys":{}}');
  });

  it('base de 0 octet : dite endommagée, avec la restauration, et rien n’est écrit', async () => {
    await app.call('workspace.close');
    writeFileSync(join(dir, 'workspace.sqlite'), '');
    const before = readdirSync(dir).sort();
    await expect(app.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', message: expect.stringContaining('restaurez votre dernière sauvegarde') });
    expect(readdirSync(dir).sort()).toEqual(before);
  });

  it('pièce refusée après sa copie : la copie est retirée, sauf si elle servait déjà', async () => {
    const projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
    const item = await app.call('items.create', { projectId, typeKey: 'action', title: 'Pièces' });
    const meeting = (await app.call('meetings.schedule', { projectId, title: 'Réunion', date: '2026-10-01' })).meeting;
    const source = join(env.root, 'piece.txt');
    writeFileSync(source, 'Pièce');
    const store = () => join(dir, 'files', '.contents');
    const kept = () => (existsSync(store()) ? readdirSync(store()) : []);
    const before = kept();
    for (const table of ['card_files', 'meeting_attachments']) db().exec(`CREATE TEMP TRIGGER refus_${table} BEFORE INSERT ON main.${table} BEGIN SELECT RAISE(ABORT, 'refus simulé'); END`);
    await expect(app.call('cardfile.add', { itemId: item.id, sourcePath: source })).rejects.toThrow();
    await expect(app.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: source })).rejects.toThrow();
    expect(kept()).toEqual(before);
    db().exec('DROP TRIGGER temp.refus_card_files');
    await app.call('cardfile.add', { itemId: item.id, sourcePath: source });
    const used = kept();
    expect(used).toHaveLength(before.length + 1);
    await expect(app.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: source })).rejects.toThrow();
    expect(kept()).toEqual(used);
  });

  it('texte mis à l’abri au verrouillage : effacé avec son élément, pas celui d’un autre', async () => {
    const projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
    const ids: string[] = [];
    for (const title of ['Effacé', 'Gardé']) {
      const item = await app.call('items.create', { projectId, typeKey: 'action', title });
      ids.push(item.id);
      await app.call('ui.keepUnsaved', { place: 'Fiche', route: null, projectId, about: { kind: 'item', id: item.id }, fields: [{ label: 'Description', value: `Saisie ${title}` }] });
    }
    await app.call('items.delete', { id: ids[0]!, rev: 1 });
    await app.call('trash.purge', { projectId, targets: [{ kind: 'item', id: ids[0]! }] });
    expect(db().all<{ id: string }>('SELECT about_id AS id FROM ui_unsaved_copies')).toEqual([{ id: ids[1] }]);
  });
});
