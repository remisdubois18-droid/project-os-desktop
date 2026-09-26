/**
 * Chantier C — parcours réel « réunion manuelle » dans l'application assemblée (sans audio, sans IA) :
 * planifier R-1 → l'ordre du jour propose l'action ouverte A-1 → tenue (participants, notes, point incertain,
 * pièce jointe) → deux propositions → compte rendu par sections → accepter l'action en modifiant l'échéance,
 * rejeter la décision avec motif → A-2 dans Actions, Kanban, Planning, Calendrier, avec provenance →
 * publier le compte rendu → planifier la réunion suivante : A-2 est suggérée → fermer, relancer : tout est conservé.
 * UC couverts : UC-29, UC-30, UC-32, UC-33, UC-34, UC-35.
 */
import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isoToday, launch, sandbox, shot } from './app';

/** Onglet du module (les onglets de module suivent les vues de la méthode, dont la liste « Réunions »). */
const meetingsTab = (page: Page) => page.getByRole('tab', { name: 'Réunions', exact: true }).last();

test('réunion manuelle : préparation, tenue, propositions, compte rendu, intégration et redémarrage', async () => {
  const s = sandbox();
  const today = isoToday();
  const attachment = join(s.root, 'support-seance.txt');
  writeFileSync(attachment, 'Support présenté en séance');

  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace réunions');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace réunions'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Refonte intranet/ })).toBeVisible();

  // Action ouverte A-1, échéance aujourd'hui.
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Recenser les besoins');
  await dialog.getByLabel('Échéance').fill(today);
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  // 1. Planifier R-1.
  await meetingsTab(page).click();
  await expect(page.getByText('Aucune réunion pour l’instant')).toBeVisible();
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await dialog.getByLabel('Objet').fill('Comité de suivi');
  await expect(dialog.getByLabel('Date de la réunion')).toHaveValue(today);
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();
  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await expect(r1).toBeVisible();
  await expect(r1).toContainText('aucun enregistrement audio ni transcription');

  // 2. Préparation : le dossier propose l'action ouverte A-1 ; ordre du jour ordonné.
  await expect(r1.locator('[data-section="due_soon"] li[data-item-ref="A-1"]')).toContainText('Recenser les besoins');
  await r1.getByRole('button', { name: 'Ajouter A-1 à l’ordre du jour' }).click();
  await expect(r1.locator('.meetings-agenda li').first()).toContainText('A-1 — Recenser les besoins');
  await expect(r1.locator('[data-section="due_soon"] li[data-item-ref="A-1"]')).toContainText('À l’ordre du jour');
  await r1.getByLabel('Nouveau point').fill('Planning de déploiement');
  await r1.getByRole('button', { name: 'Ajouter le point' }).click();
  await r1.getByLabel('Nouveau point').fill('Hébergement');
  await r1.getByRole('button', { name: 'Ajouter le point' }).click();
  await expect(r1.locator('.meetings-agenda li')).toHaveCount(3);
  await r1.getByRole('button', { name: 'Monter le point « Hébergement »' }).click();
  await expect(r1.locator('.meetings-agenda > li')).toHaveText([/A-1 — Recenser les besoins/, /Hébergement/, /Planning de déploiement/]);
  await shot(page, 'c01-preparation');

  // 3. Tenue : participants, notes, point incertain, pièce jointe.
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  await r1.getByLabel('Nom du participant').fill('Alex');
  await r1.getByRole('button', { name: 'Ajouter le participant' }).click();
  await expect(r1.locator('tr[data-participant="Alex"]')).toBeVisible();
  await r1.getByLabel('Nom du participant').fill('Dominique');
  await r1.getByLabel('Présence', { exact: true }).selectOption('excused');
  await r1.getByRole('button', { name: 'Ajouter le participant' }).click();
  await r1.getByLabel('Nom du participant').fill('Sam');
  await r1.getByRole('button', { name: 'Ajouter le participant' }).click();
  await r1.getByLabel('Présence de Sam').selectOption('absent');
  await expect(r1.getByLabel('Présence de Sam')).toHaveValue('absent');

  const point1 = r1.locator('li.meetings-point').nth(0);
  await point1.getByRole('textbox').fill('Alex rédige le cahier des charges à partir des besoins recensés.');
  await point1.getByRole('button', { name: 'Enregistrer les notes' }).click();
  await expect(point1.getByText('Modifications non enregistrées')).toBeHidden();
  const point2 = r1.locator('li.meetings-point').nth(1);
  await point2.getByRole('textbox').fill('Hébergement interne privilégié.');
  await point2.getByRole('button', { name: 'Enregistrer les notes' }).click();
  const point3 = r1.locator('li.meetings-point').nth(2);
  await point3.getByRole('textbox').fill('Déploiement en mars, à confirmer avec le prestataire.');
  await point3.getByRole('button', { name: 'Enregistrer les notes' }).click();
  await expect(point3.getByText('Modifications non enregistrées')).toBeHidden();
  await point3.getByRole('checkbox', { name: /Point incertain/ }).click();
  await expect(point3.getByRole('checkbox', { name: /Point incertain/ })).toBeChecked();
  await r1.getByLabel('Notes générales', { exact: true }).fill('Séance constructive.');
  await r1.getByRole('button', { name: 'Enregistrer les notes générales' }).click();

  await r1.getByLabel('Chemin du fichier à joindre').fill(attachment);
  await r1.getByRole('button', { name: 'Joindre' }).click();
  await expect(r1.locator('li[data-attachment="support-seance.txt"]')).toBeVisible();

  // 4. Deux propositions depuis les notes (extrait conservé) ; alerte de doublon non bloquante.
  await point1.getByRole('button', { name: /Proposer une action ou une décision/ }).click();
  await dialog.getByLabel('Nature de l’élément proposé').selectOption('action');
  await dialog.getByLabel('Intitulé').fill('Recenser les besoins');
  await expect(dialog.locator('[data-alert="duplicate_item"]')).toContainText('A-1');
  await dialog.getByLabel('Intitulé').fill('Rédiger le cahier des charges');
  await expect(dialog.locator('[data-alert]')).toHaveCount(0);
  await dialog.getByLabel('Responsable', { exact: true }).fill('Alex');
  await dialog.getByLabel('Échéance').fill('2099-01-15');
  await expect(dialog.getByLabel('Extrait source (note de réunion)')).toHaveValue('Alex rédige le cahier des charges à partir des besoins recensés.');
  await shot(page, 'c02-proposition');
  await dialog.getByRole('button', { name: 'Enregistrer la proposition' }).click();
  await expect(dialog).toBeHidden();

  await point2.getByRole('button', { name: /Proposer une action ou une décision/ }).click();
  await dialog.getByLabel('Nature de l’élément proposé').selectOption('decision');
  await dialog.getByLabel('Intitulé').fill('Héberger l’intranet en interne');
  await dialog.getByRole('button', { name: 'Enregistrer la proposition' }).click();
  await expect(dialog).toBeHidden();
  await expect(r1.getByRole('tab', { name: /Propositions \(2 en attente\)/ })).toBeVisible();

  // Rien n'est encore entré au registre : la liste des actions ne contient que A-1.
  await page.getByRole('tab', { name: 'Actions' }).click();
  await expect(page.locator('.view-list tbody tr')).toHaveCount(1);
  await meetingsTab(page).click();
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();

  // 5. Compte rendu : sections attendues du type par défaut.
  await r1.getByRole('tab', { name: 'Compte rendu' }).click();
  await r1.getByRole('button', { name: 'Générer le brouillon' }).click();
  await expect(r1.getByLabel('Participants', { exact: true })).toHaveValue('Présents : Alex\nExcusés : Dominique\nAbsents : Sam');
  await expect(r1.getByLabel('Faits et échanges')).toHaveValue(/Alex rédige le cahier des charges/);
  await expect(r1.getByLabel('Faits et échanges')).toHaveValue(/Notes générales\n\s+Séance constructive\./);
  await expect(r1.getByLabel('Faits et échanges')).not.toHaveValue(/mars/);
  await expect(r1.getByLabel('Décisions et actions validées')).toHaveValue('Aucun élément.');
  await expect(r1.getByLabel('Propositions en attente')).toHaveValue(/\[Action\] Rédiger le cahier des charges \(Responsable : Alex, Échéance : 15\/01\/2099\)/);
  await expect(r1.getByLabel('Propositions en attente')).toHaveValue(/\[Décision\] Héberger l’intranet en interne/);
  await expect(r1.getByLabel('Points incertains')).toHaveValue(/Planning de déploiement\n\s+Déploiement en mars/);
  await shot(page, 'c03-compte-rendu-brouillon');

  // 6. Examen : accepter l'action en modifiant l'échéance, rejeter la décision avec motif.
  await r1.getByRole('tab', { name: /^Propositions/ }).click();
  const actionCard = r1.locator('li.meetings-proposal[data-proposal-title="Rédiger le cahier des charges"]');
  await expect(actionCard).toContainText('Alex rédige le cahier des charges à partir des besoins recensés.');
  await expect(actionCard).toContainText('depuis le point « A-1 — Recenser les besoins »');
  await actionCard.getByRole('button', { name: 'Modifier puis accepter' }).click();
  await expect(dialog.getByLabel('Échéance')).toHaveValue('2099-01-15');
  await dialog.getByLabel('Échéance').fill(today);
  await dialog.getByRole('button', { name: 'Accepter avec ces modifications' }).click();
  await expect(dialog).toBeHidden();

  const decisionCard = r1.locator('li.meetings-proposal[data-proposal-title="Héberger l’intranet en interne"]');
  await decisionCard.getByRole('button', { name: 'Rejeter' }).click();
  await expect(decisionCard.getByRole('button', { name: 'Confirmer le rejet' })).toBeDisabled();
  await decisionCard.getByLabel('Motif du rejet').fill('Arbitrage reporté au comité de pilotage');
  await decisionCard.getByRole('button', { name: 'Confirmer le rejet' }).click();
  await expect(r1.locator('li.meetings-proposal')).toHaveCount(0);
  await expect(r1.locator('tr[data-proposal-title="Rédiger le cahier des charges"]')).toContainText('Acceptée A-2');
  await expect(r1.locator('tr[data-proposal-title="Héberger l’intranet en interne"]')).toContainText('Arbitrage reporté au comité de pilotage');
  await expect(r1.locator('.meetings-produced li[data-item-ref="A-2"]')).toContainText('Rédiger le cahier des charges');
  await shot(page, 'c04-examen');

  // 7. A-2 visible sous la même référence dans Actions, Kanban, Planning, Calendrier, avec provenance.
  await page.getByRole('tab', { name: 'Actions' }).click();
  const row = page.locator('.view-list tr[data-item-ref="A-2"]');
  await expect(row).toContainText('Rédiger le cahier des charges');
  await expect(row).toContainText('Alex');
  await page.getByRole('tab', { name: 'Kanban' }).click();
  await expect(page.locator('.kanban-col[data-state="a_faire"] .kanban-card[data-item-ref="A-2"]')).toContainText('Rédiger le cahier des charges');
  await page.getByRole('tab', { name: 'Planning' }).click();
  await expect(page.locator('.timeline-row[data-item-ref="A-2"] .timeline-bar')).toBeVisible();
  await page.getByRole('tab', { name: 'Calendrier' }).click();
  await expect(page.locator(`td[data-date="${today}"] [data-item-ref="A-2"]`)).toContainText('Rédiger le cahier des charges');
  await page.getByRole('tab', { name: 'Actions' }).click();
  await row.getByRole('button', { name: 'Rédiger le cahier des charges' }).click();
  await expect(dialog).toContainText('validée par Camille Test');
  await expect(dialog).toContainText('modifiée avant validation');
  await expect(dialog.getByLabel('Échéance')).toHaveValue(today);
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.locator('.view-list tr[data-item-ref="D-1"]')).toHaveCount(0);

  // 8. Publier le compte rendu (régénéré après examen) : version figée.
  await meetingsTab(page).click();
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  await r1.getByRole('tab', { name: 'Compte rendu' }).click();
  await r1.getByLabel('Faits et échanges').fill(`Relu en séance.\n\n1. A-1 — Recenser les besoins\n   Alex rédige le cahier des charges.`);
  await r1.getByRole('button', { name: 'Enregistrer les corrections' }).click();
  await expect(r1.getByText('Corrections non enregistrées')).toBeHidden();
  await r1.getByRole('button', { name: 'Régénérer à partir de la réunion' }).click();
  await r1.getByRole('button', { name: 'Confirmer la régénération' }).click();
  await expect(r1.getByLabel('Décisions et actions validées')).toHaveValue(/A-2 \[Action\] Rédiger le cahier des charges .* — validation : Camille Test/);
  await expect(r1.getByLabel('Propositions en attente')).toHaveValue('Aucun élément.');
  await r1.getByRole('button', { name: 'Publier la version 1' }).click();
  const v1 = r1.locator('details[data-version="1"]');
  await expect(v1).toContainText('Figée');
  await expect(v1).toContainText('A-2 [Action] Rédiger le cahier des charges');
  await expect(r1.getByRole('button', { name: 'Publier la version 2' })).toBeDisabled();
  await shot(page, 'c05-compte-rendu-publie');

  // 9. Réunion suivante : A-2 est suggérée (suites de la réunion précédente).
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await dialog.getByLabel('Objet').fill('Comité de suivi n° 2');
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();
  const r2 = page.locator('.meetings-meeting[data-meeting-ref="R-2"]');
  await expect(r2).toContainText('réunion précédente : R-1');
  await expect(r2.locator('[data-section="previous_outputs"] li[data-item-ref="A-2"]')).toContainText('Rédiger le cahier des charges');
  await expect(r2.getByRole('button', { name: 'Ajouter A-2 à l’ordre du jour' }).first()).toBeVisible();
  await shot(page, 'c06-reunion-suivante');

  // 10. Fermer et relancer l'application : tout est conservé.
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
  await meetingsTab(page).click();
  await expect(page.locator('.meetings-row[data-item-ref="R-2"]')).toBeVisible();
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  const again = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await expect(again.locator('.meetings-agenda > li')).toHaveText([/A-1 — Recenser les besoins/, /Hébergement/, /Planning de déploiement/]);
  await again.getByRole('tab', { name: 'Tenue' }).click();
  await expect(again.getByLabel('Présence de Dominique')).toHaveValue('excused');
  await expect(again.locator('li.meetings-point').nth(2).getByRole('checkbox', { name: /Point incertain/ })).toBeChecked();
  await expect(again.locator('li.meetings-point').nth(0).getByRole('textbox')).toHaveValue('Alex rédige le cahier des charges à partir des besoins recensés.');
  await expect(again.getByLabel('Notes générales', { exact: true })).toHaveValue('Séance constructive.');
  await expect(again.locator('li[data-attachment="support-seance.txt"]')).toBeVisible();
  await again.getByRole('tab', { name: /^Propositions/ }).click();
  await expect(again.locator('tr[data-proposal-title="Rédiger le cahier des charges"]')).toContainText('Acceptée A-2');
  await expect(again.locator('tr[data-proposal-title="Héberger l’intranet en interne"]')).toContainText('Rejetée');
  await again.getByRole('tab', { name: 'Compte rendu' }).click();
  await expect(again.locator('details[data-version="1"]')).toContainText('A-2 [Action] Rédiger le cahier des charges');
  await page.getByRole('tab', { name: 'Calendrier' }).click();
  await expect(page.locator(`td[data-date="${today}"] [data-item-ref="A-2"]`)).toBeVisible();
  await app.close();
});
