/** D-711 à D-713 — calculs, couleurs selon la valeur et graphiques d'un modèle de classeur : grammaire fermée, résultats du tableur, zones qui suivent la liste. */
import { describe, expect, it } from 'vitest';
import { workbookDesignSchema, type SheetDesign, type SheetRuleDesign, type WorkbookDesign } from '../../src/core/contracts/api/documents-template-editor';
import { calcIssues, chartIssues, columnAdded, columnRemoved, columnZone, newChart, newRule, rowAdded, rowMoved, rowRemoved, ruleIssues } from '../../src/core/documents/template-compose';
import { DEFAULT_ACCENT, designParts } from '../../src/core/documents/template-design';
import { parseXml } from '../../src/core/documents/xml';
import { calcFormula, calcIssue, copiedDown, fileText, readCalc, readFileCalc, shiftCalc, swapLines } from '../../src/core/spreadsheets/calc';
import { withResults } from '../../src/core/spreadsheets/calc-results';
import { rulesXml } from '../../src/core/spreadsheets/sheet-rules';
import { CellStyles } from '../../src/core/spreadsheets/typed-cells';

const sheetOf = (rows: string[][], more: Partial<SheetDesign> = {}): SheetDesign => ({ name: 'Budget', widths: Array.from({ length: Math.max(...rows.map((r) => r.length)) }, () => 18), rows: rows.map((r) => r.map((text) => ({ text }))), ...more });
const book = (s: SheetDesign): WorkbookDesign => ({ kind: 'xlsx', accent: DEFAULT_ACCENT, sheets: [s] });
const partsOf = (d: WorkbookDesign) => Object.fromEntries(designParts(d).map((p) => [p.name, p.text]));

