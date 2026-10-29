/**
 * D2B, étape 1 (UC-37) : fonctions pures de `src/core/domain/card-notes.ts` (commentaires libres d'une carte). Le fichier du
 * noyau n'importe rien hors du noyau ; ses textes n'emploient aucun mot interne ni « (s) ». Complété à l'étape 4 (pièces).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as notes from '../../src/core/domain/card-notes';
import { PROGRAM_EXTENSIONS, isProgramFile } from '../../src/core/documents/program-files';

const SOURCE = join(__dirname, '..', '..', 'src', 'core', 'domain', 'card-notes.ts');
const INTERNAL_WORDS = /empreinte|magasin|rejeu|module|identifiant|\bSHA\b|\brev\b|workflow|dérogation|\(s\)/i;

describe('D2B : commentaires, bornes et texte', () => {
  it('bornes proposées : 2 000 caractères, 500 commentaires par carte', () => {
    expect(notes.COMMENT_TEXT_MAX).toBe(2000);
    expect(notes.COMMENT_MAX_PER_ITEM).toBe(500);
  });

  it('normalisation : blancs de bord retirés, retours à la ligne gardés (CRLF ramené à LF), mise en forme intacte', () => {
    expect(notes.validateCommentText('  Bonjour  ')).toEqual({ ok: true, text: 'Bonjour' });
    expect(notes.validateCommentText('Ligne 1\r\nLigne 2\n\nLigne 4')).toEqual({ ok: true, text: 'Ligne 1\nLigne 2\n\nLigne 4' });
    expect(notes.validateCommentText('**gras** <b>x</b> https://exemple.fr')).toEqual({ ok: true, text: '**gras** <b>x</b> https://exemple.fr' });
  });

  it('texte vide ou blanc refusé, avec une phrase pour la personne', () => {
    for (const bad of ['', '   ', '\n\t \n']) {
      const r = notes.validateCommentText(bad);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.message).toMatch(/vide/);
    }
  });

  it('2 000 caractères acceptés, 2 001 refusés (la phrase dit la borne) ; les caractères hors plan de base comptent pour un', () => {
    expect(notes.validateCommentText('a'.repeat(2000)).ok).toBe(true);
    const r = notes.validateCommentText('a'.repeat(2001));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/2\s?000/);
    expect(notes.validateCommentText('😀'.repeat(2000)).ok).toBe(true);
    expect(notes.validateCommentText('😀'.repeat(2001)).ok).toBe(false);
    // la borne s'applique au texte nettoyé, pas aux blancs de bord
    expect(notes.validateCommentText(`  ${'a'.repeat(2000)}  `).ok).toBe(true);
  });

  it('règle d’auteur : seul l’auteur modifie ou supprime', () => {
    expect(notes.canChangeComment('u1', 'u1')).toBe(true);
    expect(notes.canChangeComment('u1', 'u2')).toBe(false);
    expect(notes.canChangeComment('', '')).toBe(false);
  });

  it('textes du noyau : aucun mot interne, aucun « (s) » (constantes exportées et phrases rendues)', () => {
    const texts: string[] = Object.values(notes as Record<string, unknown>).filter((v): v is string => typeof v === 'string');
    texts.push(notes.commentTooLongMessage(), notes.commentLimitMessage());
    expect(texts.length).toBeGreaterThan(4);
    for (const t of texts) expect(t, t).not.toMatch(INTERNAL_WORDS);
  });

  it('le fichier du noyau n’importe rien hors du noyau', () => {
    const src = readFileSync(SOURCE, 'utf8');
    const imports = [...src.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]!);
    for (const i of imports) expect(i, i).toMatch(/^\.\.?\//);
    for (const i of imports) expect(i).not.toMatch(/backend|renderer|main/);
  });
});

describe('D2B : pièces jointes, bornes et noms', () => {
  it('bornes : 128 Mio à l’ajout (D-SD-5, accord d’ORCH), 20 pièces par carte, nom de 80 caractères', () => {
    expect(notes.CARD_FILE_MAX_BYTES).toBe(128 * 1024 * 1024);
    expect(notes.CARD_FILE_MAX_PER_ITEM).toBe(20);
    expect(notes.CARD_FILE_NAME_MAX).toBe(80);
  });
  it('nom portable de 80 caractères qui garde son extension, même pour un nom de 200 caractères', () => {
    const long = `${'a'.repeat(196)}.pdf`;
    const n = notes.cardFileName(long);
    expect(Array.from(n).length).toBeLessThanOrEqual(80);
    expect(n.endsWith('.pdf')).toBe(true);
    expect(notes.cardFileName(`${'é'.repeat(100)}.docx`).endsWith('.docx')).toBe(true);
    expect(notes.cardFileName('court.txt')).toBe('court.txt');
  });
  it('nom réservé de Windows, point final, caractères interdits, nom sans extension, nom vide', () => {
    expect(notes.cardFileName('CON.txt')).not.toMatch(/^con\.txt$/i);
    expect(notes.cardFileName('rapport.pdf.')).toBe('rapport.pdf');
    expect(notes.cardFileName('a<b>:c"d|e?f*.txt')).toBe('a_b__c_d_e_f_.txt');
    expect(notes.cardFileName('sans extension')).toBe('sans extension');
    expect(notes.cardFileName('   ')).toBe('fichier');
    expect(notes.cardFileName('../../etc/passwd')).not.toMatch(/[\\/]/);
  });
  it('isAttachable : appuyé sur la liste unique de programmes, sans liste propre', () => {
    for (const ext of PROGRAM_EXTENSIONS) expect(notes.isAttachable(`x${ext}`), ext).toBe(false);
    for (const n of ['RAPPORT.PDF.EXE', 'facture.pdf.exe', 'x.exe:Zone.Identifier', 'rapport.exe.', 'a.EXE ']) {
      expect(isProgramFile(n)).toBe(true);
      expect(notes.isAttachable(n), n).toBe(false);
    }
    for (const n of ['note.pdf', 'image.png', 'tableau.xlsx', 'sans-extension']) expect(notes.isAttachable(n), n).toBe(true);
    expect(readFileSync(SOURCE, 'utf8')).not.toMatch(/\.exe|\.bat/);
  });
  it('phrases des pièces : aucun mot interne ni « (s) » ; les bornes sont dites en Mo et en nombre', () => {
    expect(notes.cardFileTooBigMessage()).toMatch(/128 Mo/);
    expect(notes.cardFileLimitMessage()).toMatch(/20/);
    for (const t of [notes.cardFileTooBigMessage(), notes.cardFileLimitMessage(), notes.CARD_FILE_MEETING_MESSAGE, notes.CARD_FILE_DOCUMENT_MESSAGE, notes.CARD_FILE_INVALID_MESSAGE, notes.CARD_FILE_CARD_DELETED_MESSAGE]) expect(t, t).not.toMatch(INTERNAL_WORDS);
  });

  it('cardFileName est idempotent (CORR-AUDIT-47, point 7) : une seconde application ne change jamais le nom', () => {
    const names = ['a'.repeat(70) + ' .abcdefghij', `${'x '.repeat(40)}.y`, `${'é.'.repeat(45)}z`, 'CON.txt', '  .. ', `${'a'.repeat(100)}.docx`, 'rapport.pdf.'];
    for (const n of names) expect(notes.cardFileName(notes.cardFileName(n)), n).toBe(notes.cardFileName(n));
  });
});
