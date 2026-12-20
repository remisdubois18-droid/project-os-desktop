/** UC-09, UC-20, UC-22 — phases exécutées, décisions de jalon, clôture, réouverture, persistance. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';

test('phases, jalons (refus, réserves, dérogation), clôture en lecture seule puis réouverture', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Étapes');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Étapes'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode par phases/ }).check();
  await page.getByTestId('method-details').locator('summary').click(); // détail replié (audit C5)
  await expect(page.getByText('Étapes : Cadrage → Réalisation → Clôture')).toBeVisible();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Déploiement messagerie');
  await page.getByRole('button', { name: 'Créer le projet' }).click();

  const stepper = page.getByRole('list', { name: 'Étapes du projet' });
  await expect(stepper.locator('[aria-current="step"]')).toContainText('Cadrage');
  await expect(page.locator('[data-cockpit="prochain-jalon"]')).toContainText('Validation du cadrage');

  // Un livrable créé pendant le cadrage y est rattaché.
  const dialog = page.getByRole('dialog');
  await ongletProjet(page, 'Livrables');
  await page.getByRole('button', { name: '+ Livrable' }).click();
  await dialog.getByLabel('Titre').fill('Note d’objectifs');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('tr[data-item-ref="L-1"]')).toContainText('Cadrage');

  // Planning des jalons (F-3) : date prévue dépassée → signalée au tableau de bord.
  await ongletProjet(page, 'Étapes et jalons');
  const planned = page.getByLabel('Date prévue du jalon « Validation du cadrage »');
  await planned.fill(addDays(isoToday(), -3));
  await planned.press('Enter');
  await expect(stepper.locator('[aria-current="step"]')).toContainText('jalon le');
  await ongletProjet(page, 'Tableau de bord');
  await expect(page.locator('[data-cockpit="prochain-jalon"]')).toContainText('date dépassée');

  // Jalon non satisfait : prérequis expliqués, seuls refus et dérogation possibles ; refus motivé.
  await ongletProjet(page, 'Étapes et jalons');
  await expect(page.locator('.check-ko').first()).toContainText('Au moins un livrable du cadrage est validé.');
  await expect(page.locator('.check-failing')).toContainText('L-1');
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await expect(dialog.getByRole('radio', { name: 'Validé', exact: true })).toHaveCount(0);
  await dialog.getByRole('radio', { name: 'Refusé' }).check();
  await dialog.getByLabel('Motif du refus').fill('Objectifs à reformuler');
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(page.locator('.decision-history')).toContainText('Objectifs à reformuler');
  await expect(stepper.locator('[aria-current="step"]')).toContainText('Cadrage');

  // Le livrable est validé : validation avec réserves, passage en réalisation.
  await page.locator('.check-failing').getByRole('button', { name: /Note d’objectifs/ }).click();
  await dialog.getByRole('button', { name: 'Validé' }).click();
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await dialog.getByRole('radio', { name: 'Validé avec réserves' }).check();
  await dialog.getByRole('textbox', { name: 'Réserves' }).fill('Budget à confirmer par la direction');
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  // CH-RD-M (D-294) : la méthode par phases 1.4.0 a un type « Réserve » ; la fenêtre s'ouvre d'office. « Ne rien suivre » : rien créé.
  const follow = page.getByRole('dialog', { name: 'Suivre ces réserves ?' });
  await expect(follow).toBeVisible();
  await expect(follow.getByRole('textbox', { name: 'Réserve 1' })).toHaveValue('Budget à confirmer par la direction');
  await follow.getByRole('button', { name: 'Ne rien suivre' }).click();
  await expect(follow).toBeHidden();
  const created = await page.evaluate(async () => {
    type R<T> = { ok: true; data: T } | { ok: false };
    const b = (globalThis as unknown as { projectOs: { invoke: (m: string, p: unknown) => Promise<R<unknown>> } }).projectOs;
    const ps = (await b.invoke('projects.list', {})) as R<{ id: string; name: string }[]>;
    if (!ps.ok) return -1;
    const id = ps.data.find((p) => p.name === 'Déploiement messagerie')!.id;
    const items = (await b.invoke('items.list', { projectId: id })) as R<{ typeKey: string }[]>;
    return items.ok ? items.data.filter((i) => i.typeKey === 'reserve' || i.typeKey === 'action').length : -1;
  });
  expect(created).toBe(0); // « Ne rien suivre » : aucune réserve ni action créée
  await expect(stepper.locator('[aria-current="step"]')).toContainText('Réalisation');
  await expect(page.locator('.decision-history').getByRole('button', { name: 'Suivre ces réserves…' })).toBeVisible();
  await shot(page, '12-phases');

  // Réalisation : une action ouverte → passage par exception justifiée motivée.
  // D-434 (S2) : « Étapes et jalons » ne crée rien ; l'action se crée depuis le tableau de bord (« + Action »).
  await ongletProjet(page, 'Tableau de bord');
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Migrer les boîtes aux lettres');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Étapes et jalons');
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await dialog.getByRole('radio', { name: 'Passage par exception justifiée' }).check();
  await dialog.getByLabel('Motif de l’exception justifiée').fill('Bascule imposée par la fin du contrat actuel');
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(stepper.locator('[aria-current="step"]')).toContainText('Clôture');
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await dialog.getByRole('radio', { name: 'Validé', exact: true }).check();
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(page.getByText('Toutes les étapes sont passées')).toBeVisible();

  // Clôture : l'action ouverte bloque ; on la termine puis on clôture avec un bilan.
  await ongletProjet(page, 'Fiche projet');
  const closure = page.locator('.closure-panel');
  await expect(closure.locator('.check-ko')).toContainText('Aucune action ne reste ouverte.');
  await closure.getByRole('button', { name: /Migrer les boîtes aux lettres/ }).click();
  await dialog.getByRole('button', { name: 'Terminée' }).click();
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await closure.getByRole('button', { name: 'Clôturer le projet…' }).click();
  await dialog.getByLabel('Bilan de clôture').fill('Messagerie migrée ; retour d’expérience à partager.');
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(page.getByText('Clôturé').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^\+ / })).toHaveCount(0);
  await shot(page, '13-cloture');

  // Relance : état conservé ; réouverture motivée.
  await app.close();
  ({ app, page } = await launch(s));
  await rubrique(page, 'Projets');
  await page.getByRole('button', { name: 'Clôturés' }).click();
  await page.locator('.project-card', { hasText: 'Déploiement messagerie' }).click();
  await expect(page.getByRole('list', { name: 'Étapes du projet' }).locator('.phase-passed')).toHaveCount(3);
  await ongletProjet(page, 'Fiche projet');
  await expect(page.locator('.closure-panel .decision-history')).toContainText('Messagerie migrée');
  await page.getByRole('button', { name: 'Rouvrir le projet…' }).click();
  await page.getByRole('dialog').getByLabel('Motif de la réouverture').fill('Réserve budgétaire à lever');
  await page.getByRole('dialog').getByRole('button', { name: 'Rouvrir' }).click();
  // Projet rouvert : la création revient (D-434 : le bouton « + Action » est sur le tableau de bord, pas sur la fiche).
  await ongletProjet(page, 'Tableau de bord');
  await expect(page.getByRole('button', { name: '+ Action' })).toBeVisible();
  await ongletProjet(page, 'Historique');
  await expect(page.locator('.project-history')).toContainText('Projet rouvert — motif : « Réserve budgétaire à lever »');
  await expect(page.locator('.project-history')).toContainText('passage par exception justifiée');
  await app.close();
});
