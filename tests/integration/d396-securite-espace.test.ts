/**
 * D-396 (audit du 2026-12-16, lot D, sécurité du poste) :
 * - SEC-N08 : nouveau mot de passe de l'espace de 12 caractères au moins, mots de passe courants refusés, ancien mot de
 *   passe plus court toujours accepté à l'ouverture, délai croissant après des essais manqués ;
 * - SEC-N09 : « renouveler aussi la clé » au changement de mot de passe : l'ancien fichier de clé et l'ancien mot de passe
 *   n'ouvrent plus la base ; chaque état intermédiaire d'un renouvellement interrompu laisse un espace ouvrable ;
 * - SEC-N10 : sans protection du système, la clé d'un espace n'est pas gardée sur le poste (« Se souvenir » refusé).
 */
import { createCipheriv, randomBytes, scryptSync } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendApp, type BackendAppOptions } from '../../src/backend/app/backend-app';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { RENEW_DB_SUFFIX, RENEW_KEY_FILE } from '../../src/backend/workspace/key-renewal';
import { KEY_COPY_FILE, KEY_FILE, openKeyFile, readKeyFile, sealKeyFile, STATION_KEYS_FILE, StationKeyStore, writeKeyFile, type KeyCipher, type WorkspaceKeyFile } from '../../src/backend/workspace/keys';
import { DB_FILE } from '../../src/backend/workspace/layout';
import { removeTreeSync } from '../../src/backend/util/files';

const OLD_PW = 'girafe cartable orage velours';
const NEW_PW = 'marteau citron nuage piano';
const roots: string[] = [];
const apps: BackendApp[] = [];

afterEach(() => {
  for (const a of apps.splice(0)) a.dispose();
  for (const r of roots.splice(0)) removeTreeSync(r);
});

function root(): string {
  const r = mkdtempSync(join(tmpdir(), 'pos-d396-'));
  roots.push(r);
  return r;
}

/** Protection du système simulée (comme `sec01-chiffrement.test.ts`). */
const fakeCipher: KeyCipher = {
  available: () => true,
  encrypt: (plain) => Buffer.concat([Buffer.from('OS:'), Buffer.from(plain, 'utf8').reverse()]),
  decrypt: (enc) => {
    if (enc.subarray(0, 3).toString() !== 'OS:') throw new Error('pas à moi');
    return Buffer.from(enc.subarray(3)).reverse().toString('utf8');
  },
};

function makeApp(r: string, poste: string, extra: Partial<BackendAppOptions> = {}): BackendApp {
  const app = new BackendApp({
    settingsDir: join(r, `reglages-${poste}`),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(r, 'espaces'),
    defaultUserName: 'Testeur',
    codeRequirement: 'off',
    ...extra,
  });
  apps.push(app);
  return app;
}

const dbOf = (dir: string) => join(dir, DB_FILE);

/** Vrai si `key` ouvre la base du dossier `dir`. */
function opens(dir: string, key: Uint8Array | null): boolean {
  if (!key) return false;
  try {
    new SqliteDb(dbOf(dir), { readOnly: true, key }).close();
    return true;
  } catch {
    return false;
  }
}

async function projectNames(app: BackendApp): Promise<string[]> {
  return (await app.call('projects.list')).map((p) => p.name).sort();
}

