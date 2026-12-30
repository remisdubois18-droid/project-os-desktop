/**
 * Chantier J — connecteurs (UC-39) via l'API réelle (SQLite temporaire) : première synchronisation (export), analyse
 * sans aucune écriture, application confirmée (objets modifiés par les services du noyau, provenance `connector`,
 * événements corrélés, fichier réécrit pour les champs dont Project OS est maître), conflit non tranché bloquant sa
 * ligne seulement, empreinte, échec au milieu sans effet partiel et reprise, projet clôturé refusé, décision prise
 * confirmée à part, agenda ICS aux identifiants stables, persistance après réouverture.
 */
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:fs', async (o) => (await import('../helpers/partage-coupe')).partageFs(await o()));

import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ConnectorAnalysis, SpreadsheetConfig, SyncChoices } from '../../src/core/contracts/api/connectors';
import { unfoldIcs } from '../../src/core/connectors';
import { CSV_BOM, csvLines, readCsvCell } from '../../src/core/domain/csv';
import { dateStyles, decodeBytes, encodeWindows1252, readTable, readSheet as readXlsxSheet, sharedStrings, workbookSheets } from '../../src/core/imports';
import { ZipReader, ZipWriter } from '../../src/backend/util/zip';
import { excelSerial, writeXlsx } from '../fixtures/imports/xlsx-builder';
import { workbookEntries, writeExchange } from '../../src/backend/modules/connectors/files';
import { TEMP_SUFFIX } from '../../src/backend/util/files';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { chooseConnectorHere, testEnv, type TestEnv } from '../helpers/backend';
import { partage, retablirPartage } from '../helpers/partage-coupe';
import { ecrireFichier } from '../helpers/lire-fichier';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let projectId: string;
let file: string;

const CONFIG: SpreadsheetConfig = {
  typeKey: 'action',
  idColumn: 'Référence',
  fields: [
    { target: 'title', column: 'Titre', master: 'project' },
    { target: 'field:responsable', column: 'Responsable', master: 'project' },
    { target: 'field:echeance', column: 'Échéance', master: 'file' },
    { target: 'state', column: 'Statut', master: 'file' },
  ],
};

/** Contenu du fichier d'échange, relu comme Project OS relit ses fichiers. */
function readSheet(path = file): string[][] {
  const t = readTable(decodeBytes(new Uint8Array(readFileSync(path))).text, ';');
  return [t.headers, ...t.rows.map((r) => r.cells.map(readCsvCell))];
}

/** Modification du fichier « dans le tableur ». */
function editSheet(fn: (rows: string[][]) => string[][], path = file): void {
  writeFileSync(path, CSV_BOM + csvLines(fn(readSheet(path))));
}

async function snapshot() {
  const items = await app.call('items.list', { projectId, includeDeleted: true });
  const events = await app.call('history.list', { limit: 1000 });
  return { items, events: events.length, file: existsSync(file) ? readFileSync(file, 'utf8') : null };
}

async function action(title: string, fields: Record<string, string | number | null> = {}) {
  return app.call('items.create', { projectId, typeKey: 'action', title, fields });
}

const analyse = (id: string, choices?: SyncChoices) => app.call('connectors.analyse', { id, ...(choices ? { choices } : {}) });
const apply = (id: string, a: ConnectorAnalysis, choices?: SyncChoices, confirmDecisionsTaken?: boolean) =>
  app.call('connectors.apply', { id, fingerprint: a.fingerprint, ...(choices ? { choices } : {}), ...(confirmDecisionsTaken ? { confirmDecisionsTaken } : {}) });

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
  file = join(env.root, 'echange', 'suivi.csv');
  mkdirSync(join(env.root, 'echange'), { recursive: true });
});
afterEach(() => {
  retablirPartage();
  env.cleanup();
});

async function connect(config: SpreadsheetConfig = CONFIG) {
  return app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Suivi partagé', filePath: file, spreadsheet: config });
}

describe('connexion', () => {
  it('correspondances et maître par champ explicites, contrôlés ; fichier unique ; historique lisible', async () => {
    // Écart EC-21 : l'onglet de projet « Connecteurs » n'apparaît que pour un projet qui a une connexion.
    expect((await app.call('projects.get', { id: projectId })).moduleData.connectors).toBe(false);
    const c = await connect();
    expect((await app.call('projects.get', { id: projectId })).moduleData.connectors).toBe(true);
    expect(c).toMatchObject({ kind: 'spreadsheet', typeKey: 'action', typeLabel: 'Action', lastSync: null, linked: 0, spreadsheet: CONFIG });
    await expect(connect()).rejects.toMatchObject({ code: 'VALIDATION', details: [{ message: expect.stringContaining('déjà utilisé') }] });
    await expect(
      app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'X', filePath: join(env.root, 'y.csv'), spreadsheet: { ...CONFIG, fields: [{ target: 'field:inconnu', column: 'X', master: 'file' }] } }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'X', filePath: join(wsDir, 'dedans.csv'), spreadsheet: CONFIG })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: expect.arrayContaining([{ message: expect.stringContaining('hors du dossier de l’Espace de travail') }]),
    });
    const events = await app.call('history.list', { projectId, limit: 10 });
    expect(events[0]).toMatchObject({ entityKind: 'connector', action: 'created', data: { summary: expect.stringContaining('Connexion « Suivi partagé » créée') } });
  });

  it('inspection d’un fichier existant : colonnes lues, correspondances proposées, aucune écriture', async () => {
    writeFileSync(file, CSV_BOM + csvLines([['N°', 'Intitulé', 'Échéance', 'Statut', 'Remarque'], ['T-1', 'Recenser', '01/10/2026', 'À faire', '']]));
    const before = await snapshot();
    const i = await app.call('connectors.inspect', { projectId, typeKey: 'action', filePath: file });
    expect(i.file).toMatchObject({ exists: true, headers: ['N°', 'Intitulé', 'Échéance', 'Statut', 'Remarque'], dataRows: 1 });
    expect(i.suggestion).toMatchObject({
      idColumn: 'N°',
      fields: [
        { target: 'title', column: 'Intitulé', master: 'project' },
        { target: 'field:echeance', column: 'Échéance', master: 'project' },
        { target: 'state', column: 'Statut', master: 'project' },
      ],
    });
    expect(await snapshot()).toEqual(before);
  });

  it('colonne enregistrée renommée par la numérotation des doublons : rapprochement normalisé annoncé, jamais basculé en silence (MC17-EC58-7, MC16-EC58-2)', async () => {
    // En-têtes ne différant que par la casse : la numérotation renomme le littéral « STATUT (2) » en « STATUT (2) (2) » ;
    // la résolution par nom normalisé lirait alors « statut (2) » à sa place. Le problème est annoncé dans le plan.
    writeFileSync(file, 'Ref;Titre;statut (2);STATUT (2)\r\nA-1;Un;x;y\r\n');
    const cfg: SpreadsheetConfig = {
      typeKey: 'action',
      idColumn: 'Ref',
      fields: [
        { target: 'title', column: 'Titre', master: 'project' },
        { target: 'state', column: 'STATUT (2)', master: 'file' },
      ],
    };
    const c = await connect(cfg);
    const a = await analyse(c.id);
    expect(a.problems).toEqual([expect.stringContaining('La colonne « STATUT (2) » est absente du fichier sous ce nom exact ; elle est rapprochée de « statut (2) » (casse ou accents près)')]);
    // En-tête littéralement identique à la colonne enregistrée : aucun problème ajouté.
    writeFileSync(file, 'Ref;Titre;STATUT (2)\r\nA-1;Un;x\r\n');
    const b = await analyse(c.id);
    expect(b.problems).toEqual([]);
  });
});

