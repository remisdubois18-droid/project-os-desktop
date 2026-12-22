/**
 * D-485 (question 4) : clé de secours à imprimer, sur de vrais espaces chiffrés.
 *
 * Tour complet (créer, oublier, rouvrir, nouveau mot de passe, données intactes), rejoué après chaque geste sur la clé ; attaques sur le
 * fichier de clé ; coupures ; aucun mot dans les fichiers du poste et de l'espace.
 */
import { randomUUID } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, renameSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { drawRecoveryKey, recoveryMark } from '../../src/backend/workspace/recovery-key';
import { RECOVERY_META, sealRecoveryFor } from '../../src/backend/workspace/recovery-file';
import { RENEW_KEY_FILE } from '../../src/backend/workspace/key-renewal';
import { KEY_COPY_FILE, KEY_FILE, openKeyFile, readKeyFile, STATION_KEYS_FILE, withRecovery, type WorkspaceKeyFile } from '../../src/backend/workspace/keys';
import { DB_FILE, MANIFEST_FILE } from '../../src/backend/workspace/layout';
import { fileContains } from '../fixtures/sondages/fichiers';
import { testEnv, type TestEnv } from '../helpers/backend';

const cut = vi.hoisted(() => ({ write: false }));
vi.mock('../../src/backend/workspace/keys', async (original) => {
  const m = await original<typeof import('../../src/backend/workspace/keys')>();
  return {
    ...m,
    writeKeyFile: (...args: Parameters<typeof m.writeKeyFile>) => {
      if (cut.write && (args[2] === undefined || args[2] === m.KEY_FILE)) throw new Error('écriture refusée (essai)');
      return m.writeKeyFile(...args);
    },
  };
});

const PW = randomUUID();
const NEW_PW = randomUUID();
let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => {
  cut.write = false;
  vi.useRealTimers();
  env.cleanup();
});

async function workspace(name = 'espace', app = env.makeApp()): Promise<{ app: BackendApp; dir: string }> {
  const dir = join(env.workspacesDir, name);
  await app.call('workspace.create', { directory: dir, name: `Espace ${name}`, password: PW });
  await app.call('projects.create', { name: 'Projet témoin', methodKey: 'builtin.simple' });
  return { app, dir };
}

/** Crée la clé de secours ; rend les mots de la feuille. */
async function sheet(app: BackendApp, password = PW): Promise<{ words: string[]; mark: string }> {
  const s = await app.call('workspace.recoveryPrepare', { password });
  await app.call('workspace.recoveryConfirm', { mark: s.mark });
  return s;
}

const other = (name = 'autre-poste') => env.makeApp({ settingsDir: join(env.root, name) });
const names = async (app: BackendApp) => (await app.call('projects.list', {})).map((p) => p.name);
const actions = async (app: BackendApp) => (await app.call('history.list', { limit: 50 })).map((e) => e.action);
const withSheet = (app: BackendApp, directory: string, words: readonly string[]) => app.call('workspace.openWithRecovery', { directory, passphrase: words.join(' ') });
const raw = (dir: string) => [KEY_FILE, KEY_COPY_FILE].map((f) => readFileSync(join(dir, f), 'utf8'));
const writeBoth = (dir: string, file: WorkspaceKeyFile) => {
  for (const f of [KEY_FILE, KEY_COPY_FILE]) writeFileSync(join(dir, f), JSON.stringify(file, null, 2));
};

/** Mot de passe oublié sur un poste qui ne connaît pas l'espace : la feuille l'ouvre, un nouveau mot de passe est choisi, tout est là. */
async function forgetAndReopen(dir: string, words: readonly string[], next = randomUUID()): Promise<string> {
  const app = other(randomUUID());
  await withSheet(app, dir, words);
  expect(await app.call('workspace.recoveryStatus', {})).toMatchObject({ openedWithSheet: true, restored: false });
  await app.call('workspace.recoverySetPassword', { password: next });
  expect(await app.call('workspace.recoveryStatus', {})).toMatchObject({ openedWithSheet: false });
  expect(await names(app)).toContain('Projet témoin');
  expect(await actions(app)).toContain('recovery_key_used');
  await app.call('workspace.close');
  const again = other(randomUUID());
  await again.call('workspace.open', { directory: dir, password: next });
  expect(await names(again)).toContain('Projet témoin');
  await again.call('workspace.close');
  return next;
}

