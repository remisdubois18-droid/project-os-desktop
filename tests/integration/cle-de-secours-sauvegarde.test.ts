/**
 * D-501 (D-485, question 6) : la clé de secours imprimée ouvre aussi les sauvegardes, sur de vrais espaces chiffrés.
 *
 * Poste perdu et mot de passe oublié : la feuille et une sauvegarde suffisent. Rien ne change sans clé de secours ; une sauvegarde déjà
 * faite ne s'ouvre qu'avec son mot de passe ; une feuille refaite n'ouvre pas les sauvegardes d'avant ; un fichier retouché est refusé.
 */
import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore, vaultLockedError } from '../../src/backend/app/secrets';
import { peekPosencHeader, POSENC_KDF, PosencEncryptor, PosencReader } from '../../src/backend/modules/backup/crypto';
import { openFileKey, sealFileKey } from '../../src/backend/modules/backup/sheet';
import { drawRecoveryKey, readRecoveryKey, recoveryMark, sealRecoveryEnvelope } from '../../src/backend/workspace/recovery-key';
import { RECOVERY_META, sealRecoveryFor } from '../../src/backend/workspace/recovery-file';
import { KEY_COPY_FILE, KEY_FILE, KEY_FORMAT, readKeyFile, withRecovery } from '../../src/backend/workspace/keys';
import { testEnv, type TestEnv } from '../helpers/backend';

const PW = randomUUID();
const BACKUP_PW = randomUUID();
let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => env.cleanup());

async function workspace(app = env.makeApp()): Promise<{ app: BackendApp; dir: string; id: string }> {
  const dir = join(env.workspacesDir, 'espace');
  const { id } = await app.call('workspace.create', { directory: dir, name: 'Structure', password: PW });
  await app.call('projects.create', { name: 'Projet témoin', methodKey: 'builtin.simple' });
  return { app, dir, id };
}
type Sheet = { words: string[]; mark: string; createdAt: string };
async function sheet(app: BackendApp): Promise<Sheet> {
  const s = await app.call('workspace.recoveryPrepare', { password: PW });
  await app.call('workspace.recoveryConfirm', { mark: s.mark });
  return s;
}
async function backup(app: BackendApp, name = 'structure'): Promise<string> {
  const destination = join(env.root, `${name}.posbackup`);
  await app.call('backup.create', { destination, password: BACKUP_PW });
  return destination;
}
/** Poste neuf : il ne connaît ni l'espace, ni ses clés, ni son coffre. */
const newStation = () => env.makeApp({ settingsDir: join(env.root, randomUUID()), secrets: new MemorySecretStore(true) });
const phrase = (s: { words: readonly string[] }) => s.words.join(' ');
const names = async (app: BackendApp) => (await app.call('projects.list', {})).map((p) => p.name);
const headerOf = (path: string) => JSON.parse(readFileSync(path).toString('latin1').split('\n')[0]!) as Record<string, unknown>;
/** Réécrit la première ligne du fichier, le reste à l'octet. */
function rewriteHeader(path: string, change: (h: Record<string, unknown>) => void): void {
  const raw = readFileSync(path);
  const end = raw.indexOf(0x0a);
  const h = JSON.parse(raw.subarray(0, end).toString('utf8')) as Record<string, unknown>;
  change(h);
  writeFileSync(path, Buffer.concat([Buffer.from(JSON.stringify(h)), raw.subarray(end)]));
}

