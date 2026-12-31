# Accessibilité de Project OS Desktop

État au 31/12/2026. Ce document prépare le contrôle par une personne (constat DSA-08 de l'audit du 21/12/2026).

**Project OS n'est pas déclaré conforme.** Aucun contrôle complet selon le RGAA (référentiel général d'amélioration de
l'accessibilité) n'a été mené par une personne. Un premier essai avec un vrai lecteur d'écran a été fait le 30/12/2026, avec
Orca sous Linux ; aucun n'a été fait sous Windows. Les mesures automatiques ci-dessous ne trouvent qu'une partie des défauts.
Une déclaration officielle revient à une personne, après un contrôle complet et un essai sous Windows.

## Ce qui est vérifié automatiquement

Chaque ligne est un parcours joué dans l'application assemblée.

| Sujet | Ce que le parcours vérifie | Essai |
| --- | --- | --- |
| Contraste, noms lus, rôles | Aucun défaut grave relevé par axe (WCAG 2.1, A et AA), en clair et en sombre ; aucun titre sauté, aucun en-tête de tableau vide | `tests/e2e/acc-ecrans-principaux.spec.ts` |
| Écrans remplis, menus et fenêtres ouverts | Même mesure sur un espace peuplé | `tests/e2e/acc-donnees-realistes.spec.ts` |
| Place du clavier après un geste | Le clavier reste où il était après un changement de statut ou une vérification | `tests/e2e/acc-focus-apres-geste.spec.ts` |
| Zoom de 150, 200 et 400 % | Rien ne dépasse de côté, dans un projet et dans les cinq parties ; la première carte est visible à 200 % ; cibles d'au moins 24 px à 200 et 400 % | `tests/e2e/audit2112-accessibilite.spec.ts` |
| Repères, titres, couleurs forcées, taille du texte | Rubrique ouverte visible sans la couleur, titre de fenêtre par rubrique, barres et retards visibles en contraste élevé | `tests/e2e/audit2112-accessibilite.spec.ts` |
| Clavier et annonces | L'écran ouvert ou la fiche ouverte prend le clavier sur son titre ; les flèches passent d'une carte à l'autre ; une demande de confirmation lit aussi son explication ; une erreur est reliée à son champ et dite une seule fois | `tests/e2e/d1313-clavier-et-lecture.spec.ts` |
| Clavier et annonces, suite | L'ajout rapide dit ce qui est créé ; un bouton qui se grise pendant son travail garde le clavier ; fermer une fiche par « Tableur » ou « À côté » rend le clavier à sa ligne ; une longue fenêtre de suppression lit la phrase qui dit ce qui sera perdu | `tests/e2e/d1518-clavier-et-lecture.spec.ts`, `tests/e2e/d1385-fiche-suivante-a-cote.spec.ts` |
| PDF produits | Le fichier est balisé, dans sa langue, avec ses titres et ses signets | `tests/e2e/print-port.spec.ts` |
| Word produits | Compte rendu, procès-verbal et fiche du registre ont de vrais titres ; chaque fichier dit sa langue | `tests/unit/d1515-fichiers-titres-langue.test.ts` |
| Clavier | Ordre de la barre du haut, un arrêt par colonne de cartes, diagramme nommé, raccourcis | `tests/e2e/audit2112-accessibilite.spec.ts` |

## Limites connues

- Aucun essai avec un lecteur d'écran de Windows (NVDA, JAWS, Narrateur). Orca, sous Linux, a servi une fois.
- Les couleurs forcées sont simulées par le moteur d'affichage. Les thèmes de contraste de Windows restent à regarder.
- Champ de date : le format affiché (« jj/mm/aaaa ») dépend de Windows et reste à vérifier sur un vrai poste.
- Diagramme de Gantt : le dessin se fait défiler au clavier, mais les éléments se déplacent depuis la liste placée dessous.
- Un schéma dessiné et une carte de tableau blanc se lisent par leur plan en texte.
- Documents produits : le balisage des PDF, les titres et la langue des Word sont vérifiés, pas leur lecture par un lecteur d'écran. Aucun PDF n'est déclaré PDF/UA.
  Les fichiers Excel et PowerPoint ne sont pas mesurés.

## Grille de contrôle RGAA sur dix écrans

À remplir par la personne qui contrôle, avec le RGAA 4.1.2 (13 thèmes, 106 critères). Écrire dans chaque case : **C**
(conforme), **NC** (non conforme, avec le numéro du critère), **NA** (sans objet). Une case vide n'est pas contrôlée.

Les dix écrans :

1. Accueil : créer ou ouvrir un espace
2. Mon travail
3. Projets, avec la fenêtre « Nouveau projet »
4. Projet, Tableau de bord
5. Projet, Actions (liste), avec la fiche d'un élément ouverte
6. Projet, Kanban
7. Projet, Planning (frise puis Gantt)
8. Projet, RAID
9. Réunion et son compte rendu
10. Paramètres, Apparence et Sauvegarde

| Thème du RGAA | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1. Images | | | | | | | | | | |
| 2. Cadres | | | | | | | | | | |
| 3. Couleurs | | | | | | | | | | |
| 4. Multimédia | | | | | | | | | | |
| 5. Tableaux | | | | | | | | | | |
| 6. Liens | | | | | | | | | | |
| 7. Scripts | | | | | | | | | | |
| 8. Éléments obligatoires | | | | | | | | | | |
| 9. Structuration de l'information | | | | | | | | | | |
| 10. Présentation de l'information | | | | | | | | | | |
| 11. Formulaires | | | | | | | | | | |
| 12. Navigation | | | | | | | | | | |
| 13. Consultation | | | | | | | | | | |

Pour chaque « NC », noter dessous : écran, critère, ce qui gêne, qui est gêné, gravité.

| Écran | Critère | Constat | Personnes gênées | Gravité |
| --- | --- | --- | --- | --- |
| | | | | |

Personne qui a contrôlé : … Date : … Version de l'application : …

## Parcours avec NVDA, en cinq gestes

NVDA est un lecteur d'écran gratuit pour Windows. Compter une heure, sur un espace d'essai et sans vraies données.

### Préparation

1. Installer NVDA depuis le site de NV Access, puis le lancer. Régler la voix en français.
2. Noter la version de NVDA, de Windows et de Project OS (Aide, onglet « Nouveautés »).
3. Éteindre l'écran ou se tourner : le but est d'entendre, pas de voir.
4. Touches utiles : Tab avance, Maj + Tab recule, H va au titre suivant, T au tableau suivant, Inser + F7 liste les titres et les
   boutons, Inser + T lit le titre de la fenêtre, Ctrl fait taire la voix.
5. Dans l'application, décocher la case « Touches f, x, e, d et l » de la fenêtre « Filtrer » du Kanban, cochée au départ : ces
   lettres servent à NVDA.

### Les gestes

| Geste | À faire | À entendre | Résultat |
| --- | --- | --- | --- |
| 1. Ouvrir | Ouvrir un espace, puis un projet depuis « Projets » | Le nom de chaque champ, l'erreur d'un mot de passe refusé, puis « Tableau de bord » et le nom du projet dans le titre de la fenêtre | |
| 2. Se repérer | Aller de « Kanban » à « Planning » par le menu de gauche, puis masquer et montrer le menu | La rubrique ouverte (« page courante »), l'annonce de la nouvelle rubrique, l'état du bouton « Menu » (réduit, développé) | |
| 3. Créer et remplir | Créer une action avec Ctrl + N, lui donner un titre, une personne et une échéance | Le nom et l'aide de chaque champ, la date en français, la confirmation d'enregistrement | |
| 4. Déplacer une carte | Au Kanban, passer d'une carte à l'autre avec les flèches, puis la changer de colonne avec Alt + flèche droite | Le numéro et le titre de la carte, puis sa nouvelle colonne et sa place | |
| 5. Lire un tableau | Dans « RAID », lire la matrice et la liste des risques avec Ctrl + Alt + flèches | Le titre du tableau, puis l'en-tête de ligne et de colonne de chaque case | |

Au geste 4, NVDA doit être en mode formulaire pour laisser passer les flèches. Inser + Espace change de mode. Noter s'il a fallu
le faire à la main.

Pour chaque geste, noter : réussi seul, réussi avec peine, ou impossible. Écrire la phrase entendue quand elle surprend.

## Après le contrôle

- Ouvrir une demande par défaut trouvé, avec l'écran, le geste et la phrase entendue.
- Mettre à jour ce document et la ligne « Accessibilité » de `docs/STATUS.md`.
- La déclaration d'accessibilité s'écrit ensuite, par la personne responsable, avec le taux obtenu.
