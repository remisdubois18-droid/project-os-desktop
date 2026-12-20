/**
 * Audit du 18/12/2026, chantier U5, sur l'application assemblée (Méthode simple fournie, données fictives) :
 * - TRV-06 : dans la « Liste des personnes », un nom ouvre ses éléments ouverts de tous les projets ; un élément s'ouvre dans son projet.
 * - TRV-11 : onglet « Budget » — phrase de l'état vide, case « Budget du projet » saisie sur la page (enregistrée dans la fiche du projet),
 *   phrase « … il reste … » qui suit le budget du projet et les lignes.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { api } from './helpers/t6-colonnes';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

test('éléments ouverts d’une personne, tous projets ; budget du projet et reste sur la page Budget', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Vue par personne');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Vue par personne'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();

  const a = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier A', methodKey: 'builtin.simple', fields: {} });
  const b = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier B', methodKey: 'builtin.simple', fields: {} });
  await api(page, 'items.create', { projectId: a.id, typeKey: 'action', title: 'Câbler la salle', fields: { responsable: 'Thomas Girard', echeance: '2031-03-04' } });
  await api(page, 'items.create', { projectId: a.id, typeKey: 'action', title: 'Peindre le couloir', fields: { responsable: 'Élodie Perrin', echeance: '2031-03-05' } });
  await api(page, 'items.create', { projectId: b.id, typeKey: 'action', title: 'Commander les écrans', fields: { responsable: 'Thomas Girard' } });

  // TRV-06 : la liste des personnes, dans l'ordre alphabétique français ; un nom ouvre ses éléments, des deux projets.
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await rubrique(nav, 'Liste des personnes');
  const rows = page.locator('[data-people="page"] tbody tr[data-person]');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toHaveAttribute('data-person', 'Élodie Perrin');
  await page.getByRole('button', { name: 'Thomas Girard : voir ses éléments ouverts' }).click();
  const dialog = page.getByRole('dialog', { name: 'Éléments ouverts de Thomas Girard' });
  const list = dialog.getByTestId('my-work-open-full-list');
  await expect(list.locator('li')).toHaveCount(2);
  await expect(list).toContainText('Câbler la salle');
  await expect(list).toContainText('Commander les écrans');
  await expect(list).not.toContainText('Peindre le couloir');
  await expect(dialog).toContainText('« Thomas Girard » est responsable');
  await shot(page, 'u5-elements-d-une-personne');
  await list.getByRole('button', { name: /Commander les écrans/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { level: 1, name: 'Chantier B' })).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText('Commander les écrans');
  await page.keyboard.press('Escape');

  // TRV-11 : page Budget vide — la phrase dit d'où vient le budget ; la case « Budget du projet » se saisit ici.
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Chantier A');
  await ongletProjet(page, 'Budget', { exact: true });
  await expect(page.locator('[data-finance="lignes"]')).toContainText('Le prévu est la somme des lignes budgétaires');
  const box = page.locator('[data-finance="budget-du-projet"]');
  await expect(box).toContainText('Non renseigné');
  await expect(box).toContainText('Champ « Budget envisagé » de la fiche du projet.');
  await box.getByRole('button', { name: 'Saisir le budget du projet' }).click();
  // Focus au clavier : le champ à l'ouverture, le bouton au retour (Annuler).
  await expect(box.getByLabel('Budget du projet, en €')).toBeFocused();
  await box.getByRole('button', { name: 'Annuler' }).click();
  await expect(box.getByRole('button', { name: 'Saisir le budget du projet' })).toBeFocused();
  await box.getByRole('button', { name: 'Saisir le budget du projet' }).click();
  await box.getByLabel('Budget du projet, en €').fill('50 000');
  await box.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(box.locator('.finance-kpi-value')).toHaveText(/50\s000\s€/);
  const sentence = page.locator('[data-finance="phrase-reste"]');
  await expect(sentence).toHaveText(/il reste 50\s000\s€ sur le budget du projet\./);
  // Enregistré dans la fiche du projet, comme une saisie de la fiche.
  const saved = await api<{ project: { fields: Record<string, unknown> } }>(page, 'projects.get', { id: a.id });
  expect(saved.project.fields.enveloppe_budgetaire).toBe(50000);

  // Une ligne : la phrase suit (budget − commandé), en tête de page.
  await api(page, 'items.create', { projectId: a.id, typeKey: 'ligne_budgetaire', title: 'Écrans', fields: { montant_prevu: 30000, montant_engage: 12000 } });
  await expect(sentence).toHaveText(/Budget du projet 50\s000\s€, prévu 30\s000\s€, déjà commandé 12\s000\s€ : il reste 38\s000\s€ sur le budget du projet\./);
  await shot(page, 'u5-budget-du-projet');

  // Modifier la case met la phrase à jour.
  await box.getByRole('button', { name: 'Modifier le budget du projet' }).click();
  await box.getByLabel('Budget du projet, en €').fill('10000');
  await box.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(sentence).toHaveText(/le commandé dépasse le budget du projet de 2\s000\s€\./);
  await app.close();
});
