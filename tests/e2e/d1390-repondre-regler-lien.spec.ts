/**
 * D-1390 (UC-37) : répondre à un commentaire, marquer un fil comme réglé, ouvrir une adresse, dans l'application assemblée. Souris et clavier,
 * sur une fiche puis à un endroit d'un PDF ; la confirmation d'ouverture d'un site est celle du processus principal, remplacée ici.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CommentThread } from '../../src/core/contracts/api/comments';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import { itemLink } from '../../src/core/ui/launch-request';
import { noteMethod } from '../fixtures/documents/method';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { arretBrutal, launch, sandbox, shot, type Sandbox } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { phrasesARevoir } from './helpers/phrases';
import { appelPont as api } from './helpers/pont';

interface Stub { boxes: { type?: string; message?: string; detail?: string }[]; opened: string[]; answer: number }
/** Remplace, dans l'application de l'essai, la fenêtre de confirmation et l'ouverture par le système. Réponse de départ : ne pas ouvrir. */
const stubMain = (app: ElectronApplication) =>
  app.evaluate(({ dialog, shell }) => {
    const stub: Stub = { boxes: [], opened: [], answer: 1 };
    (globalThis as unknown as { __d1390: Stub }).__d1390 = stub;
    dialog.showMessageBox = (async (...args: unknown[]) => {
      stub.boxes.push(args.at(-1) as Stub['boxes'][number]);
      return { response: stub.answer, checkboxChecked: false };
    }) as never;
    shell.openExternal = (async (url: string) => void stub.opened.push(url)) as never;
  });
const seen = (app: ElectronApplication): Promise<Stub> => app.evaluate(() => (globalThis as unknown as { __d1390: Stub }).__d1390);

async function creerEspace(s: Sandbox) {
  const lance = await launch(s);
  const { page } = lance;
  await page.getByLabel('Nom de l’Espace de travail').fill('Fils');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Fils'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  return lance;
}

const carte = (page: Page, titre: string): Locator => page.locator('.kanban-card').filter({ hasText: titre });
const fils = (bloc: Locator): Locator => bloc.locator('.card-comment');
const fermer = async (page: Page): Promise<void> => {
  await page.locator('.modal-footer').getByRole('button', { name: 'Fermer', exact: true }).click();
  await expect(page.getByTestId('comments-block')).toHaveCount(0);
};