/** Poste perdu, mot de passe oublié : la feuille vérifie la sauvegarde, la restaure, ouvre l'espace restauré et fait choisir un mot de passe. */
async function recoverFrom(path: string, s: Sheet, copy = false): Promise<void> {
  const app = newStation();
  await expect(app.call('backup.inspect', { path })).rejects.toMatchObject({ code: 'VALIDATION', details: { sheet: { mark: s.mark, createdAt: s.createdAt } } });
  expect(await app.call('backup.inspect', { path, passphrase: phrase(s) })).toMatchObject({ valid: true, encrypted: true, workspace: { name: 'Structure' } });
  const directory = join(env.root, `restaure-${randomUUID()}`);
  await app.call('backup.restore', { path, directory, passphrase: phrase(s), ...(copy ? { copy: { name: 'Copie' } } : {}) });
  // La clé n'est pas tenue sur le poste : sans la feuille, le mot de passe oublié serait redemandé.
  await expect(app.call('workspace.open', { directory })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
  await app.call('workspace.openWithRecovery', { directory, passphrase: phrase(s) });
  expect(await app.call('workspace.recoveryStatus', {})).toMatchObject({ openedWithSheet: true, sheet: { mark: s.mark } });
  const next = randomUUID();
  await app.call('workspace.recoverySetPassword', { password: next });
  expect(await names(app)).toEqual(['Projet témoin']);
  await app.call('workspace.close');
  const again = newStation();
  await again.call('workspace.open', { directory, password: next });
  expect(await names(again)).toEqual(['Projet témoin']);
  await again.call('workspace.close');
}

describe('poste perdu, mot de passe oublié', () => {
  it('la feuille et une sauvegarde suffisent, à l’identique et comme copie ; le mot de passe de la sauvegarde l’ouvre toujours', async () => {
    const { app } = await workspace();
    const s = await sheet(app);
    const path = await backup(app);
    await app.call('workspace.close');
    await recoverFrom(path, s);
    await recoverFrom(path, s, true);
    const other = newStation();
    const directory = join(env.root, 'par-mot-de-passe');
    await other.call('backup.restore', { path, directory, password: BACKUP_PW });
    await other.call('workspace.open', { directory });
    expect(await names(other)).toEqual(['Projet témoin']);
    // Le fichier dit quelle feuille l'ouvre, jamais sa preuve ni un mot de la liste recopiée.
    const raw = readFileSync(path).toString('latin1');
    expect(raw).not.toContain(phrase(s));
  }, 60_000);

  it('une copie automatique d’un autre poste s’ouvre aussi avec la feuille', async () => {
    const app = env.makeApp({ secrets: new MemorySecretStore(true) });
    const { dir, id } = await workspace(app);
    const s = await sheet(app);
    const { createArchive } = await import('../../src/backend/modules/backup/archive');
    const path = join(env.root, 'automatique.posbackup');
    const session = app.currentSession!;
    // Comme la copie d'avant une mise à jour : clé du coffre du poste, sans la clé de la base jointe.
    await createArchive({ db: session.db, directory: dir, destination: path, appVersion: session.appVersion, createdBy: null, reason: 'before-migration', now: new Date(), encryption: { password: randomUUID(), keyId: `pos.backup.${id}` } });
    await app.call('workspace.close');
    expect(headerOf(path).keyId).toBeTruthy();
    await expect(newStation().call('backup.inspect', { path })).rejects.toMatchObject({ details: { keyMissing: true, sheet: { mark: s.mark } } });
    await recoverFrom(path, s);
  }, 60_000);

  it('fichier de clé modifié avant la sauvegarde : la base fait foi, la feuille ouvre quand même l’espace restauré', async () => {
    const { app, dir } = await workspace();
    const s = await sheet(app);
    for (const f of [KEY_FILE, KEY_COPY_FILE]) writeFileSync(join(dir, f), JSON.stringify(withRecovery(readKeyFile(dir)!, null)));
    const path = await backup(app);
    await app.call('workspace.close');
    await recoverFrom(path, s);
  }, 60_000);

  it('partie publique remplacée dans le fichier de clé : la sauvegarde reste fermée pour la vraie feuille, pas pour l’intrus', async () => {
    const { app, dir, id } = await workspace();
    const s = await sheet(app);
    const intruder = drawRecoveryKey();
    const file = readKeyFile(dir)!;
    const forged = withRecovery(file, sealRecoveryFor({ ...intruder, createdAt: new Date().toISOString() }, Buffer.alloc(32, 7), file.keyId, id));
    for (const f of [KEY_FILE, KEY_COPY_FILE]) writeFileSync(join(dir, f), JSON.stringify(forged));
    const path = await backup(app);
    await expect(newStation().call('backup.inspect', { path, passphrase: phrase(intruder) })).rejects.toMatchObject({ details: { sheetRefused: 'wrong' } });
    expect(await newStation().call('backup.inspect', { path, passphrase: phrase(s) })).toMatchObject({ valid: true });
  }, 60_000);
});

describe('ce que la feuille n’ouvre pas', () => {
  it('espace sans clé de secours : en-tête inchangé, et la feuille d’un autre espace est refusée avec la raison', async () => {
    const { app } = await workspace();
    const path = await backup(app);
    expect(Object.keys(headerOf(path))).toEqual(['format', 'v', 'kind', 'kdf', 'cipher', 'documentation']);
    const e = await newStation().call('backup.inspect', { path }).catch((x: unknown) => x);
    expect(e).toMatchObject({ details: { passwordRequired: true } });
    expect((e as { details: object }).details).not.toHaveProperty('sheet');
    await expect(newStation().call('backup.inspect', { path, passphrase: phrase(drawRecoveryKey()) })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('elle ne s’ouvre qu’avec son mot de passe'),
      details: { sheetRefused: 'none' },
    });
  }, 60_000);

  it('sauvegarde faite avant la clé de secours, puis feuille refaite, puis retirée', async () => {
    const { app } = await workspace();
    const before = await backup(app, 'avant');
    const first = await sheet(app);
    const withFirst = await backup(app, 'premiere');
    const second = await sheet(app);
    const withSecond = await backup(app, 'seconde');
    await app.call('workspace.recoveryRemove', { password: PW });
    const after = await backup(app, 'apres');
    const station = newStation();
    const open = (path: string, s: Sheet) => station.call('backup.inspect', { path, passphrase: phrase(s) });
    for (const path of [before, after]) for (const s of [first, second]) await expect(open(path, s)).rejects.toMatchObject({ details: { sheetRefused: 'none' } });
    await expect(open(withFirst, second)).rejects.toMatchObject({ message: expect.stringContaining(first.mark), details: { sheetRefused: 'wrong', sheet: { mark: first.mark } } });
    await expect(open(withSecond, first)).rejects.toMatchObject({ details: { sheetRefused: 'wrong', sheet: { mark: second.mark } } });
    expect(await open(withFirst, first)).toMatchObject({ valid: true });
    expect(await open(withSecond, second)).toMatchObject({ valid: true });
    // Le mot de passe, lui, les ouvre toutes.
    for (const path of [before, withFirst, withSecond, after]) expect(await station.call('backup.inspect', { path, password: BACKUP_PW })).toMatchObject({ valid: true });
  }, 90_000);

  it('une faute de recopie est dite à sa place, sans rien restaurer', async () => {
    const { app } = await workspace();
    const s = await sheet(app);
    const path = await backup(app);
    const directory = join(env.root, 'jamais');
    const wrong = s.words.with(4, 'zzzinconnu').join(' ');
    for (const call of [() => app.call('backup.inspect', { path, passphrase: wrong }), () => app.call('backup.restore', { path, directory, passphrase: wrong })]) {
      await expect(call()).rejects.toMatchObject({ code: 'VALIDATION', details: { unknownWords: [5] } });
    }
    expect(existsSync(directory)).toBe(false);
  }, 60_000);

  it('sauvegardes livrées 0.9.0 et 0.9.1 : le bloc n’y est pas, la feuille est refusée avec la raison', async () => {
    for (const v of ['0.9.0', '0.9.1']) {
      const path = join(__dirname, `../fixtures/espaces-livres/${v}.posbackup`);
      await expect(newStation().call('backup.inspect', { path, passphrase: phrase(drawRecoveryKey()) })).rejects.toMatchObject({ details: { sheetRefused: 'none' } });
    }
  });
});

