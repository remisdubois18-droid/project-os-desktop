/**
 * D-464 (constats DON-01 et DON-02 de l'audit du 18/12/2026) : règle commune des nouveaux mots de passe (espace, fichiers
 * chiffrés, coffre), contrats qui l'appliquent, règle de l'écran, et lecture du chiffrement du disque sous Windows.
 */
import { describe, expect, it } from 'vitest';
import { backupParams } from '../../src/core/contracts/api/backup';
import { vaultParams } from '../../src/core/contracts/api/vault';
import { newPasswordProblem, workspacePasswordProblem } from '../../src/core/domain/workspace-password';
import { passwordOk } from '../../src/renderer/features/backup/password';
import { bitLockerState, diskEncryptionOf, workspaceDiskEncryption } from '../../src/backend/util/disk-encryption';
import { diskNotEncryptedText } from '../../src/renderer/components/protection-scope';

const WEAK = ['password', '12345678', 'projet2026', 'Motdepasse2024!', 'azerty-123456', 'P@ssw0rd1234', 'aaaaaaaaaaaa'];
const GOOD = 'girafe cartable orage velours';

describe('newPasswordProblem', () => {
  it('même règle pour l’espace, les fichiers et le coffre ; seule la phrase de la longueur change', () => {
    for (const subject of ['workspace', 'file', 'vault'] as const) {
      for (const pw of WEAK) expect(newPasswordProblem(pw, subject), `${subject} ${pw}`).not.toBeNull();
      expect(newPasswordProblem(GOOD, subject)).toBeNull();
    }
    expect(newPasswordProblem('court', 'file')).toContain('suffit à ouvrir le fichier sur n’importe quel PC');
    expect(newPasswordProblem('court', 'vault')).toContain('coffre');
    expect(newPasswordProblem('court', 'workspace')).toBe(workspacePasswordProblem('court'));
  });
});

describe('contrats', () => {
  const creating = {
    'backup.create': (password: string) => ({ destination: '/x/a.posbackup', password }),
    'backup.exportData': (password: string) => ({ destination: '/x/a.posexport', password }),
    'backup.exportProjectDossier': (password: string) => ({ projectId: 'p1', destination: '/x/a.posdossier', password }),
    'backup.scheduleSet': (password: string) => ({ destination: '/x', rhythm: { kind: 'daily', time: '12:00' }, keep: null, password }),
    'backup.schedulePasswordSet': (password: string) => ({ password }),
    'backup.auditExportCsv': (password: string) => ({ destination: '/x/j.csv', password }),
  } as const;

  it('refusent tout nouveau mot de passe faible de fichier chiffré et acceptent une phrase de quatre mots', () => {
    for (const [method, params] of Object.entries(creating)) {
      const schema = backupParams[method as keyof typeof creating];
      for (const pw of WEAK) expect(schema.safeParse(params(pw)).success, `${method} ${pw}`).toBe(false);
      expect(schema.safeParse(params(GOOD)).success, method).toBe(true);
    }
  });

  it('refusent un coffre neuf faible, mais déverrouillent et ouvrent toujours avec un ancien mot de passe court', () => {
    for (const pw of WEAK) expect(vaultParams['vault.create'].safeParse({ password: pw }).success).toBe(false);
    expect(vaultParams['vault.create'].safeParse({ password: GOOD }).success).toBe(true);
    expect(vaultParams['vault.unlock'].safeParse({ password: '12345678' }).success).toBe(true);
    expect(backupParams['backup.inspect'].safeParse({ path: '/x/a.posbackup', password: '12345678' }).success).toBe(true);
    expect(backupParams['backup.verifyProjectDossier'].safeParse({ path: '/x/a.posdossier', password: '12345678' }).success).toBe(true);
  });
});

describe('écran : passwordOk', () => {
  it('exige la règle et deux saisies identiques', () => {
    expect(passwordOk('password', 'password')).toBe(false);
    expect(passwordOk('12345678', '12345678')).toBe(false);
    expect(passwordOk(GOOD, `${GOOD} `)).toBe(false);
    expect(passwordOk(GOOD, GOOD)).toBe(true);
  });
});

describe('chiffrement du disque', () => {
  it('traduit la propriété de Windows (valeurs non documentées : hypothèse à vérifier sous Windows)', () => {
    for (const v of ['1', '3', '6', ' 1\r\n']) expect(bitLockerState(v)).toBe('encrypted');
    for (const v of ['0', '2', '4', '5', '8']) expect(bitLockerState(v)).toBe('not-encrypted');
    for (const v of ['', '\r\n', '7', 'abc', '-1']) expect(bitLockerState(v)).toBe('unknown');
  });

  it('ne demande rien hors de Windows ni pour un chemin réseau, et ne lève jamais d’erreur', async () => {
    let asked = 0;
    const read = async () => (asked++, '2');
    expect(await diskEncryptionOf('/home/x/espace', { platform: 'linux', read })).toEqual({ state: 'unknown', volume: null });
    expect(await diskEncryptionOf('\\\\serveur\\partage\\espace', { platform: 'win32', read })).toEqual({ state: 'unknown', volume: null });
    expect(asked).toBe(0);
  });

  // `volumeDriveLetter` résout le chemin : sous Linux, un chemin « C:\… » n'a pas de lettre ; l'essai vaut sous Windows.
  it.skipIf(process.platform !== 'win32')('sous Windows, lit la lettre du volume ; échec de lecture : inconnu', async () => {
    expect(await diskEncryptionOf('C:\\Users\\x\\Espace', { platform: 'win32', read: async () => '2' })).toEqual({ state: 'not-encrypted', volume: 'C:' });
    expect(await diskEncryptionOf('D:\\Espace', { platform: 'win32', read: async () => '1' })).toEqual({ state: 'encrypted', volume: 'D:' });
    expect(await diskEncryptionOf('D:\\Espace', { platform: 'win32', read: async () => null })).toEqual({ state: 'unknown', volume: 'D:' });
    expect(await diskEncryptionOf('D:\\Espace', { platform: 'win32', read: () => Promise.reject(new Error('x')) })).toEqual({ state: 'unknown', volume: 'D:' });
  });

  it('dossier des documents sur un autre disque : le disque non chiffré l’emporte', async () => {
    if (process.platform !== 'win32') {
      expect(await workspaceDiskEncryption(['/a', '/b'])).toEqual({ state: 'unknown', volume: null });
      return;
    }
    const read = async (v: string) => (v === 'D:' ? '2' : '1');
    expect(await workspaceDiskEncryption(['C:\\Espace', 'D:\\Documents'], { platform: 'win32', read })).toEqual({ state: 'not-encrypted', volume: 'D:' });
    expect(await workspaceDiskEncryption(['C:\\Espace'], { platform: 'win32', read })).toEqual({ state: 'encrypted', volume: 'C:' });
  });

  it('dit le disque concerné et ne promet aucun chiffrement des fichiers par le logiciel', () => {
    expect(diskNotEncryptedText('C:')).toContain('le disque C:');
    expect(diskNotEncryptedText(null)).toContain('le disque qui garde des fichiers de l’espace');
    expect(diskNotEncryptedText('C:')).toContain('pas les fichiers');
    expect(diskNotEncryptedText('C:')).toContain('BitLocker');
  });
});