describe('tour complet', () => {
  it('sans clé de secours, le fichier de clé reste en version 1 ; avec elle, version 2, dans les deux exemplaires', async () => {
    const { app, dir } = await workspace();
    expect(readKeyFile(dir)!.formatVersion).toBe(1);
    expect(await app.call('workspace.recoveryStatus', {})).toEqual({ sheet: null, openedWithSheet: false, usedMark: null, restored: false });
    const prepared = await app.call('workspace.recoveryPrepare', { password: PW });
    // Rien n'est enregistré tant que la personne n'a pas montré qu'elle a sa feuille.
    expect(readKeyFile(dir)!.formatVersion).toBe(1);
    await app.call('workspace.recoveryConfirm', { mark: prepared.mark });
    expect(readKeyFile(dir)).toMatchObject({ formatVersion: 2 });
    expect(raw(dir)[0]).toBe(raw(dir)[1]);
    expect(await app.call('workspace.recoveryStatus', {})).toMatchObject({ sheet: { mark: prepared.mark } });
    // L'espace s'ouvre toujours avec son mot de passe.
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: dir, password: PW });
    expect(await app.call('workspace.recoveryStatus', {})).toMatchObject({ restored: false, openedWithSheet: false });
  });

  it('créer, oublier, rouvrir avec la feuille, nouveau mot de passe, données intactes ; la feuille sert encore', async () => {
    const { app, dir } = await workspace();
    const { words } = await sheet(app);
    await app.call('workspace.close');
    await forgetAndReopen(dir, words);
    await expect(other().call('workspace.open', { directory: dir, password: PW })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
    await forgetAndReopen(dir, words);
  });

  it('après un changement de mot de passe', async () => {
    const { app, dir } = await workspace();
    const { words } = await sheet(app);
    await app.call('workspace.setPassword', { current: PW, password: NEW_PW });
    await app.call('workspace.close');
    await forgetAndReopen(dir, words);
  });

  it('après un renouvellement de la clé, et après « Se souvenir sur ce poste »', async () => {
    const { app, dir } = await workspace();
    const { words } = await sheet(app);
    await app.call('workspace.rememberOnStation', { remember: true, password: PW });
    const before = readKeyFile(dir)!.keyId;
    await app.call('workspace.setPassword', { current: PW, password: PW, renewKey: true });
    expect(readKeyFile(dir)!.keyId).not.toBe(before);
    expect(await app.call('workspace.recoveryStatus', {})).toMatchObject({ sheet: expect.anything() as unknown, restored: false });
    await app.call('workspace.close');
    await forgetAndReopen(dir, words);
  });

  it('après une restauration, à l’identique et comme copie', async () => {
    const { app, dir } = await workspace();
    const { words } = await sheet(app);
    const archive = join(env.root, 'sauvegarde.posbackup');
    await app.call('backup.create', { destination: archive, password: NEW_PW });
    const [same, copy] = [join(env.workspacesDir, 'identique'), join(env.workspacesDir, 'copie')];
    await app.call('backup.restore', { path: archive, directory: copy, copy: {}, password: NEW_PW });
    await app.call('workspace.close');
    rmSync(dir, { recursive: true });
    await app.call('backup.restore', { path: archive, directory: same, password: NEW_PW });
    await forgetAndReopen(same, words);
    // Copie : autre identité d'espace. L'enveloppe est refermée pour elle à sa première ouverture, sans alerte.
    const first = other('copie');
    await first.call('workspace.open', { directory: copy, password: PW });
    expect(await first.call('workspace.recoveryStatus', {})).toMatchObject({ restored: false, sheet: expect.anything() as unknown });
    await first.call('workspace.close');
    await forgetAndReopen(copy, words);
  });

  it('après une restauration sur un autre poste', async () => {
    const { app } = await workspace();
    const { words } = await sheet(app);
    const archive = join(env.root, 'protegee.posbackup');
    await app.call('backup.create', { destination: archive, password: NEW_PW });
    await app.call('workspace.close');
    const target = join(env.workspacesDir, 'restaure');
    const b = other();
    await b.call('backup.restore', { path: archive, directory: target, password: NEW_PW });
    await b.call('workspace.open', { directory: target });
    expect(await b.call('workspace.recoveryStatus', {})).toMatchObject({ restored: false, sheet: expect.anything() as unknown });
    await b.call('workspace.close');
    await forgetAndReopen(target, words);
  });

  it('copie restaurée jamais ouverte : la feuille l’ouvre du premier coup', async () => {
    const { app } = await workspace();
    const { words } = await sheet(app);
    const archive = join(env.root, 'copie.posbackup');
    await app.call('backup.create', { destination: archive, password: NEW_PW });
    const copy = join(env.workspacesDir, 'copie');
    await app.call('backup.restore', { path: archive, directory: copy, copy: {}, password: NEW_PW });
    await app.call('workspace.close');
    // Base retenue un instant (un dossier à sa place) : à réessayer, jamais « une autre feuille ».
    renameSync(join(copy, DB_FILE), join(env.root, 'base-de-cote'));
    mkdirSync(join(copy, DB_FILE));
    await expect(withSheet(other(randomUUID()), copy, words)).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    rmSync(join(copy, DB_FILE), { recursive: true });
    renameSync(join(env.root, 'base-de-cote'), join(copy, DB_FILE));
    await forgetAndReopen(copy, words);
    await forgetAndReopen(copy, words);
  });

  it('par la copie de secours du fichier de clé, seule intacte', async () => {
    const { app, dir } = await workspace();
    const { words } = await sheet(app);
    await app.call('workspace.close');
    writeFileSync(join(dir, KEY_FILE), '{ abîmé');
    await forgetAndReopen(dir, words);
    expect(raw(dir)[0]).toBe(raw(dir)[1]);
  });

  it('renouvellement coupé après la bascule : la feuille le termine', async () => {
    const { app, dir } = await workspace();
    const { words } = await sheet(app);
    const before = readKeyFile(dir)!.keyId;
    cut.write = true;
    await expect(app.call('workspace.setPassword', { current: PW, password: NEW_PW, renewKey: true })).rejects.toMatchObject({ details: { keyRenewed: true } });
    cut.write = false;
    expect(existsSync(join(dir, RENEW_KEY_FILE))).toBe(true);
    await forgetAndReopen(dir, words);
    expect(readKeyFile(dir)!.keyId).not.toBe(before);
    expect(existsSync(join(dir, RENEW_KEY_FILE))).toBe(false);
  });

  for (const copyState of ['copie aussi', 'copie absente', 'copie lisible, encore ancienne']) {
    it(`renouvellement coupé, fichier de clé illisible un instant (${copyState}) : refus, aucun exemplaire de la clé neuve perdu`, async () => {
      const { app, dir } = await workspace();
      const { words } = await sheet(app);
      cut.write = true;
      await expect(app.call('workspace.setPassword', { current: PW, password: NEW_PW, renewKey: true })).rejects.toBeDefined();
      cut.write = false;
      const saved = raw(dir);
      // Un dossier à la place du fichier : sa lecture est refusée, comme par un antivirus qui le retient.
      rmSync(join(dir, KEY_FILE));
      mkdirSync(join(dir, KEY_FILE));
      if (!copyState.includes('lisible')) rmSync(join(dir, KEY_COPY_FILE));
      if (copyState === 'copie aussi') mkdirSync(join(dir, KEY_COPY_FILE));
      await expect(withSheet(other(randomUUID()), dir, words)).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', details: { keyFileUnreadable: true } });
      expect(existsSync(join(dir, RENEW_KEY_FILE))).toBe(true);
      for (const [i, f] of [KEY_FILE, KEY_COPY_FILE].entries()) {
        rmSync(join(dir, f), { recursive: true, force: true });
        writeFileSync(join(dir, f), saved[i]!);
      }
      await forgetAndReopen(dir, words);
    });
  }

  it('renouvellement coupé, terminé par le nouveau mot de passe pendant que le fichier de clé est retenu : aucune fausse alerte ensuite', async () => {
    const { app, dir } = await workspace();
    const { words } = await sheet(app);
    cut.write = true;
    await expect(app.call('workspace.setPassword', { current: PW, password: NEW_PW, renewKey: true })).rejects.toBeDefined();
    cut.write = false;
    const saved = raw(dir)[0]!;
    rmSync(join(dir, KEY_FILE));
    mkdirSync(join(dir, KEY_FILE));
    const b = other();
    await b.call('workspace.open', { directory: dir, password: NEW_PW }).catch(() => undefined);
    await b.call('workspace.close').catch(() => undefined);
    rmSync(join(dir, KEY_FILE), { recursive: true });
    writeFileSync(join(dir, KEY_FILE), saved);
    const c = other('c');
    await c.call('workspace.open', { directory: dir, password: NEW_PW });
    expect(await c.call('workspace.recoveryStatus', {})).toMatchObject({ restored: false });
    await c.call('workspace.close');
    await forgetAndReopen(dir, words);
  });

  it('renouvellement coupé après la bascule, terminé par le nouveau mot de passe : aucune fausse alerte, la feuille sert encore', async () => {
    const { app, dir } = await workspace();
    const { words } = await sheet(app);
    cut.write = true;
    await expect(app.call('workspace.setPassword', { current: PW, password: NEW_PW, renewKey: true })).rejects.toBeDefined();
    cut.write = false;
    const b = other();
    await b.call('workspace.open', { directory: dir, password: NEW_PW });
    expect(await b.call('workspace.recoveryStatus', {})).toMatchObject({ restored: false, sheet: expect.anything() as unknown });
    await b.call('workspace.close');
    await forgetAndReopen(dir, words);
  });
});

