/**
 * W4-3 (vague 4 de l’audit avant diffusion, D-222) — fenêtres, focus et notifications, par l’écran, dans l’application réelle.
 *  1. « Nouveau projet » ouvert d’emblée à l’étape « informations » (méthode déjà choisie, depuis « Méthodes ») : le champ « Nom du
 *     projet » a le focus à l’ouverture, Échap referme et le focus revient au bouton qui a ouvert la fenêtre (D-1 de W3-4).
 *  2. « Mise à jour de l’espace » (écran qui ne passe pas par la fenêtre commune, D-4 de W3-4) : ouverte au clavier depuis l’espace
 *     récent, annulée au clavier ; le focus revient au bouton de l’espace récent (et non à la page).
 * Dit : ni Windows ni une personne devant l’écran.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ensureTestVault, launch, sandbox } from './app';

async function creerEspace(page: Page, dossier: string, nom: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(dossier);
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}

test('« Nouveau projet » depuis une méthode : le champ du nom a le focus, Échap rend le focus au bouton « Utiliser »', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await creerEspace(page, join(s.workspaces, 'Fenêtres'), 'Fenêtres');
    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Méthodes', exact: true }).click();
    const utiliser = page.locator('[data-gallery-focus^="use:"]').first();
    await utiliser.focus();
    const jeton = await utiliser.getAttribute('data-gallery-focus');
    await page.keyboard.press('Enter');
    const fenetre = page.getByRole('dialog');
    await expect(fenetre.getByLabel('Nom du projet')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(fenetre).toBeHidden();
    await expect(page.locator(`[data-gallery-focus="${jeton}"]`)).toBeFocused();
  } finally {
    await app.close();
  }
});

test('« Mise à jour de l’espace » : le focus entre dans la fenêtre, puis revient au bouton de l’espace récent quand elle est annulée', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const dir = join(s.workspaces, 'Ancien espace');
  let { app, page } = await launch(s);
  await creerEspace(page, dir, 'Ancien espace');
  await ensureTestVault(page);
  await app.close();
  // Espace « d’une version antérieure » : même décor que opening-progress.spec.ts (migration livrée retirée, nombreux petits fichiers).
  const db = new DatabaseSync(join(dir, 'workspace.sqlite'));
  db.exec(`DROP TABLE portfolio_capacities; DELETE FROM _migrations WHERE id = 'portfolio.0001_capacities';`);
  db.close();
  const pieces = join(dir, 'files', 'pieces');
  mkdirSync(pieces, { recursive: true });
  const contenu = Buffer.alloc(1024, 'x');
  for (let i = 0; i < 30_000; i++) writeFileSync(join(pieces, `piece-${i}.txt`), contenu);

  ({ app, page } = await launch(s));
  try {
    await ensureTestVault(page);
    const recent = page.locator('.recent-open', { hasText: 'Ancien espace' });
    await recent.focus();
    await page.keyboard.press('Enter');
    const fenetre = page.getByRole('dialog', { name: 'Mise à jour de l’espace' });
    await expect(fenetre).toBeVisible();
    // Le focus est dans la fenêtre, et rien ne la couvre : la commande « Annuler l’ouverture » reçoit le clic d’une personne.
    const annuler = fenetre.getByRole('button', { name: 'Annuler l’ouverture' });
    await expect(annuler).toBeVisible();
    const dessus = await annuler.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const g = globalThis as unknown as { document: { elementFromPoint(x: number, y: number): { closest(s: string): unknown } | null } };
      return g.document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('button') === el;
    });
    expect(dessus, 'rien ne couvre « Annuler l’ouverture »').toBe(true);
    await annuler.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-opening]')).toHaveCount(0);
    await expect(recent).toBeFocused();
  } finally {
    await app.close();
  }
});
