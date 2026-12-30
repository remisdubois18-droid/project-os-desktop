/**
 * D2B — commentaires d'une carte du tableau Kanban (UC-37, UC-42 ; UC-16 en partie : le compteur de la carte) : publier,
 * modifier, supprimer avec confirmation sur place, compteur du tableau sans recharger, historique de la fiche ouverte,
 * Journal, relance complète, lecture seule (carte supprimée, projet clos) ; pièces jointes : ajouter, ouvrir, retirer, refus d'un
 * programme et d'un fichier trop gros, vingt et unième pièce, fichier modifié, relance. Sans « Voir » (D2B-bis). Le sélecteur de
 * fichier du système et l'ouverture dans un programme sont remplacés dans le processus principal (modèle :
 * `imports-formats-extra.spec.ts`).
 * `applyHostedDisplay` est appelé après chaque lancement : avec `POS_E2E_WINDOW=1024x700` la page mesure alors 1024 × 700.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot, type Sandbox } from './app';
import { rubrique, nouveauProjet } from './helpers/espaces';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { fermerFiche } from './helpers/fiche';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

async function checkSize(page: Page): Promise<void> {
  const m = /^(\d{3,5})x(\d{3,5})$/.exec(process.env.POS_E2E_WINDOW ?? '');
  if (!m) return;
  const size = await page.evaluate(() => [(globalThis as unknown as { innerWidth: number }).innerWidth, (globalThis as unknown as { innerHeight: number }).innerHeight]);
  expect(size).toEqual([Number(m[1]), Number(m[2])]);
}

async function setup(s: Sandbox, projectName: string, count: number) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Notes');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Notes'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(projectName);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle(/Méthode du projet\s: Méthode simple,/)).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === projectName)!.id;
  for (let n = 1; n <= count; n++) await api(page, 'items.create', { projectId, typeKey: 'action', title: `Carte ${n}` });
  await ongletProjet(page, 'Kanban');
  await expect(page.locator('.kanban-card')).toHaveCount(count);
  await checkSize(page);
  return { app, page, projectId };
}

const card = (page: Page, ref: string) => page.locator(`.kanban-card[data-item-ref="${ref}"]`);
const counter = (page: Page, ref: string) => card(page, ref).locator('[data-count="comments"]');

test('commentaires : publier, compteur sans recharger, modifier, supprimer sur place, historique, Journal, relance', async () => {
  const s = sandbox();
  let { app, page } = await setup(s, 'Projet commentaires', 2);
  await expect(counter(page, 'A-1')).toHaveCount(0); // rien à zéro
  await card(page, 'A-1').locator('.kanban-card-open').click();
  const dialog = page.getByRole('dialog');
  const block = dialog.getByTestId('comments-block');
  await expect(block).toContainText('Aucun commentaire. Écrivez ici ce qu’il faut savoir sur cet élément : une décision, une question, un point d’attention.');

  // Publier : bouton, puis Ctrl + Entrée. Le champ est vidé et garde le focus ; le compteur du tableau suit sans recharger.
  const field = block.getByLabel('Votre commentaire');
  await field.fill('Premier commentaire\nsur deux lignes https://exemple.fr');
  await block.getByRole('button', { name: 'Publier' }).click();
  await expect(block.getByTestId('comments-counter')).toHaveText('1 commentaire');
  await expect(field).toHaveValue('');
  await expect(field).toBeFocused();
  await field.fill('Second commentaire');
  await page.keyboard.press('Control+Enter');
  await expect(block.getByTestId('comments-counter')).toHaveText('2 commentaires');
  await expect(counter(page, 'A-1')).toContainText('2 commentaires');
  // Texte brut : retour à la ligne gardé, une adresse est un bouton, jamais un lien du navigateur (D-1390).
  await expect(block.locator('.card-comment-text').first()).toContainText('sur deux lignes https://exemple.fr');
  await expect(block.locator('a')).toHaveCount(0);
  await shot(page, 'd2b-01-fiche-fil');

  // Double clic sur « Publier » : un seul commentaire.
  await field.fill('Double clic');
  await block.getByRole('button', { name: 'Publier' }).dblclick();
  await expect(block.getByTestId('comments-counter')).toHaveText('3 commentaires');
  await expect.poll(async () => (await api<{ count: number }>(page, 'comment.list', { itemId: await card(page, 'A-1').getAttribute('data-item-id') })).count).toBe(3);

  // Modifier le sien : « modifié le … » ; la ligne apparaît dans l'historique de la fiche ouverte sans la rouvrir.
  await block.getByRole('button', { name: /Modifier le commentaire/ }).nth(1).click();
  await dialog.getByLabel('Modifier votre commentaire').fill('Second commentaire, corrigé');
  await block.getByRole('button', { name: 'Enregistrer le commentaire' }).click();
  await expect(block).toContainText('Second commentaire, corrigé');
  await expect(block).toContainText('modifié le');
  await expect(dialog.locator('.history-list')).toContainText('Commentaire modifié sur A-1');

  // Supprimer : confirmation sur place ; « Annuler » garde le commentaire ; pas de boîte du système.
  await block.getByRole('button', { name: /Supprimer le commentaire/ }).nth(2).click();
  const confirm = dialog.getByTestId('comment-delete-confirm');
  await expect(confirm).toContainText('Supprimer ce commentaire ? Il disparaîtra de l’élément, mais son texte reste lisible dans le Journal, dans les sauvegardes déjà faites et dans l’historique d’échange entre les postes.');
  await shot(page, 'd2b-02-confirmation-suppression');
  await confirm.getByRole('button', { name: 'Annuler' }).click();
  await expect(block.getByTestId('comments-counter')).toHaveText('3 commentaires');
  await block.getByRole('button', { name: /Supprimer le commentaire/ }).nth(2).click();
  await dialog.getByTestId('comment-delete-confirm').getByRole('button', { name: 'Supprimer le commentaire' }).click();
  await expect(block.getByTestId('comments-counter')).toHaveText('2 commentaires');
  await expect(block).toContainText('Commentaire supprimé par');
  await expect(block).not.toContainText('Double clic');
  await expect(counter(page, 'A-1')).toContainText('2 commentaires');
  await expect(dialog.locator('.history-list')).toContainText('Commentaire supprimé sur A-1');

  // 2 000 caractères acceptés, 2 001 refusés en français.
  await field.fill('x'.repeat(2001));
  await block.getByRole('button', { name: 'Publier' }).click();
  await expect(dialog.getByRole('alert')).toContainText('trop long');
  await field.fill('y'.repeat(2000));
  await block.getByRole('button', { name: 'Publier' }).click();
  await expect(block.getByTestId('comments-counter')).toHaveText('3 commentaires');
  await fermerFiche(dialog);
  await expect(dialog).toBeHidden();
  await expect(counter(page, 'A-1')).toContainText('3 commentaires');
  await expect(counter(page, 'A-2')).toHaveCount(0);
  await shot(page, 'd2b-03-tableau-compteur');

  // Relance complète : fil et compteur conservés.
  await app.close();
  ({ app, page } = await launch(s));
  await applyHostedDisplay(app);
  await page.getByRole('link', { name: 'Projet commentaires' }).or(page.getByRole('button', { name: 'Projet commentaires' })).first().click();
  await ongletProjet(page, 'Kanban');
  await expect(counter(page, 'A-1')).toContainText('3 commentaires');
  await card(page, 'A-1').locator('.kanban-card-open').click();
  const again = page.getByRole('dialog').getByTestId('comments-block');
  await expect(again).toContainText('Premier commentaire');
  await expect(again).toContainText('Second commentaire, corrigé');
  await expect(again).toContainText('Commentaire supprimé par');
  await fermerFiche(page.getByRole('dialog'));

  // Journal : l'ancien et le nouveau texte se lisent à la page Journal.
  await rubrique(page, 'Journal');
  await page.getByLabel('Rechercher', { exact: true }).fill('Commentaire modifié');
  const row = page.locator('tbody tr').filter({ hasText: 'Commentaire modifié' }).first();
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: /Détail/ }).click();
  const detail = page.locator('.history-audit-detail-body').first();
  await expect(detail).toContainText('Second commentaire, corrigé');
  await expect(detail).toContainText('"Texte avant": "Second commentaire"');
  await shot(page, 'd2b-04-journal');
  await app.close();
});

test('carte supprimée et projet clos : le fil est lu, jamais écrit', async () => {
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet lecture seule', 2);
  const items = await api<{ id: string; ref: string; rev: number }[]>(page, 'items.list', { projectId });
  const a1 = items.find((i) => i.ref === 'A-1')!;
  const a2 = items.find((i) => i.ref === 'A-2')!;
  await api(page, 'comment.add', { itemId: a1.id, text: 'Avant la fin' });
  await api(page, 'comment.add', { itemId: a2.id, text: 'Avant la clôture' });
  await expect(counter(page, 'A-1')).toContainText('1 commentaire');
  // Projet clos : le fil se lit, aucun formulaire.
  const detail = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId });
  await api(page, 'projects.close', { id: projectId, rev: detail.project.rev, kind: 'approved', comment: 'Projet terminé, bilan établi.' });
  await card(page, 'A-2').locator('.kanban-card-open').click();
  const block = page.getByRole('dialog').getByTestId('comments-block');
  await expect(block).toContainText('Avant la clôture');
  // La raison se lit une fois, en tête de la fiche ; le bloc ne la répète pas.
  await expect(page.getByRole('dialog').getByTestId('item-read-only')).toContainText('Consultation seule.');
  await expect(block).not.toContainText('en lecture seule');
  await expect(block.getByLabel('Votre commentaire')).toHaveCount(0);
  await expect(block.getByRole('button', { name: /Modifier le commentaire/ })).toHaveCount(0);
  await app.close();
});


/* ----------------------------------------------------------------------------------------------- Pièces jointes */