describe('tableur d’échange', () => {
  it('première synchronisation : analyse sans écriture, puis export confirmé, tracé et corrélé', async () => {
    const a1 = await action('Recenser les besoins', { responsable: 'Camille', echeance: '2026-10-01' });
    const a2 = await action('Rédiger le cahier des charges');
    const c = await connect();
    const before = await snapshot();
    const a = await analyse(c.id);
    expect(await snapshot()).toEqual(before);
    expect(a).toMatchObject({ first: true, problems: [], file: { exists: false }, counts: { toFile: 2, toProject: 0 } });
    expect(a.rows.map((r) => [r.kind, r.ref, r.status])).toEqual([
      ['new_in_project', a1.ref, 'create'],
      ['new_in_project', a2.ref, 'create'],
    ]);
    const sync = await apply(c.id, a);
    expect(sync).toMatchObject({ outcome: 'applied', fileBefore: null, previousCopy: null, counts: { toFile: 2 } });
    expect(readSheet()).toEqual([
      ['Référence', 'Titre', 'Responsable', 'Échéance', 'Statut'],
      [a1.ref, 'Recenser les besoins', 'Camille', '01/10/2026', 'À faire'],
      [a2.ref, 'Rédiger le cahier des charges', '', '', 'À faire'],
    ]);
    expect(await app.call('items.list', { projectId })).toEqual(before.items);
    const events = await app.call('history.list', { projectId, limit: 5 });
    expect(events[0]).toMatchObject({ entityKind: 'connector_sync', correlationId: sync.id, data: { summary: expect.stringContaining('0 ligne reportée dans le projet, 2 dans le fichier') } });
    expect(await app.call('connectors.get', { id: c.id })).toMatchObject({ linked: 2, lastSync: { id: sync.id, outcome: 'applied' }, lastAppliedAt: sync.at });
    const again = await analyse(c.id);
    expect(again).toMatchObject({ first: false, nothingToDo: true, counts: { unchanged: 2 } });
  });

  it('modifications des deux côtés : maître par champ, conflit tranché un à un, ligne nouvelle, ligne disparue', async () => {
    const a1 = await action('Recenser les besoins', { echeance: '2026-10-01' });
    const a2 = await action('Choisir le prestataire', { echeance: '2026-10-10' });
    const a3 = await action('Installer les postes');
    const c = await connect();
    await apply(c.id, await analyse(c.id));

    // Project OS : titre de A-1 (Project OS maître) et échéance de A-2 (le fichier est maître : conflit si le fichier change aussi).
    await app.call('items.update', { id: a1.id, rev: a1.rev, title: 'Recenser tous les besoins' });
    await app.call('items.update', { id: a2.id, rev: a2.rev, fields: { echeance: '2026-10-12' } });
    // Fichier : échéance et statut de A-1, échéance de A-2, ligne nouvelle, ligne de A-3 retirée, colonne libre ajoutée.
    editSheet((rows) => [
      [...rows[0]!, 'Remarque'],
      [a1.ref, 'Recenser les besoins', '', '15/10/2026', 'En cours', 'urgent'],
      [a2.ref, 'Choisir le prestataire', '', '20/10/2026', 'À faire', ''],
      ['', 'Former les agents', 'Dominique', '02/11/2026', 'À faire', 'nouvelle'],
    ]);
    const fileBefore = readFileSync(file);
    const before = await snapshot();
    const a = await analyse(c.id);
    expect(await snapshot()).toEqual(before);
    const row = (ref: string | null, kind?: string) => a.rows.find((r) => (ref ? r.ref === ref : r.kind === kind))!;
    expect(row(a1.ref)).toMatchObject({ status: 'update', state: { from: 'À faire', to: 'En cours' } });
    expect(row(a1.ref).changes.map((x) => [x.label, x.direction, x.result])).toEqual([
      ['Titre', 'to_file', 'Recenser tous les besoins'],
      ['Échéance', 'to_project', '15/10/2026'],
      ['Statut', 'to_project', 'En cours'],
    ]);
    const conflict = row(a2.ref).changes[0]!;
    expect(row(a2.ref).status).toBe('conflict');
    expect(conflict).toMatchObject({ direction: 'conflict', base: '10/10/2026', project: '12/10/2026', file: '20/10/2026', resolution: null });
    expect(row(null, 'new_in_file')).toMatchObject({ status: 'create', decision: 'create', title: 'Former les agents' });
    expect(row(a3.ref)).toMatchObject({ kind: 'missing_in_file', status: 'signal', decision: 'keep' });
    expect(a.counts).toMatchObject({ conflicts: 1, unresolved: 1 });

    // Application sans trancher le conflit : la ligne de A-2 seulement est bloquée.
    const sync = await apply(c.id, a);
    expect(sync.outcome).toBe('applied');
    const items = await app.call('items.list', { projectId });
    const get = (id: string) => items.find((i) => i.id === id)!;
    expect(get(a1.id)).toMatchObject({ title: 'Recenser tous les besoins', state: 'en_cours', fields: { echeance: '2026-10-15' } });
    expect(get(a2.id).fields.echeance).toBe('2026-10-12');
    expect(get(a3.id).deletedAt).toBeNull();
    const created = items.find((i) => i.title === 'Former les agents')!;
    expect(created).toMatchObject({ origin: { kind: 'connector', connectionId: c.id, syncId: sync.id, sourceLabel: expect.stringContaining('suivi.csv, ligne 4') }, fields: { responsable: 'Dominique', echeance: '2026-11-02' } });
    expect(readSheet()).toEqual([
      ['Référence', 'Titre', 'Responsable', 'Échéance', 'Statut', 'Remarque'],
      [a1.ref, 'Recenser tous les besoins', '', '15/10/2026', 'En cours', 'urgent'],
      [a2.ref, 'Choisir le prestataire', '', '20/10/2026', 'À faire', ''],
      [created.ref, 'Former les agents', 'Dominique', '02/11/2026', 'À faire', 'nouvelle'],
    ]);
    // Version précédente conservée dans l'espace ; événements corrélés à la synchronisation.
    expect(readFileSync(join(wsDir, sync.previousCopy!))).toEqual(fileBefore);
    const events = (await app.call('history.list', { projectId, limit: 50 })).filter((e) => e.correlationId === sync.id);
    expect(events.map((e) => e.action).sort()).toEqual(['created', 'created', 'transitioned', 'updated'].sort());
    expect(await app.call('connectors.get', { id: c.id })).toMatchObject({ pendingConflicts: 1 });

    // Le conflit réapparaît ; tranché « prendre le fichier ».
    const b = await analyse(c.id);
    const id = row(a2.ref).changes[0]!.conflictId!;
    expect(b.rows.find((r) => r.ref === a2.ref)!.changes[0]).toMatchObject({ conflictId: id, resolution: null });
    const chosen = await analyse(c.id, { conflicts: { [id]: 'file' } });
    await apply(c.id, chosen, { conflicts: { [id]: 'file' } });
    expect((await app.call('items.get', { id: a2.id })).fields.echeance).toBe('2026-10-20');
    expect(await app.call('connectors.get', { id: c.id })).toMatchObject({ pendingConflicts: 0 });

    // Ligne disparue : rien n'est supprimé sans choix ; remise dans le fichier sur choix explicite.
    const d = await analyse(c.id, { rows: { [`item:${a3.id}`]: 'restore_row' } });
    await apply(c.id, d, { rows: { [`item:${a3.id}`]: 'restore_row' } });
    expect(readSheet().at(-1)).toEqual([a3.ref, 'Installer les postes', '', '', 'À faire', '']);
    expect((await analyse(c.id)).nothingToDo).toBe(true);
  });

  it('empreinte : objet ou fichier modifié après l’analyse → refus, rien n’est modifié', async () => {
    const a1 = await action('Recenser');
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    editSheet((rows) => [rows[0]!, [a1.ref, 'Recenser', '', '05/10/2026', 'À faire']]);
    const a = await analyse(c.id);
    await app.call('items.update', { id: a1.id, rev: a1.rev, fields: { responsable: 'Alex' } });
    const before = await snapshot();
    await expect(apply(c.id, a)).rejects.toMatchObject({ code: 'CONFLICT' });
    const b = await analyse(c.id);
    editSheet((rows) => rows);
    writeFileSync(file, readFileSync(file, 'utf8') + '\r\n');
    await expect(apply(c.id, b)).rejects.toMatchObject({ code: 'CONFLICT' });
    const after = await snapshot();
    expect(after.items).toEqual(before.items);
  });

  it('échec au milieu (fichier impossible à écrire) : rien n’est modifié, cause tracée, reprise après correction', async () => {
    const a1 = await action('Recenser');
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    editSheet((rows) => [rows[0]!, [a1.ref, 'Recenser', '', '05/10/2026', 'Terminée']]);
    await app.call('items.update', { id: a1.id, rev: a1.rev, title: 'Recenser les besoins' });
    const a = await analyse(c.id);
    expect(a.counts).toMatchObject({ toProject: 1, toFile: 1 });
    // Le fichier est ouvert par un autre programme : son remplacement, en dernier, échoue.
    Object.assign(partage, { racine: env.root, tenu: file });
    const before = await snapshot();
    const err = await apply(c.id, a).catch((e) => e);
    expect(err).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('Rien n’a été modifié') });
    const after = await snapshot();
    expect(after.items).toEqual(before.items);
    expect(after.file).toEqual(before.file);
    const syncs = await app.call('connectors.syncs', { connectionId: c.id });
    expect(syncs[0]).toMatchObject({ outcome: 'failed', error: expect.stringContaining('suivi.csv') });
    expect(await app.call('connectors.get', { id: c.id })).toMatchObject({ lastSync: { outcome: 'failed' } });
    const failed = (await app.call('history.list', { projectId, limit: 1 }))[0]!;
    expect(failed.data).toMatchObject({ summary: expect.stringContaining('échouée, rien n’a été modifié') });
    expect(syncs[0]!.fileOutcome).toBe('intact');
    // Reprise : cause levée, nouvelle analyse, application.
    retablirPartage();
    const retry = await analyse(c.id);
    expect(await apply(c.id, retry)).toMatchObject({ outcome: 'applied' });
    expect(await app.call('items.get', { id: a1.id })).toMatchObject({ state: 'terminee', fields: { echeance: '2026-10-05' } });
  });

  it('valeur illisible et contrôle bloquant : ligne en erreur expliquée, non appliquée ; les autres le sont', async () => {
    const a1 = await action('Recenser', { debut: '2026-10-10' });
    const a2 = await action('Choisir');
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    editSheet((rows) => [rows[0]!, [a1.ref, 'Recenser', '', '01/10/2026', 'À faire'], [a2.ref, 'Choisir', '', '31/02/2026', 'Suspendue']]);
    const a = await analyse(c.id);
    const [r1, r2] = a.rows;
    expect(r1).toMatchObject({ status: 'error' });
    expect(r1!.errors.join(' ')).toMatch(/chéance/);
    expect(r2!.errors).toEqual([expect.stringContaining('cette date n’existe pas'), expect.stringContaining('Statut : valeur inconnue')]);
    const fileBefore = readFileSync(file, 'utf8');
    await apply(c.id, a);
    expect((await app.call('items.get', { id: a1.id })).fields.echeance).toBeUndefined();
    expect(readFileSync(file, 'utf8')).toBe(fileBefore);
  });

  it('décision arrivant dans un état terminé : confirmation distincte exigée et enregistrée', async () => {
    const d = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Retenir la solution', fields: { decideur: 'Camille', date_decision: '2026-09-20' } });
    const cfg: SpreadsheetConfig = { typeKey: 'decision', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' }, { target: 'state', column: 'Statut', master: 'file' }] };
    const c = await connect(cfg);
    await apply(c.id, await analyse(c.id));
    editSheet((rows) => [rows[0]!, [d.ref, 'Retenir la solution', 'Prise']]);
    const a = await analyse(c.id);
    expect(a).toMatchObject({ decisionsTaken: 1, rows: [{ decisionTaken: true, state: { to: 'Prise' } }] });
    await expect(apply(c.id, a)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('items.get', { id: d.id })).state).toBe('a_instruire');
    const sync = await apply(c.id, a, undefined, true);
    expect(sync.decisionConfirmation).toMatchObject({ count: 1, confirmedBy: 'Testeur' });
    expect((await app.call('items.get', { id: d.id })).state).toBe('prise');
  });

  it('projet clôturé : analyse bloquée, application refusée ; connexion retirée : plus de synchronisation', async () => {
    await action('Recenser');
    const c = await connect();
    const project = await app.call('projects.close', { id: projectId, rev: 1, kind: 'approved', comment: 'Terminé.' }).catch(async () => {
      const p = (await app.call('projects.get', { id: projectId })).project;
      return app.call('projects.close', { id: projectId, rev: p.rev, kind: 'derogation', comment: 'Clôture pour le test.' });
    });
    expect(project.status).toBe('closed');
    const a = await analyse(c.id);
    expect(a.problems.join(' ')).toContain('clôturé');
    await expect(apply(c.id, a)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(file)).toBe(false);
  });

  it('persistance après réouverture : connexion, état synchronisé, historique des synchronisations', async () => {
    await action('Recenser');
    const c = await connect();
    const sync = await apply(c.id, await analyse(c.id));
    const list = await app.call('connectors.list', { projectId });
    const detail = await app.call('connectors.getSync', { id: sync.id });
    app.dispose();
    app = env.makeApp();
    await app.call('workspace.open', { directory: wsDir });
    expect(await app.call('connectors.list', { projectId })).toEqual(list);
    expect(await app.call('connectors.getSync', { id: sync.id })).toEqual(detail);
    expect((await analyse(c.id)).nothingToDo).toBe(true);
    // Retrait : motif obligatoire, historique conservé, plus d'analyse.
    const archived = await app.call('connectors.archive', { id: c.id, rev: c.rev, reason: 'Outil abandonné' });
    expect(archived).toMatchObject({ archivedBy: 'Testeur', archiveReason: 'Outil abandonné' });
    await expect(analyse(c.id)).rejects.toMatchObject({ code: 'IMMUTABLE' });
    expect(await app.call('connectors.list', { projectId })).toEqual([]);
    expect(await app.call('connectors.syncs', { connectionId: c.id })).toHaveLength(1);
  });
});

