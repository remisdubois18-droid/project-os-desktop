/**
 * Défaut planning-8 : exporter le planning vers Microsoft Project puis réimporter le fichier dans le même projet créait des doublons et changeait des
 * dates. Aller et retour par l'API réelle, avec les réglages que l'écran pose seul (hiérarchie, avancement et dates imposées, liens).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportPreview, ImportSettings, ImportTarget } from '../../src/core/contracts/api/imports';
import type { Item } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let xmlPath: string;

const ON: ImportSettings = { keepHierarchy: true, keepProgress: true, keepLinks: true };

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Échange', code: 'E', methodKey: 'builtin.phases' })).id;
  xmlPath = join(env.root, 'Échange.xml');
});
afterEach(() => env.cleanup());

const add = (typeKey: string, title: string, fields: Item['fields'], parentId?: string) => app.call('items.create', { projectId, typeKey, title, fields, ...(parentId ? { parentId } : {}) });
const exportXml = async (id = projectId) => app.call('documents.exportProjectPlanXml', { projectId: id, viewKey: 'planning', targetPath: xmlPath, overwrite: true });
const preview = (typeKey = 'action', settings: ImportSettings = ON, target: ImportTarget = { projectId }) => app.call('imports.preview', { target, sourcePath: xmlPath, typeKey, settings });
const execute = async (p: ImportPreview, typeKey = 'action', settings: ImportSettings = ON, target: ImportTarget = { projectId }) => app.call('imports.execute', { target, sourcePath: xmlPath, typeKey, settings, fingerprint: p.fingerprint });
const read = async (id: string) => app.call('items.get', { id });
const row = (p: ImportPreview, title: string) => p.rows.find((r) => r.title === title)!;
/** Change le texte d'une tâche du fichier, comme une modification faite dans Microsoft Project puis enregistrée en XML. */
const editTask = (name: string, change: (task: string) => string) => {
  const xml = readFileSync(xmlPath, 'utf8');
  const at = xml.lastIndexOf('<Task>', xml.indexOf(`<Name>${name}</Name>`));
  const end = xml.indexOf('</Task>', at) + '</Task>'.length;
  writeFileSync(xmlPath, xml.slice(0, at) + change(xml.slice(at, end)) + xml.slice(end));
};
const moveTo = (start: string, finish: string) => (t: string) => t.replace(/<Start>[^<]*<\/Start><Finish>[^<]*<\/Finish>/, `<Start>${start}T08:00:00</Start><Finish>${finish}T17:00:00</Finish>`);

/** Un planning avec chaque cas du défaut. */
async function fullPlanning() {
  const recueil1 = await add('action', 'Recueil', { debut: '2027-01-04', echeance: '2027-01-08', responsable: 'Alice Exemple' });
  const recueil2 = await add('action', 'Recueil', { debut: '2027-01-11', echeance: '2027-01-15' });
  const dossier = await add('livrable', 'Dossier', { echeance: '2027-01-20', responsable: 'Basile Exemple' });
  const ouverture = await add('mise_en_production', 'Ouverture', { debut: '2027-02-15', fin: '2027-02-16', responsable_bascule: 'Alice Exemple' });
  const dueOnly = await add('action', 'Relire', { echeance: '2027-01-22' });
  const startOnly = await add('action', 'Lancer', { debut: '2027-01-25' });
  const parent = await add('action', 'Lot', { echeance: '2027-01-29' });
  const sub1 = await add('action', 'Écrire', { debut: '2027-01-05', echeance: '2027-01-12' }, parent.id);
  const sub2 = await add('action', 'Tester', { debut: '2027-01-13', echeance: '2027-01-15' }, parent.id);
  await app.call('links.create', { projectId, fromId: sub2.id, toId: sub1.id, kind: 'depends_on', dependencyType: 'fs', lagDays: 1 });
  await app.call('links.create', { projectId, fromId: ouverture.id, toId: dossier.id, kind: 'depends_on', dependencyType: 'ss', lagDays: -2 });
  await app.call('links.create', { projectId, fromId: recueil2.id, toId: recueil1.id, kind: 'depends_on' });
  await app.call('items.setScheduling', { id: sub1.id, constraint: { type: 'snlt', date: '2027-01-06' }, deadline: null });
  await app.call('items.setScheduling', { id: recueil2.id, constraint: { type: 'snet', date: '2027-01-11' }, deadline: '2027-01-18' });
  await app.call('items.setScheduling', { id: startOnly.id, constraint: { type: 'alap', date: null }, deadline: '2027-01-28' });
  await app.call('items.setScheduling', { id: parent.id, constraint: null, deadline: '2027-02-01' });
  await app.call('items.setProgress', { id: recueil1.id, percentComplete: 40, actualStart: '2026-01-05', actualEnd: null });
  // Terminée sans avancement saisi : l'export la dit achevée (coherence-3), le retour n'en fait pas une saisie.
  await app.call('items.transition', { id: sub1.id, rev: (await read(sub1.id)).rev, to: 'terminee' });
  return { recueil1, recueil2, dossier, ouverture, dueOnly, startOnly, parent, sub1, sub2 };
}

