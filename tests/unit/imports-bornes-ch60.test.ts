/**
 * Bornes restantes de la lecture de tableaux (CH-60, suite d'EC-58) :
 * - CSV « lignes larges » : total des cellules lues borné (`maxTotalCells`, signal `truncated` ; borne par défaut
 *   `CSV_MAX_TOTAL_CELLS` en lecture non bornée, refus `VALIDATION` — l'appelant n'a aucun signal à consommer) ;
 * - lecture MPX bornée en enregistrements et en cellules lus (IMPV-1 : coupures dans `cut`, jamais en silence) ;
 * - budget d'éléments XML de l'analyse complète d'une feuille (IMP-6) ;
 * - lignes comptées sans analyse sur la règle de la lecture complète (IMP-9 : enfants directs de `sheetData` de nom
 *   local `row`) ;
 * - colonne enregistrée retrouvée seulement par nom normalisé : signalée, jamais basculée en silence (MC17-EC58-7).
 */
import { describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { parseCsv, countSheetRows, readSheet, sheetRowsBefore } from '../../src/core/imports';
import { parseMpx, PLANNING_LIMITS } from '../../src/core/imports/mpx';
import { readExchangeBytes } from '../../src/backend/modules/connectors/files';

const utf8 = (s: string) => new TextEncoder().encode(s);

describe('total des cellules lues par le CSV (CH-60)', () => {
  it('borne explicite : lecture arrêtée et signalée (`truncated`), enregistrements lus gardés', () => {
    const p = parseCsv('a;b\n'.repeat(10), ';', { maxTotalCells: 5 });
    expect(p.truncated).toBe(true);
    expect(p.records).toHaveLength(3); // 2, 4 puis 6 cellules cumulées : la borne est dépassée au 3e enregistrement.
    expect(p.records[2]!.cells).toEqual(['a', 'b']);
    // Fin de fichier atteinte juste sous la borne : pas de signal.
    expect(parseCsv('a;b\n'.repeat(2), ';', { maxTotalCells: 5 }).truncated).toBeUndefined();
    expect(parseCsv('a;b\n'.repeat(2), ';', { maxTotalCells: 4 }).truncated).toBeUndefined();
    // Reste sans valeur après la coupe : `blankTail`, comme pour `maxRecords`.
    const blank = parseCsv('a;b\n' + ';;\n'.repeat(10), ';', { maxTotalCells: 1 });
    expect(blank.truncated).toBe(true);
    expect(blank.blankTail).toBe(true);
  });

  it('lecture non bornée au-delà de la borne par défaut : refus VALIDATION, jamais tronqué en silence', () => {
    // 51 enregistrements de 100 000 cellules (borne par ligne non atteinte) : plus de 5 000 000 cellules au total.
    const record = `${'x;'.repeat(99_999)}x`;
    const text = `${record}\n`.repeat(51);
    try {
      parseCsv(text, ';');
      throw new Error('la lecture aurait dû être refusée');
    } catch (e) {
      expect(PosError.is(e)).toBe(true);
      expect((e as PosError).code).toBe('VALIDATION');
      expect((e as PosError).message).toContain('5\u202f000\u202f000 valeurs au total');
      expect((e as PosError).details).toMatchObject({ maxTotalCells: 5_000_000 });
    }
    // Avec `maxRecords`, la lecture bornée garde son signal `truncated` (aucun refus au total par défaut).
    const bounded = parseCsv('x\n'.repeat(10), ';', { maxRecords: 3 });
    expect(bounded.truncated).toBe(true);
  });
});

describe('lecture MPX bornée (IMPV-1)', () => {
  it('plus de maxRecords enregistrements : coupure signalée dans `cut` et `issues`, tables lues gardées', () => {
    // maxRecords = max(4 × maxRows, 20 000) : 20 000 ici ; records inconnus au-delà, valeurs non blanches.
    const text = `MPX,Prog,4.0,ANSI\n12,2,,,/\n30,Titre\n61,1,3,40\n${'75;x\n'.repeat(20_100)}`;
    const p = parseMpx(text, { ...PLANNING_LIMITS, maxRows: 4 });
    expect(p.cut.some((c) => c.includes('enregistrements lus'))).toBe(true);
    expect(p.issues.some((i) => i.message.includes('enregistrements lus'))).toBe(true);
    expect(p.title).toBe('Titre');
    expect(p.tasks.table.headers.length).toBeGreaterThan(0);
  });

  it('reste sans valeur après la borne (`blankTail`) : fichier lu comme complet, aucune coupure', () => {
    const text = `MPX,Prog,4.0,ANSI\n12,2,,,/\n30,Titre\n61,1,3,40\n${'\n'.repeat(21_000)}`;
    const p = parseMpx(text, { ...PLANNING_LIMITS, maxRows: 4 });
    expect(p.cut).toHaveLength(0);
    expect(p.title).toBe('Titre');
  });
});

describe("budget d'éléments de l'analyse complète d'une feuille (IMP-6)", () => {
  const WS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const read = (xml: string, maxElements: number) => readSheet(xml, [], new Set(), false, { maxElements });

  it('éléments imbriqués dans une ligne au-delà du budget : refus VALIDATION avant toute analyse', () => {
    const nested = '<x:a/>'.repeat(120);
    const xml = `<worksheet xmlns="${WS}"><sheetData><row r="1"><ext>${nested}</ext></row></sheetData></worksheet>`;
    try {
      read(xml, 100);
      throw new Error('la feuille aurait dû être refusée');
    } catch (e) {
      expect(PosError.is(e)).toBe(true);
      expect((e as PosError).code).toBe('VALIDATION');
      expect((e as PosError).message).toContain('éléments XML');
      expect((e as PosError).details).toMatchObject({ maxElements: 100 });
    }
  });

  it('feuille courante sous le budget : lecture inchangée', () => {
    const xml = `<worksheet xmlns="${WS}"><sheetData><row r="1"><c r="A1"><v>1</v></c><c r="B1"><v>x</v></c></row></sheetData></worksheet>`;
    expect(read(xml, 100).records).toEqual([{ line: 1, cells: ['1', 'x'] }]);
  });
});

describe('lignes comptées sans analyse, règle de la lecture complète (IMP-9)', () => {
  const WS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const XDR = 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing';

  it('enfants directs de `sheetData` de nom local `row` seulement : commentaires, ancrages et imbriqués ignorés', () => {
    const xml =
      `<worksheet xmlns="${WS}" xmlns:xdr="${XDR}"><sheetData>` +
      `<row r="1"><c/></row><row r="3"><c/></row><!-- <row r="9"/> --><ext><x:row r="7"/></ext>` +
      `</sheetData><xdr:worksheet><xdr:row r="2"/></xdr:worksheet></worksheet>`;
    expect(countSheetRows(xml, 10)).toBe(2);
    // Borne : comptage arrêté à limit + 1.
    expect(countSheetRows(xml, 1)).toBe(2);
    // Préfixe quelconque sur un enfant direct : même règle que la lecture complète (nom local `row`).
    const prefixed = `<worksheet xmlns="${WS}" xmlns:y="urn:y"><sheetData><y:row r="4"><y:c/></y:row></sheetData></worksheet>`;
    expect(countSheetRows(prefixed, 10)).toBe(1);
    // `sheetData` absent ou texte non sûr : limit + 1 (prudent).
    expect(countSheetRows(`<worksheet xmlns="${WS}"/>`, 10)).toBe(11);
  });

  it('lignes avant une ligne du tableur : attribut `r` ou numéro implicite, comme `readSheet`', () => {
    const xml = `<worksheet xmlns="${WS}"><sheetData><row r="1"><c/></row><row r="3"><c/></row><row><c/></row></sheetData></worksheet>`;
    expect(sheetRowsBefore(xml, 1)).toBe(0);
    expect(sheetRowsBefore(xml, 3)).toBe(1);
    // Sans `r` : numéro implicite (précédent + 1 = 4).
    expect(sheetRowsBefore(xml, 4)).toBe(2);
    // Ligne non trouvée : `line - 1` (comportement de l'ancien comptage).
    expect(sheetRowsBefore(xml, 5)).toBe(4);
    expect(sheetRowsBefore(xml, 99)).toBe(98);
  });
});

describe('colonne enregistrée retrouvée par nom normalisé seulement (MC17-EC58-7)', () => {
  it('signalée dans les problèmes du tableau lu, avec le nom enregistré et celui du fichier', () => {
    // En-têtes « Statut;statut;STATUT (2) » : la numérotation renomme « STATUT (2) » en « STATUT (2) (2) » ; la
    // connexion enregistrée sur « STATUT (2) » serait rapprochée de « statut (2) » en silence (MC16-EC58-2).
    const csv = 'Ref;Titre;Statut;statut;STATUT (2)\nr1;t;a;b;c\n';
    const f = readExchangeBytes(utf8(csv), 'csv', false, undefined, ['Référence', 'Titre', 'STATUT (2)']);
    expect(f).not.toBeNull();
    const found = f!.table.issues.filter((i) => i.message.includes('rapprochée'));
    expect(found).toHaveLength(1);
    expect(found[0]!.message).toContain('« STATUT (2) »');
    expect(found[0]!.message).toContain('« statut (2) »');
    expect(found[0]!.line).toBe(1);
  });

  it('correspondance exacte : aucun signalement (et colonne absente sans doublon : aucun signalement)', () => {
    const csv = 'Référence;Titre;Statut\nr1;t;a\n';
    const f = readExchangeBytes(utf8(csv), 'csv', false, undefined, ['Référence', 'Titre', 'Statut']);
    expect(f!.table.issues.filter((i) => i.message.includes('rapprochée'))).toHaveLength(0);
    // « Section » absente et sans homonyme normalisé : traitée par le plan (« sera ajoutée »), pas ici.
    const g = readExchangeBytes(utf8(csv), 'csv', false, undefined, ['Référence', 'Section']);
    expect(g!.table.issues.filter((i) => i.message.includes('rapprochée'))).toHaveLength(0);
  });
});
