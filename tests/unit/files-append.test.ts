import { mkdtempSync, readFileSync, existsSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { createAppendWriter, PARTIAL_SUFFIX, publishPartialFile } from '../../src/backend/util/files';

const dirs: string[] = [];
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'pos-append-'));
  dirs.push(d);
  return d;
};
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

describe('écriture en flux d’un nouveau fichier (P3-3)', () => {
  it('écrit morceau par morceau dans un fichier partiel, puis publie sans remplacer, avec taille et empreinte', async () => {
    const target = join(tmp(), 'audio', 'capture.webm');
    const w = await createAppendWriter(target, { failure: 'échec', maxBytes: 1000 });
    await w.append(new Uint8Array([1, 2, 3]));
    await w.append(new Uint8Array([4, 5]));
    expect(w.size).toBe(5);
    expect(readFileSync(`${target}${PARTIAL_SUFFIX}`)).toEqual(Buffer.from([1, 2, 3, 4, 5]));
    expect(existsSync(target)).toBe(false);
    const r = await w.finish();
    expect(r).toEqual({ size: 5, sha256: sha(new Uint8Array([1, 2, 3, 4, 5])) });
    expect(readFileSync(target)).toEqual(Buffer.from([1, 2, 3, 4, 5]));
    expect(existsSync(`${target}${PARTIAL_SUFFIX}`)).toBe(false);
    await expect(w.append(new Uint8Array([6]))).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('borne la taille sans écrire le morceau refusé ; refuse une cible ou un partiel existants', async () => {
    const d = tmp();
    const target = join(d, 'a.webm');
    const w = await createAppendWriter(target, { failure: 'échec', maxBytes: 4 });
    await w.append(new Uint8Array([1, 2, 3]));
    await expect(w.append(new Uint8Array([4, 5]))).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(w.size).toBe(3);
    await expect(createAppendWriter(target, { failure: 'échec', maxBytes: 4 })).rejects.toMatchObject({ code: 'CONFLICT' });
    await w.finish();
    await expect(createAppendWriter(target, { failure: 'échec', maxBytes: 4 })).rejects.toMatchObject({ code: 'CONFLICT' });
    const other = join(d, 'b.webm');
    writeFileSync(other, 'x');
    await expect(createAppendWriter(other, { failure: 'échec', maxBytes: 4 })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('abandon : partiel retiré, ou conservé pour reprise puis publié par publishPartialFile', async () => {
    const d = tmp();
    const t1 = join(d, 'x.webm');
    const w1 = await createAppendWriter(t1, { failure: 'échec', maxBytes: 10 });
    await w1.append(new Uint8Array([9]));
    await w1.abort();
    expect(existsSync(`${t1}${PARTIAL_SUFFIX}`)).toBe(false);
    await expect(publishPartialFile(t1, { failure: 'échec' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const t2 = join(d, 'y.webm');
    const w2 = await createAppendWriter(t2, { failure: 'échec', maxBytes: 10 });
    await w2.append(new Uint8Array([7, 8]));
    await w2.abort({ keepPartial: true });
    expect(await publishPartialFile(t2, { failure: 'échec' })).toEqual({ size: 2, sha256: sha(new Uint8Array([7, 8])) });
    expect(readFileSync(t2)).toEqual(Buffer.from([7, 8]));
  });

  it('écritures concurrentes sur le même écrivain : ordre conservé', async () => {
    const target = join(tmp(), 'z.webm');
    const w = await createAppendWriter(target, { failure: 'échec', maxBytes: 100 });
    await Promise.all([1, 2, 3, 4].map((n) => w.append(new Uint8Array([n]))));
    await w.finish();
    expect([...readFileSync(target)]).toEqual([1, 2, 3, 4]);
  });
});
