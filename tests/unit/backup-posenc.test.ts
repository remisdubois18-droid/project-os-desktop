/**
 * Format chiffré POSENC (CH-85 / SEC-01) : aller-retour en flux, mauvais mot de passe, troncature,
 * corruption d'un bloc, en-tête falsifiée, paramètres KDF hors bornes, `keyId` et clé absente.
 * La trame est contrôlée au niveau octet : en-tête JSON en clair (ligne 1), blocs
 * `[uint32 LE longueur][chiffré + étiquette GCM]` authentifiés par en-tête, index et marqueur final.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import {
  DAMAGED_FILE_MESSAGE,
  POSENC_CHUNK_BYTES,
  POSENC_FORMAT,
  PosencReader,
  decryptPayload,
  encryptPayload,
  peekPosencHeader,
} from '../../src/backend/modules/backup/crypto';

const PW = 'mot-de-passe-de-test';
let dir = '';
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pos-posenc-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function write(name: string, data: Buffer): string {
  const p = join(dir, name);
  writeFileSync(p, data);
  return p;
}

/** Position du premier bloc chiffré (après l'en-tête + 4 octets de longueur). */
function bodyStart(buf: Buffer): { lineEnd: number; firstLen: number } {
  const lineEnd = buf.indexOf(0x0a);
  return { lineEnd, firstLen: buf.readUInt32LE(lineEnd + 1) };
}

describe('POSENC : trame et aller-retour', () => {
  it('allers-retours en flux sur plusieurs tailles', async () => {
    for (const size of [0, 1, 4096, POSENC_CHUNK_BYTES, POSENC_CHUNK_BYTES + 17, 2 * POSENC_CHUNK_BYTES + 1]) {
      const data = Buffer.alloc(size);
      for (let i = 0; i < size; i++) data[i] = (i * 31) & 0xff;
      const file = write(`t-${size}.bin`, encryptPayload('export', PW, data));
      const r = await decryptPayload(file, { password: PW });
      expect(r.plain.equals(data), `taille ${size}`).toBe(true);
      expect(r.header.kind).toBe('export');
    }
  });

  it('ligne 1 : en-tête JSON en clair déclarant format, KDF et chiffrement', () => {
    const file = write('h.bin', encryptPayload('posbackup', PW, Buffer.from('x')));
    const firstLine = readFileSync(file).subarray(0, readFileSync(file).indexOf(0x0a)).toString('utf8');
    const h = JSON.parse(firstLine);
    expect(h).toMatchObject({ format: POSENC_FORMAT, v: 1, kind: 'posbackup' });
    // Décision 4C du propriétaire (2026-10-15) : N = 2^17 pour tout fichier écrit désormais.
    expect(h.kdf).toMatchObject({ algo: 'scrypt', N: 131072, r: 8, p: 1 });
    expect(h.cipher).toMatchObject({ algo: 'aes-256-gcm', chunkBytes: POSENC_CHUNK_BYTES });
    expect(h.documentation).toContain('project-os/encrypted');
    expect(peekPosencHeader(file)?.kind).toBe('posbackup');
  });

  it('rétrocompatibilité (décision 4C) : un fichier écrit avant le 2026-10-15 (N = 2^15) reste lisible, synchrone et asynchrone', async () => {
    // Jeu d'essai produit par le code d'avant le changement (contenu fictif), versionné tel quel.
    const legacy = join(__dirname, '..', 'fixtures', 'posenc', 'ancien-n15.posbackup');
    expect(peekPosencHeader(legacy)?.kdf).toMatchObject({ N: 32768, r: 8, p: 1 });
    const { plain } = await decryptPayload(legacy, { password: 'mot-de-passe-ancien-format' });
    expect(plain.toString('utf8')).toBe('Contenu fictif écrit avec N = 2^15 (format d’avant le 2026-10-15).');
    const reader = PosencReader.openSync(legacy, { password: 'mot-de-passe-ancien-format' });
    try {
      expect(reader.size).toBe(plain.length);
    } finally {
      reader.close();
    }
  });

  it('lecture positionnelle : octets au milieu des blocs', async () => {
    const data = Buffer.alloc(POSENC_CHUNK_BYTES + 1000);
    for (let i = 0; i < data.length; i++) data[i] = i & 0xff;
    const file = write('p.bin', encryptPayload('posbackup', PW, data));
    const reader = await PosencReader.open(file, { password: PW });
    try {
      expect(reader.size).toBe(data.length);
      const slice = reader.readAt(POSENC_CHUNK_BYTES - 10, 500);
      expect(slice.equals(data.subarray(POSENC_CHUNK_BYTES - 10, POSENC_CHUNK_BYTES + 490))).toBe(true);
      expect(reader.readAt(0, 4).equals(data.subarray(0, 4))).toBe(true);
      // Lectures à cheval sur plusieurs blocs.
      const whole = reader.readAt(POSENC_CHUNK_BYTES - 100, 1100);
      expect(whole.equals(data.subarray(POSENC_CHUNK_BYTES - 100))).toBe(true);
    } finally {
      reader.close();
    }
  });

  it('keyId : la clé d’espace est résolue par le coffre, pas le mot de passe', async () => {
    const key = 'cle-d-espace-tiree-au-sort';
    const file = write('auto.bin', encryptPayload('posbackup', key, Buffer.from('données'), 'auto-abc'));
    const head = peekPosencHeader(file)!;
    expect(head.keyId).toBe('auto-abc');
    // Sans mot de passe ni clé résolue : « clé absente », pas « mot de passe requis ».
    await expect(PosencReader.open(file, { resolveKey: () => null })).rejects.toMatchObject({ code: 'VALIDATION', details: { keyMissing: true } });
    // Clé résolue : lecture.
    const r = await decryptPayload(file, { resolveKey: (id) => (id === 'auto-abc' ? key : null) });
    expect(r.plain.toString()).toBe('données');
  });
});