describe('ouvrir avec la feuille', () => {
  it('renoncer au nouveau mot de passe ne change rien : l’ancien ouvre encore, rien n’est gardé sur le poste', async () => {
    const { app, dir } = await workspace();
    const { words } = await sheet(app);
    await app.call('workspace.close');
    const before = raw(dir);
    const b = other('b');
    await withSheet(b, dir, words);
    await b.call('workspace.close');
    expect(raw(dir)).toEqual(before);
    await expect(b.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
    expect(existsSync(join(env.root, 'b', STATION_KEYS_FILE))).toBe(false);
    await b.call('workspace.open', { directory: dir, password: PW });
    await expect(b.call('workspace.recoverySetPassword', { password: NEW_PW })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('un poste qui garde la clé exige quand même la bonne feuille', async () => {
    const { app, dir } = await workspace();
    await sheet(app);
    await app.call('workspace.rememberOnStation', { remember: true, password: PW });
    await app.call('workspace.close');
    await expect(withSheet(app, dir, drawRecoveryKey().words)).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { wrongRecovery: true } });
    expect(await app.call('workspace.current')).toBeNull();
  });

  it('mauvaise feuille, feuille d’un autre espace, espace sans clé de secours : refus sans prendre le verrou ni rien écrire', async () => {
    const { app, dir } = await workspace();
    await sheet(app);
    await app.call('workspace.close');
    const { app: second, dir: dir2 } = await workspace('second', other('second'));
    const foreign = await sheet(second);
    await second.call('workspace.recoveryRemove', { password: PW });
    await second.call('workspace.close');
    const listing = readdirSync(dir).sort();
    const before = raw(dir);
    const db = readFileSync(join(dir, DB_FILE));
    await expect(withSheet(other(), dir, foreign.words)).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { wrongRecovery: true } });
    await expect(withSheet(other(), dir2, foreign.words)).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { noRecovery: true } });
    expect(readdirSync(dir).sort()).toEqual(listing);
    expect(raw(dir)).toEqual(before);
    expect(readFileSync(join(dir, DB_FILE)).equals(db)).toBe(true);
  });

  it('une faute de recopie ne ferme pas l’espace ouvert et n’est pas comptée ; des feuilles fausses font attendre', async () => {
    const { app, dir } = await workspace();
    const { words } = await sheet(app);
    const { dir: dir2 } = await workspace('second', other('second'));
    await expect(withSheet(app, dir2, words.with(4, 'zzzinconnu'))).rejects.toMatchObject({ code: 'VALIDATION', details: { unknownWords: [5] } });
    expect(await app.call('workspace.current')).toMatchObject({ name: 'Espace espace' });
    await expect(withSheet(app, dir, words)).rejects.toMatchObject({ code: 'CONFLICT' });
    await app.call('workspace.close');
    const b = other();
    for (let i = 0; i < 12; i++) await expect(withSheet(b, dir, words.slice(1))).rejects.toMatchObject({ code: 'VALIDATION' });
    let waited = false;
    for (let i = 0; i < 12 && !waited; i++) {
      const refused = (await withSheet(b, dir, drawRecoveryKey().words).catch((e: unknown) => e)) as { details?: Record<string, unknown> };
      waited = refused.details?.wrongRecovery !== true;
    }
    expect(waited).toBe(true);
    // Même la bonne feuille attend : le délai est le même que pour le mot de passe.
    await expect(withSheet(b, dir, words)).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
  });

  it('le refus d’ouverture dit que l’espace a une clé de secours, avec le repère de la feuille', async () => {
    const { app, dir } = await workspace();
    const { mark } = await sheet(app);
    await app.call('workspace.close');
    await expect(other().call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { recoverySheet: { mark } } });
  });
});

