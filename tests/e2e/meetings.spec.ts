/**
 * Chantier C — parcours réel « réunion manuelle » dans l'application assemblée (sans audio, sans IA) :
 * planifier R-1 → l'ordre du jour propose l'action ouverte A-1 → tenue (participants, notes, point incertain,
 * pièce jointe) → deux propositions → compte rendu par sections → accepter l'action en modifiant l'échéance,
 * rejeter la décision avec motif → A-2 dans Actions, Kanban, Planning, Calendrier, avec provenance →
 * publier le compte rendu → planifier la réunion suivante : A-2 est suggérée → fermer, relancer : tout est conservé.
 * UC couverts : UC-29, UC-30, UC-32, UC-33, UC-34, UC-35.
 */
import { expect, test } from '@playwright/test';
import { readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isoToday, launch, sandbox, shot } from './app';
import { ouvrirProjet, nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { deplier, deplierOutilsReunion } from './helpers/blocs-replies';
import { fermerFiche } from './helpers/fiche';

/** Onglet du module (les onglets de module suivent les vues de la méthode, dont la liste « Réunions »). */

test('réunion manuelle : préparation, tenue, propositions, compte rendu, intégration et redémarrage', async () => {
  const s = sandbox();
  const today = isoToday();
  const attachment = join(s.root, 'support-seance.txt');
  writeFileSync(attachment, 'Support présenté en séance');

  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace réunions');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace réunions'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Refonte intranet/ })).toBeVisible();

  // Action ouverte A-1, échéance aujourd'hui.
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Recenser les besoins');
  await dialog.getByLabel('Échéance', { exact: true }).fill(today);
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  // 1. Planifier R-1.
  await ongletProjet(page, 'Réunions', { exact: true });
  await expect(page.getByText('Aucune réunion pour l’instant')).toBeVisible();
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await dialog.getByLabel('Objet').fill('Comité de suivi');
  await expect(dialog.getByLabel('Date de la réunion')).toHaveValue(today);
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();
  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await expect(r1).toBeVisible();
  // Panneau « Enregistrement » du module recordings (chantier M, P3-3) : sans accord, rien n'est capté (R-31).
  await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
  await expect(r1.locator('[data-recording-panel]')).toContainText('Aucun accord d’enregistrement en vigueur');
  await expect(r1.getByRole('button', { name: 'Démarrer l’enregistrement' })).toBeDisabled();

  // 2. Préparation : le dossier propose l'action ouverte A-1 ; ordre du jour ordonné.
  await deplier(r1.locator('[data-prep-dossier]'));
  await expect(r1.locator('[data-section="due_soon"] li[data-item-ref="A-1"]')).toContainText('Recenser les besoins');
  await r1.getByRole('button', { name: 'Ajouter à l’ordre du jour : A-1' }).click();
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
  await r1.locator('.meetings-part-more').evaluate((d) => ((d as unknown as { open: boolean }).open = true));
  await r1.getByLabel('Présence', { exact: true }).selectOption('excused');
  await r1.getByRole('button', { name: 'Ajouter le participant' }).click();
  await r1.getByLabel('Nom du participant').fill('Sam');
  await r1.getByRole('button', { name: 'Ajouter le participant' }).click();
  await r1.getByLabel('Présence de Sam').selectOption('absent');
  await expect(r1.getByLabel('Présence de Sam')).toHaveValue('absent');

  // Console de séance (SCR-S1) : un seul point visible à la fois ; Suivant / Précédent changent de point.
  const point1 = r1.locator('li.meetings-point').nth(0);
  const next = r1.getByRole('button', { name: 'Suivant', exact: true });
  const previous = r1.getByRole('button', { name: 'Précédent', exact: true });
  await expect(r1.locator('[data-console-current]')).toHaveText('A-1 — Recenser les besoins');
  await expect(point1).toBeVisible();
  await point1.getByRole('textbox').fill('Alex rédige le cahier des charges à partir des besoins recensés.');
  await point1.getByRole('button', { name: 'Enregistrer les notes' }).click();
  await expect(point1.getByText('Modifications non enregistrées')).toBeHidden();
  const point2 = r1.locator('li.meetings-point').nth(1);
  await expect(point2).toBeHidden();
  await next.click();
  await expect(r1.locator('[data-console-current]')).toHaveText('Hébergement');
  await expect(point2).toBeVisible();
  await expect(point1).toBeHidden();
  await point2.getByRole('textbox').fill('Hébergement interne privilégié.');
  await point2.getByRole('button', { name: 'Enregistrer les notes' }).click();
  const point3 = r1.locator('li.meetings-point').nth(2);
  await next.click();
  await expect(r1.locator('[data-console-current]')).toHaveText('Planning de déploiement');
  await expect(point3).toBeVisible();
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
  await previous.click();
  await previous.click();
  await expect(point1).toBeVisible();
  await point1.getByRole('button', { name: /Proposer une action ou une décision/ }).click();
  await dialog.getByLabel('Nature de l’élément proposé').selectOption('action');
  await dialog.getByLabel('Intitulé').fill('Recenser les besoins');
  await expect(dialog.locator('[data-alert="duplicate_item"]')).toContainText('A-1');
  await dialog.getByLabel('Intitulé').fill('Rédiger le cahier des charges');
  await expect(dialog.locator('[data-alert]')).toHaveCount(0);
  await pickPerson(dialog.getByLabel('Responsable', { exact: true }), 'Alex');
  await dialog.getByLabel('Échéance', { exact: true }).fill('2099-01-15');
  await expect(dialog.getByLabel('Extrait source (note de réunion)')).toHaveValue('Alex rédige le cahier des charges à partir des besoins recensés.');
  await shot(page, 'c02-proposition');
  await dialog.getByRole('button', { name: 'Enregistrer la proposition' }).click();
  await expect(dialog).toBeHidden();

  await next.click();
  await expect(point2).toBeVisible();
  await point2.getByRole('button', { name: /Proposer une action ou une décision/ }).click();
  await dialog.getByLabel('Nature de l’élément proposé').selectOption('decision');
  await dialog.getByLabel('Intitulé').fill('Héberger l’intranet en interne');
  await dialog.getByRole('button', { name: 'Enregistrer la proposition' }).click();
  await expect(dialog).toBeHidden();
  await expect(r1.getByRole('tab', { name: /Propositions \(2 en attente\)/ })).toBeVisible();

  // Rien n'est encore entré au registre : la liste des actions ne contient que A-1.
  await ongletProjet(page, 'Actions');
  await expect(page.locator('.view-list tbody tr')).toHaveCount(1);
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue

  // 5. Compte rendu : sections attendues du type par défaut.
  await r1.getByRole('tab', { name: 'Compte rendu' }).click();
  await r1.getByRole('button', { name: 'Commencer le compte rendu' }).click();
  await expect(r1.getByLabel('Participants', { exact: true })).toHaveValue('Présents : Alex\nExcusés : Dominique\nAbsents : Sam');
  await expect(r1.getByLabel('Faits et échanges')).toHaveValue(/Alex rédige le cahier des charges/);
  await expect(r1.getByLabel('Faits et échanges')).toHaveValue(/Notes générales\n\s+Séance constructive\./);
  await expect(r1.getByLabel('Faits et échanges')).not.toHaveValue(/mars/);
  await expect(r1.getByLabel('Décisions et actions validées')).toHaveValue('');
  await expect(r1.getByLabel('Propositions en attente')).toHaveValue(/\[Action\] Rédiger le cahier des charges \(Responsable\s: Alex, Échéance\s: 15\/01\/2099\)/);
  await expect(r1.getByLabel('Propositions en attente')).toHaveValue(/\[Décision\] Héberger l’intranet en interne/);
  await expect(r1.getByLabel('Points incertains')).toHaveValue(/Planning de déploiement\n\s+Déploiement en mars/);
  await shot(page, 'c03-compte-rendu-brouillon');

  // 6. Examen : accepter l'action en modifiant l'échéance, rejeter la décision avec motif.
  await r1.getByRole('tab', { name: /^Propositions/ }).click();
  const actionCard = r1.locator('li.meetings-proposal[data-proposal-title="Rédiger le cahier des charges"]');
  await expect(actionCard).toContainText('Alex rédige le cahier des charges à partir des besoins recensés.');
  await expect(actionCard).toContainText('depuis le point « A-1 — Recenser les besoins »');
  await actionCard.getByRole('button', { name: 'Modifier puis accepter' }).click();
  await expect(dialog.getByLabel('Échéance', { exact: true })).toHaveValue('2099-01-15');
  await dialog.getByLabel('Échéance', { exact: true }).fill(today);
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
  await ongletProjet(page, 'Actions');
  const row = page.locator('.view-list tr[data-item-ref="A-2"]');
  await expect(row).toContainText('Rédiger le cahier des charges');
  await expect(row).toContainText('Alex');
  await ongletProjet(page, 'Kanban');
  await expect(page.locator('.kanban-col[aria-label="Colonne À faire"] .kanban-card[data-item-ref="A-2"]')).toContainText('Rédiger le cahier des charges');
  await ongletProjet(page, 'Planning');
  await expect(page.locator('.timeline-row[data-item-ref="A-2"] .timeline-bar')).toBeVisible();
  await ongletProjet(page, 'Calendrier');
  await expect(page.locator(`td[data-date="${today}"] [data-item-ref="A-2"]`)).toContainText('Rédiger le cahier des charges');
  await ongletProjet(page, 'Actions');
  await row.getByRole('button', { name: 'Rédiger le cahier des charges' }).click();
  await expect(dialog).toContainText('validée par Camille Test');
  await expect(dialog).toContainText('modifiée avant validation');
  await expect(dialog.getByLabel('Échéance', { exact: true })).toHaveValue(today);
  await fermerFiche(dialog);
  await expect(page.locator('.view-list tr[data-item-ref="D-1"]')).toHaveCount(0);

  // 8. Publier le compte rendu (régénéré après examen) : version figée.
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
  await r1.getByRole('tab', { name: 'Compte rendu' }).click();
  await r1.getByLabel('Faits et échanges').fill(`Relu en séance.\n\n1. A-1 — Recenser les besoins\n   Alex rédige le cahier des charges.`);
  await r1.getByRole('button', { name: 'Enregistrer les corrections' }).click();
  await expect(r1.getByText('Corrections non enregistrées')).toBeHidden();
  await r1.getByRole('button', { name: 'Régénérer à partir de la réunion' }).click();
  await r1.getByRole('button', { name: 'Confirmer la régénération' }).click();
  await expect(r1.getByLabel('Décisions et actions validées')).toHaveValue(/A-2 \[Action\] Rédiger le cahier des charges .* — validation\s: Camille Test/);
  await expect(r1.getByLabel('Propositions en attente')).toHaveValue('');
  await r1.getByRole('button', { name: 'Valider le compte rendu' }).click();
  const v1 = r1.locator('details[data-version="1"]');
  await expect(v1).toContainText('Figée');
  await expect(v1).toContainText('A-2 [Action] Rédiger le cahier des charges');
  await expect(r1.getByRole('button', { name: 'Valider la version 2' })).toBeDisabled();
  await shot(page, 'c05-compte-rendu-publie', { hideNotifications: true });

  // 9. Réunion suivante : A-2 est suggérée (suites de la réunion précédente).
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await dialog.getByLabel('Objet').fill('Comité de suivi n° 2');
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();
  const r2 = page.locator('.meetings-meeting[data-meeting-ref="R-2"]');
  await expect(r2).toContainText('réunion précédente : R-1');
  await deplier(r2.locator('[data-prep-dossier]'));
  await expect(r2.locator('[data-section="previous_outputs"] li[data-item-ref="A-2"]')).toContainText('Rédiger le cahier des charges');
  await expect(r2.getByRole('button', { name: 'Ajouter à l’ordre du jour : A-2' }).first()).toBeVisible();
  await shot(page, 'c06-reunion-suivante');

  // 10. Fermer et relancer l'application : tout est conservé.
  await app.close();
  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Réunions', { exact: true });
  await expect(page.locator('.meetings-row[data-item-ref="R-2"]')).toBeVisible();
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
  const again = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await expect(again.locator('.meetings-agenda > li')).toHaveText([/A-1 — Recenser les besoins/, /Hébergement/, /Planning de déploiement/]);
  await again.getByRole('tab', { name: 'Tenue' }).click();
  await expect(again.getByLabel('Présence de Dominique')).toHaveValue('excused');
  const againNext = again.getByRole('button', { name: 'Suivant', exact: true });
  const againPrevious = again.getByRole('button', { name: 'Précédent', exact: true });
  // Mandat D-288, B-1 (L2bis-D9) : la console reprend au dernier point montré avant la fermeture (le point 2), et le dit ;
  // le premier point se retrouve par « Précédent » (retouche de la coordination à l'intégration de la vague 2).
  await expect(again.locator('[data-seance-reprise]')).toBeVisible();
  await expect(again.locator('li.meetings-point').nth(1)).toBeVisible();
  await expect(again.locator('li.meetings-point').nth(1).getByRole('textbox')).toHaveValue('Hébergement interne privilégié.');
  await againPrevious.click();
  await expect(again.locator('li.meetings-point').nth(0)).toBeVisible();
  await expect(again.locator('li.meetings-point').nth(0).getByRole('textbox')).toHaveValue('Alex rédige le cahier des charges à partir des besoins recensés.');
  await againNext.click();
  await againNext.click();
  await expect(again.locator('li.meetings-point').nth(2)).toBeVisible();
  await expect(again.locator('li.meetings-point').nth(2).getByRole('textbox')).toHaveValue('Déploiement en mars, à confirmer avec le prestataire.');
  await expect(again.locator('li.meetings-point').nth(2).getByRole('checkbox', { name: /Point incertain/ })).toBeChecked();
  await expect(again.getByLabel('Notes générales', { exact: true })).toHaveValue('Séance constructive.');
  await expect(again.locator('li[data-attachment="support-seance.txt"]')).toBeVisible();
  await again.getByRole('tab', { name: /^Propositions/ }).click();
  await expect(again.locator('tr[data-proposal-title="Rédiger le cahier des charges"]')).toContainText('Acceptée A-2');
  await expect(again.locator('tr[data-proposal-title="Héberger l’intranet en interne"]')).toContainText('Rejetée');
  await again.getByRole('tab', { name: 'Compte rendu' }).click();
  await expect(again.locator('details[data-version="1"]')).toContainText('A-2 [Action] Rédiger le cahier des charges');
  await ongletProjet(page, 'Calendrier');
  await expect(page.locator(`td[data-date="${today}"] [data-item-ref="A-2"]`)).toBeVisible();
  await app.close();
});

