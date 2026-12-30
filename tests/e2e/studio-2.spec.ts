/**
 * Chantier G — Studio 2, parcours réel dans l'application assemblée :
 * copier la méthode simple d'exemple documentaire (importée explicitement : les méthodes fournies n'ont pas de type
 * « Document » tant qu'un humain n'a pas décidé du cycle, registre R-07) et la publier → modèle de document relié à
 * la copie → nouvelle version :
 * sections du formulaire des actions (UC-08, champ calculé « Durée » placé dans une section), champ relié au
 * modèle retiré, bloc Risques repris de l'exemple recommandé et personnalisé (E-3), erreur de seuil cliquable →
 * publication : impact documentaire affiché et confirmation explicite (D-3) → projet sur la nouvelle version :
 * formulaire en sections, valeur calculée, niveau de risque personnalisé → fermer, relancer : tout est conservé.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, shot } from './app';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { ouvrirProjet, rubrique, nouveauProjet } from './helpers/espaces';
import { fermerFiche } from './helpers/fiche';

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, file) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
  }, path);
}


async function openMethods(page: Page) {
  await rubrique(page, 'Méthodes');
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
}

test('Studio 2 : sections, bloc Risques, impact documentaire, projet et relance', async () => {
  const s = sandbox();
  const template = writeDocx(join(s.root, 'Compte rendu.docx'), [p('Projet : {{projet}}'), p('Rédacteur : {{redacteur}}')].join(''), 'Référence {{reference}}');
  let { app, page } = await launch(s);
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’Espace de travail').fill('Studio 2');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Studio 2'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Studio 2');
  const dialog = page.getByRole('dialog');

  // 1. Copie de la méthode d'exemple documentaire, publiée telle quelle (aucun modèle : impact documentaire nul).
  await page.evaluate(async (definition) => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const r = await b.invoke('methods.importDefinition', { definition });
    if (!r.ok) throw new Error(r.error.message);
  }, documentsSimpleMethod());
  await openMethods(page);
  await page.getByRole('button', { name: 'Copier « Méthode simple — exemple documentaire » v1.0.0' }).click();
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await expect(dialog).toContainText('Modèles de documents : aucun modèle publié pour cette méthode.');
  await dialog.getByRole('button', { name: 'Publier définitivement la version 1.0.0' }).click();
  await expect(page.getByRole('heading', { name: /exemple documentaire \(copie\) v1\.0\.0/ })).toBeVisible();

  // 2. Modèle de document relié à la copie (champ « Rédacteur » du type Document).
  await rubrique(page, 'Modèles de documents');
  await stubOpenDialog(app, template);
  await page.getByRole('button', { name: 'Importer un modèle…' }).click();
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  await dialog.getByRole('combobox', { name: 'Méthode', exact: true }).selectOption({ label: 'Méthode simple — exemple documentaire (copie) (1.0.0)' });
  await dialog.getByRole('button', { name: 'Importer' }).click();
  await expect(dialog).toBeHidden();
  const tpl = page.locator('.documents-template[data-template="Compte rendu"]');
  await tpl.getByLabel('Donnée pour « projet »').selectOption({ label: 'Projet — Nom' });
  await tpl.getByLabel('Donnée pour « redacteur »').selectOption({ label: 'Document — Rédacteur' });
  await tpl.getByLabel('Donnée pour « reference »').selectOption({ label: 'Document — Référence' });
  await tpl.getByRole('button', { name: 'Enregistrer les liens' }).click();
  await expect(tpl.locator('.documents-ok')).toBeVisible();
  await tpl.getByRole('button', { name: 'Publier la version 1' }).click();
  await expect(tpl.locator('.documents-header')).toContainText('Publiée v1');

  // 3. Nouvelle version 1.1.0.
  await openMethods(page);
  await page.getByRole('button', { name: 'Nouvelle version de « Méthode simple — exemple documentaire (copie) » v1.0.0' }).click();
  await expect(dialog.getByLabel('Version')).toHaveValue('1.1.0');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /v1\.1\.0/ })).toBeVisible();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  await expect(page.getByRole('button', { name: /^Action/ })).toHaveAttribute('aria-current', 'true');

  // 4. UC-08 : sections du formulaire des actions, avec aperçu fidèle.
  await page.getByRole('tab', { name: 'Formulaire', exact: true }).click(); // volet « Formulaire » de la fiche du type
  await page.getByRole('button', { name: 'Organiser en sections' }).click();
  await page.getByLabel('Intitulé de la section').fill('Essentiel');
  await page.getByLabel('Intitulé de la nouvelle section').fill('Planification');
  await page.getByLabel('Premier champ de la section').selectOption({ label: 'Début' });
  await page.getByRole('button', { name: 'Ajouter la section' }).click();
  await page.getByLabel('Section du champ Échéance').selectOption({ label: 'Planification' });
  await page.getByLabel('Section du champ Durée (jours calendaires)').selectOption({ label: 'Planification' });
  const planning = page.getByRole('group', { name: 'Section Planification' });
  await expect(planning.getByRole('list', { name: 'Champs de la section Planification' })).toHaveText(/Début.*Échéance.*Durée/s);
  // Un champ retiré des sections reste visible (« Autres informations »).
  await page.getByLabel('Section du champ Responsable').first().selectOption({ label: '(non placé — « Autres informations »)' });
  await expect(page.getByRole('list', { name: 'Champs non placés' })).toContainText('Responsable');
  const preview = page.getByRole('region', { name: 'Aperçu du formulaire Action' });
  await expect(preview.locator('fieldset.form-section[data-section="informations_generales"] > legend')).toHaveText('Essentiel');
  await expect(preview.locator('fieldset.form-section[data-section="planification"]')).toContainText('Échéance');
  await expect(preview.locator('fieldset.form-section[data-section="_autres"] > legend')).toHaveText('Autres informations');
  await shot(page, 'studio2-01-sections');

  // 6. Le champ « Rédacteur » du type Document, relié au modèle, est retiré.
  await page.getByRole('button', { name: /^Document/ }).click();
  await page.getByRole('tab', { name: /^Champs \(\d+\)/ }).click(); // volet « Champs » : chaque champ est replié sur une ligne, « Retirer » y reste
  await page.getByRole('button', { name: 'Retirer le champ Rédacteur' }).click();
  await expect(page.getByRole('group', { name: 'Champ Rédacteur' })).toHaveCount(0);

  // 7. E-3 : bloc Risques repris de l'exemple recommandé, puis personnalisé ; erreur de seuil cliquable.
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Modules' }).click();
  const risks = page.getByRole('region', { name: 'Module Risques' });
  await expect(risks).toContainText('Non configuré');
  await risks.getByRole('button', { name: 'Partir de l’exemple recommandé' }).click();
  await expect(risks.getByLabel('Probabilité (liste)')).toHaveValue('probabilite');
  // Retirer la configuration rend le module non configuré ; l'exemple peut être repris.
  await risks.getByRole('button', { name: 'Retirer la configuration' }).click();
  await page.getByRole('dialog', { name: 'Retirer la configuration du module ?' }).getByRole('button', { name: 'Retirer la configuration' }).click();
  await expect(risks).toContainText('Non configuré');
  await risks.getByRole('button', { name: 'Partir de l’exemple recommandé' }).click();
  await expect(risks.getByLabel('Probabilité (liste)')).toHaveValue('probabilite');
  await expect(risks.getByRole('note')).toContainText('Valeurs d’exemple non validées');
  await risks.getByLabel('Libellé du niveau 4').fill('Majeur');
  await expect(risks.getByRole('note')).toHaveCount(0);
  await risks.getByLabel('Seuil du niveau Moyen').fill('0');
  const validation = page.getByRole('region', { name: 'Validation de la méthode' });
  await expect(validation).toContainText('Les seuils doivent être strictement croissants');
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Général' }).click();
  await validation.getByRole('button', { name: /Les seuils doivent être strictement croissants/ }).click();
  await expect(page.getByLabel('Seuil du niveau Moyen')).toBeFocused();
  await page.getByLabel('Seuil du niveau Moyen').fill('4');
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  await shot(page, 'studio2-03-risques');

  // 8. D-3 : publication avec impact documentaire affiché, confirmation explicite obligatoire.
  await page.getByRole('button', { name: 'Publier…' }).click();
  const impact = dialog.getByRole('region', { name: 'Impact sur les modèles de documents' });
  await expect(impact).toContainText('1 modèle sur 1');
  await expect(impact.locator('li[data-template="Compte rendu"]')).toContainText('Correspondance cassée');
  await expect(impact.locator('li[data-template="Compte rendu"]')).toContainText('redacteur');
  const publish = dialog.getByRole('button', { name: 'Publier définitivement la version 1.1.0' });
  await expect(publish).toBeDisabled();
  await shot(page, 'studio2-04-impact');
  await dialog.getByLabel('Je confirme la publication malgré l’impact sur les modèles de documents').check();
  await publish.click();
  await expect(page.getByRole('heading', { name: /exemple documentaire \(copie\) v1\.1\.0/ })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Type Action' })).toContainText('Formulaire : Essentiel');

  // 9. Projet sur la nouvelle version : formulaire en sections, valeur calculée, niveau de risque personnalisé.
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /exemple documentaire \(copie\)/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet Studio 2');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle('Méthode du projet : Méthode simple — exemple documentaire (copie), version 1.1.0.')).toBeVisible();
  await page.getByRole('button', { name: '+ Action' }).click();
  await expect(dialog.locator('fieldset.form-section[data-section="informations_generales"] > legend')).toHaveText('Essentiel');
  // NOV-10 point 3 (audit du 21/12) : échéance et responsable (rôles) sous le titre ; les autres champs restent dans leurs sections.
  await expect(dialog.locator('fieldset.form-section[data-section="planification"]')).toContainText('Durée');
  await expect(dialog.getByTestId('item-lead-fields')).toContainText('Début');
  await expect(dialog.getByTestId('item-lead-fields')).toContainText('Échéance');
  await expect(dialog.getByTestId('item-lead-fields')).toContainText('Responsable');
  await dialog.getByLabel('Titre').fill('Chiffrer la solution');
  await dialog.getByLabel('Début').fill('2026-10-01');
  await dialog.getByLabel('Échéance').fill('2026-10-05');
  await pickPerson(dialog.getByLabel('Responsable'), 'Claire');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Actions');
  await page.getByRole('button', { name: 'Chiffrer la solution' }).first().click();
  await expect(dialog.locator('fieldset.form-section[data-section="planification"] #item-f-duree')).toContainText('5');
  await fermerFiche(dialog);

  await ongletProjet(page, 'RAID', { exact: true });
  await page.getByRole('button', { name: '+ Risque' }).click();
  await dialog.getByLabel('Titre').fill('Indisponibilité du prestataire');
  await dialog.getByLabel('Probabilité', { exact: true }).selectOption({ label: 'Probable' });
  await dialog.getByLabel('Impact', { exact: true }).selectOption({ label: 'Critique' });
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-raid-section="risks"] tr[data-item-ref="RQ-1"]')).toContainText('Majeur');
  await shot(page, 'studio2-05-projet');
  await app.close();

  // 10. Relance : version, sections et valeur calculée conservées.
  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Projet Studio 2');
  await expect(page.getByTitle('Méthode du projet : Méthode simple — exemple documentaire (copie), version 1.1.0.')).toBeVisible();
  await ongletProjet(page, 'Actions');
  await page.getByRole('button', { name: 'Chiffrer la solution' }).first().click();
  await expect(page.getByRole('dialog').locator('fieldset.form-section[data-section="planification"] > legend')).toHaveText('Planification');
  await expect(page.getByRole('dialog').locator('#item-f-duree')).toContainText('5');
  await app.close();
});

test('Studio 2 : blocs Budget et charge et Réunions saisis sans JSON, conservés après relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’Espace de travail').fill('Modules');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Modules'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await openMethods(page);
  await page.getByRole('button', { name: 'Créer une méthode vide' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom de la méthode').fill('Méthode modules');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Méthode modules v1\.0\.0/ })).toBeVisible();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Modules' }).click();

  // Budget et charge : l'exemple ajoute ses éléments (annoncés) ; seuil d'alerte modifié en pourcentage.
  const finance = page.getByRole('region', { name: 'Module Budget et charge' });
  await expect(finance).toContainText('Non configuré');
  await expect(finance).toContainText('type d’élément « Ligne budgétaire »');
  await finance.getByRole('button', { name: 'Partir de l’exemple recommandé' }).click();
  await expect(finance.getByRole('note')).toContainText('Valeurs d’exemple non validées');
  await expect(finance.getByLabel('Montant prévu')).toHaveValue('montant_prevu');
  await finance.getByLabel('Seuil d’alerte (% du prévu)').fill('80');
  await expect(finance.getByLabel('Devise affichée')).toHaveValue('€');
  // Méthode vierge sans type « action » : la charge n'est pas suivie par l'exemple.
  await expect(finance).toContainText('Charge non suivie.');

  // Réunions : exemples génériques du module (une seule source d'exemple, CH-09), puis un type ajouté avec une
  // section supplémentaire.
  const meetings = page.getByRole('region', { name: 'Module Réunions' });
  await meetings.getByRole('button', { name: 'Partir de l’exemple recommandé' }).click();
  for (const label of ['Réunion de pilotage', 'Point d’équipe', 'Atelier']) {
    await expect(meetings.getByRole('group', { name: `Type de réunion ${label}` })).toBeVisible();
  }
  await meetings.getByLabel('Libellé du nouveau type de réunion').fill('Comité de pilotage');
  await meetings.getByRole('button', { name: 'Ajouter le type de réunion' }).click();
  const committee = meetings.getByRole('group', { name: 'Type de réunion Comité de pilotage' });
  await committee.getByLabel('Titre de la nouvelle section').fill('Arbitrages');
  await committee.getByRole('button', { name: 'Ajouter la section' }).click();
  await committee.getByLabel('Titre de la section 1 (Comité de pilotage)').fill('');
  const validation = page.getByRole('region', { name: 'Validation de la méthode' });
  await expect(validation).toContainText('Libellé obligatoire.');
  await committee.getByLabel('Titre de la section 1 (Comité de pilotage)').fill('Présents');
  await committee.getByLabel('Ordre du jour type (un point par ligne, facultatif)').fill('Avancement\nArbitrages');
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await shot(page, 'studio2-06-modules');
  await app.close();

  // Relance : le brouillon conserve les blocs saisis.
  ({ app, page } = await launch(s));
  await openMethods(page);
  await page.getByRole('button', { name: /^Modifier .*Méthode modules/ }).click();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Modules' }).click();
  await expect(page.getByRole('region', { name: 'Module Budget et charge' }).getByLabel('Seuil d’alerte (% du prévu)')).toHaveValue('80');
  const again = page.getByRole('region', { name: 'Module Réunions' }).getByRole('group', { name: 'Type de réunion Comité de pilotage' });
  await expect(again.getByLabel('Titre de la section 1 (Comité de pilotage)')).toHaveValue('Présents');
  await expect(again.getByLabel('Ordre du jour type (un point par ligne, facultatif)')).toHaveValue('Avancement\nArbitrages');
  await expect(page.getByRole('region', { name: 'Module Risques' })).toContainText('Non configuré');
  await app.close();
});
