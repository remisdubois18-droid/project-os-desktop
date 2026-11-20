/**
 * W3-1 — parcours 1 « sans IA », de l'installation à l'archivage, vu comme le ferait un chef de projet non informaticien.
 * Tout se joue par l'écran (clics, clavier, champs) sur l'application Electron assemblée.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { isoToday, launch, passerEnEquipe, sandbox, shot } from './app';
import { appelPont as appel } from './helpers/compte-equipe';
import { controlerEcran, fenetre, fenetreOuverteVisible, focusVisible } from './helpers/w3-1-ecran';
import { ongletProjet } from './helpers/onglets-projet';

test('W3-1 parcours 1 : de l’espace neuf à l’archivage', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const today = isoToday();
  const dialog = () => page.getByRole('dialog');
  let { app, page } = await launch(s);
  await fenetre(app);
  const nav = () => page.getByRole('navigation', { name: 'Navigation de l’espace' });

  // 1. Premier lancement : accueil, espace neuf.
  await expect(page.getByRole('heading', { name: 'Créer un espace de travail' })).toBeVisible();
  await controlerEcran(page, 'Accueil');
  await page.getByLabel('Nom de l’espace').fill('Cabinet DSI');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Cabinet DSI'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Cabinet DSI');
  await controlerEcran(page, 'Mon travail (espace neuf)');
  await expect(page.getByText('Aucun projet pour l’instant')).toBeVisible();
  // Choix du menu : « Personne seule », au clavier.
  await page.getByRole('button', { name: 'Choisir « Personne seule »' }).click();
  await controlerEcran(page, 'Mon travail après le choix du menu');
  await shot(page, 'w3-1-02-espace-neuf');

  // 2. Choisir une méthode fournie, créer un projet guidé.
  await page.getByRole('button', { name: 'Créer mon premier projet' }).click();
  await controlerEcran(page, 'Choix de la méthode');
  await shot(page, 'w3-1-03-choix-methode');
  await page.getByRole('radio', { name: /Méthode par phases/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await controlerEcran(page, 'Création du projet');
  await page.getByLabel('Nom du projet').fill('Déploiement messagerie');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Déploiement messagerie/ })).toBeVisible();
  await controlerEcran(page, 'Projet créé');
  const etapes = { locator: (sel: string) => page.getByRole('list', { name: 'Étapes du projet' }).locator(sel) };
  await expect(etapes.locator('[aria-current="step"]')).toContainText('Cadrage');

  // 3. Éléments : un livrable, deux actions ; cartes du Kanban ; vues.
  await ongletProjet(page, 'Livrables', { exact: true });
  await page.getByRole('button', { name: '+ Livrable' }).click();
  await dialog().getByLabel('Titre').fill('Note d’objectifs');
  await dialog().getByRole('button', { name: 'Créer' }).click();
  await expect(dialog()).toBeHidden();
  await controlerEcran(page, 'Liste des livrables');
  await ongletProjet(page, 'Actions', { exact: true });
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog().getByLabel('Titre').fill('Recenser les boîtes aux lettres');
  await dialog().getByLabel('Responsable', { exact: true }).fill('Alex');
  await dialog().getByLabel('Échéance').fill(today);
  await controlerEcran(page, 'Fenêtre de création d’une action');
  await fenetreOuverteVisible(page, 'Fenêtre de création d’une action');
  await dialog().getByRole('button', { name: 'Créer' }).click();
  await expect(dialog()).toBeHidden();
  await controlerEcran(page, 'Liste des actions');
  await expect(page.locator('tr[data-item-ref="A-1"]')).toContainText('Recenser les boîtes aux lettres');

  await ongletProjet(page, 'Kanban', { exact: true });
  const colonne = page.locator('.kanban-col[aria-label="Colonne À faire"]');
  await colonne.getByRole('button', { name: '+ Ajouter une carte' }).click();
  await page.getByLabel('Titre de la carte').fill('Préparer le calendrier de bascule');
  await page.keyboard.press('Enter');
  await expect(colonne.locator('.kanban-card[data-item-ref="A-2"]')).toContainText('Préparer le calendrier de bascule');
  await page.keyboard.press('Escape');
  await controlerEcran(page, 'Kanban');
  await shot(page, 'w3-1-04-kanban');
  await ongletProjet(page, 'Planning', { exact: true });
  await expect(page.locator('.timeline-row[data-item-ref="A-1"]')).toBeVisible();
  await controlerEcran(page, 'Planning');
  await ongletProjet(page, 'Calendrier', { exact: true });
  await expect(page.locator(`td[data-date="${today}"] [data-item-ref="A-1"]`)).toContainText('Recenser les boîtes aux lettres');
  await controlerEcran(page, 'Calendrier');
  await shot(page, 'w3-1-05-calendrier');
  // Clavier : Entrée ouvre la fenêtre depuis le bouton, Tab reste dans la fenêtre, Échap la ferme et rend le focus.
  await ongletProjet(page, 'Actions', { exact: true });
  const plus = page.getByRole('button', { name: '+ Action' });
  await plus.focus();
  await page.keyboard.press('Enter');
  await expect(dialog()).toBeVisible();
  await expect(dialog().getByLabel('Titre')).toBeFocused();
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    expect(await dialog().evaluate((d) => d.contains((globalThis as unknown as { document: { activeElement: unknown } }).document.activeElement as never)), 'Tab sort de la fenêtre').toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog()).toBeHidden();
  await expect(plus).toBeFocused();

  // 4. Étapes et points de validation : jalon refusé (motif), puis validé sans exception.
  await ongletProjet(page, 'Étapes et jalons', { exact: true });
  await controlerEcran(page, 'Étapes et jalons');
  await shot(page, 'w3-1-06-etapes-jalons');
  await expect(page.locator('.check-ko').first()).toContainText('Au moins un livrable du cadrage est validé.');
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await controlerEcran(page, 'Décision du jalon');
  await fenetreOuverteVisible(page, 'Décision du jalon');
  await dialog().getByRole('radio', { name: 'Refusé' }).check();
  // Un refus sans motif : le bouton reste inactif ; l'écran dit pourquoi.
  await expect(dialog().getByRole('button', { name: 'Enregistrer la décision' })).toBeDisabled();
  await dialog().getByLabel('Motif du refus').fill('Objectifs à reformuler');
  await dialog().getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(page.locator('.decision-history')).toContainText('Objectifs à reformuler');
  await page.locator('.check-failing').getByRole('button', { name: /Note d’objectifs/ }).click();
  await dialog().getByRole('button', { name: 'Validé' }).click();
  await dialog().getByRole('button', { name: 'Annuler' }).click();
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await dialog().getByRole('radio', { name: 'Validé', exact: true }).check();
  await dialog().getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(etapes.locator('[aria-current="step"]')).toContainText('Réalisation');
  await controlerEcran(page, 'Étape Réalisation');
  // 5. Document généré depuis un modèle (modèle d'exemple proposé par l'onglet Documents).
  await ongletProjet(page, 'Documents', { exact: true });
  await controlerEcran(page, 'Documents (vide)');
  await shot(page, 'w3-1-07-documents');
  const offre = page.locator('[data-example-model="offer"]');
  await offre.getByRole('button', { name: 'Ajouter le modèle d’exemple' }).click();
  const generer = page.getByRole('dialog', { name: 'Générer un document' });
  await expect(generer).toBeVisible();
  await controlerEcran(page, 'Générer un document');
  await fenetreOuverteVisible(page, 'Générer un document');
  await generer.getByLabel('Titre du document').fill('Suivi de la bascule');
  await generer.getByRole('button', { name: 'Générer', exact: true }).click();
  await expect(generer).toBeHidden();
  await expect(page.locator('.documents-row')).toHaveCount(1);
  await controlerEcran(page, 'Document généré');
  await shot(page, 'w3-1-08-document-genere');

  // 6. Réunion préparée et tenue (sans enregistrement) : ordre du jour, notes, deux propositions, examen.
  await ongletProjet(page, 'Réunions', { exact: true });
  await expect(page.getByText('Aucune réunion pour l’instant')).toBeVisible();
  await controlerEcran(page, 'Réunions (vide)');
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await dialog().getByLabel('Objet').fill('Comité de bascule');
  await controlerEcran(page, 'Planifier une réunion');
  await fenetreOuverteVisible(page, 'Planifier une réunion');
  await dialog().getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog()).toBeHidden();
  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await expect(r1).toBeVisible();
  await r1.getByRole('button', { name: 'Ajouter A-1 à l’ordre du jour' }).click();
  await expect(r1.locator('.meetings-agenda li').first()).toContainText('A-1 — Recenser les boîtes aux lettres');
  await r1.getByLabel('Nouveau point').fill('Date de bascule');
  await r1.getByRole('button', { name: 'Ajouter le point' }).click();
  await controlerEcran(page, 'Réunion préparée');
  await shot(page, 'w3-1-09-reunion-preparee');
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  await r1.getByLabel('Nom du participant').fill('Alex');
  await r1.getByRole('button', { name: 'Ajouter le participant' }).click();
  await expect(r1.locator('tr[data-participant="Alex"]')).toBeVisible();
  const point1 = r1.locator('li.meetings-point').nth(0);
  await point1.getByRole('textbox').fill('Alex a recensé 120 boîtes ; 12 restent à vérifier.');
  await point1.getByRole('button', { name: 'Enregistrer les notes' }).click();
  await expect(point1.getByText('Modifications non enregistrées')).toBeHidden();
  await controlerEcran(page, 'Réunion tenue (notes)');
  await shot(page, 'w3-1-10-reunion-tenue');
  await point1.getByRole('button', { name: /Proposer une action ou une décision/ }).click();
  await dialog().getByLabel('Nature de l’élément proposé').selectOption('decision');
  await dialog().getByLabel('Intitulé').fill('Basculer le 15 décembre');
  await dialog().getByRole('button', { name: 'Enregistrer la proposition' }).click();
  await expect(dialog()).toBeHidden();
  await point1.getByRole('button', { name: /Proposer une action ou une décision/ }).click();
  await dialog().getByLabel('Nature de l’élément proposé').selectOption('action');
  await dialog().getByLabel('Intitulé').fill('Vérifier les 12 boîtes restantes');
  await dialog().getByLabel('Responsable', { exact: true }).fill('Alex');
  await dialog().getByLabel('Échéance').fill(today);
  await dialog().getByRole('button', { name: 'Enregistrer la proposition' }).click();
  await expect(dialog()).toBeHidden();
  await r1.getByRole('tab', { name: /^Propositions/ }).click();
  await controlerEcran(page, 'Propositions de la réunion');
  const carteDecision = r1.locator('li.meetings-proposal[data-proposal-title="Basculer le 15 décembre"]');
  await carteDecision.getByRole('button', { name: /^Accepter/ }).first().click();
  const carteAction = r1.locator('li.meetings-proposal[data-proposal-title="Vérifier les 12 boîtes restantes"]');
  await carteAction.getByRole('button', { name: /^Accepter/ }).first().click();
  await expect(r1.locator('.meetings-produced li[data-item-ref="D-1"]')).toContainText('Basculer le 15 décembre');
  await expect(r1.locator('.meetings-produced li[data-item-ref="A-3"]')).toContainText('Vérifier les 12 boîtes restantes');
  await r1.getByRole('tab', { name: 'Compte rendu' }).click();
  await r1.getByRole('button', { name: 'Générer le brouillon' }).click();
  await expect(r1.getByLabel('Faits et échanges')).toHaveValue(/120 boîtes/);
  await controlerEcran(page, 'Compte rendu (brouillon)');
  await r1.getByRole('button', { name: 'Publier la version 1' }).click();
  await expect(r1.locator('details[data-version="1"]')).toContainText('Figée');
  await controlerEcran(page, 'Compte rendu publié');
  await shot(page, 'w3-1-11-compte-rendu', { hideNotifications: true });

  // 7. Décision prise (décideur et date), puis relance de l'application au milieu du parcours.
  await ongletProjet(page, 'Décisions', { exact: true });
  await page.getByRole('button', { name: 'Basculer le 15 décembre' }).click();
  await dialog().getByLabel('Décideur').fill('Direction des systèmes d’information');
  await dialog().getByLabel('Date de décision').fill(today);
  await controlerEcran(page, 'Fiche de la décision');
  await fenetreOuverteVisible(page, 'Fiche de la décision');
  await dialog().getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'D-1 : Prise' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog()).toBeHidden();

  // Relance au milieu du parcours : rien n'est perdu.
  await app.close();
  ({ app, page } = await launch(s));
  await fenetre(app);
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Cabinet DSI');
  await controlerEcran(page, 'Mon travail après la relance');
  await page.getByRole('button', { name: 'Déploiement messagerie' }).first().click();
  await expect(etapes.locator('[aria-current="step"]')).toContainText('Réalisation');
  await ongletProjet(page, 'Décisions', { exact: true });
  await expect(page.locator('tr[data-item-ref="D-1"]')).toContainText('Prise');
  await ongletProjet(page, 'Actions', { exact: true });
  await expect(page.locator('tr[data-item-ref="A-1"]')).toContainText('Recenser les boîtes aux lettres');
  await expect(page.locator('tr[data-item-ref="A-3"]')).toContainText('Vérifier les 12 boîtes restantes');
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  await page.locator('.meetings-meeting[data-meeting-ref="R-1"]').getByRole('tab', { name: 'Compte rendu' }).click();
  await expect(page.locator('details[data-version="1"]')).toContainText('Figée');
  await ongletProjet(page, 'Documents', { exact: true });
  await expect(page.locator('.documents-row')).toHaveCount(1);

  // Balayage des onglets du projet et des rubriques du menu, à 1366 × 768 : mots, débordement, focus visible.
  for (const nom of ['Tableau de bord', 'Livrables', 'Changements', 'Références', 'Dépendances', 'Registre des réunions', 'Fiche projet', 'Historique', 'Éléments supprimés', 'Imports', 'Communications']) {
    await ongletProjet(page, nom, { exact: true });
    await expect(page.getByRole('tab', { name: nom, exact: true })).toHaveAttribute('aria-selected', 'true');
    await controlerEcran(page, `Onglet « ${nom} »`);
  }
  await ongletProjet(page, 'Tableau de bord', { exact: true });
  await page.getByRole('tab', { name: 'Tableau de bord', exact: true, selected: true }).focus();
  await page.keyboard.press('Tab');
  await focusVisible(page, 'Onglets du projet');
  for (const rubrique of ['Réunions', 'Enregistrements', 'Modèles de documents', 'Méthodes', 'Sauvegarde et restauration', 'Portefeuille', 'Formats pris en charge', 'Mes jours de travail', 'Aide']) {
    await nav().getByRole('button', { name: rubrique, exact: true }).click();
    await expect(page.getByRole('heading', { name: rubrique, level: 1 }).or(page.getByRole('heading', { name: rubrique }).first())).toBeVisible();
    // « Méthodes » est l'écran des auteurs de méthodes (audité par AUD-1) : sa colonne « Clé » montre la clé de la méthode.
    await controlerEcran(page, `Rubrique « ${rubrique} »`, { tolere: rubrique === 'Méthodes' ? [/builtin\./] : [] });
  }
  // « Mon travail » avec un projet actif : la réunion de la semaine y figure (rien n'est attribué à Camille : tous les projets).
  await nav().getByRole('button', { name: 'Mon travail', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await expect(page.getByText('R-1 Comité de bascule')).toBeVisible();
  await controlerEcran(page, 'Mon travail (projet actif)');
  await shot(page, 'w3-1-17-mon-travail');
  await nav().getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Déploiement messagerie' }).first().click();

  // 8. Jalon passé par exception justifiée (une action reste ouverte), puis jalon de clôture validé.
  await ongletProjet(page, 'Étapes et jalons', { exact: true });
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await controlerEcran(page, 'Jalon de Réalisation');
  await dialog().getByRole('radio', { name: 'Passage par exception justifiée' }).check();
  await expect(dialog().getByRole('button', { name: 'Enregistrer la décision' })).toBeDisabled();
  await dialog().getByLabel('Motif de l’exception justifiée').fill('Bascule imposée par la fin du contrat actuel');
  await dialog().getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(etapes.locator('[aria-current="step"]')).toContainText('Clôture');
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await dialog().getByRole('radio', { name: 'Validé', exact: true }).check();
  await dialog().getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(page.getByText('Toutes les étapes sont passées')).toBeVisible();
  await controlerEcran(page, 'Toutes les étapes passées');
  await shot(page, 'w3-1-12-etapes-passees');

  // 9. Clôture : les actions ouvertes bloquent, on les termine, puis bilan.
  await ongletProjet(page, 'Fiche projet', { exact: true });
  const cloture = page.locator('.closure-panel');
  await controlerEcran(page, 'Fiche projet avant la clôture');
  await shot(page, 'w3-1-13-cloture-bloquee');
  for (const ref of ['A-1', 'A-2', 'A-3']) {
    await cloture.getByRole('button', { name: new RegExp(`^${ref} `) }).click();
    await dialog().getByRole('button', { name: 'Terminée', exact: true }).click();
    await dialog().getByRole('button', { name: 'Annuler' }).click();
    await expect(dialog()).toBeHidden();
  }
  await expect(cloture.locator('.check-ko')).toHaveCount(0);
  await cloture.getByRole('button', { name: 'Clôturer le projet…' }).click();
  await controlerEcran(page, 'Clôture du projet');
  await fenetreOuverteVisible(page, 'Clôture du projet');
  await dialog().getByLabel('Bilan de clôture').fill('Messagerie basculée ; 12 boîtes vérifiées après coup.');
  await dialog().getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(cloture.getByRole('heading', { name: /Clôture du projet/ })).toContainText('Clôturé');
  await expect(page.getByRole('button', { name: /^\+ / })).toHaveCount(0);
  await controlerEcran(page, 'Projet clôturé');
  await shot(page, 'w3-1-14-cloture');

  // 10. Archivage, puis recherche globale, Journal et « Mon travail ».
  await cloture.getByRole('button', { name: 'Archiver' }).click();
  await expect(cloture.getByRole('heading', { name: /Clôture du projet/ })).toContainText('Archivé');
  await controlerEcran(page, 'Projet archivé');
  // Témoin de l'étape 11 : sous le compte qui peut écrire, le même écran offre « Sortir des archives » (le compte en lecture ne l'aura pas).
  await expect(cloture.getByRole('button', { name: 'Sortir des archives' })).toBeVisible();
  await expect(cloture.getByText('Vous n’avez pas le droit de sortir le projet des archives.')).toHaveCount(0);
  await nav().getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(page.locator('.project-card', { hasText: 'Déploiement messagerie' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Archivés', exact: true }).click();
  await expect(page.locator('.project-card', { hasText: 'Déploiement messagerie' })).toContainText('Archivé');
  await controlerEcran(page, 'Liste des projets archivés');

  const titre = 'Chercher dans les projets, les cartes et les réunions';
  await nav().getByRole('button', { name: 'Rechercher', exact: true }).click();
  const recherche = page.getByRole('dialog', { name: titre });
  await recherche.getByRole('combobox', { name: titre }).fill('bascule');
  await expect(recherche.getByRole('listbox').getByRole('option').first()).toBeVisible();
  await controlerEcran(page, 'Recherche globale');
  await shot(page, 'w3-1-15-recherche');
  await page.keyboard.press('Escape');

  await nav().getByRole('button', { name: 'Journal', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Journal' })).toBeVisible();
  // Le Journal dit « issu de la réunion » pour le lien de la réunion (g47) : plus aucune tolérance sur l'écran principal.
  await controlerEcran(page, 'Journal');
  // Détail des événements du parcours (jalons, clôture, archivage, document, réunion) : mots lisibles, rien de technique.
  // Les détails s'ouvrent sur place : on ouvre les trente plus récents d'un coup, puis on lit l'écran.
  const lignes = page.locator('tbody tr').filter({ has: page.getByRole('button', { name: /Détail/ }) });
  const n = Math.min(await lignes.count(), 30);
  for (let i = n - 1; i >= 0; i--) await lignes.nth(i).getByRole('button', { name: /Détail/ }).click();
  // Le bloc « Données de l’événement » du Journal est un JSON brut voulu (audit technique) : voir Demande 2 de la fiche.
  // Tolérances nommées (W4-7, règle « identifiant » ajoutée au contrôle) :
  //  - la ligne « Identifiant de l’élément : … · Événement … » en bas de chaque détail est ignorée par son sélecteur : détail
  //    technique voulu pour la corrélation, à confirmer par le propriétaire (W3-4, Demande D3) ;
  //  - « agenda.<identifiant>.notes » (nom de champ de la réunion écrit brut dans le détail) : Journal lisible, lot W4-1.
  expect(n, 'des détails du Journal sont ouverts').toBeGreaterThan(0);
  await controlerEcran(page, 'Journal, détails ouverts des trente derniers événements', { ignorer: '.history-audit-json, .history-audit-detail-body > p.muted.small:last-child', tolere: [/agenda\.[0-9a-f-]+\.notes/, /status|closed|archived|a_faire|terminee|a_instruire|currentPhase|date_decision/] });
  await shot(page, 'w3-1-18-journal-details');
  await nav().getByRole('button', { name: 'Mon travail', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await controlerEcran(page, 'Mon travail (projet archivé)');

  // 11. Un compte en lecture sur le projet archivé (décor par l'API : la grille des droits est hors périmètre de ce lot ;
  // le passage en équipe et le changement de compte se font à l'écran).
  await nav().getByRole('button', { name: 'Membres et rôles', exact: true }).click();
  await passerEnEquipe(page);
  const lecteur = await appel<{ id: string }>(page, 'access.createAccount', { name: 'Lou Lecture' });
  const role = await appel<{ id: string }>(page, 'access.createRole', {
    name: 'Lecture seule',
    permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }],
  });
  await appel(page, 'access.assign', { accountId: lecteur.id, roleId: role.id, scope: { kind: 'workspace' } });
  await page.getByLabel('Choisir mon compte').selectOption({ label: 'Lou Lecture' });
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  await expect(page.getByTestId('access-current-account')).toHaveText('Lou Lecture');
  await nav().getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Archivés', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Déploiement messagerie' }).click();
  await expect(page.getByRole('heading', { name: /Déploiement messagerie/ })).toBeVisible();
  // Les boutons « + … » et « + Ajouter une carte » manquent à tout compte sur un projet archivé (statut du projet, pas droit du
  // compte) : ces attentes ne prouvent rien du compte en lecture. Ce qui lui est propre est vérifié sur la fiche : la note du refus
  // (qui n'apparaît qu'une fois les droits lus) et l'absence de « Sortir des archives », offert à Camille à l'étape 10.
  await expect(page.getByRole('button', { name: /^\+ / })).toHaveCount(0);
  await ongletProjet(page, 'Actions', { exact: true });
  await expect(page.locator('tr[data-item-ref="A-1"]')).toContainText('Recenser les boîtes aux lettres');
  await controlerEcran(page, 'Projet archivé vu par un compte en lecture');
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card[data-item-ref="A-1"]')).toBeVisible();
  await expect(page.getByRole('button', { name: '+ Ajouter une carte' })).toHaveCount(0);
  await controlerEcran(page, 'Kanban archivé vu par un compte en lecture');
  await ongletProjet(page, 'Fiche projet', { exact: true });
  await expect(page.locator('.closure-panel')).toContainText('Vous n’avez pas le droit de sortir le projet des archives.');
  await expect(page.locator('.closure-panel').getByRole('button', { name: 'Sortir des archives' })).toHaveCount(0);
  await expect(page.locator('.closure-panel').getByRole('button', { name: 'Rouvrir le projet…' })).toHaveCount(0); // jamais offert sur un projet archivé, quel que soit le compte
  await controlerEcran(page, 'Fiche du projet archivé en lecture');
  await shot(page, 'w3-1-16-lecture-archive');
  await app.close();
});

test('W3-1 erreurs : refus rencontrés par un chef de projet, dits en français et utiles', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await fenetre(app);
  const dialog = () => page.getByRole('dialog');
  await page.getByLabel('Nom de l’espace').fill('Erreurs');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Erreurs'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Erreurs');
  await page.getByRole('button', { name: 'Créer mon premier projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  // Nom vide ou blanc : le bouton reste inactif ; le nom est signalé obligatoire.
  const creer = page.getByRole('button', { name: 'Créer le projet' });
  await expect(creer).toBeDisabled();
  await expect(page.getByLabel('Nom du projet')).toHaveAttribute('required', '');
  await page.getByLabel('Nom du projet').fill('   ');
  await expect(creer).toBeDisabled();
  await page.getByLabel('Nom du projet').fill('Projet d’essai');
  await page.getByRole('button', { name: 'Paramètres avancés' }).click();
  await page.getByLabel('Code du projet').fill('ES');
  await creer.click();
  await expect(page.getByRole('heading', { name: /Projet d’essai/ })).toBeVisible();
  // Action : échéance avant le début → refus dit en français, la fenêtre reste ouverte avec la saisie.
  await ongletProjet(page, 'Actions', { exact: true });
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog().getByLabel('Titre').fill('Essai');
  await dialog().getByLabel('Début').fill('2026-12-10');
  await dialog().getByLabel('Échéance').fill('2026-12-01');
  await dialog().getByRole('button', { name: 'Créer' }).click();
  await expect(dialog().getByText('L’échéance ne peut pas précéder la date de début.').first()).toBeVisible();
  await expect(dialog().getByLabel('Titre')).toHaveValue('Essai');
  await controlerEcran(page, 'Refus d’une échéance avant le début');
  // Échap sur une saisie non enregistrée : la question « Quitter sans enregistrer ? » protège la saisie.
  await page.keyboard.press('Escape');
  const quitter = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
  await expect(quitter).toBeVisible();
  await expect(quitter).toContainText('Des modifications ne sont pas enregistrées.');
  await page.keyboard.press('Escape');
  await expect(quitter).toBeHidden();
  await expect(dialog().getByLabel('Titre')).toHaveValue('Essai');
  await dialog().getByRole('button', { name: 'Annuler' }).click();
  await quitter.getByRole('button', { name: /Quitter|Abandonner|Oui/ }).click();
  await expect(dialog()).toBeHidden();
  // Code de projet déjà pris.
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Second projet');
  await page.getByRole('button', { name: 'Paramètres avancés' }).click();
  await page.getByLabel('Code du projet').fill('ES');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByText('Le code projet « ES » est déjà utilisé.').first()).toBeVisible();
  await controlerEcran(page, 'Refus d’un code de projet déjà pris');
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' }).getByRole('button', { name: 'Abandonner les modifications' }).click();
  // Réunion sans objet ; recherche d'une seule lettre.
  await page.getByRole('button', { name: 'Projet d’essai' }).first().click();
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await dialog().getByLabel('Objet').fill('');
  await expect(dialog().getByRole('button', { name: 'Planifier' })).toBeDisabled();
  await dialog().getByRole('button', { name: 'Annuler' }).click();
  await expect(dialog()).toBeHidden();
  const titre = 'Chercher dans les projets, les cartes et les réunions';
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Rechercher', exact: true }).click();
  const recherche = page.getByRole('dialog', { name: titre });
  await recherche.getByRole('combobox', { name: titre }).fill('e');
  await expect(recherche).toContainText('Tapez au moins deux lettres.');
  await recherche.getByRole('combobox', { name: titre }).fill('zzzzqqqq');
  await expect(recherche.getByRole('status')).toContainText(/Aucun résultat|Rien/);
  await controlerEcran(page, 'Recherche sans résultat');
  await app.close();
});

test('W3-1 clavier : chaque contrôle atteint par Tab a un focus visible (écrans du parcours)', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await fenetre(app);
  const dialog = () => page.getByRole('dialog');
  await page.getByLabel('Nom de l’espace').fill('Clavier');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Clavier'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Clavier');
  await page.getByRole('button', { name: 'Créer mon premier projet' }).click();
  await page.getByRole('radio', { name: /Méthode par phases/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Essai clavier');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Actions', { exact: true });
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog().getByLabel('Titre').fill('Première action');
  await dialog().getByRole('button', { name: 'Créer' }).click();
  await expect(dialog()).toBeHidden();

  const parcourir = async (libelle: string, max = 70) => {
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    const sans: string[] = [];
    for (let i = 0; i < max; i++) {
      await page.keyboard.press('Tab');
      // Les contours se dessinent en fondu (`transition: all`) : on laisse la transition finir avant de mesurer.
      await page.waitForTimeout(150);
      const m = (await page.evaluate(`(() => {
        const e = document.activeElement;
        if (!e || e === document.body) return null;
        // Un champ de date garde le focus sur ses trois parties (jour, mois, année) : Chromium ne rend « focus-visible » que sur certaines ; non mesurable ici.
        if (e.tagName === 'INPUT' && e.getAttribute('type') === 'date') return null;
        const c = getComputedStyle(e);
        const r = e.getBoundingClientRect();
        return { nom: (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 40), role: e.getAttribute('role') || e.tagName, ok: (c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0) || c.boxShadow !== 'none', vu: r.width > 0 && r.height > 0 };
      })()`)) as { nom: string; role: string; ok: boolean; vu: boolean } | null;
      if (m && m.vu && !m.ok) sans.push(`${m.role} « ${m.nom} »`);
    }
    expect(sans, `${libelle} : contrôles sans focus visible`).toEqual([]);
  };
  for (const onglet of ['Actions', 'Kanban', 'Calendrier', 'Étapes et jalons', 'Réunions', 'Documents', 'Fiche projet']) {
    await ongletProjet(page, onglet, { exact: true });
    await parcourir(`Onglet « ${onglet} »`);
  }
  await app.close();
});

/**
 * Demandes de W3-1 : défauts prouvés, dont le correctif dépasse le cadre du lot (plus de deux fichiers de `src` ou
 * décision de présentation). Chaque essai est marqué `test.fixme` avec sa raison ; il a été constaté rouge avant d'être marqué.
 * Décor par l'API (clôture et archivage d'un projet) : il n'est pas ce que l'essai prouve.
 */