/**
 * Parcours difficiles dans l'application assemblée : alertes « possibles » et confirmation explicite,
 * pièce jointe introuvable, correction d'un compte rendu publié (nouvelle version), saisies non
 * enregistrées retrouvées après fermeture, réunion tenue puis réunion annulée.
 */
test('réunion : alertes, correction publiée, reprise après fermeture, réunion tenue et annulée', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace cas limites');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace cas limites'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet limites');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  let dialog = page.getByRole('dialog');

  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await dialog.getByLabel('Objet').fill('Réunion de lancement');
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await r1.getByLabel('Nouveau point').fill('Cahier des charges');
  await r1.getByRole('button', { name: 'Ajouter le point' }).click();

  // Pièce jointe introuvable : message explicite, rien n'est joint.
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  await r1.getByLabel('Chemin du fichier à joindre').fill(join(s.root, 'absent.pdf'));
  await r1.getByRole('button', { name: 'Joindre' }).click();
  await expect(r1.getByRole('alert').filter({ hasText: 'Fichier introuvable ou illisible.' })).toBeVisible();
  await expect(r1.getByText('Aucune pièce jointe.')).toBeVisible();

  // Deux propositions proches : « doublon possible », jamais un conflit affirmé.
  const point = r1.locator('li.meetings-point').first();
  for (const title of ['Rédiger le cahier des charges', 'Rédiger un cahier des charges']) {
    await point.getByRole('button', { name: /Proposer une action ou une décision/ }).click();
    await dialog.getByLabel('Intitulé').fill(title);
    await dialog.getByRole('button', { name: 'Enregistrer la proposition' }).click();
    await expect(dialog).toBeHidden();
  }
  await r1.getByRole('tab', { name: /^Propositions/ }).click();
  const first = r1.locator('li.meetings-proposal[data-proposal-title="Rédiger le cahier des charges"]');
  await expect(first.locator('[data-alert="duplicate_proposal"]')).toContainText(/^Doublon possible avec une autre proposition en attente/);
  await expect(first).toContainText('aucun conflit n’est établi');
  // Acceptation explicite : avec une alerte, une confirmation est demandée.
  await first.getByRole('button', { name: 'Accepter', exact: true }).click();
  await expect(page.locator('.view-list tr[data-item-ref="A-1"]')).toHaveCount(0);
  await first.getByRole('button', { name: 'J’ai vérifié : accepter' }).click();
  await expect(r1.locator('tr[data-proposal-title="Rédiger le cahier des charges"]')).toContainText('Acceptée A-1');
  const second = r1.locator('li.meetings-proposal[data-proposal-title="Rédiger un cahier des charges"]');
  await expect(second.locator('[data-alert="duplicate_item"]')).toContainText('Doublon possible de A-1');

  // Compte rendu publié puis corrigé : nouvelle version motivée, version 1 intacte.
  await r1.getByRole('tab', { name: 'Compte rendu' }).click();
  await r1.getByRole('button', { name: 'Commencer le compte rendu' }).click();
  await expect(r1.locator('[data-publish-info]')).toContainText('Valider le compte rendu le fige (version 1)');
  await r1.getByRole('button', { name: 'Valider le compte rendu' }).click();
  await expect(r1.locator('details[data-version="1"]')).toBeVisible();
  await expect(r1.locator('[data-publish-info]')).toContainText('La version 1 est publiée et figée');
  await expect(r1.locator('[data-publish-info]')).toContainText('Aucune différence avec la version 1 : rien à publier.');
  await expect(r1.getByRole('button', { name: 'Valider la version 2' })).toBeDisabled();
  await r1.getByLabel('Faits et échanges').fill('Erratum : périmètre réduit au lot 1.');
  await expect(r1.locator('[data-publish-info]')).toContainText('Sections qui changeront : Faits et échanges (modifiée)');

  // Saisie de notes non enregistrée, puis fermeture au milieu du brouillon.
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  await point.getByRole('textbox').fill('Note tapée juste avant la fermeture');
  await app.close();

  ({ app, page } = await launch(s));
  dialog = page.getByRole('dialog');
  await ouvrirProjet(page, 'Projet limites');
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
  const again = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  // La note, elle, s'est enregistrée seule à la fermeture (D-1071) ; retirée, le compte rendu publié est de nouveau à jour.
  await again.getByRole('tab', { name: 'Tenue' }).click();
  const pointAgain = again.locator('li.meetings-point').first();
  await expect(pointAgain.getByRole('textbox')).toHaveValue('Note tapée juste avant la fermeture');
  await expect(pointAgain.locator('.meetings-recovered')).toHaveCount(0);
  await pointAgain.getByRole('textbox').fill('');
  await pointAgain.getByRole('button', { name: 'Enregistrer les notes' }).click();
  await expect(pointAgain.getByText('Modifications non enregistrées')).toBeHidden();
  await again.getByRole('tab', { name: 'Compte rendu' }).click();
  await expect(again.getByLabel('Faits et échanges')).not.toHaveValue(/Erratum/);
  await expect(again.locator('.meetings-recovered')).toContainText('Saisie non enregistrée retrouvée');
  await again.getByRole('button', { name: 'Reprendre la saisie' }).click();
  await expect(again.getByLabel('Faits et échanges')).toHaveValue('Erratum : périmètre réduit au lot 1.');
  await again.getByLabel('Motif de la correction').fill('Erratum sur le périmètre');
  await again.getByRole('button', { name: 'Valider la version 2' }).click();
  await expect(again.locator('details[data-version="2"]')).toContainText('correction : Erratum sur le périmètre');
  await again.locator('details[data-version="1"] summary').click();
  await expect(again.locator('details[data-version="1"]')).not.toContainText('Erratum');
  await shot(page, 'c07-reprise-apres-fermeture');

  // Réunion tenue : ordre du jour figé, le reste modifiable.
  await again.getByRole('button', { name: 'Fiche et statut' }).click();
  await dialog.getByRole('button', { name: 'Tenue', exact: true }).click();
  await expect(dialog.locator('[data-state="tenue"]')).toBeVisible();
  await fermerFiche(dialog);
  await expect(again.locator('[data-meeting-state="held"]')).toContainText('L’ordre du jour est figé');
  await again.getByRole('tab', { name: /^Préparation/ }).click();
  await expect(again.getByLabel('Nouveau point')).toHaveCount(0);
  await again.getByRole('tab', { name: 'Tenue' }).click();
  await expect(again.getByLabel('Nom du participant')).toBeEditable();

  // Réunion annulée : contenu en lecture seule, examen des propositions toujours possible.
  await again.getByRole('button', { name: 'Fiche et statut' }).click();
  await dialog.getByRole('button', { name: 'Annulée', exact: true }).click();
  await fermerFiche(dialog);
  await expect(again.locator('[data-meeting-state="cancelled"]')).toContainText('lecture seule');
  await expect(again.getByLabel('Nom du participant')).toHaveCount(0);
  await expect(again.locator('li.meetings-point').first().getByRole('textbox')).toBeDisabled();
  await again.getByRole('tab', { name: /^Propositions/ }).click();
  const pending = again.locator('li.meetings-proposal[data-proposal-title="Rédiger un cahier des charges"]');
  await pending.getByRole('button', { name: 'Rejeter' }).click();
  await pending.getByLabel('Motif du rejet').fill('Doublon de A-1');
  await pending.getByRole('button', { name: 'Confirmer le rejet' }).click();
  await expect(again.locator('tr[data-proposal-title="Rédiger un cahier des charges"]')).toContainText('Doublon de A-1');
  await again.getByRole('tab', { name: 'Compte rendu' }).click();
  await expect(again.getByRole('button', { name: /Valider (le compte rendu|la version)/ })).toHaveCount(0);
  await expect(again.locator('details[data-version="2"]')).toBeVisible();
  await shot(page, 'c08-reunion-annulee');
  await app.close();
});

