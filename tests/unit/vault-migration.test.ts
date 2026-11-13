/**
 * Migration guidée `secrets.json` → coffre applicatif `.posvault` (CH-101, limite CH-87 levée :
 * « `secrets.json` existant n'est pas migré automatiquement »). Cas : un coffre applicatif est créé
 * ou déclaré puis déverrouillé alors que des secrets vivent encore dans le fichier historique —
 * poste sans trousseau OS, ou `safeStorage` dégradé (`basic_text` déchiffre encore).
 *
 * Jamais de migration silencieuse : `vault.status` expose `legacyKeys` (entrées restées dans le
 * fichier) ; la bascule n'a lieu que par l'appel explicite `vault.migrateSecrets`, vers le coffre
 * applicatif déverrouillé seulement. Chaque entrée est lue (déchiffrée), copiée dans le coffre,
 * relue pour vérification, puis retirée du fichier ; une copie de sécurité
 * `secrets.json.migrated-*.bak` est produite avant la première suppression et n'est jamais relue
 * par l'application. Échec partiel : les entrées basculées restent dans le coffre, les autres dans
 * le fichier, erreur `INTERNAL` lisible — le journal `security.vault.*` ne voit que des compteurs
 * et des clés masquées, jamais les valeurs ni les clés complètes.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { FileSecretStore, isVaultLockedError, MemorySecretStore, type SecretCipher } from '../../src/backend/app/secrets';
import { createVaultHandlers, refusedSecrets, VaultManager, AppVaultSecretStore } from '../../src/backend/app/vault';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
function dir(): string {
  const d = mkdtempSync(join(tmpdir(), 'pos-vault-mig-'));
  dirs.push(d);
  return d;
}

const PW = 'mot-de-passe-du-coffre';
const ENTRIES = { 'providers/openai': 'sk-valeur-une', 'connectors/agenda': 'jeton-agenda', 'backup/auto-espace': 'cle-de-sauvegarde' };

/** Chiffrement de test réversible (XOR) ; `on` simule la disponibilité du chiffrement du poste. */
function cipher(available = true): SecretCipher & { on: boolean } {
  const c = {
    on: available,
    available: () => c.on,
    encrypt: (plain: string) => Buffer.from(Buffer.from(plain, 'utf8').map((b) => b ^ 0xa5)),
    decrypt: (enc: Buffer) => Buffer.from(enc.map((b) => b ^ 0xa5)).toString('utf8'),
  };
  return c;
}

/** Fichier `secrets.json` rempli dans `settings` : écrit pendant que le chiffrement « marche ». */
function legacyWith(settings: string, c: SecretCipher & { on: boolean }, entries: Record<string, string>): FileSecretStore {
  const store = new FileSecretStore(join(settings, 'secrets.json'), c);
  c.on = true;
  for (const [k, v] of Object.entries(entries)) store.set(k, v);
  return store;
}

/** Poste sans trousseau OS (ou `safeStorage` dégradé) : osStore refusé, `secrets.json` en magasin historique. */
function withoutKeyring(settings: string, legacy: FileSecretStore, clock?: () => Date): VaultManager {
  return new VaultManager({ settingsDir: settings, osStore: refusedSecrets(), legacyStore: legacy, ...(clock === undefined ? {} : { clock }) });
}

