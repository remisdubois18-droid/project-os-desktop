/**
 * Chantier J — logique pure des connecteurs (UC-39) : aller-retour des valeurs d'un tableur d'échange, comparaison à
 * trois points (dernier état synchronisé, Project OS, fichier), maître par champ, conflits tranchés un à un, lignes
 * disparues et objets supprimés jamais retirés sans choix, erreurs par ligne, contrôles expliqués par les fonctions
 * pures du noyau ; écriture ICS (échappement, repli, fins de ligne, dates, identifiants stables).
 */
import { describe, expect, it } from 'vitest';
import type { SpreadsheetConfig } from '../../src/core/contracts/api/connectors';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import {
  buildIcs,
  buildSheetFile,
  escapeText,
  foldLine,
  planCalendar,
  planSheetSync,
  readTarget,
  unfoldIcs,
  writeTarget,
  sheetText,
  sheetValueChoices,
  type SheetInput,
  type SheetTable,
  type SheetLink,
  type ValueContext,
} from '../../src/core/connectors';
import { CsvVerbatim, csvLines, readCsvCell } from '../../src/core/domain/csv';
import { findType } from '../../src/core/domain/method-model';
import { parseCsv, readTable, tableFromRecords } from '../../src/core/imports';
import { simpleMethod } from '../../src/core/methods/builtin/simple';

const def: MethodDefinition = simpleMethod;
const action = findType(def, 'action')!;

let seq = 0;
function item(over: Partial<Item> & { title: string }): Item {
  seq++;
  return {
    id: `id-${seq}`,
    projectId: 'p1',
    typeKey: 'action',
    ref: `A-${seq}`,
    state: 'a_faire',
    fields: {},
    phase: null,
    origin: { kind: 'manual' },
    createdAt: '2026-09-01T00:00:00.000Z',
    createdBy: 'Test',
    updatedAt: '2026-09-01T00:00:00.000Z',
    updatedBy: 'Test',
    rev: 1,
    deletedAt: null,
    ...over,
  };
}

const CONFIG: SpreadsheetConfig = {
  typeKey: 'action',
  idColumn: 'Référence',
  fields: [
    { target: 'title', column: 'Titre', master: 'project' },
    { target: 'field:echeance', column: 'Échéance', master: 'file' },
    { target: 'state', column: 'Statut', master: 'file' },
    { target: 'field:responsable', column: 'Responsable', master: 'project' },
  ],
};

/** Fichier écrit puis relu comme Project OS relit ses propres fichiers (`readCsvCell`). */
function table(rows: (string | number)[][]) {
  const t = readTable(csvLines(rows), ';');
  for (const r of t.rows) r.cells = r.cells.map(readCsvCell);
  return t;
}

/** Cellules d'un fichier rendu, cellules conservées à l'identique comprises (texte brut). */
function plain(rows: unknown[][]): unknown[][] {
  return rows.map((r) => r.map((c) => (c instanceof CsvVerbatim ? c.text : c)));
}

function input(over: Partial<SheetInput>): SheetInput {
  return { def, type: action, config: CONFIG, table: null, items: [], links: [], first: false, choices: {}, projectWritable: true, fileName: 'echange.csv', currentPhase: null, ...over };
}

describe('valeurs du tableur d’échange : aller-retour fidèle', () => {
  const multi: ObjectTypeDef = {
    ...action,
    fields: [
      ...action.fields,
      {
        key: 'lots',
        label: 'Lots',
        type: 'multienum',
        options: [
          { key: 'a', label: 'Lot A' },
          { key: 'bc', label: 'Lots B, C' },
        ],
      },
      { key: 'montant', label: 'Montant', type: 'number' },
      { key: 'ok', label: 'Validé', type: 'boolean' },
      { key: 'lien', label: 'Lien', type: 'reference' },
    ],
  };
  const target = item({ title: 'Cible', ref: 'A-99', id: 'cible' });
  const ctx: ValueContext = { def, type: multi, items: [target] };
  const cases: [string, unknown][] = [
    ['title', 'Choisir ; consulter, « vite »'],
    ['field:description', 'Ligne 1\nLigne 2 ; fin'],
    ['field:responsable', '=HYPERLINK("x")'],
    ['field:montant', -5],
    ['field:montant', 1234.5],
    ['field:echeance', '2026-02-28'],
    ['field:ok', false],
    ['field:priorite', 'haute'],
    ['field:lots', ['a', 'bc']],
    ['field:lien', 'cible'],
    ['state', 'bloquee'],
  ];
  it.each(cases)('%s = %j relu à l’identique', (t, value) => {
    const written = writeTarget(ctx, t, value as never);
    const text = csvLines([['x', written]]);
    const back = readCsvCell(readTable(`h1;h2\r\n${text}`, ';').rows[0]!.cells[1]!);
    expect(readTarget(ctx, t, back)).toEqual({ ok: true, value });
  });
  it('un nombre n’est jamais préfixé ; une option dont le libellé contient un séparateur est écrite par sa clé', () => {
    expect(csvLines([[writeTarget(ctx, 'field:montant', -5)]])).toBe('-5\r\n');
    expect(writeTarget(ctx, 'field:lots', ['a', 'bc'])).toBe('Lot A; bc');
  });
  it('une valeur illisible est une erreur expliquée, jamais devinée', () => {
    expect(readTarget(ctx, 'field:echeance', '31/02/2026')).toMatchObject({ ok: false });
    expect(readTarget(ctx, 'state', 'Suspendue')).toEqual({ ok: false, error: expect.stringContaining('Statut : valeur inconnue') });
    expect(readTarget(ctx, 'field:lien', 'A-404')).toMatchObject({ ok: false });
  });
});

