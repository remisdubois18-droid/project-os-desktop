/**
 * Constat SEC-N02 de l'audit du 2026-12-16 : un espace protégé par mot de passe acceptait une base de remplacement en clair.
 *
 * Critère d'acceptation : « Étant donné un espace chiffré, quand sa base est remplacée par une base non chiffrée (avec ou
 * sans fichier de clé), alors l'ouverture est refusée avec un message qui propose la restauration, rien n'est écrit dans
 * le dossier, et aucun fichier de clé n'est recréé. » Repris de l'essai de l'audit (passes/securite/essais/substitution.test.ts).
 */
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { KEY_COPY_FILE, KEY_FILE, openKeyFile, PENDING_KEY_FILE, readKeyFile, STATION_PROTECTED_FILE, StationKeyStore } from '../../src/backend/workspace/keys';
import { DB_FILE, MANIFEST_FILE } from '../../src/backend/workspace/layout';
import { removeTreeSync } from '../../src/backend/util/files';

const PW_VICTIME = 'mot-de-passe-victime-QA';
const PW_TIERS = 'mot-de-passe-tiers-QA';
const roots: string[] = [];
const apps: BackendApp[] = [];

afterEach(() => {
  for (const a of apps.splice(0)) a.dispose();
  for (const r of roots.splice(0)) removeTreeSync(r);
});

function app(r: string, poste: string): BackendApp {
  const a = new BackendApp({
    settingsDir: join(r, `reglages-${poste}`),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(r, 'espaces'),
    defaultUserName: 'Testeur',
    codeRequirement: 'off',
    keyCipher: null,
  });
  apps.push(a);
  return a;
}

/** Contenu du dossier de l'espace, sous-dossiers compris (noms, tailles, dates) : prouve que rien n'y est écrit. */
function snapshot(dir: string, prefix = ''): string[] {
  return readdirSync(dir)
    .sort()
    .flatMap((n) => {
      const st = statSync(join(dir, n));
      const line = `${prefix}${n}:${st.isFile() ? st.size : 'dossier'}:${st.mtimeMs}`;
      return st.isDirectory() ? [line, ...snapshot(join(dir, n), `${prefix}${n}/`)] : [line];
    });
}

/**
 * L'espace de la victime (mot de passe, sans « Se souvenir ») et une base EN CLAIR fabriquée par un tiers, avec l'identifiant
 * de l'espace de la victime (lisible dans son manifeste).
 */
async function scene(r: string): Promise<{ victime: string; clair: string }> {
  const victime = join(r, 'espaces', 'victime');
  const tiersDir = join(r, 'espaces', 'tiers');
  const v = app(r, 'victime');
  await v.call('workspace.create', { directory: victime, name: 'Espace de la victime', password: PW_VICTIME });
  await v.call('projects.create', { name: 'Projet LÉGITIME', methodKey: 'builtin.simple' });
  v.dispose();
  const t = app(r, 'tiers');
  await t.call('workspace.create', { directory: tiersDir, name: 'Espace du tiers', password: PW_TIERS });
  await t.call('projects.create', { name: 'Projet FABRIQUÉ par un tiers', methodKey: 'builtin.simple' });
  t.dispose();
  const clair = join(r, 'base-en-clair.sqlite');
  copyFileSync(join(tiersDir, DB_FILE), clair);
  const db = new SqliteDb(clair, { key: openKeyFile(readKeyFile(tiersDir)!, PW_TIERS)! });
  db.rekey(null);
  const id = (JSON.parse(readFileSync(join(victime, MANIFEST_FILE), 'utf8')) as { id: string }).id;
  db.run("UPDATE workspace_meta SET value = ? WHERE key = 'id'", id);
  db.close();
  expect(readFileSync(clair).subarray(0, 15).toString('latin1')).toBe('SQLite format 3');
  return { victime, clair };
}