/**
 * REP-20261009-2130 : deux pièces jointes, une retirée du dossier de l'espace à la main — seule sa ligne
 * porte « Fichier indisponible » avec « Ouvrir » désactivé ; « Rétablir le fichier » repose le contenu du
 * magasin de l'espace et la ligne redevient disponible, sans que l'autre pièce n'ait bougé.
 */
test('réunion : pièce jointe supprimée du dossier est signalée, rétablie, et l’autre pièce reste intacte', async () => {
  const s = sandbox();
  const one = join(s.root, 'piece-une.txt');
  const two = join(s.root, 'piece-deux.txt');
  writeFileSync(one, 'Première pièce');
  writeFileSync(two, 'Seconde pièce');

  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace pièces');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace pièces'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet pièces');
  await page.getByRole('button', { name: 'Créer le projet' }).click();

  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Objet').fill('Séance pièces');
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  await r1.getByLabel('Chemin du fichier à joindre').fill(one);
  await r1.getByRole('button', { name: 'Joindre' }).click();
  await expect(r1.locator('li[data-attachment="piece-une.txt"]')).toBeVisible();
  await r1.getByLabel('Chemin du fichier à joindre').fill(two);
  await r1.getByRole('button', { name: 'Joindre' }).click();
  await expect(r1.locator('li[data-attachment="piece-deux.txt"]')).toBeVisible();
  await expect(r1.locator('li[data-attachment][data-file-state="available"]')).toHaveCount(2);

  // Une seule pièce retirée du dossier de l'espace, à la main (la ligne répliquée reste).
  const managed = join(s.workspaces, 'Espace pièces', 'files', 'meetings');
  const meetingDir = readdirSync(managed)[0]!;
  const gone = readdirSync(join(managed, meetingDir)).find((f) => f.endsWith('-piece-une.txt'))!;
  unlinkSync(join(managed, meetingDir, gone));

  // L'état est relevé à la lecture : recharger puis relire la réunion.
  await page.reload();
  await ouvrirProjet(page, 'Projet pièces');
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
  const again = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await again.getByRole('tab', { name: 'Tenue' }).click();

  const missing = again.locator('li[data-attachment="piece-une.txt"]');
  await expect(missing).toHaveAttribute('data-file-state', 'missing');
  await expect(missing).toContainText('Fichier indisponible');
  await expect(missing).toContainText('son contenu est conservé par Project OS');
  await expect(missing.getByRole('button', { name: 'Ouvrir' })).toBeDisabled();
  const intact = again.locator('li[data-attachment="piece-deux.txt"]');
  await expect(intact).toHaveAttribute('data-file-state', 'available');
  await expect(intact.getByRole('button', { name: 'Ouvrir' })).toBeEnabled();
  await expect(again.getByRole('heading', { name: /Pièces jointes \(2, dont 1 indisponible\)/ })).toBeVisible();
  await shot(page, 'c09-piece-indisponible');

  // « Rétablir le fichier » repose le contenu du magasin : la ligne redevient disponible.
  await missing.getByRole('button', { name: 'Rétablir le fichier' }).click();
  await expect(again.locator('li[data-attachment="piece-une.txt"]')).toHaveAttribute('data-file-state', 'available');
  await expect(again.locator('li[data-attachment="piece-une.txt"]')).not.toContainText('Fichier indisponible');
  await expect(again.locator('li[data-attachment="piece-une.txt"]').getByRole('button', { name: 'Ouvrir' })).toBeEnabled();
  await expect(again.getByRole('heading', { name: /Pièces jointes \(2\)/ })).toBeVisible();
  await expect(again.locator('li[data-attachment="piece-deux.txt"]')).toHaveAttribute('data-file-state', 'available');
  await shot(page, 'c10-piece-retablie');
  await app.close();
});
