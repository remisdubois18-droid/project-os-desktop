/**
 * RGL-06 (audit du 30/12/2026) : `scripts/check-installer.mjs` ouvre le programme d'installation et refuse tout module absent
 * de la liste des composants livrés, y compris dans le désinstallateur. Installateurs fabriqués ici octet par octet ; celui
 * d'electron-builder est relu par `installateur-sans-libreoffice.test.ts`.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { inspectInstaller, installerPrograms } from '../../scripts/check-installer.mjs';

const scratch = mkdtempSync(join(tmpdir(), 'rgl06-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const u32 = (n: number) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n >>> 0);
  return b;
};
/** Module factice : « MZ » puis un texte. */
const program = (name: string) => Buffer.from(`MZ module ${name}`);
const block = (content: Buffer, packed = true) => {
  const body = packed ? deflateRawSync(content) : content;
  return Buffer.concat([u32(packed ? body.length + 0x80000000 : body.length), body]);
};
/** Programme NSIS : exécutable, en-tête (réglages, marque, tailles), blocs, somme de contrôle (sauf réglage 4). */
function nsis(contents: Buffer[], { flags = 0, header = Buffer.from('en-tête') as Buffer, signature = '' } = {}) {
  const blocks = Buffer.concat([block(header), ...contents.map((c, i) => block(c, i % 2 === 0))]);
  const head = Buffer.concat([u32(flags), Buffer.from([0xef, 0xbe, 0xad, 0xde]), Buffer.from('NullsoftInst', 'latin1'), u32(header.length)]);
  const crc = flags & 4 ? Buffer.alloc(0) : u32(0);
  return Buffer.concat([Buffer.from('MZ programme NSIS '), head, u32(head.length + 4 + blocks.length + crc.length), blocks, crc, Buffer.from(signature)]);
}
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const A = program('a');
const B = program('b');
const declared = [
  { file: 'a.dll', sha256: sha(A) },
  { file: 'b.dll', sha256: sha(B) },
];
const picture = Buffer.from('BM image');

describe('intérieur de l’installateur Windows', () => {
  it('modules déclarés, dans l’installateur et dans le désinstallateur : accepté (signé ou non, avec ou sans somme de contrôle)', () => {
    for (const over of [{}, { flags: 4 }, { signature: 'signature ajoutée après la fin' }]) {
      const exe = nsis([picture, A, nsis([B, picture], over), A], over);
      expect(inspectInstaller(exe, declared), JSON.stringify(over)).toEqual([]);
      expect(installerPrograms(exe).map((p) => p.nested)).toEqual([false, true, false, false]);
    }
  });

  it('module non déclaré, même caché dans le désinstallateur : refusé, une seule fois, avec son empreinte', () => {
    const intrus = program('inconnu');
    expect(inspectInstaller(nsis([A, B, nsis([A, intrus]), intrus]), declared)).toEqual([expect.stringContaining(`programme non déclaré (${intrus.length} octets, sha256 ${sha(intrus)})`)]);
  });

  it('module déclaré absent (retiré ou remplacé par une autre version) : refusé', () => {
    expect(inspectInstaller(nsis([A]), declared)).toEqual([expect.stringContaining('b.dll déclaré mais absent')]);
  });

  it('fichier que le contrôle ne sait pas lire : refusé, jamais accepté', () => {
    const exe = nsis([A, B]);
    const at = exe.indexOf('NullsoftInst');
    const otherHeader = Buffer.from(exe);
    otherHeader.writeUInt32LE(9999, at + 12);
    const longBlock = Buffer.from(exe);
    longBlock.writeUInt32LE(0x7fffffff, at + 20);
    for (const [bytes, cause] of [
      [Buffer.from('MZ autre programme'), 'ce n’est pas un programme d’installation NSIS'],
      [Buffer.alloc(0), 'ce n’est pas un programme d’installation NSIS'],
      [exe.subarray(0, exe.length - 5), 'fichier incomplet'],
      [otherHeader, 'compression inconnue'],
      [longBlock, 'suite de blocs illisible'],
      [nsis([A, B, nsis([nsis([nsis([A])])])]), 'emboîtés trop profondément'],
    ] as const) expect(inspectInstaller(bytes, declared), cause).toEqual([expect.stringContaining(cause)]);
  });

  it('commande : sortie 1 et raison affichée pour un installateur refusé, un fichier absent ou aucun fichier', () => {
    const script = resolve('scripts/check-installer.mjs');
    const file = join(scratch, 'essai.exe');
    writeFileSync(file, nsis([A]));
    const run = (...args: string[]) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
    expect(run(file)).toMatchObject({ status: 1, stderr: expect.stringContaining('installateur refusé') as string });
    expect(run(join(scratch, 'absent.exe'))).toMatchObject({ status: 1, stderr: expect.stringContaining('lecture impossible') as string });
    expect(run().status).toBe(1);
  });
});
