/**
 * D-870 à D-873 (audit du 2026-12-29), dans l'application assemblée : la recette du Cycle en V relie une exigence à son essai ; la Méthode
 * par phases a la même matrice ; « Équipes d'équipes agiles » distingue ses deux rubriques de dépendances et montre un retard ; la remise
 * du matériel et la réception d'un lot se font depuis « Suivi des livrables ».
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import type { Item } from '../../src/core/contracts/entities';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { api } from '../fixtures/sondages/e2e';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

test('recette, retards, dépendances et suivi des livrables des méthodes fournies', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Methodes');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Methodes'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Methodes');

    const projet = async (key: string, name: string, version?: string): Promise<string> => {
      const definition = METHOD_LIBRARY.filter((e) => e.definition.key === key && (!version || e.definition.version === version)).at(-1)?.definition;
      if (definition) await api(page, 'methods.importDefinition', { definition });
      return (await api<{ id: string }>(page, 'projects.create', { name, methodKey: key, fields: {} })).id;
    };
    const cree = (projectId: string, typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<Item>(page, 'items.create', { projectId, typeKey, title, fields });
    const va = async (id: string, to: string) => api<Item>(page, 'items.transition', { id, rev: (await api<Item>(page, 'items.get', { id })).rev, to, comment: 'essai' });
    const ouvre = async (name: string) => {
      await rubrique(page, 'Projets');
      await ouvrirProjet(page, name);
    };

    // 1. Cycle en V 2.6.0, sans campagnes (la 2.7.0 en a, D-1232) : la page vide ne parle pas de campagnes ; l'exigence et son essai sont dans la matrice.
    const v = await projet('pret.cycle_v', 'Portail en V', '2.6.0');
    await ouvre('Portail en V');
    await ongletProjet(page, 'Recette', { exact: true });
    const recette = page.locator('[data-quality="onglet"]');
    await expect(recette).toBeVisible();
    await expect(recette.locator('[data-quality="vide"]')).toBeVisible();
    await expect(recette.locator('[data-quality="vide"]')).not.toContainText(/campagne/i);
    await expect(recette.locator('[data-method-update="quality"]')).toContainText('La version 2.7.0 de la méthode ajoute ici : les campagnes.');
    await shot(page, 'd870-cycle-v-depart');
    const exigence = await cree(v, 'exigence', 'Répondre en deux secondes');
    const essai = await cree(v, 'cas_test', 'Mesurer le temps de réponse', { exigence: exigence.id, niveau: 'validation' });
    const matrice = page.locator('[data-quality="matrice"]');
    await expect(matrice.locator(`[data-requirement="${exigence.ref}"][data-test="${essai.ref}"]`)).toBeVisible();
    await expect(page.locator('[data-quality="vide"]')).toHaveCount(0);
    await shot(page, 'd870-cycle-v-matrice');

    // 2. Méthode par phases : « + Campagne de recette » est le bouton principal, « Exigence » vient dans « Autre élément… » (D-1289) ; la matrice paraît ensuite.
    await projet('builtin.phases', 'Site par phases');
    await ouvre('Site par phases');
    await ongletProjet(page, 'Recette', { exact: true });
    await expect(page.locator('[data-quality="vide"]')).toContainText('Aucune campagne, anomalie ouverte ni réserve');
    await shot(page, 'd870-phases-vide');
    await expect(page.getByRole('button', { name: '+ Campagne de recette', exact: true })).toBeVisible();
    await page.getByTestId('create-other').click();
    await page.getByRole('menuitem', { name: 'Exigence', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Énoncé').fill('Fonctionner sans réseau');
    await dialog.getByRole('button', { name: 'Créer', exact: true }).click();
    await expect(matrice).toContainText('Fonctionner sans réseau');
    await shot(page, 'd870-phases-matrice');

    // 3. Équipes d'équipes agiles : deux noms distincts, et le retard au tableau de bord.
    const safe = await projet('pret.safe', 'Trois équipes');
    const typeAction = METHOD_LIBRARY.filter((e) => e.definition.key === 'pret.safe').at(-1)!.definition.objectTypes.find((t) => t.traits.includes('action') && t.roles?.due)!;
    await cree(safe, typeAction.key, 'Livraison oubliée', { [typeAction.roles!.due!]: '2020-01-06' });
    await ouvre('Trois équipes');
    await expect(page.getByRole('heading', { name: /En retard/ }).first()).toBeVisible();
    await expect(page.getByRole('main')).toContainText('Livraison oubliée');
    await shot(page, 'd870-safe-tableau');
    await ongletProjet(page, 'Dépendances entre équipes', { exact: true });
    await shot(page, 'd870-safe-dependances');

    // 4. Achat : une demande retenue se remet, puis se valide.
    const achat = await projet('pret.achat_materiel', 'Écrans');
    const demande = await cree(achat, 'demande_materiel', 'Deux écrans', { demandeur: 'Camille Martin' });
    await va(demande.id, 'retenue');
    await ouvre('Écrans');
    await ongletProjet(page, 'Suivi des livrables', { exact: true });
    await expect(page.locator('[data-deliverables="non-regle"]')).toHaveCount(0);
    await shot(page, 'd870-achat-livrables');
    await page.getByRole('button', { name: /^Remettre/ }).first().click();
    await expect.poll(async () => (await api<Item>(page, 'items.get', { id: demande.id })).state).toBe('remise');
    await shot(page, 'd870-achat-remis');

    await page.getByRole('button', { name: /^Valider/ }).first().click();
    const accord = page.getByRole('dialog').getByRole('button', { name: /^Valider/ });
    if (await accord.isVisible().catch(() => false)) await accord.click();
    await expect.poll(async () => (await api<Item>(page, 'items.get', { id: demande.id })).state).toBe('servie');

    // 5. Projet resté dans la 1.0.0, dans un Espace de travail qui n'a pas reçu la 1.1.0 : l'écran dit qu'elle existe et où la prendre.
    await api(page, 'methods.importDefinition', { definition: METHOD_LIBRARY.find((e) => e.definition.key === 'pret.cycle_v' && e.definition.version === '2.5.0')!.definition });
    await api(page, 'projects.create', { name: 'Ancien V', methodKey: 'pret.cycle_v', methodVersion: '2.5.0', fields: {} });
    await ouvre('Ancien V');
    await ongletProjet(page, 'Recette', { exact: true });
    await expect(page.locator('[data-method-update="quality"]')).toContainText('La version 2.6.0 de la méthode ajoute ici : la matrice de traçabilité, les anomalies.');

    // 6. Travaux : un lot fini attend sa réception.
    const travaux = await projet('pret.travaux', 'Accueil rénové');
    const lot = await cree(travaux, 'lot_travaux', 'Électricité', { receptionne_par: 'Camille Martin', a_verifier: 'Prises testées', entreprise: (await cree(travaux, 'fournisseur', 'Lumière et Cie')).id });
    for (const to of ['attribue', 'en_travaux', 'fini']) await va(lot.id, to);
    await ouvre('Accueil rénové');
    await ongletProjet(page, 'Suivi des livrables', { exact: true });
    await expect(page.getByRole('main')).toContainText('Camille Martin');
    await shot(page, 'd870-travaux-livrables');
  } finally {
    await app.close();
  }
});
