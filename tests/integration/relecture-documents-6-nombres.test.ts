/**
 * Relecture, documents-6 et documents-7 : un nombre s'écrit dans le document comme à l'écran (montant, pourcentage, note, unité), se
 * relit tel qu'il est écrit, et deux écritures de la même valeur ne sont jamais un écart.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding, DocumentDetail } from '../../src/core/contracts/api/documents';
import type { FieldDef, MethodDefinition } from '../../src/core/contracts/method';
import { parseDocumentValue } from '../../src/core/documents/sources';
import { editDocx, p, readPart, setControlText, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { editZip } from '../fixtures/formats/odf-builder';
import { ic, row, sheetXml, writeXlsxFile } from '../fixtures/formats/xlsx-files';
import { testEnv, type TestEnv } from '../helpers/backend';

const CHAMPS: FieldDef[] = [
  { key: 'cout', label: 'Coût prévu', type: 'number', format: 'amount' },
  { key: 'taux', label: 'Taux', type: 'number', format: 'percent' },
  { key: 'avis', label: 'Avis', type: 'number', format: 'rating' },
  { key: 'duree', label: 'Durée', type: 'number', unit: 'jours', decimals: 0 },
  { key: 'libre', label: 'Nombre libre', type: 'number' },
  { key: 'equipe', label: 'Équipe', type: 'people' },
];
const EXACT = { cout: 1234567.5, taux: 12.5, avis: 3, duree: 12.4, libre: 1234567.5, equipe: ['Thomas Girard', 'Inès Moreau'] };
/** Champs sans présentation : écriture des documents faits avant ce changement. */
const bare = ({ format: _f, unit: _u, decimals: _d, ...f }: FieldDef): FieldDef => f;

function methode(version: string, champs: FieldDef[]): MethodDefinition {
  const def = noteMethod(version);
  const montant = champs.find((f) => f.key === 'cout')!;
  return { ...def, projectFields: [...def.projectFields, ...champs], objectTypes: def.objectTypes.map((t) => (t.key === 'action' ? { ...t, fields: [...t.fields, { ...montant, key: 'montant', label: 'Montant', ...(montant.format ? { decimals: 2 } : {}) }] } : t)) };
}
const BINDINGS: Binding[] = [
  ...CHAMPS.map((f): Binding => ({ slot: f.key, kind: 'scalar', source: `project.fields.${f.key}`, label: f.label })),
  { slot: 'actions', kind: 'list', typeKey: 'action', label: 'Actions', filter: 'all', columns: [{ column: 'titre', source: 'title', label: 'Titre' }, { column: 'montant', source: 'fields.montant', label: 'Montant' }] },
];
const cell = (t: string) => `<w:tc>${p(t)}</w:tc>`;
const BODY = `${CHAMPS.map((f) => p(`${f.label} : {{${f.key}}}`)).join('')}<w:tbl><w:tr>${cell('{{actions.titre}}')}${cell('{{actions.montant}}')}</w:tr></w:tbl>`;

let env: TestEnv;
let app: BackendApp;
let projectId: string;

async function ouvrir(champs: FieldDef[]) {
  await app.call('methods.importDefinition', { definition: methode('1.0.0', champs) });
  projectId = (await app.call('projects.create', { name: 'Budget', code: 'BUD', methodKey: NOTE_METHOD_KEY, fields: EXACT })).id;
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Payer', fields: { montant: 12500.5 } });
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Avoir', fields: { montant: -300 } });
}
async function generer(sourcePath = writeDocx(join(env.root, 'modele.docx'), BODY, 'x')): Promise<DocumentDetail> {
  const t = await app.call('documents.importTemplate', { sourcePath, name: 'Budget', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: BINDINGS });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  return (await app.call('documents.generate', { projectId, templateId: t.id, title: 'Budget' })).document;
}
/** Signes d'espace ramenés à l'espace du clavier. */
const plain = (t: string | null) => t?.replace(/[\u00a0\u202f]/g, ' ') ?? null;
const lignes = (d: DocumentDetail) => readPart(d.versions.at(-1)!.absolutePath).split('</w:p>').map((x) => plain(x.split(/<[^>]*>/).join(''))!.trim()).filter(Boolean);
const ecarts = async (d: DocumentDetail) => (await app.call('documents.divergences', { documentId: d.item.id })).divergences.map((x) => ({ key: x.key, kind: x.kind, doc: plain(x.documentValue), data: plain(x.referenceValue), applicable: x.applicable }));
async function ecrire(d: DocumentDetail, textes: Record<string, string>) {
  const { path } = await app.call('documents.pathToOpen', { documentId: d.item.id });
  editDocx(path, (x, name) => (name === 'word/document.xml' ? Object.entries(textes).reduce((acc, [k, t]) => setControlText(acc, `pos:${k}`, t), x) : x));
  expect(await app.call('documents.syncExternal', { projectId })).toHaveLength(1);
}
async function reporter(d: DocumentDetail, key: string) {
  const versionId = (await app.call('documents.get', { documentId: d.item.id })).versions.at(-1)!.id;
  await app.call('documents.applyDivergence', { documentId: d.item.id, versionId, key });
}
const champs = async () => (await app.call('projects.get', { id: projectId })).project.fields;
const donnees = async (fields: Record<string, unknown>) => app.call('projects.update', { id: projectId, rev: (await app.call('projects.get', { id: projectId })).project.rev, fields: fields as never });

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
});
afterEach(() => env.cleanup());