describe('POSENC : erreurs normalisées', () => {
  it('mauvais mot de passe : un seul message, jamais l’erreur brute', async () => {
    const file = write('w.bin', encryptPayload('export', PW, Buffer.alloc(100)));
    let caught: unknown;
    try {
      await PosencReader.open(file, { password: 'mauvais-mot-de-passe' });
    } catch (e) {
      caught = e;
    }
    // La dérivation réussit : l'échec survient à la première lecture authentifiée.
    if (caught === undefined) {
      const reader = await PosencReader.open(file, { password: 'mauvais-mot-de-passe' });
      try {
        reader.readAt(0, 10);
      } catch (e) {
        caught = e;
      } finally {
        reader.close();
      }
    }
    expect(PosError.is(caught)).toBe(true);
    expect((caught as PosError).code).toBe('VALIDATION');
    expect((caught as PosError).message).toBe('Mot de passe incorrect ou fichier modifié/endommagé.');
  });

  it('aucun mot de passe : « mot de passe requis » signalé pour l’interface', async () => {
    const file = write('np.bin', encryptPayload('export', PW, Buffer.alloc(10)));
    await expect(PosencReader.open(file)).rejects.toMatchObject({ code: 'VALIDATION', details: { passwordRequired: true } });
  });

  it('troncature : rejetée', async () => {
    const buf = encryptPayload('export', PW, Buffer.alloc(POSENC_CHUNK_BYTES + 10));
    const file = write('tr.bin', buf.subarray(0, buf.length - 50));
    await expect(PosencReader.open(file, { password: PW })).rejects.toMatchObject({ code: 'VALIDATION', message: DAMAGED_FILE_MESSAGE });
    // La trame se contrôle sans la clé : même message avec un mot de passe faux.
    await expect(PosencReader.open(file, { password: 'un-autre-mot-de-passe' })).rejects.toMatchObject({ message: DAMAGED_FILE_MESSAGE });
  });

  it('FSE-04 : premier bloc altéré, le suivant s’ouvre : fichier abîmé, mot de passe hors de cause', async () => {
    const buf = encryptPayload('export', PW, Buffer.alloc(POSENC_CHUNK_BYTES + 10, 0x42));
    const { lineEnd, firstLen } = bodyStart(buf);
    const corrupt = Buffer.from(buf);
    corrupt[lineEnd + 1 + 4 + firstLen - 20]! ^= 0xff;
    const file = write('c.bin', corrupt);
    const reader = await PosencReader.open(file, { password: PW });
    try {
      expect(() => reader.readAt(0, 100)).toThrowError(DAMAGED_FILE_MESSAGE);
    } finally {
      reader.close();
    }
  });

  it('FSE-04 : dernier bloc altéré ou fichier coupé entre deux blocs : fichier abîmé ; mauvais mot de passe : message d’avant', async () => {
    const buf = encryptPayload('export', PW, Buffer.alloc(POSENC_CHUNK_BYTES + 10, 0x42));
    const { lineEnd, firstLen } = bodyStart(buf);
    const last = Buffer.from(buf);
    last[last.length - 1]! ^= 0x01;
    const cut = buf.subarray(0, lineEnd + 1 + 4 + firstLen);
    for (const [name, bytes] of [['dernier.bin', last], ['coupe.bin', cut]] as const) {
      const file = write(name, bytes);
      const reader = await PosencReader.open(file, { password: PW });
      try {
        expect(() => reader.readAt(0, reader.size), name).toThrowError(DAMAGED_FILE_MESSAGE);
      } finally {
        reader.close();
      }
      const wrong = await PosencReader.open(file, { password: 'un-autre-mot-de-passe' });
      try {
        expect(() => wrong.readAt(0, wrong.size), name).toThrowError(/Mot de passe incorrect ou fichier modifié/);
      } finally {
        wrong.close();
      }
    }
  });

  it('FSE-04 : mot de passe accentué saisi en deux signes, premier bloc abîmé : le fichier est en cause, pas la saisie', async () => {
    const nfc = 'clé-d’été-très-longue'.normalize('NFC');
    const buf = encryptPayload('export', nfc, Buffer.alloc(POSENC_CHUNK_BYTES + 10, 0x42));
    const { lineEnd } = bodyStart(buf);
    const bytes = Buffer.from(buf);
    bytes[lineEnd + 1 + 4 + 20]! ^= 0xff;
    const file = write('nfd.bin', bytes);
    for (const reader of [await PosencReader.open(file, { password: nfc.normalize('NFD') }), PosencReader.openSync(file, { password: nfc.normalize('NFD') })]) {
      try {
        expect(() => reader.readAt(0, 10)).toThrowError(DAMAGED_FILE_MESSAGE);
      } finally {
        reader.close();
      }
    }
  });

  it('corruption de l’étiquette du dernier bloc : indiscernable', async () => {
    const buf = encryptPayload('export', PW, Buffer.alloc(100));
    const corrupt = Buffer.from(buf);
    corrupt[corrupt.length - 1]! ^= 0x01;
    const file = write('ct.bin', corrupt);
    const reader = await PosencReader.open(file, { password: PW });
    try {
      expect(() => reader.readAt(0, 50)).toThrowError(/Mot de passe incorrect ou fichier modifié/);
    } finally {
      reader.close();
    }
  });

  it('en-tête falsifiée : rejetée proprement (VALIDATION)', async () => {
    const buf = encryptPayload('export', PW, Buffer.alloc(50));
    const head = JSON.parse(buf.subarray(0, buf.indexOf(0x0a)).toString('utf8')) as Record<string, unknown>;
    // Une en-tête réécrite change l'AAD : le corps ne s'authentifie plus — ou le format est refusé.
    head.kind = 'audit-csv';
    const fake = Buffer.concat([Buffer.from(`${JSON.stringify(head)}\n`), buf.subarray(buf.indexOf(0x0a) + 1)]);
    const file = write('f.bin', fake);
    const reader = await PosencReader.open(file, { password: PW });
    try {
      expect(() => reader.readAt(0, 10)).toThrowError(/Mot de passe incorrect ou fichier modifié/);
    } finally {
      reader.close();
    }
  });

  it.each<[string, (h: Record<string, never>) => void]>([
    ['N trop grand', (h) => ((h as never as { kdf: { N: number } }).kdf.N = 2 ** 21)],
    ['N non puissance de deux', (h) => ((h as never as { kdf: { N: number } }).kdf.N = 30000)],
    ['r hors borne', (h) => ((h as never as { kdf: { r: number } }).kdf.r = 9)],
    ['p hors borne', (h) => ((h as never as { kdf: { p: number } }).kdf.p = 9)],
    ['sel trop court', (h) => ((h as never as { kdf: { salt: string } }).kdf.salt = Buffer.alloc(8).toString('base64'))],
    ['sel trop long', (h) => ((h as never as { kdf: { salt: string } }).kdf.salt = Buffer.alloc(100).toString('base64'))],
    ['bloc trop grand', (h) => ((h as never as { cipher: { chunkBytes: number } }).cipher.chunkBytes = 128 * 1024 * 1024)],
    ['préfixe de nonce court', (h) => ((h as never as { cipher: { noncePrefix: string } }).cipher.noncePrefix = 'AA==')],
    ['version inconnue', (h) => ((h as never as { v: number }).v = 2)],
    ['algorithme KDF inconnu', (h) => ((h as never as { kdf: { algo: string } }).kdf.algo = 'pbkdf2')],
    ['algorithme de chiffrement inconnu', (h) => ((h as never as { cipher: { algo: string } }).cipher.algo = 'aes-128-gcm')],
    ['genre inconnu', (h) => ((h as never as { kind: string }).kind = 'autre')],
    ['keyId hostile', (h) => ((h as never as { keyId: string }).keyId = '../traverse')],
  ])('paramètre KDF/chiffrement hostile : %s → VALIDATION', async (_label, mutate) => {
    const buf = encryptPayload('export', PW, Buffer.alloc(10));
    const head = JSON.parse(buf.subarray(0, buf.indexOf(0x0a)).toString('utf8')) as Record<string, never>;
    mutate(head);
    const file = write('k.bin', Buffer.concat([Buffer.from(`${JSON.stringify(head)}\n`), buf.subarray(buf.indexOf(0x0a) + 1)]));
    await expect(PosencReader.open(file, { password: PW })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('un fichier qui n’est pas POSENC n’est pas reconnu', () => {
    const file = write('zip.bin', Buffer.concat([Buffer.from('PK\x03\x04'), Buffer.alloc(100)]));
    expect(peekPosencHeader(file)).toBeNull();
  });

  it('bloc intermédiaire incomplet : rejeté', async () => {
    // Le premier bloc est annoncé court (4 octets en clair) alors qu'il n'est pas le dernier : hors trame.
    const buf = encryptPayload('export', PW, Buffer.alloc(POSENC_CHUNK_BYTES + 10));
    const { lineEnd } = bodyStart(buf);
    const fake = Buffer.from(buf);
    fake.writeUInt32LE(20, lineEnd + 1);
    const file = write('mid.bin', fake.subarray(0, fake.length - (POSENC_CHUNK_BYTES - 4)));
    await expect(PosencReader.open(file, { password: PW })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
