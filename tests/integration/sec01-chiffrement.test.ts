/**
 * Chiffrement au repos de l'espace (constat SEC-01 de l'audit du 2026-12-11, décision D-315).
 *
 * Critère d'acceptation de l'audit : « lorsque workspace.sqlite est ouvert hors application, alors son contenu est
 * illisible ». Plus : clé gardée sur le poste (ouverture sans rien demander), mot de passe de l'espace demandé sur un
 * autre poste, changement du mot de passe, espace antérieur en clair chiffré à l'ouverture, sauvegarde chiffrée
 * restaurable ailleurs avec son seul mot de passe, clé jamais écrite en clair dans le dossier.
 */
import Database from 'better-sqlite3-multiple-ciphers';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { KEY_COPY_FILE, KEY_FILE, PENDING_KEY_FILE, readKeyFile, STATION_KEYS_FILE, StationKeyStore, type KeyCipher } from '../../src/backend/workspace/keys';
import { DB_FILE, MANIFEST_FILE } from '../../src/backend/workspace/layout';
import { removeTreeSync } from '../../src/backend/util/files';

const PW = 'mot-de-passe-espace-QA';
const MARQUE = 'Projet-très-confidentiel-SEC01';
const roots: string[] = [];
const apps: BackendApp[] = [];

afterEach(() => {
  for (const a of apps.splice(0)) a.dispose();
  for (const r of roots.splice(0)) removeTreeSync(r);
});

function root(): string {
  const r = mkdtempSync(join(tmpdir(), 'pos-sec01-'));
  roots.push(r);
  mkdirSync(join(r, 'sorties'));
  return r;
}

/** Chiffrement du système simulé (inversion des octets + préfixe) : prouve seulement que la clé n'est pas écrite telle quelle. */
const fakeCipher: KeyCipher = {
  available: () => true,
  encrypt: (plain) => Buffer.concat([Buffer.from('OS:'), Buffer.from(plain, 'utf8').reverse()]),
  decrypt: (enc) => {
    if (enc.subarray(0, 3).toString() !== 'OS:') throw new Error('pas à moi');
    return Buffer.from(enc.subarray(3)).reverse().toString('utf8');
  },
};

function makeApp(r: string, poste: string, keyCipher: KeyCipher | null = null): BackendApp {
  const app = new BackendApp({ rememberWithoutProtection: true,
    settingsDir: join(r, `reglages-${poste}`),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(r, 'espaces'),
    defaultUserName: 'Testeur',
    keyCipher,
  });
  apps.push(app);
  return app;
}

async function createWithProject(app: BackendApp, dir: string, password?: string, rememberOnStation?: boolean) {
  await app.call('workspace.create', { directory: dir, name: 'Espace chiffré', ...(password ? { password } : {}), ...(rememberOnStation ? { rememberOnStation } : {}) });
  await app.call('projects.create', { name: MARQUE, methodKey: 'builtin.simple' });
}