describe('calculs tapés (D-711)', () => {
  it.each([
    ['=B2-C2', 'IFERROR(B2-C2,"")'],
    ['=b2 * 20%', 'IFERROR(B2*20%,"")'],
    ['=(B2-C2)/B2', 'IFERROR((B2-C2)/B2,"")'],
    ['=B2-(C2-D2)', 'IFERROR(B2-(C2-D2),"")'],
    ['=B2*1,5', 'IFERROR(B2*1.5,"")'],
    ['=SOMME(B2:B4;D2;10)', 'SUM(B2:B4,D2,10)'],
    ['=NB.SI(B2:B4;"Fait")', 'COUNTIF(B2:B4,"Fait")'],
    ['=SOMME.SI(A2:A4;">=3";B2:B4)', 'SUMIF(A2:A4,">="&3,B2:B4)'],
    ['=NB.SI(B2:B4;"<01/03/2027")', 'COUNTIF(B2:B4,"<"&46447)'],
    ['=NB.SI(B2:B4;"8000,5")', 'COUNTIF(B2:B4,8000.5)'],
    ['=SI(B2=C2;"Égal";"dit ""non""")', 'IFERROR(IF(B2=C2,"Égal","dit ""non"""),"")'],
    ['=ARRONDI(MOYENNE(B2:B4);1)', 'IFERROR(ROUND(AVERAGE(B2:B4),1),"")'],
    ['=B2', 'B2'],
  ])('%s', (typed, file) => expect(calcFormula(typed, 9, 5, null)).toBe(file));

  it('comparer passe par une différence : un texte ne dépasse jamais un nombre ; sans « sinon », la case reste vide', () => {
    expect(calcFormula('=SI(C2>B2;"Dépassé")', 9, 5, null)).toBe('IFERROR(IF(C2-B2>0,"Dépassé",""),"")');
  });

  it.each(['=HYPERLINK("http://x";"y")', '=INDIRECT("A1")', "=SOMME('Autre'!B2)", '=Autre!B2', '=[1]Feuil1!A1', '=cmd|x!A1', '=WEBSERVICE("http://x")', '=B2&C2', '=SOMME(B2:B4', '=SOMME()', '=NB.SI("a";"b")', '=B2:B4', '=IFERROR(B2;0)', '=toString(1)', '=constructor(1)', '=1.5', '=SI(A1="{{x}}";1;2)', '='])('« %s » reste un texte, et l’écran le dit', (t) => {
    expect(readCalc(t)).toBeNull();
    expect(calcFormula(t, 1, 9, null)).toBeNull();
    expect(calcIssue(t, 1, 9, null)).toBeTruthy();
  });
  it('trop imbriqué ou trop long : refusé sans erreur', () => {
    expect(readCalc(`=${'('.repeat(900)}1${')'.repeat(900)}`)).toBeNull();
    expect(readCalc(`=${'-'.repeat(900)}1`)).toBeNull();
    expect(readCalc(`=${'1+'.repeat(3000)}1`)).toBeNull();
  });

  it('ligne d’une liste : la case de la ligne suit, le reste est fixe, une colonne entière se compte', () => {
    expect(calcFormula('=B6-C6', 6, 3, 6)).toBe('IFERROR(B6-C6,"")');
    expect(calcFormula('=B6*$B$2+B3', 6, 3, 6)).toBe('IFERROR(B6*$B$2+B$3,"")');
    expect(calcFormula('=B6/SOMME(B6:B6)', 6, 3, 6)).toBe('IFERROR(B6/SUM(B$6:B$1048576),"")');
    expect(calcFormula('=SOMME(A6:C6)', 6, 3, 6)).toBe('SUM(A6:C6)');
  });
  it('au-dessus d’une liste : une colonne entière, jamais la seule première ligne', () => {
    expect(calcFormula('=SOMME(B6;C6:C6)', 2, 3, 6)).toBe('SUM(B6:B1048576,C6:C1048576)');
    expect(calcIssue('=B6*2', 2, 3, 6)).toContain('=SOMME(B6)');
    expect(calcIssue('=SOMME(B8)', 2, 3, 6)).toContain('sous la ligne d’une liste');
    // Les lignes vides et « Aucun élément » ne comptent pas.
    expect(calcFormula('=NBVAL(B6:B6)', 2, 3, 6)).toBe('COUNTA(B6:B1048576)-COUNTIF(B6:B1048576,"Aucun élément")');
    expect(calcFormula('=NB.SI(B6:B6;"<>Fait")', 2, 3, 6)).toBe('COUNTIFS(B6:B1048576,"<>Fait",B6:B1048576,"<>",B6:B1048576,"<>Aucun élément")');
  });
  it('se compter soi-même, seul ou à plusieurs, est dit', () => {
    expect(calcIssue('=D6+1', 6, 3, 6)).toContain('se compte lui-même');
    expect(calcIssue('=SOMME(D6:D6)', 6, 3, 6)).toContain('se compte lui-même');
    expect(calcIssues(sheetOf([['=B2', ''], ['{{l.a}}', '=A1+1']])).map((x) => x.cell)).toEqual(['A1']);
    expect(calcIssues(sheetOf([['=SOMME(B2)', ''], ['{{l.a}}', '=A1+1']])).map((x) => x.cell)).toEqual(['A1', 'B2']);
    expect(calcIssue('=SOMME.SI(A2:A9;"x";B2:B4)', 1, 5, null)).toContain('même taille');
  });

  it('les calculs suivent les lignes et les colonnes, pas les textes entre guillemets', () => {
    expect(shiftCalc('=SI(B3>2;"B3";C1)', 'row', 1, 1)).toBe('=SI(B4>2;"B3";C1)');
    expect(shiftCalc('=B3+$C$4', 'column', 0, 1)).toBe('=C3+$D$4');
    expect(shiftCalc('=B3+C4', 'row', 2, -1)).toBe('=#REF!+C3');
    expect(calcIssue('=#REF!+C3', 9, 0, null)).toContain('case supprimée');
    expect(swapLines('=B3-C3+SOMME(B2:B4)', 2, 3)).toBe('=B4-C4+SOMME(B2:B4)');
    const s = sheetOf([['a', '1', '=B1*2'], ['b', '2', '=B2*2']]);
    expect(rowMoved(s, 0, 1).rows.map((r) => r[2]!.text)).toEqual(['=B1*2', '=B2*2']);
  });

  it('une formule recopiée plus bas : les lignes sans « $ » suivent', () => {
    const f = readFileCalc('IFERROR(B6/SUM(B$6:B$1048576),"B6")')!;
    expect(fileText(copiedDown(f, 3)!)).toBe('IFERROR(B9/SUM(B$6:B$1048576),"B6")');
    expect(copiedDown(readFileCalc('A1048576')!, 1)).toBeNull();
  });
});

