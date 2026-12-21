/**
 * Chantier « Chiffrement et secrets » de l'audit du 21/12/2026 — essais d'intégration par l'API réelle :
 *
 * - FDP-02, ERG-17 : un **nouveau** fichier chiffré (copie de sécurité, programmation, export, dossier d'un projet, export du
 *   journal) suit la règle du mot de passe de l'espace (12 caractères, mots courants refusés) ; une copie déjà écrite
 *   avec un mot de passe de 8 caractères se vérifie et se restaure toujours.
 * - SAP-05 : nouveau coffre à 12 caractères ; un coffre créé avec 8 caractères s'ouvre toujours, se dit « faible » et
 *   change de mot de passe sans perdre ses secrets.
 * - SAP-07 : l'application de bureau refuse un nouvel espace sans mot de passe (pont compris).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { encryptPayload, peekPosencHeader, PosencReader } from '../../src/backend/modules/backup/crypto';
import { testEnv, type TestEnv } from '../helpers/backend';

/** Mot de passe de l'espace (D-315). */
const WS_PW = 'essai-chiffrement';
/** Mot de passe de copie accepté par la nouvelle règle. */
const COPY_PW = 'girafe cartable orage';
/** Huit à onze caractères, sans mot courant : accepté avant l'audit, refusé pour un nouveau fichier. */
const OLD_SHORT = 'tortuelampe';
/** Huit caractères d'un ancien fichier (mot de passe du constat). */
const OLD_8 = 'azertyui';

const envs: TestEnv[] = [];
afterEach(() => {
  for (const e of envs.splice(0)) e.cleanup();
});

/** Refus du contrat : `VALIDATION`, la phrase de la règle (la même que l'écran) dans le détail du champ. */
function refusedBecause(message: RegExp) {
  return { code: 'VALIDATION', details: expect.arrayContaining([expect.objectContaining({ message: expect.stringMatching(message) })]) };
}

function env(): TestEnv {
  const e = testEnv();
  envs.push(e);
  return e;
}

async function openSpace(e: TestEnv, name = 'ws') {
  const app = e.makeApp();
  const directory = join(e.workspacesDir, name);
  await app.call('workspace.create', { directory, name: 'Espace chiffré', password: WS_PW });
  const project = await app.call('projects.create', { name: 'Projet témoin', methodKey: 'builtin.simple', fields: {} });
  return { app, directory, projectId: project.id };
}