describe('même poste', () => {
  /** Copie d'avant une mise à jour : clé du coffre, sans la clé de la base jointe. */
  async function automatic(app: BackendApp, dir: string, id: string, secrets: MemorySecretStore): Promise<string> {
    const { createArchive } = await import('../../src/backend/modules/backup/archive');
    const key = randomUUID();
    const keyId = `auto-${id}`;
    const get = secrets.get.bind(secrets);
    secrets.get = (name) => (name.endsWith(keyId) ? key : get(name));
    const destination = join(env.root, 'automatique.posbackup');
    const session = app.currentSession!;
    await createArchive({ db: session.db, directory: dir, destination, appVersion: session.appVersion, createdBy: null, reason: 'before-migration', now: new Date(), encryption: { password: key, keyId } });
    return destination;
  }

  it('espace perdu, coffre présent : le refus nomme la feuille, qui restaure et ouvre', async () => {
    const secrets = new MemorySecretStore(true);
    const { app, dir, id } = await workspace(env.makeApp({ secrets }));
    const s = await sheet(app);
    const path = await automatic(app, dir, id, secrets);
    await app.call('workspace.close');
    // Même coffre, mais la clé de l'espace n'y est pas gardée : son mot de passe est demandé, et la feuille proposée.
    const later = env.makeApp({ settingsDir: join(env.root, 'reglages-neufs'), secrets });
    await expect(later.call('backup.inspect', { path })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { recoverySheet: { mark: s.mark, createdAt: s.createdAt } } });
    expect(await later.call('backup.inspect', { path, passphrase: phrase(s) })).toMatchObject({ valid: true });
    const directory = join(env.root, 'rendu');
    await later.call('backup.restore', { path, directory, passphrase: phrase(s) });
    await later.call('workspace.openWithRecovery', { directory, passphrase: phrase(s) });
    expect(await names(later)).toEqual(['Projet témoin']);
  }, 60_000);

  it('coffre verrouillé : le refus le dit et nomme la feuille, qui ouvre sans lui', async () => {
    const secrets = new MemorySecretStore(true);
    const { app, dir, id } = await workspace(env.makeApp({ secrets }));
    const s = await sheet(app);
    const path = await automatic(app, dir, id, secrets);
    await app.call('workspace.close');
    const locked = new MemorySecretStore(true);
    locked.get = () => {
      throw vaultLockedError();
    };
    const later = env.makeApp({ settingsDir: join(env.root, 'verrouille'), secrets: locked });
    await expect(later.call('backup.inspect', { path })).rejects.toMatchObject({ details: { vaultLocked: true, sheet: { mark: s.mark } } });
    expect(await later.call('backup.inspect', { path, passphrase: phrase(s) })).toMatchObject({ valid: true });
  }, 60_000);

  it('copie automatique d’avant l’enveloppe : le coffre l’ouvre, la bonne feuille ouvre sa base, une autre feuille est refusée', async () => {
    const secrets = new MemorySecretStore(true);
    const { app, dir, id } = await workspace(env.makeApp({ secrets }));
    const first = await sheet(app);
    const s = await sheet(app);
    const db = app.currentSession!.db;
    const note = db.get<{ value: string }>('SELECT value FROM workspace_meta WHERE key = ?', RECOVERY_META)!.value;
    // Sans enveloppe : note absente le temps de la copie, fichier de clé intact.
    db.run('DELETE FROM workspace_meta WHERE key = ?', RECOVERY_META);
    const path = await automatic(app, dir, id, secrets);
    db.run('INSERT INTO workspace_meta (key, value) VALUES (?, ?)', RECOVERY_META, note);
    expect(headerOf(path)).not.toHaveProperty('recovery');
    // Refusée aussi sur le poste qui tient la clé de l'espace.
    for (const station of [app, env.makeApp({ settingsDir: join(env.root, 'reglages-neufs'), secrets })]) {
      await expect(station.call('backup.inspect', { path, passphrase: phrase(first) })).rejects.toMatchObject({ code: 'VALIDATION', details: { sheetRefused: 'wrong', sheet: { mark: s.mark } } });
      expect(await station.call('backup.inspect', { path, passphrase: phrase(s) })).toMatchObject({ valid: true });
    }
  }, 60_000);

  it('coffre recréé, autre clé sous le même nom : la feuille est proposée et ouvre', async () => {
    const secrets = new MemorySecretStore(true);
    const { app, dir, id } = await workspace(env.makeApp({ secrets }));
    const s = await sheet(app);
    const path = await automatic(app, dir, id, secrets);
    await app.call('workspace.close');
    const fresh = new MemorySecretStore(true);
    fresh.get = () => randomUUID();
    const later = env.makeApp({ settingsDir: join(env.root, 'recree'), secrets: fresh });
    await expect(later.call('backup.inspect', { path })).rejects.toMatchObject({ details: { keyMissing: true, sheet: { mark: s.mark } } });
    expect(await later.call('backup.inspect', { path, passphrase: phrase(s) })).toMatchObject({ valid: true });
  }, 60_000);

  it('note de clé de secours illisible dans la base : la sauvegarde se fait, sans enveloppe', async () => {
    const { app } = await workspace();
    await sheet(app);
    const db = app.currentSession!.db;
    const note = JSON.parse(db.get<{ value: string }>('SELECT value FROM workspace_meta WHERE key = ?', RECOVERY_META)!.value) as object;
    const unusable = [{ suite: 1 }, { publicKey: Buffer.alloc(32).toString('base64') }, { createdAt: 'hier' }].map((change) => JSON.stringify({ ...note, ...change }));
    for (const [i, value] of [...unusable, 'abîmée'].entries()) {
      db.run('UPDATE workspace_meta SET value = ? WHERE key = ?', value, RECOVERY_META);
      const path = await backup(app, `illisible-${i}`);
      expect(headerOf(path)).not.toHaveProperty('recovery');
      expect(await newStation().call('backup.inspect', { path, password: BACKUP_PW })).toMatchObject({ valid: true });
    }
  }, 60_000);
});