describe('écriture des nombres dans un document', () => {
  it('montant, pourcentage, note, unité, tableau, valeur négative : comme à l’écran ; sans présentation : avec ses milliers (D-1492)', async () => {
    await ouvrir(CHAMPS);
    const d = await generer();
    expect(lignes(d)).toEqual(expect.arrayContaining([
      'Coût prévu : 1 234 567,50 €', 'Taux : 12,5 %', 'Avis : 3 sur 5', 'Durée : 12 jours', 'Nombre libre : 1 234 567,5',
      'Équipe : Thomas Girard, Inès Moreau', '12 500,50 €', '-300,00 €',
    ]));
    // Jamais retouché : aucun écart, même là où l'affichage arrondit (12,4 → « 12 jours »).
    expect(await ecarts(d)).toEqual([]);
  });

  it('lecture de ce qui est écrit : unité, pourcentage, note, espaces fines, signe moins ; une autre unité est refusée', () => {
    const f = (key: string) => CHAMPS.find((x) => x.key === key)!;
    const lu = (key: string, text: string) => parseDocumentValue(f(key), text);
    expect(lu('cout', '1\u202f234\u202f567,50\u00a0€')).toEqual({ value: 1234567.5 });
    expect(lu('cout', '\u2212300,00 €')).toEqual({ value: -300 });
    expect(lu('taux', '12,5 %')).toEqual({ value: 12.5 });
    expect(lu('taux', '40%')).toEqual({ value: 40 });
    expect(lu('avis', '3 sur 5')).toEqual({ value: 3 });
    expect(lu('duree', '12 jours')).toEqual({ value: 12 });
    expect(lu('duree', '12')).toEqual({ value: 12 });
    expect(parseDocumentValue({ ...f('cout'), unit: 'k\u00a0€' }, '1\u202f200,00 k €')).toEqual({ value: 1200 });
    expect(parseDocumentValue({ ...f('cout'), unit: 'k€' }, '12 €')).toHaveProperty('issue');
    expect(lu('taux', '12 €')).toHaveProperty('issue');
    expect(lu('libre', '12 %')).toHaveProperty('issue');
  });
});