describe('comparaison à trois points et maître par champ', () => {
  const header = ['Référence', 'Titre', 'Échéance', 'Statut', 'Responsable', 'Note libre'];
  function linked(it: Item, base: Record<string, unknown>): SheetLink {
    return { itemId: it.id, rowKey: it.ref, base: base as SheetLink['base'] };
  }
  const baseOf = (title: string, echeance: string | null, state: string, responsable: string | null) => ({ title, 'field:echeance': echeance, state, 'field:responsable': responsable });

  it('chaque côté reporte ce dont il est maître ; la modification du côté non maître est remplacée et expliquée', () => {
    const a = item({ title: 'Recenser', fields: { echeance: '2026-10-01', responsable: 'Alex' } });
    const t = table([header, [a.ref, 'Recenser (fichier)', '15/10/2026', 'En cours', 'Alex', 'garder']]);
    const plan = planSheetSync(input({ table: t, items: [a], links: [linked(a, baseOf('Recenser', '2026-10-01', 'a_faire', 'Alex'))] }));
    expect(plan.problems).toEqual([]);
    const row = plan.rows[0]!;
    expect(row.status).toBe('update');
    const by = Object.fromEntries(row.changes.map((c) => [c.target, c]));
    // Titre : seul le fichier a changé, Project OS est maître → la valeur du fichier est remplacée, avec explication.
    expect(by.title).toMatchObject({ direction: 'to_file', result: 'Recenser', note: expect.stringContaining('Project OS est maître') });
    // Échéance et statut : le fichier est maître et a changé → reportés dans Project OS.
    expect(by['field:echeance']).toMatchObject({ direction: 'to_project', result: '15/10/2026' });
    expect(row.state).toEqual({ from: 'À faire', to: 'En cours', steps: ['En cours'] });
    expect(row.op).toMatchObject({ kind: 'update', fields: { echeance: '2026-10-15' }, path: ['en_cours'] });
    expect(row.fileOp).toEqual({ kind: 'set', values: { title: 'Recenser' }, id: false });
    expect(row.linkOp).toEqual({ kind: 'set', base: baseOf('Recenser', '2026-10-15', 'en_cours', 'Alex') });
  });

  it('conflit : les deux côtés ont changé ; sans choix, seule sa ligne est bloquée ; chaque choix est respecté', () => {
    const a = item({ title: 'A', fields: { echeance: '2026-10-05' } });
    const b = item({ title: 'B', fields: { echeance: '2026-11-01' } });
    const t = table([header, [a.ref, 'A', '10/10/2026', 'À faire', '', ''], [b.ref, 'B', '02/11/2026', 'À faire', '', '']]);
    const links = [linked(a, baseOf('A', '2026-10-01', 'a_faire', null)), linked(b, baseOf('B', '2026-11-01', 'a_faire', null))];
    const plan = planSheetSync(input({ table: t, items: [a, b], links }));
    const [ra, rb] = plan.rows;
    expect(ra).toMatchObject({ status: 'conflict', op: null, fileOp: null, linkOp: null });
    expect(ra!.changes[0]).toMatchObject({ direction: 'conflict', base: '01/10/2026', project: '05/10/2026', file: '10/10/2026', conflictId: `item:${a.id}|field:echeance`, resolution: null });
    expect(rb).toMatchObject({ status: 'update', op: { fields: { echeance: '2026-11-02' } } });
    expect(plan.counts).toMatchObject({ conflicts: 1, unresolved: 1, toProject: 1 });

    const id = `item:${a.id}|field:echeance`;
    const keepProject = planSheetSync(input({ table: t, items: [a, b], links, choices: { conflicts: { [id]: 'project' } } })).rows[0]!;
    expect(keepProject).toMatchObject({ status: 'update', op: null, fileOp: { kind: 'set', values: { 'field:echeance': '2026-10-05' } } });
    const takeFile = planSheetSync(input({ table: t, items: [a, b], links, choices: { conflicts: { [id]: 'file' } } })).rows[0]!;
    expect(takeFile).toMatchObject({ status: 'update', op: { fields: { echeance: '2026-10-10' } }, fileOp: null });
    const ignore = planSheetSync(input({ table: t, items: [a, b], links, choices: { conflicts: { [id]: 'ignore' } } })).rows[0]!;
    expect(ignore).toMatchObject({ status: 'unchanged', op: null, fileOp: null });
    // Ignorer : le dernier état synchronisé ne bouge pas, le conflit réapparaîtra.
    expect(ignore.linkOp).toEqual({ kind: 'set', base: baseOf('A', '2026-10-01', 'a_faire', null) });
  });

  it('une cellule vidée côté maître efface la valeur (sémantique distincte de l’import)', () => {
    const a = item({ title: 'A', fields: { echeance: '2026-10-05' } });
    const t = table([header, [a.ref, 'A', '', 'À faire', '', '']]);
    const row = planSheetSync(input({ table: t, items: [a], links: [linked(a, baseOf('A', '2026-10-05', 'a_faire', null))] })).rows[0]!;
    expect(row.op).toMatchObject({ kind: 'update', fields: { echeance: null } });
  });

  it('erreurs par ligne : valeur illisible ou contrôle bloquant de la méthode ; les autres lignes s’appliquent', () => {
    const a = item({ title: 'A', fields: { debut: '2026-10-10' } });
    const b = item({ title: 'B' });
    const c = item({ title: 'C' });
    const t = table([header, [a.ref, 'A', '01/10/2026', 'À faire', '', ''], [b.ref, 'B', '31/02/2026', 'À faire', '', ''], [c.ref, 'C', '', 'Terminée', '', '']]);
    const links = [a, b, c].map((x) => linked(x, baseOf(x.title, null, 'a_faire', null)));
    const plan = planSheetSync(input({ table: t, items: [a, b, c], links }));
    const [ra, rb, rc] = plan.rows;
    // Contrôle « échéance ≥ début » de la méthode, expliqué par evaluateRules.
    expect(ra).toMatchObject({ status: 'error', op: null });
    expect(ra!.errors.join(' ')).toMatch(/chéance/);
    expect(rb).toMatchObject({ status: 'error' });
    expect(rb!.errors[0]).toMatch(/cette date n’existe pas/);
    expect(rc).toMatchObject({ status: 'update', op: { path: ['terminee'] } });
  });

  it('condition de transition non remplie : ligne en erreur avec la raison, jamais contournée', () => {
    const decision = findType(def, 'decision')!;
    const cfg: SpreadsheetConfig = { typeKey: 'decision', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' }, { target: 'state', column: 'Statut', master: 'file' }] };
    const d = item({ title: 'Choisir', typeKey: 'decision', ref: 'D-1', state: 'a_instruire' });
    const t = table([['Référence', 'Titre', 'Statut'], ['D-1', 'Choisir', 'Prise']]);
    const plan = planSheetSync(input({ type: decision, config: cfg, table: t, items: [d], links: [{ itemId: d.id, rowKey: 'D-1', base: { title: 'Choisir', state: 'a_instruire' } }] }));
    expect(plan.rows[0]).toMatchObject({ status: 'error', op: null });
    expect(plan.rows[0]!.errors[0]).toMatch(/Décideur/);
    const ok = { ...d, fields: { decideur: 'Camille', date_decision: '2026-09-20' } };
    const plan2 = planSheetSync(input({ type: decision, config: cfg, table: t, items: [ok], links: [{ itemId: d.id, rowKey: 'D-1', base: { title: 'Choisir', state: 'a_instruire' } }] }));
    expect(plan2.rows[0]).toMatchObject({ status: 'update', decisionTaken: true });
    expect(plan2.decisionsTaken).toBe(1);
  });

  it('aucune suppression automatique : ligne disparue et objet supprimé sont signalés, retirés seulement sur choix', () => {
    const a = item({ title: 'Disparue' });
    const b = item({ title: 'Supprimée', deletedAt: '2026-09-20T00:00:00.000Z' });
    const t = table([header, [b.ref, 'Supprimée', '', 'À faire', '', '']]);
    const links = [linked(a, baseOf('Disparue', null, 'a_faire', null)), linked(b, baseOf('Supprimée', null, 'a_faire', null))];
    const plan = planSheetSync(input({ table: t, items: [a, b], links }));
    const byKind = Object.fromEntries(plan.rows.map((r) => [r.kind, r]));
    expect(byKind.missing_in_file).toMatchObject({ status: 'signal', decision: 'keep', op: null, fileOp: null, allowed: ['keep', 'restore_row', 'delete_item', 'unlink'] });
    expect(byKind.deleted_in_project).toMatchObject({ status: 'signal', decision: 'keep', fileOp: null });
    const chosen = planSheetSync(input({ table: t, items: [a, b], links, choices: { rows: { [`item:${a.id}`]: 'delete_item', [`item:${b.id}`]: 'remove_row' } } }));
    const k = Object.fromEntries(chosen.rows.map((r) => [r.kind, r]));
    expect(k.missing_in_file).toMatchObject({ status: 'remove', op: { kind: 'delete', itemId: a.id }, linkOp: { kind: 'unlink' } });
    expect(k.deleted_in_project).toMatchObject({ status: 'remove', fileOp: { kind: 'remove' } });
  });

  it('première synchronisation sans fichier : export de tous les objets ; avec un fichier : rapprochement de l’import', () => {
    const a = item({ title: 'Recenser les besoins', fields: { echeance: '2026-10-01' } });
    const b = item({ title: 'Former', state: 'en_cours' });
    const exportPlan = planSheetSync(input({ first: true, items: [a, b] }));
    expect(exportPlan.rows.map((r) => [r.kind, r.status, r.fileOp?.kind])).toEqual([
      ['new_in_project', 'create', 'fill'],
      ['new_in_project', 'create', 'fill'],
    ]);
    const file = buildSheetFile({ table: null, config: CONFIG, ctx: { def, type: action, items: [a, b] }, rows: exportPlan.rows, itemFor: (r) => [a, b].find((x) => x.id === r.itemId) ?? null });
    expect(plain(file.rows)).toEqual([
      ['Référence', 'Titre', 'Échéance', 'Statut', 'Responsable'],
      [a.ref, 'Recenser les besoins', '01/10/2026', 'À faire', ''],
      [b.ref, 'Former', '', 'En cours', ''],
    ]);

    // Fichier existant sans références : rapprochement par titre (buildPlan), ligne nouvelle proposée à la création.
    const t = table([['Titre', 'Échéance', 'Statut', 'Commentaire'], ['recenser les besoins', '01/10/2026', 'À faire', 'x'], ['Nouvelle tâche', '03/10/2026', 'En cours', 'y']]);
    const plan = planSheetSync(input({ first: true, table: t, items: [a] }));
    expect(plan.warnings).toEqual(expect.arrayContaining([expect.stringContaining('« Référence » sera ajoutée'), expect.stringContaining('« Responsable » sera ajoutée')]));
    const [r1, r2] = plan.rows;
    expect(r1).toMatchObject({ kind: 'matched', itemId: a.id, fileOp: { kind: 'set', id: true } });
    expect(r2).toMatchObject({ kind: 'new_in_file', status: 'create', decision: 'create', op: { kind: 'create', title: 'Nouvelle tâche', fields: { echeance: '2026-10-03' }, path: ['en_cours'] } });
    const created = item({ title: 'Nouvelle tâche', state: 'en_cours', fields: { echeance: '2026-10-03' } });
    const out = buildSheetFile({ table: t, config: CONFIG, ctx: { def, type: action, items: [a, created] }, rows: plan.rows, itemFor: (r) => (r.kind === 'new_in_file' ? created : a) });
    // Colonne non associée conservée ; titre remplacé par celui de Project OS (maître, première synchronisation) ;
    // références écrites ; colonnes manquantes ajoutées à la fin.
    expect(plain(out.rows)).toEqual([
      ['Titre', 'Échéance', 'Statut', 'Commentaire', 'Référence', 'Responsable'],
      ['Recenser les besoins', '01/10/2026', 'À faire', 'x', a.ref, ''],
      ['Nouvelle tâche', '03/10/2026', 'En cours', 'y', created.ref, ''],
    ]);
  });

  it('projet clôturé, colonne maître absente ou fichier disparu : aucune application possible, cause expliquée', () => {
    expect(planSheetSync(input({ first: true, projectWritable: false })).problems[0]).toMatch(/clôturé/);
    expect(planSheetSync(input({ table: null })).problems[0]).toMatch(/introuvable/);
    const t = table([['Référence', 'Titre'], ['A-1', 'x']]);
    expect(planSheetSync(input({ table: t })).problems).toEqual(expect.arrayContaining([expect.stringContaining('« Échéance » est absente du fichier')]));
  });
});

describe('agenda ICS (RFC 5545)', () => {
  it('échappe le texte, replie à 75 octets sans couper un caractère, CRLF', () => {
    expect(escapeText('a;b,c\\d\ne')).toBe('a\\;b\\,c\\\\d\\ne');
    const long = `SUMMARY:${'é'.repeat(80)}`;
    const folded = foldLine(long);
    for (const l of folded.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, '')).toBe(long);
  });

  it('échéances, jalons et réunions : dates journée entière, UID stables, SEQUENCE incrémentée au changement', () => {
    const reunion = findType(def, 'reunion')!;
    const a = item({ title: 'Livrer, vite ; bien', fields: { echeance: '2026-10-15' } });
    const annulee = item({ title: 'Annulée', state: 'annulee', fields: { echeance: '2026-10-16' } });
    const sansDate = item({ title: 'Sans date' });
    const r = item({ title: 'Comité', typeKey: reunion.key, ref: 'R-1', state: 'planifiee', fields: { date_reunion: '2026-10-20' } });
    const base = {
      def,
      projectId: 'p1',
      projectName: 'Refonte',
      config: { calendarName: 'Refonte', include: { actions: true, milestones: true, meetings: true } },
      items: [a, annulee, sansDate, r],
      phases: [{ key: 'cadrage', label: 'Cadrage', status: 'active' as const, enteredAt: null, exitedAt: null, plannedEnd: '2026-12-01' }],
      previous: new Map(),
    };
    const plan = planCalendar(base);
    expect(plan.events.map((e) => [e.uid, e.date, e.sequence])).toEqual([
      [`${a.id}@project-os`, '2026-10-15', 0],
      [`${r.id}@project-os`, '2026-10-20', 0],
      ['p1-cadrage@project-os', '2026-12-01', 0],
    ]);
    expect(plan.rows.every((x) => x.status === 'create')).toBe(true);
    const ics = buildIcs({ calendarName: 'Refonte', events: plan.events, stamp: '2026-09-27T10:00:00.000Z' });
    expect(ics.endsWith('\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/\n/);
    const lines = unfoldIcs(ics);
    expect(lines).toEqual(
      expect.arrayContaining([
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        `UID:${a.id}@project-os`,
        'DTSTART;VALUE=DATE:20261015',
        'DTEND;VALUE=DATE:20261016',
        `SUMMARY:${a.ref} — Livrer\\, vite \\; bien`,
        'DTSTAMP:20260927T100000Z',
        'SUMMARY:Jalon : fin de l’étape « Cadrage »',
      ]),
    );

    // Deuxième export : échéance déplacée → même UID, SEQUENCE 1 ; réunion annulée → retirée et signalée.
    const previous = new Map([...plan.links].map(([uid, l]) => [uid, l]));
    const moved = { ...a, fields: { echeance: '2026-10-18' } };
    const cancelled = { ...r, state: 'annulee' };
    const next = planCalendar({ ...base, items: [moved, cancelled], previous });
    expect(next.events.find((e) => e.uid === `${a.id}@project-os`)).toMatchObject({ date: '2026-10-18', sequence: 1 });
    expect(next.rows.find((x) => x.id === `event:${a.id}@project-os`)).toMatchObject({ status: 'update', changes: [{ label: 'Date', base: '15/10/2026', result: '18/10/2026' }] });
    expect(next.rows.find((x) => x.id === `event:${r.id}@project-os`)).toMatchObject({ status: 'remove' });
    expect(next.rows.find((x) => x.id === 'event:p1-cadrage@project-os')).toMatchObject({ status: 'unchanged' });
  });
});

describe('relance : réécriture fidèle, identifiants tiers, correspondances de valeurs (C-J-5 à C-J-7)', () => {
  /** Tableau lu comme le backend lit un fichier : enregistrements bruts conservés. */
  function rawTable(text: string): SheetTable {
    const parsed = parseCsv(text, ';', { raw: true });
    return { ...tableFromRecords(parsed), raw: { records: parsed.records, delimiter: ';' } };
  }
  const cfg: SpreadsheetConfig = {
    typeKey: 'action',
    idColumn: 'N°',
    fields: [
      { target: 'title', column: 'Intitulé', master: 'project' },
      { target: 'field:echeance', column: 'Échéance', master: 'file' },
      { target: 'state', column: 'Statut', master: 'file' },
    ],
  };

  it('cellules conservées réécrites à l’identique (« -1,5 », « +33 … », formule, lignes vides, en-tête vide) ; seule la valeur changée diffère', () => {
    const a = item({ title: 'Recenser', fields: { echeance: '2026-10-01' } });
    const text = [
      'N°;Intitulé;Échéance;Statut;Écart;Téléphone;;Note',
      '',
      `${a.ref};Recenser;01/10/2026;À faire;-1,5;+33 6 12 34 56 78;;=A1`,
      '',
      '',
    ].join('\r\n');
    const t = rawTable(text);
    for (const r of t.rows) r.cells = r.cells.map(readCsvCell);
    const links: SheetLink[] = [{ itemId: a.id, rowKey: a.ref, base: { title: 'Recenser', 'field:echeance': '2026-10-01', state: 'a_faire' } }];
    const moved = { ...a, title: 'Recenser tout' };
    const plan = planSheetSync(input({ config: cfg, table: t, items: [moved], links }));
    expect(plan.rows[0]).toMatchObject({ status: 'update', fileOp: { kind: 'set', values: { title: 'Recenser tout' } } });
    const out = buildSheetFile({ table: t, config: cfg, ctx: { def, type: action, items: [moved] }, rows: plan.rows, itemFor: () => moved });
    expect(sheetText(out.parts, ';')).toBe(text.replace('Recenser;', 'Recenser tout;'));
  });

  it('identifiants d’un autre outil : remplacement annoncé, référence d’origine gardée dans la provenance (données, pas le texte de l’import)', () => {
    const a = item({ title: 'Recenser les besoins' });
    const t = rawTable(['N°;Intitulé;Échéance;Statut', 'T-7;Recenser les besoins;;À faire', 'T-9;Former les agents;;À faire'].join('\r\n'));
    const plan = planSheetSync(input({ first: true, config: cfg, table: t, items: [a] }));
    const [matched, created] = plan.rows;
    expect(matched!.warnings).toEqual(expect.arrayContaining([`Réécriture : l’identifiant « T-7 » de la colonne « N° » sera remplacé par la référence ${a.ref}.`]));
    expect(created).toMatchObject({ kind: 'new_in_file', op: { kind: 'create', sourceLabel: 'echange.csv, ligne 3 (référence d’origine « T-9 »)' } });
    expect(created!.warnings.join(' ')).toContain('« T-9 » sera remplacé par la référence Project OS de l’objet créé ; il reste dans la provenance');
    expect([...matched!.warnings, ...created!.warnings].join(' ')).not.toContain('gardée dans sa provenance');
  });

  it('correspondances de valeurs : valeur inconnue signalée ; choix humain appliqué ; « laisser vide » explicite', () => {
    const a = item({ title: 'Recenser' });
    const t = rawTable([`N°;Intitulé;Échéance;Statut`, `${a.ref};Recenser;;Suspendue`].join('\r\n'));
    const links: SheetLink[] = [{ itemId: a.id, rowKey: a.ref, base: { title: 'Recenser', 'field:echeance': null, state: 'a_faire' } }];
    const before = planSheetSync(input({ config: cfg, table: t, items: [a], links }));
    expect(before.rows[0]).toMatchObject({ status: 'error' });
    expect(before.valueChoices).toEqual([expect.objectContaining({ target: 'state', raw: 'Suspendue', count: 1, automatic: null, mappedTo: null, resolved: false })]);
    const mapped = { ...cfg, valueMappings: { state: { Suspendue: 'bloquee' } } };
    const after = planSheetSync(input({ config: mapped, table: t, items: [a], links }));
    expect(after.valueChoices[0]).toMatchObject({ mappedTo: 'bloquee', resolved: true });
    expect(after.rows[0]).toMatchObject({ status: 'update', op: { path: ['bloquee'] } });
    expect(sheetValueChoices({ def, type: action, items: [a] }, cfg, null)).toEqual([]);
  });
});

describe('agenda : caractères de contrôle', () => {
  it('retirés d’une valeur TEXT', () => {
    expect(escapeText('a\u0000b\u0007c\u001fd\u007fe\tf')).toBe('abcde\tf');
  });
});

describe('limite d’écriture (NOUVEAU-J-8)', () => {
  it('5 000 lignes après réécriture acceptées, 5 001 refusées', () => {
    const lines = ['Titre;Échéance;Statut', ...Array.from({ length: 4999 }, (_, i) => `Tâche ${i};;À faire`)];
    const t = readTable(lines.join('\r\n'), ';');
    const cfg: SpreadsheetConfig = { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' }, { target: 'field:echeance', column: 'Échéance', master: 'file' }, { target: 'state', column: 'Statut', master: 'file' }] };
    const one = [item({ title: 'Nouvelle A' })];
    expect(planSheetSync(input({ first: true, config: cfg, table: t, items: one })).problems).toEqual([]);
    const two = [...one, item({ title: 'Nouvelle B' })];
    expect(planSheetSync(input({ first: true, config: cfg, table: t, items: two })).problems).toEqual(['Le fichier réécrit compterait 5\u202f001 lignes : la limite est de 5\u202f000.']);
  });
});

describe('relance 2 : texte brut des enregistrements et avertissements par code (NOUVEAU-J-3, J-4)', () => {
  const cfg: SpreadsheetConfig = { typeKey: 'action', idColumn: 'N°', fields: [{ target: 'title', column: 'Intitulé', master: 'project' }] };
  function rawTable(text: string): SheetTable {
    const parsed = parseCsv(text, ';', { raw: true });
    const t: SheetTable = { ...tableFromRecords(parsed), raw: { records: parsed.records, delimiter: ';' } };
    for (const r of t.rows) r.cells = r.cells.map(readCsvCell);
    return t;
  }

  it('enregistrements inchangés recopiés à l’octet près (guillemets, espaces, CRLF dans une cellule, sans fin de ligne finale) ; normalisation d’une ligne modifiée annoncée', () => {
    const a = item({ title: 'Recenser' });
    const b = item({ title: 'Choisir' });
    const text = [`N°;Intitulé;Note`, `${a.ref};"Recenser"; "libre" `, `${b.ref};Choisir;"deux\r\nlignes"`].join('\r\n');
    const t = rawTable(text);
    const links: SheetLink[] = [a, b].map((x) => ({ itemId: x.id, rowKey: x.ref, base: { title: x.title } }));
    // Seul B change (titre, Project OS maître) : A, voisine, reste identique à l'octet près.
    const moved = { ...b, title: 'Choisir vite' };
    const plan = planSheetSync(input({ config: cfg, table: t, items: [a, moved], links }));
    const rb = plan.rows.find((r) => r.itemId === b.id)!;
    expect(rb.warnings).toEqual(expect.arrayContaining([expect.stringContaining('mise en forme sera normalisée')]));
    const ra = plan.rows.find((r) => r.itemId === a.id)!;
    expect(ra).toMatchObject({ status: 'unchanged', fileOp: null });
    const out = buildSheetFile({ table: t, config: cfg, ctx: { def, type: action, items: [a, moved] }, rows: plan.rows, itemFor: () => null });
    const written = sheetText(out.parts, ';');
    expect(written.startsWith(`N°;Intitulé;Note\r\n${a.ref};"Recenser"; "libre" \r\n`)).toBe(true);
    expect(written).toBe(`N°;Intitulé;Note\r\n${a.ref};"Recenser"; "libre" \r\n${b.ref};Choisir vite;"deux\nlignes"`);
    // Aucune fin de ligne finale ajoutée ; sans modification, le fichier est identique.
    const same = planSheetSync(input({ config: cfg, table: t, items: [a, b], links }));
    expect(sheetText(buildSheetFile({ table: t, config: cfg, ctx: { def, type: action, items: [a, b] }, rows: same.rows, itemFor: () => null }).parts, ';')).toBe(text);
  });

  it('ligne ajoutée à un fichier sans fin de ligne finale : une fin de ligne la sépare, le fichier reste sans fin de ligne finale', () => {
    const a = item({ title: 'Recenser' });
    const n = item({ title: 'Nouvelle' });
    const t = rawTable(`N°;Intitulé\n${a.ref};Recenser`);
    const plan = planSheetSync(input({ config: cfg, table: t, items: [a, n], links: [{ itemId: a.id, rowKey: a.ref, base: { title: 'Recenser' } }] }));
    const out = buildSheetFile({ table: t, config: cfg, ctx: { def, type: action, items: [a, n] }, rows: plan.rows, itemFor: (r) => (r.itemId === n.id ? n : a), eol: '\n' });
    expect(sheetText(out.parts, ';')).toBe(`N°;Intitulé\n${a.ref};Recenser\n${n.ref};Nouvelle`);
  });

  it('première synchronisation : avertissements du plan repris par leur code (référence d’un autre type, même titre avec une autre référence)', () => {
    const d = item({ title: 'Choisir', typeKey: 'decision', ref: 'D-1' });
    const a = item({ title: 'Recenser' });
    const t = rawTable(['N°;Intitulé', 'D-1;Préparer', 'X-1;Former', 'X-2;Former'].join('\r\n'));
    const plan = planSheetSync(input({ first: true, config: cfg, table: t, items: [d, a] }));
    const all = plan.rows.flatMap((r) => r.warnings).join(' | ');
    expect(all).toContain('La référence « D-1 » désigne un élément d’un autre type');
    expect(all).toContain('Même titre que la ligne 3, avec une autre référence');
  });
});

describe('relance 3 (NOUVEAU-J2-1, J2-4)', () => {
  function rawTable(text: string): SheetTable {
    const parsed = parseCsv(text, ';', { raw: true });
    return { ...tableFromRecords(parsed), raw: { records: parsed.records, delimiter: ';' } };
  }
  const cfg: SpreadsheetConfig = {
    typeKey: 'action',
    idColumn: 'Ref',
    fields: [
      { target: 'title', column: 'Titre', master: 'project' },
      { target: 'field:priorite', column: 'Priorité', master: 'file' },
      { target: 'state', column: 'Statut', master: 'file' },
    ],
  };

  it('ligne nouvelle du fichier : toutes les valeurs écrites vers le fichier sont annoncées (référence, état initial, valeur par défaut)', () => {
    const t = rawTable('Ref;Titre;Priorité;Statut\r\n;Nouvelle;;\r\n');
    const row = planSheetSync(input({ first: true, config: cfg, table: t, items: [] })).rows[0]!;
    expect(row).toMatchObject({ kind: 'new_in_file', status: 'create' });
    expect(row.warnings).toContain('Écriture dans le fichier (cellules de la ligne) : Priorité « Normale » ; Statut « À faire » ; Ref « référence Project OS de l’objet créé ».');
  });

  it('titre ambigu repris par son code ; en-tête recopié tel quel ; en-tête normalisé annoncé quand une colonne est ajoutée', () => {
    const a = item({ title: 'Doublon' });
    const b = item({ title: 'Doublon' });
    const t = rawTable('"Ref";Titre\r\n;Doublon\r\n');
    const plan = planSheetSync(input({ first: true, config: { ...cfg, fields: [cfg.fields[0]!] }, table: t, items: [a, b] }));
    expect(plan.rows.find((r) => r.kind === 'new_in_file')!.warnings.join(' ')).toContain('objets portent déjà ce titre');
    // Aucune colonne ajoutée : en-tête « "Ref" » recopié tel quel.
    const out = buildSheetFile({ table: t, config: { ...cfg, fields: [cfg.fields[0]!] }, ctx: { def, type: action, items: [a, b] }, rows: [], itemFor: () => null });
    expect(sheetText(out.parts, ';')).toBe('"Ref";Titre\r\n;Doublon\r\n');
    // Colonne ajoutée (Priorité, Project OS maître) : la normalisation de l'en-tête (guillemets retirés) est annoncée.
    const added: SpreadsheetConfig = { ...cfg, fields: [cfg.fields[0]!, { target: 'field:priorite', column: 'Priorité', master: 'project' }] };
    const withAdded = planSheetSync(input({ first: true, config: added, table: t, items: [a, b] }));
    expect(withAdded.warnings).toEqual(expect.arrayContaining([expect.stringContaining('la mise en forme de la ligne d’en-tête sera normalisée')]));
  });

  it('retrait de la dernière ligne d’un fichier sans fin de ligne finale : le fichier reste sans fin de ligne finale', () => {
    const a = item({ title: 'Garder' });
    const d = item({ title: 'Retirer', deletedAt: '2026-09-20T00:00:00.000Z' });
    const c1: SpreadsheetConfig = { ...cfg, fields: [cfg.fields[0]!] };
    const t = rawTable(`Ref;Titre\r\n${a.ref};Garder\r\n${d.ref};Retirer`);
    const links: SheetLink[] = [a, d].map((x) => ({ itemId: x.id, rowKey: x.ref, base: { title: x.title } }));
    const plan = planSheetSync(input({ config: c1, table: t, items: [a, d], links, choices: { rows: { [`item:${d.id}`]: 'remove_row' } } }));
    const out = buildSheetFile({ table: t, config: c1, ctx: { def, type: action, items: [a, d] }, rows: plan.rows, itemFor: () => null });
    expect(sheetText(out.parts, ';')).toBe(`Ref;Titre\r\n${a.ref};Garder`);
  });
});

describe('relance 4 (NOUVEAU-J3-2, J3-5)', () => {
  function rawTable(text: string): SheetTable {
    const parsed = parseCsv(text, ';', { raw: true });
    return { ...tableFromRecords(parsed), raw: { records: parsed.records, delimiter: ';' } };
  }
  const cfg: SpreadsheetConfig = { typeKey: 'action', idColumn: 'Ref', fields: [{ target: 'title', column: 'Titre', master: 'project' }] };

  it('première synchronisation : ligne rapprochée par son titre, cellule de référence vide → écriture de la référence annoncée', () => {
    const a = item({ title: 'Recenser' });
    const t = rawTable('Ref;Titre\r\n;Recenser\r\n');
    const row = planSheetSync(input({ first: true, config: cfg, table: t, items: [a] })).rows[0]!;
    expect(row).toMatchObject({ kind: 'matched', fileOp: { kind: 'set', id: true } });
    expect(row.warnings).toContain(`La référence ${a.ref} sera écrite dans la colonne « Ref ».`);
  });

  it('colonne des références ajoutée après l’enregistrement le plus large, jamais sur une valeur existante', () => {
    const a = item({ title: 'Recenser' });
    const t = rawTable('Titre\r\nRecenser\r\nLarge;valeur hors colonne\r\n');
    const plan = planSheetSync(input({ first: true, config: cfg, table: t, items: [a] }));
    const out = buildSheetFile({ table: t, config: cfg, ctx: { def, type: action, items: [a] }, rows: plan.rows, itemFor: () => null });
    expect(sheetText(out.parts, ';')).toBe(`Titre;;Ref\r\nRecenser;;${a.ref}\r\nLarge;valeur hors colonne\r\n`);
  });
});
