/**
 * Coffre des secrets du poste (CH-87, SEC-01, décision propriétaire) — intégration : `vault.*` par
 * l'API réelle, journal de l'espace (`security.vault.*`), sauvegarde automatique avant migration
 * conditionnée à l'état du coffre (chiffrée, erreur « verrouillé », échec « coffre requis », repli en
 * clair tracé seulement sous acceptation).
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { FileSecretStore, MemorySecretStore, isVaultLockedError, type SecretStore } from '../../src/backend/app/secrets';
import { refusedSecrets, VaultManager } from '../../src/backend/app/vault';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import { peekPosencHeader, PosencReader } from '../../src/backend/modules/backup/crypto';

const PW = 'mot-de-passe-de-test';

const roots: string[] = [];
const apps: BackendApp[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const a of apps.splice(0)) a.dispose();
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true, maxRetries: 3 });
});

function root(): string {
  const r = mkdtempSync(join(tmpdir(), 'pos-vault-'));
  roots.push(r);
  return r;
}

/** Poste simulé : `osStore` partagé entre instances (comme le fichier de production). */
function makeApp(r: string, installation: string, opts: { osStore: SecretStore; legacyStore?: FileSecretStore; modules?: BackendModule[]; clock?: () => Date }): { app: BackendApp; vault: VaultManager; settingsDir: string } {
  const settingsDir = join(r, `reglages-${installation}`);
  const vault = new VaultManager({
    settingsDir,
    osStore: opts.osStore,
    ...(opts.legacyStore === undefined ? {} : { legacyStore: opts.legacyStore }),
    ...(opts.clock === undefined ? {} : { clock: opts.clock }),
  });
  const app = new BackendApp({
    settingsDir,
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(r, 'espaces'),
    defaultUserName: 'Testeur',
    modules: opts.modules ?? BACKEND_MODULES,
    vault,
  });
  apps.push(app);
  return { app, vault, settingsDir };
}

/** Module factice qui ajoute une migration en attente : déclenche la sauvegarde automatique à l'ouverture. */
const demo: BackendModule = {
  id: 'demo',
  migrations: [{ id: 'demo.0001_table', description: 'table de démonstration', up: (db) => db.exec('CREATE TABLE demo_x (id TEXT)') }],
};

const actions = async (app: BackendApp) => (await app.call('history.list', { limit: 1000 })).map((e) => e.action);

