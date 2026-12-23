/**
 * Un geste sur un dossier partagé est mené au moins deux fois (D-490) : l'essai, puis la validation, qui doit écrire exactement les mêmes
 * fichiers. Ici, l'horloge avance d'un jour entre les deux : une heure, un nom ou un identifiant tiré ailleurs que du geste se voit, car
 * l'écriture repart alors à zéro.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { onShares, SHARE_RUN_HOOKS } from '../../src/backend/workspace/share-run';
import { writeFileSync as writeInView } from '../../src/backend/util/fs';
import type { Binding } from '../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { sampleMindmap } from '../fixtures/schemas/models';
import { testEnv, type TestEnv } from '../helpers/backend';

const NOTE = join(CORPUS_DIR, 'texte', 'note.odt');
let env: TestEnv;
let app: BackendApp;
let ws: string;
let shared: string;
let projectId: string;
let templateId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  ws = join(env.workspacesDir, 'ws');
  shared = join(env.root, 'partage');
  mkdirSync(shared);
  await app.call('workspace.create', { directory: ws, name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'P', code: 'P', methodKey: NOTE_METHOD_KEY })).id;
  const t = await app.call('documents.importTemplate', { sourcePath: NOTE, name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  templateId = t.id;
  await app.call('documents.setFolder', { folderPath: shared });
});
afterEach(() => {
  delete SHARE_RUN_HOOKS.step;
  vi.useRealTimers();
  env.cleanup();
});

/** Mène `geste` ; rend le nombre d'écritures commencées et retenues sur le partage. */
async function mene<T>(geste: () => Promise<T>): Promise<{ rendu: T; notees: number; retenues: number }> {
  const n = { noted: 0, committed: 0, staged: 0, published: 0 };
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
  SHARE_RUN_HOOKS.step = (step) => {
    n[step] += 1;
    if (step === 'published') vi.setSystemTime(Date.now() + 86_400_000 + 3_000);
  };
  try {
    return { rendu: await geste(), notees: n.noted, retenues: n.committed };
  } finally {
    delete SHARE_RUN_HOOKS.step;
  }
}
/** Le geste écrit sur le partage, et sa validation écrit du premier coup ce que l'essai avait prévu. */
async function identique<T>(nom: string, geste: () => Promise<T>): Promise<T> {
  const { rendu, notees, retenues } = await mene(geste);
  expect(retenues, `${nom} : écrit sur le partage`).toBeGreaterThan(0);
  expect(notees, `${nom} : une écriture notée pour une retenue`).toBe(retenues);
  return rendu;
}

const FORMATS = [['texte', 'docx'], ['texte', 'odt'], ['texte', 'fodt'], ['tableur', 'xlsx'], ['tableur', 'ods'], ['presentation', 'pptx'], ['presentation', 'odp']] as const;
const ECRIVENT = [
  'importTemplate', 'importTemplateVersion', 'addFromLibrary', 'copyTemplate', 'discardTemplateDraft', 'generate', 'generateMerged', 'importFile', 'importVersion',
  'syncExternal', 'pathToOpen', 'createDiagram', 'saveDiagramVersion', 'saveNativeVersion',
];

it('chaque enregistrement de document ou de modèle écrit deux fois la même chose, un jour plus tard', async () => {
  const faits = new Set<string>();
  const appel = (method: string, params: unknown): Promise<any> => {
    faits.add(method);
    return identique(method, () => app.call(`documents.${method}` as never, params as never) as Promise<any>);
  };
  const nouveau = (nom: string, contenu: string) => {
    const chemin = join(env.root, nom);
    writeFileSync(chemin, contenu);
    return chemin;
  };
  const [fourni] = await app.call('documents.library', {});
  const ajoute = await appel('addFromLibrary', { libraryKey: fourni!.key });
  await appel('copyTemplate', { templateId: ajoute.id, name: 'Copie', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  const importe = await appel('importTemplate', { sourcePath: NOTE, name: 'Autre', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await appel('discardTemplateDraft', { versionId: importe.versions[0].id });
  await appel('importTemplateVersion', { templateId, sourcePath: NOTE });

  const doc = (await appel('generate', { projectId, templateId, title: 'Doc' })).document;
  const documentId = doc.item.id;
  await appel('importVersion', { documentId, sourcePath: NOTE, note: 'V2' });
  const { workingPath } = await app.call('documents.get', { documentId });
  writeFileSync(workingPath!, readFileSync(join(CORPUS_DIR, 'texte', readdirSync(join(CORPUS_DIR, 'texte')).find((f) => f.endsWith('.odt') && f !== 'note.odt')!)));
  await appel('syncExternal', { documentId });
  rmSync(workingPath!);
  await appel('pathToOpen', { documentId });
  expect(existsSync(workingPath!)).toBe(true);
  await appel('importFile', { projectId, typeKey: 'note', sourcePath: nouveau('lu.txt', 'bonjour'), title: 'Importé' });
  await appel('generateMerged', { projectId, templateId, title: 'Courrier', merge: { list: 'l.xlsx', line: 2, values: {} } });

  // Chaque format sait s'écrire deux fois à l'identique : une date de fichier compressé suffirait à le trahir.
  for (const [dossier, extension] of FORMATS) {
    const t = await appel('importTemplate', { sourcePath: join(CORPUS_DIR, dossier, `note.${extension}`), name: extension, methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0].id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0].id });
    const produit = (await appel('generate', { projectId, templateId: t.id, title: extension })).document;
    if (extension !== 'docx') continue;
    const { blocks } = await app.call('documents.readNative', { documentId: produit.item.id });
    await appel('saveNativeVersion', { documentId: produit.item.id, baseVersion: 1, blocks: [...blocks.map((_, i) => ({ kind: 'keep', from: i })), { kind: 'text', text: 'Ajout' }] });
  }

  const schema = sampleMindmap();
  const dessin = await appel('createDiagram', { projectId, typeKey: 'note', title: 'Schéma', content: schema });
  await appel('saveDiagramVersion', { documentId: dessin.item.id, baseVersion: 1, content: { ...schema, nodes: [...schema.nodes, { id: 'n5', label: 'Calendrier', x: 260, y: 280, parent: 'n1' }] } });
  expect(ECRIVENT.filter((m) => !faits.has(m))).toEqual([]);
});

it('un geste qui tire l’heure ailleurs : dit comme un défaut, jamais comme un changement du dossier', async () => {
  const s = app.requireSession();
  const geste = () => onShares(s, () => writeInView(join(shared, 'heure.txt'), String(Date.now())));
  await expect(mene(async () => geste())).rejects.toMatchObject({ code: 'INTERNAL', message: expect.not.stringContaining('a changé'), details: { paths: ['heure.txt'] } });
  expect(existsSync(join(shared, 'heure.txt'))).toBe(false);
});
