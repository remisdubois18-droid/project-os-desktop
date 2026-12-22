/** Écriture atomique commune (C-J-2, CH-11) : temporaire synchronisé puis renommé, rien de partiel en cas d'échec. */
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { TEMP_SUFFIX, copyFileAtomic, publishWithoutReplace, writeFileAtomic, writePrivateFileDurable } from '../../src/backend/util/files';
import { sha256, sha256File } from '../../src/backend/util/hash';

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
    expect(readdirSync(join(target, '..')).filter((f) => f.endsWith(TEMP_SUFFIX))).toEqual([]);
  });

  it('un fichier de l’utilisateur voisin de la cible n’est jamais touché ; même s’il porte un nom de temporaire (revue de la relance 3 de J ; provisoires propres au poste)', () => {
    const r = root();
    const target = join(r, 'suivi.csv');
    writeFileSync(target, 'ancien');
    writeFileSync(`${target}.part`, 'téléchargement en cours');
    writeFileSync(`${target}.tmp`, 'autre fichier');
    writeFileSync(`${target}${TEMP_SUFFIX}`, 'temporaire d’un autre poste');
    writeFileAtomic(target, 'nouveau', { failure: 'échec' });
    expect(readFileSync(target, 'utf8')).toBe('nouveau');
    expect(readFileSync(`${target}.part`, 'utf8')).toBe('téléchargement en cours');
    expect(readFileSync(`${target}.tmp`, 'utf8')).toBe('autre fichier');
    expect(readFileSync(`${target}${TEMP_SUFFIX}`, 'utf8')).toBe('temporaire d’un autre poste');
    expect(readdirSync(r)).toHaveLength(4);
  });

  it('un fichier protégé en écriture n’est remplacé que sur demande (fichiers de l’espace)', () => {
    const r = root();
    const target = join(r, 'protege.csv');
    writeFileSync(target, 'protégé');
    chmodSync(target, 0o444);
    expect(() => writeFileAtomic(target, 'x', { failure: 'échec' })).toThrow(expect.objectContaining({ code: 'CONFLICT', message: expect.stringContaining('protégé en écriture') }));
    expect(readFileSync(target, 'utf8')).toBe('protégé');
    expect(readdirSync(join(target, '..')).filter((f) => f.endsWith(TEMP_SUFFIX))).toEqual([]);
    writeFileAtomic(target, 'remplacé', { replaceReadOnly: true, failure: 'échec' });
    expect(readFileSync(target, 'utf8')).toBe('remplacé');
  });

  it('un échec rend le message demandé et retire le temporaire', () => {
    const r = root();
    const target = join(r, 'dossier');
    mkdirSync(join(target, 'occupé'), { recursive: true });
    expect(() => writeFileAtomic(target, 'x', { failure: 'L’écriture a échoué ; rien n’a été enregistré.' })).toThrow(
      expect.objectContaining({ code: 'INTERNAL', message: 'L’écriture a échoué ; rien n’a été enregistré.' }),
    );
    expect(readdirSync(join(target, '..')).filter((f) => f.endsWith(TEMP_SUFFIX))).toEqual([]);
    expect(readdirSync(target)).toEqual(['occupé']);
  });

  it('un dossier qui porterait un nom de temporaire n’empêche rien et reste intact (revue des relances 3 et 4 de J, NOUVEAU-J4-2)', () => {
    const r = root();
    const target = join(r, 'suivi.csv');
    writeFileSync(target, 'ancien');
    mkdirSync(join(`${target}${TEMP_SUFFIX}`, 'contenu'), { recursive: true });
    writeFileAtomic(target, 'nouveau', { failure: 'Le fichier « suivi.csv » n’a pas pu être écrit.' });
    expect(readFileSync(target, 'utf8')).toBe('nouveau');
    expect(readdirSync(`${target}${TEMP_SUFFIX}`)).toEqual(['contenu']);
  });

  it('un fichier remplacé garde les droits de la cible : un fichier privé reste privé (NOUVEAU-J4-3)', () => {
    if (process.platform === 'win32') return;
    const r = root();
    for (const mode of [0o600, 0o640, 0o664]) {
      const target = join(r, `prive-${mode.toString(8)}.csv`);
      writeFileSync(target, 'ancien');
      chmodSync(target, mode);
      writeFileAtomic(target, 'nouveau', { failure: 'échec' });
      expect(readFileSync(target, 'utf8')).toBe('nouveau');
      expect(statSync(target).mode & 0o777).toBe(mode);
    }
  });
});

