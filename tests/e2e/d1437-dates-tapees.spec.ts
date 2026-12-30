/** D-1437 — une date tapée au clavier : l'année s'arrête à quatre chiffres, et une date commencée par l'année est comprise partout. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

test('une date commencée par l’année est enregistrée telle quelle, et une année n’a que quatre chiffres', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace dates');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace dates'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace dates');
    const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Projet dates', methodKey: 'builtin.simple', fields: {} });
    const action = await appelPont<{ id: string }>(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Préparer la recette', fields: {} });
    const echeance = async () => (await appelPont<{ fields: Record<string, unknown> }>(page, 'items.get', { id: action.id })).fields.echeance ?? null;
    await ouvrirProjet(page, 'Projet dates');
    await ongletProjet(page, 'Kanban', { exact: true });
    await page.locator('.kanban-card', { hasText: 'Préparer la recette' }).locator('.kanban-card-open').click();
    const champ = page.getByRole('dialog').getByLabel('Échéance', { exact: false }).and(page.locator('input[type="date"]')).first();

    /** Tab passe d'abord par le bouton du calendrier. */
    const quitter = async () => {
      for (let i = 0; i < 4 && (await page.evaluate(`document.activeElement?.type === 'date'`)); i += 1) await page.keyboard.press('Tab');
      await expect(champ).not.toBeFocused();
    };

    // 1. Commencée par l'année, à la souris puis au clavier : la bonne date, dans le champ et dans l'Espace de travail.
    await champ.click({ position: { x: 14, y: 12 } });
    await expect(champ).toHaveAttribute('max', '9999-12-31');
    await page.keyboard.type('2026-12-15');
    await expect(champ).toHaveValue('2026-12-15');
    // La fiche enregistre un champ quand on le quitte (D-478).
    await quitter();
    await expect.poll(echeance).toBe('2026-12-15');

    // 2. Dans l'ordre du champ : la saisie est celle d'avant. 11/11 se lit de même, que le poste écrive d'abord le jour ou le mois.
    await champ.click({ position: { x: 14, y: 12 } });
    await page.keyboard.type('11112027');
    await expect(champ).toHaveValue('2027-11-11');
    // Un cinquième chiffre recommence l'année au lieu de la rallonger.
    await page.keyboard.type('2028');
    await expect(champ).toHaveValue('2028-11-11');
    await quitter();
    await expect.poll(echeance).toBe('2028-11-11');
  } finally {
    await app.close();
  }
});
