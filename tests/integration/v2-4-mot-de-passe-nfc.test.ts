/**
 * V2-4 (D-12 d'AUD-5) : un mot de passe de sauvegarde accentué se saisit sous deux formes Unicode (« é » en un signe ou « e » + accent).
 * Les nouvelles sauvegardes retiennent la forme normalisée (NFC) : les deux saisies les rouvrent. Une sauvegarde déjà faite avec la
 * forme saisie d'origine (non normalisée) se rouvre encore avec elle.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { encryptPayload, PosencReader } from '../../src/backend/modules/backup/crypto';

const NFC = 'élève-mot-de-passe-très-long';
const NFD = NFC.normalize('NFD');
const DATA = Buffer.from('contenu de la sauvegarde');
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const write = (bytes: Buffer): string => {
  const d = mkdtempSync(join(tmpdir(), 'pos-nfc-'));
  dirs.push(d);
  const p = join(d, 'copie.posexport');
  writeFileSync(p, bytes);
  return p;
};
const read = async (path: string, password: string): Promise<string> => {
  const r = await PosencReader.open(path, { password });
  try {
    return r.readAt(0, r.size).toString('utf8');
  } finally {
    r.close();
  }
};
const readSync = (path: string, password: string): string => {
  const r = PosencReader.openSync(path, { password });
  try {
    return r.readAt(0, r.size).toString('utf8');
  } finally {
    r.close();
  }
};

describe('V2-4 : mot de passe normalisé (NFC)', () => {
  it('les deux formes sont bien différentes (précondition)', () => {
    expect(NFC).not.toBe(NFD);
    expect(NFC.normalize('NFC')).toBe(NFD.normalize('NFC'));
  });

  it('écrit avec la forme décomposée, relu avec la forme composée et réciproquement', async () => {
    const a = write(encryptPayload('export', NFD, DATA));
    expect(await read(a, NFC)).toBe('contenu de la sauvegarde');
    expect(await read(a, NFD)).toBe('contenu de la sauvegarde');
    expect(readSync(a, NFC)).toBe('contenu de la sauvegarde');
    const b = write(encryptPayload('export', NFC, DATA));
    expect(await read(b, NFD)).toBe('contenu de la sauvegarde');
    expect(readSync(b, NFD)).toBe('contenu de la sauvegarde');
  });

  it('une sauvegarde déjà faite avec la forme saisie d’origine, non normalisée, se rouvre encore avec elle (essai de la forme d’origine)', async () => {
    // Ancien comportement : matière de clé = saisie brute (reproduit par une clé nommée, jamais normalisée).
    const legacy = write(encryptPayload('export', NFD, DATA, 'cle-d-essai'));
    expect(await read(legacy, NFD)).toBe('contenu de la sauvegarde');
    expect(readSync(legacy, NFD)).toBe('contenu de la sauvegarde');
  });

  it('un mauvais mot de passe reste refusé, avec le même message', async () => {
    const a = write(encryptPayload('export', NFD, DATA));
    await expect(read(a, 'autre-mot-de-passe-très-long')).rejects.toMatchObject({ message: 'Mot de passe incorrect ou fichier modifié/endommagé.' });
    await expect(read(a, `${NFC}x`)).rejects.toMatchObject({ message: 'Mot de passe incorrect ou fichier modifié/endommagé.' });
  });
});