describe('coffre du poste : états et opérations vault.*', () => {
  it('trousseau OS en service : statut os-keyring, les vues des modules gardent les secrets', async () => {
    const r = root();
    const os = new MemorySecretStore();
    const { app } = makeApp(r, 'p1', { osStore: os });
    expect(await app.call('vault.status')).toMatchObject({ status: 'os-keyring', osKeyring: true, vaultPath: null });
    // Acceptation sans objet tant qu'un coffre chiffré est utilisable.
    await expect(app.call('vault.acceptRisk')).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('droits NTFS des réglages non durcis au lancement : rendus par vault.status, absents sinon (CH-102, revue zone 1 M-3)', async () => {
    const r = root();
    const settingsDir = join(r, 'reglages-acl');
    const warning = `Le durcissement des droits NTFS de « ${settingsDir} » a échoué : accès refusé.`;
    const app = new BackendApp({
      settingsDir,
      appName: 'Project OS',
      appVersion: '0.0.0-test',
      platform: process.platform,
      desktop: false,
      defaultWorkspacesDir: join(r, 'espaces'),
      defaultUserName: 'Testeur',
      modules: BACKEND_MODULES,
      vault: new VaultManager({ settingsDir, osStore: new MemorySecretStore(), storageWarnings: [warning] }),
    });
    apps.push(app);
    expect((await app.call('vault.status')).storageWarnings).toEqual([warning]);
    // Chaque opération du coffre rend le même état : la bannière ne disparaît pas après un geste sur le coffre.
    await expect(app.call('vault.acceptRisk')).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('vault.status')).storageWarnings).toEqual([warning]);
    const { app: clean } = makeApp(r, 'sans-anomalie', { osStore: new MemorySecretStore() });
    expect(await clean.call('vault.status')).not.toHaveProperty('storageWarnings');
  });

  it('aucun coffre : statut none, écritures de secrets refusées, puis acceptation tracée en vigueur', async () => {
    const r = root();
    const { app } = makeApp(r, 'p1', { osStore: refusedSecrets() });
    expect(await app.call('vault.status')).toMatchObject({ status: 'none', osKeyring: false });
    const accepted = await app.call('vault.acceptRisk');
    expect(accepted.status).toBe('risk-accepted');
    expect(accepted.riskAcceptedAt).not.toBeNull();
    // L'acceptation persiste dans les réglages du poste (vault.json) : une nouvelle instance la retrouve.
    app.dispose();
    const { app: again } = makeApp(r, 'p1', { osStore: refusedSecrets() });
    expect((await again.call('vault.status')).status).toBe('risk-accepted');
    // Révocation tracée : secrets en clair supprimés, coffre requis à nouveau.
    const revoked = await again.call('vault.revokeRisk', { plaintext: 'delete' });
    expect(revoked.status).toBe('none');
  });

  it('acceptation et révocation tracées au journal de l’espace ouvert', async () => {
    const r = root();
    const { app } = makeApp(r, 'p1', { osStore: refusedSecrets() });
    await app.call('workspace.create', { directory: join(r, 'espaces', 'e'), name: 'E' });
    await app.call('vault.acceptRisk');
    // Deuxième appel : idempotent, une seule trace.
    await app.call('vault.acceptRisk');
    await app.call('vault.revokeRisk', { plaintext: 'delete' });
    const seen = await actions(app);
    expect(seen.filter((a) => a === 'security.vault.risk_accepted')).toHaveLength(1);
    expect(seen).toContain('security.vault.risk_revoked');
  });

  it('acceptation sans espace ouvert : l’événement est inscrit au journal du premier espace ouvert ensuite', async () => {
    const r = root();
    const { app } = makeApp(r, 'p1', { osStore: refusedSecrets() });
    await app.call('vault.acceptRisk'); // aucun espace ouvert : l'événement attend
    await app.call('workspace.create', { directory: join(r, 'espaces', 'e'), name: 'E' });
    expect(await actions(app)).toContain('security.vault.risk_accepted');
  });

  it('coffre applicatif : création, verrouillage/déverrouillage, déclaration sur un autre poste', async () => {
    const r = root();
    let t = 1_000_000;
    const clock = () => new Date(t); // horloge manuelle : la fenêtre CH-95 se franchit par `t +=`.
    const { app } = makeApp(r, 'p1', { osStore: refusedSecrets(), clock });
    const created = await app.call('vault.create', { password: PW });
    expect(created.status).toBe('app-vault-unlocked');
    const vaultPath = created.vaultPath!;
    expect(vaultPath.endsWith('.posvault')).toBe(true);
    expect(existsSync(vaultPath)).toBe(true);
    expect(peekPosencHeader(vaultPath)?.kind).toBe('vault');
    // Verrouillage : l'état le dit, et une opération de secret rendrait l'erreur dédiée.
    expect((await app.call('vault.lock')).status).toBe('app-vault-locked');
    // Mot de passe faux : erreur normalisée, pas d'oracle.
    await expect(app.call('vault.unlock', { password: 'faux-mot-de-passe' })).rejects.toMatchObject({ code: 'VALIDATION' });
    t += 600; // fenêtre d'attente CH-95 (0,5 s) passée : la tentative suivante est vérifiée.
    expect((await app.call('vault.unlock', { password: PW })).status).toBe('app-vault-unlocked');
    // Déclaration du même fichier sur un autre poste : coffre « incorporé », à déverrouiller.
    const { app: other } = makeApp(r, 'p2', { osStore: refusedSecrets(), clock });
    const declared = await other.call('vault.declare', { path: vaultPath });
    expect(declared.status).toBe('app-vault-locked');
    expect(declared.vaultPath).toBe(vaultPath);
    expect((await other.call('vault.unlock', { password: PW })).status).toBe('app-vault-unlocked');
    // Retrait de la déclaration : le fichier n'est pas touché.
    expect((await other.call('vault.forget')).status).toBe('none');
    expect(existsSync(vaultPath)).toBe(true);
  });

  it('migration guidée (CH-101) : proposition à l’état, bascule consentie tracée au journal', async () => {
    const r = root();
    const settingsDir = join(r, 'reglages-p1');
    mkdirSync(settingsDir, { recursive: true });
    // Fichier historique `secrets.json` sur un poste sans trousseau (chiffrement de test réversible).
    const reversible = {
      available: () => true,
      encrypt: (p: string) => Buffer.from(p, 'utf8'),
      decrypt: (b: Buffer) => b.toString('utf8'),
    };
    const legacy = new FileSecretStore(join(settingsDir, 'secrets.json'), reversible);
    legacy.set('providers/openai', 'sk-une');
    legacy.set('connectors/agenda', 'jeton-deux');
    const { app } = makeApp(r, 'p1', { osStore: refusedSecrets(), legacyStore: legacy });
    // Proposition exposée à l'état dès la création : rien ne bascule sans l'appel explicite.
    expect((await app.call('vault.status')).legacyKeys).toBe(2);
    const created = await app.call('vault.create', { password: PW });
    expect(created.legacyKeys).toBe(2);
    expect(legacy.keys()).toEqual(['connectors/agenda', 'providers/openai']);
    const migrated = await app.call('vault.migrateSecrets');
    expect(migrated.status).toBe('app-vault-unlocked');
    expect(migrated.migratedKeys).toBe(2);
    expect(migrated.legacyKeys).toBe(0);
    expect(migrated.migrationBackup).toMatch(/secrets\.json\.migrated-.+\.bak$/);
    expect(legacy.keys()).toEqual([]);
    // Le journal de l'espace garde la trace (compteurs, jamais les valeurs).
    await app.call('workspace.create', { directory: join(r, 'espaces', 'e'), name: 'E' });
    expect(await actions(app)).toContain('security.vault.secrets_migrated');
  });
});