describe('SEC-01 : base de l’espace chiffrée au repos (D-315)', () => {
  it('workspace.sqlite est illisible hors de l’application ; la clé n’est jamais écrite en clair dans l’espace', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'a');
    const app = makeApp(r, 'p1', fakeCipher);
    await createWithProject(app, dir, PW, true);
    app.dispose();

    const raw = readFileSync(join(dir, DB_FILE));
    expect(raw.subarray(0, 16).toString('latin1')).not.toBe('SQLite format 3\0');
    expect(raw.includes(Buffer.from(MARQUE, 'utf8'))).toBe(false);
    // Un client SQLite sans la clé (le moteur lui-même, ouvert directement) ne lit rien.
    expect(() => {
      const d = new Database(join(dir, DB_FILE), { readonly: true });
      try {
        d.prepare('SELECT name FROM sqlite_master').all();
      } finally {
        d.close();
      }
    }).toThrow(/not a database/);

    // Clé de données : ni dans le dossier de l'espace (seulement chiffrée par le mot de passe), ni en clair sur le poste.
    const file = readKeyFile(dir)!;
    const kept = new StationKeyStore(join(r, 'reglages-p1'), fakeCipher).get(file.keyId)!;
    expect(kept.protection).toBe('os');
    const hex = Buffer.from(kept.key).toString('hex');
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (name !== 'files' && existsSync(p)) expect(readFileSync(p).includes(Buffer.from(hex)), name).toBe(false);
    }
    expect(readFileSync(join(r, 'reglages-p1', STATION_KEYS_FILE), 'utf8')).not.toContain(hex);
    // Avec la bonne clé, la base se lit.
    const db = new SqliteDb(join(dir, DB_FILE), { readOnly: true, key: kept.key });
    expect(db.get<{ name: string }>('SELECT name FROM projects')?.name).toBe(MARQUE);
    db.close();
  });

  it('case « Se souvenir sur ce poste » décochée : mot de passe demandé à chaque ouverture, rien d’écrit sur le poste', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'b');
    const p1 = makeApp(r, 'p1');
    await createWithProject(p1, dir, PW);
    expect(await p1.call('workspace.keyStatus')).toEqual({ passwordSet: true, remembered: false, protection: 'none' });
    // Rien n'est écrit sur le poste : la clé n'est tenue qu'en mémoire tant que l'espace est ouvert.
    const keyId = readKeyFile(dir)!.keyId;
    expect(existsSync(join(r, 'reglages-p1', STATION_KEYS_FILE)) ? readFileSync(join(r, 'reglages-p1', STATION_KEYS_FILE), 'utf8') : '').not.toContain(keyId);
    // Fermer l'espace oublie la clé : le rouvrir, même sans quitter l'application, redemande le mot de passe.
    await p1.call('workspace.close');
    await expect(p1.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { passwordSet: true, wrongPassword: false } });
    await p1.call('workspace.open', { directory: dir, password: PW });
    p1.dispose();
    const again = makeApp(r, 'p1');
    await expect(again.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { passwordSet: true } });
    await expect(again.call('workspace.open', { directory: dir, password: 'pas le bon mot de passe' })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { wrongPassword: true } });
    expect(existsSync(join(dir, '.project-os.lock'))).toBe(false);
    await again.call('workspace.open', { directory: dir, password: PW });
    expect((await again.call('projects.list', {})).map((p) => p.name)).toContain(MARQUE);
    // Une sauvegarde reste possible avec la clé tenue en mémoire.
    await again.call('backup.create', { destination: join(r, 'memoire.posbackup'), password: 'sauvegarde-essai' });
    again.dispose();
    expect(existsSync(join(r, 'reglages-p1', STATION_KEYS_FILE)) ? readFileSync(join(r, 'reglages-p1', STATION_KEYS_FILE), 'utf8') : '').not.toContain(keyId);
  });

  it('case cochée : le poste se souvient de l’espace ; « Oublier ce poste » redemande le mot de passe', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'b2');
    const p1 = makeApp(r, 'p1');
    await createWithProject(p1, dir, PW);
    p1.dispose();

    // Autre poste : ouverture avec la case cochée, puis relance sans rien demander.
    const p2 = makeApp(r, 'p2');
    await p2.call('workspace.open', { directory: dir, password: PW, rememberOnStation: true });
    expect(await p2.call('workspace.keyStatus')).toMatchObject({ passwordSet: true, remembered: true });
    p2.dispose();
    const p2bis = makeApp(r, 'p2');
    await p2bis.call('workspace.open', { directory: dir });
    // « Oublier ce poste » : l'espace reste ouvert (clé en mémoire), mais la relance redemande le mot de passe.
    // Oublier exige le mot de passe (sinon l'espace pourrait devenir impossible à rouvrir), un faux est refusé.
    await expect(p2bis.call('workspace.rememberOnStation', { remember: false })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(p2bis.call('workspace.rememberOnStation', { remember: false, password: 'pas le bon mot de passe' })).rejects.toMatchObject({ code: 'VALIDATION', details: { wrongPassword: true } });
    expect(await p2bis.call('workspace.rememberOnStation', { remember: false, password: PW })).toMatchObject({ remembered: false });
    expect((await p2bis.call('projects.list', {})).map((p) => p.name)).toContain(MARQUE);
    const journal = (await p2bis.call('history.list', { limit: 10 })).map((e) => e.action);
    expect(journal).toContain('key_forgotten');
    p2bis.dispose();
    const p2ter = makeApp(r, 'p2');
    await expect(p2ter.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
    await p2ter.call('workspace.open', { directory: dir, password: PW });
    // Se souvenir depuis le Coffre : le mot de passe est exigé, un faux est refusé.
    await expect(p2ter.call('workspace.rememberOnStation', { remember: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(p2ter.call('workspace.rememberOnStation', { remember: true, password: 'pas le bon mot de passe' })).rejects.toMatchObject({ code: 'VALIDATION', details: { wrongPassword: true } });
    expect(await p2ter.call('workspace.rememberOnStation', { remember: true, password: PW })).toMatchObject({ remembered: true });
    p2ter.dispose();
    const p2quater = makeApp(r, 'p2');
    await p2quater.call('workspace.open', { directory: dir });
  });

  it('ouverture qui échoue après le mot de passe : la clé tenue en mémoire est oubliée (revue indépendante)', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'b3');
    const p1 = makeApp(r, 'p1');
    await createWithProject(p1, dir, PW);
    p1.dispose();
    // Manifeste qui ne correspond plus à la base : l'ouverture échoue après le contrôle de la base, clé déjà ouverte.
    const manifestPath = join(dir, MANIFEST_FILE);
    const original = readFileSync(manifestPath, 'utf8');
    const parsed = JSON.parse(original) as { id: string };
    const otherId = parsed.id.slice(0, -1) + (parsed.id.endsWith('0') ? '1' : '0');
    writeFileSync(manifestPath, JSON.stringify({ ...parsed, id: otherId }));
    const p2 = makeApp(r, 'p1');
    await expect(p2.call('workspace.open', { directory: dir, password: PW })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    writeFileSync(manifestPath, original);
    await expect(p2.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
    await p2.call('workspace.open', { directory: dir, password: PW });
  });

  it('espace sans mot de passe : ouvert seulement sur son poste ; mot de passe choisi puis changé (ancien exigé), journal tenu', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'c');
    const p0 = makeApp(r, 'p1');
    await createWithProject(p0, dir);
    expect(await p0.call('workspace.keyStatus')).toMatchObject({ passwordSet: false });
    p0.dispose();
    const p2 = makeApp(r, 'p2');
    await expect(p2.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { passwordSet: false } });
    p2.dispose();
    const p1 = makeApp(r, 'p1');
    await p1.call('workspace.open', { directory: dir });

    await expect(p1.call('workspace.setPassword', { password: 'court' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await p1.call('workspace.setPassword', { password: PW });
    await expect(p1.call('workspace.setPassword', { password: 'nouveau-mot-de-passe' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(p1.call('workspace.setPassword', { current: 'faux-mot-de-passe', password: 'nouveau-mot-de-passe' })).rejects.toMatchObject({ code: 'VALIDATION', details: { wrongPassword: true } });
    await p1.call('workspace.setPassword', { current: PW, password: 'nouveau-mot-de-passe' });
    const actions = (await p1.call('history.list', { limit: 10 })).map((e) => e.action);
    expect(actions).toEqual(expect.arrayContaining(['password_set', 'password_changed']));
    expect(JSON.stringify(await p1.call('history.list', { limit: 10 }))).not.toContain('nouveau-mot-de-passe');
    p1.dispose();

    const p3 = makeApp(r, 'p3');
    await expect(p3.call('workspace.open', { directory: dir, password: PW })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { wrongPassword: true } });
    await p3.call('workspace.open', { directory: dir, password: 'nouveau-mot-de-passe' });
  });

  it('espace antérieur en clair : protégé seulement avec l’accord de la personne et un mot de passe, une fois, inscrit au journal (SEC-N02)', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'd');
    const p1 = makeApp(r, 'p1');
    await createWithProject(p1, dir);
    p1.dispose();
    // Retour à l'état d'avant le chiffrement : base remise en clair, fichier de clé retiré.
    const file = readKeyFile(dir)!;
    const key = new StationKeyStore(join(r, 'reglages-p1'), null).get(file.keyId)!.key;
    const db = new SqliteDb(join(dir, DB_FILE), { key });
    db.rekey(null);
    db.close();
    // Espace antérieur au chiffrement : ni fichier de clé, ni copie de secours.
    rmSync(join(dir, KEY_FILE));
    rmSync(join(dir, KEY_COPY_FILE));
    expect(readFileSync(join(dir, DB_FILE)).subarray(0, 15).toString()).toBe('SQLite format 3');
    // Conversion précédente interrompue (revue B1) : copie de travail abandonnée, et un processus arrêté en pleine écriture
    // laisse un journal de reprise. La conversion travaille sur une copie : la base d'origine reste lisible jusqu'au bout.
    writeFileSync(join(dir, `${DB_FILE}.chiffrement`), 'copie abandonnée');
    const killed = spawnSync(process.execPath, ['-e', `
      const Database = require(${JSON.stringify(resolve('node_modules/better-sqlite3-multiple-ciphers'))});
      const db = new Database(${JSON.stringify(join(dir, DB_FILE))});
      db.exec("PRAGMA cache_size = 1; BEGIN; UPDATE projects SET name = 'écrasé'; CREATE TABLE lest (x); INSERT INTO lest SELECT randomblob(4096) FROM (WITH RECURSIVE c(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM c WHERE n < 500) SELECT n FROM c);");
      process.exit(9);
    `]);
    expect(killed.status).toBe(9);
    expect(existsSync(join(dir, `${DB_FILE}-journal`)), 'journal de reprise laissé').toBe(true);

    // Poste qui ne connaît pas l'espace : jamais protégé sans accord ; rien n'est écrit dans l'espace.
    const p2 = makeApp(r, 'p2');
    const before = readdirSync(dir).sort();
    await expect(p2.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_NOT_PROTECTED', details: { directory: dir } });
    await expect(p2.call('workspace.open', { directory: dir, protectWithPassword: 'court' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(readdirSync(dir).sort()).toEqual(before);
    expect(existsSync(join(dir, KEY_FILE))).toBe(false);
    await p2.call('workspace.open', { directory: dir, protectWithPassword: PW });
    expect(readFileSync(join(dir, DB_FILE)).includes(Buffer.from(MARQUE))).toBe(false);
    expect(readKeyFile(dir)!.password).not.toBeNull();
    // Espace ouvert : seul le journal de la base, vide entre deux gestes (D-842), est à côté d'elle.
    expect(readdirSync(dir).filter((n) => n.startsWith(DB_FILE) && n !== DB_FILE && !(n === `${DB_FILE}-journal` && statSync(join(dir, n)).size === 0))).toEqual([]);
    expect(readdirSync(dir).filter((n) => n.startsWith(KEY_FILE) && n !== KEY_FILE)).toEqual([]);
    // Écriture interrompue annulée (journal rejoué avant la copie), puis base chiffrée.
    expect((await p2.call('projects.list', {})).map((p) => p.name)).toContain(MARQUE);
    expect((await p2.call('history.list', { limit: 5 })).map((e) => e.action)).toContain('encrypted');
    expect(await p2.call('workspace.keyStatus')).toMatchObject({ passwordSet: true, remembered: false });
    p2.dispose();
    // Case « Se souvenir » décochée : le mot de passe choisi est demandé à la réouverture ; conversion faite une seule fois.
    const p2bis = makeApp(r, 'p2');
    await expect(p2bis.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { passwordSet: true } });
    await p2bis.call('workspace.open', { directory: dir, password: PW });
    expect((await p2bis.call('history.list', { limit: 50 })).filter((e) => e.action === 'encrypted')).toHaveLength(1);
  });

  it('conversion interrompue après le chiffrement de la base : la clé est retrouvée dans le fichier provisoire (SEC-N02)', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'e');
    const p1 = makeApp(r, 'p1');
    await createWithProject(p1, dir, PW);
    p1.dispose();
    // État laissé par un arrêt entre le renommage de la base chiffrée et celui de son fichier de clé.
    renameSync(join(dir, KEY_FILE), join(dir, PENDING_KEY_FILE));
    rmSync(join(dir, KEY_COPY_FILE)); // la copie de secours n'est écrite qu'une fois la conversion finie
    const p2 = makeApp(r, 'p2');
    await expect(p2.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
    expect(existsSync(join(dir, KEY_FILE))).toBe(false);
    await p2.call('workspace.open', { directory: dir, password: PW });
    expect(existsSync(join(dir, KEY_FILE))).toBe(true);
    expect(existsSync(join(dir, PENDING_KEY_FILE))).toBe(false);
    expect((await p2.call('projects.list', {})).map((p) => p.name)).toContain(MARQUE);
  });

  it('sauvegarde chiffrée : restaurée sur un autre poste avec son seul mot de passe ; la clé n’est pas écrite dans l’espace restauré', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'e');
    const p1 = makeApp(r, 'p1');
    await createWithProject(p1, dir); // sans mot de passe d'espace : la sauvegarde suffit
    const archive = join(r, 'sorties', 'e.posbackup');
    await p1.call('backup.create', { destination: archive, password: 'mot-de-passe-sauvegarde' });
    p1.dispose();

    const p2 = makeApp(r, 'p2');
    const target = join(r, 'restaure', 'e');
    const keyId = (await p2.call('backup.inspect', { path: archive, password: 'mot-de-passe-sauvegarde' })) && readKeyFile(dir)!.keyId;
    // Une vérification n'écrit rien sur le poste (revue I2) : la clé n'y est gardée qu'après une restauration réussie.
    expect(new StationKeyStore(join(r, 'reglages-p2'), null).get(keyId)).toBeNull();
    await p2.call('backup.restore', { path: archive, password: 'mot-de-passe-sauvegarde', directory: target });
    expect(new StationKeyStore(join(r, 'reglages-p2'), null).get(keyId)).not.toBeNull();
    expect(existsSync(join(target, 'project-os-dbkey.json'))).toBe(false);
    expect(existsSync(join(target, KEY_FILE))).toBe(true);
    expect(readFileSync(join(target, DB_FILE)).includes(Buffer.from(MARQUE))).toBe(false);
    await p2.call('workspace.open', { directory: target });
    expect((await p2.call('projects.list', {})).map((p) => p.name)).toContain(MARQUE);
  });

  it('espace avec mot de passe restauré ailleurs : clé en mémoire pour l’ouverture qui suit, oubliée si elle ne sert pas', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'e2');
    const p1 = makeApp(r, 'p1');
    await createWithProject(p1, dir, PW);
    const archive = join(r, 'sorties', 'e2.posbackup');
    await p1.call('backup.create', { destination: archive, password: 'mot-de-passe-sauvegarde' });
    p1.dispose();

    const p2 = makeApp(r, 'p2');
    const keyId = readKeyFile(dir)!.keyId;
    // Restauré puis ouvert aussitôt : sans mot de passe d'espace, rien d'écrit sur le poste.
    const a = join(r, 'restaure', 'e2a');
    await p2.call('backup.restore', { path: archive, password: 'mot-de-passe-sauvegarde', directory: a });
    await p2.call('workspace.open', { directory: a });
    expect(new StationKeyStore(join(r, 'reglages-p2'), null).get(keyId)).toBeNull();
    await p2.call('workspace.close');
    await expect(p2.call('workspace.open', { directory: a })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
    // Restauré mais jamais ouvert : la clé est oubliée dès qu'un autre espace est créé ou ouvert.
    const b = join(r, 'restaure', 'e2b');
    await p2.call('backup.restore', { path: archive, password: 'mot-de-passe-sauvegarde', directory: b });
    await p2.call('workspace.create', { directory: join(r, 'espaces', 'autre'), name: 'Autre' });
    await expect(p2.call('workspace.open', { directory: b })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
  });

  it('archive sans mot de passe (instantané interne) d’un espace chiffré : ne porte jamais la clé ; ailleurs, mot de passe de l’espace demandé', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'f');
    const p1 = makeApp(r, 'p1');
    await createWithProject(p1, dir, PW);
    const zip = join(r, 'sorties', 'f.zip');
    await p1.call('backup.create', { destination: zip });
    p1.dispose();
    const p2 = makeApp(r, 'p2');
    await expect(p2.call('backup.inspect', { path: zip })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
    const checked = await p2.call('backup.inspect', { path: zip, workspacePassword: PW });
    expect(checked.valid).toBe(true);
  });
});
