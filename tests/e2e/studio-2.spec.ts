/**
 * Chantier G — Studio 2, parcours réel dans l'application assemblée :
 * copier la méthode simple fournie et la publier → modèle de document relié à la copie → nouvelle version :
 * sections du formulaire des actions (UC-08, champ calculé « Durée » placé dans une section), champ relié au
 * modèle retiré, bloc Risques repris de l'exemple recommandé et personnalisé (E-3), erreur de seuil cliquable →
 * publication : impact documentaire affiché et confirmation explicite (D-3) → projet sur la nouvelle version :
 * formulaire en sections, valeur calculée, niveau de risque personnalisé → fermer, relancer : tout est conservé.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { launch, sandbox, shot } from './app';

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, file) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
  }, path);
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });

async function openMethods(page: Page) {
  await nav(page).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
}

test('Studio 2 : sections, bloc Risques, impact documentaire, projet et relance', async () => {
  const s = sandbox();
  const template = writeDocx(join(s.root, 'Compte rendu.docx'), [p('Projet : {{projet}}'), p('Rédacteur : {{redacteur}}')].join(''), 'Référence {{reference}}');
  let { app, page } = await launch(s);
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’espace').fill('Studio 2');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Studio 2'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Studio 2');
  const dialog = page.getByRole('dialog');

  // 1. Copie de la méthode fournie, publiée telle quelle (aucun modèle : impact documentaire nul).
  await openMethods(page);
  await page.getByRole('button', { name: 'Copier « Méthode simple » v1.5.0' }).click();
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await expect(dialog).toContainText('Modèles de documents : aucun modèle publié pour cette méthode.');
  await dialog.getByRole('button', { name: 'Publier définitivement la version 1.0.0' }).click();
  await expect(page.getByRole('heading', { name: /Méthode simple \(copie\) v1\.0\.0/ })).toBeVisible();

  // 2. Modèle de document relié à la copie (champ « Rédacteur » du type Document).
  await nav(page).getByRole('button', { name: 'Modèles de documents', exact: true }).click();
  await stubOpenDialog(app, template);
  await page.getByRole('button', { name: 'Importer un modèle…' }).click();
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  await dialog.getByRole('combobox', { name: 'Méthode', exact: true }).selectOption({ label: 'Méthode simple (copie) (1.0.0)' });
  await dialog.getByRole('button', { name: 'Importer' }).click();
  await expect(dialog).toBeHidden();
  const tpl = page.locator('.documents-template[data-template="Compte rendu"]');
  await tpl.getByLabel('Donnée pour « projet »').selectOption({ label: 'Projet — Nom' });
  await tpl.getByLabel('Donnée pour « redacteur »').selectOption({ label: 'Document — Rédacteur' });
  await tpl.getByLabel('Donnée pour « reference »').selectOption({ label: 'Document — Référence' });
  await tpl.getByRole('button', { name: 'Enregistrer les correspondances' }).click();
  await expect(tpl.locator('.documents-ok')).toBeVisible();
  await tpl.getByRole('button', { name: 'Publier la version 1' }).click();
  await expect(tpl.locator('.documents-header')).toContainText('Publiée v1');

  // 3. Nouvelle version 1.1.0.
  await openMethods(page);
  await page.getByRole('button', { name: 'Nouvelle version de « Méthode simple (copie) » v1.0.0' }).click();
  await expect(dialog.getByLabel('Version')).toHaveValue('1.1.0');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /v1\.1\.0/ })).toBeVisible();
  await page.getByRole('tab', { name: 'Types d’objets' }).click();
  await expect(page.getByRole('button', { name: /^Action/ })).toHaveAttribute('aria-current', 'true');

  // 4. UC-08 : sections du formulaire des actions, avec aperçu fidèle.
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
  await page.getByLabel('Section du champ Charge (j)').first().selectOption({ label: '(non placé — « Autres informations »)' });
  await expect(page.getByRole('list', { name: 'Champs non placés' })).toContainText('Charge (j)');
  const preview = page.getByRole('region', { name: 'Aperçu du formulaire Action' });
  await expect(preview.locator('fieldset.form-section[data-section="essentiel"] > legend')).toHaveText('Essentiel');
  await expect(preview.locator('fieldset.form-section[data-section="planification"]')).toContainText('Échéance');
  await expect(preview.locator('fieldset.form-section[data-section="_autres"] > legend')).toHaveText('Autres informations');
  await shot(page, 'studio2-01-sections');

  // 6. Le champ « Rédacteur » du type Document, relié au modèle, est retiré.
  await page.getByRole('button', { name: /^Document/ }).click();
  await page.getByRole('button', { name: 'Retirer le champ Rédacteur' }).click();
  await expect(page.getByRole('group', { name: 'Champ Rédacteur' })).toHaveCount(0);

  // 7. E-3 : bloc Risques repris de l'exemple recommandé, puis personnalisé ; erreur de seuil cliquable.
  await page.getByRole('tab', { name: 'Modules' }).click();
  const risks = page.getByRole('region', { name: 'Module Risques' });
  await expect(risks).toContainText('Configuré');
  await risks.getByRole('button', { name: 'Retirer la configuration' }).click();
  await expect(risks).toContainText('Non configuré');
  await risks.getByRole('button', { name: 'Partir de l’exemple recommandé' }).click();
  await expect(risks.getByLabel('Probabilité (liste)')).toHaveValue('probabilite');
  await expect(risks.getByRole('note')).toContainText('Valeurs d’exemple non validées');
  await risks.getByLabel('Libellé du niveau 4').fill('Majeur');
  await expect(risks.getByRole('note')).toHaveCount(0);
  await risks.getByLabel('Seuil du niveau Moyen').fill('0');
  const validation = page.getByRole('region', { name: 'Validation de la méthode' });
  await expect(validation).toContainText('Les seuils doivent être strictement croissants');
  await page.getByRole('tab', { name: 'Général' }).click();
  await validation.getByRole('button', { name: /Les seuils doivent être strictement croissants/ }).click();
  await expect(page.getByLabel('Seuil du niveau Moyen')).toBeFocused();
  await page.getByLabel('Seuil du niveau Moyen').fill('4');
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  await shot(page, 'studio2-03-risques');

  // 8. D-3 : publication avec impact documentaire affiché, confirmation explicite obligatoire.
  await page.getByRole('button', { name: 'Publier…' }).click();
  const impact = dialog.getByRole('region', { name: 'Impact sur les modèles de documents' });
  await expect(impact).toContainText('1 modèle(s) sur 1');
  await expect(impact.locator('li[data-template="Compte rendu"]')).toContainText('Correspondance cassée');
  await expect(impact.locator('li[data-template="Compte rendu"]')).toContainText('redacteur');
  const publish = dialog.getByRole('button', { name: 'Publier définitivement la version 1.1.0' });
  await expect(publish).toBeDisabled();
  await shot(page, 'studio2-04-impact');
  await dialog.getByLabel('Je confirme la publication malgré l’impact sur les modèles de documents').check();
  await publish.click();
  await expect(page.getByRole('heading', { name: /Méthode simple \(copie\) v1\.1\.0/ })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Type Action' })).toContainText('Formulaire : Essentiel');

  // 9. Projet sur la nouvelle version : formulaire en sections, valeur calculée, niveau de risque personnalisé.
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple \(copie\)/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet Studio 2');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByText('Méthode simple (copie) · v1.1.0')).toBeVisible();
  await page.getByRole('button', { name: '+ Action' }).click();
  await expect(dialog.locator('fieldset.form-section[data-section="essentiel"] > legend')).toHaveText('Essentiel');
  await expect(dialog.locator('fieldset.form-section[data-section="planification"]')).toContainText('Échéance');
  await expect(dialog.locator('fieldset.form-section[data-section="_autres"]')).toContainText('Charge (j)');
  await dialog.getByLabel('Titre').fill('Chiffrer la solution');
  await dialog.getByLabel('Début').fill('2026-10-01');
  await dialog.getByLabel('Échéance').fill('2026-10-05');
  await dialog.getByLabel('Charge (j)').fill('2');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('tab', { name: 'Actions' }).click();
  await page.locator('.view-list tr[data-item-ref="A-1"]').click();
  await expect(dialog.locator('fieldset.form-section[data-section="planification"] #item-f-duree')).toContainText('5');
  await dialog.getByRole('button', { name: 'Fermer' }).click();

  await page.getByRole('tab', { name: 'Risques', exact: true }).click();
  await page.getByRole('button', { name: 'Nouvel élément : Risque' }).click();
  await dialog.getByLabel('Titre').fill('Indisponibilité du prestataire');
  await dialog.getByLabel('Probabilité').selectOption({ label: 'Probable' });
  await dialog.getByLabel('Impact', { exact: true }).selectOption({ label: 'Critique' });
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-risks="registre"] tr[data-item-ref="RQ-1"]')).toContainText('Majeur');
  await shot(page, 'studio2-05-projet');
  await app.close();

  // 10. Relance : version, sections et valeur calculée conservées.
  ({ app, page } = await launch(s));
  await page.getByRole('button', { name: 'Projet Studio 2' }).first().click();
  await expect(page.getByText('Méthode simple (copie) · v1.1.0')).toBeVisible();
  await page.getByRole('tab', { name: 'Actions' }).click();
  await page.locator('.view-list tr[data-item-ref="A-1"]').click();
  await expect(page.getByRole('dialog').locator('fieldset.form-section[data-section="planification"] > legend')).toHaveText('Planification');
  await expect(page.getByRole('dialog').locator('#item-f-duree')).toContainText('5');
  await app.close();
});