describe('aller et retour dans le même projet', () => {
  it.each(['action', 'livrable', 'mise_en_production'])('sans changement : rien à créer, rien à changer, aucun lien (import en « %s »)', async (typeKey) => {
    await fullPlanning();
    const before = await app.call('items.list', { projectId });
    expect((await exportXml()).tasks).toBe(9);
    const p = await preview(typeKey);
    expect(p.problems).toEqual([]);
    expect(p.rows.flatMap((r) => [...r.changes.map((c) => `${r.title} ${c.label} : ${c.before} → ${c.after}`), ...r.warnings, ...r.errors.map((e) => e.message)])).toEqual([]);
    expect(p.counts).toEqual({ create: 0, update: 0, unchanged: 9, skip: 0, error: 0 });
    expect(p.rows.every((r) => r.match?.by === 'ref')).toBe(true);
    expect(p.links).toMatchObject({ created: 0, existing: 3, ignored: 0 });
    expect(await app.call('items.list', { projectId })).toEqual(before);
  });

  it('un changement fait dans Microsoft Project revient sur le bon élément, quel que soit son type', async () => {
    const x = await fullPlanning();
    await exportXml();
    editTask('Dossier', moveTo('2027-01-27', '2027-01-27'));
    editTask('Ouverture', moveTo('2027-02-12', '2027-02-12'));
    editTask('Relire', moveTo('2027-01-26', '2027-01-26'));
    editTask('Lancer', (t) => moveTo('2027-01-26', '2027-01-29')(t).replace('<Name>Lancer</Name>', '<Name>Lancer la suite</Name>'));
    editTask('Tester', moveTo('2027-01-18', '2027-01-21'));
    editTask('Lot', moveTo('2027-01-05', '2027-01-21'));
    const p = await preview();
    expect(p.counts).toMatchObject({ create: 0, update: 5, unchanged: 4 });
    await execute(p);
    expect((await read(x.dossier.id)).fields).toMatchObject({ echeance: '2027-01-27', responsable: 'Basile Exemple' });
    expect((await read(x.ouverture.id)).fields).toMatchObject({ debut: '2027-02-12', fin: '2027-02-16' });
    // Une seule date saisie : elle bouge, l'autre reste vide.
    expect((await read(x.dueOnly.id)).fields).toMatchObject({ echeance: '2027-01-26' });
    expect((await read(x.dueOnly.id)).fields['debut'] ?? null).toBeNull();
    // Période de plusieurs jours : les deux dates sont utiles.
    expect(await read(x.startOnly.id)).toMatchObject({ title: 'Lancer la suite', fields: { debut: '2027-01-26', echeance: '2027-01-29' } });
    expect((await read(x.sub2.id)).fields).toMatchObject({ debut: '2027-01-18', echeance: '2027-01-21' });
    // Le parent suit ses sous-tâches : ses propres dates ne changent pas.
    expect((await read(x.parent.id)).fields).toMatchObject({ echeance: '2027-01-29' });
    expect((await read(x.parent.id)).fields['debut'] ?? null).toBeNull();
    // Annuler l'import remet tout, éléments d'un autre type compris.
    const [batch] = await app.call('imports.list', { projectId });
    await app.call('imports.revert', { id: batch!.id, reason: 'Essai' });
    expect((await read(x.dossier.id)).fields).toMatchObject({ echeance: '2027-01-20' });
    expect((await read(x.ouverture.id)).fields).toMatchObject({ debut: '2027-02-15' });
  });

  it('une tâche repoussée par Microsoft Project ne reçoit pas la contrainte que l’export avait posée pour la tenir', async () => {
    const x = await add('action', 'Suivante', { debut: '2027-01-11', echeance: '2027-01-15' });
    await exportXml();
    editTask('Suivante', moveTo('2027-01-18', '2027-01-22')); // la contrainte du fichier reste au 11
    const p = await preview();
    expect(row(p, 'Suivante').changes.map((c) => c.label)).toEqual(['Début', 'Échéance']);
    await execute(p);
    expect((await read(x.id)).constraintType).toBeUndefined();
  });

  it('ni la contrainte posée par l’export quand la tâche a aussi été déplacée dans Project OS depuis', async () => {
    const x = await add('action', 'Suivante', { debut: '2027-01-11', echeance: '2027-01-15' });
    await exportXml();
    await app.call('items.update', { id: x.id, rev: (await read(x.id)).rev, fields: { debut: '2027-01-12' } });
    editTask('Suivante', moveTo('2027-01-18', '2027-01-22'));
    expect(row(await preview(), 'Suivante').changes.map((c) => c.label)).toEqual(['Début', 'Échéance']);
  });

  it('une nouvelle référence du fichier est toujours enregistrée', async () => {
    await fullPlanning();
    const { id: baselineId } = await app.call('baselines.capture', { projectId, label: 'Référence' });
    await app.call('documents.exportProjectPlanXml', { projectId, viewKey: 'planning', targetPath: xmlPath, baselineId });
    editTask('Relire', (t) => moveTo('2027-01-26', '2027-01-26')(t).replace(/<Baseline>.*?<\/Baseline>/, '<Baseline><Number>0</Number><Start>2027-01-26T08:00:00</Start><Finish>2027-01-26T17:00:00</Finish></Baseline>'));
    await execute(await preview());
    expect((await app.call('baselines.list', { projectId })).length).toBe(2);
  });

  it('une tâche changée revient avec son début et sa fin, même importée sous un type qui n’a pas de début', async () => {
    const a = await add('action', 'Alpha', { debut: '2027-01-04', echeance: '2027-01-08', responsable: 'Alice Exemple' });
    await exportXml();
    editTask('Alpha', moveTo('2027-01-11', '2027-01-15'));
    const p = await preview('livrable');
    expect(row(p, 'Alpha').changes.map((c) => c.label)).toEqual(['Début', 'Échéance']);
    await execute(p, 'livrable');
    expect(await read(a.id)).toMatchObject({ typeKey: 'action', fields: { debut: '2027-01-11', echeance: '2027-01-15', responsable: 'Alice Exemple' } });
  });

  it('les choix de la personne restent suivis : colonne écartée, ligne à créer', async () => {
    const a = await add('action', 'Alpha', { debut: '2027-01-04', echeance: '2027-01-08' });
    await exportXml();
    editTask('Alpha', moveTo('2027-01-05', '2027-01-15'));
    const suggested = await preview();
    const mapping = suggested.columns.map((c) => (c.header === 'Fin' ? '' : c.suggested));
    expect(row(await preview('action', { ...ON, mapping }), 'Alpha').changes.map((c) => c.label)).toEqual(['Début']);

    const settings: ImportSettings = { ...ON, decisions: { '0': 'create' } };
    const p = await preview('action', settings);
    expect(p.counts).toMatchObject({ create: 1, update: 0 });
    await execute(p, 'action', settings);
    const items = await app.call('items.list', { projectId });
    expect(items.map((i) => [i.title, i.fields['debut'], i.fields['echeance']]).sort()).toEqual([['Alpha', '2027-01-04', '2027-01-08'], ['Alpha', '2027-01-05', '2027-01-15']]);
    expect(await read(a.id)).toMatchObject({ rev: a.rev });
  });

  it('un parent qui a perdu ses sous-tâches dans le fichier : ses dates ne sont pas reprises, et l’aperçu le dit', async () => {
    const parent = await add('action', 'Lot', { echeance: '2027-01-29' });
    await add('action', 'Écrire', { debut: '2027-01-05', echeance: '2027-01-12' }, parent.id);
    await exportXml();
    editTask('Lot', (t) => moveTo('2027-02-01', '2027-02-05')(t).replace('<Summary>1</Summary>', '<Summary>0</Summary>'));
    const p = await preview();
    expect(row(p, 'Lot')).toMatchObject({ status: 'unchanged', changes: [] });
    expect(row(p, 'Lot').warnings.join(' ')).toContain('Dates non reprises');
  });

  it('la référence du projet, exportée avec le planning, n’est pas enregistrée une seconde fois au retour', async () => {
    await fullPlanning();
    const { id: baselineId } = await app.call('baselines.capture', { projectId, label: 'Référence' });
    await app.call('documents.exportProjectPlanXml', { projectId, viewKey: 'planning', targetPath: xmlPath, baselineId });
    editTask('Dossier', moveTo('2027-01-27', '2027-01-27'));
    const p = await preview();
    expect(p.counts).toMatchObject({ create: 0, update: 1, unchanged: 8 });
    await execute(p);
    expect((await app.call('baselines.list', { projectId })).map((b) => b.label)).toEqual(['Référence']);
  });

  it('une tâche ajoutée ou copiée dans Microsoft Project est créée, même sous un nom déjà pris', async () => {
    const a = await add('action', 'Recueil', { debut: '2027-01-04', echeance: '2027-01-08' });
    await exportXml();
    const xml = readFileSync(xmlPath, 'utf8');
    const task = xml.slice(xml.indexOf('<Task>'), xml.indexOf('</Task>') + '</Task>'.length);
    const numbered = (n: number, t: string) => t.replace(/<UID>\d+<\/UID><ID>\d+<\/ID>/, `<UID>${n}</UID><ID>${n}</ID>`);
    const bare = numbered(2, task).replace(/<ExtendedAttribute>.*?<\/ExtendedAttribute>/g, '');
    const copy = numbered(3, task).replace('<Name>Recueil</Name>', '<Name>Recueil bis</Name>');
    // La copie est placée avant l'original : c'est le titre qui dit lequel est l'original.
    writeFileSync(xmlPath, xml.replace(task, copy + task + bare));
    const p = await preview();
    expect(p.rows.map((r) => [r.title, r.status, r.match?.ref ?? null])).toEqual([['Recueil bis', 'create', null], ['Recueil', 'unchanged', a.ref], ['Recueil', 'create', null]]);
    expect(p.rows[0]!.warnings.join(' ')).toContain(a.ref);
  });

  it('un élément supprimé depuis l’export est signalé, jamais remplacé par un autre', async () => {
    const a = await add('action', 'Alpha', { debut: '2027-01-04', echeance: '2027-01-08' });
    await add('action', 'Bêta', { debut: '2027-01-11', echeance: '2027-01-15' });
    await exportXml();
    await app.call('items.delete', { id: a.id, rev: (await read(a.id)).rev });
    const p = await preview();
    expect(row(p, 'Bêta').status).toBe('unchanged');
    expect(row(p, 'Alpha')).toMatchObject({ status: 'create', match: null });
    expect(row(p, 'Alpha').warnings.join(' ')).toContain(a.ref);
  });
});

