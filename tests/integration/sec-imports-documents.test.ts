/**
 * Chantier `sec-fuites-modules` (sécurité ; UC-06, UC-36) — import d'un dossier de documents par un compte partiel
 * (`imports.scanDocuments`, `imports.recordDocuments`).
 *
 * Constat : un compte qui ne lit pas un document recevait, pour un fichier portant le titre de ce document, la même
 * réponse que pour un titre nouveau (aucun oracle), mais l'assistant créait alors un document de même titre : doublon du
 * document caché.
 *
 * Exigence (décision SEC-4 du propriétaire, 2026-10-20 : « Même règle (Recommandé) », suite de SEC-3) : pour un compte
 * partiel, l'import d'un dossier ne fait que rattacher les fichiers aux documents qu'il voit ; un fichier qui créerait
 * un document est refusé avec le même message (pas de doublon). Critère « compte partiel » : celui de l'import d'un
 * tableau (permissions seules : il ne lit pas sans condition tout objet de chaque type de la méthode dans le projet).
 * Critère d'oracle : la réponse ne dépend que des documents lus (monde réel ≡ monde sans les documents cachés).
 * Non-régression : mode individuel, administrateur, lecteurs de tout l'espace, du projet ou de chaque type reçoivent la
 * même réponse (`toEqual`).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { DocumentScan } from '../../src/core/contracts/api/imports';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string, nature: 'read' | 'write' = 'read'): AccessPermission => ({ grant: { kind: 'group', group: g, nature }, scope: WS });
const readObject = (objectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'object', objectId } });
const readType = (typeKey: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey } });
const IMPORTER = [group('projects'), group('imports'), group('imports', 'write'), group('documents')];

/** Message unique de refus d'un fichier à un compte partiel (SEC-4). */
const REFUSAL =
  'Ce compte ne peut, par import, que rattacher des fichiers aux documents qu’il voit : ce fichier ne correspond à aucun d’eux, il n’est pas importé. Créez le document à l’écran, ou faites faire l’import complet par un compte qui voit tout le projet.';
const attached = (ref: string, title: string) => `Rattaché au document ${ref} « ${title} », déjà présent : non importé à nouveau (ce compte ne crée pas de document par import).`;

async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[], scope: AccessPermission['scope'] = WS) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}
const leaks = (value: unknown, secrets: string[]) => {
  const text = JSON.stringify(value);
  return secrets.filter((s) => text.includes(s));
};
async function failure(call: Promise<unknown>): Promise<{ code: unknown; message: unknown }> {
  try {
    await call;
  } catch (e) {
    const x = e as { code?: unknown; message?: unknown };
    return { code: x.code, message: x.message };
  }
  throw new Error('Appel accepté : un refus était attendu.');
}
/** Fichiers du dossier sans l'identifiant de lot (tiré au hasard à chaque examen). */
const files = (scan: DocumentScan) => ({ ...scan, batchId: '' });
/** Ce qu'un compte voit d'un fichier, sans ce qui vient du fichier lui-même (nom, chemin, titre tiré du nom). */
const shape = (f: DocumentScan['files'][number]) => ({ size: f.size, extension: f.extension, match: f.match, problem: f.problem });
/** Fichiers que l'assistant coche et importe (`DocumentsImport.tsx` : ni motif, ni rapprochement). */
const importable = (scan: DocumentScan) => scan.files.filter((f) => !f.problem && !f.match).map((f) => f.fileName);

const NAMES = ['~$Doc lu.docx', 'Doc lot.docx', 'Doc lu.docx', 'Doc neuf.docx', 'Doc secret.docx', 'vide.docx'] as const;
const F = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<(typeof NAMES)[number], number>;

