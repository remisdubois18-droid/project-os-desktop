/**
 * METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS (D-271) — parcours réel sur le produit construit : la fenêtre « Méthodes prêtes à
 * l'emploi » montre 86 entrées (dix de D-809 et D-811, trois de D-803, trois « suivi des sprints » de D-709, vingt-six d'avant, dix « mots du budget », dix « Réserve » de D-294, dix de la suite de STU-08) ; un projet en `pret.etapes@2.2.0` et un
 * projet en `pret.hybride@1.2.0` disent « Montant commandé » et « Montant payé » dans la fiche d'une ligne budgétaire
 * (`getByLabel`) et dans la création d'une ligne de l'onglet Budget, sans « Montant engagé » ni « Montant réalisé » ; un
 * projet resté en `pret.etapes@2.1.0` garde « Montant engagé » et « Montant réalisé ».
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { etapes_2_1_0 } from '../../src/core/methods/library/etapes-2.1.0';
import { etapes_2_2_0 } from '../../src/core/methods/library/etapes-2.2.0';
import { hybride_1_2_0 } from '../../src/core/methods/library/hybride-1.2.0';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';
import { fermerFiche } from './helpers/fiche';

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

async function ouvrirProjet(page: Page, nom: string) {
  await rubrique(page, 'Projets');
  await page.getByRole('button', { name: nom, exact: true }).click();
  await expect(page.getByRole('heading', { name: nom, level: 1 })).toBeVisible();
}

/** Onglet Budget d'un projet : fiche de la ligne existante, puis fenêtre de création, doivent porter ces mots et pas les autres. */
async function verifierMots(page: Page, ligne: string, mots: { commande: string; paye: string; absents: string[] }) {
  const dialog = page.getByRole('dialog');
  await ongletProjet(page, 'Budget', { exact: true });
  // Fiche de la ligne créée avec ses montants (commandé 6 000, payé 3 000) : champs lus par leur libellé.
  await page.locator('[data-finance="lignes"]').getByRole('button', { name: ligne }).click();
  await expect(dialog.getByLabel(mots.commande)).toHaveValue('6000');
  await expect(dialog.getByLabel(mots.paye)).toHaveValue('3000');
  for (const absent of mots.absents) await expect(dialog.getByLabel(absent)).toHaveCount(0);
  await fermerFiche(dialog);
  await expect(dialog).toBeHidden();
  // Création d'une ligne depuis l'onglet : mêmes mots.
  await page.getByRole('button', { name: '+ Ligne budgétaire' }).click();
  await expect(dialog.getByLabel(mots.commande)).toBeVisible();
  await expect(dialog.getByLabel(mots.paye)).toBeVisible();
  for (const absent of mots.absents) await expect(dialog.getByLabel(absent)).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(dialog).toBeHidden();
}

test('Mots du budget : 86 entrées de bibliothèque, « Montant commandé » et « Montant payé » en version nouvelle, anciens mots gardés en 2.1.0', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Mots du budget');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Mots du budget'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Mots du budget');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });

  // La fenêtre « Méthodes prêtes à l'emploi » : vingt-six versions d'avant et les dix nouvelles.
  await rubrique(nav, 'Méthodes');
  await page.getByRole('button', { name: 'Méthodes prêtes à l’emploi…' }).click();
  const dialog = page.getByRole('dialog');
  // Une carte par méthode, la plus récente (G-studio-1) ; les versions plus anciennes sont repliées dessous.
  await expect(dialog.getByRole('list', { name: 'Méthodes prêtes à l’emploi' }).locator('[data-library]')).toHaveCount(10);
  const list = dialog;
  await expect(list.locator('[data-library]')).toHaveCount(93); // + pret.flux 2.7.0 ; + une version avec le journal de chantier ; + trois versions de D-1231 et D-1232 ; + quatre avec « Invités et programme » (D-1112) ; + dix versions corrigées (D-870 à D-873) ; + cinq méthodes par type de projet (D-809), cinq versions « enseignements » (D-811), trois « anomalies » (D-803) ; trois versions « suivi des sprints » (D-709) ; + dix de la suite de STU-08 ; 36 + dix versions « Réserve » (D-294, tranche CH-RD-M)
  await expect(list.locator('[data-library="pret.hybride"]')).toHaveCount(7); // + 1.6.0 (D-803), 1.5.0 (D-709), + 1.3.0 (D-294), 1.4.0 (suite de STU-08)
  await expect(list.locator('[data-library="pret.etapes"]')).toHaveCount(6); // + 2.3.0 (D-294), 2.4.0 (suite de STU-08)
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // Versions ajoutées à l'espace, projets créés (chemin de l'API, comme les autres lots de la bibliothèque), une ligne budgétaire chacun.
  for (const definition of [etapes_2_2_0, hybride_1_2_0, etapes_2_1_0]) await api(page, 'methods.importDefinition', { definition });
  const creer = async (name: string, d: MethodDefinition) => {
    const p = await api<{ id: string }>(page, 'projects.create', { name, methodKey: d.key, methodVersion: d.version });
    await api(page, 'items.create', {
      projectId: p.id, typeKey: 'ligne_budgetaire', title: `Licences ${name}`,
      fields: { categorie: d.objectTypes.find((t) => t.key === 'ligne_budgetaire')!.fields.find((f) => f.key === 'categorie')?.options?.[0]?.key, montant_prevu: 8000, montant_engage: 6000, montant_realise: 3000 },
    });
  };
  await creer('Étapes nouvelle', etapes_2_2_0);
  await creer('Hybride nouvelle', hybride_1_2_0);
  await creer('Étapes restée', etapes_2_1_0);

  const nouveaux = { commande: 'Montant commandé', paye: 'Montant payé', absents: ['Montant engagé', 'Montant réalisé'] };
  await ouvrirProjet(page, 'Étapes nouvelle');
  await verifierMots(page, 'Licences Étapes nouvelle', nouveaux);
  await ouvrirProjet(page, 'Hybride nouvelle');
  await verifierMots(page, 'Licences Hybride nouvelle', nouveaux);

  // Projet resté en 2.1.0 : les anciens mots, tant que personne ne le migre.
  await ouvrirProjet(page, 'Étapes restée');
  await verifierMots(page, 'Licences Étapes restée', { commande: 'Montant engagé', paye: 'Montant réalisé', absents: ['Montant commandé', 'Montant payé'] });
  await app.close();
});