describe('agenda ICS', () => {
  it('échéances, jalons et réunions exportés ; mise à jour : mêmes UID, SEQUENCE incrémentée', async () => {
    const ics = join(env.root, 'echange', 'agenda.ics');
    const a1 = await action('Livrer la maquette', { echeance: '2026-10-15' });
    await action('Sans date');
    const r = await app.call('items.create', { projectId, typeKey: 'reunion', title: 'Comité de pilotage', fields: { date_reunion: '2026-10-20' } });
    const c = await app.call('connectors.create', {
      projectId,
      kind: 'calendar',
      label: 'Agenda du projet',
      filePath: ics,
      calendar: { calendarName: 'Refonte intranet', include: { actions: true, milestones: true, meetings: true } },
    });
    const a = await analyse(c.id);
    expect(existsSync(ics)).toBe(false);
    expect(a.rows.map((x) => [x.ref, x.status])).toEqual([
      [a1.ref, 'create'],
      [r.ref, 'create'],
    ]);
    await apply(c.id, a);
    let lines = unfoldIcs(readFileSync(ics, 'utf8'));
    expect(lines).toEqual(expect.arrayContaining([`UID:${a1.id}@project-os`, 'DTSTART;VALUE=DATE:20261015', 'SEQUENCE:0', `UID:${r.id}@project-os`, 'X-WR-CALNAME:Refonte intranet']));
    expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(2);

    await app.call('items.update', { id: a1.id, rev: a1.rev, fields: { echeance: '2026-10-18' } });
    const b = await analyse(c.id);
    expect(b.rows.find((x) => x.ref === a1.ref)).toMatchObject({ status: 'update', changes: [{ label: 'Date', base: '15/10/2026', result: '18/10/2026' }] });
    await apply(c.id, b);
    lines = unfoldIcs(readFileSync(ics, 'utf8'));
    const start = lines.indexOf(`UID:${a1.id}@project-os`);
    expect(lines.slice(start, start + 6)).toEqual(expect.arrayContaining(['SEQUENCE:1', 'DTSTART;VALUE=DATE:20261018']));
    expect(lines.filter((l) => l.startsWith(`UID:${a1.id}`))).toHaveLength(1);
    // Modifié hors de Project OS : signalé, remplacé à la confirmation (Project OS maître).
    ecrireFichier(ics, 'autre contenu');
    const d = await analyse(c.id);
    expect(d.file.changedOutside).toBe(true);
    expect(d.warnings[0]).toMatch(/modifié hors de Project OS/);
    const sync = await apply(c.id, d);
    expect(readFileSync(join(wsDir, sync.previousCopy!), 'utf8')).toBe('autre contenu');
  });
});

