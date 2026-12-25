/**
 * D-500 (chantier `magasin-chiffre`) : format d'un contenu chiffré, clé, et table « à qui sert chaque contenu ».
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { sealStored, sourceBytes, STORED_BLOCK_BYTES, storedName, StoredReader } from '../../src/backend/content-store/sealed-content';
import { CONTENTS_KEY_BYTES, CONTENTS_KEY_META, contentsKeyOf, drawContentsKey, type ContentsKey } from '../../src/backend/workspace/contents-key';
import { isSecretRow } from '../../src/backend/workspace/recovery-file';
import { citationTriggers, contentUse, knownContents } from '../../src/backend/workspace/stored-contents';

const drawn = (): ContentsKey => ({ keyId: randomUUID(), key: randomBytes(CONTENTS_KEY_BYTES) });
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
let dir: string;
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), 'magasin-'))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function seal(key: ContentsKey, content: Buffer, name: string, told = { sha256: sha(content), size: content.length }): string {
  const clear = join(dir, `${name}.clair`);
  writeFileSync(clear, content);
  const fd = openSync(clear, 'r');
  try {
    const path = join(dir, name);
    writeFileSync(path, Buffer.concat([...sealStored(key, told, sourceBytes(fd))]));
    return path;
  } finally {
    closeSync(fd);
    rmSync(clear);
  }
}
function read(key: ContentsKey, path: string, sha256: string): Buffer {
  const r = StoredReader.open(key, path, sha256);
  try {
    return Buffer.concat([...r.blocks()]);
  } finally {
    r.close();
  }
}
const reason = (f: () => unknown): unknown => {
  try {
    f();
  } catch (e) {
    return (e as { details?: { reason?: string } }).details?.reason ?? String(e);
  }
  return 'rendu';
};

describe('contenu chiffré', () => {
  it.each([0, 1, STORED_BLOCK_BYTES - 1, STORED_BLOCK_BYTES, STORED_BLOCK_BYTES + 1, 2 * STORED_BLOCK_BYTES + 77])('rend %i octets, entiers et par parties', (size) => {
    const key = drawn();
    const content = randomBytes(size);
    const path = seal(key, content, 'a');
    expect(read(key, path, sha(content)).equals(content)).toBe(true);
    const r = StoredReader.open(key, path, sha(content));
    expect(r.size).toBe(size);
    for (const [at, n] of [[0, Math.min(10, size)], [Math.max(0, size - 5), Math.min(5, size)], [Math.max(0, Math.min(size, STORED_BLOCK_BYTES) - 3), Math.min(6, Math.max(0, size - STORED_BLOCK_BYTES + 3), size)]] as const) {
      const into = Buffer.alloc(n);
      r.readInto(into, at);
      expect(into.equals(content.subarray(at, at + n))).toBe(true);
    }
    expect(() => r.readInto(Buffer.alloc(1), size)).toThrow(RangeError);
    r.close();
  });

  it('ne laisse voir ni texte, ni empreinte, et donne un nom propre à chaque Espace de travail', () => {
    const key = drawn();
    const content = Buffer.from('Phrase confidentielle du compte rendu. '.repeat(200));
    const bytes = readFileSync(seal(key, content, 'a')).toString('latin1');
    for (const known of ['Phrase', 'confidentielle', sha(content), Buffer.from(sha(content), 'hex').toString('latin1'), Buffer.from(sha(content), 'hex').toString('base64')]) expect(bytes).not.toContain(known);
    expect(storedName(key, sha(content))).toBe(storedName(key, sha(content)));
    expect(storedName(key, sha(content))).not.toBe(sha(content));
    expect(storedName(drawn(), sha(content))).not.toBe(storedName(key, sha(content)));
    // Deux fois le même contenu : jamais deux fois les mêmes octets chiffrés.
    expect(readFileSync(seal(key, content, 'b')).equals(readFileSync(join(dir, 'a')))).toBe(false);
  });

  it('refuse un fichier abîmé, coupé, allongé, échangé ou venu d’un autre Espace de travail', () => {
    const key = drawn();
    const content = randomBytes(2 * STORED_BLOCK_BYTES + 50);
    const other = randomBytes(2 * STORED_BLOCK_BYTES + 50);
    const path = seal(key, content, 'a');
    const good = readFileSync(path);
    const otherBytes = readFileSync(seal(key, other, 'b'));
    const refused = (bytes: Buffer, k = key) => {
      writeFileSync(path, bytes);
      return reason(() => read(k, path, sha(content)));
    };
    const line = good.indexOf(10) + 1;
    const step = STORED_BLOCK_BYTES + 16;
    for (const at of [line, line + step + 9, good.length - 1]) {
      const bad = Buffer.from(good);
      bad[at]! ^= 1;
      expect(refused(bad)).toBe('altered');
    }
    expect(refused(good.subarray(0, good.length - 1))).toBe('altered');
    expect(refused(good.subarray(0, line + step))).toBe('altered');
    expect(refused(Buffer.concat([good, Buffer.from([0])]))).toBe('altered');
    expect(refused(Buffer.alloc(0))).toBe('altered');
    // Deux blocs intervertis.
    expect(refused(Buffer.concat([good.subarray(0, line), good.subarray(line + step, line + 2 * step), good.subarray(line, line + step), good.subarray(line + 2 * step)]))).toBe('altered');
    expect(refused(otherBytes)).toBe('altered');
    // Autre contenu, en-tête de celui-ci ; puis en-tête réécrit pour porter le nom attendu.
    expect(refused(Buffer.concat([good.subarray(0, line), otherBytes.subarray(otherBytes.indexOf(10) + 1)]))).toBe('altered');
    const head = JSON.parse(otherBytes.subarray(0, otherBytes.indexOf(10)).toString()) as object;
    expect(refused(Buffer.concat([Buffer.from(`${JSON.stringify({ ...head, name: storedName(key, sha(content)) })}\n`), otherBytes.subarray(otherBytes.indexOf(10) + 1)]))).toBe('altered');
    expect(refused(good, drawn())).toBe('otherKey');
    expect(refused(good, { ...drawn(), keyId: key.keyId })).toBe('altered');
    const mine = JSON.parse(good.subarray(0, line - 1).toString()) as object;
    expect(refused(Buffer.concat([Buffer.from(`${JSON.stringify({ ...mine, formatVersion: 2, neuf: true })}\n`), good.subarray(line)]))).toBe('tooNew');
    expect(refused(good)).toBe('rendu');
    rmSync(path);
    expect(reason(() => read(key, path, sha(content)))).toBe('missing');
  });

  it.skipIf(process.platform === 'win32')('ne suit pas un lien', () => {
    const key = drawn();
    const content = randomBytes(100);
    const path = seal(key, content, 'a');
    symlinkSync(path, join(dir, 'lien'));
    expect(reason(() => read(key, join(dir, 'lien'), sha(content)))).toBe('altered');
  });

  it('refuse à l’écriture un fichier qui n’a plus l’empreinte ou la taille relevée', () => {
    const key = drawn();
    const content = randomBytes(300);
    expect(() => seal(key, content, 'a', { sha256: sha(randomBytes(3)), size: 300 })).toThrow(/a changé pendant sa copie/);
    expect(() => seal(key, content, 'b', { sha256: sha(content), size: 301 })).toThrow(/a changé pendant sa copie/);
  });
});

describe('clé et table des contenus', () => {
  const base = () => {
    const db = new SqliteDb(':memory:');
    db.exec(`CREATE TABLE workspace_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE stored_contents (sha256 TEXT NOT NULL, use TEXT NOT NULL, owner_id TEXT NOT NULL, size INTEGER NOT NULL, PRIMARY KEY (sha256, use, owner_id));
      CREATE TABLE pieces (id TEXT PRIMARY KEY, sha256 TEXT NOT NULL, size INTEGER NOT NULL);
      CREATE TABLE traces (id TEXT PRIMARY KEY, file_sha256 TEXT);`);
    return db;
  };

  it('garde une seule clé, tenue hors des exports, et ne la remplace jamais en silence', () => {
    const db = base();
    expect(() => contentsKeyOf(db)).toThrow(/clé des fichiers gardés/);
    drawContentsKey(db);
    expect(contentsKeyOf(db)).toEqual(contentsKeyOf(db));
    expect(contentsKeyOf(db)!.key).toHaveLength(CONTENTS_KEY_BYTES);
    expect(() => drawContentsKey(db)).toThrow();
    expect(isSecretRow('workspace_meta', { key: CONTENTS_KEY_META })).toBe(true);
    db.close();
  });

  it('suit chaque ajout, changement et retrait, lignes déjà là comprises', () => {
    const db = base();
    const [a, b] = [sha(Buffer.from('a')), sha(Buffer.from('b'))];
    db.run('INSERT INTO pieces VALUES (?, ?, 1)', 'ancienne', a);
    db.exec(citationTriggers('pieces', 'piece'));
    db.run('INSERT INTO pieces VALUES (?, ?, 1)', 'neuve', a);
    expect(contentUse(db, a)).toBe('cited');
    db.run('DELETE FROM pieces WHERE id = ?', 'ancienne');
    expect(contentUse(db, a)).toBe('cited');
    db.run('UPDATE pieces SET sha256 = ? WHERE id = ?', b, 'neuve');
    expect([contentUse(db, a), contentUse(db, b)]).toEqual(['free', 'cited']);
    db.run('DELETE FROM pieces');
    expect(contentUse(db, b)).toBe('free');
    db.close();
  });

  it('en cas de désaccord avec une autre colonne, ne dit jamais le contenu libre', () => {
    const db = base();
    const a = sha(Buffer.from('a'));
    db.run('INSERT INTO traces VALUES (?, ?)', 't', a);
    expect(contentUse(db, a)).toBe('disputed');
    db.close();
  });

  it('les empreintes du Journal ne sont pas des contenus ; toute autre colonne d’empreinte en reste un (D-619)', () => {
    const db = base();
    const [ligne, a] = [sha(Buffer.from('ligne')), sha(Buffer.from('a'))];
    db.exec('CREATE TABLE event_chain (seq INTEGER PRIMARY KEY, row_sha256 TEXT, chain_sha256 TEXT)');
    db.run('INSERT INTO event_chain VALUES (1, ?, ?)', ligne, ligne);
    db.run('INSERT INTO traces VALUES (?, ?)', 't', a);
    expect([...knownContents(db).disputed]).toEqual([a]);
    expect([contentUse(db, ligne), contentUse(db, a)]).toEqual(['free', 'disputed']);
    db.close();
  });
});
