/**
 * Relecture d'ensemble de la version 2, page Word et tableau blanc dans l'application assemblée : texte repris après un arrêt brutal
 * (documents-2), ligne écrite toujours visible (acces-1), Ctrl + S sans quitter l'écriture (documents-8), refus lu où l'on écrit et
 * abandon confirmé (documents-1, documents-3).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { arretBrutal, launch, sandbox, shot, type Sandbox } from './app';
import { nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { ajouterDocument } from './helpers/documents';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

async function pageNeuve(s: Sandbox) {
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace seul');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace seul'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await nouveauProjet(page);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Portail');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Portail/ })).toBeVisible();
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await ajouterDocument(page, 'Écrire une page');
  const dialog = page.getByRole('dialog', { name: 'Écrire une page' });
  await dialog.getByLabel('Titre de la page').fill('Choix du portail');
  await dialog.getByRole('button', { name: 'Créer la page' }).click();
  await expect(page.getByTestId('page-input')).toBeFocused();
  const project = (await api<{ id: string; name: string }[]>(page, 'projects.list')).find((p) => p.name === 'Portail')!;
  const [doc] = (await api<{ item: { id: string } }[]>(page, 'documents.list', { projectId: project.id }));
  return { app, page, projectId: project.id, documentId: doc!.item.id };
}
const drafts = (page: Page, subjectId: string) => api<{ id: string }[]>(page, 'ui.waitingDrafts', { of: { kind: 'document', subjectId } });

test('arrêt brutal : le texte non enregistré se retrouve, se reprend et s’enregistre', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const first = await pageNeuve(s);
  // Une première version par Ctrl + S : la reprise repart d'elle.
  await first.page.keyboard.type('Début. ');
  await first.page.keyboard.press('Control+s');
  await expect(first.page.getByText('Version 2 enregistrée')).toBeVisible();
  await first.page.keyboard.type('Texte écrit juste avant la coupure');
  await expect.poll(async () => (await drafts(first.page, first.documentId)).length, { timeout: 20_000 }).toBe(1);
  await arretBrutal(first.app);

  const { app, page } = await launch(s);
  const notice = page.locator('[data-interrupted-draft]');
  await expect(notice).toContainText('Choix du portail');
  await shot(page, 'relecture-brouillon-annonce');
  await notice.getByRole('button', { name: 'Ouvrir le document' }).click();
  const waiting = page.locator('[data-waiting-draft]');
  await expect(waiting).toBeVisible();
  await waiting.getByRole('button', { name: 'Reprendre ce texte' }).click();
  await expect(page.getByTestId('page-input')).toContainText('Texte écrit juste avant la coupure');
  await expect(waiting).toBeHidden();
  await shot(page, 'relecture-brouillon-repris');
  await expect(page.getByTestId('native-save')).toHaveText('Enregistrer comme version 3');
  await page.getByTestId('native-save').click();
  const editor = page.getByTestId('native-editor');
  await expect(editor).toHaveAttribute('data-native-mode', 'read');
  await expect(editor).toContainText('Texte écrit juste avant la coupure');
  await expect.poll(async () => (await drafts(page, first.documentId)).length).toBe(0);
  await app.close();
});

test('écrire longtemps : la ligne reste visible, Ctrl + S garde l’écriture, un refus se lit et s’abandonne', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page, documentId } = await pageNeuve(s);
  const editor = page.getByTestId('native-editor');
  for (let i = 1; i <= 30; i++) {
    await page.keyboard.type(`Ligne ${i}`);
    if (i < 30) await page.keyboard.press('Enter');
  }
  const cache = async (bloc: string) => {
    const [p, barre, outils] = await Promise.all([page.getByTestId('page-input').getByText(bloc, { exact: true }).boundingBox(), page.locator('.native-save-bar').boundingBox(), page.locator('.page-editor-bar').boundingBox()]);
    return { sousLaBarre: p!.y + p!.height > barre!.y, sousLesOutils: p!.y < outils!.y + outils!.height };
  };
  expect(await cache('Ligne 30')).toEqual({ sousLaBarre: false, sousLesOutils: false });
  await shot(page, 'relecture-page-longue');
  for (let i = 0; i < 29; i++) await page.keyboard.press('ArrowUp');
  expect(await cache('Ligne 1')).toEqual({ sousLaBarre: false, sousLesOutils: false });
  await page.keyboard.press('Control+End');

  // Ctrl + S : version 2, l'écriture continue au même endroit ; la suite devient la version 3.
  await page.keyboard.press('Control+s');
  await expect(editor).toHaveAttribute('data-native-version', '2');
  await expect(editor).toHaveAttribute('data-native-mode', 'edit');
  await expect(page.getByTestId('page-input')).toBeFocused();
  await expect(page.getByTestId('native-finish')).toBeVisible();
  await page.keyboard.type(' et la suite');
  // Deux fois de suite : le second attend le premier, sans conflit avec sa propre version.
  await page.keyboard.press('Control+s');
  await page.keyboard.press('Control+s');
  await expect(editor).toHaveAttribute('data-native-version', '3');
  const read = await api<{ blocks: { text?: string }[] }>(page, 'documents.readNative', { documentId });
  expect(read.blocks.filter((b) => b.text?.startsWith('Ligne'))).toHaveLength(30);
  expect(read.blocks.at(-1)!.text).toBe('Ligne 30 et la suite');

  // Une autre version arrive pendant l'écriture : le refus se lit là où l'on écrit.
  await page.keyboard.type(' encore');
  await api(page, 'documents.saveNativeVersion', { documentId, baseVersion: 3, blocks: [{ kind: 'title', text: 'Version arrivée' }] });
  await page.keyboard.press('Control+s');
  const conflict = page.locator('[data-native-conflict]');
  await expect(conflict).toBeInViewport({ ratio: 0.9 });
  await shot(page, 'relecture-refus-visible');
  await conflict.getByTestId('native-merge-open').click();
  await expect(page.locator('.native-panel > *').first()).toBeInViewport();
  await conflict.getByTestId('native-abandon').click();
  const ask = page.getByRole('dialog', { name: 'Abandonner votre brouillon ?' });
  await ask.getByRole('button', { name: 'Continuer à écrire' }).click();
  await expect(page.getByTestId('page-input')).toContainText('encore');
  await conflict.getByTestId('native-abandon').click();
  await ask.getByRole('button', { name: 'Abandonner mon brouillon' }).click();
  await expect(editor).toHaveAttribute('data-native-mode', 'read');
  await expect(editor).toHaveAttribute('data-native-version', '4');
  await expect(editor).toContainText('Version arrivée');
  await expect(conflict).toBeHidden();
  await app.close();
});

test('schéma : après un arrêt, le brouillon se reprend ; si une version est arrivée depuis, l’écran le demande', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const first = await pageNeuve(s);
  await first.page.getByRole('button', { name: 'Fermer', exact: true }).click();
  const node = (id: string, label: string, parent?: string) => ({ id, label, x: parent ? 260 : 0, y: 0, ...(parent ? { parent } : {}) });
  const content = { schemaVersion: 1, kind: 'mindmap', nodes: [node('a', 'Portail')], edges: [] };
  const made = await api<{ item: { id: string } }>(first.page, 'documents.createDiagram', { projectId: first.projectId, typeKey: 'document', title: 'Idées', content });
  const id = made.item.id;
  await api(first.page, 'ui.keepDraft', { kind: 'document', subjectId: id, baseVersion: 1, open: true, content: JSON.stringify({ ...content, nodes: [node('a', 'Portail'), node('b', 'Idée gardée', 'a')] }) });
  await api(first.page, 'documents.saveDiagramVersion', { documentId: id, baseVersion: 1, content: { ...content, nodes: [node('a', 'Portail rénové')] } });
  await arretBrutal(first.app);

  const { app, page } = await launch(s);
  await page.locator('[data-interrupted-draft]', { hasText: 'Idées' }).getByRole('button', { name: 'Ouvrir le document' }).click();
  await page.locator('[data-waiting-draft]').getByRole('button', { name: 'Ouvrir dans Schémas' }).click();
  const editor = page.getByTestId('diagram-editor');
  await expect(editor).toHaveAttribute('data-version', '2');
  await editor.getByRole('button', { name: 'Reprendre ce texte' }).click();
  const ask = page.getByRole('dialog', { name: 'Reprendre sans la version 2 ?' });
  await ask.getByRole('button', { name: 'Garder l’écran actuel' }).click();
  await expect(editor).toHaveAttribute('data-dirty', 'false');
  await editor.getByRole('button', { name: 'Reprendre ce texte' }).click();
  await ask.getByRole('button', { name: 'Reprendre mon brouillon' }).click();
  await expect(page.getByTestId('diagram-plan')).toContainText('Idée gardée');
  await page.getByTestId('diagram-save').click();
  await expect(editor).toHaveAttribute('data-version', '3');
  await expect.poll(async () => (await drafts(page, id)).length).toBe(0);
  await app.close();
});
