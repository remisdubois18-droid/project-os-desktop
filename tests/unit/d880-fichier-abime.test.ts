/** D-880 : « abîmé » n'est dit que sur une preuve lue dans le fichier. */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { fileState } from '../../src/backend/modules/documents/damaged-copy';
import { ZipWriter } from '../../src/backend/util/zip';
import { writeDocx } from '../fixtures/documents/docx-builder';

let dir: string;
let docx: Buffer;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'pos-abime-'));
  docx = readFileSync(writeDocx(join(dir, 'juste.docx')));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const etat = (name: string, bytes: Buffer | string) => {
  const path = join(dir, name);
  writeFileSync(path, bytes);
  return fileState(path);
};
const paquet = (...parts: [string, string][]) => {
  const w = ZipWriter.inMemory();
  for (const [name, text] of parts) w.add(name, Buffer.from(text));
  w.finish();
  return w.bytes();
};

it('un document qui s’ouvre est sain, et le nom donné dit le format d’une copie temporaire', () => {
  expect(etat('a.docx', docx)).toBe('sound');
  writeFileSync(join(dir, 'copie.tmp'), docx.subarray(0, 300));
  expect(fileState(join(dir, 'copie.tmp'), 'Note.docx')).toBe('damaged');
  expect(etat('a.odt', paquet(['content.xml', '<x/>']))).toBe('sound');
});

it.each([
  ['vide', () => Buffer.alloc(0)],
  ['rempli de zéros', () => Buffer.alloc(9000)],
  ['coupé en deux', () => docx.subarray(0, docx.length / 2)],
  ['remplacé par du texte', () => Buffer.from('ceci n’est pas un document Word')],
  ['sans sa partie principale', () => paquet(['word/document.xml', '<x/>'])],
])('document Word %s : abîmé', (_cas, bytes) => {
  expect(etat('b.docx', bytes())).toBe('damaged');
});

it('un octet changé au milieu d’une partie est vu, bien que l’archive s’ouvre', () => {
  const w = ZipWriter.inMemory();
  w.add('[Content_Types].xml', Buffer.from('<Types/>'));
  w.add('word/document.xml', Buffer.from('REPERE-DU-TEXTE'), undefined, { store: true });
  w.finish();
  const bytes = Buffer.from(w.bytes());
  expect(etat('c.docx', bytes)).toBe('sound');
  bytes.write('X', bytes.indexOf('REPERE-DU-TEXTE'));
  expect(etat('c.docx', bytes)).toBe('damaged');
});

it('PDF : début et fin exigés', () => {
  expect(etat('d.pdf', '%PDF-1.7\ncontenu\n%%EOF\n')).toBe('sound');
  expect(etat('d.pdf', '%PDF-1.7\ncontenu')).toBe('damaged');
});

it('texte enrichi : fermé par son accolade, sinon coupé', () => {
  expect(etat('d.rtf', '{\\rtf1 texte {\\b gras}}\r\n\0')).toBe('sound');
  expect(etat('d.rtf', '{\\rtf1 texte coup')).toBe('damaged');
  expect(etat('d.rtf', 'du texte simple sous ce nom')).toBe('unknown');
});

it('ce que Project OS ne sait pas juger n’est jamais dit abîmé', () => {
  // Un document Office protégé par un mot de passe est un fichier composé.
  expect(etat('e.docx', Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex'), Buffer.alloc(3000, 7)]))).toBe('unknown');
  // LibreOffice, chiffrement du document entier : une seule partie, sans `content.xml`.
  expect(etat('e.odt', paquet(['mimetype', 'x'], ['encrypted-package', 'chiffré'], ['META-INF/manifest.xml', '<x/>']))).toBe('unknown');
  expect(etat('e.xyz', 'format inconnu')).toBe('unknown');
  expect(etat('e.xyz', 'ok')).toBe('unknown');
  expect(etat('e.docx', 'ok')).toBe('damaged');
  expect(etat('e.txt', '')).toBe('sound');
  expect(fileState(join(dir, 'absent.docx'))).toBe('unknown');
});
