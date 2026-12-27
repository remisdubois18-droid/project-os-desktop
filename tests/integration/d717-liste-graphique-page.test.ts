/** D-717, D-718 — une liste et un graphique du projet dans une page : écrits dans le fichier Word, relus, tenus à jour, jamais inventés. */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { LiveSource, NativeBlock, NativeDocument, NativeEditBlock } from '../../src/core/contracts/api/documents';
import { pageTemplateFrom } from '../../src/core/work-templates';
import { typesWithTrait } from '../../src/core/domain/method-model';
import { blankChart } from '../../src/core/portfolio/project-charts';
import { editDocx, readPart } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

const dropJsonGuard = (db: { exec(sql: string): void }) => db.exec('DROP TRIGGER IF EXISTS items_json_guard_update');

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let typeKey: string;
let copies = 0;
type Live = Extract<NativeBlock, { kind: 'live' }>;

const project = async (name: string, code: string) => (await app.call('projects.create', { name, code, methodKey: 'builtin.simple' })).id;
const task = (title: string, of = projectId) => app.call('items.create', { projectId: of, typeKey: 'action', title });
const view = async () => {
  const p = await app.call('projects.get', { id: projectId });
  return p.method.definition.views.find((v) => v.typeKeys.includes('action'))!.key;
};
const list = async (more: Partial<Extract<LiveSource, { kind: 'list' }>> = {}): Promise<LiveSource> => ({ kind: 'list', view: await view(), title: 'Tâches à suivre', open: false, query: '', sort: { key: 'title', dir: 1 }, columns: ['title', 'state'], lines: 50, ...more });
const chart = (): LiveSource => ({ kind: 'chart', chart: { id: 'page', ...blankChart(), title: 'Où en est-on' } });
const page = async (blocks: NativeEditBlock[], of = projectId) => (await app.call('documents.createPage', { projectId: of, typeKey, title: 'Point du projet', blocks })).item.id;
const read = (documentId: string) => app.call('documents.readNative', { documentId });
const lives = (d: NativeDocument) => d.blocks.filter((b): b is Live => b.kind === 'live');
const save = (d: NativeDocument, blocks: NativeEditBlock[]) =>
  app.call('documents.saveNativeVersion', { documentId: d.documentId, baseVersion: d.latestVersion, baseVersionId: d.latestVersionId, sourceVersion: d.version, sourceVersionId: d.versionId, blocks });
const keep = (d: NativeDocument): NativeEditBlock[] => d.blocks.map((_, from) => ({ kind: 'keep', from }));
/** Le fichier Word tel qu'il est rangé. */
const fileOf = async (id: string) => (await app.call('documents.exportNative', { documentId: id, format: 'docx', targetPath: join(env.root, 'dehors', `f${++copies}.docx`) })).path;
const titles = (b: Live) => (b.data.body.kind === 'table' ? b.data.body.rows.map((r) => r[0]) : null);

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = await project('Nouveau site', 'SIT');
  typeKey = typesWithTrait((await app.call('projects.get', { id: projectId })).method.definition, 'document')[0]!.key;
  mkdirSync(join(env.root, 'dehors'));
  await task('Écrire les textes');
  await task('Choisir l’hébergeur');
});
afterEach(() => env.cleanup());

describe('modèle de page (D-715)', () => {
  it('la page tirée du modèle montre les données de son projet', async () => {
    const id = await page([{ kind: 'text', text: 'Avant' }, { kind: 'live', source: await list() }]);
    const { content } = pageTemplateFrom((await read(id)).blocks);
    const kept = await app.call('worktemplate.create', { title: 'Point', content: content! });
    const other = await project('Autre site', 'AUT');
    await task('Tâche de l’autre', other);
    const stored = await app.call('worktemplate.read', { id: kept.id });
    expect(JSON.stringify(stored)).not.toContain('Choisir');
    const copy = await page(content!.blocks, other);
    const [l] = lives(await read(copy));
    expect(titles(l!)).toEqual(['Tâche de l’autre']);
    expect(l!.elsewhere).toBeUndefined();
    // Une vue absente de la méthode : la page se crée et le dit.
    const lost = lives(await read(await page([{ kind: 'live', source: await list({ view: 'inconnue' }) }], other)))[0]!;
    expect(lost.data.body.kind).toBe('empty');
  });
});

