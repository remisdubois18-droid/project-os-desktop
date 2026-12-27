/**
 * Mandat D-288, tranche x-t-essais (CH-379), situation 03 sur l'application construite — demande refusée puis reprise, dans la mesure
 * de ce qui existe sans Q11 (méthode fournie « par phases »). Données fictives.
 *
 * Gestes de Claire : référence initiale ; demande C-1 sur le livrable « Paiement en ligne » (élément concerné), rejetée avec son motif ;
 * l'onglet « Références » ne montre aucun écart ; reprise : demande C-2 ; panne : « Approuver » refusé tant qu'aucun impact n'est
 * décrit (rien d'écrit) ; impact décrit, approbation ; échéance du livrable reportée ; l'onglet « Références » montre l'écart du
 * livrable, l'historique garde le motif du refus et l'accord ; les deux demandes nomment le livrable concerné.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { enregistrerEtFermer, fermerFiche } from './helpers/fiche';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('S03 : demande rejetée avec son motif, sans écart ; reprise approuvée ; écart du livrable et motifs retrouvés', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Portail');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Portail'));
    await page.getByLabel('Votre nom').fill('Claire Petit');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Portail');
    // Préparation (données fictives) : projet et livrable.
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Portail des usagers', methodKey: 'builtin.phases' });
    await api(page, 'items.create', { projectId: project.id, typeKey: 'livrable', title: 'Paiement en ligne', fields: { echeance: '2027-04-15' } });
    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Projets');
    await ouvrirProjet(page, 'Portail des usagers');
    const dialog = page.getByRole('dialog');

    // Référence initiale.
    await ongletProjet(page, 'Références du planning');
    await page.getByRole('button', { name: 'Créer une référence…' }).click();
    await dialog.getByRole('button', { name: 'Enregistrer la référence' }).click();
    await expect(dialog).toBeHidden();

    // Demande C-1, puis élément concerné.
    const createChange = async (title: string) => {
      await ongletProjet(page, 'Changements', { exact: true });
      await page.getByRole('button', { name: '+ Demande de changement' }).click();
      await dialog.getByLabel('Titre').fill(title);
      await dialog.getByLabel('Justification').fill('Demande du service des finances');
      await dialog.getByRole('button', { name: 'Créer' }).click();
      await expect(dialog).toBeHidden();
    };
    const linkLivrable = async (ref: string) => {
      await ongletProjet(page, 'Suivi des changements', { exact: true });
      const row = page.locator(`tr[data-change-ref="${ref}"]`);
      await row.getByLabel(`Élément concerné par ${ref}`).selectOption({ label: 'L-1 — Paiement en ligne' });
      await row.getByRole('button', { name: `Lier à ${ref}` }).click();
      await expect(row.locator('[data-affected="L-1"]')).toBeVisible();
    };
    await createChange('Ajouter le prélèvement');
    await linkLivrable('C-1');

    // Refus motivé : le commentaire est exigé.
    await ongletProjet(page, 'Changements', { exact: true });
    const c1 = page.locator('tr[data-item-ref="C-1"]');
    await c1.getByRole('button', { name: 'Ajouter le prélèvement' }).click();
    await dialog.getByRole('button', { name: 'Rejeter' }).click();
    await expect(dialog.getByRole('button', { name: 'Confirmer' })).toBeDisabled();
    await dialog.getByLabel('Commentaire pour « Rejeter »').fill('Hors budget 2027 : à revoir au prochain exercice');
    await dialog.getByRole('button', { name: 'Confirmer' }).click();
    await expect(dialog.getByRole('button', { name: 'Rejeter' })).toHaveCount(0);
    await fermerFiche(dialog);
    await expect(c1).toContainText('Rejetée');

    // Aucun écart à la référence : le refus n'a rien changé.
    await ongletProjet(page, 'Références du planning');
    await expect(page.locator('.baseline-compare tr[data-item-ref="L-1"]')).toHaveCount(0);

    // Reprise : C-2 ; panne : « Approuver » refusé sans impact décrit, rien d'écrit.
    await createChange('Ajouter le prélèvement (reprise de C-1)');
    await linkLivrable('C-2');
    await ongletProjet(page, 'Changements', { exact: true });
    const c2 = page.locator('tr[data-item-ref="C-2"]');
    await c2.getByRole('button', { name: /reprise de C-1/ }).click();
    await dialog.getByRole('button', { name: 'Instruire' }).click();
    await expect(dialog.getByRole('button', { name: 'Approuver' })).toBeDisabled();
    await expect(dialog.locator('.reasons')).toContainText('Décrivez au moins un impact');
    await dialog.getByLabel('Impact sur le délai (jours)').fill('10');
    await enregistrerEtFermer(dialog);
    await expect(dialog).toBeHidden();
    await c2.getByRole('button', { name: /reprise de C-1/ }).click();
    await dialog.getByRole('button', { name: 'Approuver' }).click();
    await dialog.getByLabel('Commentaire pour « Approuver »').fill('Accord du comité de pilotage du 12/01');
    await dialog.getByRole('button', { name: 'Confirmer' }).click();
    await expect(dialog.getByRole('button', { name: 'Approuver' })).toHaveCount(0);
    await fermerFiche(dialog);
    await expect(c2).toContainText('Approuvée');

    // Le livrable est reporté.
    await ongletProjet(page, 'Livrables', { exact: true });
    await page.locator('tr[data-item-ref="L-1"]').getByRole('button', { name: 'Paiement en ligne' }).click();
    await dialog.getByLabel('Échéance').fill('2027-04-29');
    await enregistrerEtFermer(dialog);
    await expect(dialog).toBeHidden();

    // Écart du livrable dans « Références » ; les deux demandes nomment le livrable concerné.
    await ongletProjet(page, 'Références du planning');
    const gap = page.locator('.baseline-compare tr[data-item-ref="L-1"][data-field="due"]');
    await expect(gap).toContainText('15/04/2027');
    await expect(gap).toContainText('29/04/2027');
    await expect(gap).toContainText('+10 jours de travail');
    await ongletProjet(page, 'Suivi des changements', { exact: true });
    await expect(page.locator('tr[data-change-ref="C-1"] [data-affected="L-1"]')).toBeVisible();
    await expect(page.locator('tr[data-change-ref="C-2"] [data-affected="L-1"]')).toBeVisible();
    await shot(page, 'mandat-x-t-s03-elements-concernes');

    // Historique : motif du refus et accord.
    await ongletProjet(page, 'Historique');
    const history = page.locator('.project-history');
    await expect(history).toContainText('Hors budget 2027 : à revoir au prochain exercice');
    await expect(history).toContainText('Accord du comité de pilotage du 12/01');
  } finally {
    await app.close();
  }
});