async function espaceAvecProjetArchive(nom: string) {
  const s = sandbox();
  const { app, page } = await launch(s);
  await fenetre(app);
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, nom));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
  const projet = await appel<{ id: string }>(page, 'projects.create', { name: 'Migration terminée', methodKey: 'builtin.simple', fields: {} });
  const detail = await appel<{ project: { rev: number } }>(page, 'projects.get', { id: projet.id });
  const clos = await appel<{ rev: number }>(page, 'projects.close', { id: projet.id, rev: detail.project.rev, kind: 'approved', comment: 'Fini' });
  await appel(page, 'projects.archive', { id: projet.id, rev: clos.rev });
  return { app, page };
}

test('Demande 1 : « Mon travail » ne dit pas « Aucun projet » ni « premier projet » quand tous les projets sont clôturés ou archivés', async () => {
  // Corrigé par W4-6 (D-222). Seuls deux essais épinglent le titre « Aucun projet pour l’instant » (tranche1.spec.ts:29 et
  // ux-personnalisation.spec.ts:45), tous deux sur un espace sans aucun projet : ils restent verts.
  const { app, page } = await espaceAvecProjetArchive('Un projet archivé');
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Mon travail', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await expect(page.getByText('Aucun projet pour l’instant')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Créer mon premier projet' })).toHaveCount(0);
  // Le bouton mène à « Projets » ouvert sur « Tous » : le projet archivé est là, sans autre choix (W5-1-D1, intégration g48).
  await page.getByRole('button', { name: 'Voir mes projets clôturés ou archivés' }).click();
  const filtres = page.getByRole('group', { name: 'Filtrer les projets' });
  await expect(filtres.getByRole('button', { name: 'Tous', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Migration terminée').first()).toBeVisible();
  await app.close();
});

test('Demande 2 : le détail d’un événement du Journal écrit « Statut closed → archived », pas « Clôturé → Archivé »', async () => {
  // Corrigé par W4-1 (D-222) : `JournalPage.tsx` libelle champs et valeurs avec la méthode du projet (`journal-labels.ts`).
  const { app, page } = await espaceAvecProjetArchive('Journal brut');
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Journal', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Journal' })).toBeVisible();
  const ligne = page.locator('tbody tr').filter({ hasText: 'Archivage' }).first();
  await ligne.getByRole('button', { name: /Détail/ }).click();
  const detail = page.locator('.history-audit-detail table').first();
  await expect(detail).toContainText('Archivé');
  await expect(detail).not.toContainText('archived');
  await expect(detail).not.toContainText('status');
  await app.close();
});