describe('le même fichier ailleurs', () => {
  it('importé dans un autre projet : jamais un élément qui porte par hasard la même référence', async () => {
    const a = await add('action', 'Alpha', { debut: '2027-01-04', echeance: '2027-01-08' });
    await exportXml();
    const other = (await app.call('projects.create', { name: 'Autre', code: 'E2', methodKey: 'builtin.phases' })).id;
    const same = await app.call('items.create', { projectId: other, typeKey: 'action', title: 'Rien à voir', fields: { echeance: '2027-03-01' } });
    expect(same.ref).toBe(a.ref);
    const p = await preview('action', ON, { projectId: other });
    expect(p.rows.map((r) => [r.title, r.status, r.match])).toEqual([['Alpha', 'create', null]]);
    await execute(p, 'action', ON, { projectId: other });
    expect(await read(same.id)).toMatchObject({ title: 'Rien à voir', fields: { echeance: '2027-03-01' } });
    expect(await read(a.id)).toMatchObject({ rev: a.rev, title: 'Alpha' });
  });

  it('sans nos champs, un fichier de Microsoft Project s’importe comme avant', async () => {
    await add('action', 'Alpha', { echeance: '2027-01-08' });
    await exportXml();
    writeFileSync(xmlPath, readFileSync(xmlPath, 'utf8').replace(/<ExtendedAttributes>.*?<\/ExtendedAttributes>/g, '').replace(/<ExtendedAttribute>.*?<\/ExtendedAttribute>/g, ''));
    const p = await preview();
    expect(row(p, 'Alpha')).toMatchObject({ status: 'update', match: { by: 'title' }, changes: [{ label: 'Début', after: '08/01/2027' }] });
  });
});