describe('écriture et relecture', () => {
  it('la page porte un vrai tableau et un vrai graphique, lisibles sans Project OS', async () => {
    const id = await page([{ kind: 'text', text: 'Avant' }, { kind: 'live', source: await list() }, { kind: 'live', source: chart() }, { kind: 'text', text: 'Après' }]);
    const d = await read(id);
    const [l, c] = lives(d);
    expect(titles(l!)).toEqual(['Choisir l’hébergeur', 'Écrire les textes']);
    expect(l!.data.body).toMatchObject({ columns: ['Titre', 'Statut'], rows: [['Choisir l’hébergeur', 'À faire'], ['Écrire les textes', 'À faire']] });
    expect(l!.data.asOf).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/);
    expect(l!.source).toEqual(await list());
    expect(c!.source).toEqual(chart());
    expect(c!.data.body.kind).toBe('chart');
    const path = await fileOf(id);
    const xml = readPart(path, 'word/document.xml');
    expect(xml).toContain('Écrire les textes');
    expect(xml).toContain('Données du projet au ');
    expect(readPart(path, 'word/charts/chart1.xml')).toContain('<c:barChart>');
    expect(readPart(path, '[Content_Types].xml')).toContain('/word/charts/chart1.xml');
    // Les réglages sont dans le fichier, les données n'y sont qu'une fois.
    expect(readPart(path, 'customXml/projectos-live.xml')).not.toContain('Écrire les textes');
  });

  it('enregistrer une version met les données à jour ; l’ancienne garde les siennes', async () => {
    const id = await page([{ kind: 'live', source: await list() }]);
    const first = await read(id);
    await task('Annoncer l’ouverture');
    const now = await app.call('documents.liveData', { projectId, sources: [await list()] });
    expect('data' in now[0]! && now[0].data.body.kind === 'table' && now[0].data.body.rows.length).toBe(3);
    expect(titles(lives(await read(id))[0]!)).toHaveLength(2);
    await save(first, keep(first));
    expect(titles(lives(await read(id))[0]!)).toEqual(['Annoncer l’ouverture', 'Choisir l’hébergeur', 'Écrire les textes']);
    expect(titles(lives(await app.call('documents.readNative', { documentId: id, versionId: first.versionId }))[0]!)).toHaveLength(2);
  });

  it('régler, retirer : le graphique retiré quitte le fichier avec ses parties', async () => {
    const id = await page([{ kind: 'live', source: await list() }, { kind: 'live', source: chart() }]);
    let d = await read(id);
    const at = d.blocks.findIndex((b) => b.kind === 'live');
    const edits = keep(d);
    edits[at] = { kind: 'live', from: at, source: await list({ title: 'Une seule', query: 'textes' }) };
    await save(d, edits);
    d = await read(id);
    expect(lives(d)[0]!.data.title).toBe('Une seule');
    expect(titles(lives(d)[0]!)).toEqual(['Écrire les textes']);
    expect(lives(d)[1]!.data.body.kind).toBe('chart');
    await save(d, keep(d).filter((_, i) => d.blocks[i]!.kind !== 'live'));
    const path = await fileOf(id);
    expect(lives(await read(id))).toEqual([]);
    expect(() => readPart(path, 'word/charts/chart1.xml')).toThrow();
    expect(() => readPart(path, 'customXml/projectos-live.xml')).toThrow();
    expect(readPart(path, '[Content_Types].xml')).not.toContain('charts/');
  });

  it('un nombre et une liste vide se relisent tels quels', async () => {
    const number: LiveSource = { kind: 'chart', chart: { id: 'page', ...blankChart(), kind: 'number', group: null } as never };
    const d = await read(await page([{ kind: 'live', source: number }, { kind: 'live', source: await list({ query: 'introuvable' }) }]));
    expect(lives(d).map((b) => b.data.body.kind)).toEqual(['number', 'empty']);
    expect(lives(d)[1]!.data.notes).toEqual(['Seulement les lignes qui contiennent « introuvable ».']);
  });
});

describe('ce qui ne suit plus le projet', () => {
  it('une vue disparue est refusée avec son motif', async () => {
    const [r] = await app.call('documents.liveData', { projectId, sources: [await list({ view: 'vue_disparue' })] });
    expect(r).toHaveProperty('problem');
  });

  it('un document venu d’un autre projet garde ses données, sans lire l’autre projet', async () => {
    const id = await page([{ kind: 'live', source: await list() }]);
    const out = await fileOf(id);
    const other = await project('Autre', 'AUT');
    await task('À ne pas montrer', other);
    const copy = await app.call('documents.importFile', { projectId: other, typeKey, sourcePath: out, title: 'Copie' });
    const d = await read(copy.item.id);
    expect(lives(d)[0]!.elsewhere).toBe(true);
    await save(d, keep(d));
    const after = lives(await read(copy.item.id))[0]!;
    expect(titles(after)).toEqual(['Choisir l’hébergeur', 'Écrire les textes']);
    expect(after.data.asOf).toBe(lives(d)[0]!.data.asOf);
  });

  it('une fiche illisible : ni la liste ni le graphique ne donnent un compte faux', async () => {
    const id = await page([{ kind: 'live', source: await list() }, { kind: 'live', source: chart() }]);
    dropJsonGuard(app.requireSession().db);
    app.requireSession().db.run(`UPDATE items SET fields = '{' WHERE project_id = ? AND title = 'Écrire les textes'`, projectId);
    const now = await app.call('documents.liveData', { projectId, sources: [await list(), chart()] });
    expect(now.every((r) => 'problem' in r)).toBe(true);
    const before = await read(id);
    await save(before, keep(before));
    expect(lives(await read(id)).map((b) => b.data)).toEqual(lives(before).map((b) => b.data));
  });

  it('réglages retirés par un autre logiciel : repris dans une version plus ancienne du document', async () => {
    const id = await page([{ kind: 'live', source: await list() }, { kind: 'live', source: chart() }]);
    const bare = await fileOf(id);
    editDocx(bare, (xml, name) => (name === 'customXml/projectos-live.xml' ? xml.replace(/<block.*<\/block>/s, '') : xml));
    await app.call('documents.importVersion', { documentId: id, sourcePath: bare });
    const d = await read(id);
    expect(lives(d).map((b) => b.source)).toEqual([await list(), chart()]);
    await task('Annoncer l’ouverture');
    await save(d, keep(d));
    expect(titles(lives(await read(id))[0]!)).toHaveLength(3);
  });

  it('au-delà de trente, l’enregistrement est refusé et rien n’est écrit', async () => {
    const many = await Promise.all(Array.from({ length: 31 }, async (_, i): Promise<NativeEditBlock> => ({ kind: 'live', source: await list({ title: `Liste ${i}` }) })));
    await expect(page(many)).rejects.toThrow(/au plus 30/);
  });
});