describe('fichier retouché', () => {
  it('l’enveloppe ne vaut que pour son fichier et son usage', () => {
    const drawn = drawRecoveryKey();
    const secret = readRecoveryKey(phrase(drawn));
    const sheetFor = { reference: { ...drawn, createdAt: new Date().toISOString() }, workspaceId: 'espace' };
    const key = Buffer.alloc(32, 9);
    const block = sealFileKey(sheetFor, key, 'sel-a');
    expect(openFileKey(secret, block, 'sel-a', false)).toEqual(key);
    const refused = expect.objectContaining({ details: expect.objectContaining({ damaged: true }) as unknown }) as Error;
    expect(() => openFileKey(secret, block, 'sel-b', false)).toThrow(refused);
    expect(() => openFileKey(secret, { ...block, workspaceId: 'autre' }, 'sel-a', false)).toThrow(refused);
    const fromKeyFile = { ...block, envelope: sealRecoveryEnvelope(drawn, key, { format: KEY_FORMAT, workspaceId: 'espace', keyId: 'sel-a' }) };
    expect(() => openFileKey(secret, fromKeyFile, 'sel-a', false)).toThrow(refused);
  });

  it('fichier entier fabriqué pour la bonne feuille mais sans sa preuve, ou en clair : refusé', async () => {
    const drawn = drawRecoveryKey();
    const make = (proof: string) => {
      const enc = new PosencEncryptor({ kind: 'posbackup', password: randomUUID(), sheet: { reference: { publicKey: drawn.publicKey, proof, createdAt: new Date().toISOString() }, workspaceId: 'espace' } });
      const path = join(env.root, `${randomUUID()}.posbackup`);
      writeFileSync(path, Buffer.concat([enc.headerLine, enc.update(Buffer.from('contenu')), enc.final()]));
      return path;
    };
    const recovery = readRecoveryKey(phrase(drawn));
    const good = await PosencReader.open(make(drawn.proof), { recovery });
    expect(good.readAt(0, good.size).toString()).toBe('contenu');
    good.close();
    await expect(PosencReader.open(make(Buffer.alloc(32, 3).toString('base64')), { recovery })).rejects.toMatchObject({ details: { damaged: true } });

    const plain = join(env.root, 'clair.posbackup');
    writeFileSync(plain, Buffer.concat([Buffer.from('PK\x03\x04'), Buffer.alloc(64)]));
    await expect(newStation().call('backup.inspect', { path: plain, passphrase: phrase(drawn) })).rejects.toMatchObject({ details: { sheetRefused: 'plain' } });
  });

  it('enveloppe retirée, déplacée d’une autre sauvegarde, fabriquée sans la preuve, ou bloc abîmé', async () => {
    const { app, dir, id } = await workspace();
    const s = await sheet(app);
    const path = await backup(app);
    const twin = await backup(app, 'jumelle');
    const original = readFileSync(path);
    const station = newStation();
    const bySheet = () => station.call('backup.inspect', { path, passphrase: phrase(s) });
    const damaged = { code: 'VALIDATION', message: expect.stringContaining('Votre clé de secours n’est pas en cause'), details: { damaged: true } };

    rewriteHeader(path, (h) => delete h.recovery);
    await expect(bySheet()).rejects.toMatchObject({ details: { sheetRefused: 'none' } });
    await expect(station.call('backup.inspect', { path, password: BACKUP_PW })).rejects.toMatchObject({ code: 'VALIDATION' });

    writeFileSync(path, original);
    rewriteHeader(path, (h) => (h.recovery = headerOf(twin).recovery));
    await expect(bySheet()).rejects.toMatchObject(damaged);

    // Qui lit la partie publique dans le fichier n'a pas la preuve : son enveloppe ne s'ouvre pas.
    writeFileSync(path, original);
    const header = peekPosencHeader(path)!;
    rewriteHeader(path, (h) => {
      h.recovery = sealFileKey({ reference: { publicKey: header.recovery!.publicKey, proof: Buffer.alloc(32).toString('base64'), createdAt: s.createdAt }, workspaceId: id }, Buffer.alloc(32, 1), header.kdf.salt);
    });
    await expect(bySheet()).rejects.toMatchObject(damaged);

    // En-tête intacte pour l'enveloppe, changée ailleurs : la clé est juste, le contenu ne s'authentifie plus.
    writeFileSync(path, original);
    rewriteHeader(path, (h) => (h.documentation = 'autre'));
    await expect(bySheet()).rejects.toMatchObject(damaged);

    // Enveloppe du fichier de clé de l'espace, mise à la place : autre usage, refusée.
    writeFileSync(path, original);
    rewriteHeader(path, (h) => ((h.recovery as Record<string, unknown>).envelope = readKeyFile(dir)!.recovery!.envelope));
    await expect(bySheet()).rejects.toMatchObject(damaged);

    // Bloc non reconnu (version suivante) : le mot de passe reste seul juge.
    writeFileSync(path, original);
    rewriteHeader(path, (h) => (h.recovery = { suite: true }));
    expect(peekPosencHeader(path)).not.toHaveProperty('recovery');
    expect(peekPosencHeader(path)!.kdf.N).toBe(POSENC_KDF.N);

    writeFileSync(path, original);
    expect(await bySheet()).toMatchObject({ valid: true });
  }, 90_000);
});