describe('refaire et retirer', () => {
  it('mot de passe exigé ; refaite, l’ancienne feuille n’ouvre plus ; retirée, le fichier revient en version 1', async () => {
    const { app, dir } = await workspace();
    const old = await sheet(app);
    for (const m of ['workspace.recoveryPrepare', 'workspace.recoveryRemove'] as const) {
      await expect(app.call(m, { password: NEW_PW })).rejects.toMatchObject({ code: 'VALIDATION', details: { wrongPassword: true } });
    }
    const fresh = await sheet(app);
    expect(fresh.mark).not.toBe(old.mark);
    expect(await actions(app)).toEqual(expect.arrayContaining(['recovery_key_created', 'recovery_key_replaced']));
    await app.call('workspace.close');
    await expect(withSheet(other(), dir, old.words)).rejects.toMatchObject({ details: { wrongRecovery: true } });
    const pw = await forgetAndReopen(dir, fresh.words);
    await app.call('workspace.open', { directory: dir, password: pw });
    expect(await app.call('workspace.recoveryRemove', { password: pw })).toMatchObject({ sheet: null });
    expect(readKeyFile(dir)!.formatVersion).toBe(1);
    expect(raw(dir)[0]).toBe(raw(dir)[1]);
    await app.call('workspace.close');
    await expect(withSheet(other(), dir, fresh.words)).rejects.toMatchObject({ details: { noRecovery: true } });
  });

  it('vérité dite à l’écran : une ancienne copie du fichier de clé s’ouvre avec l’ancienne feuille, plus après renouvellement', async () => {
    const { app, dir } = await workspace();
    const old = await sheet(app);
    const kept = join(env.root, 'ancien-fichier-de-cle.json');
    copyFileSync(join(dir, KEY_FILE), kept);
    await app.call('workspace.recoveryRemove', { password: PW });
    await app.call('workspace.close');
    const stolen = join(env.workspacesDir, 'vole');
    const steal = () => {
      rmSync(stolen, { recursive: true, force: true });
      cpSync(dir, stolen, { recursive: true });
      for (const f of [KEY_FILE, KEY_COPY_FILE]) copyFileSync(kept, join(stolen, f));
    };
    steal();
    const thief = other('voleur');
    await withSheet(thief, stolen, old.words);
    await thief.call('workspace.close');
    await app.call('workspace.open', { directory: dir, password: PW });
    await app.call('workspace.setPassword', { current: PW, password: PW, renewKey: true });
    await app.call('workspace.close');
    steal();
    await expect(withSheet(other('voleur-2'), stolen, old.words)).rejects.toBeDefined();
  });

  it('une feuille en attente ne vaut plus rien après la fermeture de l’espace ; un espace sans mot de passe est refusé', async () => {
    const { app, dir } = await workspace();
    const pending = await app.call('workspace.recoveryPrepare', { password: PW });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: dir, password: PW });
    await expect(app.call('workspace.recoveryConfirm', { mark: pending.mark })).rejects.toMatchObject({ code: 'CONFLICT' });
    const open = other('sans');
    await open.call('workspace.create', { directory: join(env.workspacesDir, 'sans'), name: 'Sans' });
    await expect(open.call('workspace.recoveryPrepare', { password: PW })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('écriture du fichier de clé refusée : rien n’est changé, ni base ni fichier', async () => {
    const { app, dir } = await workspace();
    const prepared = await app.call('workspace.recoveryPrepare', { password: PW });
    const before = raw(dir);
    cut.write = true;
    await expect(app.call('workspace.recoveryConfirm', { mark: prepared.mark })).rejects.toBeDefined();
    cut.write = false;
    expect(raw(dir)).toEqual(before);
    expect(await app.call('workspace.recoveryStatus', {})).toMatchObject({ sheet: null });
    // La même feuille peut être confirmée ensuite.
    await app.call('workspace.recoveryConfirm', { mark: prepared.mark });
    await app.call('workspace.close');
    await forgetAndReopen(dir, prepared.words);
  });
});

describe('fichier de clé modifié hors de l’application', () => {
  /** Remplace la partie publique du fichier de clé par celle d'une feuille d'attaquant. */
  function attacked(dir: string): { words: string[]; publicKey: string } {
    const evil = drawRecoveryKey();
    const file = readKeyFile(dir)!;
    const block = sealRecoveryFor({ publicKey: evil.publicKey, proof: evil.proof, createdAt: file.recovery?.createdAt ?? file.createdAt }, Buffer.alloc(32, 7), file.keyId, randomUUID());
    writeBoth(dir, withRecovery(file, block));
    return evil;
  }

  for (const had of [true, false]) {
    it(`partie publique ${had ? 'remplacée' : 'ajoutée'}, espace ouvert : changement et renouvellement refusés ; jamais fermée pour l’attaquant`, async () => {
      const { app, dir } = await workspace();
      const mine = had ? await sheet(app) : null;
      const evil = attacked(dir);
      for (const renewKey of [false, true]) {
        await expect(app.call('workspace.setPassword', { current: PW, password: NEW_PW, renewKey })).rejects.toMatchObject({ code: 'CONFLICT', details: { recoveryDiffers: true } });
      }
      await expect(app.call('workspace.recoveryPrepare', { password: PW })).rejects.toMatchObject({ code: 'CONFLICT' });
      await app.call('workspace.close');
      // Réouverture : la clé de secours de la base est remise, c'est dit et inscrit au Journal.
      await app.call('workspace.open', { directory: dir, password: PW });
      expect(await app.call('workspace.recoveryStatus', {})).toMatchObject({ restored: true, sheet: mine ? { mark: mine.mark } : null });
      expect(await actions(app)).toContain('recovery_key_restored');
      expect(readKeyFile(dir)!.recovery?.publicKey).not.toBe(evil.publicKey);
      await app.call('workspace.setPassword', { current: PW, password: NEW_PW, renewKey: true });
      await app.call('workspace.close');
      await expect(withSheet(other(), dir, evil.words)).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
      if (mine) await forgetAndReopen(dir, mine.words);
      else expect(readKeyFile(dir)!.formatVersion).toBe(1);
    });
  }

  it('clé de secours retirée du fichier, ou enveloppe d’un autre espace : refusée, puis remise à l’ouverture par mot de passe', async () => {
    const { app, dir } = await workspace();
    const { words } = await sheet(app);
    await app.call('workspace.close');
    const { app: second, dir: dir2 } = await workspace('second', other('second'));
    const theirs = await sheet(second);
    await second.call('workspace.close');
    const mine = readKeyFile(dir)!;
    for (const file of [withRecovery(mine, null), withRecovery(mine, readKeyFile(dir2)!.recovery!), withRecovery(mine, { ...mine.recovery!, envelope: readKeyFile(dir2)!.recovery!.envelope })]) {
      writeBoth(dir, file);
      for (const w of [words, theirs.words]) await expect(withSheet(other(randomUUID()), dir, w)).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
      const b = other(randomUUID());
      await b.call('workspace.open', { directory: dir, password: PW });
      expect(await b.call('workspace.recoveryStatus', {})).toMatchObject({ restored: true });
      await b.call('workspace.close');
      expect(readKeyFile(dir)!.recovery!.publicKey).toBe(mine.recovery!.publicKey);
      const c = other(randomUUID());
      await withSheet(c, dir, words);
      await c.call('workspace.close');
    }
  });

  it('base et fichier de clé fabriqués avec la partie publique de la feuille : la feuille ne les ouvre pas', async () => {
    const { app, dir } = await workspace();
    const { words } = await sheet(app);
    await app.call('workspace.close');
    const mine = readKeyFile(dir)!;
    // L'attaquant crée un espace à lui, puis ferme sa propre clé pour la feuille de la victime : il n'a pas la preuve.
    const thief = other('voleur');
    const { dir: fake } = await workspace('faux', thief);
    await thief.call('workspace.close');
    const theirs = readKeyFile(fake)!;
    const { id } = JSON.parse(readFileSync(join(dir, MANIFEST_FILE), 'utf8')) as { id: string };
    const forged = sealRecoveryFor({ publicKey: mine.recovery!.publicKey, proof: drawRecoveryKey().proof, createdAt: mine.recovery!.createdAt }, openKeyFile(theirs, PW)!, theirs.keyId, id);
    copyFileSync(join(fake, DB_FILE), join(dir, DB_FILE));
    writeBoth(dir, withRecovery(theirs, forged));
    await expect(withSheet(other(), dir, words)).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { wrongRecovery: true } });
  });

  it('ancienne feuille et ancien fichier de clé : l’espace s’ouvre, l’écran sait que cette feuille est périmée', async () => {
    const { app, dir } = await workspace();
    const old = await sheet(app);
    const kept = readKeyFile(dir)!;
    const fresh = await sheet(app);
    await app.call('workspace.close');
    writeBoth(dir, kept);
    const b = other();
    await withSheet(b, dir, old.words);
    expect(await b.call('workspace.recoveryStatus', {})).toMatchObject({ usedMark: old.mark, sheet: { mark: fresh.mark }, restored: true });
    await b.call('workspace.close');
    await expect(withSheet(other('c'), dir, old.words)).rejects.toMatchObject({ details: { wrongRecovery: true } });
    await forgetAndReopen(dir, fresh.words);
  });

  it('fichier d’une version future : refusé sans être modifié', async () => {
    const { app, dir } = await workspace();
    const { words } = await sheet(app);
    await app.call('workspace.close');
    const future = JSON.stringify({ ...readKeyFile(dir), formatVersion: 3 });
    for (const f of [KEY_FILE, KEY_COPY_FILE]) writeFileSync(join(dir, f), future);
    const before = raw(dir);
    await expect(withSheet(other(), dir, words)).rejects.toMatchObject({ code: 'WORKSPACE_TOO_NEW' });
    await expect(other().call('workspace.open', { directory: dir, password: PW })).rejects.toMatchObject({ code: 'WORKSPACE_TOO_NEW' });
    expect(raw(dir)).toEqual(before);
  });
});