describe('SEC-N08 : règle du nouveau mot de passe de l’espace', () => {
  it('refuse les mots de passe trop courts ou trop courants, à la création, à la protection et au changement', async () => {
    const r = root();
    const app = makeApp(r, 'p1');
    for (const pw of ['azerty12', 'motdepasse', '12345678', 'azertyuiop12', 'Motdepasse2024!', 'P@ssw0rd1234', '123456789012']) {
      await expect(app.call('workspace.create', { directory: join(r, 'espaces', 'x'), name: 'X', password: pw }), pw).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    expect(existsSync(join(r, 'espaces', 'x'))).toBe(false);
    const dir = join(r, 'espaces', 'a');
    await app.call('workspace.create', { directory: dir, name: 'A', password: OLD_PW });
    await expect(app.call('workspace.setPassword', { current: OLD_PW, password: 'bonjour12345' })).rejects.toMatchObject({ code: 'VALIDATION', details: [{ path: 'password', message: expect.stringMatching(/trop courant/) }] });
    await expect(app.call('workspace.setPassword', { current: OLD_PW, password: 'court' })).rejects.toMatchObject({ code: 'VALIDATION', details: [{ path: 'password', message: expect.stringMatching(/12 caractères/) }] });
    // Le mot de passe d'avant reste en place.
    expect(openKeyFile(readKeyFile(dir)!, OLD_PW)).not.toBeNull();
  });

  it('un mot de passe choisi avant la règle (8 caractères) ouvre toujours son espace', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'ancien');
    const app = makeApp(r, 'p1');
    await app.call('workspace.create', { directory: dir, name: 'Ancien', password: OLD_PW });
    await app.call('projects.create', { name: 'Témoin', methodKey: 'builtin.simple' });
    const file = readKeyFile(dir)!;
    const key = openKeyFile(file, OLD_PW)!;
    app.dispose();
    // Fichier de clé chiffré par « azerty12 », tel qu'une version antérieure l'écrivait (même format, même dérivation).
    writeKeyFile(dir, wrapLikeBefore(file, key, 'azerty12'));
    const again = makeApp(r, 'p2');
    await again.call('workspace.open', { directory: dir, password: 'azerty12' });
    expect(await projectNames(again)).toEqual(['Témoin']);
  });

  it('délai croissant après trois essais manqués à l’ouverture, refus sans calcul pendant l’attente, remis à zéro par un succès', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'b');
    const p1 = makeApp(r, 'p1');
    await p1.call('workspace.create', { directory: dir, name: 'B', password: OLD_PW });
    p1.dispose();
    const p2 = makeApp(r, 'p2');
    for (let i = 1; i <= 4; i++) {
      await expect(p2.call('workspace.open', { directory: dir, password: `mauvais-essai-numero-${i}` })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { wrongPassword: true } });
    }
    // Quatrième échec : attente d'une seconde ; même le bon mot de passe est refusé sans être essayé.
    const t0 = Date.now();
    const delayed = await p2.call('workspace.open', { directory: dir, password: OLD_PW }).catch((e: unknown) => e);
    expect(Date.now() - t0).toBeLessThan(150);
    expect(delayed).toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', message: expect.stringMatching(/patientez/), details: { wrongPassword: false, passwordSet: true } });
    expect((delayed as { details: { retryAfterMs: number } }).details.retryAfterMs).toBeGreaterThan(0);
    await new Promise((done) => setTimeout(done, 1100));
    await p2.call('workspace.open', { directory: dir, password: OLD_PW });
    // Succès : compteur remis à zéro (un nouvel échec ne fait pas attendre).
    await p2.call('workspace.close');
    await expect(p2.call('workspace.open', { directory: dir, password: 'encore-un-mauvais-essai' })).rejects.toMatchObject({ details: { wrongPassword: true } });
    await p2.call('workspace.open', { directory: dir, password: OLD_PW });
  });
});

/** Enveloppe de la clé telle que `keys.ts` l'écrit, sans la règle du mot de passe (espace d'une version antérieure). */
function wrapLikeBefore(file: WorkspaceKeyFile, key: Uint8Array, password: string): WorkspaceKeyFile {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const wrap = { kdf: 'scrypt' as const, N: 2 ** 17, r: 8, p: 1, salt: salt.toString('base64') };
  const kek = scryptSync(password.normalize('NFC'), salt, 32, { N: wrap.N, r: wrap.r, p: wrap.p, maxmem: 256 * 1024 * 1024 });
  const c = createCipheriv('aes-256-gcm', kek, iv);
  c.setAAD(Buffer.from(JSON.stringify([file.format, file.formatVersion, file.keyId, file.cipher, wrap.kdf, wrap.N, wrap.r, wrap.p, wrap.salt]), 'utf8'));
  const data = Buffer.concat([c.update(key), c.final()]);
  return { ...file, password: { ...wrap, iv: iv.toString('base64'), data: data.toString('base64'), tag: c.getAuthTag().toString('base64') } };
}

