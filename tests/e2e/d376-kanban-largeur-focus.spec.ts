/**
 * D-376 (remarques de rémis après l'installation de la 0.9.1, 17/12/2026) — application assemblée :
 * 1) sur un grand écran, le Kanban prend toute la largeur de la zone de contenu (il n'en occupait qu'environ 60 %, la
 *    colonne « Annulée » était coupée à côté d'un vide) ;
 * 2) un clic n'importe où sur la carte ouvre sa fiche (D-514) ; en se fermant, la fiche rend le focus à la carte : Alt + → la passe
 *    ensuite dans la colonne voisine ;
 * 3) le responsable se change depuis la carte, sans ouvrir la fiche (D-514) ;
 * 1 bis) la mention d'un retard, longue depuis D-620, ne fait pas sortir la carte de sa colonne.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet } from './helpers/espaces';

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

test('Kanban : toute la largeur sur un grand écran ; un clic sur la carte ouvre la fiche et lui rend le focus ; responsable changé depuis la carte', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace Kanban');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace Kanban'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
    const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Projet large', methodKey: 'builtin.simple' });
    await api(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Préparer la recette', fields: { responsable: 'Camille Test' } });
    await api(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Relire le plan', fields: { responsable: 'Élodie Petit' } });
    const echeance = new Date(Date.now() - 40 * 86_400_000).toISOString().slice(0, 10);
    await api(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Comparer les devis', fields: { responsable: 'Élodie Petit', echeance } });
    await page.keyboard.press('Escape');
    await ouvrirProjet(page, 'Projet large');
    await ongletProjet(page, 'Kanban', { exact: true });
    const carte = page.locator('.kanban-card', { hasText: 'Préparer la recette' });
    await expect(carte).toBeVisible();

    // 1) Grand écran : la page du Kanban n'est plus bornée à 1 400 px.
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0]!;
      w.unmaximize();
      w.setContentSize(2400, 900);
    });
    await expect
      .poll(() =>
        page.evaluate(`(() => {
          const main = document.querySelector('main.content');
          const pageEl = main && main.querySelector('.page');
          const board = document.querySelector('.kanban');
          if (!main || !pageEl || !board) return 0;
          const s = getComputedStyle(pageEl);
          const utile = main.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
          return Math.round((board.getBoundingClientRect().width / utile) * 100);
        })()`),
      )
      .toBeGreaterThanOrEqual(97);

    // 1 bis) Colonnes étroites et retard écrit en toutes lettres : aucune carte ne dépasse sa colonne.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1000, 700));
    await expect(page.locator('.kanban-card-due.is-late')).toContainText('jours de travail de retard');
    await expect
      .poll(() =>
        page.evaluate(`document.documentElement.clientWidth <= 1000 && [...document.querySelectorAll('.kanban-card')].every((c) =>
          c.getBoundingClientRect().right <= c.closest('.kanban-col').getBoundingClientRect().right && c.scrollWidth <= c.clientWidth + 1)`),
      )
      .toBe(true);

    // 3) Responsable : la liste s'ouvre sur la carte, la fiche reste fermée.
    await carte.getByTestId('kanban-card-person').click();
    await page.getByRole('menuitem', { name: 'Sans responsable' }).click();
    await expect(carte.getByRole('button', { name: /^Choisir le responsable/ })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // 2) Clic sur la carte hors du titre : la fiche s'ouvre, puis rend le focus à la carte.
    await carte.click({ position: { x: 60, y: 6 } });
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(carte.locator('.kanban-card-open')).toBeFocused();
    const colonneDe = () => page.locator('.kanban-col', { has: page.locator('.kanban-card', { hasText: 'Préparer la recette' }) }).getAttribute('aria-label');
    const avant = await colonneDe();
    await page.keyboard.press('Alt+ArrowRight');
    await expect.poll(colonneDe).not.toBe(avant);

    // 4) Étiquettes depuis la fiche : Entrée crée l'étiquette (la fenêtre est hors du formulaire de la fiche).
    await carte.click({ position: { x: 60, y: 6 } });
    await page.getByTestId('item-labels').getByRole('button', { name: /^Ajouter/ }).click();
    await page.locator('#kanban-label-new-name').fill('Urgent');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('item-labels')).toContainText('Urgent');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // 5) Filtre sur une personne, puis carte retirée à cette personne : elle quitte l'écran, le focus va à « Filtrer ».
    await carte.getByTestId('kanban-card-person').click();
    await page.getByRole('menuitem', { name: 'Camille Test' }).click();
    await page.getByRole('group', { name: 'Voir les cartes de' }).getByRole('button', { name: /Camille Test/ }).click();
    await carte.getByTestId('kanban-card-person').click();
    await page.getByRole('menuitem', { name: 'Sans responsable' }).click();
    await expect(carte).toHaveCount(0);
    await expect(page.locator('.kanban-filter-open')).toBeFocused();
  } finally {
    await app.close();
  }
});
