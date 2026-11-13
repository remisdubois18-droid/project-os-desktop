/**
 * Chantier M — garde-fous des connecteurs sans réseau (MC11-M-4, MC11-R-2) : entité numérique hors plage dans une
 * réponse CalDAV, adresse avec identifiant refusée, fichier d'échange en UTF-16 (LE ou BE, avec ou sans marque) refusé.
 */
import { describe, expect, it } from 'vitest';
import { parseMultistatus } from '../../src/backend/modules/connectors/caldav';
import { EXCHANGE_FULL_SHEET_ROWS, EXCHANGE_MAX_RECORDS, readExchangeBytes, renderWorkbook, truncatedSheetProblem } from '../../src/backend/modules/connectors/files';
import { ZipWriter } from '../../src/backend/util/zip';
import { minimalWorkbook } from '../../src/core/connectors';
import { allowedUrl } from '../../src/backend/modules/connectors/remote';
import { CONNECTEUR_FICHIER_ILLISIBLE } from '../helpers/w4-6-textes';

const utf16 = (text: string, be: boolean, bom: boolean) => {
  const le = Buffer.from(text, 'utf16le');
  const body = be ? Buffer.from(le.map((_, i) => le[i ^ 1]!)) : le;
  return new Uint8Array(Buffer.concat([bom ? Buffer.from(be ? [0xfe, 0xff] : [0xff, 0xfe]) : Buffer.alloc(0), body]));
};