describe('relance (C-J-5 à C-J-11)', () => {
  type Db = { exec: (q: string) => void; all: <T>(q: string, ...a: unknown[]) => T[]; run: (q: string, ...a: unknown[]) => void };
  const links = (id: string) => db().all('SELECT * FROM connector_links WHERE connection_id = ? ORDER BY entry_key', id);
  const db = () => (app as unknown as { session: { db: Db } }).session.db;

  it('échec au milieu des écritures du noyau : rien n’est modifié (objets, liens, fichier), cause tracée, reprise', async () => {
    const a1 = await action('Recenser');
    const a2 = await action('Choisir');
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    editSheet((rows) => [rows[0]!, [a1.ref, 'Recenser', '', '05/10/2026', 'À faire'], [a2.ref, 'Choisir', '', '06/10/2026', 'À faire']]);
    const a = await analyse(c.id);
    expect(a.counts.toProject).toBe(2);
    // La deuxième écriture du noyau échoue (déclencheur de test) après la première.
    db().exec(`CREATE TEMP TRIGGER echec_test BEFORE UPDATE ON items WHEN NEW.id = '${a2.id}' BEGIN SELECT RAISE(ABORT, 'panne simulée'); END;`);
    const before = await snapshot();
    const linksBefore = links(c.id);
    const err = await apply(c.id, a).catch((e) => e);
    expect(err).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('panne simulée') });
    const after = await snapshot();
    expect(after.items).toEqual(before.items);
    expect(after.file).toEqual(before.file);
    expect(links(c.id)).toEqual(linksBefore);
    expect((await app.call('connectors.syncs', { connectionId: c.id }))[0]).toMatchObject({ outcome: 'failed', error: expect.stringContaining('panne simulée') });
    db().exec('DROP TRIGGER echec_test');
    await apply(c.id, await analyse(c.id));
    expect((await app.call('items.get', { id: a2.id })).fields.echeance).toBe('2026-10-06');
  });

  it('fichier d’un autre outil : séparateur « , », Windows-1252 et fins de ligne conservés ; cellules libres identiques ; identifiants remplacés et gardés dans la provenance', async () => {
    const a1 = await action('Recenser les besoins');
    const text = ['N°,Intitulé,Échéance,Statut,Écart,Téléphone', 'T-1,Recenser les besoins,01/10/2026,À faire,"-1,5",+33 6 12 34 56 78', 'T-2,Former les agents,02/11/2026,À faire,,', ''].join('\n');
    writeFileSync(file, encodeWindows1252(text));
    const cfg: SpreadsheetConfig = { typeKey: 'action', idColumn: 'N°', fields: [{ target: 'title', column: 'Intitulé', master: 'project' }, { target: 'field:echeance', column: 'Échéance', master: 'file' }, { target: 'state', column: 'Statut', master: 'file' }] };
    const c = await connect(cfg);
    const a = await analyse(c.id);
    const shown = a.rows.flatMap((r) => r.warnings).join(' ');
    expect(shown).toContain(`l’identifiant « T-1 » de la colonne « N° » sera remplacé par la référence ${a1.ref}`);
    expect(shown).toContain('« T-2 » sera remplacé par la référence Project OS de l’objet créé');
    const sync = await apply(c.id, a);
    const created = (await app.call('items.list', { projectId })).find((i) => i.title === 'Former les agents')!;
    expect(created.origin).toMatchObject({ kind: 'connector', sourceLabel: expect.stringContaining('(référence d’origine « T-2 »)') });
    const bytes = new Uint8Array(readFileSync(file));
    expect(decodeBytes(bytes)).toMatchObject({ encoding: 'windows-1252', bom: false });
    const after = decodeBytes(bytes).text;
    expect(after).toBe(
      [`N°,Intitulé,Échéance,Statut,Écart,Téléphone`, `${a1.ref},Recenser les besoins,01/10/2026,À faire,"-1,5",+33 6 12 34 56 78`, `${created.ref},Former les agents,02/11/2026,À faire,,`, ''].join('\n'),
    );
    expect(sync.outcome).toBe('applied');
  });

  it('refus d’un autre format que CSV ou XLSX à la création, avec le message de la lecture ; chemin dans l’espace refusé (lien, dossier « ..x »)', async () => {
    await expect(app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'X', filePath: join(env.root, 'suivi.ods'), spreadsheet: CONFIG })).rejects.toMatchObject({
      details: expect.arrayContaining([{ message: 'Le tableur d’échange est un fichier CSV ou un classeur Excel (.xlsx) : enregistrez la feuille dans l’un de ces formats depuis votre tableur, puis choisissez ce fichier.' }]),
    });
    // Choix d'une feuille : classeur seulement (EC-30).
    await expect(app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'X', filePath: join(env.root, 'suivi.csv'), spreadsheet: { ...CONFIG, sheet: 'Suivi' } })).rejects.toMatchObject({
      details: expect.arrayContaining([{ message: expect.stringContaining('ne vaut que pour un classeur Excel') }]),
    });
    const refused = { code: 'VALIDATION', details: expect.arrayContaining([{ message: expect.stringContaining('hors du dossier de l’Espace de travail') }]) };
    mkdirSync(join(wsDir, '..x'));
    await expect(app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'X', filePath: join(wsDir, '..x', 'f.csv'), spreadsheet: CONFIG })).rejects.toMatchObject(refused);
    symlinkSync(wsDir, join(env.root, 'lien'));
    await expect(app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'X', filePath: join(env.root, 'lien', 'f.csv'), spreadsheet: CONFIG })).rejects.toMatchObject(refused);
    // Lien vers l'espace suivi d'un sous-dossier encore absent (NOUVEAU-J-7, aide commune sur le chemin réel).
    await expect(app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'X', filePath: join(env.root, 'lien', 'absent', 'f.csv'), spreadsheet: CONFIG })).rejects.toMatchObject(refused);
    mkdirSync(join(env.root, '..voisin'));
    expect(await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Voisin', filePath: join(env.root, '..voisin', 'f.csv'), spreadsheet: CONFIG })).toMatchObject({ label: 'Voisin' });
  });

  it('correspondances de valeurs : proposées dans l’analyse, choisies, conservées par une modification de la connexion', async () => {
    const a1 = await action('Recenser');
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    editSheet((rows) => [rows[0]!, [a1.ref, 'Recenser', '', '', 'Suspendue']]);
    const a = await analyse(c.id);
    expect(a.valueChoices).toEqual([expect.objectContaining({ target: 'state', raw: 'Suspendue', resolved: false })]);
    expect(a.rows[0]).toMatchObject({ status: 'error' });
    const mapped = await app.call('connectors.update', { id: c.id, rev: c.rev, spreadsheet: { ...CONFIG, valueMappings: { state: { Suspendue: 'bloquee' } } } });
    const renamed = await app.call('connectors.update', { id: c.id, rev: mapped.rev, label: 'Suivi renommé' });
    expect(renamed.spreadsheet?.valueMappings).toEqual({ state: { Suspendue: 'bloquee' } });
    const b = await analyse(c.id);
    expect(b.rows[0]).toMatchObject({ status: 'update', state: { to: 'Bloquée' } });
    await apply(c.id, b);
    expect((await app.call('items.get', { id: a1.id })).state).toBe('bloquee');
  });

  it('échec d’écriture : aucune copie orpheline de la version précédente', async () => {
    await action('Recenser');
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    editSheet((rows) => [...rows, ['', 'Nouvelle', '', '', 'À faire']]);
    Object.assign(partage, { racine: env.root, tenu: file });
    await expect(apply(c.id, await analyse(c.id))).rejects.toMatchObject({ code: 'CONFLICT' });
    const failed = (await app.call('connectors.syncs', { connectionId: c.id }))[0]!;
    expect(failed.outcome).toBe('failed');
    expect(readdirSync(join(wsDir, 'files', 'connectors', c.id))).not.toContain(failed.id);
  });
});

