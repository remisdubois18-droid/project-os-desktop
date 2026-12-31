/**
 * Chantier U, U1 — gains rapides de l'audit d'ergonomie (R-50 Q0), sur l'application réelle :
 * R4 méthode simple présélectionnée et champs de la fiche visibles ; R11 tableau de bord vide guidé ; R10 mot doublé
 * retiré ; R1 retard visible (liste, Kanban, planning, carte du projet) ; R8 menu « Autre élément… » fermé par Échap et clic
 * ailleurs ; R2 décision enregistrée sans fermer la fiche ; R3 « Marquer la réunion comme tenue » et participants de la
 * tenue affichés dans la fiche ; R12 et garde du Studio : nouveau clic et « Changer d'espace » avec un brouillon modifié, dialogue explicite (U11-1, U11-3) ; ligne d'exclusion du portefeuille (MC73-UB-10). Captures « après » : `test-results/screens/u1-*`.
 */
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { expect, test, type Locator } from '@playwright/test';
import { join } from 'node:path';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet, rubriqueProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { rubrique, nouveauProjet } from './helpers/espaces';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';
import { fermerFiche } from './helpers/fiche';

/** L'élément est visible et entièrement dans son conteneur (pas coupé par une ellipse). */
async function expectInside(inner: Locator, outer: Locator): Promise<void> {
  await expect(inner).toBeVisible();
  const a = await inner.boundingBox();
  const b = await outer.boundingBox();
  expect(a && b).toBeTruthy();
  expect(a!.x).toBeGreaterThanOrEqual(b!.x - 1);
  expect(a!.x + a!.width).toBeLessThanOrEqual(b!.x + b!.width + 1);
}

