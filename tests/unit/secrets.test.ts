/**
 * Coffre des secrets du poste (pré-câblage du 2026-09-28, chantiers K, M, N) : jamais de secret en clair sur le disque,
 * refus explicite sans chiffrement, clés contrôlées, liste des clés sans les valeurs.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { FileSecretStore, MemorySecretStore, type SecretCipher } from '../../src/backend/app/secrets';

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
});