describe('FDP-02, ERG-17 : règle du mot de passe d’un nouveau fichier chiffré', () => {
  it('copie de sécurité : 11 caractères et mot courant refusés avant toute écriture, 12 caractères acceptés', async () => {
    const e = env();
    const { app } = await openSpace(e);
    const out = join(e.root, 'sorties');
    mkdirSync(out, { recursive: true });
    for (const password of [OLD_SHORT, OLD_8, 'motdepasse2024', 'azertyuiop123', 'password1234']) {
      const destination = join(out, `refus-${password.length}.posbackup`);
      await expect(app.call('backup.create', { destination, password })).rejects.toMatchObject({ code: 'VALIDATION' });
      expect(existsSync(destination)).toBe(false);
    }
    await expect(app.call('backup.create', { destination: join(out, 'court.posbackup'), password: OLD_SHORT })).rejects.toMatchObject(refusedBecause(/au moins 12 caractères/));
    await expect(app.call('backup.create', { destination: join(out, 'courant.posbackup'), password: 'motdepasse2024' })).rejects.toMatchObject(refusedBecause(/trop courant/));
    const ok = join(out, 'ok.posbackup');
    await app.call('backup.create', { destination: ok, password: COPY_PW });
    expect(existsSync(ok)).toBe(true);
  });

  it('export, dossier d’un projet, export du journal et programmation suivent la même règle', async () => {
    const e = env();
    const { app, projectId } = await openSpace(e);
    const out = join(e.root, 'sorties');
    mkdirSync(out, { recursive: true });
    await expect(app.call('backup.exportData', { destination: join(out, 'export.posexport'), password: OLD_SHORT })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('backup.exportProjectDossier', { projectId, destination: join(out, 'd.posdossier'), password: OLD_SHORT })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('backup.auditExportCsv', { destination: join(out, 'journal.csv'), password: OLD_SHORT })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(
      app.call('backup.scheduleSet', { destination: out, rhythm: { kind: 'daily', time: '12:00' }, keep: null, password: OLD_SHORT }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(join(out, 'export.posexport'))).toBe(false);
    expect(existsSync(join(out, 'd.posdossier'))).toBe(false);
    expect(existsSync(join(out, 'journal.csv'))).toBe(false);
    // La même règle accepte un mot de passe solide (le dossier d'un projet sert de témoin).
    await app.call('backup.exportProjectDossier', { projectId, destination: join(out, 'd.posdossier'), password: COPY_PW });
    expect(peekPosencHeader(join(out, 'd.posdossier'))?.kind).toBe('dossier');
  });

  it('une copie déjà écrite avec 8 caractères se vérifie et se restaure toujours, ailleurs, avec ce seul mot de passe', async () => {
    const e = env();
    const { app, directory } = await openSpace(e);
    const out = join(e.root, 'sorties');
    mkdirSync(out, { recursive: true });
    const fresh = join(out, 'neuve.posbackup');
    await app.call('backup.create', { destination: fresh, password: COPY_PW });
    // Copie « d'avant l'audit » : même contenu, chiffrée sous un mot de passe de 8 caractères (ce que l'ancienne règle permettait).
    const reader = PosencReader.openSync(fresh, { password: COPY_PW });
    const inner = reader.readAt(0, reader.size);
    reader.close();
    const old = join(out, 'ancienne.posbackup');
    writeFileSync(old, encryptPayload('posbackup', OLD_8, inner));
    await app.call('workspace.close');

    // Autre poste : ni la clé de l'espace ni son mot de passe.
    const e2 = env();
    const other = e2.makeApp();
    const info = await other.call('backup.inspect', { path: old, password: OLD_8 });
    expect(info.workspace.name).toBe('Espace chiffré');
    const target = join(e2.workspacesDir, 'restaure');
    await other.call('backup.restore', { path: old, password: OLD_8, directory: target });
    await other.call('workspace.open', { directory: target });
    expect((await other.call('projects.list', {})).map((p) => p.name)).toContain('Projet témoin');
    expect(existsSync(directory)).toBe(true);
  });
});

describe('SAP-05 : mot de passe du coffre', () => {
  function vaultOf(dir: string) {
    return new VaultManager({ settingsDir: dir, osStore: new MemorySecretStore(false) });
  }

  it('nouveau coffre : 8 caractères refusés par le contrat, 12 acceptés', async () => {
    const e = env();
    const settingsDir = join(e.root, 'reglages-coffre');
    const app = e.makeApp({ settingsDir, vault: vaultOf(settingsDir) });
    await expect(app.call('vault.create', { password: OLD_8 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('vault.create', { password: OLD_8 })).rejects.toMatchObject(refusedBecause(/Le mot de passe du coffre fait au moins 12 caractères/));
    await expect(app.call('vault.create', { password: 'motdepasse-2024' })).rejects.toMatchObject(refusedBecause(/trop courant/));
    expect(existsSync(join(settingsDir, 'secrets.posvault'))).toBe(false);
    const status = await app.call('vault.create', { password: COPY_PW });
    expect(status.status).toBe('app-vault-unlocked');
    expect(status.weakPassword).toBeUndefined();
  });

  it('coffre créé avec 8 caractères : s’ouvre, se dit faible, change de mot de passe sans perdre ses secrets', async () => {
    const e = env();
    const settingsDir = join(e.root, 'reglages-ancien');
    // Coffre d'avant l'audit : créé directement (la règle de l'écran et du contrat n'existait pas encore).
    const before = vaultOf(settingsDir);
    before.create({ password: OLD_8 });
    before.store.current.set('essai/secret', 'valeur-gardee');
    const app = e.makeApp({ settingsDir, vault: vaultOf(settingsDir) });
    const locked = await app.call('vault.status');
    expect(locked.status).toBe('app-vault-locked');
    expect(locked.weakPassword).toBeUndefined();
    const opened = await app.call('vault.unlock', { password: OLD_8 });
    expect(opened.weakPassword).toBe(true);
    // Le nouveau mot de passe suit la règle ; l'actuel est vérifié.
    await expect(app.call('vault.changePassword', { password: OLD_8, newPassword: OLD_SHORT })).rejects.toMatchObject({ code: 'VALIDATION' });
    const changed = await app.call('vault.changePassword', { password: OLD_8, newPassword: COPY_PW });
    expect(changed.status).toBe('app-vault-unlocked');
    expect(changed.weakPassword).toBeUndefined();
    // Relu depuis le fichier : l'ancien mot de passe n'ouvre plus, le nouveau rend le secret intact.
    const file = join(settingsDir, 'secrets.posvault');
    expect(() => PosencReader.openSync(file, { password: OLD_8 }).readAt(0, 1)).toThrow();
    const after = vaultOf(settingsDir);
    after.unlock({ password: COPY_PW });
    expect(after.store.current.get('essai/secret')).toBe('valeur-gardee');
    expect(readFileSync(file).includes(Buffer.from('valeur-gardee'))).toBe(false);
    // Mot de passe actuel faux : refusé comme un déverrouillage manqué, le coffre n'est pas réécrit.
    const bytes = readFileSync(file);
    await expect(app.call('vault.changePassword', { password: 'pas-le-bon-mot', newPassword: 'autre phrase de passe solide' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(readFileSync(file).equals(bytes)).toBe(true);
    // Même attente qu'un déverrouillage manqué : l'essai suivant, même juste, est refusé tant que la fenêtre court.
    await expect(app.call('vault.changePassword', { password: COPY_PW, newPassword: 'autre phrase de passe solide' })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: expect.objectContaining({ retryAfterMs: expect.any(Number) }),
    });
    expect(readFileSync(file).equals(bytes)).toBe(true);
    // Le coffre reste déverrouillé sous le mot de passe en vigueur.
    expect((await app.call('vault.status')).status).toBe('app-vault-unlocked');
  });
});

describe('SAP-07 : un nouvel espace a toujours un mot de passe dans l’application de bureau', () => {
  it('bureau : création sans mot de passe refusée, rien n’est écrit ; avec mot de passe acceptée', async () => {
    const e = env();
    const app = e.makeApp({ desktop: true });
    const directory = join(e.workspacesDir, 'sans-mot-de-passe');
    await expect(app.call('workspace.create', { directory, name: 'Sans mot de passe' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(directory)).toBe(false);
    const ok = join(e.workspacesDir, 'avec');
    await app.call('workspace.create', { directory: ok, name: 'Avec', password: WS_PW });
    const status = await app.call('workspace.keyStatus');
    expect(status.passwordSet).toBe(true);
  });
});