test('gains rapides U1 : retard visible, décision, réunion tenue, menu, tableau de bord vide, méthodes', async () => {
  const s = sandbox();
  const today = isoToday();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Ergonomie');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Ergonomie'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  // R4 : la méthode simple est proposée d'abord ; Objectif et Responsable visibles sans « Paramètres avancés ».
  await nouveauProjet(page);
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('radio', { name: /Méthode simple/ })).toBeChecked();
  await shot(page, 'u1-r4-choix-methode');
  await dialog.getByRole('button', { name: 'Continuer' }).click();
  await expect(dialog.getByLabel('Objectif')).toBeVisible();
  await expect(dialog.getByLabel('Code du projet')).toBeHidden();
  await dialog.getByLabel('Nom du projet').fill('Projet de démonstration');
  await dialog.getByLabel('Objectif').fill('Montrer les gains rapides');
  await shot(page, 'u1-r4-informations');
  await dialog.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Projet de démonstration/ })).toBeVisible();

  // R11 : tableau de bord vide guidé ; R10 : plus de « Méthode Méthode ».
  const start = page.getByTestId('cockpit-start');
  // L'objectif saisi à la création compte pour la fiche : elle est dite faite, le reste vient en premier (D-1514).
  await expect(start).toContainText('Il reste à');
  await expect(start.locator('li.is-done')).toContainText('compléter la fiche du projet');
  await shot(page, 'u1-r11-tableau-de-bord-vide');
  await ongletProjet(page, 'Fiche projet');
  await expect(rubriqueProjet(page, 'Fiche projet')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText(`Méthode : Méthode simple, version ${simpleMethod.version}`)).toBeVisible();
  await expect(page.getByText('Méthode Méthode')).toHaveCount(0);
  await ongletProjet(page, 'Tableau de bord');
  await start.getByRole('button', { name: /ajouter un élément «\sAction\s»/ }).click();
  // Titre long : la marque « En retard » ne doit jamais être coupée (MC69-U-3).
  await dialog.getByLabel('Titre').fill('Relancer le fournisseur pour la livraison des postes de travail du service informatique');
  await dialog.getByLabel('Échéance').fill(addDays(today, -3));
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  // D-1108 : le cadre reste, avec ce qui est fait ; la réunion manque encore.
  await expect(start).toContainText('Il reste à');
  await expect(start.locator('li.is-done')).toHaveCount(2);
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Préparer la recette');
  await dialog.getByLabel('Échéance').fill(addDays(today, 5));
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();

  // R1 : retard visible dans la liste, le Kanban et le planning.
  await ongletProjet(page, 'Actions');
  await expect(page.locator('tr[data-item-ref="A-1"]')).toContainText('En retard');
  await expect(page.locator('tr[data-item-ref="A-2"]')).not.toContainText('En retard');
  // Le nombre ne s'écrit que si la liste en montre moins que le projet.
  await expect(page.locator('tr[data-item-ref]')).toHaveCount(2);
  await shot(page, 'u1-r1-liste', { hideNotifications: true });
  await ongletProjet(page, 'Kanban');
  await expect(page.locator('.kanban-card[data-item-ref="A-1"] [data-overdue="true"]')).toBeVisible();
  await expect(page.locator('.kanban-card[data-item-ref="A-2"] [data-overdue="true"]')).toHaveCount(0);
  await shot(page, 'u1-r1-kanban', { hideNotifications: true });
  await ongletProjet(page, 'Planning');
  await expect(page.locator('.timeline-row[data-item-ref="A-1"]')).toContainText('En retard');
  // Planning : marque, référence et début du titre lisibles dans la colonne (MC71-UA-1).
  const label = page.locator('.timeline-row[data-item-ref="A-1"] .timeline-label-col');
  await expectInside(label.locator('[data-overdue="true"]'), label);
  await expectInside(label.locator('.ref'), label);
  // Le bouton (référence et titre) tient dans la colonne : l'ellipse coupe le titre, jamais le bouton entier (MC72-U-1).
  await expectInside(label.locator('.link-button'), label);
  await ongletProjet(page, 'Calendrier');
  if (addDays(today, -3).slice(0, 7) !== today.slice(0, 7)) await page.getByRole('button', { name: 'Mois précédent' }).click();
  // Calendrier : la marque est dans la case du jour, pas seulement dans l'étiquette (MC71-UA-2).
  const day = page.locator(`.calendar-grid td[data-date="${addDays(today, -3)}"]`);
  await expectInside(day.locator('li[data-item-ref="A-1"] [data-overdue="true"]'), day);

  // R8 : le menu « Autre élément… » se ferme avec Échap et par un clic ailleurs.
  const more = page.getByRole('button', { name: 'Autre élément… : créer un autre type d’élément' });
  await expect(more).toContainText('Autre élément…');
  await more.click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(more).toBeFocused();
  await more.click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.getByRole('heading', { name: /Projet de démonstration/ }).click();
  await expect(page.getByRole('menu')).toBeHidden();

  // R2 : la décision s'enregistre sans fermer ni rouvrir la fiche.
  await more.click();
  await page.getByRole('menuitem', { name: 'Décision' }).click();
  await dialog.getByLabel('Titre').fill('Choisir le prestataire');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Décisions');
  await page.getByRole('button', { name: 'Choisir le prestataire' }).click();
  await expect(dialog.getByRole('button', { name: 'Enregistrer la décision' })).toBeDisabled();
  await pickPerson(dialog.getByLabel('Décideur'), 'Alex Durand');
  await dialog.getByLabel('Date de décision').fill(today);
  await expect(dialog.getByRole('button', { name: 'Enregistrer la décision' })).toBeEnabled();
  await shot(page, 'u1-r2-decision-saisie', { hideNotifications: true });
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(dialog.locator('[data-state="prise"]')).toBeVisible();
  await expect(dialog).toBeVisible();
  await shot(page, 'u1-r2-decision-prise', { hideNotifications: true });
  await fermerFiche(dialog);

  // R3 : compte rendu publié → « Marquer la réunion comme tenue » ; participants de la tenue dans la fiche.
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await dialog.getByLabel('Objet').fill('Comité de suivi');
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();
  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  await r1.getByLabel('Nom du participant').fill('Alex Durand');
  await r1.getByRole('button', { name: 'Ajouter le participant' }).click();
  await expect(r1.locator('tr[data-participant="Alex Durand"]')).toBeVisible();
  await r1.getByRole('tab', { name: 'Compte rendu' }).click();
  await r1.getByRole('button', { name: 'Commencer le compte rendu' }).click();
  await r1.getByRole('button', { name: 'Valider le compte rendu' }).click();
  const markHeld = r1.getByTestId('mark-held');
  await expect(markHeld).toContainText('Le compte rendu est publié');
  await markHeld.scrollIntoViewIfNeeded();
  await shot(page, 'u1-r3-proposer-tenue', { hideNotifications: true });
  await markHeld.getByRole('button', { name: 'Marquer la réunion comme tenue' }).click();
  await expect(r1.locator('[data-meeting-state="held"]')).toBeVisible();
  await expect(markHeld).toBeHidden();
  await r1.getByRole('button', { name: 'Fiche et statut' }).click();
  await expect(dialog.getByTestId('held-participants')).toContainText('Alex Durand');
  // D-386 (FUN-N21) : plus de champ libre « Participants » sur la réunion ; la liste de la tenue est la seule source.
  await expect(dialog.getByLabel('Participants', { exact: true })).toHaveCount(0);
  await shot(page, 'u1-r3-fiche-participants', { hideNotifications: true });
  await fermerFiche(dialog);

  // R1 : la carte du projet signale le retard.
  await rubrique(page, 'Projets');
  await expect(page.locator('.project-card [data-overdue="true"]')).toContainText('1 élément en retard');
  await shot(page, 'u1-r1-carte-projet', { hideNotifications: true });

  // Portefeuille (MC73-UB-10) : la Méthode simple (1.7.0 et suivantes) a le registre des risques (FUN-01, D-312), son projet n'est donc
  // plus exclu de la synthèse des risques (l'exclusion elle-même reste éprouvée par les essais du portefeuille).
  await rubrique(page, 'Vue d’ensemble');
  await expect(page.locator('.portfolio-total .portfolio-exclusion', { hasText: '1 projet est exclu' })).toHaveCount(0);

  // R12 et garde du Studio (U-11 fait par la coordination ; U11-3, U11-1) : dialogue explicite, jamais le refus implicite
  // de Playwright. Brouillon modifié, nouveau clic sur « Méthodes » : confirmation ; refus → saisie gardée.
  // « Changer d'espace » : même confirmation ; refus → espace et saisie gardés. Nouveau clic accepté → catalogue.
  // W5-1 : la garde est la fenêtre de l'application ; une boîte du système ferait échouer l'essai.
  const natives: string[] = [];
  page.on('dialog', (d) => {
    natives.push(d.message());
    void d.dismiss();
  });
  const dialogs: string[] = [];
  const garde = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
  const repondre = async (bouton: 'Continuer la saisie' | 'Quitter sans enregistrer') => {
    await expect(garde).toBeVisible();
    dialogs.push(await garde.getByRole('paragraph').innerText());
    await garde.getByRole('button', { name: bouton }).click();
    await expect(garde).toBeHidden();
  };
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Copier « Méthode simple » v1.3.0' }).click();
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Méthode simple \(copie\)/ })).toBeVisible();
  await ouvrirReglagesDetailles(page); // « Nom de la méthode » : réglages avancés, partie « Général » (ouverte d'office)
  await page.getByLabel('Nom de la méthode').fill('Méthode de démonstration');
  await expect(page.getByText('Modifications non enregistrées')).toBeVisible();
  await rubrique(page, 'Méthodes');
  await repondre('Continuer la saisie');
  expect(dialogs).toHaveLength(1);
  await expect(page.getByLabel('Nom de la méthode')).toHaveValue('Méthode de démonstration');
  await expect(page.getByText('Modifications non enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Changer d’Espace de travail' }).click();
  await repondre('Continuer la saisie');
  expect(dialogs).toHaveLength(2);
  expect(dialogs[1]).toBe(dialogs[0]);
  await expect(page.getByLabel('Nom de la méthode')).toHaveValue('Méthode de démonstration');
  await rubrique(page, 'Méthodes');
  await repondre('Quitter sans enregistrer');
  expect(dialogs).toHaveLength(3);
  expect(natives, 'aucune boîte du système').toEqual([]);
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  await expect(page.getByLabel('Nom de la méthode')).toHaveCount(0);
  await app.close();
});
