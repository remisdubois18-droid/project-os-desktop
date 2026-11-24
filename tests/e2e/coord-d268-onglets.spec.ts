/**
 * COORD-FUITES-D268, fuite 1 (UC-08 ; D-267, réponse 3) dans l'application assemblée (Electron réel) : sur une méthode qui ne
 * propose pas de document, l'onglet « Documents » ne tient qu'aux données du projet (`moduleData.documents`). Un compte qui lit le
 * projet sans « Lister les documents » ne le voit pas ; un compte qui a cette lecture le voit ; l'onglet « Partage » reste pour les
 * deux. Les données sont préparées par l'interface de programmation du produit (méthode, projet, pièce, migration, rôles) ; le
 * passage en équipe, les comptes et le choix du compte se font à l'écran.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ACCESS_GROUPS } from '../../src/core/access/catalog';
import { simpleMethod_1_6_0 } from '../../src/core/methods/builtin';
import { creerCompte, launch, passerEnEquipe, sandbox, shot } from './app';
import { ok } from './helpers/fin-b2-api';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

async function useAccount(page: Page, name: string) {
  await nav(page, 'Membres et rôles');
  await page.getByLabel('Choisir mon compte').selectOption({ label: name });
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  await expect(page.getByTestId('access-current-account')).toHaveText(name);
}

async function openProject(page: Page, name: string) {
  await nav(page, 'Projets');
  await page.getByRole('button', { name: new RegExp(name) }).first().click();
  await expect(page.getByRole('heading', { name: new RegExp(name) })).toBeVisible();
}

const onglets = async (page: Page) => (await ongletsProjet(page)).flatMap((f) => f.onglets);

test('onglet « Documents » tenu par les seules données du projet : absent sans la lecture des documents, présent avec elle', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('button', { name: 'Nouveau projet' })).toBeVisible();

  // Méthode d'essai en deux versions : la première a un type « Document » ; la seconde garde le type sans son trait
  // (elle ne propose donc plus de document). Le projet reçoit une pièce, puis migre : l'onglet ne tient plus qu'à ses données.
  const v1 = { ...structuredClone(simpleMethod_1_6_0), key: 'essai.pieces', version: '1.0.0', name: 'Méthode à pièces' };
  const v2 = { ...structuredClone(v1), version: '2.0.0', objectTypes: v1.objectTypes.map((t) => (t.key === 'document' ? { ...t, traits: [] } : t)) };
  await ok(page, 'methods.importDefinition', { definition: v1 });
  const project = await ok<{ id: string; rev: number }>(page, 'projects.create', { name: 'Projet Pièces', methodKey: 'essai.pieces', methodVersion: '1.0.0', fields: {} });
  mkdirSync(join(s.root, 'sources'), { recursive: true });
  const note = join(s.root, 'sources', 'note.txt');
  writeFileSync(note, 'Note de cadrage');
  await ok(page, 'documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: note, title: 'Note de cadrage' });
  await ok(page, 'methods.importDefinition', { definition: v2 });
  await ok(page, 'projects.migrate', { id: project.id, rev: project.rev, toVersion: '2.0.0' });

  // Mode individuel : l'onglet est là (données du projet), sans onglet « Partage ».
  await openProject(page, 'Projet Pièces');
  await expect(page.getByText('Méthode à pièces · v2.0.0')).toBeVisible();
  await expect.poll(() => onglets(page)).toContain('Documents');
  expect(await onglets(page)).not.toContain('Partage');

  await nav(page, 'Membres et rôles');
  await passerEnEquipe(page);
  await page.getByRole('tab', { name: 'Comptes' }).click();
  for (const name of ['Nina', 'Max']) {
    await creerCompte(page, name);
    await expect(page.getByRole('table', { name: 'Comptes' })).toContainText(name);
  }
  // Rôles réglés groupe par groupe : Nina lit tout sauf le groupe « Documents des projets » (l'écran du projet s'ouvre) ; Max lit
  // aussi ce groupe, dont « Lister les documents ».
  const accounts = await ok<{ id: string; name: string }[]>(page, 'access.accounts', undefined);
  const idOf = (name: string) => accounts.find((x) => x.name === name)!.id;
  const WS = { kind: 'workspace' };
  const reads = (group: string) => ({ grant: { kind: 'group', group, nature: 'read' }, scope: WS });
  const others = ACCESS_GROUPS.map((g) => g.key).filter((g) => g !== 'documents');
  const fiche = await ok<{ id: string }>(page, 'access.createRole', { name: 'Lecture sans les documents', permissions: others.map(reads) });
  const pieces = await ok<{ id: string }>(page, 'access.createRole', { name: 'Lecture avec les documents', permissions: [...others, 'documents'].map(reads) });
  await ok(page, 'access.assign', { accountId: idOf('Nina'), roleId: fiche.id, scope: WS });
  await ok(page, 'access.assign', { accountId: idOf('Max'), roleId: pieces.id, scope: WS });

  // Nina : le projet s'ouvre, sans onglet « Documents » ; « Partage » reste (mode équipe).
  await useAccount(page, 'Nina');
  await openProject(page, 'Projet Pièces');
  await expect.poll(() => onglets(page)).toContain('Partage');
  expect(await onglets(page)).not.toContain('Documents');
  await shot(page, 'coord-d268-01-sans-lecture-des-documents');

  // Max : l'onglet « Documents » est là, et s'ouvre sur la pièce.
  await useAccount(page, 'Max');
  await openProject(page, 'Projet Pièces');
  await expect.poll(() => onglets(page)).toContain('Documents');
  expect(await onglets(page)).toContain('Partage');
  await ongletProjet(page, 'Documents', { exact: true });
  await expect(page.getByText('Note de cadrage').first()).toBeVisible();
  await shot(page, 'coord-d268-02-avec-lecture-des-documents');

  // L'administratrice garde l'onglet.
  await useAccount(page, 'Camille Test');
  await openProject(page, 'Projet Pièces');
  await expect.poll(() => onglets(page)).toContain('Documents');
  await app.close();
});