describe('SEC-N09 : renouveler la clé au changement du mot de passe', () => {
  async function renewed(remember: boolean) {
    const r = root();
    const dir = join(r, 'espaces', 'c');
    const app = makeApp(r, 'p1', { keyCipher: fakeCipher });
    await app.call('workspace.create', { directory: dir, name: 'C', password: OLD_PW, ...(remember ? { rememberOnStation: true } : {}) });
    await app.call('projects.create', { name: 'Avant', methodKey: 'builtin.simple' });
    const oldFileBytes = readFileSync(join(dir, KEY_FILE));
    const oldFile = readKeyFile(dir)!;
    const oldKey = openKeyFile(oldFile, OLD_PW)!;
    const result = await app.call('workspace.setPassword', { current: OLD_PW, password: NEW_PW, renewKey: true });
    return { r, dir, app, oldFileBytes, oldFile, oldKey, result };
  }

  it('l’ancien fichier de clé et l’ancien mot de passe n’ouvrent plus la base ; le nouveau oui ; l’espace continue', async () => {
    const { r, dir, app, oldFile, oldKey, result } = await renewed(true);
    expect(result).toMatchObject({ passwordSet: true, remembered: true, protection: 'os' });
    expect(opens(dir, oldKey)).toBe(false);
    const file = readKeyFile(dir)!;
    expect(file.keyId).not.toBe(oldFile.keyId);
    expect(openKeyFile(file, OLD_PW)).toBeNull();
    expect(opens(dir, openKeyFile(file, NEW_PW))).toBe(true);
    // Copie de secours (D-385) au même contenu ; aucun reste du renouvellement.
    expect(readFileSync(join(dir, KEY_COPY_FILE), 'utf8')).toBe(readFileSync(join(dir, KEY_FILE), 'utf8'));
    expect(existsSync(join(dir, RENEW_KEY_FILE))).toBe(false);
    expect(existsSync(`${dbOf(dir)}${RENEW_DB_SUFFIX}`)).toBe(false);
    // Clé gardée sur le poste : la neuve, plus l'ancienne.
    const store = new StationKeyStore(join(r, 'reglages-p1'), fakeCipher);
    expect(store.remembered(file.keyId)).toBe(true);
    expect(store.remembered(oldFile.keyId)).toBe(false);
    expect(readFileSync(join(r, 'reglages-p1', STATION_KEYS_FILE), 'utf8')).not.toContain(oldFile.keyId);
    // La session ouverte écrit dans la base renouvelée, journal compris.
    await app.call('projects.create', { name: 'Après', methodKey: 'builtin.simple' });
    expect(await projectNames(app)).toEqual(['Après', 'Avant']);
    expect(await app.call('workspace.keyStatus')).toMatchObject({ passwordSet: true, remembered: true });
    const events = await app.call('history.list', { limit: 50 });
    expect(events.map((e) => e.action)).toContain('key_renewed');
    // Réouverture sur ce poste sans rien demander, puis sur un autre poste avec le nouveau mot de passe seulement.
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: dir });
    expect(await projectNames(app)).toEqual(['Après', 'Avant']);
    app.dispose();
    const other = makeApp(r, 'p2');
    await expect(other.call('workspace.open', { directory: dir, password: OLD_PW })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { wrongPassword: true } });
    await other.call('workspace.open', { directory: dir, password: NEW_PW });
    expect(await projectNames(other)).toEqual(['Après', 'Avant']);
  });

  it('clé non gardée sur le poste : la neuve n’y est pas écrite non plus ; mot de passe actuel inexact : rien ne change', async () => {
    const { r, dir, app } = await renewed(false);
    const file = readKeyFile(dir)!;
    expect(new StationKeyStore(join(r, 'reglages-p1'), fakeCipher).remembered(file.keyId)).toBe(false);
    expect(await app.call('workspace.keyStatus')).toMatchObject({ remembered: false });
    await expect(app.call('workspace.setPassword', { current: OLD_PW, password: 'tortue lampe fleuve crayon', renewKey: true })).rejects.toMatchObject({ code: 'VALIDATION', details: { wrongPassword: true } });
    expect(readKeyFile(dir)!.keyId).toBe(file.keyId);
    await app.call('workspace.close');
    await expect(app.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
    await app.call('workspace.open', { directory: dir, password: NEW_PW });
  });

  it('arrêt avant la bascule (fichier neuf et copie rechiffrée écrits, base ancienne) : l’espace s’ouvre comme avant, restes retirés', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'd');
    const app = makeApp(r, 'p1', { keyCipher: fakeCipher });
    await app.call('workspace.create', { directory: dir, name: 'D', password: OLD_PW, rememberOnStation: true });
    await app.call('projects.create', { name: 'Témoin', methodKey: 'builtin.simple' });
    const oldFile = readKeyFile(dir)!;
    app.dispose();
    // État laissé par un arrêt entre les étapes 2 et 3 de `renewWorkspaceKey`.
    const key = randomBytes(32);
    const pending = sealKeyFile(key, NEW_PW, new Date().toISOString());
    writeKeyFile(dir, pending, RENEW_KEY_FILE);
    new StationKeyStore(join(r, 'reglages-p1'), fakeCipher).set(pending.keyId, key);
    copyFileSync(dbOf(dir), `${dbOf(dir)}${RENEW_DB_SUFFIX}`);
    const again = makeApp(r, 'p1', { keyCipher: fakeCipher });
    await again.call('workspace.open', { directory: dir });
    expect(await projectNames(again)).toEqual(['Témoin']);
    expect(readKeyFile(dir)!.keyId).toBe(oldFile.keyId);
    expect(existsSync(join(dir, RENEW_KEY_FILE))).toBe(false);
    expect(existsSync(`${dbOf(dir)}${RENEW_DB_SUFFIX}`)).toBe(false);
    expect(new StationKeyStore(join(r, 'reglages-p1'), fakeCipher).remembered(pending.keyId)).toBe(false);
  });

  it('arrêt avant la bascule, clé non gardée : les deux mots de passe sont cités ; le nouveau dit que rien n’a eu lieu, l’ancien ouvre', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'g');
    const app = makeApp(r, 'p1', { keyCipher: fakeCipher });
    await app.call('workspace.create', { directory: dir, name: 'G', password: OLD_PW });
    await app.call('projects.create', { name: 'Témoin', methodKey: 'builtin.simple' });
    app.dispose();
    const pending = sealKeyFile(randomBytes(32), NEW_PW, new Date().toISOString());
    writeKeyFile(dir, pending, RENEW_KEY_FILE);
    const again = makeApp(r, 'p2', { keyCipher: fakeCipher });
    await expect(again.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', message: expect.stringMatching(/s’il est refusé, l’ancien/) });
    await expect(again.call('workspace.open', { directory: dir, password: NEW_PW })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { renewalAbandoned: true, wrongPassword: false } });
    expect(existsSync(join(dir, RENEW_KEY_FILE))).toBe(false);
    await again.call('workspace.open', { directory: dir, password: OLD_PW });
    expect(await projectNames(again)).toEqual(['Témoin']);
  });

  /** État laissé par un arrêt juste après la bascule : base rechiffrée, fichier de clé (et copie) encore anciens, fichier neuf à part. */
  async function interruptedAfterSwitch(remember: boolean) {
    const { r, dir, app, oldFileBytes, oldFile } = await renewed(remember);
    const newBytes = readFileSync(join(dir, KEY_FILE));
    const newFile = readKeyFile(dir)!;
    app.dispose();
    writeFileSync(join(dir, RENEW_KEY_FILE), newBytes);
    writeFileSync(join(dir, KEY_FILE), oldFileBytes);
    writeFileSync(join(dir, KEY_COPY_FILE), oldFileBytes);
    return { r, dir, oldFile, newFile };
  }

  it('arrêt après la bascule, clé neuve gardée sur le poste : l’ouverture termine le renouvellement sans rien demander', async () => {
    const { r, dir, newFile } = await interruptedAfterSwitch(true);
    const again = makeApp(r, 'p1', { keyCipher: fakeCipher });
    await again.call('workspace.open', { directory: dir });
    expect(await projectNames(again)).toEqual(['Avant']);
    expect(readKeyFile(dir)!.keyId).toBe(newFile.keyId);
    expect(readFileSync(join(dir, KEY_COPY_FILE), 'utf8')).toBe(readFileSync(join(dir, KEY_FILE), 'utf8'));
    expect(existsSync(join(dir, RENEW_KEY_FILE))).toBe(false);
    const events = await again.call('history.list', { limit: 50 });
    expect(events.map((e) => e.action)).toContain('key_renewal_completed');
  });

  it('arrêt après la bascule, clé non gardée : l’ancien mot de passe est refusé en le disant, le nouveau termine le renouvellement', async () => {
    const { r, dir, newFile } = await interruptedAfterSwitch(false);
    const again = makeApp(r, 'p1', { keyCipher: fakeCipher });
    await expect(again.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { passwordSet: true } });
    await expect(again.call('workspace.open', { directory: dir, password: OLD_PW })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { renewalInterrupted: true, wrongPassword: true } });
    await again.call('workspace.open', { directory: dir, password: NEW_PW });
    expect(await projectNames(again)).toEqual(['Avant']);
    expect(readKeyFile(dir)!.keyId).toBe(newFile.keyId);
    expect(existsSync(join(dir, RENEW_KEY_FILE))).toBe(false);
  });

  it('arrêt après la bascule, ancienne clé encore gardée sur le poste : la clé neuve (mot de passe) est demandée, jamais « base endommagée »', async () => {
    const { r, dir, oldFile, oldKey } = await (async () => {
      const x = await interruptedAfterSwitch(false);
      const k = openKeyFile(x.oldFile, OLD_PW)!;
      return { ...x, oldKey: k };
    })();
    // Le poste garde encore l'ancienne clé (arrêt avant son retrait).
    new StationKeyStore(join(r, 'reglages-p1'), fakeCipher).set(oldFile.keyId, oldKey);
    const again = makeApp(r, 'p1', { keyCipher: fakeCipher });
    await expect(again.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { renewalInterrupted: true } });
    await again.call('workspace.open', { directory: dir, password: NEW_PW });
    expect(new StationKeyStore(join(r, 'reglages-p1'), fakeCipher).remembered(oldFile.keyId)).toBe(false);
  });

  it('arrêt après la réécriture du fichier de clé (fichier neuf encore à part) : ouverture normale, reste retiré', async () => {
    const { r, dir, app } = await renewed(true);
    const newBytes = readFileSync(join(dir, KEY_FILE));
    app.dispose();
    writeFileSync(join(dir, RENEW_KEY_FILE), newBytes);
    const again = makeApp(r, 'p1', { keyCipher: fakeCipher });
    await again.call('workspace.open', { directory: dir });
    expect(existsSync(join(dir, RENEW_KEY_FILE))).toBe(false);
    expect(await projectNames(again)).toEqual(['Avant']);
  });
});