describe('copie atomique en flux (A2b-M-1)', () => {
  function bigContent(size: number): Buffer {
    const out = Buffer.alloc(size);
    let block = createHash('sha256').update('graine').digest();
    for (let i = 0; i < size; i += block.length) {
      block.copy(out, i);
      block = createHash('sha256').update(block).digest();
    }
    return out;
  }

  it('copie par morceaux un fichier de plusieurs mégaoctets : contenu, taille et empreinte exacts, aucun temporaire', async () => {
    const r = root();
    const content = bigContent(3 * 1024 * 1024 + 12345);
    const source = join(r, 'source.wav');
    writeFileSync(source, content);
    const target = join(r, 'files', 'recordings', 'reunion-1', 'audio.wav');
    const res = await copyFileAtomic(source, target, { failure: 'échec' });
    expect(res).toEqual({ size: content.length, sha256: sha256(content) });
    expect(readFileSync(target).equals(content)).toBe(true);
    expect(readdirSync(join(r, 'files', 'recordings', 'reunion-1'))).toEqual(['audio.wav']);
    expect(await sha256File(target)).toBe(sha256(content));
  });

  it('ne remplace jamais une cible existante', async () => {
    const r = root();
    const source = join(r, 'source.wav');
    writeFileSync(source, 'nouveau');
    const target = join(r, 'audio.wav');
    writeFileSync(target, 'ancien');
    await expect(copyFileAtomic(source, target, { failure: 'échec' })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(target, 'utf8')).toBe('ancien');
    expect(readdirSync(r).sort()).toEqual(['audio.wav', 'source.wav']);
  });

  it('taille maximale dépassée : refus expliqué, rien de créé', async () => {
    const r = root();
    const source = join(r, 'source.wav');
    writeFileSync(source, bigContent(2 * 1024 * 1024 + 1));
    const target = join(r, 'copie', 'audio.wav');
    await expect(copyFileAtomic(source, target, { failure: 'échec', maxBytes: 2 * 1024 * 1024 })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: { maxBytes: 2 * 1024 * 1024 },
    });
    expect(readdirSync(join(r, 'copie'))).toEqual([]);
  });

  it('source illisible : message demandé, rien de créé ; copie en lecture seule', async () => {
    const r = root();
    const target = join(r, 'audio.wav');
    await expect(copyFileAtomic(join(r, 'absent.wav'), target, { failure: 'Copie impossible.' })).rejects.toMatchObject({
      code: 'INTERNAL',
      message: 'Copie impossible.',
    });
    expect(readdirSync(r)).toEqual([]);
    writeFileSync(join(r, 'source.wav'), 'son');
    await copyFileAtomic(join(r, 'source.wav'), target, { failure: 'échec', readOnly: true });
    expect(readFileSync(target, 'utf8')).toBe('son');
    expect(statSync(target).mode & 0o222).toBe(0);
    expect(readdirSync(r).sort()).toEqual(['audio.wav', 'source.wav']);
    chmodSync(target, 0o644);
  });

  it('limite exacte acceptée ; taille maximale invalide refusée', async () => {
    const r = root();
    writeFileSync(join(r, 'source.wav'), bigContent(4096));
    await expect(copyFileAtomic(join(r, 'source.wav'), join(r, 'a.wav'), { failure: 'échec', maxBytes: 4096 })).resolves.toMatchObject({ size: 4096 });
    for (const maxBytes of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      await expect(copyFileAtomic(join(r, 'source.wav'), join(r, 'b.wav'), { failure: 'échec', maxBytes })).rejects.toMatchObject({ code: 'INTERNAL' });
    }
    expect(readdirSync(r).sort()).toEqual(['a.wav', 'source.wav']);
  });

  it('deux copies simultanées vers la même cible : une seule publiée, contenu et empreinte cohérents, aucun temporaire (A2c-1)', async () => {
    const r = root();
    const a = bigContent(3 * 1024 * 1024 + 7);
    const b = Buffer.from(bigContent(2 * 1024 * 1024 + 3).map((x) => x ^ 0xff));
    writeFileSync(join(r, 'a.wav'), a);
    writeFileSync(join(r, 'b.wav'), b);
    const target = join(r, 'cible', 'audio.wav');
    const results = await Promise.allSettled([
      copyFileAtomic(join(r, 'a.wav'), target, { failure: 'échec' }),
      copyFileAtomic(join(r, 'b.wav'), target, { failure: 'échec' }),
    ]);
    const ok = results.filter((x) => x.status === 'fulfilled');
    const ko = results.filter((x): x is PromiseRejectedResult => x.status === 'rejected');
    expect(ok).toHaveLength(1);
    expect(ko).toHaveLength(1);
    expect(ko[0]!.reason).toMatchObject({ code: 'CONFLICT' });
    const published = readFileSync(target);
    expect((ok[0] as PromiseFulfilledResult<{ size: number; sha256: string }>).value).toEqual({ size: published.length, sha256: sha256(published) });
    expect([sha256(a), sha256(b)]).toContain(sha256(published));
    expect(readdirSync(join(r, 'cible'))).toEqual(['audio.wav']);
  });

  it('cible apparue pendant la copie : jamais remplacée', async () => {
    const r = root();
    writeFileSync(join(r, 'source.wav'), bigContent(4 * 1024 * 1024));
    const target = join(r, 'audio.wav');
    const copy = copyFileAtomic(join(r, 'source.wav'), target, { failure: 'échec' });
    writeFileSync(target, 'arrivé entre-temps');
    await expect(copy).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(target, 'utf8')).toBe('arrivé entre-temps');
    expect(readdirSync(r).sort()).toEqual(['audio.wav', 'source.wav']);
  });
});