describe('relance 2 (NOUVEAU-J-5 à J-8)', () => {
  type Db = { exec: (q: string) => void; run: (q: string, ...a: unknown[]) => void };
  const db = () => (app as unknown as { session: { db: Db } }).session.db;
  const asciiCfg: SpreadsheetConfig = { typeKey: 'action', idColumn: 'Ref', fields: [{ target: 'title', column: 'Titre', master: 'project' }] };

  it('fichier ASCII sans BOM et caractères accentués : Windows-1252 choisi et annoncé avant confirmation ; hors Windows-1252 : UTF-8 avec BOM', async () => {
    await action('Reunion de lancement');
    writeFileSync(file, 'Ref;Titre\r\n');
    const c = await connect(asciiCfg);
    await apply(c.id, await analyse(c.id));
    expect(readFileSync(file).every((b) => b < 0x80)).toBe(true);
    await action('Réunion de clôture');
    const a = await analyse(c.id);
    expect(a.warnings).toEqual(expect.arrayContaining([expect.stringContaining('sera réécrit en Windows-1252')]));
    await apply(c.id, a);
    const bytes = new Uint8Array(readFileSync(file));
    expect(decodeBytes(bytes)).toMatchObject({ encoding: 'windows-1252', bom: false });
    expect(decodeBytes(bytes).text).toContain('Réunion de clôture');

    const ics = join(env.root, 'echange', 'autre.csv');
    writeFileSync(ics, 'Ref;Titre\r\n');
    const d = await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Autre', filePath: ics, spreadsheet: { ...asciiCfg, typeKey: 'decision' } });
    await app.call('items.create', { projectId, typeKey: 'decision', title: 'Choix Ω' });
    const b = await analyse(d.id);
    expect(b.warnings).toEqual(expect.arrayContaining([expect.stringContaining('sera réécrit en UTF-8 avec BOM')]));
    await apply(d.id, b);
    expect(decodeBytes(new Uint8Array(readFileSync(ics)))).toMatchObject({ encoding: 'utf-8', bom: true });
  });

  it('modification de la connexion sans `valueMappings` (API) : correspondances gardées ; objet vide : retirées explicitement', async () => {
    const c = await connect({ ...CONFIG, valueMappings: { state: { Suspendue: 'bloquee' } } });
    const kept = await app.call('connectors.update', { id: c.id, rev: c.rev, spreadsheet: CONFIG });
    expect(kept.spreadsheet?.valueMappings).toEqual({ state: { Suspendue: 'bloquee' } });
    const cleared = await app.call('connectors.update', { id: c.id, rev: kept.rev, spreadsheet: { ...CONFIG, valueMappings: {} } });
    expect(cleared.spreadsheet?.valueMappings).toEqual({});
  });

  it('dossier devenu un lien vers l’espace : refus à l’analyse et à l’application', async () => {
    const dir = join(env.root, 'externe');
    mkdirSync(dir);
    const path = join(dir, 'suivi.csv');
    const c = await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Externe', filePath: path, spreadsheet: CONFIG });
    const ok = await analyse(c.id);
    renameSync(dir, `${dir}-ancien`);
    symlinkSync(wsDir, dir);
    const a = await analyse(c.id);
    expect(a.problems[0]).toContain('désormais dans le dossier de l’Espace de travail');
    await expect(apply(c.id, ok)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(join(wsDir, 'suivi.csv'))).toBe(false);
  });

  it('échec après l’écriture du fichier : version précédente remise en place, sa copie retirée, échec tracé', async () => {
    await action('Recenser');
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    await action('Choisir');
    const before = readFileSync(file);
    // L'événement d'une synchronisation réussie est refusé (déclencheur de test) : l'échec survient après le renommage.
    db().exec(`CREATE TEMP TRIGGER echec_evenement BEFORE INSERT ON events WHEN NEW.entity_kind = 'connector_sync' AND NEW.data NOT LIKE '%"error"%' BEGIN SELECT RAISE(ABORT, 'panne après écriture'); END;`);
    const err = await apply(c.id, await analyse(c.id)).catch((e) => e);
    expect(err.message).toContain('panne après écriture');
    expect(readFileSync(file)).toEqual(before);
    const failed = (await app.call('connectors.syncs', { connectionId: c.id }))[0]!;
    expect(failed).toMatchObject({ outcome: 'failed' });
    expect(existsSync(join(wsDir, 'files', 'connectors', c.id, failed.id))).toBe(false);
    db().exec('DROP TRIGGER echec_evenement');
  });

  it('échec de la restauration : la cause est rendue (copie laissée dans l’espace)', () => {
    const target = join(env.root, 'echange', 'r.csv');
    writeFileSync(target, 'avant');
    const backup = join(env.root, 'copies', 'sync', 'avant-r.csv');
    const w = writeExchange(target, 'après', createHash('sha256').update('avant').digest('hex'), backup);
    rmSync(backup);
    expect(w.restore()).toContain('n’a pas pu être remise en place');
  });

  it('commentaire de transition : il dit venir de la synchronisation confirmée', async () => {
    const a1 = await action('Recenser');
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    editSheet((rows) => [rows[0]!, [a1.ref, 'Recenser', '', '', 'En cours']]);
    await apply(c.id, await analyse(c.id));
    const ev = (await app.call('history.list', { projectId, limit: 20 })).find((e) => e.action === 'transitioned')!;
    expect(ev.data).toMatchObject({ comment: 'Synchronisation confirmée de « Suivi partagé » : statut repris de « suivi.csv »' });
  });

  it('refus d’un autre format à l’analyse (chemin enregistré avant la règle), avec le message de la création', async () => {
    const c = await connect();
    db().run('UPDATE connector_connections SET file_path = ? WHERE id = ?', join(env.root, 'echange', 'suivi.ods'), c.id);
    // Chemin changé directement en base (comme un chemin enregistré avant la règle) : la connexion reste celle de ce poste.
    chooseConnectorHere(app, c.id);
    const a = await analyse(c.id);
    expect(a.problems).toEqual(['Le tableur d’échange est un fichier CSV ou un classeur Excel (.xlsx) : enregistrez la feuille dans l’un de ces formats depuis votre tableur, puis choisissez ce fichier.']);
  });
});

