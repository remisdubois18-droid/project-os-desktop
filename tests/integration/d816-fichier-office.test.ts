/**
 * D-816 — un document créé d'office reçoit son fichier, tiré du modèle rattaché à ce document attendu ; sans modèle, ou si le fichier ne peut
 * pas s'écrire, la fiche reste. Une fiche créée à la main, ou qui a déjà une version, n'est jamais touchée.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { starterContent } from '../../src/core/documents/template-starters';
import { testEnv, type TestEnv } from '../helpers/backend';
import { atelier } from '../helpers/sm22-atelier';

type Souple = any;
const KEY = 'user.fichier_office';
const NON = { criticite: 'standard', donnees_perso: 'non', fournisseur: 'non' };
let env: TestEnv;
let app: BackendApp;

function methode(key = KEY): MethodDefinition {
  const d: Souple = atelier(key);
  for (const id of ['doc_demande', 'doc_etude']) Object.assign(d.deliverables.find((x: Souple) => x.id === id), { typeKey: 'document', autoCreate: { when: 'start' } });
  return d as MethodDefinition;
}
/** Modèle publié et rattaché à « Fiche de demande ». */
async function modele(key = KEY, publie = true): Promise<string> {
  const t = await app.call('documents.createTemplate', { format: 'docx', name: 'Modèle de demande', ...starterContent('docx', 'vide', 'Demande', null) });
  await app.call('documents.associateTemplate', { templateId: t.id, methodKey: key, typeKey: 'document' });
  if (publie) await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  await app.call('documents.setDeliverableTemplate', { methodKey: key, deliverableId: 'doc_demande', templateId: t.id });
  return t.id;
}
async function projet(key = KEY): Promise<string> {
  const { id } = await app.call('projects.create', { name: 'Projet', methodKey: key, fields: NON });
  await app.call('phases.createExpected', { projectId: id });
  return id;
}
const fiche = async (projectId: string) => (await app.call('items.list', { projectId })).find((i) => i.methodElement === 'doc_demande')!;
const remplir = (projectId: string, elements = ['doc_demande', 'doc_etude']) => app.call('documents.fillExpected', { projectId, elements });

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: methode() });
});
afterEach(() => env.cleanup());

it('le document garde sa fiche et reçoit une première version ; une seconde demande n’ajoute rien', async () => {
  const templateId = await modele();
  const id = await projet();
  const item = await fiche(id);
  expect(await remplir(id)).toEqual({ made: [{ documentId: item.id, title: 'Fiche de demande' }], failed: [] });
  const doc = await app.call('documents.get', { documentId: item.id });
  expect(doc.versions.map((v) => [v.version, v.source])).toEqual([[1, 'generated']]);
  expect(doc.item).toMatchObject({ ref: item.ref, state: item.state, methodElement: 'doc_demande' });
  expect((await app.call('documents.list', { projectId: id })).map((d) => d.item.id)).toEqual([item.id]);
  expect(templateId).toBeTruthy();
  expect(await remplir(id)).toEqual({ made: [], failed: [] });
});

it('avoir un fichier ne rend pas le document « fourni » : une personne le valide', async () => {
  await modele();
  const id = await projet();
  const avant = (await app.call('phases.overview', { projectId: id })).checks;
  await remplir(id);
  expect((await app.call('phases.overview', { projectId: id })).checks).toEqual(avant);
});

it('sans modèle rattaché, sans élément nommé, ou pour une fiche créée à la main : rien', async () => {
  const id = await projet();
  expect(await remplir(id)).toEqual({ made: [], failed: [] });
  await modele();
  expect(await remplir(id, ['doc_etude'])).toEqual({ made: [], failed: [] });
  const main = (await app.call('projects.create', { name: 'Main', methodKey: KEY, fields: NON })).id;
  await app.call('items.create', { projectId: main, typeKey: 'document', title: 'Fiche de demande', methodElement: 'doc_demande' });
  expect(await remplir(main)).toEqual({ made: [], failed: [] });
});

it('un modèle pas encore publié : la fiche reste, la raison est rendue', async () => {
  await modele(KEY, false);
  const id = await projet();
  const r = await remplir(id);
  expect(r.made).toEqual([]);
  expect(r.failed).toEqual([{ documentId: (await fiche(id)).id, title: 'Fiche de demande', why: expect.stringContaining('aucune version publiée') }]);
});

it('une copie de la méthode se sert du modèle de sa méthode d’origine', async () => {
  await modele();
  const copie = { ...methode('user.copie_office'), name: 'Copie' };
  await app.call('methods.createDraft', { key: copie.key, version: '1.0.0', name: copie.name, definition: copie, from: { key: KEY, version: '1.0.0' } });
  await app.call('methods.publish', { key: copie.key, version: '1.0.0' });
  const id = await projet('user.copie_office');
  expect((await remplir(id)).made).toHaveLength(1);
});
