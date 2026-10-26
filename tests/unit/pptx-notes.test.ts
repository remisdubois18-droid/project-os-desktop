/**
 * SCR-E5c (UC-30, D-42) — notes de l'orateur PAR NUMÉRO DE DIAPOSITIVE : `slideNotes` suit la relation
 * `slideN.xml.rels` → `notesSlide`, sans supposer que le fichier de notes porte le numéro de sa diapositive.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { writePptx } from '../fixtures/formats/pptx-builder';
import { slideNotes } from '../../src/backend/modules/documents/pptx';

const dir = mkdtempSync(join(tmpdir(), 'pos-pptx-notes-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('slideNotes', () => {
  it('maquette note.pptx : seule la diapositive 1 a des notes (notesSlide1)', () => {
    expect(slideNotes(resolve('tests/fixtures/formats/presentation/note.pptx'))).toEqual(['Référence {{reference}}', null]);
  });

  it('fichier de notes numéroté comme sa diapositive (diapositive 2 → notesSlide2)', () => {
    const f = writePptx(join(dir, 'aligne.pptx'), { notesSlide: { slide: 2, file: 2 } });
    expect(slideNotes(f)).toEqual([null, 'Référence {{reference}}']);
  });

  it('fichier de notes décalé : les notes de la diapositive 2 sont dans notesSlide1.xml, pas sur la diapositive 1', () => {
    const f = writePptx(join(dir, 'decale.pptx'), { notesSlide: { slide: 2, file: 1 } });
    expect(slideNotes(f)).toEqual([null, 'Référence {{reference}}']);
    const g = writePptx(join(dir, 'decale7.pptx'), { notesSlide: { slide: 1, file: 7 } });
    expect(slideNotes(g)).toEqual(['Référence {{reference}}', null]);
  });
});
