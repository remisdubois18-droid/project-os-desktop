/**
 * T7c — description de carte mise en forme (UC-16 en partie ; D-109, P6) : écrire avec des marques, voir le rendu, une balise écrite
 * s'affiche telle quelle, pastille « Description » sur la carte du tableau, relance, carte A puis carte B sans reste (L6),
 * clavier seul. Aucun essai ne dépend du jour.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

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

async function setup(s: Sandbox, name: string) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Descriptions');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Descriptions'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle(/Méthode du projet : Méthode simple,/)).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === name)!.id;
  for (const n of [1, 2]) await api(page, 'items.create', { projectId, typeKey: 'action', title: `Carte ${n}` });
  await ongletProjet(page, 'Kanban');
  await expect(page.locator('.kanban-card')).toHaveCount(2);
  return { app, page };
}

const card = (page: Page, ref: string) => page.locator(`.kanban-card[data-item-ref="${ref}"]`);
const TEXT = '## Objet\nUn **point net** et *doux*\n\n- première puce\n- seconde puce\n\n1. un\n2. deux\n\n<b>x</b> <script>alert(1)</script> https://exemple.fr';

test('description mise en forme : marques, rendu, balise écrite telle quelle, pastille, relance, carte A puis B', async () => {
  const s = sandbox();
  let { app, page } = await setup(s, 'Projet descriptions');
  await expect(card(page, 'A-1').locator('[data-count="description"]')).toHaveCount(0);
  await card(page, 'A-1').locator('.kanban-card-open').click();
  const dialog = page.getByRole('dialog');
  const area = dialog.locator('#item-f-description');
  await dialog.locator('#item-f-description [contenteditable="true"]').focus(); // ERG-03 (audit du 21/12) : la barre de mise en forme paraît quand on écrit dans la description.
  await expect(dialog.getByRole('toolbar', { name: 'Mise en forme de la description' })).toBeVisible();
  // EDITEUR (D-258) : la fiche s'ouvre sur l'éditeur riche ; la zone de texte de T7c est derrière ce bouton.
  await dialog.getByRole('button', { name: 'Modifier avec les signes de mise en forme' }).click();

  // La barre pose des marques de texte autour de la sélection.
  await area.fill('mot');
  await area.selectText();
  await dialog.getByRole('button', { name: 'Gras', exact: true }).click();
  await expect(area).toHaveValue('**mot**');
  await area.fill(TEXT);

  // Rendu : éléments de texte seulement ; la balise écrite reste du texte ; rien de cliquable.
  const toggle = dialog.getByTestId('rich-preview-toggle');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  const rich = dialog.getByTestId('rich-text');
  await expect(rich.locator('h3')).toHaveText('Objet');
  await expect(rich.locator('strong')).toHaveText('point net');
  await expect(rich.locator('em')).toHaveText('doux');
  await expect(rich.locator('ul > li')).toHaveCount(2);
  await expect(rich.locator('ol > li')).toHaveCount(2);
  await expect(rich).toContainText('<b>x</b> <script>alert(1)</script> https://exemple.fr');
  await expect(rich.locator('b, script, a, img')).toHaveCount(0);
  await shot(page, 't7c-01-rendu');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(area).toHaveValue(TEXT);
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();

  // La pastille suit sans recharger ; la carte B n'en a pas.
  await expect(card(page, 'A-1').locator('[data-count="description"]')).toContainText('Description');
  await expect(card(page, 'A-2').locator('[data-count="description"]')).toHaveCount(0);

  // Colonne étroite : la pastille tient avec les autres repères sans déborder (la ligne passe à la ligne). Largeur relevée, non écrite en dur.
  await api(page, 'comment.add', { itemId: await card(page, 'A-1').getAttribute('data-item-id'), text: 'Un commentaire' });
  await expect(card(page, 'A-1').locator('[data-count="comments"]')).toBeVisible();
  const fit = await card(page, 'A-1').locator('.kanban-card-meta').evaluate((el) => ({ over: el.scrollWidth - el.clientWidth, width: el.getBoundingClientRect().width }));
  expect(fit.over).toBeLessThanOrEqual(0);
  console.log(`[t7c] largeur de la ligne des repères : ${Math.round(fit.width)} px`);

  // Carte B : aucun reste de la carte A (aperçu, texte).
  await card(page, 'A-2').locator('.kanban-card-open').click();
  await expect(dialog.getByTestId('rich-editor-input')).toHaveText('');
  await expect(dialog.getByTestId('rich-text')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(dialog).toBeHidden();

  // Relance : la valeur est le texte exact, marques comprises.
  await app.close();
  ({ app, page } = await launch(s));
  await applyHostedDisplay(app);
  await page.getByRole('link', { name: 'Projet descriptions' }).or(page.getByRole('button', { name: 'Projet descriptions' })).first().click();
  await ongletProjet(page, 'Kanban');
  await expect(card(page, 'A-1').locator('[data-count="description"]')).toContainText('Description');
  await card(page, 'A-1').locator('.kanban-card-open').click();
  await page.getByRole('dialog').locator('#item-f-description [contenteditable="true"]').focus(); // ERG-03 : la barre paraît quand on écrit ; sans cela, le bouton n'est là que pendant le chargement de l'éditeur.
  await page.getByRole('dialog').getByRole('button', { name: 'Modifier avec les signes de mise en forme' }).click();
  await expect(page.getByRole('dialog').locator('#item-f-description')).toHaveValue(TEXT);
  await page.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click();
  await app.close();
});

test('description : barre et bascule au clavier seul', async () => {
  const s = sandbox();
  const { app, page } = await setup(s, 'Projet clavier');
  await card(page, 'A-1').locator('.kanban-card-open').click();
  const dialog = page.getByRole('dialog');
  const area = dialog.locator('#item-f-description');
  await dialog.locator('#item-f-description [contenteditable="true"]').focus(); // ERG-03 (audit du 21/12) : la barre de mise en forme paraît quand on écrit dans la description.
  await dialog.getByRole('button', { name: 'Modifier avec les signes de mise en forme' }).click();
  await area.fill('texte');
  await area.press('Control+a');
  await area.press('Shift+Tab'); // sort de la zone vers le contrôle précédent : la barre est atteignable au Tab
  await dialog.getByRole('button', { name: 'Liste à puces' }).focus();
  await page.keyboard.press('Enter');
  await expect(area).toHaveValue(/^- /);
  await dialog.getByRole('button', { name: 'Voir la mise en forme' }).focus();
  await page.keyboard.press('Enter');
  await expect(dialog.getByTestId('rich-text').locator('ul > li')).toHaveCount(1);
  await expect(dialog.getByRole('button', { name: 'Voir la mise en forme' })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(area).toBeVisible();
  await app.close();
});
