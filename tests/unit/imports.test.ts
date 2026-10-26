/**
 * Logique pure de l'import (UC-06) : encodages, séparateurs, guillemets et lignes vides ; conversions par type de
 * champ sans correction silencieuse ; correspondances automatiques ; chemin de workflow ; rapprochement et doublons.
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { FieldDef } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { findType, findWorkflow } from '../../src/core/domain/method-model';
import { PosError } from '../../src/core/contracts/errors';
import {
  buildPlan,
  columnValueChoices,
  convertCell,
  countStatuses,
  decodeBytes,
  detectDelimiter,
  encodeWindows1252,
  importTargets,
  parseBoolean,
  parseCsv,
  parseDate,
  parseNumber,
  readTable,
  reportCsv,
  statePath,
  suggestMapping,
  dateStyles,
  isDateFormat,
  MAX_SHEET_CELLS,
  readSheet,
  serialToIso,
  sharedStrings,
  workbookSheets,
} from '../../src/core/imports';

const utf8 = (s: string) => new TextEncoder().encode(s);

describe('décodage', () => {
  it('UTF-8 sans BOM, avec BOM, Windows-1252 et UTF-16 LE sont reconnus', () => {
    expect(decodeBytes(utf8('Échéance;Réunion'))).toMatchObject({ text: 'Échéance;Réunion', encoding: 'utf-8', bom: false, detected: true });
    expect(decodeBytes(new Uint8Array([0xef, 0xbb, 0xbf, ...utf8('Été')]))).toMatchObject({ text: 'Été', encoding: 'utf-8', bom: true });
    const cp = encodeWindows1252('Échéance – coût 12 € « œuvre »');
    expect(decodeBytes(cp)).toMatchObject({ text: 'Échéance – coût 12 € « œuvre »', encoding: 'windows-1252', detected: true });
    const u16 = new Uint8Array([0xff, 0xfe, ...[...'Clé'].flatMap((c) => [c.charCodeAt(0), 0])]);
    expect(decodeBytes(u16)).toMatchObject({ text: 'Clé', encoding: 'utf-16le', bom: true });
  });

  it('l’encodage imposé est respecté', () => {
    const r = decodeBytes(utf8('Été'), 'windows-1252');
    expect(r.encoding).toBe('windows-1252');
    expect(r.text).toBe('Ã‰tÃ©');
    expect(r.detected).toBe(false);
  });
});

describe('lecture CSV', () => {
  it('guillemets, guillemets doublés, séparateur et retours à la ligne dans un champ, fins de ligne mixtes', () => {
    const text = 'Titre;Description\r\n"Préparer ""le"" comité";"Ligne 1\r\nLigne 2; suite"\n\nSimple;\r"Fin";x';
    const r = parseCsv(text, ';');
    expect(r.issues).toEqual([]);
    expect(r.records).toEqual([
      { line: 1, cells: ['Titre', 'Description'] },
      { line: 2, cells: ['Préparer "le" comité', 'Ligne 1\nLigne 2; suite'] },
      { line: 4, cells: [''] },
      { line: 5, cells: ['Simple', ''] },
      { line: 6, cells: ['Fin', 'x'] },
    ]);
    // Option `raw` (NOUVEAU-J-4) : texte exact et fin de ligne de chaque enregistrement ; leur concaténation redonne le fichier.
    const raw = parseCsv(text, ';', { raw: true }).records;
    expect(raw.map((x) => [x.raw, x.end])).toEqual([
      ['Titre;Description', '\r\n'],
      ['"Préparer ""le"" comité";"Ligne 1\r\nLigne 2; suite"', '\n'],
      ['', '\n'],
      ['Simple;', '\r'],
      ['"Fin";x', ''],
    ]);
    expect(raw.map((x) => x.raw! + x.end!).join('')).toBe(text);
    expect(raw.map((x) => x.cells)).toEqual(r.records.map((x) => x.cells));
    const spaced = ' "libre" ;  x \n';
    expect(parseCsv(spaced, ';', { raw: true }).records.map((x) => x.raw! + x.end!).join('')).toBe(spaced);
  });

  it('un guillemet jamais refermé est signalé avec sa ligne', () => {
    const r = parseCsv('a;b\n"ouvert;x\ny;z', ';');
    expect(r.issues[0]!.message).toContain('ligne 2');
  });

  it('détecte le point-virgule, la virgule et la tabulation', () => {
    expect(detectDelimiter('Titre;Échéance;Montant\nA;01/02/2026;1,5\nB;;2,5\n').delimiter).toBe(';');
    expect(detectDelimiter('Title,Due,Amount\nA,2026-01-02,1.5\n"B, bis",,2\n').delimiter).toBe(',');
    expect(detectDelimiter('Titre\tÉchéance\nA\t01/02/2026\n').delimiter).toBe('\t');
  });

  it('tableau : lignes vides comptées, en-têtes vides et doublons nommés, valeurs hors colonne signalées', () => {
    const t = readTable('\nTitre;;Titre;\nA;1;2\n\n;;\nB;1;2;3;4\nC\n', ';');
    expect(t.headers).toEqual(['Titre', 'Colonne 2', 'Titre (2)']);
    expect(t.headerLine).toBe(2);
    expect(t.emptyLines).toBe(3);
    expect(t.rows.map((r) => r.cells)).toEqual([
      ['A', '1', '2'],
      ['B', '1', '2'],
      ['C', '', ''],
    ]);
    expect(t.rows[1]!.issue).toContain('« 3 », « 4 »');
    expect(t.rows[0]!.issue).toBeNull();
  });
});

describe('classeur XLSX (feuille simple)', () => {
  it('numéros de série de date (systèmes 1900 et 1904), heure conservée pour être refusée', () => {
    expect(serialToIso(46266, false)).toBe('2026-09-01');
    expect(serialToIso(1, false)).toBe('1900-01-01');
    expect(serialToIso(59, false)).toBe('1900-02-28');
    expect(serialToIso(60, false)).toBe('1900-02-29');
    expect(serialToIso(61, false)).toBe('1900-03-01');
    expect(serialToIso(0, true)).toBe('1904-01-01');
    expect(serialToIso(46266.5, false)).toBe('2026-09-01 12:00:00');
    expect(parseDate(serialToIso(46266.5, false)).ok).toBe(false);
  });

  it('formats de date : jetons jour ou année hors texte cité', () => {
    expect(isDateFormat('dd/mm/yyyy')).toBe(true);
    expect(isDateFormat('[$-40C]d mmmm yyyy;@')).toBe(true);
    expect(isDateFormat('#,##0.00" days"')).toBe(false);
    expect(isDateFormat('0.00%')).toBe(false);
    expect(isDateFormat('[h]:mm')).toBe(false);
    const styles =
      '<styleSheet xmlns="x"><numFmts><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="0.0&quot; d&quot;"/></numFmts>' +
      '<cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="165"/><xf numFmtId="4"/></cellXfs></styleSheet>';
    expect([...dateStyles(styles)]).toEqual([1, 2]);
  });

  it('feuilles, textes partagés enrichis, types de cellules, colonnes vides et lignes sautées', () => {
    const wb = workbookSheets(
      '<x:workbook xmlns:x="m" xmlns:r="rel"><x:workbookPr date1904="1"/><x:sheets><x:sheet name="Suivi" sheetId="1" r:id="rId2"/><x:sheet name="Notes" sheetId="2" r:id="rId1"/></x:sheets></x:workbook>',
      '<Relationships><Relationship Id="rId1" Target="worksheets/sheet2.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet1.xml"/></Relationships>',
    );
    expect(wb).toEqual({ date1904: true, sheets: [{ name: 'Suivi', path: 'xl/worksheets/sheet1.xml' }, { name: 'Notes', path: 'xl/worksheets/sheet2.xml' }] });
    const strings = sharedStrings('<sst><si><r><t>Ti</t></r><r><t>tre</t></r><rPh><t>X</t></rPh></si><si><t>A &amp; B</t></si></sst>');
    expect(strings).toEqual(['Titre', 'A & B']);
    const sheet =
      '<worksheet><sheetData>' +
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>' +
      '<row r="3"><c r="A3" t="inlineStr"><is><t>En ligne</t></is></c><c r="B3" s="1"><v>46266</v></c><c r="C3"><v>3.5</v></c><c r="D3" t="b"><v>1</v></c><c r="E3" t="e"><v>#N/A</v></c><c r="F3" t="str"><f>A1</f><v>calculé</v></c></row>' +
      '</sheetData></worksheet>';
    const r = readSheet(sheet, strings, new Set([1]), false);
    expect(r.issues).toEqual([]);
    expect(r.records).toEqual([
      { line: 1, cells: ['Titre', '', 'A & B'] },
      { line: 3, cells: ['En ligne', '2026-09-01', '3.5', 'VRAI', '#N/A', 'calculé'] },
    ]);
  });

  it('feuille trop grande refusée avant d’épuiser la mémoire (cellules vides intercalées comprises ; revue M2-L-2)', () => {
    // 200 lignes dont la seule cellule est en colonne XFD : 200 × 16 384 cases > MAX_SHEET_CELLS.
    const rows = Array.from({ length: 200 }, (_, i) => `<row r="${i + 1}"><c r="XFD${i + 1}"><v>1</v></c></row>`).join('');
    const started = Date.now();
    let error: unknown;
    try {
      readSheet(`<worksheet><sheetData>${rows}</sheetData></worksheet>`, [], new Set(), false);
    } catch (e) {
      error = e;
    }
    expect(Date.now() - started).toBeLessThan(2000);
    expect(PosError.is(error) && error.code).toBe('VALIDATION');
    expect((error as Error).message).toMatch(/^Feuille trop grande : plus de 2\D?000\D?000 cellules à lire \(atteint à la ligne 123, cellule XFD123\)/);
    expect(MAX_SHEET_CELLS).toBe(2_000_000);
    // La borne compte les cases rendues, pas les cellules écrites : exactement la limite passe, une de plus est refusée.
    const three = '<worksheet><sheetData><row r="1"><c r="C1"><v>1</v></c></row><row r="2"><c r="A2"><v>2</v></c></row></sheetData></worksheet>';
    expect(readSheet(three, [], new Set(), false, { maxCells: 4 }).records.map((x) => x.cells)).toEqual([['', '', '1'], ['2']]);
    expect(() => readSheet(three, [], new Set(), false, { maxCells: 3 })).toThrow(/Feuille trop grande/);
  });

  it('classeur imbriqué très profondément : feuille lue sans dépasser la pile, parties compagnons refusées au-delà de 256 niveaux (revue M2R2-L-6, borne SEC-E-2)', () => {
    const deep = (inner: string) => `${'<x:g>'.repeat(20_000)}${inner}${'</x:g>'.repeat(20_000)}`;
    const sheet = `<worksheet>${deep('')}<sheetData><row r="1"><c r="A1" t="inlineStr"><is>${deep('<t>un</t>')}<t>deux</t></is></c></row></sheetData></worksheet>`;
    // La feuille reste lue dans l'ordre du document : parcours itératif et budget de cellules (M2R2-L-6, IMP-6).
    expect(readSheet(sheet, [], new Set(), false).records).toEqual([{ line: 1, cells: ['undeux'] }]);
    // Les parties compagnons appliquent depuis SEC-E-2 le garde de profondeur des documents (256 niveaux) :
    // un classeur imbriqué si profondément est « anormal ou fabriqué » — refus expliqué avant analyse,
    // toujours jamais d'erreur de pile. Une imbrication réaliste est lue comme avant.
    expect(() =>
      workbookSheets(
        `<workbook xmlns:r="rel">${deep('<sheets><sheet name="Profonde" r:id="rId1"/></sheets>')}</workbook>`,
        '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
      ),
    ).toThrow(/partie xl\/workbook\.xml contient des éléments imbriqués sur plus de 256 niveaux/);
    expect(
      workbookSheets(
        '<workbook xmlns:r="rel"><sheets><sheet name="Normale" r:id="rId1"/></sheets></workbook>',
        '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
      ).sheets,
    ).toEqual([{ name: 'Normale', path: 'xl/worksheets/sheet1.xml' }]);
  });
});

describe('conversions', () => {
  it('nombres français et internationaux ; refus explicites', () => {
    for (const [raw, n] of [
      ['1234', 1234],
      ['1 234,5', 1234.5],
      ['1 234 567,25', 1234567.25],
      ['12,5', 12.5],
      ['12.5', 12.5],
      ['1.234,5', 1234.5],
      ['1,234.5', 1234.5],
      ['-3', -3],
      ['1 500 €', 1500],
      ['1,5E+3', 1500],
    ] as const) {
      expect(parseNumber(raw)).toEqual({ ok: true, value: n });
    }
    for (const raw of ['12 %', 'douze', '1,2,3.4.5', '12a', '1 23']) expect(parseNumber(raw).ok).toBe(false);
  });

  it('dates JJ/MM/AAAA et ISO ; refus des dates ambiguës ou inexistantes', () => {
    expect(parseDate('05/03/2026')).toEqual({ ok: true, value: '2026-03-05' });
    expect(parseDate('5/3/2026')).toEqual({ ok: true, value: '2026-03-05' });
    expect(parseDate('05.03.2026')).toEqual({ ok: true, value: '2026-03-05' });
    expect(parseDate('2026-03-05')).toEqual({ ok: true, value: '2026-03-05' });
    expect(parseDate('2026-03-05T00:00:00')).toEqual({ ok: true, value: '2026-03-05' });
    expect(parseDate('05/03/2026 00:00')).toEqual({ ok: true, value: '2026-03-05' });
    const bad = (raw: string) => {
      const r = parseDate(raw);
      return r.ok ? '' : r.error;
    };
    expect(bad('31/02/2026')).toContain('n’existe pas');
    expect(bad('05/03/26')).toContain('deux chiffres');
    expect(bad('05/03/2026 14:30')).toContain('heure');
    expect(bad('mars 2026')).toContain('non reconnue');
    expect(bad('03/25/2026')).toContain('n’existe pas');
  });

  it('booléens', () => {
    expect(parseBoolean('Oui')).toEqual({ ok: true, value: true });
    expect(parseBoolean('FAUX')).toEqual({ ok: true, value: false });
    expect(parseBoolean('0')).toEqual({ ok: true, value: false });
    expect(parseBoolean('peut-être').ok).toBe(false);
  });

  const enumDef: FieldDef = {
    key: 'priorite',
    label: 'Priorité',
    type: 'enum',
    options: [
      { key: 'basse', label: 'Basse' },
      { key: 'haute', label: 'Haute' },
    ],
  };
  it('options par libellé ou clé ; option inconnue signalée ; correspondance humaine appliquée', () => {
    expect(convertCell(enumDef, ' HAUTE ')).toMatchObject({ value: 'haute', display: 'Haute', error: null });
    const unknown = convertCell(enumDef, 'Urgente');
    expect(unknown.error).toContain('option inconnue « Urgente »');
    expect(unknown.unknown).toEqual(['Urgente']);
    expect(convertCell(enumDef, 'Urgente', { valueMap: { Urgente: 'haute' } })).toMatchObject({ value: 'haute', error: null });
    expect(convertCell(enumDef, 'Urgente', { valueMap: { Urgente: '' } })).toMatchObject({ value: null, error: null });
    const multi: FieldDef = { ...enumDef, key: 'tags', type: 'multienum' };
    expect(convertCell(multi, 'Basse; haute').value).toEqual(['basse', 'haute']);
    expect(convertCell(multi, 'Basse, Moyenne').error).toContain('« Moyenne »');
  });

  it('valeurs lues d’une colonne de choix et leurs correspondances : règle commune (NOUVEAU-J-1)', () => {
    const values = [{ key: 'basse', label: 'Basse' }, { key: 'haute', label: 'Haute' }];
    const found = columnValueChoices([' Haute', 'Urgente', '', 'haute ', 'Urgente;Basse', 'Faible'], values, { multi: false, human: { Urgente: 'haute', Faible: '' } });
    expect(found).toEqual([
      { raw: 'Haute', count: 1, automatic: 'haute', chosen: null, resolved: 'haute' },
      { raw: 'Urgente', count: 1, automatic: null, chosen: 'haute', resolved: 'haute' },
      { raw: 'haute', count: 1, automatic: 'haute', chosen: null, resolved: 'haute' },
      { raw: 'Urgente;Basse', count: 1, automatic: null, chosen: null, resolved: undefined },
      { raw: 'Faible', count: 1, automatic: null, chosen: '', resolved: null },
    ]);
    const multi = columnValueChoices(['Urgente;Basse', 'basse | Autre'], values, { multi: true });
    expect(multi.map((c) => [c.raw, c.count, c.resolved])).toEqual([['Urgente', 1, undefined], ['Basse', 1, 'basse'], ['basse', 1, 'basse'], ['Autre', 1, undefined]]);
  });

  it('personnes, textes, URL, nombres bornés, références', () => {
    expect(convertCell({ key: 'r', label: 'Responsable', type: 'person' }, '  Camille Martin ').value).toBe('Camille Martin');
    expect(convertCell({ key: 'u', label: 'Lien', type: 'url' }, 'intranet/page').error).toContain('http');
    expect(convertCell({ key: 'n', label: 'Charge', type: 'number', min: 0 }, '-2').error).toContain('≥ 0');
    expect(convertCell({ key: 'd', label: 'Description', type: 'longtext' }, ' a\r\nb ').value).toBe('a\nb');
    const ref: FieldDef = { key: 'dep', label: 'Dépend de', type: 'reference', refType: 'action' };
    const lookupRef = (r: string) => (r.toUpperCase() === 'A-1' ? { id: 'id-1', typeKey: 'action' } : r.toUpperCase() === 'D-1' ? { id: 'id-2', typeKey: 'decision' } : null);
    expect(convertCell(ref, 'a-1', { lookupRef })).toMatchObject({ value: 'id-1', error: null });
    expect(convertCell(ref, 'D-1', { lookupRef }).error).toContain('type attendu');
    expect(convertCell(ref, 'A-9', { lookupRef }).error).toContain('aucun élément');
  });
});

describe('correspondances et workflow', () => {
  const action = findType(simpleMethod, 'action')!;
  const targets = importTargets(simpleMethod, action);

  it('cibles : titre, référence, statut, champs saisissables (pas les champs calculés)', () => {
    const keys = targets.map((t) => t.key);
    expect(keys.slice(0, 3)).toEqual(['title', 'ref', 'state']);
    expect(keys).not.toContain('externalKey'); // connecteurs : cible demandée seulement par l’assistant d’import
    expect(keys).toContain('field:echeance');
    expect(keys).not.toContain('field:duree');
  });

  it('propose par libellé, clé ou synonyme générique, chaque cible une seule fois', () => {
    expect(suggestMapping(['Intitulé', 'ÉCHÉANCE', 'Statut', 'Responsable', 'priorite', 'Commentaire', 'Titre'], targets)).toEqual([
      'title',
      'field:echeance',
      'state',
      'field:responsable',
      'field:priorite',
      '',
      '',
    ]);
  });

  it('chemin de workflow : libre, déclaré, inatteignable', () => {
    const free = findWorkflow(simpleMethod, 'action')!;
    expect(statePath(free, 'a_faire', 'terminee')).toEqual(['terminee']);
    const pilotage = pilotageSimpleMethod();
    const risk = findWorkflow(pilotage, 'risque')!;
    expect(statePath(risk, 'identifie', 'en_traitement')).toEqual(['en_traitement']);
    const achat = findWorkflow(pilotage, 'ligne_budgetaire')!;
    expect(statePath(achat, 'demande', 'payee')).toEqual(['commandee', 'receptionnee', 'payee']);
    expect(statePath(achat, 'payee', 'demande')).toBeNull();
    expect(statePath(achat, 'demande', 'demande')).toEqual([]);
  });
});

describe('plan d’import', () => {
  const action = findType(simpleMethod, 'action')!;
  const existing: Item[] = [
    item('i1', 'A-1', 'Recenser les besoins', { responsable: 'Camille' }, 'en_cours'),
    item('i2', 'A-2', 'Rédiger le cahier des charges', {}, 'a_faire'),
    item('i3', 'A-3', 'Former les agents', {}, 'a_faire'),
    item('i4', 'A-4', 'Former les agents', {}, 'a_faire'),
  ];
  const csv = [
    'Réf;Titre;Responsable;Échéance;Priorité;Statut',
    'A-1;Recenser les besoins;Camille;15/10/2026;Haute;En cours',
    ';recenser les BESOINS;;;;',
    ';Installer les postes;Dominique;31/02/2026;Normale;Terminée',
    ';Choisir le prestataire;Alex;01/12/2026;Urgente;Validée',
    ';Former les agents;;;;',
    'X-9;Migrer les données;;2026-11-30;;',
    ';Publier la charte;;;;',
    ';Publier la charte;;;;',
  ].join('\n');
  const plan = (settings = {}) =>
    buildPlan({ table: readTable(csv, ';'), def: simpleMethod, type: action, existing, currentPhase: null, settings, fileName: 'suivi.csv' });

  it('conversions, erreurs localisées, rapprochement par référence et par titre, doublons', () => {
    const p = plan();
    expect(p.problems).toEqual([]);
    expect(p.columns.map((c) => c.target)).toEqual(['ref', 'title', 'field:responsable', 'field:echeance', 'field:priorite', 'state']);
    const [r1, r2, r3, r4, r5, r6, r7, r8] = p.rows;
    // Ligne 2 : rapprochée par référence ; changements listés (échéance, priorité), le statut ne change pas.
    expect(r1!.match).toMatchObject({ ref: 'A-1', by: 'ref' });
    expect(r1!.status).toBe('update');
    expect(r1!.changes.map((c) => `${c.label}:${c.before}→${c.after}`)).toEqual(['Échéance:→15/10/2026', 'Priorité:→Haute']);
    // Ligne 3 : même objet par le titre → doublon de la ligne 2, ignorée par défaut.
    expect(r2!.duplicateOf).toBe(2);
    expect(r2!.decision).toBe('skip');
    // Ligne 4 : date inexistante → erreur localisée, jamais corrigée.
    expect(r3!.status).toBe('error');
    expect(r3!.errors[0]).toMatchObject({ column: 'Échéance' });
    expect(r3!.errors[0]!.message).toContain('31/02/2026');
    // Ligne 5 : option et statut inconnus → erreurs, et correspondances à choisir.
    expect(r4!.status).toBe('error');
    expect(r4!.errors.map((e) => e.column)).toEqual(['Priorité', 'Statut']);
    expect(p.valueChoices.filter((c) => c.mappedTo === null).map((c) => `${c.targetLabel}:${c.raw}`)).toEqual(['Priorité:Urgente', 'Statut:Validée']);
    expect(p.valueChoices.find((c) => c.raw === 'En cours')).toMatchObject({ automatic: 'en_cours', mappedTo: 'en_cours' });
    // Ligne 6 : titre porté par deux objets → aucun rapprochement proposé.
    expect(r5!.match).toBeNull();
    expect(r5!.ambiguous).toHaveLength(2);
    expect(r5!.decision).toBe('create');
    // Ligne 7 : référence inconnue → création, référence d'origine gardée dans la provenance.
    expect(r6!.decision).toBe('create');
    expect(r6!.sourceLabel).toBe('suivi.csv, ligne 7 (référence d’origine « X-9 »)');
    expect(r6!.warnings[0]).toContain('X-9');
    // Lignes 8 et 9 : doublon dans le fichier.
    expect(r7!.decision).toBe('create');
    expect(r8!.duplicateOf).toBe(8);
    expect(countStatuses(p.rows)).toEqual({ create: 3, update: 1, unchanged: 0, skip: 2, error: 2 });
    // Avertissements codés (NOUVEAU-J-3) : mêmes textes que `warnings`, dans le même ordre.
    for (const r of p.rows) expect(r.warningDetails.map((w) => w.message)).toEqual(r.warnings);
    expect(r2!.warningDetails.map((w) => w.code)).toEqual(['duplicate_title']);
    expect(r5!.warningDetails.map((w) => w.code)).toEqual(['ambiguous_title']);
    expect(r6!.warningDetails.map((w) => w.code)).toEqual(['unknown_ref']);
    expect(r8!.warningDetails.map((w) => w.code)).toEqual(['duplicate_title']);
  });

  it('avertissements codés : référence d’un autre type, même titre avec une autre référence', () => {
    const other: Item[] = [...existing, { ...item('d1', 'D-1', 'Choisir un outil', {}, 'a_faire'), typeKey: findType(simpleMethod, 'decision')!.key }];
    const text = ['Réf;Titre', 'D-1;Une action', 'B-1;Publier la charte', 'B-2;Publier la charte'].join('\n');
    const p = buildPlan({ table: readTable(text, ';'), def: simpleMethod, type: action, existing: other, currentPhase: null, settings: {}, fileName: 'x.csv' });
    expect(p.rows[0]!.warningDetails.map((w) => w.code)).toEqual(['other_type_ref', 'unknown_ref']);
    expect(p.rows[2]!.warningDetails.map((w) => w.code)).toEqual(['unknown_ref', 'same_title_other_ref']);
  });

  it('les correspondances de valeurs et les décisions humaines sont appliquées', () => {
    const p = plan({
      valueMappings: { 'field:priorite': { Urgente: 'haute' }, state: { Validée: 'terminee' } },
      decisions: { '1': 'update', '7': 'create', '0': 'create' },
    });
    const r4 = p.rows[3]!;
    expect(r4.status).toBe('create');
    expect(r4.patch).toMatchObject({ priorite: 'haute', responsable: 'Alex', echeance: '2026-12-01' });
    expect(r4.state).toEqual({ key: 'terminee', label: 'Terminée', steps: ['Terminée'] });
    expect(p.rows[1]!.decision).toBe('update');
    expect(p.rows[1]!.status).toBe('unchanged');
    expect(p.rows[7]!.decision).toBe('create');
    expect(p.rows[0]!.decision).toBe('create');
  });

  it('une décision non permise est remplacée par la décision proposée ; problèmes bloquants', () => {
    expect(plan({ decisions: { '5': 'update' } }).rows[5]!.decision).toBe('create');
    const p = plan({ mapping: ['', '', 'field:responsable', 'field:responsable', '', ''] });
    expect(p.problems.join(' ')).toContain('associé à 2 colonnes');
    expect(p.problems.join(' ')).toContain('Associez une colonne au titre');
    expect(plan({ mapping: ['ref'] }).problems[0]).toContain('proposées à nouveau');
  });

  it('compte rendu CSV', () => {
    const text = reportCsv({
      id: 'b',
      projectId: 'p',
      kind: 'items',
      typeKey: 'action',
      typeLabel: 'Action',
      fileName: 'suivi.csv',
      fileSha256: 'abc',
      size: 10,
      encoding: 'utf-8',
      delimiter: ';',
      storedPath: null,
      counts: { created: 1, updated: 0, unchanged: 0, skipped: 0, error: 1 },
      createdAt: '2026-09-26T10:00:00.000Z',
      createdBy: 'Camille',
      revertedAt: null,
      revertedBy: null,
      revertReason: null,
      revertible: { ok: true, reasons: [] },
      settings: {},
      decisionConfirmation: { count: 1, confirmedBy: 'Camille', confirmedAt: '2026-09-26T10:00:00.000Z' },
      rows: [
        { index: 0, line: 2, outcome: 'created', itemId: 'x', ref: 'A-5', title: 'Installer; les postes', message: null },
        { index: 1, line: 3, outcome: 'error', itemId: null, ref: null, title: 'B', message: 'Date "invalide"' },
      ],
    });
    expect(text).toContain('2;Créé;A-5;"Installer; les postes";\r\n');
    expect(text).toContain('3;En erreur;;B;"Date ""invalide"""');
    expect(text).toContain('Décisions importées comme prises;1;confirmées par Camille le 2026-09-26T10:00:00.000Z');
  });
});

describe('clé externe : numéro de ticket de l’outil d’origine (CONN-S1b, D-41)', () => {
  const action = findType(simpleMethod, 'action')!;
  const withKey = (id: string, ref: string, title: string, key: string, source?: string): Item => ({
    ...item(id, ref, title, {}, 'a_faire'),
    origin: { kind: 'import', importId: 'b0', sourceLabel: 'old.csv, ligne 2', externalKey: key, ...(source ? { externalSource: source } : {}) },
  });
  const existing: Item[] = [
    withKey('i1', 'A-1', 'Rédiger le cahier des charges', 'PRJ-1'),
    withKey('i2', 'A-2', 'Installer les serveurs', 'prj-2'),
    item('i3', 'A-3', 'Former les agents', {}, 'a_faire'),
  ];
  const plan = (text: string, settings = {}, items: Item[] = existing) =>
    buildPlan({ table: readTable(text, ';'), def: simpleMethod, type: action, existing: items, currentPhase: null, settings: { mapping: ['externalKey', 'title', 'ref'], ...settings }, fileName: 'jira.csv' });

  it('la cible « Clé externe » est proposée avec ses synonymes', () => {
    const t = importTargets(simpleMethod, action, { externalKey: true });
    expect(t.find((x) => x.key === 'externalKey')).toMatchObject({ kind: 'ref', required: false });
    expect(suggestMapping(['Numéro de ticket', 'Titre'], t)).toEqual(['externalKey', 'title']);
  });

  it('clé trouvée → mise à jour, même si le titre a changé (aucun doublon)', () => {
    const p = plan('Clé;Titre;Réf\nPRJ-1;Rédiger le cahier des charges v2;');
    const r = p.rows[0]!;
    expect(r.match).toMatchObject({ ref: 'A-1', by: 'external' });
    expect(r.decision).toBe('update');
    expect(r.titleValue).toBe('Rédiger le cahier des charges v2');
    expect(r.changes.map((c) => c.label)).toEqual(['Titre']);
  });

  it('la clé se compare sans casse ni espaces de bord', () => {
    expect(plan('Clé;Titre;Réf\n PRJ-2 ;Autre titre;').rows[0]!.match).toMatchObject({ ref: 'A-2', by: 'external' });
  });

  it('clé inconnue → création, clé gardée pour l’exécution et dans la provenance', () => {
    const r = plan('Clé;Titre;Réf\nPRJ-9;Rédiger le cahier des charges;').rows[0]!;
    expect(r.match).toBeNull();
    expect(r.decision).toBe('create');
    expect(r.externalKey).toBe('PRJ-9');
    expect(r.sourceLabel).toBe('jira.csv, ligne 2 (numéro de ticket « PRJ-9 »)');
  });

  it('la clé prime sur la référence et sur le titre', () => {
    const r = plan('Clé;Titre;Réf\nPRJ-1;Former les agents;A-3').rows[0]!;
    expect(r.match).toMatchObject({ ref: 'A-1', by: 'external' });
  });

  it('ligne sans clé → rapprochement par titre inchangé ; objet sans clé jamais retrouvé par clé', () => {
    const p = plan('Clé;Titre;Réf\n;Former les agents;\nPRJ-3;Autre chose;');
    expect(p.rows[0]!.match).toMatchObject({ ref: 'A-3', by: 'title' });
    expect(p.rows[1]!.match).toBeNull();
    expect(p.rows[1]!.decision).toBe('create');
  });

  it('doublon de clé dans le fichier : avertissement, pas de fusion', () => {
    const p = plan('Clé;Titre;Réf\nPRJ-9;Un;\nPRJ-9;Deux;');
    expect(p.rows.map((r) => r.decision)).toEqual(['create', 'create']);
    expect(p.rows[0]!.warningDetails).toEqual([]);
    expect(p.rows[1]!.warningDetails.map((w) => w.code)).toEqual(['duplicate_external_key']);
    expect(p.rows[1]!.duplicateOf).toBeNull();
  });

  it('objet que le compte ne lit pas : absent de la liste, jamais rapproché par sa clé', () => {
    const p = plan('Clé;Titre;Réf\nPRJ-2;Installer les serveurs;', {}, [existing[0]!, existing[2]!]);
    expect(p.rows[0]!.match).toBeNull();
    expect(p.rows[0]!.decision).toBe('create');
  });

  it('même clé dans deux outils différents : pas de rapprochement', () => {
    const items = [withKey('j1', 'A-1', 'Tâche Jira', '12', 'jira')];
    const text = 'Clé;Titre;Réf\n12;Tâche Asana;';
    expect(plan(text, { externalSource: 'asana' }, items).rows[0]!.match).toBeNull();
    expect(plan(text, { externalSource: 'jira' }, items).rows[0]!.match).toMatchObject({ by: 'external' });
    expect(plan(text, {}, items).rows[0]!.match).toMatchObject({ by: 'external' });
  });
});

function item(id: string, ref: string, title: string, fields: Item['fields'], state: string): Item {
  return {
    id,
    projectId: 'p',
    typeKey: 'action',
    ref,
    title,
    state,
    fields,
    phase: null,
    origin: { kind: 'manual' },
    createdAt: '2026-01-01T00:00:00.000Z',
    createdBy: 'x',
    updatedAt: '2026-01-01T00:00:00.000Z',
    updatedBy: 'x',
    rev: 1,
    deletedAt: null,
  };
}

describe('compte rendu CSV : aucune formule exécutable par un tableur (contrôle CH-05)', () => {
  it('préfixe d’une apostrophe les valeurs commençant par =, +, -, @, tabulation ou retour chariot', async () => {
    const { csvCell, csvLines } = await import('../../src/core/domain/csv');
    expect(csvCell('=HYPERLINK("http://exemple")')).toBe(`"'=HYPERLINK(""http://exemple"")"`);
    expect(csvCell('+33 1 23')).toBe("'+33 1 23");
    expect(csvCell('-5')).toBe("'-5");
    expect(csvCell('@SOMME(A1)')).toBe("'@SOMME(A1)");
    expect(csvCell('\tcaché')).toBe("'\tcaché");
    expect(csvCell('Titre ordinaire')).toBe('Titre ordinaire');
    expect(csvLines([['A-1', '=1+1']])).toBe("A-1;'=1+1\r\n");
  });
});