test('une fiche : répondre, régler, rouvrir, annuler et ouvrir une adresse', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  let { app, page } = await creerEspace(s);
  const { id: projectId } = await api<{ id: string }>(page, 'projects.create', { name: 'Portail', methodKey: 'builtin.simple' });
  const creer = async (title: string) => (await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'action', title })).id;
  const bornes = await creer('Commander les bornes');
  const devis = await creer('Relire le devis');
  await api(page, 'comment.add', { itemId: bornes, text: 'Voir HTTPS://Exemple.FR/page?q=1, puis javascript:alert(1).' });
  await api(page, 'comment.add', { itemId: bornes, text: `La suite est là : ${itemLink(projectId, devis)}` });
  const fil = () => api<CommentThread>(page, 'comment.list', { itemId: bornes });
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Portail');
  await ongletProjet(page, 'Kanban');
  const bloc = page.getByTestId('comments-block');
  const premier = fils(bloc).first();
  await carte(page, 'Commander les bornes').getByRole('button', { name: 'Commander les bornes' }).first().click();
  await expect(fils(bloc)).toHaveCount(2);

  await test.step('répondre, à la souris puis au clavier : un seul niveau, sous le commentaire', async () => {
    await premier.getByRole('button', { name: /^Répondre/ }).click();
    await expect(premier.getByLabel('Votre réponse')).toBeFocused();
    await premier.getByLabel('Votre réponse').fill('Je le relis ce soir.');
    await premier.getByRole('button', { name: 'Publier la réponse' }).click();
    await expect(premier.locator('.card-comment-reply')).toHaveCount(1);
    await expect(premier.getByRole('button', { name: /^Répondre/ })).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.type('C’est relu.');
    await page.keyboard.press('Control+Enter');
    await expect(premier.locator('.card-comment-reply')).toHaveText([/Je le relis ce soir\./, /C’est relu\./]);
    await expect(fils(bloc)).toHaveCount(2);
    await expect(bloc).toContainText('4 commentaires');
    const { comments } = await fil();
    expect(comments.filter((c) => c.replyTo === comments[0]!.id)).toHaveLength(2);
    await shot(page, 'd1390-reponses');
    expect(await phrasesARevoir(page)).toEqual([]);
  });

  await test.step('une adresse s’ouvre après un clic et une confirmation ; le reste demeure du texte', async () => {
    await stubMain(app);
    await expect(bloc.locator('a, [href]')).toHaveCount(0);
    const lien = premier.locator('button[data-rich-link]');
    await expect(lien).toHaveCount(1);
    await expect(lien).toHaveText('HTTPS://Exemple.FR/page?q=1');
    await expect(lien).toHaveAttribute('title', /https:\/\/exemple\.fr\/page\?q=1$/);
    await expect(premier).toContainText('puis javascript:alert(1).');
    await lien.click();
    await expect.poll(async () => (await seen(app)).boxes.length).toBe(1);
    expect((await seen(app)).boxes[0]).toMatchObject({ message: 'Ouvrir exemple.fr ?', detail: 'https://exemple.fr/page?q=1\n\nCe lien ouvre votre navigateur.' });
    expect((await seen(app)).opened).toEqual([]);
    await app.evaluate(() => void ((globalThis as unknown as { __d1390: Stub }).__d1390.answer = 0));
    await lien.focus();
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await seen(app)).opened).toEqual(['https://exemple.fr/page?q=1']);
    expect((await seen(app)).boxes).toHaveLength(2);
  });

  await test.step('régler replie le fil en une ligne ; elle se déplie au clavier, et « Annuler » rouvre', async () => {
    await premier.getByRole('button', { name: /^Marquer comme réglé/ }).click();
    const ligne = premier.locator('[data-thread-action="fold"]');
    await expect(ligne).toBeFocused();
    await expect(ligne).toHaveAttribute('aria-expanded', 'false');
    await expect(ligne).toContainText('2 réponses');
    await expect(premier.locator('.card-comment-reply')).toHaveCount(0);
    await expect(bloc).toContainText('4 commentaires');
    await shot(page, 'd1390-regle-replie', { hideNotifications: true });
    await page.keyboard.press('Enter');
    await expect(ligne).toHaveText(/^Réglé par Camille Test le /);
    await expect(premier.locator('.card-comment-reply')).toHaveCount(2);
    await shot(page, 'd1390-regle-deplie', { hideNotifications: true });
    expect(await phrasesARevoir(page)).toEqual([]);
    await page.getByRole('button', { name: 'Annuler', exact: true }).last().click();
    await expect(ligne).toHaveCount(0);
    expect((await fil()).comments[0]!.settled).toBeUndefined();
  });

  await test.step('dans une liste, fiche fermée, Ctrl + Z défait le geste ; le Kanban garde la touche pour ses cartes', async () => {
    await fermer(page);
    await ongletProjet(page, 'Actions', { exact: true });
    await page.locator('main').getByRole('button', { name: 'Commander les bornes' }).first().click();
    await premier.getByRole('button', { name: /^Marquer comme réglé/ }).click();
    await expect(premier.locator('[data-thread-action="fold"]')).toBeFocused();
    await fermer(page);
    expect((await fil()).comments[0]!.settled?.by).toBe('Camille Test');
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await fil()).comments[0]!.settled ?? null).toBeNull();
    await expect(page.getByText('Commentaire rouvert.').last()).toBeVisible();
    await ongletProjet(page, 'Kanban');
  });

  await test.step('réglé, rouvert par son bouton, réglé encore : tout se retrouve au redémarrage, et le compte de la carte ne bouge pas', async () => {
    await carte(page, 'Commander les bornes').getByRole('button', { name: 'Commander les bornes' }).first().click();
    await premier.getByRole('button', { name: /^Marquer comme réglé/ }).click();
    await premier.locator('[data-thread-action="fold"]').click();
    await premier.getByRole('button', { name: /^Rouvrir/ }).click();
    await expect(premier.locator('[data-thread-action="fold"]')).toHaveCount(0);
    await premier.getByRole('button', { name: /^Marquer comme réglé/ }).click();
    await expect(premier.locator('[data-thread-action="fold"]')).toBeFocused();
    await fermer(page);
    await expect(carte(page, 'Commander les bornes')).toContainText('4 commentaires');
    // Une réponse commencée survit à un arrêt brutal, sans être publiée.
    await carte(page, 'Commander les bornes').getByRole('button', { name: 'Commander les bornes' }).first().click();
    await fils(bloc).nth(1).getByRole('button', { name: /^Répondre/ }).click();
    await page.keyboard.type('Réponse commencée');
    await expect.poll(async () => (await api<unknown[]>(page, 'ui.waitingDrafts', { of: { kind: 'comment', subjectId: bornes } })).length, { timeout: 20_000 }).toBe(1);
    await arretBrutal(app);
    ({ app, page } = await launch(s));
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Portail');
    await ongletProjet(page, 'Kanban');
    await carte(page, 'Commander les bornes').getByRole('button', { name: 'Commander les bornes' }).first().click();
    const relu = fils(page.getByTestId('comments-block')).first();
    await expect(relu.locator('[data-thread-action="fold"]')).toHaveAttribute('aria-expanded', 'false');
    await relu.locator('[data-thread-action="fold"]').click();
    await expect(relu.locator('.card-comment-reply')).toHaveText([/Je le relis ce soir\./, /C’est relu\./]);
    const second = fils(page.getByTestId('comments-block')).nth(1);
    await expect(second.locator('.card-comment-reply')).toHaveCount(0);
    await page.getByRole('button', { name: 'Reprendre ce commentaire' }).click();
    await expect(second.getByLabel('Votre réponse')).toHaveValue('Réponse commencée');
    await second.getByRole('button', { name: 'Publier la réponse' }).click();
    await expect(second.locator('.card-comment-reply')).toHaveText([/Réponse commencée/]);
    await expect.poll(async () => (await api<unknown[]>(page, 'ui.waitingDrafts', {})).length).toBe(0);
  });

  await test.step('un lien de fiche montre la fiche, sans passer par le navigateur', async () => {
    await stubMain(app);
    const lien = fils(page.getByTestId('comments-block')).nth(1).getByRole('button', { name: 'Ouvrir la fiche', exact: true });
    await expect(lien).toHaveAttribute('title', new RegExp(devis));
    await lien.click();
    await expect(page.getByRole('dialog').getByLabel('Titre').first()).toHaveValue('Relire le devis');
    expect(await seen(app)).toMatchObject({ boxes: [], opened: [] });
  });
  await app.close();
});