describe('SEC-N02 : une base en clair ne remplace jamais celle d’un espace protégé', () => {
  it('base remplacée, fichier de clé gardé : refusée, sur le poste de la victime comme sur un poste neuf, sans rien écrire', async () => {
    const r = mkdtempSync(join(tmpdir(), 'pos-secn02-'));
    roots.push(r);
    const { victime, clair } = await scene(r);
    copyFileSync(clair, join(victime, DB_FILE));
    const before = snapshot(victime);
    for (const poste of ['victime', 'neuf']) {
      const a = app(r, poste);
      for (const params of [{ directory: victime, password: PW_VICTIME }, { directory: victime }, { directory: victime, protectWithPassword: PW_TIERS }]) {
        const refus = a.call('workspace.open', params);
        await expect(refus).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', details: { replacedDatabase: true } });
        await expect(refus).rejects.toThrow(/Restaurez une sauvegarde/);
      }
      a.dispose();
    }
    expect(snapshot(victime)).toEqual(before);
    expect(readFileSync(join(victime, DB_FILE)).subarray(0, 15).toString('latin1')).toBe('SQLite format 3');
  });

  it('base remplacée et fichier de clé retiré : refusée sur le poste qui connaît l’espace, aucun fichier de clé recréé', async () => {
    const r = mkdtempSync(join(tmpdir(), 'pos-secn02-'));
    roots.push(r);
    const { victime, clair } = await scene(r);
    // Le poste de la victime a inscrit l'espace comme protégé (sans clé : case « Se souvenir » décochée).
    expect(existsSync(join(r, 'reglages-victime', STATION_PROTECTED_FILE))).toBe(true);
    expect(readFileSync(join(r, 'reglages-victime', STATION_PROTECTED_FILE), 'utf8')).not.toMatch(/LÉGITIME|Espace de la victime|keyId/);
    copyFileSync(clair, join(victime, DB_FILE));
    rmSync(join(victime, KEY_FILE));
    rmSync(join(victime, KEY_COPY_FILE), { force: true });
    const before = snapshot(victime);
    const a = app(r, 'victime');
    for (const params of [{ directory: victime }, { directory: victime, protectWithPassword: PW_TIERS }]) {
      await expect(a.call('workspace.open', params)).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', details: { replacedDatabase: true } });
    }
    a.dispose();
    expect(snapshot(victime)).toEqual(before);
    expect(existsSync(join(victime, KEY_FILE))).toBe(false);

    // Poste qui n'a jamais vu l'espace : il ne peut pas savoir ; il ne l'ouvre pas sans accord et dit pourquoi se méfier.
    const neuf = app(r, 'neuf');
    const refus = neuf.call('workspace.open', { directory: victime });
    await expect(refus).rejects.toMatchObject({ code: 'WORKSPACE_NOT_PROTECTED' });
    await expect(refus).rejects.toThrow(/Si vous l’aviez déjà protégé, ne l’ouvrez pas/);
    expect(snapshot(victime)).toEqual(before);
  });

  it('base chiffrée et fichier de clé retiré : rouverte par la copie de secours (F2, DATA-N15) ; les deux retirés : refusée, la marche à suivre est donnée', async () => {
    const r = mkdtempSync(join(tmpdir(), 'pos-secn02-'));
    roots.push(r);
    const { victime } = await scene(r);
    // Fichier seul retiré : la copie de secours ouvre l'espace avec le mot de passe, et le fichier est remis.
    rmSync(join(victime, KEY_FILE));
    const parCopie = app(r, 'victime');
    await parCopie.call('workspace.open', { directory: victime, password: PW_VICTIME });
    expect(existsSync(join(victime, KEY_FILE))).toBe(true);
    expect((await parCopie.call('history.list', { limit: 20 })).map((e) => e.action)).toContain('key_file_repaired');
    parCopie.dispose();
    // Fichier et copie retirés, clé non gardée sur ce poste (case décochée) : refus qui dit quoi faire.
    rmSync(join(victime, KEY_FILE));
    rmSync(join(victime, KEY_COPY_FILE));
    const before = snapshot(victime);
    const a = app(r, 'victime');
    const refus = a.call('workspace.open', { directory: victime, password: PW_VICTIME });
    await expect(refus).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    await expect(refus).rejects.toThrow(/sa copie de secours sont absents.*restaurez une sauvegarde/);
    a.dispose();
    expect(existsSync(join(victime, KEY_FILE))).toBe(false);
    // Le verrou posé pendant l'essai est retiré ; aucun autre fichier n'apparaît.
    expect(snapshot(victime).map((l) => l.split(':')[0])).toEqual(before.map((l) => l.split(':')[0]));
  });

  it('poste qui a seulement OUVERT l’espace (créé ailleurs) : il le connaît aussi ; manifeste réécrit avec un autre identifiant : refusé par le dossier', async () => {
    const r = mkdtempSync(join(tmpdir(), 'pos-secn02-'));
    roots.push(r);
    const { victime, clair } = await scene(r);
    const lecteur = app(r, 'lecteur');
    await lecteur.call('workspace.open', { directory: victime, password: PW_VICTIME });
    lecteur.dispose();
    // Le tiers change l'identifiant de l'espace dans le manifeste et dans sa base, et retire le fichier de clé.
    const autreId = '0190a0b0-c0d0-7e0f-8a0b-0c0d0e0f1011';
    const db = new SqliteDb(clair);
    db.run("UPDATE workspace_meta SET value = ? WHERE key = 'id'", autreId);
    db.close();
    copyFileSync(clair, join(victime, DB_FILE));
    const manifeste = JSON.parse(readFileSync(join(victime, MANIFEST_FILE), 'utf8')) as Record<string, unknown>;
    writeFileSync(join(victime, MANIFEST_FILE), JSON.stringify({ ...manifeste, id: autreId }));
    rmSync(join(victime, KEY_FILE));
    rmSync(join(victime, KEY_COPY_FILE), { force: true });
    const before = snapshot(victime);
    const again = app(r, 'lecteur');
    await expect(again.call('workspace.open', { directory: victime, protectWithPassword: PW_TIERS })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', details: { replacedDatabase: true } });
    again.dispose();
    expect(snapshot(victime)).toEqual(before);
  });

  it('liste des espaces protégés abîmée : les ouvertures normales passent, une base en clair est refusée par prudence', async () => {
    const r = mkdtempSync(join(tmpdir(), 'pos-secn02-'));
    roots.push(r);
    const { victime, clair } = await scene(r);
    writeFileSync(join(r, 'reglages-victime', STATION_PROTECTED_FILE), '{oops');
    const a = app(r, 'victime');
    await a.call('workspace.open', { directory: victime, password: PW_VICTIME });
    await a.call('workspace.create', { directory: join(r, 'espaces', 'neuf'), name: 'Neuf', password: PW_VICTIME });
    a.dispose();
    // Base en clair, fichier de clé retiré, identifiant inconnu : refusée quand même (liste illisible).
    copyFileSync(clair, join(victime, DB_FILE));
    rmSync(join(victime, KEY_FILE));
    rmSync(join(victime, KEY_COPY_FILE), { force: true });
    const b = app(r, 'victime');
    await expect(b.call('workspace.open', { directory: victime, protectWithPassword: PW_TIERS })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', details: { replacedDatabase: true } });
    b.dispose();
    expect(readFileSync(join(r, 'reglages-victime', STATION_PROTECTED_FILE), 'utf8')).toBe('{oops');
  });

  it('identifiant d’espace très long : pas inscrit, et la liste du poste reste lisible', () => {
    const r = mkdtempSync(join(tmpdir(), 'pos-secn02-'));
    roots.push(r);
    const store = new StationKeyStore(join(r, 'reglages'), null);
    store.markProtected('x'.repeat(300), join(r, 'espace-long'), '2026-12-16T00:00:00Z');
    store.markProtected('constructor', join(r, 'autre'), '2026-12-16T00:00:00Z');
    expect(store.knownProtected('x'.repeat(300), join(r, 'ailleurs'))).toBe(false);
    expect(store.knownProtected('x'.repeat(300), join(r, 'espace-long'))).toBe(true);
    expect(store.knownProtected('toString', join(r, 'ailleurs'))).toBe(false);
    // Restauration demandée d'une sauvegarde antérieure au chiffrement : l'inscription est retirée.
    store.forgetProtected('constructor', join(r, 'autre'));
    expect(store.knownProtected('constructor', join(r, 'autre'))).toBe(false);
  });

  it('protection d’un ancien espace qui échoue (base abîmée) : aucun fichier de clé laissé, base intacte', async () => {
    const r = mkdtempSync(join(tmpdir(), 'pos-secn02-'));
    roots.push(r);
    const { victime, clair } = await scene(r);
    // Base en clair abîmée en son milieu (en-tête intact).
    const octets = readFileSync(clair);
    octets.fill(0x41, 4096, Math.min(octets.length, 4096 * 6));
    writeFileSync(join(victime, DB_FILE), octets);
    rmSync(join(victime, KEY_FILE));
    rmSync(join(victime, KEY_COPY_FILE), { force: true });
    const neuf = app(r, 'neuf');
    await expect(neuf.call('workspace.open', { directory: victime, protectWithPassword: PW_TIERS })).rejects.toBeDefined();
    neuf.dispose();
    expect(existsSync(join(victime, KEY_FILE))).toBe(false);
    expect(existsSync(join(victime, PENDING_KEY_FILE))).toBe(false);
    expect(readFileSync(join(victime, DB_FILE)).equals(octets)).toBe(true);
  });
});
