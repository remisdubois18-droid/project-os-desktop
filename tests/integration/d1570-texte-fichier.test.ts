/**
 * D-1570 à D-1572 (UC-41) : texte repris d'un fichier Word, PDF ou d'un courriel avant l'assistant « Réunion — actions », par la porte de l'écran
 * (`invoke`) et avec le vrai lecteur de PDF.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import * as T from '../../src/core/documents/file-text';
import { PROGRAM_IMPORT_REFUSAL } from '../../src/core/documents/program-files';
import { parseMeetingActions } from '../../src/core/providers/assistants';
import type { ObjectTypeDef } from '../../src/core/contracts/method';
import { courrielGlisse } from '../fixtures/courriel-glisse';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { pdfLignes } from '../fixtures/pdf-lignes';
import { testEnv, type TestEnv } from '../helpers/backend';
import { teamsDocx } from '../helpers/teams-docx';

let env: TestEnv | undefined;
afterEach(() => env?.cleanup());

async function read(name: string, content: Buffer | string): Promise<T.FileText> {
  env ??= testEnv();
  const r = await env.makeApp().invoke('drop.text', { name, bytes: new Uint8Array(Buffer.from(content)) });
  if (!r.ok) throw new Error(r.error.message);
  return r.data as T.FileText;
}
const leftovers = () => readdirSync(tmpdir()).filter((n) => n.startsWith(`pos-texte-p${process.pid}-`));

const p = (t: string) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
const cell = (...lines: string[]) => `<w:tc>${lines.map(p).join('')}</w:tc>`;
const word = (body: string) =>
  teamsDocx([], {
    'word/document.xml': `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><w:body>${body}</w:body></w:document>`,
    'word/header1.xml': `<?xml version="1.0"?><w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${p('En-tête de page')}</w:hdr>`,
  });

describe('Word', () => {
  it('le corps dans l’ordre ; une ligne de tableau reste une ligne ; ni en-tête, ni texte supprimé, ni zone de texte en double', async () => {
    const box = (t: string) => `<w:txbxContent>${p(t)}</w:txbxContent>`;
    const body = [
      p('Suivi du chantier'),
      `<w:tbl><w:tr>${cell('Action')}${cell('Qui')}${cell('Pour le')}</w:tr><w:sdt><w:sdtContent><w:tr>${cell('Envoyer le plan')}${cell('Alice')}${cell('15 janvier')}</w:tr></w:sdtContent></w:sdt>`,
      `<w:tr>${cell('Budget')}${cell('Relancer le fournisseur', 'Comparer les offres')}${cell('')}</w:tr></w:tbl>`,
      `<w:p><w:del><w:r><w:delText>Ancien texte</w:delText></w:r></w:del><w:ins><w:r><w:t>Nouveau texte</w:t></w:r></w:ins></w:p>`,
      `<w:p><w:r><mc:AlternateContent><mc:Choice Requires="wps">${box('Encadré')}</mc:Choice><mc:Fallback>${box('Encadré')}</mc:Fallback></mc:AlternateContent></w:r></w:p>`,
    ].join('');
    const got = await read('Compte rendu.docx', word(body));
    expect(got).toEqual({
      fileName: 'Compte rendu.docx',
      text: 'Suivi du chantier\nAction | Qui | Pour le\nEnvoyer le plan | Alice | 15 janvier\nBudget\nRelancer le fournisseur\nComparer les offres\nNouveau texte\n\nEncadré',
      notes: [],
    });
    expect(leftovers()).toEqual([]);
  });

  it('texte déplacé, champ calculé, formule et trait d’union insécable gardés ; une case vide garde sa place', async () => {
    const r = (t: string) => `<w:r><w:t xml:space="preserve">${t}</w:t></w:r>`;
    const body = [
      `<w:p><w:moveFrom>${r('Ici avant')}</w:moveFrom></w:p>`,
      `<w:p>${r('Le ')}<w:fldSimple w:instr="DATE">${r('15 janvier')}</w:fldSimple><w:moveTo>${r(', déplacé')}</w:moveTo></w:p>`,
      `<w:p><w:r><w:t>rendez</w:t><w:noBreakHyphen/><w:t>vous</w:t></w:r></w:p>`,
      `<w:p><w:sdt><w:sdtContent>${r('Champ')}<w:moveFrom>${r('retiré')}</w:moveFrom></w:sdtContent></w:sdt></w:p>`,
      `<w:tbl><w:tr>${cell('Action')}${cell('Demandeur')}${cell('Responsable')}</w:tr><w:tr>${cell('Plan')}${cell('')}${cell('Alice')}</w:tr></w:tbl>`,
    ].join('');
    expect((await read('Suivi.docx', word(body))).text).toBe('Le 15 janvier, déplacé\nrendez-vous\nChamp\nAction | Demandeur | Responsable\nPlan |  | Alice');
  });

  it('ancien format, mot de passe, fichier abîmé ou vide : un refus qui dit quoi faire, sans fichier laissé', async () => {
    const ole = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    await expect(read('Note.doc', ole)).rejects.toThrow(T.FILE_TEXT_OLD_WORD);
    await expect(read('Note.docx', ole)).rejects.toThrow(T.FILE_TEXT_PASSWORD);
    await expect(read('Note.docx', word(p('Texte')).subarray(0, 200))).rejects.toThrow(/exploitable/);
    await expect(read('Note.docx', word(p(' ')))).rejects.toThrow(T.FILE_TEXT_NONE);
    expect(leftovers()).toEqual([]);
  });
});

describe('PDF, courriel et autres', () => {
  it('PDF : les phrases coupées en fin de ligne sont réunies, les lignes de liste restent seules', async () => {
    const got = await read('Courrier.pdf', pdfLignes(['Alice envoie le planning', 'avant le', '15 janvier.', 'Bob relance le fournisseur', 'Commander les badges']));
    expect(got.text).toBe('Alice envoie le planning avant le 15 janvier.\nBob relance le fournisseur\nCommander les badges');
    expect(leftovers()).toEqual([]);
  });

  it('PDF sans texte ou illisible : refus', async () => {
    await expect(read('Scan.pdf', pdfLignes([]))).rejects.toThrow(T.FILE_TEXT_SCAN);
    await expect(read('Faux.pdf', 'pas un pdf')).rejects.toThrow(T.FILE_TEXT_UNREADABLE);
  });

  it('courriel : sa date et son objet précèdent le texte, et ses pièces non lues se disent', async () => {
    const got = await read('Devis.eml', courrielGlisse());
    expect(got.text).toContain('envoyé le 01/12/2026');
    expect(got.text).toContain('Voici le devis à valider.');
    expect(got.notes).toEqual([T.FILE_TEXT_PIECES]);
  });

  it('long courriel : la coupure se dit à l’écran, pas dans le texte envoyé', async () => {
    const got = await read('Long.eml', courrielGlisse({ plain: 'mot '.repeat(10_000) }));
    expect(got.notes).toContain(T.FILE_TEXT_MAIL_CUT);
    expect(got.text.endsWith('mot')).toBe(true);
  });

  it('LibreOffice, PowerPoint et texte simple se lisent ; un classeur ou un programme est refusé', async () => {
    for (const f of ['texte/note.odt', 'presentation/note.pptx']) expect((await read(f.split('/')[1]!, readFileSync(join(CORPUS_DIR, f)))).text.length).toBeGreaterThan(10);
    expect((await read('notes.txt', Buffer.from('Réunion\r\n\r\n\r\n\r\nR\u200Belancer', 'utf8'))).text).toBe('Réunion\n\nRelancer');
    await expect(read('budget.xlsx', 'x')).rejects.toThrow(T.FILE_TEXT_UNKNOWN);
    await expect(read('outil.exe', 'x')).rejects.toThrow(PROGRAM_IMPORT_REFUSAL);
  });

  it('texte trop long : coupé en fin de mot, et c’est dit', async () => {
    const got = await read('long.txt', 'mot '.repeat(60_000));
    expect(got.notes).toEqual([T.FILE_TEXT_CUT]);
    expect(got.text.length).toBeLessThanOrEqual(T.FILE_TEXT_MAX_CHARS);
    expect(got.text.endsWith(' mot')).toBe(true);
  });
});

describe('suite des lignes d’un PDF', () => {
  it.each([
    ['trait d’union gardé', 'un rendez-\nvous', 'un rendez-vous'],
    ['puce et rang', 'Points\no premier\na) second\n- troisième', 'Points\no premier\na) second\n- troisième'],
    ['fin de phrase', 'Fini.\nsuite', 'Fini.\nsuite'],
    ['téléphone coupé', 'Tél. 06 12 34\n56 78 90', 'Tél. 06 12 34 56 78 90'],
    ['compte coupé', 'FR76 3000 1007\n9412 3456 7890 185', 'FR76 3000 1007 9412 3456 7890 185'],
    ['chiffres sans rapport', 'Lot 12\n15 portes', 'Lot 12\n15 portes'],
    ['ligne vide', 'Alice et\n\nBob', 'Alice et\n\nBob'],
  ])('%s', (_l, from, to) => expect(T.joinWrappedLines(from)).toBe(to));
  it('un très long PDF ne bloque pas : durée proportionnelle au texte', () => {
    const start = performance.now();
    T.joinWrappedLines('ab\n'.repeat(1_600_000));
    expect(performance.now() - start).toBeLessThan(15_000);
  });
});

describe('citation (D-1572)', () => {
  const type = { key: 'action', label: 'Action', traits: ['action'], fields: [], roles: {} } as unknown as ObjectTypeDef;
  const answer = (excerpt: string) => JSON.stringify({ actions: [{ title: 'Envoyer le plan', excerpt }] });
  it('des blancs différents ne font plus perdre la citation, gardée telle qu’elle est écrite', () => {
    const text = 'Point 1\nAlice envoie\nle  plan (v2).\nFin';
    const got = parseMeetingActions(answer('Alice envoie le plan (v2).'), type, { text, part: 0 })!;
    expect(got.warnings).toEqual([]);
    expect(got.actions[0]!.excerpt).toBe('Alice envoie\nle  plan (v2).');
    const { start, end } = got.actions[0]!.citation!;
    expect(text.slice(start, end)).toBe(got.actions[0]!.excerpt);
  });
  it('un mot changé reste une citation retirée', () => {
    const got = parseMeetingActions(answer('Alice envoie le devis'), type, { text: 'Alice envoie\nle plan', part: 0 })!;
    expect(got.actions[0]!.excerpt).toBeNull();
    expect(got.warnings).toHaveLength(1);
  });
});
