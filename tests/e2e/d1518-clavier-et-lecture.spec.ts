/**
 * D-1518 — suite de D-1314 à D-1316 : une fenêtre longue dont le geste détruit dit ce qui va être perdu, un bouton grisé le temps de son
 * travail garde le clavier, une tâche ajoutée au plan du jour s'annonce, les titres de l'Aide se suivent.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { addDays, formatDateFr } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox } from './app';
import { ouvrirProjet, partie, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

/** Sauts de niveau entre deux titres visibles qui se suivent, tels qu'un lecteur d'écran les annonce (`aria-level` compris). */
const sauts = (page: Page): Promise<string[]> =>
  page.evaluate(`(() => {
    const t = [...document.querySelectorAll('main :is(h1,h2,h3,h4,h5,h6,[role="heading"])')].filter((h) => h.checkVisibility()).map((h) => ({ n: Number(h.getAttribute('aria-level') || h.tagName.slice(1)), t: h.textContent.trim() }));
    return t.filter((h, i) => i > 0 && h.n > t[i - 1].n + 1).map((h) => h.n + ' ' + h.t);
  })()`) as Promise<string[]>;

test('ce qui se perd, ce qui s’ajoute et le clavier après un bouton grisé', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace lecture');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace lecture'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('main h1').first()).toHaveText('Mon travail');
    const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Projet lu', methodKey: 'builtin.simple', fields: {} });
    await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Une tâche', fields: {} });

    // 1. Ajouter une tâche personnelle : aucun message à l'écran, une phrase pour le lecteur d'écran.
    await partie(page, 'Portefeuille');
    await partie(page, 'Ma journée');
    const saisie = page.getByRole('textbox', { name: 'Ajouter une tâche', exact: true });
    const dit = page.locator('.quick-add').getByRole('status').last();
    await saisie.fill('Appeler le loueur');
    await page.keyboard.press('Enter');
    await expect(dit).toHaveText('« Appeler le loueur » ajoutée à votre plan.');
    await expect(saisie).toBeFocused();
    await saisie.fill('Relire le devis demain');
    await page.keyboard.press('Enter');
    await expect(dit).toHaveText(`« Relire le devis » ajoutée à vos tâches, pour le ${formatDateFr(addDays(isoToday(), 1))}.`);

    // 2. Supprimer un projet : la fenêtre dit ce qui part, même quand son texte est long.
    await ouvrirProjet(page, 'Projet lu');
    await ongletProjet(page, 'Fiche projet', { exact: true });
    await page.getByRole('button', { name: 'Supprimer le projet « Projet lu »' }).click();
    const fenetre = page.getByRole('dialog', { name: /Supprimer le projet/ });
    const premiere = (await fenetre.locator('.ptrash-lines li').first().textContent())!.trim();
    await expect(fenetre).toHaveAccessibleDescription(premiere);
    console.log(`[e2e] d1518 : la fenêtre dit « ${premiere} »`);
    await page.keyboard.press('Escape');
    await expect(fenetre).toHaveCount(0);

    // Une fiche a aussi « Supprimer » : elle dit son titre, pas son premier champ.
    await ongletProjet(page, 'Actions', { exact: true });
    await page.getByRole('button', { name: 'Une tâche' }).first().click();
    const tache = page.getByRole('dialog', { name: /Une tâche/ });
    await expect(tache.getByRole('button', { name: 'Supprimer', exact: true })).toBeVisible();
    await expect(tache).toHaveAccessibleDescription('');
    await page.keyboard.press('Escape');
    await expect(tache).toHaveCount(0);

    // 3. Un bouton grisé le temps de son travail : le clavier y revient, Entrée le relance.
    await partie(page, 'Paramètres');
    await rubrique(page, 'Durées de conservation');
    await app.evaluate(({ dialog }) => {
      const w = globalThis as unknown as { demandes: number };
      w.demandes = 0;
      (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => {
        w.demandes += 1;
        await new Promise((r) => setTimeout(r, 300));
        return { canceled: true };
      };
    });
    const fiche = page.getByRole('button', { name: 'Enregistrer la fiche du registre remplie…' });
    await fiche.focus();
    for (const fois of [1, 2]) {
      await page.keyboard.press('Enter');
      await expect(fiche).toBeDisabled();
      await expect(fiche).toBeEnabled();
      await expect(fiche).toBeFocused();
      expect(await app.evaluate(() => (globalThis as unknown as { demandes: number }).demandes)).toBe(fois);
    }
    // La personne est allée ailleurs pendant ce temps : le clavier y reste.
    await page.keyboard.press('Enter');
    await expect(fiche).toBeDisabled();
    await page.keyboard.press('Tab');
    const ailleurs = (await page.evaluate(`document.activeElement.outerHTML`)) as string;
    await expect(fiche).toBeEnabled();
    expect(await page.evaluate(`document.activeElement.outerHTML`)).toBe(ailleurs);

    // Même un instant : le bouton ne reprend pas un clavier que la personne a posé ailleurs, puis nulle part.
    await fiche.focus();
    await page.keyboard.press('Enter');
    await expect(fiche).toBeDisabled();
    await page.evaluate(`(() => { const autre = document.querySelector('main button:not([disabled])'); autre.focus(); autre.blur(); })()`);
    await expect(fiche).toBeEnabled();
    await expect(fiche).not.toBeFocused();

    // 4. Titres de l'Aide : aucun niveau sauté dans « Toutes les fonctions ».
    await page.getByRole('button', { name: 'Aide', exact: true }).click();
    await page.getByRole('tab', { name: 'Toutes les fonctions' }).click();
    await expect(page.getByText('Huit fonctions expliquées')).toBeVisible();
    expect(await sauts(page)).toEqual([]);
  } finally {
    await app.close();
  }
});
