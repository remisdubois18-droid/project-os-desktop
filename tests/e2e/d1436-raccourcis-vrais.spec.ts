/**
 * D-1436 — les raccourcis de l'application joués avec de vraies frappes, qui passent par le système puis par le menu de la fenêtre. Un
 * raccourci pris par Windows, par ce menu ou par un autre logiciel se voit ici, et nulle part ailleurs : `page.keyboard` entre directement
 * dans la page. À jouer sous Windows à chaque nouveau moteur Electron ; sous Linux avec xdotool.
 */
import { expect, test, type Locator } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { fenetreActive, frapper, sansVraiesFrappes } from './helpers/vraies-frappes';

test('une douzaine de raccourcis arrivent à l’application et y font leur travail', async () => {
  const motif = sansVraiesFrappes();
  test.skip(motif !== null, motif ?? '');
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const partie = page.locator('.space-tab[aria-current="true"]');
  const fenetre = page.getByRole('dialog');
  /** Joue les touches, puis attend leur effet ; Échap, vraie frappe elle aussi, referme ce qui s'est ouvert. */
  const ouvre = async (touches: string, attendu: Locator) => {
    frapper(touches);
    await expect(attendu, touches).toBeVisible();
    frapper('Escape');
    await expect(attendu, `Échap après ${touches}`).toHaveCount(0);
  };
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace raccourcis');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace raccourcis'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace raccourcis');
    const plusTard = page.getByRole('button', { name: 'Plus tard' });
    if (await plusTard.count()) await plusTard.first().click();
    const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Projet raccourcis', methodKey: 'builtin.simple', fields: {} });
    await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Préparer la recette', fields: {} });

    // 1. Partout : les cinq parties, la recherche, la création, la liste des raccourcis.
    await rubrique(page, 'Projets');
    await fenetreActive(app, page);
    await ouvre('Control+k', fenetre.getByRole('combobox').first());
    await ouvre('Control+n', page.getByRole('dialog', { name: /Nouveau projet/ }));
    await ouvre('Control+Divide', page.getByRole('dialog', { name: 'Raccourcis clavier' }));
    for (const [touches, nom] of [['Control+5', 'Paramètres'], ['Control+4', 'Studio'], ['Control+1', 'Ma journée'], ['Control+2', 'Portefeuille']] as const) {
      frapper(touches);
      await expect(partie, touches).toHaveText(nom);
    }

    // 2. Dans un projet : ses volets, le Kanban déplacé puis annulé, le dernier message, l'enregistrement.
    await ouvrirProjet(page, 'Projet raccourcis');
    await fenetreActive(app, page);
    frapper('Control+Shift+3');
    await expect(page.locator('.project-spaces-list > li > button').nth(2), 'Ctrl + Maj + 3').toHaveAttribute('aria-expanded', 'true');
    frapper('Control+2');
    await expect(partie, 'Ctrl + 2').toHaveText('Portefeuille');
    frapper('Control+3');
    await expect(partie, 'Ctrl + 3').toHaveText('Projet');
    await ongletProjet(page, 'Kanban', { exact: true });
    const carte = page.locator('.kanban-card', { hasText: 'Préparer la recette' });
    const colonne = page.locator('.kanban-col', { has: carte });
    const depart = (await colonne.getAttribute('aria-label')) ?? '';
    await carte.locator('.kanban-card-open').focus();
    frapper('Alt+Right');
    await expect(colonne, 'Alt + flèche droite').not.toHaveAttribute('aria-label', depart);
    frapper('F8');
    await expect.poll(() => page.evaluate(`!!document.activeElement.closest('.toast, [data-toast], .toasts')`), 'F8 mène au dernier message').toBe(true);
    frapper('Control+z');
    await expect(colonne, 'Ctrl + Z').toHaveAttribute('aria-label', depart);
    await ongletProjet(page, 'Fiche projet', { exact: true });
    await page.locator('#ps-desc').fill('Refaire l’intranet');
    frapper('Control+s');
    await expect(page.getByTestId('sheet-save-state'), 'Ctrl + S').toHaveText(/^Enregistré à \d{1,2} h \d{2}$/);

    // 3. Touches que tient le menu de la fenêtre : taille réelle et plein écran. Sans gestionnaire de fenêtres (Linux), pas de plein écran.
    const agrandi = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.getZoomLevel());
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.setZoomLevel(1));
    frapper('Control+0');
    await expect.poll(agrandi, 'Ctrl + 0').toBe(0);
    if (process.platform === 'win32') {
      const plein = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.isFullScreen());
      frapper('F11');
      await expect.poll(plein, 'F11').toBe(true);
      frapper('F11');
      await expect.poll(plein, 'F11, de nouveau').toBe(false);
    }

    // 4. Touches demandées au système : la petite fenêtre d'ajout s'ouvre, même quand Project OS n'est pas devant.
    const petite = () =>
      app.evaluate(({ BrowserWindow, globalShortcut }, touches) => {
        const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('quick-add.html'));
        // Dit, en cas d'échec, où la frappe s'est perdue : touches prises par un autre, frappe jamais reçue, ou fenêtre créée mais pas montrée.
        return { touchesTenues: globalShortcut.isRegistered(touches), fenetre: w ? (w.isVisible() ? 'montrée' : 'cachée') : 'absente' };
      }, 'Ctrl+Alt+T');
    await expect.poll(petite, 'avant Ctrl + Alt + T').toEqual({ touchesTenues: true, fenetre: 'absente' });
    frapper('Control+Alt+t');
    await expect.poll(petite, 'Ctrl + Alt + T').toEqual({ touchesTenues: true, fenetre: 'montrée' });
  } finally {
    await app.close();
  }
});