describe('relance 3 (NOUVEAU-J2-2, J2-3, J2-5)', () => {
  type Raw = { function: (name: string, fn: (...a: unknown[]) => unknown) => void };
  type Db = { exec: (q: string) => void; db: Raw };
  const db = () => (app as unknown as { session: { db: Db } }).session.db;

  it('valeur par défaut accentuée dans un fichier ASCII : aperçu exact, Windows-1252 annoncé puis appliqué', async () => {
    const def = structuredClone(simpleMethod);
    const prio = def.objectTypes.find((t) => t.key === 'action')!.fields.find((f) => f.key === 'priorite')!;
    prio.options = prio.options!.map((o) => (o.key === 'normale' ? { ...o, label: 'Médiane' } : o));
    await app.call('methods.importDefinition', { definition: { ...def, key: 'exemple.defaut_accent', version: '1.0.0', name: 'Exemple valeur par défaut accentuée' } });
    projectId = (await app.call('projects.create', { name: 'Accents', methodKey: 'exemple.defaut_accent' })).id;
    writeFileSync(file, 'Ref;Titre;Priorite\r\n;Nouvelle;\r\n');
    const cfg: SpreadsheetConfig = { typeKey: 'action', idColumn: 'Ref', fields: [{ target: 'title', column: 'Titre', master: 'project' }, { target: 'field:priorite', column: 'Priorite', master: 'file' }] };
    const c = await connect(cfg);
    const a = await analyse(c.id);
    expect(a.rows[0]!.warnings.join(' ')).toContain('Priorite « Médiane »');
    expect(a.warnings).toEqual(expect.arrayContaining([expect.stringContaining('sera réécrit en Windows-1252')]));
    await apply(c.id, a);
    const bytes = new Uint8Array(readFileSync(file));
    expect(decodeBytes(bytes)).toMatchObject({ encoding: 'windows-1252' });
    expect(decodeBytes(bytes).text).toMatch(/^Ref;Titre;Priorite\r\nA-1;Nouvelle;Médiane\r\n$/);
  });

  it('échec de la restauration : message exact (fichier réécrit), trace avec empreinte écrite et copie', async () => {
    await action('Recenser');
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    await action('Choisir');
    const copies = join(wsDir, 'files', 'connectors', c.id);
    // Fonction SQL de test : retire la copie de la version précédente juste avant l'échec, pour que la restauration échoue.
    db().db.function('j_retirer_copie', () => {
      rmSync(copies, { recursive: true, force: true });
      return 0;
    });
    db().exec(`CREATE TEMP TRIGGER echec_restauration BEFORE INSERT ON events WHEN NEW.entity_kind = 'connector_sync' AND NEW.data NOT LIKE '%"error"%' BEGIN SELECT j_retirer_copie(); SELECT RAISE(ABORT, 'panne après écriture'); END;`);
    const err = await apply(c.id, await analyse(c.id)).catch((e) => e);
    expect(err.message).toContain('Project OS n’a pas été modifié, mais le fichier « suivi.csv » a été réécrit');
    expect(err.message).not.toContain('Rien n’a été modifié');
    const failed = (await app.call('connectors.syncs', { connectionId: c.id }))[0]!;
    const written = createHash('sha256').update(readFileSync(file)).digest('hex');
    expect(failed).toMatchObject({ outcome: 'failed', fileAfter: written, previousCopy: expect.stringContaining(`files/connectors/${c.id}/`) });
    expect(failed.error).toContain('n’a pas pu être remise en place');
    // Issue réelle (NOUVEAU-J3-1) : état de la connexion et résumé d'historique.
    expect(failed.fileOutcome).toBe('rewritten');
    expect((await app.call('connectors.get', { id: c.id })).lastSync).toMatchObject({ outcome: 'failed', fileOutcome: 'rewritten' });
    const summary = (await app.call('history.list', { projectId, limit: 1 }))[0]!.data as { summary: string };
    expect(summary.summary).toContain('échouée : Project OS inchangé, mais le fichier « suivi.csv » réécrit n’a pas pu être remis en état');
    expect(summary.summary).not.toContain('rien n’a été modifié');
    db().exec('DROP TRIGGER echec_restauration');
  });

  it('échec après la création du fichier, retrait impossible : message, résumé et issue « fichier créé » (NOUVEAU-J4-1)', async () => {
    await action('Recenser');
    const c = await connect();
    expect(existsSync(file)).toBe(false);
    // Fonction SQL de test : remplace le fichier créé par un dossier juste avant l'échec, pour que son retrait échoue.
    db().db.function('j_bloquer_retrait', () => {
      rmSync(file, { force: true });
      mkdirSync(join(file, 'occupe'), { recursive: true });
      return 0;
    });
    db().exec(`CREATE TEMP TRIGGER echec_creation BEFORE INSERT ON events WHEN NEW.entity_kind = 'connector_sync' AND NEW.data NOT LIKE '%"error"%' BEGIN SELECT j_bloquer_retrait(); SELECT RAISE(ABORT, 'panne après écriture'); END;`);
    const err = await apply(c.id, await analyse(c.id)).catch((e) => e);
    expect(err.message).toContain('Project OS n’a pas été modifié, mais le fichier « suivi.csv » a été créé et il n’a pas pu être retiré');
    const failed = (await app.call('connectors.syncs', { connectionId: c.id }))[0]!;
    expect(failed).toMatchObject({ outcome: 'failed', fileOutcome: 'created', previousCopy: null });
    expect((await app.call('connectors.get', { id: c.id })).lastSync).toMatchObject({ outcome: 'failed', fileOutcome: 'created' });
    const summary = (await app.call('history.list', { projectId, limit: 1 }))[0]!.data as { summary: string };
    expect(summary.summary).toContain('mais le fichier « suivi.csv » créé n’a pas pu être remis en état');
    db().exec('DROP TRIGGER echec_creation');
  });

  it('fichier à fins de ligne LF avec un CRLF dans une cellule : les lignes ajoutées finissent par LF', async () => {
    const a1 = await action('Recenser');
    const cfg: SpreadsheetConfig = { typeKey: 'action', idColumn: 'Ref', fields: [{ target: 'title', column: 'Titre', master: 'project' }] };
    writeFileSync(file, `Ref;Titre;Note\n${a1.ref};Recenser;"deux\r\nlignes"\n`);
    const c = await connect(cfg);
    await apply(c.id, await analyse(c.id));
    await action('Choisir');
    await apply(c.id, await analyse(c.id));
    const text = readFileSync(file, 'utf8');
    expect(text).toMatch(/"deux\r\nlignes"\nA-2;Choisir;\n$/);
  });
});

describe('relance 4 (CH-11, NOUVEAU-J3-1 à J3-3)', () => {
  it('un fichier « suivi.csv.part » de l’utilisateur est conservé après l’application', async () => {
    await action('Recenser');
    writeFileSync(`${file}.part`, 'fichier de l’utilisateur');
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    expect(readFileSync(`${file}.part`, 'utf8')).toBe('fichier de l’utilisateur');
    expect(readdirSync(join(file, '..')).filter((f) => f.endsWith(TEMP_SUFFIX))).toEqual([]);
  });

  it('fichier d’échange protégé en écriture : refus expliqué, rien n’est modifié', async () => {
    await action('Recenser');
    const c = await connect();
    await apply(c.id, await analyse(c.id));
    await action('Choisir');
    chmodSync(file, 0o444);
    const before = await snapshot();
    const err = await apply(c.id, await analyse(c.id)).catch((e) => e);
    expect(err).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('verrouillé ou protégé en écriture') });
    expect((await snapshot()).items).toEqual(before.items);
    expect(readFileSync(file, 'utf8')).toBe(before.file);
    chmodSync(file, 0o644);
  });

  it('méthode à phases : la phase par défaut écrite vers le fichier est annoncée', async () => {
    projectId = (await app.call('projects.create', { name: 'Étapes', methodKey: 'builtin.phases' })).id;
    const cfg: SpreadsheetConfig = { typeKey: 'action', idColumn: 'Ref', fields: [{ target: 'title', column: 'Titre', master: 'project' }, { target: 'phase', column: 'Étape', master: 'file' }] };
    writeFileSync(file, 'Ref;Titre;Étape\r\n;Nouvelle;\r\n');
    const c = await connect(cfg);
    const a = await analyse(c.id);
    expect(a.rows[0]!.warnings.join(' ')).toContain('Étape « Cadrage »');
    await apply(c.id, a);
    expect(readFileSync(file, 'utf8')).toMatch(/;Nouvelle;Cadrage\r\n$/);
  });

  it('changement de type d’une connexion jamais synchronisée : retrait des correspondances de valeurs tracé', async () => {
    const c = await connect({ ...CONFIG, valueMappings: { state: { Suspendue: 'bloquee' } } });
    const decisionCfg: SpreadsheetConfig = { typeKey: 'decision', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' }] };
    const updated = await app.call('connectors.update', { id: c.id, rev: c.rev, spreadsheet: decisionCfg });
    expect(updated.spreadsheet?.valueMappings).toBeUndefined();
    const ev = (await app.call('history.list', { projectId, limit: 1 }))[0]!;
    expect((ev.data as { summary: string }).summary).toContain('correspondances de valeurs de l’ancien type retirées');
  });
});

