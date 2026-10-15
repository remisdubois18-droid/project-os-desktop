/**
 * Relecture de contrôle d'un fichier POSENC qu'on vient d'écrire (décision 4C, scrypt N = 2^17 : ~1 s par dérivation
 * synchrone sous Electron) : la clé dérivée par l'écriture est réutilisée, sans seconde dérivation. Les blocs restent
 * authentifiés par cette clé : un fichier altéré ou une clé fausse échouent comme avec un mot de passe.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PosencEncryptor, PosencReader } from '../../src/backend/modules/backup/crypto';

const derivations = vi.hoisted(() => ({ count: 0 }));
vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:crypto')>();
  return {
    ...actual,
    scryptSync: ((...args: Parameters<typeof actual.scryptSync>) => {
      derivations.count++;
      return actual.scryptSync(...args);
    }) as typeof actual.scryptSync,
  };
});

const PW = 'mot-de-passe-de-test';
let dir = '';
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pos-posenc-cle-'));
  derivations.count = 0;
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function write(name: string, text: string): { path: string; enc: PosencEncryptor } {
  const enc = new PosencEncryptor({ kind: 'posbackup', password: PW });
  const path = join(dir, name);
  writeFileSync(path, Buffer.concat([enc.headerLine, enc.update(Buffer.from(text, 'utf8')), enc.final()]));
  return { path, enc };
}

describe('clé dérivée réutilisée pour la relecture de contrôle', () => {
  it('relecture avec la clé de l’écriture : même contenu, une seule dérivation au total', () => {
    const { path, enc } = write('a.posbackup', 'contenu fictif de la sauvegarde');
    expect(derivations.count).toBe(1); // l'écriture
    const reader = PosencReader.openSync(path, { derivedKey: enc.derivedKey() });
    try {
      expect(reader.readAt(0, reader.size).toString('utf8')).toBe('contenu fictif de la sauvegarde');
    } finally {
      reader.close();
    }
    expect(derivations.count).toBe(1); // aucune dérivation de plus
    // Le mot de passe, lui, dérive (témoin : le décompte compte bien).
    PosencReader.openSync(path, { password: PW }).close();
    expect(derivations.count).toBe(2);
  });

  it('clé fausse ou fichier altéré : la lecture échoue comme avec un mauvais mot de passe', () => {
    const { path, enc } = write('b.posbackup', 'contenu fictif');
    const wrong = write('autre.posbackup', 'autre').enc.derivedKey();
    const reader = PosencReader.openSync(path, { derivedKey: wrong });
    try {
      expect(() => reader.readAt(0, reader.size)).toThrow(/Mot de passe incorrect ou fichier modifié/);
    } finally {
      reader.close();
    }
    const bytes = readFileSync(path);
    bytes.writeUInt8(bytes.readUInt8(bytes.length - 1) ^ 1, bytes.length - 1);
    writeFileSync(path, bytes);
    const tampered = PosencReader.openSync(path, { derivedKey: enc.derivedKey() });
    try {
      expect(() => tampered.readAt(0, tampered.size)).toThrow(/Mot de passe incorrect ou fichier modifié/);
    } finally {
      tampered.close();
    }
  });

  it('clé de longueur invalide : refusée avant toute lecture', () => {
    const { path } = write('c.posbackup', 'x');
    expect(() => PosencReader.openSync(path, { derivedKey: Buffer.alloc(16) })).toThrow(/Clé de relecture invalide/);
  });
});
