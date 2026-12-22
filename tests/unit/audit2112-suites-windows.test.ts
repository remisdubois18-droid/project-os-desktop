/**
 * Suites de la recette Windows du 22/12/2026 : textes du convertisseur absent ou incomplet, courts (NOV-22) même quand le poste d'essai a
 * un convertisseur ; recherche « en clair » qui rend un fichier tenu au lieu de l'ignorer (FDP-04).
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { absentDetail, incompleteDetail } from '../../src/backend/modules/documents/converter';
import { officeStatusFrom } from '../../src/backend/modules/documents/office-converter';
import { bannedWordsIn, MAX_SENTENCE_WORDS, sentencesOf, wordCount } from '../../src/core/ui/lexique';
import { chercherEnClair } from '../e2e/helpers/en-clair';

const office = (...present: string[]) =>
  officeStatusFrom('office:x', JSON.stringify(Object.fromEntries(['text', 'spreadsheet', 'presentation'].map((f) => [f, { present: present.includes(f), version: 'X.Application.16' }])))).detail;
const EXE = 'C:\\Program Files\\LibreOffice\\program\\soffice.exe';

describe('état du convertisseur : phrases de 25 mots au plus, sans mot banni', () => {
  it.each([
    ['désactivé', absentDetail('disabled')],
    ['désigné mais introuvable', absentDetail('configured')],
    ['aucun', absentDetail('none')],
    ['Office injoignable', officeStatusFrom('office:x', '').detail],
    ['ni Office ni LibreOffice', office()],
    ['Word seul', office('text')],
    ['Office complet', office('text', 'spreadsheet', 'presentation')],
    ['tout échoue', incompleteDetail('LibreOffice 26.8', EXE, ['text', 'spreadsheet', 'presentation', 'drawing'], [], 'Error: source file could not be loaded')],
    ['une famille échoue', incompleteDetail('LibreOffice 26.8', EXE, ['drawing'], ['text', 'spreadsheet', 'presentation'], '')],
  ])('%s', (_cas, texte) => {
    // La pastille d'état (« Absent »…) précède la première phrase, dans le même paragraphe.
    expect(sentencesOf(`Incomplet ${texte}`).filter((p) => wordCount(p) > MAX_SENTENCE_WORDS)).toEqual([]);
    expect(bannedWordsIn(texte)).toEqual([]);
    expect(texte).toContain('à faire');
  });
});

describe('recherche d’un texte en clair', () => {
  let dossier = '';
  afterEach(() => rmSync(dossier, { recursive: true, force: true }));
  it('trouve en UTF-8 et en UTF-16 ; rend un fichier tenu ; laisse passer toute autre erreur', () => {
    dossier = mkdtempSync(join(tmpdir(), 'pos-en-clair-'));
    mkdirSync(join(dossier, 'sous'));
    const [a, b, c] = [join(dossier, 'a'), join(dossier, 'sous', 'b'), join(dossier, 'c')] as const;
    writeFileSync(a, 'xx secret é xx');
    writeFileSync(b, Buffer.from('secret é', 'utf16le'));
    writeFileSync(c, 'rien');
    expect(chercherEnClair([dossier], ['secret é']).trouves.sort()).toEqual([a, b].sort());
    const refuse = (code: string) => (p: string) => {
      if (p === c) throw Object.assign(new Error(code), { code });
      return readFileSync(p);
    };
    expect(chercherEnClair([dossier], ['absent'], refuse('EBUSY'))).toEqual({ trouves: [], tenus: [c] });
    expect(() => chercherEnClair([dossier], ['absent'], refuse('EACCES'))).toThrow('EACCES');
  });
});