/** Classeur écrit « dans le tableur » (remplace le fichier existant). */
function rewriteXlsx(path: string, sheets: Parameters<typeof writeXlsx>[1]): void {
  rmSync(path, { force: true });
  writeXlsx(path, sheets);
}

/** Classeur relu comme par la lecture de l'import : contenu de chaque partie (ordre de l'archive) et lignes d'une feuille. */
function readWorkbookFile(path: string, sheetName?: string): { parts: Map<string, Buffer>; rows: string[][] } {
  const zip = ZipReader.open(path);
  const parts = new Map(zip.entries.map((e) => [e.name, zip.read(e)] as const));
  zip.close();
  const text = (n: string) => parts.get(n)?.toString('utf8');
  const { sheets, date1904 } = workbookSheets(text('xl/workbook.xml')!, text('xl/_rels/workbook.xml.rels')!);
  const sheet = sheetName ? sheets.find((x) => x.name === sheetName)! : sheets[0]!;
  const strings = text('xl/sharedStrings.xml');
  const styles = text('xl/styles.xml');
  const rows = readXlsxSheet(text(sheet.path)!, strings ? sharedStrings(strings) : [], styles ? dateStyles(styles) : new Set(), date1904).records.map((r) => r.cells);
  return { parts, rows };
}

describe('classeur XLSX (écart EC-30)', () => {
  let xlsx: string;
  beforeEach(() => {
    xlsx = join(env.root, 'echange', 'suivi.xlsx');
  });
  const connectXlsx = (config: SpreadsheetConfig = { ...CONFIG, sheet: 'Suivi' }) =>
    app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Classeur partagé', filePath: xlsx, spreadsheet: config });
  const HEADER = ['Référence', 'Titre', 'Responsable', 'Échéance', 'Statut'];

  it('nouveau classeur : export dans la feuille nommée, relu par la lecture de l’import ; modification du classeur reprise', async () => {
    const a1 = await action('Recenser les besoins', { responsable: 'Camille', echeance: '2026-10-01' });
    const c = await connectXlsx();
    const a = await analyse(c.id);
    expect(a.file).toMatchObject({ format: 'xlsx', sheet: 'Suivi', exists: false });
    await apply(c.id, a);
    expect(readWorkbookFile(xlsx, 'Suivi').rows).toEqual([HEADER, [a1.ref, 'Recenser les besoins', 'Camille', '01/10/2026', 'À faire']]);
    expect((await analyse(c.id)).nothingToDo).toBe(true);
    // Le classeur est modifié dans le tableur (échéance au format date, statut) : repris pour les champs dont il est maître.
    rewriteXlsx(xlsx, [{ name: 'Suivi', rows: [HEADER, [a1.ref, 'Recenser les besoins', 'Camille', { date: excelSerial('2026-10-15'), style: 'custom' }, 'En cours']] }]);
    const b = await analyse(c.id);
    expect(b.counts).toMatchObject({ toProject: 1 });
    await apply(c.id, b);
    const item = (await app.call('items.list', { projectId })).find((i) => i.id === a1.id)!;
    expect(item.fields.echeance).toBe('2026-10-15');
    expect(item.state).toBe('en_cours');
  });

  it('formats:xlsx:export — classeur existant : seules les cellules synchronisées de la feuille changent ; autres feuilles, styles, formules et textes partagés conservés', async () => {
    const a1 = await action('Recenser les besoins', { responsable: 'Camille' });
    rewriteXlsx(xlsx, [
      { name: 'Notes', rows: [['Libre'], ['Texte', 12]] },
      {
        name: 'Suivi',
        rows: [
          [...HEADER, 'Commentaire'],
          ['', 'Recenser les besoins', 'Dominique', { date: excelSerial('2026-10-01'), style: 'custom' }, 'À faire', { formulaText: 'ab' }],
          ['', 'Former les agents', '', null, 'À faire', 'libre'],
        ],
      },
    ]);
    const before = readWorkbookFile(xlsx, 'Suivi');
    // Inspection : feuilles du classeur, feuille choisie.
    expect((await app.call('connectors.inspect', { projectId, typeKey: 'action', filePath: xlsx })).file).toMatchObject({ format: 'xlsx', sheets: ['Notes', 'Suivi'], sheet: 'Notes' });
    expect((await app.call('connectors.inspect', { projectId, typeKey: 'action', filePath: xlsx, sheet: 'Suivi' })).file).toMatchObject({ headers: [...HEADER, 'Commentaire'], dataRows: 2, sheet: 'Suivi' });
    const c = await connectXlsx();
    await apply(c.id, await analyse(c.id));
    const after = readWorkbookFile(xlsx, 'Suivi');
    expect([...after.parts.keys()]).toEqual([...before.parts.keys()]);
    for (const [name, data] of before.parts) if (name !== 'xl/worksheets/sheet2.xml' && name !== 'xl/workbook.xml') expect(after.parts.get(name), name).toEqual(data);
    // Classeur avec formules : seul l'attribut de recalcul à l'ouverture est ajouté à `workbook.xml` (NOUVEAU-D-8).
    expect(after.parts.get('xl/workbook.xml')!.toString('utf8')).toBe(before.parts.get('xl/workbook.xml')!.toString('utf8').replace('</sheets>', '</sheets><calcPr fullCalcOnLoad="1"/>'));
    const xml = after.parts.get('xl/worksheets/sheet2.xml')!.toString('utf8');
    expect(xml).toContain('<f>CONCATENATE("a","b")</f>');
    expect(xml).toContain(`<c r="D2" s="2"><v>${excelSerial('2026-10-01')}</v></c>`);
    const created = (await app.call('items.list', { projectId })).find((i) => i.title === 'Former les agents')!;
    expect(after.rows).toEqual([
      [...HEADER, 'Commentaire'],
      [a1.ref, 'Recenser les besoins', 'Camille', '2026-10-01', 'À faire', 'ab'],
      [created.ref, 'Former les agents', '', '', 'À faire', 'libre'],
    ]);
    expect((await app.call('items.list', { projectId })).find((i) => i.id === a1.id)!.fields.echeance).toBe('2026-10-01');
    expect((await analyse(c.id)).nothingToDo).toBe(true);
    // Feuille renommée ou retirée dans le classeur : refus expliqué, rien n'est écrit.
    rewriteXlsx(xlsx, [{ name: 'Autre', rows: [HEADER] }]);
    const missing = await analyse(c.id);
    expect(missing.problems[0], JSON.stringify(missing.problems)).toContain('La feuille « Suivi » n’existe pas dans ce classeur (feuilles : « Autre »)');
    expect(missing.problems.length, JSON.stringify(missing.problems)).toBe(1);
  });

  it('formats:xlsx:export — cellule à formule que la synchronisation modifierait : analyse bloquée avant confirmation, classeur intact ; le fichier maître de la colonne débloque', async () => {
    await action('Recenser les besoins', { responsable: 'Camille' });
    rewriteXlsx(xlsx, [{ name: 'Suivi', rows: [HEADER, ['', 'Recenser les besoins', { formulaText: 'ab' }, null, 'À faire']] }]);
    const bytes = readFileSync(xlsx);
    const c = await connectXlsx();
    const a = await analyse(c.id);
    expect(a.problems).toEqual([expect.stringContaining('Feuille « Suivi » : la cellule C2 contient une formule (ou un résultat de formule matricielle), que Project OS ne remplace jamais. Rien ne sera écrit')]);
    // Lignes affichées : les décisions restent modifiables (NOUVEAU-D-3).
    expect(a.rows.length).toBeGreaterThan(0);
    await expect(apply(c.id, a)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(readFileSync(xlsx)).toEqual(bytes);
    const fields = CONFIG.fields.map((f) => (f.target === 'field:responsable' ? { ...f, master: 'file' as const } : f));
    const updated = await app.call('connectors.update', { id: c.id, rev: c.rev, spreadsheet: { ...CONFIG, fields, sheet: 'Suivi' } });
    const b = await analyse(updated.id);
    expect(b.problems).toEqual([]);
    await apply(updated.id, b);
    const [item] = await app.call('items.list', { projectId });
    expect(item!.fields.responsable).toBe('ab');
    expect(readWorkbookFile(xlsx).parts.get('xl/worksheets/sheet1.xml')!.toString('utf8')).toContain('<f>CONCATENATE("a","b")</f>');
  });

  it('feuille toujours enregistrée par le serveur, même sans choix de l’interface (NOUVEAU-D-2)', async () => {
    const withoutSheet = { ...CONFIG };
    const created = await connectXlsx(withoutSheet);
    expect(created.spreadsheet?.sheet).toBe('Feuille1');
    rmSync(xlsx, { force: true });
    await app.call('connectors.archive', { id: created.id, rev: created.rev, reason: 'essai' });
    rewriteXlsx(xlsx, [{ name: 'Suivi', rows: [HEADER] }, { name: 'Notes', rows: [['x']] }]);
    const existing = await connectXlsx(withoutSheet);
    expect(existing.spreadsheet?.sheet).toBe('Suivi');
    // Onglets réordonnés ensuite : la feuille enregistrée reste celle synchronisée.
    rewriteXlsx(xlsx, [{ name: 'Notes', rows: [['x']] }, { name: 'Suivi', rows: [HEADER] }]);
    expect((await analyse(existing.id)).file.sheet).toBe('Suivi');
    // Nom de feuille lu tel quel, espace initiale comprise (NOUVEAU-D-6).
    rewriteXlsx(xlsx, [{ name: ' Suivi', rows: [HEADER] }]);
    const spaced = await app.call('connectors.update', { id: existing.id, rev: existing.rev, spreadsheet: { ...CONFIG, sheet: ' Suivi' } });
    const a = await analyse(spaced.id);
    expect(a.problems).toEqual([]);
    expect(a.file.sheet).toBe(' Suivi');
  });

  it('ligne de titre au-dessus du tableau : en-tête reconnu dessous, titre jamais écrit (NOUVEAU-D-7)', async () => {
    const a1 = await action('Recenser les besoins', { responsable: 'Camille' });
    rewriteXlsx(xlsx, [{ name: 'Suivi', rows: [['Suivi des actions'], [], HEADER, ['', 'Recenser les besoins', 'Camille', null, 'À faire']] }]);
    const inspected = await app.call('connectors.inspect', { projectId, typeKey: 'action', filePath: xlsx, sheet: 'Suivi' });
    expect(inspected.file).toMatchObject({ headers: HEADER, dataRows: 1 });
    const c = await connectXlsx();
    const a = await analyse(c.id);
    expect(a.warnings.join(' ')).not.toContain('sera ajoutée');
    await apply(c.id, a);
    expect(readWorkbookFile(xlsx, 'Suivi').rows).toEqual([['Suivi des actions'], [], HEADER, [a1.ref, 'Recenser les besoins', 'Camille', '', 'À faire']]);
  });

  it('ligne ajoutée : styles de la dernière ligne de données repris (date au format date) ; classeur sans formule : `workbook.xml` inchangé', async () => {
    await action('Recenser les besoins');
    const a2 = await action('Former les agents', { echeance: '2026-11-02' });
    rewriteXlsx(xlsx, [{ name: 'Suivi', rows: [HEADER, ['', 'Recenser les besoins', '', { date: excelSerial('2026-10-01'), style: 'custom' }, 'À faire']] }]);
    const before = readWorkbookFile(xlsx, 'Suivi');
    const c = await connectXlsx({ ...CONFIG, fields: CONFIG.fields.map((f) => ({ ...f, master: 'project' as const })), sheet: 'Suivi' });
    await apply(c.id, await analyse(c.id));
    const after = readWorkbookFile(xlsx, 'Suivi');
    expect(after.parts.get('xl/workbook.xml')).toEqual(before.parts.get('xl/workbook.xml'));
    expect(after.parts.get('xl/worksheets/sheet1.xml')!.toString('utf8')).toContain(`<c r="D3" s="2"><v>${excelSerial('2026-11-02')}</v></c>`);
    expect(after.rows[2]!.slice(0, 2)).toEqual([a2.ref, 'Former les agents']);
  });

  it('ligne à retirer qui contient une formule (colonne non synchronisée) : bloquée avec un message propre, lignes affichées, décision modifiable (NOUVEAU-D-3)', async () => {
    const [a1, a2] = [await action('Un'), await action('Deux')];
    const c = await connectXlsx();
    await apply(c.id, await analyse(c.id));
    rewriteXlsx(xlsx, [{ name: 'Suivi', rows: [[...HEADER, 'Calcul'], [a1.ref, 'Un', '', '', 'À faire'], [a2.ref, 'Deux', '', '', 'À faire', { formulaText: 'ab' }]] }]);
    await app.call('items.delete', { id: a2.id, rev: a2.rev });
    const row = (await analyse(c.id)).rows.find((r) => r.ref === a2.ref)!;
    const choices: SyncChoices = { rows: { [row.id]: 'remove_row' } };
    const blocked = await analyse(c.id, choices);
    expect(blocked.problems).toEqual([expect.stringContaining('Feuille « Suivi » : la ligne 3 à retirer contient une formule (F3), que Project OS ne vide jamais.')]);
    expect(blocked.rows.length).toBeGreaterThan(0);
    expect(blocked.nothingToDo).toBe(false);
    const bytes = readFileSync(xlsx);
    await expect(apply(c.id, blocked, choices)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(readFileSync(xlsx)).toEqual(bytes);
    // Garder la ligne : plus de blocage.
    const keep: SyncChoices = { rows: { [row.id]: 'keep' } };
    expect((await analyse(c.id, keep)).problems).toEqual([]);
  });

  it('archive piégée : partie en double, taille décompressée déclarée excessive (refus avant lecture)', () => {
    const dup = ZipWriter.inMemory();
    dup.add('xl/workbook.xml', Buffer.from('<workbook/>'));
    dup.add('xl/workbook.xml', Buffer.from('<workbook/>'));
    dup.finish();
    const caught = (fn: () => unknown) => {
      try {
        fn();
      } catch (e) {
        return e;
      }
      return null;
    };
    expect(caught(() => workbookEntries(dup.bytes()))).toMatchObject({ code: 'VALIDATION', details: { detail: 'partie en double : xl/workbook.xml' } });
    const big = ZipWriter.inMemory();
    big.add('xl/worksheets/sheet1.xml', Buffer.from('<worksheet/>'));
    big.finish();
    const bytes = Buffer.from(big.bytes());
    // Taille décompressée déclarée dans le répertoire central : 4 Go - 2.
    const central = bytes.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    bytes.writeUInt32LE(0xfffffffe, central + 24);
    expect(() => workbookEntries(bytes)).toThrow(/trop volumineux une fois décompressé/);
  });

  it('ligne retirée sur choix explicite : vidée sans décaler les suivantes', async () => {
    const [a1, a2, a3] = [await action('Un'), await action('Deux'), await action('Trois')];
    const c = await connectXlsx();
    await apply(c.id, await analyse(c.id));
    await app.call('items.delete', { id: a2.id, rev: a2.rev });
    const probe = await analyse(c.id);
    const row = probe.rows.find((r) => r.ref === a2.ref)!;
    const choices: SyncChoices = { rows: { [row.id]: 'remove_row' } };
    const chosen = await analyse(c.id, choices);
    expect(chosen.warnings).toContain('Classeur : la ligne 3 sera vidée entièrement, colonnes non synchronisées comprises, sans décaler les suivantes.');
    await apply(c.id, chosen, choices);
    const { rows } = readWorkbookFile(xlsx);
    expect(rows).toHaveLength(4);
    expect(rows[1]![0]).toBe(a1.ref);
    expect(rows[2]!.every((cell) => cell === '')).toBe(true);
    expect(rows[3]![0]).toBe(a3.ref);
  });
});
