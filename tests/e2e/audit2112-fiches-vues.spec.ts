/**
 * Audit complet du 21/12/2026, chantier « Fiches et vues », dans l'application assemblée, fenêtre de 1366 × 768 :
 * - NOV-11 : échéance avant le début — message sous le champ, focus sur le champ, pas de second bandeau ;
 * - ERG-14 : création sans responsable ni date — le message le dit et « Compléter » ouvre la fiche ;
 * - RCD-19 : deux projets, deux A-1 — « Mon travail » et la recherche écrivent le code du projet devant la référence ;
 * - ERG-15 : « À faire aujourd'hui » ne liste que les retards et le jour, la suite sous « Plus tard cette semaine » ;
 * - ERG-12 : cinq colonnes au plus pour les risques, choix gardé, gestes de traitement dans la fiche du risque ;
 * - montants du budget à deux décimales.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { enregistrerEtFermer } from './helpers/fiche';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

async function fenetre(app: ElectronApplication, largeur: number, hauteur: number): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow }, [l, h]) => {
      const win = BrowserWindow.getAllWindows().find((x) => x.isVisible()) ?? BrowserWindow.getAllWindows()[0];
      win?.setContentSize(l as number, h as number);
    },
    [largeur, hauteur] as const,
  );
}

const jour = (ecart: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + ecart);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

test('audit du 21/12, fiches et vues : erreur au champ, création, références, jour, risques, montants', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await fenetre(app, 1366, 768);
    await page.getByLabel('Nom de l’Espace de travail').fill('Audit fiches');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Audit fiches'));
    await page.getByLabel('Votre nom').fill('Claire');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Audit fiches');
    const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', code: 'ALP', methodKey: 'builtin.simple' });
    const beta = await api<{ id: string }>(page, 'projects.create', { name: 'Bêta', code: 'BET', methodKey: 'builtin.simple' });
    await api(page, 'items.create', { projectId: beta.id, typeKey: 'action', title: 'Relance du fournisseur', fields: { responsable: 'Claire', echeance: jour(0) } });
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Alpha');
    await ongletProjet(page, 'Tableau de bord', { exact: true });
    const dialog = page.getByRole('dialog');

    // --- NOV-11 : l'erreur de dates sous le champ, une seule fois.
    await page.getByRole('button', { name: '+ Action' }).click();
    await dialog.getByLabel('Titre').fill('Commande du matériel');
    await dialog.getByLabel('Début').fill(jour(5));
    const echeance = dialog.getByLabel('Échéance', { exact: true });
    await echeance.fill(jour(1));
    const erreur = dialog.locator('.field-error', { hasText: 'L’échéance ne peut pas précéder la date de début.' });
    await expect(erreur).toHaveCount(1);
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(echeance).toBeFocused();
    await expect(echeance).toHaveAttribute('aria-invalid', 'true');
    await expect(dialog.getByText('L’échéance ne peut pas précéder la date de début.')).toHaveCount(1);
    await shot(page, 'audit2112-fiches-01-erreur-au-champ');

    // --- ERG-14 : création sans responsable ni date.
    await dialog.getByLabel('Début').fill('');
    await echeance.fill('');
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('« Commande du matériel » créé sans responsable ni date (A-1)')).toBeVisible();
    await shot(page, 'audit2112-fiches-02-creation');
    await page.getByRole('button', { name: 'Compléter', exact: true }).click();
    await expect(page.getByRole('dialog', { name: /Commande du matériel/ })).toBeVisible();
    await echeance.fill(jour(3));
    await enregistrerEtFermer(dialog);
    await expect(dialog).toBeHidden();

    // --- ERG-15 et RCD-19 : « Mon travail » sur les deux projets.
    await rubrique(page, 'Mon travail');
    await page.getByRole('button', { name: 'Tous mes projets' }).click();
    const today = page.locator('.my-work-today-list');
    const later = page.locator('.my-work-later-list');
    await expect(today).toContainText('Relance du fournisseur');
    await expect(today.locator('.ref').first()).toHaveText(/^BET\s·\sA-1$/);
    await expect(today).not.toContainText('Commande du matériel');
    await expect(later).toContainText('Commande du matériel');
    await expect(later.locator('.ref').first()).toHaveText(/^ALP\s·\sA-1$/);
    await shot(page, 'audit2112-fiches-03-mon-travail');

    // --- ERG-12 : colonnes et fiche du risque.
    await api(page, 'items.create', { projectId: alpha.id, typeKey: 'risque', title: 'Retard du fournisseur' });
    await api(page, 'items.create', { projectId: alpha.id, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: 24000.5 } });
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Alpha');
    await ongletProjet(page, 'RAID', { exact: true });
    const risques = page.locator('[data-raid-section="risks"]');
    await expect(risques.locator('.raid-table').first().locator('thead th')).toHaveCount(5);
    await risques.locator('[data-raid="colonnes"] > summary').click();
    await risques.getByRole('checkbox', { name: 'Probabilité', exact: true }).check();
    await expect(risques.locator('.raid-table').first().locator('thead th')).toHaveCount(6);
    await shot(page, 'audit2112-fiches-04-risques');
    await ongletProjet(page, 'Budget', { exact: true });
    // --- Montants : deux décimales partout.
    await expect(page.locator('[data-finance="lignes"]')).toContainText(/24\s000,50\s€/);
    await ongletProjet(page, 'RAID', { exact: true });
    await expect(risques.locator('.raid-table').first().locator('thead th', { hasText: 'Probabilité' })).toBeVisible(); // choix gardé
    await risques.getByRole('button', { name: /Retard du fournisseur/ }).first().click();
    const traitement = dialog.getByTestId('risk-sheet-treatment');
    await expect(traitement.getByRole('button', { name: /^Créer une action de traitement/ })).toBeVisible();
    await expect(traitement.getByRole('button', { name: /le risque s’est réalisé/i })).toBeVisible();
    await shot(page, 'audit2112-fiches-05-fiche-risque');
  } finally {
    await app.close();
  }
});
