/**
 * Import d'un projet déjà commencé (UC-06) via l'API réelle (SQLite temporaire) : aperçu sans aucune écriture,
 * exécution confirmée (objets créés avec leur provenance, mises à jour tracées, lignes en erreur non importées),
 * contrôles bloquants et conditions de transition respectés, empreinte d'aperçu, projet clôturé refusé, nouveau
 * projet créé seulement à l'exécution, annulation d'un lot, compte rendu, documents, persistance après réouverture.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportPreview, ImportSettings } from '../../src/core/contracts/api/imports';
import { encodeWindows1252, reportCsv } from '../../src/core/imports';
import { testEnv, type TestEnv } from '../helpers/backend';
import { documentsSimpleMethod, pilotageSimpleMethod } from '../fixtures/example-methods';
import { excelSerial, writeXlsx } from '../fixtures/imports/xlsx-builder';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let projectId: string;

/** Fichier d'un « projet déjà commencé » : export de tableur Windows (Windows-1252, point-virgule). */
const LEGACY = [
  'N°;Intitulé;Responsable;Début;Échéance;Priorité;Statut;Charge (j)',
  'T-1;Recenser les besoins;Camille Martin;01/09/2026;15/09/2026;Haute;Terminée;3,5',
  'T-2;Rédiger le cahier des charges;Alex Durand;16/09/2026;30/09/2026;Normale;En cours;5',
  'T-3;"Choisir le prestataire; consulter";Alex Durand;01/10/2026;31/02/2026;Normale;À faire;',
  'T-4;Installer les postes;;15/10/2026;01/10/2026;Basse;À faire;2',
  'T-5;Former les agents;Dominique;02/11/2026;20/11/2026;Urgente;Suspendue;1 234,5',
  '',
  ';Recenser les besoins;;;;;;',
].join('\r\n');

function writeLegacy(name = 'suivi-projet.csv', text = LEGACY): string {
  const path = join(env.root, name);
  writeFileSync(path, encodeWindows1252(text));
  return path;
}

async function counts(): Promise<{ items: number; events: number }> {
  const items = await app.call('items.list', { projectId, includeDeleted: true });
  const events = await app.call('history.list', { limit: 1000 });
  return { items: items.length, events: events.length };
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  // Méthode simple + exemple de pilotage (charge des actions, cycle d'achat) : méthode d'exemple des tests.
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'exemple.simple_pilotage' })).id;
});
afterEach(() => env.cleanup());

const preview = (sourcePath: string, settings?: ImportSettings, typeKey = 'action') =>
  app.call('imports.preview', { target: { projectId }, sourcePath, typeKey, ...(settings ? { settings } : {}) });
const execute = (sourcePath: string, p: ImportPreview, settings?: ImportSettings, typeKey = 'action') =>
  app.call('imports.execute', { target: { projectId }, sourcePath, typeKey, fingerprint: p.fingerprint, ...(settings ? { settings } : {}) });