describe('écarts : les valeurs sont comparées, pas seulement les textes', () => {
  it('« Reporter dans la donnée » fait disparaître l’écart, quelle que soit l’écriture', async () => {
    await ouvrir(CHAMPS);
    const d = await generer();
    await ecrire(d, { cout: '20000,5', taux: '13%', avis: '4', duree: '7,25 jours', equipe: 'Inès Moreau ; Thomas Girard ; Inès Moreau', 'actions[A-2].montant': '-350 €' });
    expect((await ecarts(d)).map((x) => [x.key, x.kind, x.applicable])).toEqual(['cout', 'taux', 'avis', 'duree', 'equipe', 'actions[A-2].montant'].map((k) => [k, 'document_changed', true]));
    for (const key of ['cout', 'taux', 'avis', 'duree', 'equipe', 'actions[A-2].montant']) await reporter(d, key);
    expect(await champs()).toMatchObject({ cout: 20000.5, taux: 13, avis: 4, duree: 7.25, equipe: ['Inès Moreau', 'Thomas Girard'], libre: 1234567.5 });
    expect(await ecarts(d)).toEqual([]);
  });

  it('même valeur réécrite autrement : aucun écart, et la donnée exacte n’est jamais proposée à l’arrondi', async () => {
    await ouvrir(CHAMPS);
    const d = await generer();
    await ecrire(d, { cout: '1234567,5', taux: '12,50 %', duree: '12,0', equipe: 'Thomas Girard;Inès Moreau', 'actions[A-1].montant': '12500,50' });
    expect(await ecarts(d)).toEqual([]);
    expect((await champs()).duree).toBe(12.4);
  });

  it('donnée changée : dite avec sa présentation, jamais reportée depuis un document non retouché', async () => {
    await ouvrir(CHAMPS);
    const d = await generer();
    await donnees({ cout: 1300, duree: 20.4, equipe: ['Thomas Girard'] });
    expect(await ecarts(d)).toEqual([
      { key: 'cout', kind: 'data_changed', doc: '1 234 567,50 €', data: '1 300 €', applicable: false },
      { key: 'duree', kind: 'data_changed', doc: '12 jours', data: '20 jours', applicable: false },
      { key: 'equipe', kind: 'data_changed', doc: 'Thomas Girard, Inès Moreau', data: 'Thomas Girard', applicable: false },
    ]);
    await ecrire(d, { cout: '1300', duree: '15 jours' });
    expect((await ecarts(d)).map((x) => [x.key, x.kind])).toEqual([['duree', 'both_changed'], ['equipe', 'data_changed']]);
  });

  it('document fait avant que le champ ait une présentation : aucun écart ; une donnée changée depuis reste dite', async () => {
    await ouvrir(CHAMPS.map(bare));
    const d = await generer();
    expect(lignes(d)).toEqual(expect.arrayContaining(['Coût prévu : 1 234 567,5', 'Taux : 12,5', 'Durée : 12,4', '12 500,5', '-300']));
    await app.call('methods.importDefinition', { definition: methode('1.1.0', CHAMPS) });
    await app.call('projects.migrate', { id: projectId, rev: (await app.call('projects.get', { id: projectId })).project.rev, toVersion: '1.1.0' });
    expect(await ecarts(d)).toEqual([]);
    await donnees({ taux: 14 });
    expect(await ecarts(d)).toEqual([{ key: 'taux', kind: 'data_changed', doc: '12,5', data: '14 %', applicable: false }]);
  });
});

describe('modèle Excel', () => {
  it('même écriture ; un pourcentage retapé dans le tableur (0,13 affiché « 13 % ») se relit 13, pas 0,13', async () => {
    await ouvrir(CHAMPS);
    const styles = '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="9"/></cellXfs></styleSheet>';
    const source = writeXlsxFile(join(env.root, 'modele.xlsx'), {
      sheet: sheetXml(CHAMPS.map((f, i) => row(i + 1, ic(`A${i + 1}`, f.label) + ic(`B${i + 1}`, `{{${f.key}}}`))).join('') + row(8, ic('A8', '{{actions.titre}}') + ic('B8', '{{actions.montant}}'))),
    });
    editZip(source, (x, name) => (name === 'xl/styles.xml' ? styles : x));
    const d = await generer(source);
    expect(await ecarts(d)).toEqual([]);
    const { path } = await app.call('documents.pathToOpen', { documentId: d.item.id });
    const typed = (x: string, ref: string, style: number, value: string) => x.replace(new RegExp(`<c r="${ref}"[^>]*>.*?</c>`), `<c r="${ref}" s="${style}"><v>${value}</v></c>`);
    editZip(path, (x, name) => (name === 'xl/worksheets/sheet1.xml' ? typed(typed(x, 'B2', 1, '0.13'), 'B1', 0, '20000.5') : x));
    await app.call('documents.syncExternal', { projectId });
    expect((await ecarts(d)).map((x) => [x.key, x.doc, x.applicable])).toEqual([['cout', '20000.5', true], ['taux', '13 %', true]]);
    await reporter(d, 'cout');
    await reporter(d, 'taux');
    expect(await champs()).toMatchObject({ cout: 20000.5, taux: 13 });
    expect(await ecarts(d)).toEqual([]);
  });
});
