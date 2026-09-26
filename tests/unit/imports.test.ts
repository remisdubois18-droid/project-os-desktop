/**
 * Logique pure de l'import (UC-06) : encodages, séparateurs, guillemets et lignes vides ; conversions par type de
 * champ sans correction silencieuse ; correspondances automatiques ; chemin de workflow ; rapprochement et doublons.
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { FieldDef } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin';
import { findType, findWorkflow } from '../../src/core/domain/method-model';
import {
  buildPlan,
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
    const risk = findWorkflow(simpleMethod, 'risque')!;
    expect(statePath(risk, 'identifie', 'en_traitement')).toEqual(['en_traitement']);
    const achat = findWorkflow(simpleMethod, 'ligne_budgetaire')!;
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
      rows: [
        { index: 0, line: 2, outcome: 'created', itemId: 'x', ref: 'A-5', title: 'Installer; les postes', message: null },
        { index: 1, line: 3, outcome: 'error', itemId: null, ref: null, title: 'B', message: 'Date "invalide"' },
      ],
    });
    expect(text).toContain('2;Créé;A-5;"Installer; les postes";\r\n');
    expect(text).toContain('3;En erreur;;B;"Date ""invalide"""');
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