describe('SEC-N10 : clé gardée sur le poste seulement si le système la protège', () => {
  it('sans protection du système : « Se souvenir sur ce poste » refusé, rien n’est écrit', async () => {
    const r = root();
    const app = makeApp(r, 'p1');
    expect(await app.call('workspace.stationProtection')).toEqual({ protection: 'none', canRemember: false });
    const dir = join(r, 'espaces', 'e');
    await expect(app.call('workspace.create', { directory: dir, name: 'E', password: OLD_PW, rememberOnStation: true })).rejects.toMatchObject({ code: 'VALIDATION', details: { rememberRefused: true } });
    expect(existsSync(dir)).toBe(false);
    await app.call('workspace.create', { directory: dir, name: 'E', password: OLD_PW });
    await expect(app.call('workspace.rememberOnStation', { remember: true, password: OLD_PW })).rejects.toMatchObject({ code: 'VALIDATION', details: { rememberRefused: true } });
    await app.call('workspace.close');
    await expect(app.call('workspace.open', { directory: dir, password: OLD_PW, rememberOnStation: true })).rejects.toMatchObject({ code: 'VALIDATION', details: { rememberRefused: true } });
    expect(existsSync(join(r, 'reglages-p1', STATION_KEYS_FILE)) ? readFileSync(join(r, 'reglages-p1', STATION_KEYS_FILE), 'utf8') : '').not.toContain(readKeyFile(dir)!.keyId);
  });

  it('protection du système présente : permis, et dit', async () => {
    const r = root();
    mkdirSync(join(r, 'espaces'), { recursive: true });
    const app = makeApp(r, 'p1', { keyCipher: fakeCipher });
    expect(await app.call('workspace.stationProtection')).toEqual({ protection: 'os', canRemember: true });
    await app.call('workspace.create', { directory: join(r, 'espaces', 'f'), name: 'F', password: OLD_PW, rememberOnStation: true });
    expect(await app.call('workspace.keyStatus')).toEqual({ passwordSet: true, remembered: true, protection: 'os' });
  });
});