describe('relecture', () => {
  it('une plage sous la ligne d’une liste est refusée', () => {
    expect(calcIssue('=SOMME(B5:B6)', 1, 0, 3)).toContain('sous la ligne d’une liste');
    expect(calcIssue('=SOMME(B2:B6)', 1, 0, 3)).toBeNull();
  });
  it('un nombre s’écrit sans exposant et se relit', () => {
    for (const n of [1e-7, 1.234567e-10, 1e21, 0.1]) {
      const text = fileText({ kind: 'number', value: n });
      expect(text).not.toContain('e');
      expect(Number(text)).toBe(n);
      expect(readFileCalc(text)).toEqual({ kind: 'number', value: n });
    }
  });
  it('une ligne déplacée emporte son graphique et un calcul précédé d’une espace', () => {
    const s = { ...sheetOf([['a', '1', ' =B1*2'], ['b', '3', '']]), charts: [{ form: 'column' as const, title: '', names: 'A1:A1', values: 'B1:B1', at: 'E2', size: 'medium' as const }] };
    expect(rowMoved(s, 0, 1).charts).toMatchObject([{ names: 'A2:A2', values: 'B2:B2' }]);
    expect(rowMoved(s, 0, 1).rows[1]![2]!.text).toContain('=B2*2');
    expect(rowAdded(s, 0).rows[1]![2]!.text).toContain('=B2*2');
  });
});

describe('résultats écrits', () => {
  const styles = () => new CellStyles(partsOf(book(sheetOf([['a']])))['xl/styles.xml']!);
  const result = (formula: string, cells = '') => {
    const xml = `<worksheet><sheetData>${cells}<row r="9"><c r="A9"><f>${formula.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</f></c></row></sheetData></worksheet>`;
    const m = /<c r="A9"([^>]*)>.*?<\/f>(?:<v>(.*?)<\/v>)?/.exec(withResults(xml, styles()).xml)!;
    return m[2] === undefined ? undefined : `${/t="(\w+)"/.exec(m[1]!)?.[1] ?? 'n'}:${m[2]}`;
  };
  const row = '<row r="1"><c r="A1"><v>10</v></c><c r="B1" t="inlineStr"><is><t>Fait</t></is></c><c r="C1"/><c r="D1" t="inlineStr"><is><t>3-4</t></is></c><c r="E1"><f>VLOOKUP(1,A1:B2,2)</f><v>7</v></c></row>';
  it.each([
    ['0.1+0.2', 'n:0.3'], ['0.3-0.2-0.1', 'n:0'], ['-2.5', 'n:-2.5'], ['ROUND(2.5,0)', 'n:3'], ['ROUND(-1.005,2)', 'n:-1.01'], ['ROUND(1250,-2)', 'n:1300'],
    ['IFERROR(A1/C1,"")', 'str:'], ['IFERROR(A1+B1,"non")', 'str:non'], ['IF(B1="fait","oui","non")', 'str:oui'], ['C1', 'n:0'], ['A1>5', 'b:1'],
    ['COUNTIF(A1:D1,"<>Fait")', 'n:3'], ['COUNTIF(A1:D1,"F*")', 'n:1'], ['SUMIF(B1:B1,"Fait",A1:A1)', 'n:10'], ['COUNTIF(B1:B1,"?a*t*")', 'n:1'], ['COUNTIF(B1:B1,"~*ait")', 'n:0'], ['A1*0.0000001', 'n:0.000001'],
    // Au moindre doute, le tableur calcule lui-même.
    ['A1+D1', undefined], ['E1+1', undefined], ['A9+1', undefined], ['A1/C1', undefined], ['SUM(E1:E1)', undefined], ['TODAY()', undefined],
  ])('%s → %s', (f, expected) => expect(result(f, row)).toBe(expected));

  it('plusieurs jokers sur un long texte ne figent rien', () => {
    const before = performance.now();
    expect(result('COUNTIF(A1:A1,"*a*a*a*a*a*b")', `<row r="1"><c r="A1" t="inlineStr"><is><t>${'a'.repeat(2000)}</t></is></c></row>`)).toBe('n:0');
    expect(performance.now() - before).toBeLessThan(2000);
  });
  it('un cumul sur chaque ligne d’une longue liste s’arrête, le reste garde son résultat', () => {
    const lines = Array.from({ length: 4000 }, (_, i) => `<row r="${i + 1}"><c r="A${i + 1}"><v>3</v></c><c r="B${i + 1}"><f>SUM(A$1:A${i + 1})</f></c><c r="C${i + 1}"><f>A${i + 1}*2</f></c></row>`).join('');
    expect(withResults(`<worksheet><sheetData>${lines}</sheetData></worksheet>`, styles()).xml.match(/A\d+\*2<\/f><v>6<\/v>/g)).toHaveLength(4000);
  });
  it('cinq mille lignes qui se comptent toutes : en quelques secondes, sans erreur de pile', () => {
    const lines = Array.from({ length: 5000 }, (_, i) => `<row r="${i + 1}"><c r="A${i + 1}"><v>1</v></c><c r="B${i + 1}"><f>A${i + 1}/SUM(A$1:A$1048576)</f></c><c r="C${i + 1}"><f>${i === 4999 ? '1' : `C${i + 2}+1`}</f></c></row>`).join('');
    const out = withResults(`<worksheet><sheetData>${lines}</sheetData></worksheet>`, styles());
    expect(out.xml.match(/<v>0\.0002<\/v>/g)).toHaveLength(5000);
  });
});