describe('garde-fous des connecteurs', () => {
  it('EC-58, MC18-M-1 et M-2 : tableur d’échange borné à 10 002 lignes (2 × (5 000 + 1)) et 500 colonnes ; classeur coupé avant l’analyse', () => {
    const big = /^Le fichier compte plus de 10\u202f002 lignes \(lignes vides comprises\) : il n’est pas analysé, car une connexion synchronise au plus 5\u202f000 lignes\. Supprimez les lignes vides inutiles, ou découpez-le en fichiers de 5\u202f000 lignes au plus\. Rien n’a été modifié\.$/;
    const bigSheet = /^La feuille compte des valeurs au-delà de 10\u202f002 lignes \(lignes vides ou seulement mises en forme comprises\) : elle n’est pas analysée, car une connexion synchronise au plus 5\u202f000 lignes\. Supprimez les lignes vides inutiles, ou découpez le fichier en feuilles de 5\u202f000 lignes au plus\. Rien n’a été modifié\.$/;
    const csv = (lines: number) => new TextEncoder().encode('Titre;Statut\r\n' + 'a;b\r\n'.repeat(lines - 1));
    expect(EXCHANGE_MAX_RECORDS).toBe(10_002);
    expect(readExchangeBytes(csv(EXCHANGE_MAX_RECORDS), 'csv', false)?.table.rows).toHaveLength(EXCHANGE_MAX_RECORDS - 1);
    expect(() => readExchangeBytes(csv(EXCHANGE_MAX_RECORDS + 1), 'csv', false)).toThrow(big);
    // Fichier de 9 Mo fait de lignes vides : des millions d'enregistrements, refusé à la borne.
    const t0 = Date.now();
    expect(() => readExchangeBytes(new Uint8Array(Buffer.alloc(9 * 1024 * 1024, 0x0a)), 'csv', false)).toThrow(big);
    expect(Date.now() - t0).toBeLessThan(5000);
    // 500 colonnes : lues ; 501 : refusées par la lecture commune (EC-58).
    const wide = (n: number) => new TextEncoder().encode(Array.from({ length: n }, (_, i) => `C${i + 1}`).join(';') + '\r\n' + 'x;'.repeat(n - 1) + 'x\r\n');
    expect(readExchangeBytes(wide(500), 'csv', false)?.table.headers).toHaveLength(500);
    expect(() => readExchangeBytes(wide(501), 'csv', false)).toThrow(/compte 501 colonnes : la limite est de 500/);
    // Classeur : même borne de lignes, à la ligne près (MC18-M-4, MU3).
    const book = (rows: string) => {
      const parts = minimalWorkbook('Feuille');
      parts['xl/worksheets/sheet1.xml'] = parts['xl/worksheets/sheet1.xml']!.replace('<sheetData/>', `<sheetData>${rows}</sheetData>`);
      const z = new ZipWriter(null);
      for (const [name, text] of Object.entries(parts)) z.add(name, Buffer.from(text, 'utf8'));
      z.finish();
      return new Uint8Array(z.bytes());
    };
    const cells = (n: number) => Array.from({ length: n }, (_, i) => `<row r="${i + 1}"><c r="A${i + 1}" t="inlineStr"><is><t>x</t></is></c></row>`).join('');
    expect(readExchangeBytes(book(cells(EXCHANGE_MAX_RECORDS)), 'xlsx', false)?.table.rows).toHaveLength(EXCHANGE_MAX_RECORDS - 1);
    // Feuille petite (au plus 8 Mio et 100 000 éléments `row`) : lue en entier, sans coupe (MC20-M-1) ; la limite de
    // 5 000 lignes de la synchronisation s'applique ensuite au plan.
    expect(readExchangeBytes(book(cells(EXCHANGE_MAX_RECORDS + 1)), 'xlsx', false)?.table.rows).toHaveLength(EXCHANGE_MAX_RECORDS);
    // Au-delà : coupe à 10 002 lignes ; une valeur après la coupe → refus.
    expect(EXCHANGE_FULL_SHEET_ROWS).toBe(100_000);
    expect(() => readExchangeBytes(book(cells(3) + '<row/>'.repeat(EXCHANGE_FULL_SHEET_ROWS) + `<row r="100010"><c r="A100010" t="inlineStr"><is><t>x</t></is></c></row>`), 'xlsx', false)).toThrow(bigSheet);
    // Classeur de quelques dizaines de Ko à 5 000 000 de lignes vides, avec un commentaire XML : coupé sans analyser la
    // feuille (MC18-M-1, MC19-M-1) ; aucune valeur après la coupe (`blankTail`, MC19-M-5) → lu comme une feuille vide.
    const tiny = book('<!-- c -->' + '<row/>'.repeat(5_000_000));
    expect(tiny.length).toBeLessThan(200_000);
    const t1 = Date.now();
    const empty = readExchangeBytes(tiny, 'xlsx', false)!;
    expect(Date.now() - t1).toBeLessThan(3000);
    expect(empty.table.rows).toHaveLength(0);
    expect(empty.workbook?.blankTail).toBe(true);
    // 3 lignes remplies, puis 20 000 lignes seulement mises en forme : feuille petite, lue en entier et réécrite (MC20-M-1).
    const styledRows = (n: number) => Array.from({ length: n }, (_, i) => `<row r="${i + 4}"><c r="A${i + 4}" s="0"/></row>`).join('');
    const small = readExchangeBytes(book(cells(3) + styledRows(20_000)), 'xlsx', false)!;
    expect(small.table.rows).toHaveLength(2);
    expect(small.workbook?.blankTail).toBeUndefined();
    expect(Buffer.from(renderWorkbook(small, [{ cells: ['y'], end: '' }], 'Feuille').bytes).length).toBeGreaterThan(0);
    // 120 000 lignes mises en forme : coupée, fin vide (`blankTail`) → lue ; rendue telle quelle s'il n'y a rien à écrire ;
    // réécriture refusée sinon (elle analyserait toute la feuille).
    const formatted = book(cells(3) + styledRows(120_000));
    const f = readExchangeBytes(formatted, 'xlsx', false)!;
    expect(f.table.rows).toHaveLength(2);
    expect(f.workbook?.blankTail).toBe(true);
    expect(Buffer.from(renderWorkbook(f, [], 'Feuille').bytes).equals(Buffer.from(formatted))).toBe(true);
    expect(() => renderWorkbook(f, [{ cells: ['y'], end: '' }], 'Feuille')).toThrow(truncatedSheetProblem({ sheet: 'Feuille' }));
    // Feuille petite (3,3 Mo, 80 003 lignes) dont les lignes mises en forme portent une cellule en colonne Z : la lecture
    // entière dépasserait 2 000 000 de cellules rendues → lecture coupée, fin vide, pas de refus (MC21-M-1).
    const farRows = Array.from({ length: 80_000 }, (_, i) => `<row r="${i + 4}"><c r="Z${i + 4}" s="0"/></row>`).join('');
    const far = readExchangeBytes(book(cells(3) + farRows), 'xlsx', false)!;
    expect(far.table.rows).toHaveLength(2);
    expect(far.workbook?.blankTail).toBe(true);
    // Raison exacte de la réécriture refusée : la borne de cellules, avec la cellule où elle est atteinte (MC22-M-1).
    expect(far.workbook?.cellLimitAt).toMatch(/^Z\d+$/);
    expect(() => renderWorkbook(far, [{ cells: ['y'], end: '' }], 'Feuille')).toThrow(
      new RegExp(`^La feuille « Feuille » est trop grande pour être réécrite : sa lecture entière dépasserait 2\u202f000\u202f000 cellules \\(atteinte à la cellule ${far.workbook!.cellLimitAt}\\), à cause de cellules mises en forme loin à droite sur des lignes vides\\.`),
    );
    // Cellule mise en forme en colonne GS (201e), puis XFD (dernière) : la coupe se resserre, lue (MC22-M-2).
    for (const col of ['GS', 'XFD']) {
      const rows = Array.from({ length: 20_000 }, (_, i) => `<row r="${i + 4}"><c r="${col}${i + 4}" s="0"/></row>`).join('');
      const w = readExchangeBytes(book(cells(3) + rows), 'xlsx', false)!;
      expect(w.table.rows, col).toHaveLength(2);
      expect(w.workbook?.blankTail, col).toBe(true);
      expect(w.workbook?.cellLimitAt, col).toMatch(new RegExp(`^${col}\\d+$`));
      // Une valeur après la coupe : refus, avec la vraie cause (borne de cellules).
      expect(() => readExchangeBytes(book(cells(3) + rows + `<row r="20010"><c r="A20010" t="inlineStr"><is><t>x</t></is></c></row>`), 'xlsx', false), col).toThrow(/^Feuille trop grande : plus de 2\s000\s000 cellules à lire/);
    }
    // Numéros de lignes qui sautent (300 lignes de données, puis lignes mises en forme en XFD à partir de la ligne 2 000) :
    // coupe juste avant l'élément `row` fautif, pas sous les données (MC23-M-1) ; grande feuille aussi (120 000 lignes).
    for (const n of [20_000, 120_000]) {
      const jump = Array.from({ length: n }, (_, i) => `<row r="${2000 + i}"><c r="XFD${2000 + i}" s="0"/></row>`).join('');
      const j = readExchangeBytes(book(cells(300) + jump), 'xlsx', false)!;
      expect(j.table.rows, String(n)).toHaveLength(299);
      expect(j.workbook?.blankTail, String(n)).toBe(true);
      expect(j.workbook?.cellLimitAt, String(n)).toMatch(/^XFD\d+$/);
    }
    // Écritures XML moins courantes après un saut : `r='N'`, blancs autour de `=`, numéro implicite (MC24-M-1).
    const variants: Record<string, (n: number) => string> = {
      quotes: (n) => `<row r='${n}'><c r="XFD${n}" s="0"/></row>`,
      spaces: (n) => `<row r = "${n}"><c r="XFD${n}" s="0"/></row>`,
      implicit: (n) => (n === 2000 ? `<row r="2000"><c r="XFD2000" s="0"/></row>` : `<row><c r="XFD${n}" s="0"/></row>`),
    };
    for (const [name, row] of Object.entries(variants)) {
      const jump = Array.from({ length: 20_000 }, (_, i) => row(2000 + i)).join('');
      const v = readExchangeBytes(book(cells(300) + jump), 'xlsx', false)!;
      expect(v.table.rows, name).toHaveLength(299);
      expect(v.workbook?.blankTail, name).toBe(true);
    }
    // `<row …>` cité dans un commentaire ou une section CDATA avant la ligne fautive : sauté, comme par la coupe
    // (MC25-M-1) ; avec et sans saut de numéros.
    for (const noise of ['<!-- <row r="999999"> -->', '<![CDATA[ <row r="999999"> ]]>', '<?pi <row r="999999"> ?>']) {
      for (const start of [301, 2000]) {
        const tail = Array.from({ length: 20_000 }, (_, i) => `<row r="${start + i}"><c r="XFD${start + i}" s="0"/></row>`).join('');
        const v = readExchangeBytes(book(cells(300).replace('</row>', `</row>${noise}`) + tail), 'xlsx', false)!;
        expect(v.table.rows, `${noise} ${start}`).toHaveLength(299);
        expect(v.workbook?.blankTail, `${noise} ${start}`).toBe(true);
      }
    }
    // 20 commentaires, CDATA ou instructions (sans `row` cité) avant la ligne fautive : jamais comptés ; s'ils l'étaient,
    // la coupe s'allongerait de 20 éléments et les 16 essais ne suffiraient plus (MC26-M-1, mutation MM16).
    for (const noise of ['<!-- c -->', '<![CDATA[ x ]]>', '<?pi x?>']) {
      const tail = Array.from({ length: 20_000 }, (_, i) => `<row r="${2000 + i}"><c r="XFD${2000 + i}" s="0"/></row>`).join('');
      const v = readExchangeBytes(book(cells(300).replace('</row>', `</row>${noise.repeat(20)}`) + tail), 'xlsx', false)!;
      expect(v.table.rows, noise).toHaveLength(299);
    }
    // Toute autre erreur de la lecture entière reste un refus (pas de reprise coupée, MC22-M-4).
    expect(() => readExchangeBytes(book(cells(3) + '<row r="9"><c r="A9"></row>'), 'xlsx', false)).toThrow(/n’est pas un classeur XLSX lisible/);
    // … même quand l'erreur est au-delà de la ligne 10 002, où une lecture coupée réussirait.
    expect(() => readExchangeBytes(book(cells(3) + '<row/>'.repeat(10_010) + '<row r="20000"><c r="A20000"></row>'), 'xlsx', false)).toThrow(/n’est pas un classeur XLSX lisible/);
    // Une valeur au-delà de la coupe reste refusée, avec la vraie cause (borne de cellules, MC22-M-1).
    expect(() => readExchangeBytes(book(cells(3) + farRows + `<row r="80010"><c r="A80010" t="inlineStr"><is><t>x</t></is></c></row>`), 'xlsx', false)).toThrow(/^Feuille trop grande : plus de 2\s000\s000 cellules à lire/);
    // Plus de 8 Mio décompressés, moins de 100 000 lignes : coupée aussi (borne de taille).
    const wideRows = Array.from({ length: 50_000 }, (_, i) => `<row r="${i + 4}">${Array.from({ length: 10 }, (_, k) => `<c r="${String.fromCharCode(65 + k)}${i + 4}" s="0"/>`).join('')}</row>`).join('');
    expect(Buffer.byteLength(wideRows)).toBeGreaterThan(8 * 1024 * 1024);
    expect(readExchangeBytes(book(cells(3) + wideRows), 'xlsx', false)?.workbook?.blankTail).toBe(true);
    // Une valeur au-delà de la coupe : refus.
    expect(() => readExchangeBytes(book(cells(3) + styledRows(120_000) + `<row r="120010"><c r="A120010" t="inlineStr"><is><t>x</t></is></c></row>`), 'xlsx', false)).toThrow(bigSheet);
  });

  it('MC11-M-4 : entité numérique hors plage gardée telle quelle (pas d’erreur brute), entité valable décodée', () => {
    const xml = '<d:multistatus xmlns:d="DAV:"><d:response><d:href>/cal/&#99999999;.ics</d:href><d:propstat><d:prop><d:getetag>&#34;e&#34;</d:getetag></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response></d:multistatus>';
    const r = parseMultistatus(xml);
    expect(r[0]).toMatchObject({ href: '/cal/&#99999999;.ics', etag: '"e"' });
  });

  it('MA4 : adresse désignée avec identifiant refusée, même origine', () => {
    const remote = { kind: 'caldav' as const, url: 'https://serveur.test/cal/p/', auth: 'basic' as const, username: 'a' };
    expect(allowedUrl(remote, 'https://pirate:x@serveur.test/cal/p/x.ics')).toMatch(/identifiant/);
    expect(allowedUrl(remote, 'https://serveur.test/cal/p/x.ics')).toBeNull();
    expect(allowedUrl(remote, 'http://serveur.test/cal/p/x.ics')).toMatch(/autre serveur/);
  });

  it('MC11-R-2 : fichier d’échange en UTF-16 refusé (LE et BE, avec et sans marque)', () => {
    const text = 'Référence;Titre\r\nA-1;Recenser les besoins\r\nA-2;Valider le cahier des charges\r\n'.repeat(20);
    for (const [be, bom] of [[false, true], [true, true], [false, false], [true, false]] as const) {
      expect(() => readExchangeBytes(utf16(text, be, bom), 'csv', false), `be=${be} bom=${bom}`).toThrow(CONNECTEUR_FICHIER_ILLISIBLE);
    }
    expect(readExchangeBytes(new TextEncoder().encode(text), 'csv', false)?.encoding).toBe('utf-8');
  });

  it('MC12-M-3 : UTF-16 sans marque au motif ambigu (majorité cyrillique) et fichier à octets nuls refusés', () => {
    const cyr = 'Ссылка;Название\r\nА-1;Собрать требования\r\nА-2;Утвердить техническое задание\r\n'.repeat(20);
    expect(() => readExchangeBytes(new Uint8Array(Buffer.from(cyr, 'utf16le')), 'csv', false)).toThrow(CONNECTEUR_FICHIER_ILLISIBLE);
    expect(() => readExchangeBytes(new Uint8Array([0x41, 0x3b, 0x42, 0x0d, 0x0a, 0x00, 0x43]), 'csv', false)).toThrow(CONNECTEUR_FICHIER_ILLISIBLE);
  });
});