async function stubChooser(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}
/** Remplace l'ouverture dans le programme du poste : les chemins demandés sont relevés, rien n'est lancé. */
async function stubOpen(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ shell }) => {
    const g = globalThis as unknown as { __opened?: string[] };
    g.__opened = [];
    (shell as unknown as Record<string, unknown>).openPath = async (p: string) => {
      g.__opened!.push(p);
      return '';
    };
  });
}
const opened = (app: ElectronApplication) => app.evaluate(() => (globalThis as unknown as { __opened?: string[] }).__opened ?? []);
const filesCounter = (page: Page, ref: string) => card(page, ref).locator('[data-count="files"]');

test('pièces jointes : ajouter, ouvrir, retirer sur place, refus d’un programme et d’un fichier trop gros, fichier modifié, relance', async () => {
  const s = sandbox();
  let { app, page } = await setup(s, 'Projet pièces', 2);
  await stubOpen(app);
  await card(page, 'A-1').locator('.kanban-card-open').click();
  const dialog = page.getByRole('dialog');
  const block = dialog.getByTestId('files-block');
  await expect(block).toContainText('Aucune pièce jointe. Ajoutez un fichier (PDF, image, document…) pour le garder avec l’élément.');
  await expect(block).toContainText('128 Mo au plus par fichier, 20 fichiers au plus par élément.');
  await expect(filesCounter(page, 'A-1')).toHaveCount(0);

  const plan = join(s.root, 'plan.pdf');
  writeFileSync(plan, '%PDF-1.4 pièce fabriquée\n'.repeat(100));
  await stubChooser(app, plan);
  await block.getByRole('button', { name: 'Ajouter un fichier…' }).click();
  await expect(block.locator('[data-file-name="plan.pdf"]')).toBeVisible();
  await expect(block.getByTestId('files-counter')).toHaveText('1 pièce jointe');
  await expect(block.locator('[data-file-name="plan.pdf"]')).toContainText('ajouté par');
  await expect(filesCounter(page, 'A-1')).toContainText('1 pièce jointe');
  await expect(block.getByRole('button', { name: 'Voir plan.pdf' })).toHaveCount(0);
  await expect(dialog.locator('.history-list')).toContainText('Pièce jointe ajoutée sur A-1 : plan.pdf');
  await shot(page, 'd2b-05-fiche-pieces');

  // « Ouvrir » demande au système d'ouvrir le fichier de la carte (double posé : aucun programme lancé).
  await block.getByRole('button', { name: 'Ouvrir plan.pdf' }).click();
  await expect.poll(async () => (await opened(app)).length).toBe(1);
  expect((await opened(app))[0]).toMatch(/files[\\/]cards[\\/].+-plan\.pdf$/);

  // Un programme : refus avec la phrase, rien ajouté.
  const exe = join(s.root, 'outil.exe');
  writeFileSync(exe, 'MZ');
  await stubChooser(app, exe);
  await block.getByRole('button', { name: 'Ajouter un fichier…' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Ce fichier est un programme : l’application ne l’ouvre pas.');
  await expect(block.getByTestId('files-counter')).toHaveText('1 pièce jointe');
  // Un fichier d'un octet de trop (fabriqué, creux) : refus en français avec la borne.
  const big = join(s.root, 'trop-gros.bin');
  writeFileSync(big, '');
  truncateSync(big, 128 * 1024 * 1024 + 1);
  await stubChooser(app, big);
  await block.getByRole('button', { name: 'Ajouter un fichier…' }).click();
  await expect(dialog.getByRole('alert')).toContainText('taille maximale de 128 Mo');
  await expect(block.getByTestId('files-counter')).toHaveText('1 pièce jointe');

  // Retirer : confirmation sur place, « Annuler » garde, confirmer retire ; l'original n'est pas touché.
  await block.getByRole('button', { name: 'Retirer plan.pdf' }).click();
  const confirm = dialog.getByTestId('file-remove-confirm');
  await expect(confirm).toContainText('Retirer « plan.pdf » de l’élément ? Vous pourrez la restaurer depuis « Éléments supprimés » du projet, sur cet ordinateur. L’original n’est pas touché.');
  await shot(page, 'd2b-06-retrait-pieces');
  await confirm.getByRole('button', { name: 'Annuler' }).click();
  await expect(block.getByTestId('files-counter')).toHaveText('1 pièce jointe');
  await block.getByRole('button', { name: 'Retirer plan.pdf' }).click();
  await dialog.getByTestId('file-remove-confirm').getByRole('button', { name: 'Retirer la pièce jointe' }).click();
  await expect(block.getByTestId('files-counter')).toHaveText('0 pièce jointe');
  await expect(filesCounter(page, 'A-1')).toHaveCount(0);
  await expect(dialog.locator('.history-list')).toContainText('Pièce jointe retirée de A-1 : plan.pdf');

  // D-1031 : elle attend dans la corbeille du projet, se restaure, et revient dans sa fiche.
  await fermerFiche(dialog);
  await ongletProjet(page, 'Éléments supprimés');
  const trash = page.getByTestId('trash');
  await expect(trash).toContainText('plan.pdf');
  await expect(trash).toContainText('Pièce jointe de A-1');
  await shot(page, 'd1031-piece-corbeille', { hideNotifications: true });
  await trash.getByRole('button', { name: 'Restaurer plan.pdf' }).click();
  await expect(page.getByText('« plan.pdf » restauré')).toBeVisible();
  await expect(trash).not.toContainText('Pièce jointe de A-1');
  await ongletProjet(page, 'Kanban');
  await card(page, 'A-1').locator('.kanban-card-open').click();
  await expect(block.locator('[data-file-name="plan.pdf"]')).toBeVisible();
  await block.getByRole('button', { name: 'Retirer plan.pdf' }).click();
  await dialog.getByTestId('file-remove-confirm').getByRole('button', { name: 'Retirer la pièce jointe' }).click();
  await expect(block.locator('[data-file-name="plan.pdf"]')).toHaveCount(0);

  // Fichier modifié sur ce poste depuis son ajout : la phrase le dit.
  await stubChooser(app, plan);
  await block.getByRole('button', { name: 'Ajouter un fichier…' }).click();
  await expect(block.locator('[data-file-name="plan.pdf"]')).toBeVisible();
  const itemId = (await card(page, 'A-1').getAttribute('data-item-id'))!;
  const listed = await api<{ files: { absolutePath: string }[] }>(page, 'cardfile.list', { itemId });
  writeFileSync(listed.files[0]!.absolutePath, 'contenu modifié sur ce poste, plus long que l’original '.repeat(20));
  await fermerFiche(dialog);
  await card(page, 'A-1').locator('.kanban-card-open').click();
  await expect(page.getByRole('dialog').getByTestId('files-block')).toContainText('Le fichier a été modifié sur ce poste depuis son ajout.');
  await shot(page, 'd2b-07-fichier-modifie');
  await fermerFiche(page.getByRole('dialog'));

  // Relance complète : pièces et compteur conservés.
  await app.close();
  ({ app, page } = await launch(s));
  await applyHostedDisplay(app);
  await page.getByRole('link', { name: 'Projet pièces' }).or(page.getByRole('button', { name: 'Projet pièces' })).first().click();
  await ongletProjet(page, 'Kanban');
  await expect(filesCounter(page, 'A-1')).toContainText('1 pièce jointe');
  await card(page, 'A-1').locator('.kanban-card-open').click();
  await expect(page.getByRole('dialog').getByTestId('files-block').locator('[data-file-name="plan.pdf"]')).toBeVisible();
  await app.close();
});

test('pièces jointes : la vingt et unième est refusée en français ; carte à deux compteurs ; projet clos : lecture seule', async () => {
  const s = sandbox();
  const { app, page, projectId } = await setup(s, 'Projet vingt et une', 1);
  const items = await api<{ id: string }[]>(page, 'items.list', { projectId });
  const itemId = items[0]!.id;
  for (let i = 1; i <= 20; i++) {
    const p = join(s.root, `piece-${i}.txt`);
    writeFileSync(p, `pièce ${i}`);
    await api(page, 'cardfile.add', { itemId, sourcePath: p });
  }
  await api(page, 'comment.add', { itemId, text: 'Un commentaire' });
  await expect(filesCounter(page, 'A-1')).toContainText('20 pièces jointes');
  await expect(counter(page, 'A-1')).toContainText('1 commentaire');
  await shot(page, 'd2b-08-tableau-deux-compteurs');
  await card(page, 'A-1').locator('.kanban-card-open').click();
  const dialog = page.getByRole('dialog');
  const block = dialog.getByTestId('files-block');
  const extra = join(s.root, 'vingt-et-un.txt');
  writeFileSync(extra, 'de trop');
  await stubChooser(app, extra);
  await block.getByRole('button', { name: 'Ajouter un fichier…' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Un élément porte au plus 20 pièces jointes.');
  await expect(block.getByTestId('files-counter')).toHaveText('20 pièces jointes');
  // Projet clos : les pièces se lisent, aucune commande d'écriture.
  const detail = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId });
  await api(page, 'projects.close', { id: projectId, rev: detail.project.rev, kind: 'approved', comment: 'Projet terminé, bilan établi.' });
  // La raison se lit une fois, en tête de la fiche ; le bloc ne la répète pas.
  await expect(dialog.getByTestId('item-read-only')).toContainText('Consultation seule.');
  await expect(block).not.toContainText('en lecture seule');
  await expect(block.getByRole('button', { name: 'Ajouter un fichier…' })).toHaveCount(0);
  await expect(block.getByRole('button', { name: /^Retirer / })).toHaveCount(0);
  await expect(block.getByRole('button', { name: /^Ouvrir / }).first()).toBeVisible();
  await app.close();
});