describe('couleurs selon la valeur (D-712)', () => {
  const formula = (rule: SheetRuleDesign, list: number | null = 6) => {
    const xml = rulesXml([rule], list, 4, '2B5797');
    parseXml(`<x>${xml}</x>`);
    return [/sqref="([^"]+)"/.exec(xml)?.[1], /<formula>(.*)<\/formula>/.exec(xml)?.[1]!.replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<')];
  };
  it('la règle va jusqu’en bas de la liste et compare chaque ligne à elle-même', () => {
    expect(formula({ on: 'C6:C6', when: 'above', value: '=B6' })).toEqual(['C6:C1048576', 'AND(ISNUMBER($C6),$C6-($B6)>0)']);
    expect(formula({ on: 'c6', when: 'above', value: '=$B$2*1,1', row: true })).toEqual(['A6:D1048576', 'AND(ISNUMBER($C6),$C6-($B$2*1.1)>0)']);
    expect(formula({ on: 'B2:B4', when: 'below', value: '1 000' }, null)).toEqual(['B2:B4', 'AND(ISNUMBER($B2),$B2-1000<0)']);
    expect(formula({ on: 'B2:C4', when: 'equal', value: 'Fait' }, null)).toEqual(['B2:C4', 'AND(B2<>"",B2="Fait")']);
    expect(formula({ on: 'B2', when: 'contains', value: 'a"b*' }, null)).toEqual(['B2', 'ISNUMBER(SEARCH("a""b~*",$B2))']);
  });
  it('un réglage incomplet est dit et n’écrit rien', () => {
    const s = sheetOf([['a', '1']], { rules: [{ on: '', when: 'bars' }, { on: 'B1', when: 'above', value: '' }, { on: 'B1', when: 'above', value: 'dix' }, { on: 'A1:B1', when: 'past', row: true }, { on: 'B1', when: 'equal', value: '{{x}}' }, { on: 'B1', when: 'equal', value: '=INDIRECT("A1")' }] });
    expect(ruleIssues(s).every((x) => typeof x === 'string')).toBe(true);
    expect(rulesXml(s.rules!, null, 2, '2B5797')).toBe('');
  });
  it('un classeur sans couleur ni graphique garde le même fichier qu’avant', () => {
    const parts = partsOf(book(sheetOf([['a', '1']])));
    expect(Object.keys(parts)).toHaveLength(6);
    expect(parts['xl/styles.xml']).not.toContain('dxfs');
  });
});

