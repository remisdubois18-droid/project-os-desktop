/**
 * Coffre à mots de passe du poste (pré-câblage du 2026-09-28, chantiers K, M, N) : jamais de secret en clair sur le disque,
 * refus explicite sans chiffrement, clés contrôlées, liste des clés sans les valeurs.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { FileSecretStore, MemorySecretStore, safeStorageCipher, scopedSecrets, type SecretCipher } from '../../src/backend/app/secrets';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
function dir(): string {
  const d = mkdtempSync(join(tmpdir(), 'pos-secrets-'));
  dirs.push(d);
  return d;
}

/** Chiffrement de test réversible (inversion des octets) : suffit à prouver que le fichier ne contient pas le clair. */
function cipher(available = true): SecretCipher & { on: boolean } {
  const c = {
    on: available,
    available: () => c.on,
    encrypt: (plain: string) => Buffer.from(Buffer.from(plain, 'utf8').map((b) => b ^ 0xa5)),
    decrypt: (enc: Buffer) => Buffer.from(enc.map((b) => b ^ 0xa5)).toString('utf8'),
  };
  return c;
}

describe('coffre des secrets du poste', () => {
  it('enregistre, relit, liste et retire ; le fichier ne contient jamais la valeur en clair', () => {
    const file = join(dir(), 'reglages', 'secrets.json');
    const store = new FileSecretStore(file, cipher());
    store.set('providers/openai', 'sk-valeur-secrete');
    store.set('connectors/agenda-equipe', 'mot de passe é');
    expect(store.get('providers/openai')).toBe('sk-valeur-secrete');
    expect(store.get('connectors/agenda-equipe')).toBe('mot de passe é');
    expect(store.keys()).toEqual(['connectors/agenda-equipe', 'providers/openai']);
    expect(store.keys('providers/')).toEqual(['providers/openai']);
    const raw = readFileSync(file, 'utf8');
    expect(raw).not.toContain('sk-valeur-secrete');
    expect(raw).not.toContain('mot de passe');
    expect(JSON.parse(raw).version).toBe(1);
    // Un autre coffre sur le même fichier relit les valeurs (persistance).
    expect(new FileSecretStore(file, cipher()).get('providers/openai')).toBe('sk-valeur-secrete');
    expect(store.delete('providers/openai')).toBe(true);
    expect(store.delete('providers/openai')).toBe(false);
    expect(store.get('providers/openai')).toBeNull();
  });

  it('sans chiffrement disponible : écriture refusée, rien écrit ; lecture refusée plutôt que de rendre un chiffré', () => {
    const file = join(dir(), 'secrets.json');
    const c = cipher(false);
    const store = new FileSecretStore(file, c);
    expect(store.available()).toBe(false);
    expect(() => store.set('providers/mistral', 'clé')).toThrow(/chiffrement des secrets n’est pas disponible/);
    expect(existsSync(file)).toBe(false);
    c.on = true;
    store.set('providers/mistral', 'clé');
    c.on = false;
    expect(() => store.get('providers/mistral')).toThrow(/pas disponible/);
    expect(store.keys()).toEqual(['providers/mistral']);
  });

  it('clé invalide refusée ; fichier illisible ou secret indéchiffrable : erreur explicite, rien de modifié', () => {
    const d = dir();
    const file = join(d, 'secrets.json');
    const store = new FileSecretStore(file, cipher());
    for (const bad of ['sans-module', '../providers/x', 'Providers/x', 'providers/', 'providers/a b']) {
      expect(() => store.set(bad, 'x')).toThrow(/Clé de secret invalide/);
    }
    writeFileSync(file, '{ pas du json');
    expect(() => store.set('providers/x', 'y')).toThrow(/illisible/);
    expect(readFileSync(file, 'utf8')).toBe('{ pas du json');
    writeFileSync(file, JSON.stringify({ version: 1, secrets: { 'providers/x': 'AAAA' } }));
    const other = new FileSecretStore(file, { available: () => true, encrypt: () => Buffer.alloc(0), decrypt: () => { throw new Error('clé du poste différente'); } });
    expect(() => other.get('providers/x')).toThrow(/ne peut pas être déchiffré sur ce poste/);
  });

  it('coffre en mémoire : même contrat, non persistant ; indisponible sur demande', () => {
    const m = new MemorySecretStore();
    m.set('access/sync', 'jeton');
    expect(m.get('access/sync')).toBe('jeton');
    expect(m.keys('access/')).toEqual(['access/sync']);
    const off = new MemorySecretStore(false);
    expect(() => off.set('access/sync', 'x')).toThrow(/pas disponible/);
  });

  it('coffre d’une version inconnue ou de forme inattendue : jamais lu comme vide, jamais réécrit', () => {
    const file = join(dir(), 'secrets.json');
    const store = new FileSecretStore(file, cipher());
    const cases = [
      JSON.stringify({ version: 2, secrets: { 'providers/x': 'AAAA' } }),
      JSON.stringify({ version: 1 }),
      JSON.stringify({ version: 1, secrets: ['providers/x'] }),
      JSON.stringify({ version: 1, secrets: { 'providers/x': 12 } }),
      JSON.stringify(null),
      '[]',
    ];
    for (const content of cases) {
      writeFileSync(file, content);
      expect(() => store.set('providers/y', 'z')).toThrow(/illisible ou d’une version inconnue/);
      expect(() => store.delete('providers/x')).toThrow(/illisible/);
      expect(() => store.keys()).toThrow(/illisible/);
      expect(readFileSync(file, 'utf8')).toBe(content);
    }
  });

  it('safeStorage : indisponible sans chiffrement, et sous Linux avec le repli « texte simple » ou un stockage inconnu', () => {
    const api = (enc: boolean, backend?: string) => ({
      isEncryptionAvailable: () => enc,
      encryptString: (p: string) => Buffer.from(p),
      decryptString: (b: Buffer) => b.toString(),
      ...(backend === undefined ? {} : { getSelectedStorageBackend: () => backend }),
    });
    expect(safeStorageCipher(api(false), 'win32').available()).toBe(false);
    expect(safeStorageCipher(api(true), 'win32').available()).toBe(true);
    expect(safeStorageCipher(api(true), 'darwin').available()).toBe(true);
    expect(safeStorageCipher(api(true, 'gnome_libsecret'), 'linux').available()).toBe(true);
    expect(safeStorageCipher(api(true, 'kwallet5'), 'linux').available()).toBe(true);
    expect(safeStorageCipher(api(true, 'basic_text'), 'linux').available()).toBe(false);
    expect(safeStorageCipher(api(true, 'unknown'), 'linux').available()).toBe(false);
    expect(safeStorageCipher(api(true), 'linux').available()).toBe(false);
    expect(safeStorageCipher(api(false, 'gnome_libsecret'), 'linux').available()).toBe(false);
    // Le repli « texte simple » refusé : aucun secret écrit.
    const file = join(dir(), 'secrets.json');
    const store = new FileSecretStore(file, safeStorageCipher(api(true, 'basic_text'), 'linux'));
    expect(() => store.set('providers/openai', 'sk')).toThrow(/pas disponible/);
    expect(existsSync(file)).toBe(false);
  });

  it('vue d’un module : ses seules clés ; lire, écrire ou retirer la clé d’un autre module est refusé (FORBIDDEN)', () => {
    const shared = new MemorySecretStore();
    shared.set('connectors/agenda', 'jeton-connecteur');
    const providers = scopedSecrets(shared, 'providers');
    providers.set('providers/openai', 'sk');
    expect(providers.get('providers/openai')).toBe('sk');
    expect(providers.keys()).toEqual(['providers/openai']);
    expect(providers.keys('open')).toEqual(['providers/openai']);
    for (const act of [
      () => providers.get('connectors/agenda'),
      () => providers.set('connectors/agenda', 'volé'),
      () => providers.delete('connectors/agenda'),
      () => providers.get('providers-bis/x'),
    ]) {
      expect(act).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    }
    expect(() => providers.get('providers/../connectors/agenda')).toThrow(/Clé de secret invalide/);
    expect(shared.get('connectors/agenda')).toBe('jeton-connecteur');
    expect(shared.keys()).toEqual(['connectors/agenda', 'providers/openai']);
  });
});
