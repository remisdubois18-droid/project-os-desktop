/**
 * CORR-UC30-NOTES-MASQUEE (UC-30) — LibreOffice n'exporte pas une diapositive masquée (`show="0"`) dans le PDF :
 * `slideNotes` ne la compte donc pas, pour que la liste de notes suive les pages du PDF.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { slide1, slide2, writePptx } from '../fixtures/formats/pptx-builder';
import { slideNotes } from '../../src/backend/modules/documents/pptx';

const dir = mkdtempSync(join(tmpdir(), 'pos-pptx-masquees-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const NOTE = 'Référence {{reference}}';
const trois = [slide1(), slide2(), slide2()];
const cas = (nom: string, o: Parameters<typeof writePptx>[1]) => slideNotes(writePptx(join(dir, `${nom}.pptx`), o));

describe('slideNotes — diapositives masquées', () => {
  it('aucune masquée : une entrée par diapositive', () => {
    expect(cas('aucune', { slides: trois, notesSlide: { slide: 2, file: 2 } })).toEqual([null, NOTE, null]);
  });

  it('masquée au début : les notes de la 2 passent en 1re page du PDF', () => {
    expect(cas('debut', { slides: trois, hidden: [1], notesSlide: { slide: 2, file: 2 } })).toEqual([NOTE, null]);
  });

  it('masquée au milieu : la note de la 3 passe en page 2', () => {
    expect(cas('milieu', { slides: trois, hidden: [2], notesSlide: { slide: 3, file: 3 } })).toEqual([null, NOTE]);
  });

  it('masquée à la fin : la liste est raccourcie', () => {
    expect(cas('fin', { slides: trois, hidden: [3], notesSlide: { slide: 1, file: 1 } })).toEqual([NOTE, null]);
  });

  it('deux masquées : seules les visibles comptent', () => {
    expect(cas('deux', { slides: trois, hidden: [1, 2], notesSlide: { slide: 3, file: 3 } })).toEqual([NOTE]);
  });

  it('les notes d’une diapositive masquée ne sont reportées sur aucune autre', () => {
    expect(cas('notes-masquee', { slides: trois, hidden: [1], notesSlide: { slide: 1, file: 1 } })).toEqual([null, null]);
  });
});
