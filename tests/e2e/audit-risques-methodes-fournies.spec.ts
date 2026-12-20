/**
 * Audit du 2026-12-11, FUN-01 et FUN-04, dans l'application assemblée : un projet neuf de la Méthode simple et un de la
 * Méthode par phases ont des risques dans l'onglet « RAID » (liste et cotation par les échelles d'exemple) ; le projet « par phases »
 * propose les champs de cadrage qui remplissent la note de cadrage.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet as ouvrirNouveauProjet } from './helpers/espaces';

async function nouveauProjet(page: Page, methode: RegExp, nom: string): Promise<void> {
  await ouvrirNouveauProjet(page);
  await page.getByRole('radio', { name: methode }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(nom);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: new RegExp(nom) })).toBeVisible();
}

async function coterUnRisque(page: Page, titre: string): Promise<void> {
  await ongletProjet(page, 'Risques et points ouverts', { exact: true });
  const registre = page.locator('[data-raid-section="risks"]');
  await expect(registre).toContainText('Aucun risque dans cette sélection');
  const dialog = page.getByRole('dialog');
  await page.locator('.create-group').getByRole('button', { name: /^\+ Risque/ }).click();
  await dialog.getByLabel('Titre').fill(titre);
  await dialog.getByLabel('Probabilité').selectOption({ label: 'Probable' });
  await dialog.getByLabel('Impact', { exact: true }).selectOption({ label: 'Fort' });
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  // D3 : liste courte (titre, niveau…) ; la cotation (3 × 3 = 9) est dans le tableau replié dessous.
  const ligne = registre.locator('[data-raid="liste-risques"] tbody tr').first();
  await expect(ligne).toContainText(titre);
  await expect(ligne).toContainText('Élevé');
  await expect(registre.locator('[data-raid="detail-risques"] tbody tr').first()).toContainText('9');
}

test('méthodes fournies : risques dans l’onglet RAID des deux méthodes, champs de cadrage dans la Méthode par phases', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Audit');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Audit'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

    await nouveauProjet(page, /Méthode simple/, 'Projet simple');
    await coterUnRisque(page, 'Retard du prestataire');

    await rubrique(page, 'Projets');
    await nouveauProjet(page, /Méthode par phases/, 'Projet par phases');
    await coterUnRisque(page, 'Départ d’un expert');

    // FUN-04 : les champs de cadrage existent sur le projet (ils alimentent la note de cadrage).
    const champs = await page.evaluate(async () => {
      const b = (globalThis as unknown as { projectOs: { invoke(m: string, p: unknown): Promise<{ ok: boolean; data: unknown }> } }).projectOs;
      const projets = (await b.invoke('projects.list', {})).data as { id: string; name: string; methodKey: string; methodVersion: string }[];
      const p = projets.find((x) => x.name === 'Projet par phases')!;
      const m = (await b.invoke('methods.get', { key: p.methodKey, version: p.methodVersion })).data as { definition: { projectFields: { key: string }[] } };
      return m.definition.projectFields.map((f) => f.key);
    });
    for (const k of ['contexte', 'besoin', 'objectifs', 'perimetre', 'exclusions', 'parties_prenantes', 'contraintes', 'hypotheses', 'jalons', 'moyens', 'organisation', 'decisions_attendues', 'criteres_reussite'])
      expect(champs).toContain(k);
  } finally {
    await app.close();
  }
});