it('aucun mot de la feuille dans les fichiers du poste et de l’espace, ni dans la base, après tout le parcours', async () => {
  const { app, dir } = await workspace();
  const { words, mark } = await sheet(app);
  await expect(withSheet(app, join(env.workspacesDir, 'absent'), words)).rejects.toBeDefined();
  await app.call('workspace.close');
  await expect(withSheet(app, dir, words.with(0, 'zzzinconnu'))).rejects.toBeDefined();
  await withSheet(app, dir, words);
  await app.call('workspace.recoverySetPassword', { password: NEW_PW });
  const key = openKeyFile(readKeyFile(dir)!, NEW_PW)!;
  // La base, lue en clair : le repère y est (Journal), jamais deux mots de suite.
  const { SqliteDb } = await import('../../src/backend/db/sqlite');
  await app.call('workspace.close');
  const db = new SqliteDb(join(dir, DB_FILE), { readOnly: true, key });
  const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").map((t) => t.name);
  let content = '';
  for (const t of tables) {
    try {
      content += JSON.stringify(db.all(`SELECT * FROM "${t}"`));
    } catch {
      /* table virtuelle non lisible ainsi */
    }
  }
  db.close();
  expect(content).toContain(mark);
  const files = readdirSync(env.root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));
  expect(files.length).toBeGreaterThan(5);
  const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const texts = [content, ...files.map((f) => readFileSync(f, 'utf8'))].map(fold);
  for (let i = 0; i + 1 < words.length; i++) {
    const pair = new RegExp(`${fold(words[i]!)}[^a-z]{1,8}${fold(words[i + 1]!)}`);
    for (const [n, t] of texts.entries()) expect(pair.test(t), n === 0 ? 'base' : files[n - 1]).toBe(false);
  }
});