it('ni les mots ni la preuve ne sont écrits en clair : poste, sauvegarde, espace restauré, messages', async () => {
  const said: string[] = [];
  for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => void said.push(args.map(String).join(' ')));
  const { app } = await workspace();
  const s = await sheet(app);
  const { proof, publicKey } = JSON.parse(app.currentSession!.db.get<{ value: string }>('SELECT value FROM workspace_meta WHERE key = ?', RECOVERY_META)!.value) as { proof: string; publicKey: string };
  const path = await backup(app);
  expect(recoveryMark(publicKey)).toBe(s.mark);
  await app.call('workspace.close');
  await recoverFrom(path, s);
  await expect(newStation().call('backup.inspect', { path, passphrase: s.words.toReversed().join(' ') })).rejects.toThrow();
  vi.restoreAllMocks();
  for (const secret of [proof, phrase(s), s.words.slice(0, 3).join(' ')]) expect(said.join('\n').includes(secret)).toBe(false);
  const files = readdirSync(env.root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
  expect(files.length).toBeGreaterThan(5);
  for (const f of files) {
    const raw = readFileSync(join(f.parentPath, f.name)).toString('latin1');
    for (const secret of [proof, phrase(s), s.words.slice(0, 3).join(' ')]) expect(raw.includes(secret), f.name).toBe(false);
  }
}, 60_000);