describe('aperçu', () => {
  it('lit le fichier Windows-1252, propose les correspondances, signale les erreurs, et n’écrit rien (formats:csv:preview)', async () => {
    const path = writeLegacy();
    const before = await counts();
    const p = await preview(path);
    expect(await counts()).toEqual(before);
    expect(p.source).toMatchObject({ fileName: 'suivi-projet.csv', encoding: 'windows-1252', encodingDetected: true, delimiter: ';', dataRows: 6, emptyLines: 1 });
    expect(p.columns.map((c) => [c.header, c.target])).toEqual([
      ['N°', 'ref'],
      ['Intitulé', 'title'],
      ['Responsable', 'field:responsable'],
      ['Début', 'field:debut'],
      ['Échéance', 'field:echeance'],
      ['Priorité', 'field:priorite'],
      ['Statut', 'state'],
      ['Charge (j)', 'field:charge'],
    ]);
    const [r1, r2, r3, r4, r5, r6] = p.rows;
    expect(r1).toMatchObject({ status: 'create', line: 2, state: { key: 'terminee', steps: ['Terminée'] } });
    expect(r1!.cells.find((c) => c.target === 'field:echeance')!.display).toBe('15/09/2026');
    expect(r2).toMatchObject({ status: 'create', state: { key: 'en_cours' } });
    // Date inexistante : erreur localisée, pas de correction.
    expect(r3!.status).toBe('error');
    expect(r3!.errors).toEqual([{ column: 'Échéance', message: expect.stringContaining('« 31/02/2026 » : cette date n’existe pas') }]);
    // Contrôle bloquant de la méthode (échéance avant le début) : détecté par le noyau pendant l'aperçu.
    expect(r4!.status).toBe('error');
    expect(r4!.errors[0]!.message).toBe('L’échéance ne peut pas précéder la date de début.');
    // Option et statut inconnus : erreurs, correspondances à choisir.
    expect(r5!.status).toBe('error');
    expect(p.valueChoices.filter((c) => c.mappedTo === null).map((c) => c.raw)).toEqual(['Urgente', 'Suspendue']);
    // Doublon dans le fichier (même titre que la ligne 2).
    expect(r6).toMatchObject({ status: 'skip', duplicateOf: 2 });
    expect(p.counts).toEqual({ create: 2, update: 0, unchanged: 0, skip: 1, error: 3 });
    expect(p.problems).toEqual([]);
  });

  it('les correspondances modifiées sont appliquées (colonne ajoutée, valeurs choisies par l’humain)', async () => {
    const path = writeLegacy();
    const first = await preview(path);
    expect(first.columns.find((c) => c.header === 'Charge (j)')).toMatchObject({ suggested: 'field:charge', samples: ['3,5', '5', '2'] });
    const mapping = first.columns.map((c) => (c.header === 'Responsable' ? '' : c.target));
    const p = await preview(path, { mapping, valueMappings: { 'field:priorite': { Urgente: 'haute' }, state: { Suspendue: 'bloquee' } } });
    const r5 = p.rows[4]!;
    expect(r5.status).toBe('create');
    expect(r5.cells.find((c) => c.target === 'field:charge')!.display).toBe('1234.5');
    expect(r5.cells.some((c) => c.target === 'field:responsable')).toBe(false);
    expect(p.columns.find((c) => c.header === 'Responsable')).toMatchObject({ target: '', suggested: 'field:responsable' });
    expect(r5.state).toMatchObject({ key: 'bloquee', label: 'Bloquée' });
    expect(p.counts).toEqual({ create: 3, update: 0, unchanged: 0, skip: 1, error: 2 });
  });

  it('encodage et séparateur imposés ; UTF-8 avec BOM ; fichier vide ou classeur refusés explicitement', async () => {
    const utf = join(env.root, 'utf8.csv');
    writeFileSync(utf, '﻿Titre,Échéance\n"Action, première",2026-10-01\n');
    const p = await preview(utf);
    expect(p.source).toMatchObject({ encoding: 'utf-8', bom: true, delimiter: ',' });
    expect(p.rows[0]!.title).toBe('Action, première');
    const forced = await preview(utf, { delimiter: ';' });
    expect(forced.columns).toHaveLength(1);
    expect(forced.problems.join(' ')).toContain('Associez une colonne au titre');
    const legacy = await preview(writeLegacy(), { encoding: 'utf-8' });
    expect(legacy.problems.join(' ')).toContain('Windows-1252');
    const empty = join(env.root, 'vide.csv');
    writeFileSync(empty, '');
    expect((await preview(empty)).problems).toContain('Le fichier est vide : aucune ligne d’en-tête.');
    await expect(preview(join(env.root, 'absent.csv'))).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(preview(utf, undefined, 'inconnu')).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('classeur XLSX', () => {
  it('feuille choisie, dates au format date, nombres, booléens et erreurs de formule convertis ou signalés (formats:xlsx:preview, formats:xlsx:import)', async () => {
    const path = join(env.root, 'suivi.xlsx');
    writeXlsx(path, [
      { name: 'Notes', rows: [['Remarque'], ['Rien à importer ici']] },
      {
        name: 'Actions',
        rows: [
          ['Intitulé', 'Responsable', 'Début', 'Échéance', 'Statut', 'Charge (j)'],
          ['Recenser les besoins', { inline: 'Camille Martin' }, { date: excelSerial('2026-09-01') }, { date: excelSerial('2026-09-15'), style: 'custom' }, 'Terminée', 3.5],
          ['Rédiger le cahier des charges', { formulaText: 'Alex Durand' }, { date: excelSerial('2026-09-16') }, { date: excelSerial('2026-09-30') + 0.5 }, 'En cours', { number: 5, style: 'quotedDays' }],
          ['Choisir le prestataire', null, null, null, 'À faire', { error: '#DIV/0!' }],
        ],
      },
    ]);
    const first = await preview(path);
    expect(first.source).toMatchObject({ format: 'xlsx', encoding: null, delimiter: null, sheets: ['Notes', 'Actions'], sheet: 'Notes' });
    expect(first.problems.join(' ')).toContain('Associez une colonne au titre');
    const p = await preview(path, { sheet: 'Actions' });
    expect(p.problems).toEqual([]);
    expect(p.columns.map((c) => c.target)).toEqual(['title', 'field:responsable', 'field:debut', 'field:echeance', 'state', 'field:charge']);
    const [r1, r2, r3] = p.rows;
    expect(r1!.status).toBe('create');
    expect(r1!.cells.map((c) => c.display)).toEqual(['Recenser les besoins', 'Camille Martin', '01/09/2026', '15/09/2026', 'Terminée', '3.5']);
    // Date avec une heure : refusée explicitement, jamais tronquée.
    expect(r2!.status).toBe('error');
    expect(r2!.errors[0]).toMatchObject({ column: 'Échéance', message: expect.stringContaining('heure') });
    // Erreur de formule dans une colonne numérique : signalée.
    expect(r3!.errors[0]).toMatchObject({ column: 'Charge (j)', message: expect.stringContaining('#DIV/0!') });
    const batch = await execute(path, p, { sheet: 'Actions' });
    expect(batch).toMatchObject({ encoding: null, delimiter: null, counts: { created: 1, error: 2 } });
    expect((await app.call('imports.get', { id: batch.id })).settings.sheet).toBe('Actions');
    const [item] = await app.call('items.list', { projectId });
    expect(item!.fields).toMatchObject({ responsable: 'Camille Martin', debut: '2026-09-01', echeance: '2026-09-15', charge: 3.5 });
    expect(item!.state).toBe('terminee');
    // Feuille inconnue, classeur endommagé, ancien format.
    expect((await preview(path, { sheet: 'Absente' })).problems).toContain('La feuille « Absente » n’existe pas dans ce classeur.');
    const broken = join(env.root, 'abime.xlsx');
    writeFileSync(broken, readFileSync(path).subarray(0, 200));
    await expect(preview(broken)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('classeur XLSX lisible') });
    const xls = join(env.root, 'ancien.xls');
    writeFileSync(xls, 'x');
    await expect(preview(xls)).rejects.toMatchObject({ code: 'UNSUPPORTED' });
  });
});

describe('exécution', () => {
  // Windows : « aux.csv » désigne le périphérique AUX (nom réservé même avec extension) ; le fichier source ne peut pas
  // y être créé, le cas ne s'y présente pas. L'essai suivant, sans condition, éprouve la même règle avec un nom que
  // Windows accepte.
  it.skipIf(process.platform === 'win32')('range la copie du fichier source sous un nom portable : un nom réservé par Windows est évité (NOUVEAU-C-1)', async () => {
    const path = writeLegacy('aux.csv');
    const batch = await execute(path, await preview(path));
    expect(batch.fileName).toBe('aux.csv');
    expect(batch.storedPath).toMatch(/^files\/imports\/[^/]+\/aux_\.csv$/);
    expect(readFileSync(join(wsDir, batch.storedPath!))).toEqual(readFileSync(path));
    // L'espace reste sauvegardable et restaurable sous Windows.
    mkdirSync(join(env.root, 'sorties'), { recursive: true });
    await app.call('backup.create', { destination: join(env.root, 'sorties', 'apres-import.posbackup'), password: 'mot-de-passe-de-test' });
  });

  it('range la copie sous un nom portable (blancs regroupés) : nom d’origine gardé, copie identique, espace sauvegardable (témoin NOUVEAU-C-1, tous systèmes)', async () => {
    const path = writeLegacy('suivi   projet.csv');
    const batch = await execute(path, await preview(path));
    expect(batch.fileName).toBe('suivi   projet.csv');
    expect(batch.storedPath).toMatch(/^files\/imports\/[^/]+\/suivi projet\.csv$/);
    expect(readFileSync(join(wsDir, batch.storedPath!))).toEqual(readFileSync(path));
    mkdirSync(join(env.root, 'sorties'), { recursive: true });
    await app.call('backup.create', { destination: join(env.root, 'sorties', 'apres-import.posbackup'), password: 'mot-de-passe-de-test' });
  });

  it('crée les objets avec leur provenance, n’importe pas les lignes en erreur, trace le lot et l’historique (formats:csv:import)', async () => {
    const path = writeLegacy();
    const p = await preview(path);
    const batch = await execute(path, p);
    expect(batch.counts).toEqual({ created: 2, updated: 0, unchanged: 0, skipped: 1, error: 3 });
    expect(batch).toMatchObject({ kind: 'items', typeKey: 'action', typeLabel: 'Action', fileName: 'suivi-projet.csv', encoding: 'windows-1252', delimiter: ';', createdBy: 'Testeur' });
    expect(batch.fileSha256).toBe(p.source.sha256);
    // Fichier source conservé en lecture seule dans l'espace.
    const stored = join(wsDir, batch.storedPath!);
    expect(readFileSync(stored)).toEqual(readFileSync(path));
    expect(statSync(stored).mode & 0o222).toBe(0);

    const items = await app.call('items.list', { projectId });
    expect(items.map((i) => [i.ref, i.title, i.state])).toEqual([
      ['A-1', 'Recenser les besoins', 'terminee'],
      ['A-2', 'Rédiger le cahier des charges', 'en_cours'],
    ]);
    expect(items[0]!.fields).toMatchObject({ responsable: 'Camille Martin', debut: '2026-09-01', echeance: '2026-09-15', priorite: 'haute', duree: 15 });
    expect(items[0]!.origin).toEqual({ kind: 'import', importId: batch.id, sourceLabel: 'suivi-projet.csv, ligne 2 (référence d’origine « T-1 »)' });
    expect(batch.rows.map((r) => [r.line, r.outcome, r.ref])).toEqual([
      [2, 'created', 'A-1'],
      [3, 'created', 'A-2'],
      [4, 'error', null],
      [5, 'error', null],
      [6, 'error', null],
      [8, 'skipped', null],
    ]);
    expect(batch.rows[2]!.message).toContain('Échéance');

    // Historique : création, transition commentée, événement du lot avec résumé.
    const history = await app.call('history.list', { projectId });
    const transition = history.find((e) => e.action === 'transitioned' && e.entityId === items[0]!.id)!;
    expect(transition.data).toMatchObject({ comment: 'Import : statut repris de suivi-projet.csv, ligne 2 (référence d’origine « T-1 »)' });
    const lot = history.find((e) => e.entityKind === 'import')!;
    expect(lot).toMatchObject({ entityId: batch.id, action: 'created', correlationId: batch.id });
    expect((lot.data as { summary: string }).summary).toBe('Import de « suivi-projet.csv » (Action) : 2 créés, 0 mis à jour, 0 inchangé, 1 ignoré, 3 en erreur');
    const created = history.filter((e) => e.action === 'created' && e.entityKind === 'item');
    expect(created.every((e) => e.correlationId === batch.id)).toBe(true);
    expect(await app.call('imports.list', { projectId })).toHaveLength(1);
  });

  it('relance du même fichier : rapprochement par titre, mise à jour tracée, rien de dupliqué', async () => {
    const path = writeLegacy();
    await execute(path, await preview(path));
    const updated = LEGACY.replace('Rédiger le cahier des charges;Alex Durand;16/09/2026;30/09/2026;Normale;En cours', 'Rédiger le cahier des charges;Alex Durand;16/09/2026;07/10/2026;Normale;En cours');
    const path2 = writeLegacy('suivi-v2.csv', updated);
    const p = await preview(path2);
    expect(p.rows[0]).toMatchObject({ status: 'unchanged', match: { ref: 'A-1', by: 'title' } });
    expect(p.rows[1]).toMatchObject({ status: 'update', match: { ref: 'A-2' }, changes: [{ label: 'Échéance', before: '30/09/2026', after: '07/10/2026' }] });
    expect(p.rows[5]).toMatchObject({ status: 'skip', duplicateOf: 2 });
    const batch = await execute(path2, p);
    expect(batch.counts).toMatchObject({ created: 0, updated: 1, unchanged: 1 });
    const items = await app.call('items.list', { projectId });
    expect(items).toHaveLength(2);
    const a2 = items.find((i) => i.ref === 'A-2')!;
    expect(a2.fields.echeance).toBe('2026-10-07');
    // La provenance d'origine est conservée ; la mise à jour est tracée dans l'historique et dans le lot.
    expect(a2.origin).toMatchObject({ kind: 'import', sourceLabel: expect.stringContaining('suivi-projet.csv') });
    expect(batch.rows[1]).toMatchObject({ outcome: 'updated', ref: 'A-2' });
    const ev = (await app.call('history.list', { entityId: a2.id })).find((e) => e.action === 'updated')!;
    // Réponse H-4 : tous les événements d'écriture du lot (créations, mises à jour, transitions, lot) portent son identifiant.
    expect(ev.correlationId).toBe(batch.id);
    const all = await app.call('history.list', { projectId });
    const first = (await app.call('imports.list', { projectId }))[1]!;
    for (const lot of [first, batch]) {
      const events = all.filter((e) => e.correlationId === lot.id);
      expect(events.filter((e) => e.entityKind === 'import').map((e) => e.action)).toEqual(['created']);
      expect(events.length).toBe(1 + lot.counts.created + lot.counts.updated + all.filter((e) => e.action === 'transitioned' && e.correlationId === lot.id).length);
    }
    expect(all.filter((e) => e.entityKind === 'item' && e.action !== 'created' && e.correlationId === null)).toEqual([]);
    expect(ev.changes).toEqual([
      { field: 'fields.duree', before: 15, after: 22 },
      { field: 'fields.echeance', before: '2026-09-30', after: '2026-10-07' },
    ]);
  });

  it('l’humain choisit : créer au lieu de mettre à jour, ignorer une ligne', async () => {
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins' });
    const path = writeLegacy();
    const p0 = await preview(path);
    expect(p0.rows[0]).toMatchObject({ proposed: 'update', allowed: ['update', 'create', 'skip'] });
    const settings: ImportSettings = { decisions: { '0': 'create', '1': 'skip' } };
    const p = await preview(path, settings);
    expect(p.rows[0]!.status).toBe('create');
    expect(p.rows[1]!.status).toBe('skip');
    const batch = await execute(path, p, settings);
    expect(batch.counts).toMatchObject({ created: 1, skipped: 2 });
    expect((await app.call('items.list', { projectId })).map((i) => i.title)).toEqual(['Recenser les besoins', 'Recenser les besoins']);
  });

  it('conditions de transition respectées : une ligne qui ne les remplit pas est en erreur, jamais forcée', async () => {
    const path = join(env.root, 'decisions.csv');
    writeFileSync(path, 'Titre;Décideur;Date de décision;Statut\nChoix de l’outil;Direction;12/09/2026;Prise\nHébergement;;;Prise\nBudget;;;Abandonnée\n');
    const p = await preview(path, undefined, 'decision');
    expect(p.rows[0]).toMatchObject({ status: 'create', state: { key: 'prise' } });
    expect(p.rows[1]!.status).toBe('error');
    expect(p.rows[1]!.errors.map((e) => e.message).join(' ')).toMatch(/Décideur/);
    // Transition à commentaire obligatoire : le commentaire d'import la justifie, l'étape est affichée.
    expect(p.rows[2]).toMatchObject({ status: 'create', state: { key: 'abandonnee', steps: ['Abandonnée'] } });
    // Réponse H-5 : la décision qui arrive dans un état terminé est signalée et exige une confirmation distincte.
    expect(p.rows[0]!.decisionTaken).toBe(true);
    expect(p.rows[0]!.warnings.join(' ')).toContain('Décision importée comme prise (statut « Prise »)');
    expect(p.rows[2]!.decisionTaken).toBe(false);
    expect(p.decisionsTaken).toBe(1);
    await expect(execute(path, p, undefined, 'decision')).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('confirmation distincte') });
    expect(await app.call('items.list', { projectId })).toHaveLength(0);
    const batch = await app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'decision', fingerprint: p.fingerprint, confirmDecisionsTaken: true });
    expect(batch.counts).toMatchObject({ created: 2, error: 1 });
    expect(batch.decisionConfirmation).toMatchObject({ count: 1, confirmedBy: 'Testeur' });
    // CORR-DATES-IMPORT : la date « 12/09/2026 » du fichier d'essai est lisible jour/mois et mois/jour ; l'avertissement s'ajoute au message de la ligne.
    expect(batch.rows[0]!.message).toMatch(/^Décision importée comme prise, confirmée par Testeur\./);
    const [decision] = await app.call('items.list', { projectId });
    expect(decision).toMatchObject({ state: 'prise', origin: { kind: 'import', importId: batch.id, sourceLabel: 'decisions.csv, ligne 2' } });
    const lot = (await app.call('history.list', { projectId })).find((e) => e.entityKind === 'import')!;
    expect((lot.data as { summary: string }).summary).toContain('dont 1 décision importée comme prise, confirmation distincte de Testeur');
  });

  it('empreinte : un changement dans le projet ou les correspondances après l’aperçu est refusé sans écriture', async () => {
    const path = writeLegacy();
    const p = await preview(path);
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Nouvelle action' });
    const before = await counts();
    await expect(execute(path, p)).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(execute(path, p, { decisions: { '0': 'skip' } })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await counts()).toEqual(before);
    expect(existsSync(join(wsDir, 'files', 'imports'))).toBe(false);
  });

  it('projet clôturé : aperçu bloqué, exécution refusée', async () => {
    const project = await app.call('projects.close', { id: projectId, rev: 1, kind: 'approved', comment: 'Terminé.' }).catch(async () => {
      const p = (await app.call('projects.get', { id: projectId })).project;
      return app.call('projects.close', { id: projectId, rev: p.rev, kind: 'derogation', comment: 'Clôture pour le test.' });
    });
    expect(project.status).toBe('closed');
    const path = writeLegacy();
    const p = await preview(path);
    expect(p.problems.join(' ')).toContain('clôturé');
    await expect(execute(path, p)).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('nouveau projet : créé seulement à l’exécution, avec sa méthode', async () => {
    const path = writeLegacy();
    const target = { newProject: { name: 'Projet repris', methodKey: 'builtin.simple' } };
    const p = await app.call('imports.preview', { target, sourcePath: path, typeKey: 'action' });
    expect(p.project).toMatchObject({ id: null, name: 'Projet repris', isNew: true, methodKey: 'builtin.simple' });
    expect(p.counts.create).toBe(2);
    expect((await app.call('projects.list')).map((x) => x.name)).toEqual(['Refonte intranet']);
    const batch = await app.call('imports.execute', { target, sourcePath: path, typeKey: 'action', fingerprint: p.fingerprint });
    const created = (await app.call('projects.list')).find((x) => x.name === 'Projet repris')!;
    expect(batch.projectId).toBe(created.id);
    expect(created.counts.total).toBe(2);
  });
});

describe('lots', () => {
  it('annulation : refusée si un objet a été modifié, sinon objets supprimés et valeurs remises', async () => {
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Rédiger le cahier des charges', fields: { responsable: 'Alex Durand', echeance: '2026-09-20' } });
    const path = writeLegacy();
    const p = await preview(path, { decisions: { '1': 'update' } });
    expect(p.rows[1]).toMatchObject({ status: 'update' });
    const batch = await execute(path, p, { decisions: { '1': 'update' } });
    expect(batch.counts).toMatchObject({ created: 1, updated: 1 });
    // La mise à jour a changé le statut (À faire → En cours) : annulation refusée, motif expliqué.
    expect(batch.revertible.ok).toBe(false);
    expect(batch.revertible.reasons.join(' ')).toContain('ne s’annule que depuis la fiche de l’élément');
    await expect(app.call('imports.revert', { id: batch.id, reason: 'Erreur de fichier' })).rejects.toMatchObject({ code: 'CONFLICT' });

    // Fichier sans statut : l'annulation est possible tant que rien n'a bougé.
    const path2 = join(env.root, 'sans-statut.csv');
    writeFileSync(path2, 'Titre;Échéance;Responsable\nRédiger le cahier des charges;15/10/2026;\nPiloter le déploiement;01/12/2026;Sam\nSuivre la recette;15/12/2026;Sam\n');
    const p2 = await preview(path2);
    const b2 = await execute(path2, p2);
    expect(b2.counts).toMatchObject({ created: 2, updated: 1 });
    expect(b2.revertible).toEqual({ ok: true, reasons: [] });
    // Un objet modifié depuis l'import bloque l'annulation.
    const items = await app.call('items.list', { projectId });
    const recette = items.find((i) => i.title === 'Suivre la recette')!;
    const touched = await app.call('items.update', { id: recette.id, rev: recette.rev, fields: { responsable: 'Lou' } });
    expect((await app.call('imports.get', { id: b2.id })).revertible.reasons).toEqual([`${recette.ref} a été modifié depuis l’import.`]);
    await app.call('items.update', { id: touched.id, rev: touched.rev, fields: { responsable: 'Sam' } });
    // Révision différente même si la valeur est revenue : toujours refusé (aucune modification perdue en silence).
    expect((await app.call('imports.get', { id: b2.id })).revertible.ok).toBe(false);

    // Troisième lot, annulé.
    const path3 = join(env.root, 'lot3.csv');
    writeFileSync(path3, 'Titre;Échéance\nPiloter le déploiement;20/12/2026\nNouvelle tâche;05/01/2027\n');
    const p3 = await preview(path3);
    const b3 = await execute(path3, p3);
    expect(b3.counts).toMatchObject({ created: 1, updated: 1 });
    const seqBeforeRevert = Math.max(...(await app.call('history.list', { projectId })).map((e) => e.seq));
    const reverted = await app.call('imports.revert', { id: b3.id, reason: 'Mauvaise version du fichier' });
    // L'annulation met à jour l'objet rapproché avec l'identifiant du lot (réponse H-4).
    const revertEvents = (await app.call('history.list', { projectId })).filter((e) => e.correlationId === b3.id);
    expect(revertEvents.map((e) => `${e.entityKind}:${e.action}`).sort()).toEqual(
      ['import:created', 'import:imports.reverted', 'item:created', 'item:deleted', 'item:updated', 'item:updated'].sort(),
    );
    // Tous les événements écrits par l'annulation (suppression, remise en état, lot) portent l'identifiant du lot.
    const writtenByRevert = (await app.call('history.list', { projectId })).filter((e) => e.seq > seqBeforeRevert);
    expect(writtenByRevert.map((e) => e.action).sort()).toEqual(['deleted', 'imports.reverted', 'updated']);
    expect(writtenByRevert.every((e) => e.correlationId === b3.id)).toBe(true);
    expect(reverted).toMatchObject({ revertedBy: 'Testeur', revertReason: 'Mauvaise version du fichier', revertible: { ok: false } });
    const after = await app.call('items.list', { projectId });
    expect(after.find((i) => i.title === 'Nouvelle tâche')).toBeUndefined();
    expect(after.find((i) => i.title === 'Piloter le déploiement')!.fields.echeance).toBe('2026-12-01');
    const summaries = (await app.call('history.list', { projectId })).filter((e) => e.entityKind === 'import').map((e) => (e.data as { summary: string }).summary);
    expect(summaries[0]).toContain('annulé : 1 élément supprimé, 1 élément remis à ses valeurs d’avant — motif : « Mauvaise version du fichier »');
    await expect(app.call('imports.revert', { id: b3.id, reason: 'encore' })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('compte rendu exporté en CSV et persistance après réouverture', async () => {
    const path = writeLegacy();
    const batch = await execute(path, await preview(path));
    const out = join(env.root, 'compte-rendu.csv');
    writeFileSync(`${out}.part`, 'fichier de l’utilisateur');
    await app.call('imports.exportReport', { id: batch.id, targetPath: out });
    // Un fichier de l'utilisateur voisin de la cible n'est jamais touché (CH-11, revue de la relance 3 de J).
    expect(readFileSync(`${out}.part`, 'utf8')).toBe('fichier de l’utilisateur');
    const text = readFileSync(out, 'utf8');
    expect(text.startsWith('﻿Compte rendu d’import')).toBe(true);
    // Jamais dans l'espace : ni la base ni un fichier d'un projet ne peuvent être remplacés (R3-K-2).
    const base = join(wsDir, 'workspace.sqlite');
    const header = readFileSync(base).subarray(0, 15).toString('latin1');
    for (const inside of [base, join(wsDir, 'files', 'compte-rendu.csv')]) {
      await expect(app.call('imports.exportReport', { id: batch.id, targetPath: inside })).rejects.toMatchObject({ code: 'VALIDATION', details: { path: inside } });
    }
    expect(readFileSync(base).subarray(0, 15).toString('latin1')).toBe(header);
    expect(existsSync(join(wsDir, 'files', 'compte-rendu.csv'))).toBe(false);
    expect(text).toContain('2;Créé;A-1;Recenser les besoins;');
    expect(text).toContain('4;En erreur;;"Choisir le prestataire; consulter";');

    const items = await app.call('items.list', { projectId });
    const lots = await app.call('imports.list', { projectId });
    const detail = await app.call('imports.get', { id: batch.id });
    app.dispose();
    app = env.makeApp();
    await app.call('workspace.open', { directory: wsDir });
    expect(await app.call('items.list', { projectId })).toEqual(items);
    expect(await app.call('imports.list', { projectId })).toEqual(lots);
    expect(await app.call('imports.get', { id: batch.id })).toEqual(detail);
  });

  it('compte rendu : un fichier existant n’est remplacé que si la personne l’a confirmé (R-41, EC-51)', async () => {
    const path = writeLegacy();
    const batch = await execute(path, await preview(path));
    const out = join(env.root, 'compte-rendu.csv');
    writeFileSync(out, 'fichier de la personne');
    // Sans confirmation : CONFLICT, fichier intact (compatibilité : `overwrite` omis ou faux).
    for (const overwrite of [undefined, false]) {
      await expect(app.call('imports.exportReport', { id: batch.id, targetPath: out, ...(overwrite === undefined ? {} : { overwrite }) })).rejects.toMatchObject({ code: 'CONFLICT' });
      expect(readFileSync(out, 'utf8')).toBe('fichier de la personne');
    }
    // Confirmé : remplacement atomique, `replaced` et métadonnées rendus.
    const r = await app.call('imports.exportReport', { id: batch.id, targetPath: out, overwrite: true });
    expect(r).toMatchObject({ path: out, replaced: true });
    const text = readFileSync(out, 'utf8');
    expect(text.startsWith('﻿Compte rendu d’import')).toBe(true);
    expect(text).toContain('2;Créé;A-1;Recenser les besoins;');
    // Jamais dans l'espace, même confirmé ; dossier absent : refus lisible ; aucun temporaire laissé.
    await expect(app.call('imports.exportReport', { id: batch.id, targetPath: join(wsDir, 'x.csv'), overwrite: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('imports.exportReport', { id: batch.id, targetPath: join(env.root, 'absent', 'x.csv') })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(readdirSync(env.root).filter((n) => n.includes('project-os-tmp'))).toEqual([]);
  });

  it('les résultats de ligne sont immuables', async () => {
    const path = writeLegacy();
    await execute(path, await preview(path));
    const db = app.requireSession().db;
    expect(() => db.run("UPDATE import_rows SET outcome = 'created'")).toThrow(/IMMUTABLE/);
    expect(() => db.run('DELETE FROM import_rows')).toThrow(/IMMUTABLE/);
  });
});

describe('clé externe : numéro de ticket de l’outil d’origine (CONN-S1b, D-41)', () => {
  const write = (name: string, text: string): string => {
    const path = join(env.root, name);
    writeFileSync(path, text);
    return path;
  };
  const settings: ImportSettings = { mapping: ['externalKey', 'title', 'field:echeance'], externalSource: 'jira' };

  it('la clé est gardée dans la provenance ; un titre modifié est retrouvé par la clé (aucun doublon) ; le lot s’annule', async () => {
    const first = write('jira-1.csv', 'Clé;Titre;Échéance\nPRJ-1;Rédiger le cahier;30/09/2026\nPRJ-2;Installer les serveurs;15/10/2026\n');
    const b1 = await execute(first, await preview(first, settings), settings);
    expect(b1.counts).toMatchObject({ created: 2 });
    const created = await app.call('items.list', { projectId, typeKeys: ['action'] });
    expect(created.map((i) => i.origin)).toEqual([
      expect.objectContaining({ kind: 'import', externalKey: 'PRJ-1', externalSource: 'jira', sourceLabel: 'jira-1.csv, ligne 2 (numéro de ticket « PRJ-1 »)' }),
      expect.objectContaining({ kind: 'import', externalKey: 'PRJ-2', externalSource: 'jira' }),
    ]);

    // Second export : titre de PRJ-1 modifié, échéance de PRJ-2 modifiée, PRJ-3 ajoutée.
    const second = write('jira-2.csv', 'Clé;Titre;Échéance\nPRJ-1;Rédiger le cahier des charges complet;30/09/2026\nPRJ-2;Installer les serveurs;20/10/2026\nPRJ-3;Former;01/11/2026\n');
    const p2 = await preview(second, settings);
    expect(p2.rows.map((r) => [r.status, r.match?.by ?? null])).toEqual([['update', 'external'], ['update', 'external'], ['create', null]]);
    const b2 = await execute(second, p2, settings);
    expect(b2.counts).toMatchObject({ created: 1, updated: 2 });
    const after = await app.call('items.list', { projectId, typeKeys: ['action'] });
    expect(after).toHaveLength(3); // aucun doublon
    expect(after.find((i) => i.ref === created[0]!.ref)!.title).toBe('Rédiger le cahier des charges complet');
    // Le compte rendu dit comment l'objet a été retrouvé.
    expect(b2.rows.filter((r) => r.outcome === 'updated').every((r) => r.message?.includes('numéro de ticket'))).toBe(true);
    expect(reportCsv(b2)).toContain('Retrouvé par le numéro de ticket');

    // Aucun changement de statut : le lot s'annule, titre et échéance reviennent, la création disparaît.
    expect(b2.revertible).toEqual({ ok: true, reasons: [] });
    await app.call('imports.revert', { id: b2.id, reason: 'Essai' });
    const reverted = await app.call('items.list', { projectId, typeKeys: ['action'] });
    expect(reverted).toHaveLength(2);
    expect(reverted.find((i) => i.ref === created[0]!.ref)!.title).toBe('Rédiger le cahier');
  });

  it('élément créé à la main (sans clé) : rapprochement par titre inchangé ; clé inconnue ou d’un autre outil : création', async () => {
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Rédiger le cahier', fields: {} });
    const a = write('a.csv', 'Clé;Titre;Échéance\nPRJ-1;Rédiger le cahier;30/09/2026\n');
    const p = await preview(a, settings);
    expect(p.rows[0]).toMatchObject({ status: 'update', match: { by: 'title' } });
    await execute(a, p, settings);
    // L'objet existant n'a pas reçu la clé (limite assumée) : une réimportation à titre modifié le dupliquerait.
    const items = await app.call('items.list', { projectId, typeKeys: ['action'] });
    expect(items).toHaveLength(1);
    expect(items[0]!.origin).toEqual({ kind: 'manual' });
  });
});

describe('documents existants', () => {
  it('liste un dossier, rapproche par titre, enregistre le lot après import par le module Documents', async () => {
    await app.call('methods.importDefinition', { definition: documentsSimpleMethod() });
    projectId = (await app.call('projects.create', { name: 'Documentation', methodKey: 'exemple.simple_documents' })).id;
    const dir = join(env.root, 'documents');
    mkdirSync(dir);
    writeFileSync(join(dir, 'Note de cadrage.docx'), 'contenu');
    writeFileSync(join(dir, '~$Note de cadrage.docx'), 'verrou');
    writeFileSync(join(dir, 'vide.txt'), '');
    const scan = await app.call('imports.scanDocuments', { projectId, directory: dir });
    expect(scan.types).toEqual([{ key: 'document', label: 'Document' }]);
    expect(scan.files.map((f) => [f.fileName, f.title, f.problem === null])).toEqual([
      ['~$Note de cadrage.docx', '~$Note de cadrage', false],
      ['Note de cadrage.docx', 'Note de cadrage', true],
      ['vide.txt', 'vide', false],
    ]);
    // Provenance « import » transmise par documents.importFile (réponse H-3), avec l'identifiant réservé du lot.
    const origin = { kind: 'import' as const, importId: scan.batchId, sourceLabel: 'Note de cadrage.docx (dossier « documents »)' };
    const doc = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: join(dir, 'Note de cadrage.docx'), title: 'Note de cadrage', origin });
    expect(doc.item.origin).toEqual(origin);
    // Un document sans cette provenance ne peut pas être rattaché au lot.
    const other = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: join(dir, 'Note de cadrage.docx'), title: 'Autre note' });
    await expect(
      app.call('imports.recordDocuments', { projectId, batchId: scan.batchId, directory: dir, typeKey: 'document', results: [{ fileName: 'x', outcome: 'created', itemId: other.item.id }] }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    const lot = await app.call('imports.recordDocuments', {
      projectId,
      batchId: scan.batchId,
      directory: dir,
      typeKey: 'document',
      results: [
        { fileName: 'Note de cadrage.docx', outcome: 'created', itemId: doc.item.id },
        { fileName: 'vide.txt', outcome: 'skipped', message: 'Fichier vide : non importé.' },
      ],
    });
    expect(lot).toMatchObject({ kind: 'documents', fileName: 'documents', counts: { created: 1, skipped: 1 }, revertible: { ok: false } });
    expect(lot.rows[0]).toMatchObject({ outcome: 'created', ref: doc.item.ref });
    expect(lot.id).toBe(scan.batchId);
    expect((await app.call('items.get', { id: doc.item.id })).origin).toMatchObject({ kind: 'import', importId: lot.id });
    await expect(
      app.call('imports.recordDocuments', { projectId, batchId: scan.batchId, directory: dir, typeKey: 'document', results: [{ fileName: 'x', outcome: 'skipped' }] }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await app.call('imports.scanDocuments', { projectId, directory: dir })).files[1]!.match).toMatchObject({ ref: doc.item.ref });
    await expect(
      app.call('imports.recordDocuments', { projectId, directory: dir, typeKey: 'action', results: [{ fileName: 'x', outcome: 'skipped' }] }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