describe('imports.scanDocuments et imports.recordDocuments, compte partiel : rattacher aux documents lus, ne rien créer (SEC-4)', () => {
  let env: TestEnv;
  let app: BackendApp;
  let projectId: string;
  let dir: string;
  let ownerId: string;
  const docs = {} as Record<'lu' | 'secret' | 'lot' | 'beta', { id: string; ref: string }>;
  let otherBatch: string;
  let individual: DocumentScan;
  const asOwner = async <T>(fn: () => Promise<T>, back: string): Promise<T> => {
    await app.call('access.selectAccount', { accountId: ownerId });
    try {
      return await fn();
    } finally {
      await app.call('access.selectAccount', { accountId: back });
    }
  };
  const scan = async () => files(await app.call('imports.scanDocuments', { projectId, directory: dir }));
  const record = (itemId: string, batchId?: string) =>
    failure(app.call('imports.recordDocuments', { projectId, directory: dir, typeKey: 'document', ...(batchId ? { batchId } : {}), results: [{ fileName: 'x.docx', outcome: 'created', itemId }] }));

  beforeAll(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await app.call('methods.importDefinition', { definition: documentsSimpleMethod() });
    projectId = (await app.call('projects.create', { name: 'Documentation', methodKey: 'exemple.simple_documents' })).id;
    const beta = (await app.call('projects.create', { name: 'Bêta', methodKey: 'exemple.simple_documents' })).id;
    const sources = join(env.root, 'sources');
    mkdirSync(sources);
    const importFile = async (project: string, title: string, origin?: { kind: 'import'; importId: string; sourceLabel: string }) => {
      const path = join(sources, `${title}.docx`);
      writeFileSync(path, `contenu ${title}`);
      const d = await app.call('documents.importFile', { projectId: project, typeKey: 'document', sourcePath: path, title, ...(origin ? { origin } : {}) });
      return { id: d.item.id, ref: d.item.ref };
    };
    dir = join(env.root, 'dossier');
    mkdirSync(dir);
    for (const name of NAMES) writeFileSync(join(dir, name), name === 'vide.docx' ? '' : 'contenu');
    otherBatch = (await app.call('imports.scanDocuments', { projectId, directory: sources })).batchId;
    docs.lu = await importFile(projectId, 'Doc lu');
    docs.secret = await importFile(projectId, 'Doc secret');
    // Document caché importé par un autre lot (provenance d'import de ce projet et de ce type).
    docs.lot = await importFile(projectId, 'Doc lot', { kind: 'import', importId: otherBatch, sourceLabel: 'Doc lot.docx (dossier « sources »)' });
    docs.beta = await importFile(beta, 'Doc bêta');
    individual = await scan();
    ownerId = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
  }, 120_000);
  afterAll(() => env?.cleanup());

  it('non-régression : administrateur, lecteurs de tout l’espace, du projet et de chaque type ≡ mode individuel', async () => {
    expect(individual.files.map((f) => f.fileName)).toEqual([...NAMES]);
    expect(individual.files.map((f) => f.match?.itemId ?? null)).toEqual([docs.lu.id, docs.lot.id, docs.lu.id, null, docs.secret.id, null]);
    expect(importable(individual)).toEqual(['Doc neuf.docx']);
    await app.call('access.selectAccount', { accountId: ownerId });
    expect(await scan()).toEqual(individual);
    await member(app, ownerId, 'Lou', [...IMPORTER, { grant: READ, scope: WS }]);
    expect(await scan()).toEqual(individual);
    await member(app, ownerId, 'Pia', [...IMPORTER, { grant: READ, scope: { kind: 'project', projectId } }]);
    expect(await scan()).toEqual(individual);
    await member(app, ownerId, 'Tom', [...IMPORTER, ...documentsSimpleMethod().objectTypes.map((t) => readType(t.key))]);
    expect(await scan()).toEqual(individual);
  }, 60_000);

  it('examen du dossier : fichier rattaché au document lu ; titre caché ≡ titre nouveau, même refus ; aucun fichier importable ; réponse ≡ monde sans les documents cachés', async () => {
    const ivo = await member(app, ownerId, 'Ivo', [...IMPORTER, readObject(docs.lu.id)]);
    for (const h of [docs.secret, docs.lot]) await expect(app.call('items.get', { id: h.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const seen = await scan();
    expect(leaks(seen, [docs.secret.id, docs.secret.ref, docs.lot.id, docs.lot.ref])).toEqual([]);
    expect(seen.files.map((f) => f.problem)).toEqual([
      'Fichier temporaire ou caché : non importé.',
      REFUSAL,
      attached(docs.lu.ref, 'Doc lu'),
      REFUSAL,
      REFUSAL,
      'Fichier vide : non importé.',
    ]);
    expect(seen.files[F['Doc lu.docx']]!.match).toEqual({ itemId: docs.lu.id, ref: docs.lu.ref, title: 'Doc lu' });
    // Titre d'un document caché (de ce lot ou d'un autre) ≡ titre nouveau.
    for (const hidden of [F['Doc secret.docx'], F['Doc lot.docx']]) expect(shape(seen.files[hidden]!)).toEqual(shape(seen.files[F['Doc neuf.docx']]!));
    // Aucun fichier sans motif : l'assistant ne coche ni ne crée rien (pas de doublon d'un document caché).
    expect(seen.files.filter((f) => f.problem === null)).toEqual([]);
    expect(importable(seen)).toEqual([]);
    // Ce qui vient du fichier lui-même est celui du module.
    expect(seen.files.map((f) => ({ ...f, match: null, problem: null }))).toEqual(individual.files.map((f) => ({ ...f, match: null, problem: null })));
    // Contre-épreuve : les documents qu'Ivo ne lit pas sont supprimés par l'administrateur.
    await asOwner(async () => {
      for (const h of [docs.secret, docs.lot]) await app.call('items.delete', { id: h.id, rev: (await app.call('items.get', { id: h.id })).rev });
    }, ivo.id);
    expect(await scan()).toEqual(seen);
    // Lecteur des seuls documents (aucune action, décision ni réunion) : partiel par le critère commun aux imports —
    // tous les fichiers de même titre qu'un document qu'il lit sont rattachés, les autres refusés.
    await member(app, ownerId, 'Nina', [...IMPORTER, readType('document')]);
    expect(importable(await scan())).toEqual([]);
  }, 60_000);

  it('enregistrement du lot : toute ligne « créé » refusée avec le même message (document lu, caché, d’un autre lot, introuvable), avant toute lecture de l’objet', async () => {
    await member(app, ownerId, 'Ivo2', [...IMPORTER, readObject(docs.lu.id)]);
    const reserved = (await app.call('imports.scanDocuments', { projectId, directory: dir })).batchId;
    const refused = { code: 'VALIDATION', message: `Ligne 1 : ${REFUSAL}` };
    const seen = [
      await record(docs.lu.id),
      await record(docs.lu.id, reserved),
      await record(docs.secret.id),
      await record(docs.lot.id),
      await record(docs.lot.id, reserved),
      await record(docs.lot.id, otherBatch),
      await record(docs.beta.id),
      await record('introuvable'),
      await record('introuvable', reserved),
    ];
    for (const r of seen) expect(r).toEqual(refused);
    expect(leaks(seen, [docs.secret.ref, docs.lot.ref, docs.beta.ref, docs.lu.ref])).toEqual([]);
    // Lignes sans création : le lot est tracé, rien n'est créé.
    const lot = await app.call('imports.recordDocuments', { projectId, batchId: reserved, directory: dir, typeKey: 'document', results: [{ fileName: 'Doc neuf.docx', outcome: 'skipped', message: REFUSAL }] });
    expect(lot.counts).toMatchObject({ created: 0, skipped: 1 });
  }, 60_000);

  it('enregistrement du lot, compte non partiel : objet d’un autre projet qu’il ne lit pas ≡ identifiant introuvable ; document lu : réponse du module', async () => {
    const batch = (await app.call('imports.scanDocuments', { projectId, directory: dir })).batchId;
    await app.call('access.selectAccount', { accountId: ownerId });
    const ownerView = { lu: await record(docs.lu.id, batch), introuvable: await record('introuvable', batch) };
    expect(ownerView.lu).toEqual({ code: 'VALIDATION', message: `${docs.lu.ref} ne porte pas la provenance de ce lot d’import.` });
    await member(app, ownerId, 'Pia2', [...IMPORTER, { grant: READ, scope: { kind: 'project', projectId } }]);
    await expect(app.call('items.get', { id: docs.beta.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect({ lu: await record(docs.lu.id, batch), introuvable: await record('introuvable', batch) }).toEqual(ownerView);
    const beta = await record(docs.beta.id, batch);
    expect(beta).toEqual(ownerView.introuvable);
    expect(leaks(beta, [docs.beta.ref])).toEqual([]);
  }, 60_000);
});