describe('publication sans remplacement (demande R-7)', () => {
  it('publie le temporaire sous le nom cible et le retire', () => {
    const r = root();
    const temp = join(r, `export.csv${TEMP_SUFFIX}`);
    const target = join(r, 'export.csv');
    writeFileSync(temp, 'contenu');
    publishWithoutReplace(temp, target);
    expect(readFileSync(target, 'utf8')).toBe('contenu');
    expect(existsSync(temp)).toBe(false);
  });

  it('un fichier apparu entre-temps n’est jamais remplacé : refus CONFLICT, fichier intact', () => {
    const r = root();
    const temp = join(r, `export.csv${TEMP_SUFFIX}`);
    const target = join(r, 'export.csv');
    writeFileSync(temp, 'nouveau');
    writeFileSync(target, 'fichier d’un autre programme');
    expect(() => publishWithoutReplace(temp, target)).toThrow(expect.objectContaining({ code: 'CONFLICT' }));
    expect(readFileSync(target, 'utf8')).toBe('fichier d’un autre programme');
  });
});

describe('writePrivateFileDurable : fichiers privés du poste et du point (revue du 2026-10-14 zone 1 m-5, m-13)', () => {
  const POSIX = process.platform !== 'win32';

  it('contenu écrit, temporaire retiré ; un temporaire préexistant (droits larges) est recréé : cible en 0600', () => {
    const r = root();
    const target = join(r, 'jetons-des-comptes.json');
    const tmp = `${target}.tmp-${process.pid}`;
    writeFileSync(tmp, 'reste d’une écriture interrompue', { mode: 0o666 });
    chmodSync(tmp, 0o666);
    writePrivateFileDurable(target, '{"v":2}');
    expect(readFileSync(target, 'utf8')).toBe('{"v":2}');
    expect(existsSync(tmp)).toBe(false);
    if (POSIX) expect(statSync(target).mode & 0o777).toBe(0o600);
    writePrivateFileDurable(target, Buffer.from('{"v":3}'));
    expect(readFileSync(target, 'utf8')).toBe('{"v":3}');
    expect(readdirSync(r)).toEqual(['jetons-des-comptes.json']);
  });

  it('échec du renommage : cible intacte, temporaire retiré, erreur d’origine relancée', () => {
    const r = root();
    const target = join(r, 'coffre');
    mkdirSync(target); // un dossier à la place du fichier : le renommage échoue
    writeFileSync(join(target, 'temoin'), 'intact');
    expect(() => writePrivateFileDurable(target, 'contenu')).toThrow();
    expect(readFileSync(join(target, 'temoin'), 'utf8')).toBe('intact');
    expect(readdirSync(r)).toEqual(['coffre']);
  });
});