describe('graphiques (D-713)', () => {
  const s = sheetOf([['Poste', 'Prévu', 'Réel'], ['a', '1', '2'], ['b', '3', '4']]);
  for (const c of s.rows[0]!) c.look = 'header';
  it('proposé à droite du tableau, le suivant dessous ; relié à ses cases', () => {
    const one = newChart(s, 1, 1);
    expect(one).toMatchObject({ names: 'A2:A3', values: 'B2:B3', at: 'E2' });
    expect(newChart({ ...s, charts: [one] }, 1, 2)).toMatchObject({ values: 'C2:C3', at: 'E19' });
    const parts = partsOf(book({ ...s, charts: [{ ...one, values: 'B2:C3' }] }));
    for (const text of Object.values(parts)) parseXml(text!);
    expect(parts['xl/charts/chart1.xml']!.match(/<c:f>[^<]*/g)).toEqual(["<c:f>'Budget'!$B$1", "<c:f>'Budget'!$A$2:$A$3", "<c:f>'Budget'!$B$2:$B$3", "<c:f>'Budget'!$C$1", "<c:f>'Budget'!$A$2:$A$3", "<c:f>'Budget'!$C$2:$C$3"]);
    expect(parts['[Content_Types].xml']).toContain('/xl/charts/chart1.xml');
    expect(parts['xl/worksheets/sheet1.xml']).toContain('<drawing r:id="rId1"/></worksheet>');
  });
  it('un graphique impossible, ou qui cache des cases, est dit', () => {
    const chart = newChart(s, 1, 1);
    expect(chartIssues({ ...s, charts: [chart, { ...chart, names: 'A2:A2' }, { ...chart, form: 'pie', values: 'B2:C3' }, { ...chart, at: 'B2' }, { ...chart, values: 'x' }] }).map((x) => x !== null)).toEqual([false, true, true, true, true]);
  });
  it('couleurs et graphiques suivent les lignes et les colonnes', () => {
    const full = { ...s, rules: [{ ...newRule(s, 1, 1), value: '=C2' }], charts: [newChart(s, 1, 1)] };
    expect(rowAdded(full, 1)).toMatchObject({ rules: [{ on: 'B3:B4', value: '=C3' }], charts: [{ names: 'A3:A4', values: 'B3:B4', at: 'E3' }] });
    expect(rowRemoved(full, 2)).toMatchObject({ rules: [{ on: 'B2:B2' }], charts: [{ values: 'B2:B2' }] });
    expect(columnAdded(full, 0)).toMatchObject({ rules: [{ on: 'C2:C3', value: '=D2' }], charts: [{ names: 'B2:B3', at: 'F2' }] });
    expect(columnRemoved(full, 1)).toMatchObject({ rules: [], charts: [] });
  });
  it('colonne proposée : la ligne de la liste, sinon les cases qui se suivent sans l’en-tête', () => {
    expect(columnZone(sheetOf([['Total', ''], ['Poste', 'Prévu'], ['{{l.a}}', '{{l.b}}']]), 1, 1)).toBe('B3:B3');
    const headed = sheetOf([['Prévu'], ['1'], ['2'], [''], ['x']]);
    headed.rows[0]![0]!.look = 'header';
    expect([0, 1, 2].map((r) => columnZone(headed, r, 0))).toEqual(['A2:A3', 'A2:A3', 'A2:A3']);
    // En-tête collé sans aspect, puis total déjà posé.
    expect(columnZone(sheetOf([['Prévu'], ['10'], ['20'], ['=SOMME(A2:A3)']]), 1, 0)).toBe('A2:A3');
    expect(columnZone(sheetOf([['Matériel'], ['Formation']]), 0, 0)).toBe('A1:A2');
  });
  it('un titre ne reçoit pas de donnée ; vingt couleurs au plus', () => {
    const chart = newChart(s, 1, 1);
    expect(workbookDesignSchema.safeParse(book({ ...s, charts: [{ ...chart, title: '{{projet.nom}}' }] })).success).toBe(false);
    expect(workbookDesignSchema.safeParse(book({ ...s, rules: Array.from({ length: 21 }, () => newRule(s, 1, 1)) })).success).toBe(false);
  });
});

it.each(['=ARRONDI(B2)', '=ARRONDI(B2;1;2)', '=NB.SI(B2:B4)', '=NB.SI(B2:B4;"a";"b")', '=SI(B2)', '=SOMME.SI(A2:A4)'])('« %s » : le mauvais nombre de valeurs est refusé (VIT-10)', (t) => expect(readCalc(t)).toBeNull());
