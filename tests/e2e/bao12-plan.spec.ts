/**
 * BAO-12, étape 3 — plan de communication dans l'application assemblée : une ligne créée depuis l'écran du plan (destinataire
 * et communication du projet proposés), présente dans les rappels existants (« Échéances proches », « En retard »), le lien vers
 * l'onglet « Communications », et une communication renommée puis archivée signalée, jamais devinée.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { NOMS, methodeEssai } from '../fixtures/bao12/methode';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet, rubriqueProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

test('plan de communication : ligne créée, rappels, lien vers les communications, communication introuvable', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Plan');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Plan'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Plan');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  const dialog = page.getByRole('dialog');

  await api(page, 'methods.importDefinition', { definition: methodeEssai() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte', methodKey: 'test.parties', fields: {} });
  const claire = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'partie_prenante', title: NOMS.claire, fields: { personne: NOMS.claire } });
  const com = await api<{ id: string; rev: number; subject: string; body: string }>(page, 'communications.create', {
    projectId: project.id,
    title: 'Point d’avancement mensuel',
    subject: 'Avancement du projet',
    body: 'Bonjour,\nVoici le point du mois.',
  });
  // Une ligne déjà en retard, posée par l'API (élément ordinaire).
  await api(page, 'items.create', { projectId: project.id, typeKey: 'communication_prevue', title: 'Lettre de lancement', fields: { destinataire: claire.id, echeance: addDays(isoToday(), -1) } });

  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Refonte');
  // Audit US-020 : le plan est en tête de l'onglet « Communications » ; « Parties prenantes » y renvoie.
  await ongletProjet(page, 'Parties prenantes', { exact: true });
  await expect(page.getByRole('tab', { name: 'Plan de communication', exact: true })).toHaveCount(0);
  await page.locator('[data-stk="plan-ailleurs"]').getByRole('button', { name: 'Ouvrir les communications' }).click();
  await expect(rubriqueProjet(page, 'Communications', { exact: true })).toHaveAttribute('aria-current', 'page');
  const plan = page.locator('[data-comm-plan="plan"]');
  await expect(plan.locator('[data-comm-plan="plan-avis"]')).toContainText('L’application n’envoie rien');
  await expect(plan.locator('tr[data-item-ref="CP-1"]')).toHaveAttribute('data-late', 'true');
  await expect(plan.locator('tr[data-item-ref="CP-1"]')).toContainText('en retard');
  await expect(plan.locator('[data-comm-plan="plan-retards"]')).toHaveText('En retard : 1.');

  // 1. Nouvelle ligne : destinataire parmi les parties prenantes, communication parmi celles du projet, titre proposé.
  await plan.getByRole('button', { name: 'Nouvel élément : Communication prévue' }).click();
  await dialog.getByLabel('Destinataire').selectOption({ label: `${NOMS.claire} (PP-1)` });
  await dialog.getByLabel('Communication', { exact: true }).selectOption({ label: 'Point d’avancement mensuel' });
  await expect(dialog.getByLabel('Objet de la communication')).toHaveValue('Point d’avancement mensuel');
  await dialog.getByLabel('Échéance').fill(isoToday());
  await dialog.getByRole('button', { name: 'Continuer' }).click();
  await expect(dialog.getByLabel('Objet de la communication')).toHaveValue('Point d’avancement mensuel');
  await expect(dialog.getByLabel('Communication', { exact: true })).toHaveValue('Point d’avancement mensuel');
  await expect(dialog.getByLabel('Échéance')).toHaveValue(isoToday());
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  const ligne = plan.locator('tr[data-item-ref="CP-2"]');
  await expect(ligne.locator('td[data-audience="found"]')).toContainText(NOMS.claire);
  await expect(ligne.locator('[data-communication="found"]')).toContainText('Point d’avancement mensuel');
  await expect(ligne).toHaveAttribute('data-late', 'false');
  await shot(page, 'bao12-e3-plan');

  // 2. Rappels existants : la ligne du jour dans « Échéances proches », la ligne dépassée dans « En retard ».
  const bouton = page.getByTestId('reminders-button');
  await expect(bouton).toHaveAccessibleName('Rappels du jour : 2', { timeout: 15_000 });
  await bouton.click();
  const panneau = page.getByTestId('reminders-panel');
  await expect(panneau.locator('[data-group="soon"]')).toContainText('Point d’avancement mensuel');
  await expect(panneau.locator('[data-group="soon"]')).toContainText('aujourd’hui');
  await expect(panneau.locator('[data-group="overdue"]')).toContainText('Lettre de lancement');
  await shot(page, 'bao12-e3-rappels');
  await page.keyboard.press('Escape');

  // 3. « Ouvrir » sélectionne la communication de la ligne dans « Vos communications », au même endroit.
  await ligne.getByRole('button', { name: 'Ouvrir la communication « Point d’avancement mensuel »' }).click();
  await expect(page.locator('[data-comm="liste"] .comm-item[aria-current="true"]')).toHaveText('Point d’avancement mensuel');

  // 4. Communication renommée : signalée « introuvable », jamais devinée ; archivée : dite « archivée ».
  const renamed = await api<{ rev: number }>(page, 'communications.update', { projectId: project.id, id: com.id, title: 'Bilan mensuel', subject: com.subject, body: com.body, rev: com.rev });
  await expect(ligne.locator('[data-communication="missing"]')).toContainText('communication introuvable');
  await expect(ligne.getByRole('button', { name: /Ouvrir la communication/ })).toHaveCount(0);
  await api(page, 'communications.update', { projectId: project.id, id: com.id, title: 'Point d’avancement mensuel', subject: com.subject, body: com.body, rev: renamed.rev });
  await api(page, 'communications.archive', { projectId: project.id, id: com.id, archived: true });
  await expect(ligne.locator('[data-communication="archived"]')).toContainText('communication archivée');

  // 5. Marquée comme faite : la ligne sort des rappels.
  await ligne.getByRole('button', { name: /ouvrir la fiche/ }).first().click();
  await dialog.getByRole('button', { name: 'Marquer comme faite' }).click();
  await expect(dialog.locator('[data-state="faite"]')).toBeVisible();
  await dialog.getByRole('button', { name: /Annuler|Fermer/ }).first().click();
  await expect(bouton).toHaveAccessibleName('Rappels du jour : 1', { timeout: 15_000 });
  await app.close();
});
