/**
 * D-376 (remarques de rémis après l'installation de la 0.9.1, 17/12/2026) — application assemblée :
 * 1) sur un grand écran, le Kanban prend toute la largeur de la zone de contenu (il n'en occupait qu'environ 60 %, la
 *    colonne « Annulée » était coupée à côté d'un vide) ;
 * 2) un clic sur une carte, hors de son titre, lui donne le focus : Alt + → la passe ensuite dans la colonne voisine.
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

test('Kanban : toute la largeur sur un grand écran ; un clic sur la carte lui donne le focus pour Alt + flèches', async () => {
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

    // 2) Clic sur la carte hors du titre (responsable) : focus sur la carte, pas de fiche ouverte.
    // C5 (UI-N04) : la ligne des pastilles n'a plus de cadre à elle (`display: contents`) : clic sur la pastille du responsable.
    await carte.locator('.kanban-card-meta > span:not(.kanban-card-step)').first().click();
    await expect(carte.locator('.kanban-card-open')).toBeFocused();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const colonneDe = () => page.locator('.kanban-col', { has: page.locator('.kanban-card', { hasText: 'Préparer la recette' }) }).getAttribute('aria-label');
    const avant = await colonneDe();
    await page.keyboard.press('Alt+ArrowRight');
    await expect.poll(colonneDe).not.toBe(avant);
  } finally {
    await app.close();
  }
});
