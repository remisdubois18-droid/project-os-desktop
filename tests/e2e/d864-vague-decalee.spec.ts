/**
 * D-864, UXI-16 (UC-11, UC-16), sur le produit construit : une vague change de date, ses lignes restent et se décalent d'un clic ; les dates hors de
 * la vague se voient ; une vague se termine avec des lignes ouvertes après l'avoir su ; les flèches passent d'une case à l'autre.
 */
import { expect, test } from '@playwright/test';
import { addDays } from '../../src/core/domain/dates';
import { simpleMethod } from '../../src/core/methods/builtin';
import { withRecommendedRollout } from '../../src/core/rollout';
import { isoToday, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { tousLesProjets } from './helpers/projets-filtre';
import { api, setupFree } from './helpers/t6-colonnes';

type ItemLite = { id: string; ref: string; rev: number; state: string; fields: Record<string, unknown> };

test('vague décalée : lignes prévenues, décalées, annulées ; dates hors de la vague ; fin de vague ; flèches', async () => {
  test.setTimeout(240_000);
  const { app, page } = await setupFree(sandbox(), 'Point de départ', 0, false, /Méthode simple/, 'action');
  await api(page, 'methods.importDefinition', { definition: { ...withRecommendedRollout(simpleMethod), key: 'test.vagues', name: 'Avec déploiement', version: '1.0.0' } });
  const { id: projectId } = await api<{ id: string }>(page, 'projects.create', { name: 'Nouveaux postes', methodKey: 'test.vagues' });
  const today = isoToday();
  const lire = (id: string) => api<ItemLite>(page, 'items.get', { id });
  const vague = await api<ItemLite>(page, 'items.create', { projectId, typeKey: 'vague_deploiement', title: 'Vague 1', fields: { debut: addDays(today, 1), fin: addDays(today, 14) } });
  const deplacer = async (jours: number) => {
    const { rev } = await lire(vague.id);
    await api(page, 'items.update', { id: vague.id, rev, fields: { debut: addDays(today, 1 + jours), fin: addDays(today, 14 + jours) } });
  };

  await rubrique(page, 'Projets');
  await tousLesProjets(page);
  await page.locator('.project-card', { hasText: 'Nouveaux postes' }).click();
  await ongletProjet(page, 'Déploiement', { exact: true });
  const tab = page.locator('[data-rollout="onglet"]');
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Ajouter plusieurs lignes…' }).click();
  await dialog.getByLabel(/Noms, un par ligne/).fill('Accueil\nAtelier');
  await dialog.getByLabel('Vague').selectOption({ label: 'Vague 1' });
  await dialog.getByRole('button', { name: 'Ajouter 2 lignes' }).click();
  await tab.getByRole('checkbox', { name: 'Choisir les lignes de « Vague 1 »' }).check();
  await tab.getByRole('button', { name: 'Noter une étape…' }).click();
  await dialog.getByRole('radio', { name: 'Sa date prévue' }).check();
  await dialog.getByLabel('Prévue le').fill(addDays(today, 2));
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(tab.locator('[data-outside]')).toHaveCount(0);

  // La vague recule de quatre semaines : les lignes ne bougent pas seules.
  await deplacer(28);
  await expect(page.getByText('2 lignes gardent leurs dates, hors de « Vague 1 ».')).toBeVisible();
  await expect(tab.locator('[data-outside="before"]')).toHaveCount(2);
  await expect(tab.locator('[data-rollout="hors-vague"]')).toHaveText('2 dates hors de la vague');
  await shot(page, 'd864-hors-vague-clair');
  await lisibleClairEtSombre(page, 'Dates hors de la vague');
  await page.getByRole('button', { name: 'Reculer ces dates de 28 jours' }).click();
  await expect(page.getByText('2 lignes : dates prévues reculées de 28 jours.')).toBeVisible();
  await expect(tab.locator('[data-outside]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Annuler', exact: true }).last().click();
  await expect(tab.locator('[data-outside="before"]')).toHaveCount(2);

  // Le même geste depuis la grille, sur les lignes choisies.
  await tab.getByRole('checkbox', { name: 'Choisir les lignes de « Vague 1 »' }).check();
  await tab.getByRole('button', { name: 'Décaler les dates…' }).click();
  await expect(dialog.getByRole('button', { name: 'Décaler' })).toBeDisabled();
  await dialog.getByLabel(/Nombre de jours/).fill('28');
  await shot(page, 'd864-decaler-clair');
  await dialog.getByRole('button', { name: 'Décaler' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(tab.locator('[data-outside]')).toHaveCount(0);

  // UXI-16 : un seul arrêt de tabulation, les flèches passent d'une case à l'autre.
  const cases = tab.locator('td[data-open] button');
  await expect(cases).toHaveCount(8);
  await expect(tab.locator('td[data-open] button:not([tabindex="-1"])')).toHaveCount(1);
  await cases.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(cases.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(cases.nth(5)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(cases.nth(4)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(cases.first()).toBeFocused();
  await expect(tab.locator('td[data-open] button:not([tabindex="-1"])')).toHaveCount(1);

  // Fin de vague avec des lignes ouvertes : su avant, jamais empêché ; son statut se lit ensuite dans la grille.
  await tab.getByRole('button', { name: 'Vague 1', exact: true }).click();
  await page.getByRole('button', { name: 'Terminée', exact: true }).click();
  await expect(page.getByTestId('transition-warning')).toHaveText('2 lignes de cette vague ne sont pas finies.');
  expect((await lire(vague.id)).state).toBe('a_venir');
  await shot(page, 'd864-fin-de-vague-clair');
  await page.getByRole('button', { name: 'Confirmer', exact: true }).click();
  await expect.poll(async () => (await lire(vague.id)).state).toBe('terminee');
  await page.keyboard.press('Escape');
  await expect(tab.locator('[data-rollout="groupe"]')).toContainText('Terminée');
  await app.close();
});