describe('proposition de migration (legacyKeys)', () => {
  it('secrets.json avec N entrées : l’état annonce N avant comme après la création du coffre', () => {
    const settings = dir();
    const c = cipher();
    const legacy = legacyWith(settings, c, ENTRIES);
    c.on = false; // trousseau dégradé : le fichier reste lisible mais le magasin est déclaré indisponible.
    const mgr = withoutKeyring(settings, legacy);
    expect(mgr.status().legacyKeys).toBe(3); // proposition visible dès l'état, avant même le coffre.
    const created = mgr.create({ password: PW });
    expect(created.status).toBe('app-vault-unlocked');
    expect(created.legacyKeys).toBe(3); // invitation à basculer, rien n'a bougé seul.
    expect(legacy.keys()).toEqual(Object.keys(ENTRIES).sort());
  });

  it('poste avec trousseau sain et secrets.json absent ou vide : aucune proposition', () => {
    // Aucun fichier historique.
    expect(new VaultManager({ settingsDir: dir(), osStore: new MemorySecretStore(true) }).status().legacyKeys).toBe(0);
    // Fichier présent mais vide.
    const settings = dir();
    const legacy = legacyWith(settings, cipher(), {});
    expect(new VaultManager({ settingsDir: settings, osStore: legacy }).status().legacyKeys).toBe(0);
    // Trousseau abstrait saine avec entrées : pas de `secrets.json` — pas de migration de fichier.
    const os = new MemorySecretStore(true);
    os.set('providers/openai', 'sk');
    expect(new VaultManager({ settingsDir: dir(), osStore: os }).status().legacyKeys).toBe(0);
  });

  it('osStore FileSecretStore sert de magasin historique sans option explicite (câblage de production)', () => {
    const settings = dir();
    const os = legacyWith(settings, cipher(), ENTRIES);
    const mgr = new VaultManager({ settingsDir: settings, osStore: os });
    expect(mgr.status().status).toBe('os-keyring');
    expect(mgr.status().legacyKeys).toBe(3);
  });

  it('secrets.json illisible : sentinelle -1, jamais un plantage de l’état', () => {
    const settings = dir();
    writeFileSync(join(settings, 'secrets.json'), '{ pas du json');
    const legacy = new FileSecretStore(join(settings, 'secrets.json'), cipher());
    const mgr = withoutKeyring(settings, legacy);
    expect(mgr.status().legacyKeys).toBe(-1);
    // La migration refusée sur fichier illisible : erreur remontée, rien supprimé ni copié.
    expect(() => mgr.create({ password: PW })).toThrow();
    expect(mgr.status().legacyKeys).toBe(-1);
    expect(mgr.status().status).toBe('none');
    expect(readFileSync(join(settings, 'secrets.json'), 'utf8')).toBe('{ pas du json');
  });
});

