import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { createAppendWriter, PARTIAL_SUFFIX } from '../../src/backend/util/files';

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
  it('écrit morceau par morceau dans un fichier partiel, qui garde son nom à la fin ; taille et empreinte de ce qui a été reçu', async () => {
    const target = join(tmp(), 'audio', 'capture.webm');
    const w = await createAppendWriter(target, { failure: 'échec', maxBytes: 1000 });
    await w.append(new Uint8Array([1, 2, 3]));
    await w.append(new Uint8Array([4, 5]));
    expect(w.size).toBe(5);
    expect(readFileSync(`${target}${PARTIAL_SUFFIX}`)).toEqual(Buffer.from([1, 2, 3, 4, 5]));
    expect(existsSync(target)).toBe(false);
    const r = await w.finish();
    expect(r).toEqual({ size: 5, sha256: sha(new Uint8Array([1, 2, 3, 4, 5])) });
    expect(readFileSync(`${target}${PARTIAL_SUFFIX}`)).toEqual(Buffer.from([1, 2, 3, 4, 5]));
    expect(existsSync(target)).toBe(false);
    await expect(w.append(new Uint8Array([6]))).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('borne la taille sans écrire le morceau refusé ; refuse un partiel existant', async () => {
    const d = tmp();
    const target = join(d, 'a.webm');
    const w = await createAppendWriter(target, { failure: 'échec', maxBytes: 4 });
    await w.append(new Uint8Array([1, 2, 3]));
    await expect(w.append(new Uint8Array([4, 5]))).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(w.size).toBe(3);
    await expect(createAppendWriter(target, { failure: 'échec', maxBytes: 4 })).rejects.toMatchObject({ code: 'CONFLICT' });
    await w.finish();
    await expect(createAppendWriter(target, { failure: 'échec', maxBytes: 4 })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('en-tête écrit d’abord, morceaux transformés avant l’écriture ; taille et empreinte restent celles de ce qui a été reçu', async () => {
    const target = join(tmp(), 'c.webm');
    const w = await createAppendWriter(target, { failure: 'échec', maxBytes: 4, head: Buffer.from('tête'), seal: (chunk) => Buffer.concat([Buffer.from('<'), chunk, Buffer.from('>')]) });
    await w.append(Buffer.from('ab'));
    await w.append(Buffer.from('cd'));
    expect(w.size).toBe(4);
    expect(await w.finish()).toEqual({ size: 4, sha256: sha(Buffer.from('abcd')) });
    expect(readFileSync(`${target}${PARTIAL_SUFFIX}`, 'utf8')).toBe('tête<ab><cd>');
  });

  it('abandon : partiel retiré, ou conservé pour reprise', async () => {
    const d = tmp();
    const t1 = join(d, 'x.webm');
    const w1 = await createAppendWriter(t1, { failure: 'échec', maxBytes: 10 });
    await w1.append(new Uint8Array([9]));
    await w1.abort();
    expect(existsSync(`${t1}${PARTIAL_SUFFIX}`)).toBe(false);
    const t2 = join(d, 'y.webm');
    const w2 = await createAppendWriter(t2, { failure: 'échec', maxBytes: 10 });
    await w2.append(new Uint8Array([7, 8]));
    await w2.abort({ keepPartial: true });
    expect(readFileSync(`${t2}${PARTIAL_SUFFIX}`)).toEqual(Buffer.from([7, 8]));
  });

  it('écritures concurrentes sur le même écrivain : ordre conservé', async () => {
    const target = join(tmp(), 'z.webm');
    const w = await createAppendWriter(target, { failure: 'échec', maxBytes: 100 });
    await Promise.all([1, 2, 3, 4].map((n) => w.append(new Uint8Array([n]))));
    await w.finish();
    expect([...readFileSync(`${target}${PARTIAL_SUFFIX}`)]).toEqual([1, 2, 3, 4]);
  });
});
