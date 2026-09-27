/** Écriture atomique commune (C-J-2, CH-11) : temporaire synchronisé puis renommé, rien de partiel en cas d'échec. */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { writeFileAtomic } from '../../src/backend/util/files';

const roots: string[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true });
});
function root(): string {
  const r = mkdtempSync(join(tmpdir(), 'pos-fichiers-'));
  roots.push(r);
  return r;
}

describe('écriture atomique', () => {
  it('crée les dossiers, écrit, remplace une copie de travail, ne laisse aucun temporaire', () => {
    const r = root();
    const target = join(r, 'a', 'b', 'note.txt');
    writeFileAtomic(target, 'v1', { failure: 'échec' });
    writeFileAtomic(target, new TextEncoder().encode('v2'), { failure: 'échec' });
    expect(readFileSync(target, 'utf8')).toBe('v2');
    expect(readdirSync(join(r, 'a', 'b'))).toEqual(['note.txt']);
  });

  it('une version figée est en lecture seule et jamais remplacée', () => {
    const r = root();
    const target = join(r, 'v1.docx');
    writeFileAtomic(target, 'figée', { readOnly: true, failure: 'échec' });
    if (process.platform !== 'win32') expect(statSync(target).mode & 0o222).toBe(0);
    expect(() => writeFileAtomic(target, 'autre', { readOnly: true, failure: 'échec' })).toThrow(expect.objectContaining({ code: 'CONFLICT' }));
    expect(readFileSync(target, 'utf8')).toBe('figée');
    expect(existsSync(`${target}.part`)).toBe(false);
  });

  it('un échec rend le message demandé et retire le temporaire', () => {
    const r = root();
    const target = join(r, 'dossier');
    mkdirSync(join(target, 'occupé'), { recursive: true });
    expect(() => writeFileAtomic(target, 'x', { failure: 'L’écriture a échoué ; rien n’a été enregistré.' })).toThrow(
      expect.objectContaining({ code: 'INTERNAL', message: 'L’écriture a échoué ; rien n’a été enregistré.' }),
    );
    expect(existsSync(`${target}.part`)).toBe(false);
    expect(readdirSync(target)).toEqual(['occupé']);
  });
});