describe('vault.migrateSecrets', () => {
  it('migration complète : tout dans le coffre, clés inchangées, fichier vidé, .bak posé à côté', () => {
    const settings = dir();
    const c = cipher();
    const legacy = legacyWith(settings, c, ENTRIES);
    c.on = false; // trousseau dégradé : lecture ordinaire refusée, la migration déchiffre quand même.
    const mgr = withoutKeyring(settings, legacy);
    mgr.create({ password: PW });
    const r = mgr.migrateSecrets();
    expect(r.migratedKeys).toBe(3);
    expect(r.remainingKeys).toBe(0);
    expect(r.status.status).toBe('app-vault-unlocked');
    expect(r.status.legacyKeys).toBe(0);
    expect(r.status.migratedKeys).toBe(3);
    // Chaque clé, telle quelle, rend la même valeur via le coffre actif.
    for (const [k, v] of Object.entries(ENTRIES)) expect(mgr.store.get(k), k).toBe(v);
    // Le fichier historique est vidé (forme conservée, aucune entrée).
    expect(legacy.keys()).toEqual([]);
    expect(JSON.parse(readFileSync(legacy.file, 'utf8'))).toEqual({ version: 1, secrets: {} });
    // Copie de sécurité à côté, nommée `secrets.json.migrated-*.bak`, contenu d'origine complet.
    expect(r.backupFile).not.toBeNull();
    expect(r.backupFile).toMatch(/secrets\.json\.migrated-.+\.bak$/);
    expect(existsSync(r.backupFile!)).toBe(true);
    expect(Object.keys(JSON.parse(readFileSync(r.backupFile!, 'utf8')).secrets).sort()).toEqual(Object.keys(ENTRIES).sort());
    expect(r.status.migrationBackup).toBe(r.backupFile);
    // Le .bak n'est pas lu par l'app : `legacyKeys` reste à 0 et un second appel est sans effet.
    const again = mgr.migrateSecrets();
    expect(again.migratedKeys).toBe(0);
    expect(again.backupFile).toBeNull();
  });

  it('le coffre l’emporte (décision du propriétaire, D-223) : une valeur déjà gardée au coffre n’est jamais remplacée ; l’entrée d’origine quitte secrets.json et reste dans la copie .bak', () => {
    const settings = dir();
    const c = cipher();
    const legacy = legacyWith(settings, c, ENTRIES);
    c.on = false;
    const mgr = withoutKeyring(settings, legacy);
    mgr.create({ password: PW });
    // Clé de sauvegarde automatique déjà tirée dans le coffre après sa création : les copies faites depuis en dépendent.
    mgr.store.set('backup/auto-espace', 'cle-du-coffre');
    const r = mgr.migrateSecrets();
    expect(mgr.store.get('backup/auto-espace')).toBe('cle-du-coffre'); // jamais écrasée par l’ancienne valeur
    expect(mgr.store.get('providers/openai')).toBe('sk-valeur-une'); // les autres entrées basculent comme avant
    expect(mgr.store.get('connectors/agenda')).toBe('jeton-agenda');
    expect([r.migratedKeys, r.remainingKeys]).toEqual([3, 0]);
    expect(legacy.keys()).toEqual([]); // l’entrée d’origine n’attend plus de bascule : plus d’invitation sans fin
    expect(r.status.legacyKeys).toBe(0);
    // L’ancienne valeur n’est pas perdue : elle reste dans la copie de sécurité, jamais relue par l’application.
    expect(Object.keys(JSON.parse(readFileSync(r.backupFile!, 'utf8')).secrets)).toContain('backup/auto-espace');
  });

  it('refus : sans appel à migrateSecrets, secrets.json reste intact', () => {
    const settings = dir();
    const c = cipher();
    const legacy = legacyWith(settings, c, ENTRIES);
    c.on = false;
    const mgr = withoutKeyring(settings, legacy);
    mgr.create({ password: PW }); // invitation affichée, utilisateur refuse (aucun appel).
    expect(legacy.keys()).toEqual(Object.keys(ENTRIES).sort());
    expect(readdirSync(settings).filter((f) => f.includes('migrated'))).toEqual([]);
    expect(mgr.status().legacyKeys).toBe(3);
  });

  it('déchiffrement dégradé (basic_text) : readForMigration lit ce que get refuse', () => {
    const settings = dir();
    const c = cipher();
    const legacy = legacyWith(settings, c, ENTRIES);
    c.on = false; // basic_text : indisponible pour le service ordinaire, déchiffrement encore possible.
    expect(legacy.available()).toBe(false);
    expect(() => legacy.get('providers/openai')).toThrow(/pas disponible/);
    expect(legacy.readForMigration('providers/openai')).toBe('sk-valeur-une');
  });

  it('vérification dans le fichier du coffre (contre-revue du 2026-10-15) : valeur non retrouvée ou relecture impossible — aucune entrée d’origine retirée', () => {
    for (const mode of ['absente', 'illisible'] as const) {
      const settings = dir();
      const legacy = legacyWith(settings, cipher(), ENTRIES);
      const mgr = withoutKeyring(settings, legacy);
      mgr.create({ password: PW });
      const read = vi.spyOn(AppVaultSecretStore.prototype, 'readStoredSecrets').mockImplementation(() => {
        if (mode === 'illisible') throw new Error('panne de lecture fictive');
        return {};
      });
      const thrown = (() => {
        try {
          mgr.migrateSecrets();
        } catch (e) {
          return e;
        }
        return undefined;
      })();
      expect(read).toHaveBeenCalledTimes(1); // une seule relecture du fichier, pas une par entrée
      expect(PosError.is(thrown) && thrown.code === 'INTERNAL').toBe(true);
      expect((thrown as PosError).details).toMatchObject({ migratedKeys: 0, remainingKeys: Object.keys(ENTRIES).length });
      expect(legacy.keys()).toHaveLength(Object.keys(ENTRIES).length); // rien n'est retiré de secrets.json
      read.mockRestore();
    }
  });

  it('échec partiel simulé : migrées dans le coffre, autres en place, erreur lisible et masquée', () => {
    const settings = dir();
    const c = cipher();
    const first = legacyWith(settings, c, ENTRIES);
    const bad = JSON.parse(readFileSync(first.file, 'utf8')).secrets['connectors/agenda'] as string;
    // Chiffrement qui refuse cette entrée seulement (autre poste/session : déchiffrement impossible).
    const flaky: SecretCipher = {
      available: () => false,
      encrypt: (p) => c.encrypt(p),
      decrypt: (b) => {
        if (b.toString('base64') === bad) throw new Error('clé du poste différente');
        return c.decrypt(b);
      },
    };
    const legacy = new FileSecretStore(join(settings, 'secrets.json'), flaky);
    const mgr = withoutKeyring(settings, legacy);
    mgr.create({ password: PW });
    const thrown = (() => {
      try {
        mgr.migrateSecrets();
      } catch (e) {
        return e;
      }
      return undefined;
    })();
    expect(PosError.is(thrown) && thrown.code === 'INTERNAL').toBe(true);
    const details = (thrown as PosError).details as { migratedKeys: number; remainingKeys: number; failedKeys: string[]; backupFile: string };
    expect(details.migratedKeys).toBe(2);
    expect(details.remainingKeys).toBe(1);
    expect(details.failedKeys).toEqual(['connectors/ag***']); // clé masquée : module lisible, nom tronqué.
    // Migrées dans le coffre et relues ; l'entrée en échec est toujours dans le fichier.
    expect(mgr.store.get('providers/openai')).toBe('sk-valeur-une');
    expect(mgr.store.get('backup/auto-espace')).toBe('cle-de-sauvegarde');
    expect(legacy.keys()).toEqual(['connectors/agenda']);
    expect(existsSync(details.backupFile)).toBe(true);
    expect(mgr.status().legacyKeys).toBe(1); // l'invitation reste affichée pour le reliquat.
  });

  it('déclaration puis déverrouillage : même proposition et même migration qu’à la création', () => {
    const settings = dir();
    const elsewhere = join(dir(), 'ailleurs.posvault');
    new AppVaultSecretStore(elsewhere).create(PW);
    const c = cipher();
    const legacy = legacyWith(settings, c, ENTRIES);
    c.on = false;
    const mgr = withoutKeyring(settings, legacy);
    expect(mgr.declare({ path: elsewhere }).legacyKeys).toBe(3); // visible dès la déclaration.
    mgr.unlock({ password: PW });
    expect(mgr.migrateSecrets().migratedKeys).toBe(3);
    expect(mgr.store.get('providers/openai')).toBe('sk-valeur-une');
    expect(legacy.keys()).toEqual([]);
  });

  it('verrous : sans coffre déclaré → VALIDATION ; verrouillé → vaultLocked ; fichier disparu → NOT_FOUND', () => {
    const settings = dir();
    const c = cipher();
    const legacy = legacyWith(settings, c, ENTRIES);
    c.on = false;
    // Sans coffre applicatif : refus guidant, le fichier n'est pas touché.
    const mgr = withoutKeyring(settings, legacy);
    expect(() => mgr.migrateSecrets()).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    mgr.create({ password: PW });
    mgr.lock();
    const locked = (() => {
      try {
        mgr.migrateSecrets();
      } catch (e) {
        return e;
      }
      return undefined;
    })();
    expect(isVaultLockedError(locked)).toBe(true);
    // Fichier du coffre disparu entre-temps : NOT_FOUND, rien n'est retiré du fichier historique.
    mgr.unlock({ password: PW });
    rmSync(mgr.status().vaultPath!);
    expect(() => mgr.migrateSecrets()).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));
    expect(legacy.keys()).toEqual(Object.keys(ENTRIES).sort());
  });

  it('journal : succès → security.vault.secrets_migrated ; partiel → …_partial — compteurs et clés masquées seulement', () => {
    const settings = dir();
    const c = cipher();
    const legacy = legacyWith(settings, c, ENTRIES);
    c.on = false;
    const mgr = withoutKeyring(settings, legacy);
    mgr.create({ password: PW });
    const events: { action: string; data?: Record<string, unknown> }[] = [];
    const handlers = createVaultHandlers(mgr, (action, data) => events.push({ action, ...(data ? { data } : {}) }));
    handlers['vault.migrateSecrets'](undefined);
    expect(events).toHaveLength(1);
    expect(events[0]!.action).toBe('security.vault.secrets_migrated');
    expect(events[0]!.data?.migratedKeys).toBe(3);
    // Jamais une valeur ni une clé complète dans la trace.
    const payload = JSON.stringify(events[0]!.data);
    for (const v of Object.values(ENTRIES)) expect(payload).not.toContain(v);
    for (const k of Object.keys(ENTRIES)) expect(payload).not.toContain(k);
  });

  it('journal : échec partiel → security.vault.secrets_migration_partial, clés en échec masquées', () => {
    const settings = dir();
    const c = cipher();
    const first = legacyWith(settings, c, ENTRIES);
    const bad = JSON.parse(readFileSync(first.file, 'utf8')).secrets['connectors/agenda'] as string;
    const flaky: SecretCipher = {
      available: () => false,
      encrypt: (p) => c.encrypt(p),
      decrypt: (b) => {
        if (b.toString('base64') === bad) throw new Error('clé du poste différente');
        return c.decrypt(b);
      },
    };
    const legacy = new FileSecretStore(join(settings, 'secrets.json'), flaky);
    const mgr = withoutKeyring(settings, legacy);
    mgr.create({ password: PW });
    const events: { action: string; data?: Record<string, unknown> }[] = [];
    const handlers = createVaultHandlers(mgr, (action, data) => events.push({ action, ...(data ? { data } : {}) }));
    expect(() => handlers['vault.migrateSecrets'](undefined)).toThrow(expect.objectContaining({ code: 'INTERNAL' }));
    expect(events).toHaveLength(1);
    expect(events[0]!.action).toBe('security.vault.secrets_migration_partial');
    expect(events[0]!.data?.migratedKeys).toBe(2);
    expect(events[0]!.data?.remainingKeys).toBe(1);
    const payload = JSON.stringify(events[0]!.data);
    expect(payload).not.toContain('jeton-agenda'); // ni valeur…
    expect(payload).not.toContain('connectors/agenda'); // …ni clé complète (masquée « connectors/ag*** »).
    expect(payload).toContain('connectors/ag***');
  });
});