it('le repère ne dit rien des mots : il vient de la seule partie publique', () => {
  const { publicKey } = drawRecoveryKey();
  expect(recoveryMark(publicKey)).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{2}$/);
});

describe('la ligne de la clé de secours reste dans la base', () => {
  /** Ce que la base note de la feuille : la preuve et la partie publique, à ne retrouver dans aucune sortie. */
  const noted = (app: BackendApp) => {
    const row = app.requireSession().db.get<{ value: string }>('SELECT value FROM workspace_meta WHERE key = ?', RECOVERY_META)!;
    return JSON.parse(row.value) as { proof: string; publicKey: string };
  };

  it('« Tout ce qui la concerne » ne la lit pas, même pour un nom qui s’y trouve', async () => {
    const { app } = await workspace();
    await sheet(app);
    const { proof } = noted(app);
    const project = (await app.call('projects.list', {}))[0]!;
    // Pire cas : une personne dont le nom est un morceau de la preuve ferait sortir le texte qui l'entoure.
    const name = proof.split(/[+/=]/).sort((a, b) => b.length - a.length)[0]!;
    const id = (await app.call('people.add', { name })).people.find((p) => p.name === name)!.id;
    await app.call('projects.update', { id: project.id, rev: project.rev, name: `Projet de ${name}` });
    const { groups } = await app.call('people.everything', { id });
    const traces = groups.flatMap((g) => g.entries);
    expect(traces.some((t) => t.text.includes(`Projet de ${name}`))).toBe(true);
    expect(traces.filter((t) => t.label === 'Espace')).toEqual([]);
    expect(JSON.stringify(groups)).not.toContain(proof);
  });

  for (const anonymize of [false, true]) {
    it(`l’export des données ${anonymize ? 'anonymisé' : 'complet'} ne la prend pas, le reste de la table y est`, async () => {
      const { app } = await workspace();
      await sheet(app);
      const { proof, publicKey } = noted(app);
      const destination = join(env.root, 'export.json');
      await app.call('backup.exportData', { destination, plain: true, ...(anonymize ? { privacy: { anonymizeOthers: true } } : {}) });
      const text = readFileSync(destination, 'utf8');
      const tables = (JSON.parse(text) as { tables: { name: string; rows: { key: string }[] }[] }).tables;
      const keys = tables.find((t) => t.name === 'workspace_meta')!.rows.map((r) => r.key);
      expect(keys).toContain('created_at');
      expect(keys).not.toContain(RECOVERY_META);
      expect(text).not.toContain(proof);
      expect(text).not.toContain(publicKey);
    });
  }

  it('le fichier d’un projet ne la prend pas', async () => {
    const { app } = await workspace();
    await sheet(app);
    const { proof, publicKey } = noted(app);
    const filePath = join(env.root, 'projet.posprojet');
    await app.call('projectfile.build', { projectId: (await app.call('projects.list', {}))[0]!.id, filePath, plain: true });
    expect(fileContains(filePath, 'Projet témoin')).toBe(true);
    for (const secret of [proof, publicKey, RECOVERY_META]) expect(fileContains(filePath, secret)).toBe(false);
  });
});
