/**
 * EC-58 (MC18-R-1) : lecture d'une feuille XLSX bornée en lignes (`readSheet(..., { maxRows })`). La feuille est coupée
 * avant l'analyse XML : une feuille d'un million de lignes n'est plus analysée en entier. Résultat identique à la
 * lecture complète tronquée, signal `truncated` seulement s'il reste des lignes ; coupe refusée (lecture complète,
 * même résultat) si un commentaire, une section CDATA ou une instruction pourrait contenir « <row » comme texte.
 */
import { describe, expect, it } from 'vitest';
import { readSheet } from '../../src/core/imports';

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const sheet = (rows: string, opts: { prefix?: string; before?: string; after?: string } = {}) => {
  const p = opts.prefix ? `${opts.prefix}:` : '';
  const ns = opts.prefix ? `xmlns:${opts.prefix}="${NS}"` : `xmlns="${NS}"`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<${p}worksheet ${ns}><${p}dimension ref="A1"/>${opts.before ?? ''}<${p}sheetData>${rows}</${p}sheetData>${opts.after ?? ''}<${p}rowBreaks count="0"/></${p}worksheet>`;
};
const strings = ['Titre', 'Statut'];
const read = (xml: string, maxRows?: number) => readSheet(xml, strings, new Set(), false, maxRows === undefined ? {} : { maxRows });

/** Lignes variées : textes partagés, en ligne (avec « &lt;row » échappé), ligne vide auto-fermée, numéros sautés. */
function rows(n: number, prefix = ''): string {
  const p = prefix ? `${prefix}:` : '';
  let out = '';
  let r = 1;
  for (let i = 0; i < n; i++) {
    if (i % 5 === 3) out += `<${p}row r="${r}"/>`;
    else if (i % 5 === 1) out += `<${p}row r="${r}" spans="1:2"><${p}c r="A${r}" t="inlineStr"><${p}is><${p}t>texte &lt;row r="9"&gt; ${i}</${p}t></${p}is></${p}c></${p}row>`;
    else out += `<${p}row r="${r}"><${p}c r="A${r}" t="s"><${p}v>${i % 2}</${p}v></${p}c><${p}c r="B${r}"><${p}v>${i}</${p}v></${p}c></${p}row>`;
    r += i % 7 === 6 ? 3 : 1;
  }
  return out;
}

describe('feuille XLSX lue avec une borne de lignes (EC-58)', () => {
  it('résultat identique à la lecture complète tronquée, pour toute borne ; signal seulement s’il reste des lignes', () => {
    for (const prefix of ['', 'x']) {
      for (const n of [0, 1, 2, 7, 23]) {
        const xml = sheet(rows(n, prefix), { prefix: prefix || undefined, after: '<mergeCells count="1"><mergeCell ref="A1:B1"/></mergeCells>'.replace(/<(\/?)m/g, prefix ? `<$1${prefix}:m` : '<$1m') });
        const full = read(xml);
        expect(full.truncated).toBeUndefined();
        expect(full.records).toHaveLength(n);
        for (let k = 0; k <= n + 1; k++) {
          const cut = read(xml, k);
          expect(cut.records).toEqual(full.records.slice(0, k));
          expect(cut.issues).toEqual(full.issues.filter((i) => cut.records.some((r) => r.line === i.line)));
          expect(cut.truncated).toBe(n > k ? true : undefined);
          // `blankTail` : tronquée, et aucune ligne restante ne porte de valeur (les lignes i % 5 === 3 sont vides).
          const valueAfter = Array.from({ length: n }, (_, i) => i).some((i) => i >= k && i % 5 !== 3);
          expect(cut.blankTail).toBe(n > k && !valueAfter ? true : undefined);
        }
      }
    }
  });

  it('commentaire, instruction, CDATA : sautés (« <row » y est du texte), coupe faite, même résultat (MC19-M-1)', () => {
    const body = rows(9);
    for (const before of ['<!-- <row r="1"> -->', '<?pi <row ?>']) {
      const xml = sheet(body, { before });
      const full = read(xml);
      expect(full.records).toHaveLength(9);
      const cut = read(xml, 4);
      expect(cut.records).toEqual(full.records.slice(0, 4));
      expect(cut.truncated).toBe(true);
    }
  });

  it('instruction `<?xml-stylesheet` en tête, sans déclaration : jamais prise pour la déclaration (MC18-XLSX-2)', () => {
    const xml = sheet(rows(9)).replace(/^<\?xml[^>]*>\n/, '<?xml-stylesheet type="text/xsl" href="x.xsl"?>');
    expect(xml.startsWith('<?xml-stylesheet')).toBe(true);
    const full = read(xml);
    expect(full.records).toHaveLength(9);
    const cut = read(xml, 4);
    expect(cut.records).toEqual(full.records.slice(0, 4));
    expect(cut.truncated).toBe(true);
  });

  it('lignes seulement mises en forme après la borne : `truncated` et `blankTail` (MC19-R-1)', () => {
    // 4 000 lignes de valeurs puis lignes mises en forme jusqu'à 20 000 (styles, cellules vides stylées, auto-fermées).
    const parts: string[] = [];
    for (let r = 1; r <= 4000; r++) parts.push(`<row r="${r}"><c r="A${r}"><v>${r}</v></c></row>`);
    for (let r = 4001; r <= 20_000; r++) parts.push(r % 2 ? `<row r="${r}" s="1" customFormat="1"/>` : `<row r="${r}"><c r="A${r}" s="3"/><c r="B${r}" s="3"/></row>`);
    const body = parts.join('');
    const cut = read(sheet(body), 10_002);
    expect([cut.truncated, cut.blankTail]).toEqual([true, true]);
    expect(cut.records).toHaveLength(10_002);
    expect(cut.records.filter((r) => r.cells.some((c) => c !== ''))).toHaveLength(4000);
    // Extension d'Excel après `sheetData` (validation de données, `xm:f`) : pas une valeur de cellule.
    const XM = 'http://schemas.microsoft.com/office/excel/2006/main';
    const ext = `<extLst><ext uri="{CCE6A557-97BC-4b89-ADB6-D9C93CAAB3DF}" xmlns:xm="${XM}"><dataValidations><dataValidation><formula1><xm:f>Listes!$A$1:$A$5</xm:f></formula1></dataValidation></dataValidations></ext></extLst>`;
    expect(read(sheet(body, { after: ext }), 10_002).blankTail).toBe(true);
    // Valeur dans un commentaire après la borne : du texte, pas une valeur.
    expect(read(sheet(body + '<!-- <row r="20001"><c r="A20001"><v>1</v></c></row> -->'), 10_002).blankTail).toBe(true);
    // Une seule valeur après la borne, ou une formule sans valeur calculée : la fin n'est pas vide.
    for (const tail of ['<row r="20001"><c r="A20001"><v>1</v></c></row>', '<row r="20001"><c r="A20001"><f>A1+1</f></c></row>', '<row r="20001"><c r="A20001" t="inlineStr"><is><t>x</t></is></c></row>']) {
      const r = read(sheet(body + tail), 10_002);
      expect([r.truncated, r.blankTail]).toEqual([true, undefined]);
    }
  });

  it('sections dans `sheetData` qui citent `</sheetData>` ou `<row`, instruction `<?>` : coupe juste, `blankTail` juste ; DTD : repli (MC19-COORD-1 à -3)', () => {
    const r = (i: number) => `<row r="${i}"><c r="A${i}"><v>${i}</v></c></row>`;
    const body = [1, 2, 3].map(r).join('') + '<!-- </sheetData><row r="99"/> -->' + [4, 5].map(r).join('') + '<?pi </sheetData>?>' + r(6);
    const xml = sheet(body);
    const full = read(xml);
    expect(full.records.map((x) => x.line)).toEqual([1, 2, 3, 4, 5, 6]);
    for (let k = 0; k <= 6; k++) {
      const cut = read(xml, k);
      expect(cut.records).toEqual(full.records.slice(0, k));
      // Des valeurs suivent toujours la borne : jamais `blankTail`.
      expect([cut.truncated, cut.blankTail]).toEqual(k < 6 ? [true, undefined] : [undefined, undefined]);
    }
    // Ligne vide après la borne, puis un commentaire qui cite `</sheetData>`, puis une valeur : la fin n'est pas vide
    // (l'ancienne recherche de la fin s'arrêtait dans le commentaire et rendait `blankTail` vrai à tort).
    const fake = sheet(r(1) + '<row r="2"/>' + '<!-- </sheetData> -->' + r(3));
    expect([read(fake, 1).truncated, read(fake, 1).blankTail]).toEqual([true, undefined]);
    // Instruction sans cible après la borne, puis une valeur : la fin n'est pas vide.
    expect(read(sheet([1, 2].map(r).join('') + '<?>' + r(3)), 2).blankTail).toBeUndefined();
    // DTD : pas de coupe, l'analyseur refuse la feuille comme en lecture complète.
    const dtd = `<?xml version="1.0"?>\n<!DOCTYPE worksheet []>${sheet([1, 2, 3].map(r).join('')).replace(/^<\?xml[^>]*>\n/, '')}`;
    expect(() => read(dtd)).toThrow();
    expect(() => read(dtd, 1)).toThrow();
  });

  it('éléments `row` hors de `sheetData` (ancrages `xdr:row` des contrôles écrits par Excel) : jamais comptés (MC18-XLSX-1)', () => {
    const XDR = 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing';
    const anchors = Array.from({ length: 50 }, (_, k) => `<control shapeId="${k + 1}"><controlPr><anchor><from><xdr:col>1</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${k}</xdr:row><xdr:rowOff>0</xdr:rowOff></from></anchor></controlPr></control>`).join('');
    const xml = sheet(rows(30), { after: `<controls xmlns:xdr="${XDR}">${anchors}</controls>` });
    const full = read(xml);
    expect(full.records).toHaveLength(30);
    for (const k of [29, 30, 31, 40, 79, 80, 100]) {
      const cut = read(xml, k);
      expect(cut.records).toEqual(full.records.slice(0, k));
      expect(cut.truncated).toBe(k < 30 ? true : undefined);
    }
  });

  it.each([['', ''], ['x', ''], ['', 'commentaire']])('feuille d’un million de lignes (préfixe « %s », %s) : borne de 10 002 lignes lue sans analyser toute la feuille (MC19-M-1)', (prefix, comment) => {
    const p = prefix ? `${prefix}:` : '';
    const parts: string[] = [];
    for (let r = 1; r <= 1_100_000; r++) parts.push(`<${p}row r="${r}"><${p}c r="A${r}"><${p}v>${r}</${p}v></${p}c></${p}row>`);
    const xml = sheet(parts.join(''), { prefix: prefix || undefined, before: comment ? '<!-- feuille exportée -->' : '' });
    expect(xml.length).toBeGreaterThan(40_000_000);
    // Meilleure de trois lectures : une seule mesure prenait aussi l'aplatissement de la chaîne d'essai, le ramasse-miettes
    // du cas précédent et la concurrence de la suite complète (1570 ms au moment C MC58 ; seule : 700 à 900 ms au premier
    // appel, 100 à 270 ms ensuite). Une lecture complète reste au-delà du seuil à chaque passage (3,3 à 6,3 s au mieux de
    // trois, coupe désactivée) : la propriété vérifiée est inchangée.
    let ms = Infinity;
    let cut: ReturnType<typeof read> | undefined;
    for (let k = 0; k < 3; k++) {
      const t0 = performance.now();
      cut = read(xml, 10_002);
      ms = Math.min(ms, performance.now() - t0);
    }
    if (!cut) throw new Error('aucune lecture');
    expect(cut.records).toHaveLength(10_002);
    expect(cut.records.at(-1)).toEqual({ line: 10_002, cells: ['10002'] });
    expect(cut.truncated).toBe(true);
    // Lecture complète : plusieurs secondes et plus d'un gigaoctet (MC18-R-1) ; bornée : quelques centaines de ms au plus
    // (le balayage du texte reste linéaire, seule l'analyse XML est bornée ; revue MC58-COORD-2).
    expect(ms).toBeLessThan(1500);
  });
});
