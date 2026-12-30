/**
 * D-1310 — un geste au clavier avec Alt laisse le clavier dans la page. Avant : au relâchement d'Alt, le clavier passait dans la barre de
 * menus ; le texte tapé ensuite était perdu et « Quitter » se trouvait sous la touche Entrée. Joué avec de vraies frappes, seules à passer
 * par le menu de la fenêtre. Alt pressé seul ouvre toujours ce menu.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ajouterDocument } from './helpers/documents';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { fenetreActive, frapper, sansVraiesFrappes } from './helpers/vraies-frappes';

/** Relève les touches que la page reçoit à partir de maintenant. */
const ecouter = (page: Page) =>
  page.evaluate(`(() => {
    if (!window.__frappes) window.addEventListener('keydown', (e) => window.__frappes.push(e.key), true);
    window.__frappes = [];
  })()`);

const recues = (page: Page) => page.evaluate('window.__frappes') as Promise<string[]>;

test('Alt + flèche déplace, puis le clavier reste dans la page ; Alt seul ouvre le menu', async () => {
  const motif = sansVraiesFrappes();
  test.skip(motif !== null, motif ?? '');
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace clavier');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace clavier'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace clavier');
    const plusTard = page.getByRole('button', { name: 'Plus tard' });
    if (await plusTard.count()) await plusTard.first().click();
    const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Projet clavier', methodKey: 'builtin.simple', fields: {} });
    await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Préparer la recette', fields: {} });
    await ouvrirProjet(page, 'Projet clavier');

    // 1. Kanban : la carte change de colonne, la touche suivante arrive à la page.
    await ongletProjet(page, 'Kanban', { exact: true });
    const carte = page.locator('.kanban-card', { hasText: 'Préparer la recette' });
    const colonne = page.locator('.kanban-col', { has: carte });
    const avant = await colonne.getAttribute('aria-label');
    await fenetreActive(app, page);
    await carte.locator('.kanban-card-open').focus();
    await ecouter(page);
    frapper('Alt+Right');
    await expect(colonne).not.toHaveAttribute('aria-label', avant ?? '');
    frapper('Down');
    await expect.poll(() => recues(page), 'Kanban : la flèche suivante doit arriver à la page').toEqual(['Alt', 'ArrowRight', 'ArrowDown']);
    frapper('Escape', 'Escape');

    // 2. Page d'un document : le paragraphe monte, le texte tapé ensuite s'écrit.
    await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
    await ajouterDocument(page, 'Écrire une page');
    const dialog = page.getByRole('dialog', { name: 'Écrire une page' });
    await dialog.getByLabel('Titre de la page').fill('Choix du portail');
    await dialog.getByRole('button', { name: 'Créer la page' }).click();
    const input = page.getByTestId('page-input');
    await expect(input).toBeFocused();
    await page.keyboard.type('Premier');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Second');
    await fenetreActive(app, page);
    frapper('Alt+Up', 's', 'u', 'i', 't', 'e');
    await expect.soft(input.locator('p').first(), 'le texte tapé après Alt + flèche haut doit s’écrire').toHaveText('Secondsuite');

    // 3. Alt pressé seul : le menu de la fenêtre prend le clavier, comme dans toute application Windows. Échap le rend à la page.
    frapper('Escape', 'Escape');
    await fenetreActive(app, page);
    await ecouter(page);
    frapper('Alt', 'Down');
    await expect
      .poll(async () => {
        frapper('Escape');
        return (await recues(page)).includes('Escape');
      }, 'le menu fermé, le clavier revient à la page')
      .toBe(true);
    expect((await recues(page)).filter((k) => k !== 'Escape'), 'Alt seul doit donner le clavier au menu').toEqual(['Alt']);
  } finally {
    await app.close();
  }
});
