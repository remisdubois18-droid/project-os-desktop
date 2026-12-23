/** FSE-12 (audit du 21/12/2026) : sauvegarde de plus de 4 Go vers une clé USB au format FAT32. Le système est remplacé : aucun gros fichier écrit. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FILE_TOO_BIG_FOR_SUPPORT } from '../../src/core/backup/errors';
import { FAT32_MAX_FILE_BYTES, refuseTooBigForSupport, stoppedAtSizeLimit, supportLimitedTo4Go, type SupportProbe } from '../../src/backend/modules/backup/file-size-limit';

const GO = 1024 ** 3;
const failing = (code: string) => () => {
  throw Object.assign(new Error(code), { code });
};
const windows = (over: Partial<SupportProbe> = {}): SupportProbe => ({ platform: 'win32', statfs: () => ({ type: 0, free: 50 * GO }), reserve: () => undefined, ...over });
const FAT = windows({ reserve: failing('ENOSPC') });

let dir: string;
let compressed: string;
let text: string;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'pos-4go-'));
  compressed = join(dir, 'photo.jpg');
  text = join(dir, 'notes.txt');
  writeFileSync(compressed, randomBytes(200_000));
  writeFileSync(text, 'a'.repeat(200_000));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('support limité à 4 Go', () => {
  it('Windows : la réserve refusée malgré la place libre dit la limite ; acceptée, ou sans la place de juger, rien', () => {
    expect(supportLimitedTo4Go(dir, FAT)).toBe(true);
    expect(supportLimitedTo4Go(dir, windows({ reserve: failing('EFBIG') }))).toBe(true);
    expect(supportLimitedTo4Go(dir, windows())).toBe(false);
    expect(supportLimitedTo4Go(dir, windows({ reserve: failing('EACCES') }))).toBe(false);
    expect(supportLimitedTo4Go(dir, windows({ reserve: failing('ENOSPC'), statfs: () => ({ type: 0, free: 3 * GO }) }))).toBe(false);
  });

  it('Linux : le type du système de fichiers suffit ; illisible, l’écriture est tentée', () => {
    const linux = (type: number): SupportProbe => ({ platform: 'linux', statfs: () => ({ type, free: 50 * GO }), reserve: failing('EFBIG') });
    expect(supportLimitedTo4Go(dir, linux(0x4d44))).toBe(true);
    expect(supportLimitedTo4Go(dir, linux(0xef53))).toBe(false);
    expect(supportLimitedTo4Go(dir, { ...FAT, statfs: failing('EIO') })).toBe(false);
  });
});

describe('refus avant d’écrire', () => {
  /** Contrôle mené jusqu'au bout ; rend le nombre de fois où il a rendu la main. */
  const check = (...args: Parameters<typeof refuseTooBigForSupport>): number => [...refuseTooBigForSupport(...args)].length;

  const file = (path: string, size: number) => ({ source: { kind: 'file' as const, path, size }, size });

  it('fichiers déjà compressés de plus de 4 Go sur un support limité : refus clair, avant toute écriture', () => {
    expect(() => check(dir, [file(compressed, 5 * GO)], FAT)).toThrowError(FILE_TOO_BIG_FOR_SUPPORT);
  });

  it('jamais de refus dans le doute : support normal, total sous la limite, ou textes qui tiendront une fois compressés', () => {
    expect(() => check(dir, [file(compressed, 5 * GO)], windows())).not.toThrow();
    expect(() => check(dir, [file(compressed, 3 * GO)], FAT)).not.toThrow();
    expect(() => check(dir, [file(text, 5 * GO)], FAT)).not.toThrow();
  });

  it('disque ordinaire : aucun fichier n’est lu ; support limité : les plus gros d’abord, arrêt dès que la réponse est connue', () => {
    const absent = file(join(dir, 'absent.jpg'), 5 * GO);
    expect(() => check(dir, [absent], windows())).not.toThrow();
    // Le petit fichier absent n'est jamais ouvert : les gros textes suffisent à savoir que rien n'est certain.
    expect(check(dir, [file(join(dir, 'absent.jpg'), 1 * GO), file(text, 5 * GO)], FAT)).toBe(0);
    expect(check(dir, [file(compressed, 3 * GO), file(text, 2 * GO)], FAT)).toBe(1);
  });
});

describe('écriture arrêtée', () => {
  const statfs = (free: number) => () => ({ type: 0, free });
  const e = (code: string) => Object.assign(new Error(code), { code });

  it('« disque plein » à 4 Go avec de la place libre : c’est la limite du support ; sinon un vrai disque plein', () => {
    expect(stoppedAtSizeLimit(e('ENOSPC'), 'x', statfs(20 * GO), () => FAT32_MAX_FILE_BYTES - 1000)).toBe(true);
    expect(stoppedAtSizeLimit(e('ENOSPC'), 'x', statfs(1000), () => FAT32_MAX_FILE_BYTES - 1000)).toBe(false);
    expect(stoppedAtSizeLimit(e('ENOSPC'), 'x', statfs(20 * GO), () => GO)).toBe(false);
    expect(stoppedAtSizeLimit(e('EFBIG'), 'x', statfs(0), () => 0)).toBe(true);
    expect(stoppedAtSizeLimit(e('EACCES'), 'x', statfs(20 * GO), () => FAT32_MAX_FILE_BYTES)).toBe(false);
  });
});