describe('sauvegarde automatique avant migration : l’état du coffre tranche (CH-87)', () => {
  const prepare = async (r: string) => {
    const dir = join(r, 'espaces', 'e');
    const { app } = makeApp(r, 'p1', { osStore: new MemorySecretStore() });
    await app.call('workspace.create', { directory: dir, name: 'E' });
    app.dispose();
    return dir;
  };

  it('aucun coffre et pas d’acceptation : l’ouverture échoue explicitement (vaultRequired), rien n’est modifié', async () => {
    const r = root();
    const dir = await prepare(r);
    const { app } = makeApp(r, 'p1', { osStore: refusedSecrets(), modules: [...BACKEND_MODULES, demo] });
    await expect(app.call('workspace.open', { directory: dir })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: expect.objectContaining({ vaultRequired: true }),
    });
    expect(app.currentSession).toBeNull();
    expect(existsSync(join(dir, 'files', 'backup'))).toBe(false);
    // Pas d'écriture en clair silencieuse : aucune sauvegarde produite.
  });

  it('repli en clair seulement sous acceptation tracée : archive en clair, journal de l’espace noté', async () => {
    const r = root();
    const dir = await prepare(r);
    const { app } = makeApp(r, 'p1', { osStore: refusedSecrets(), modules: [...BACKEND_MODULES, demo] });
    await app.call('vault.acceptRisk');
    const info = await app.call('workspace.open', { directory: dir });
    expect(info.modules).toContain('demo');
    const autos = await app.call('backup.listAutomatic');
    expect(autos).toHaveLength(1);
    expect(autos[0]!.encrypted).toBe(false);
    const seen = await actions(app);
    expect(seen).toContain('security.vault.cleartext_backup');
    expect(seen).toContain('security.vault.risk_accepted');
  });

  it('coffre applicatif verrouillé : erreur dédiée vaultLocked (déverrouillage paresseux), jamais le repli', async () => {
    const r = root();
    const dir = await prepare(r);
    const { app } = makeApp(r, 'p1', { osStore: refusedSecrets() });
    await app.call('vault.create', { password: PW });
    await app.call('vault.lock');
    app.dispose();
    const { app: again } = makeApp(r, 'p1', { osStore: refusedSecrets(), modules: [...BACKEND_MODULES, demo] });
    await expect(again.call('workspace.open', { directory: dir }).catch((e) => {
      expect(isVaultLockedError(e)).toBe(true);
      throw e;
    })).rejects.toMatchObject({ code: 'VALIDATION', details: expect.objectContaining({ vaultLocked: true }) });
    expect(again.currentSession).toBeNull();
    expect(existsSync(join(dir, 'files', 'backup'))).toBe(false);
    // Déverrouillé : l'ouverture réussit et la clé de la sauvegarde vit dans le coffre applicatif.
    await again.call('vault.unlock', { password: PW });
    const info = await again.call('workspace.open', { directory: dir });
    expect(info.modules).toContain('demo');
    const autos = await again.call('backup.listAutomatic');
    expect(autos).toHaveLength(1);
    expect(autos[0]!.encrypted).toBe(true);
    // L'archive se ré-inspecte par la clé résolue dans le coffre (resolveKey), sans mot de passe.
    const inspected = await again.call('backup.inspect', { path: autos[0]!.path });
    expect(inspected.valid).toBe(true);
    // La clé est gardée dans le coffre applicatif, pas en clair ni dans le trousseau simulé.
    const probe = new VaultManager({ settingsDir: join(r, 'reglages-p1'), osStore: refusedSecrets() });
    probe.unlock({ password: PW });
    expect(probe.status().status).toBe('app-vault-unlocked');
  });
});

describe('le coffre ne s’ouvre pas par la voie des sauvegardes (revue indépendante du 2026-10-15)', () => {
  it('backup.inspect et backup.restore sur un .posvault : même refus, mot de passe juste ou faux, sans dérivation', async () => {
    const r = root();
    const { app } = makeApp(r, 'p1', { osStore: new MemorySecretStore(false) });
    const created = await app.call('vault.create', { password: PW });
    const vaultPath = created.vaultPath!;
    expect(peekPosencHeader(vaultPath)?.kind).toBe('vault');
    const opened = vi.spyOn(PosencReader, 'open');
    const errors: unknown[] = [];
    for (const password of [PW, 'mauvais-mot-de-passe']) {
      for (const call of [() => app.call('backup.inspect', { path: vaultPath, password }), () => app.call('backup.restore', { path: vaultPath, password, directory: join(r, 'restaure') })]) {
        errors.push(await call().then(() => 'accepté', (e: unknown) => e));
      }
    }
    for (const e of errors) expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/n’est pas une sauvegarde/) });
    expect(new Set(errors.map((e) => (e as Error).message)).size).toBe(1);
    expect(opened).not.toHaveBeenCalled();
  });
});