test('un endroit d’un PDF : la réponse suit le repère, et le fil réglé le garde en retrait', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const dir = join(s.root, 'fichiers');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'plan.pdf'), makePdf(2));
  const { app, page } = await creerEspace(s);
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const { id: projectId } = await api<{ id: string }>(page, 'projects.create', { name: 'Archives', code: 'ARC', methodKey: 'test.documents' });
  const plan = (await api<DocumentDetail>(page, 'documents.importFile', { projectId, typeKey: 'note', sourcePath: join(dir, 'plan.pdf'), title: 'Plan du site' })).item.id;
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Archives');
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator('.documents-row').filter({ hasText: 'Plan du site' }).first().click();
  await page.getByRole('button', { name: 'Voir ici', exact: true }).click();
  const viewer = page.locator('[data-viewer]');
  const colonne = viewer.locator('[data-comments-scope="endroits"]');
  const repere = viewer.locator('[data-place]');
  await expect(viewer.locator('[data-viewer-page-image]')).toBeVisible();
  await viewer.getByRole('button', { name: 'Commenter un endroit' }).click();
  const cible = (await viewer.getByTestId('place-target').boundingBox())!;
  await viewer.getByTestId('place-target').click({ position: { x: cible.width * 0.4, y: cible.height * 0.3 } });
  await colonne.getByLabel('Votre commentaire').fill('Le chiffre est faux.');
  await colonne.getByRole('button', { name: 'Publier', exact: true }).click();
  await expect(repere).toHaveCount(1);
  await viewer.getByRole('button', { name: 'Terminer' }).click();

  const fil = fils(colonne).first();
  await fil.getByRole('button', { name: /^Répondre/ }).click();
  await page.keyboard.type('Corrigé dans la version 2.');
  await page.keyboard.press('Control+Enter');
  await expect(fil.locator('.card-comment-reply')).toHaveCount(1);
  await expect(repere).toHaveCount(1);
  const { comments } = await api<CommentThread>(page, 'comment.list', { itemId: plan });
  expect(comments).toHaveLength(2);
  expect(comments[1]).toMatchObject({ replyTo: comments[0]!.id });
  expect(comments[1]!.place ?? null).toBeNull();
  await shot(page, 'd1390-endroit-reponse', { hideNotifications: true });

  await fil.getByRole('button', { name: /^Marquer comme réglé/ }).click();
  await expect(fil.locator('[data-thread-action="fold"]')).toHaveAttribute('aria-expanded', 'false');
  await expect(repere).toHaveCount(1);
  await expect(repere.first()).toHaveAttribute('data-settled', /.*/);
  await repere.first().scrollIntoViewIfNeeded();
  await shot(page, 'd1390-endroit-regle', { hideNotifications: true });
  // Le repère mène au fil, déplié.
  await repere.first().click();
  await expect(fil.locator('.card-comment-reply')).toBeVisible();
  expect(await phrasesARevoir(page)).toEqual([]);
  await app.close();
});
