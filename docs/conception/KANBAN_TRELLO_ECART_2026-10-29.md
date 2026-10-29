# Kanban : l'écart avec Trello (29 octobre 2026)

Document de conception pour le propriétaire. Il suit la décision D-62 : le Kanban reprend les fonctionnalités de Trello et son mode de fonctionnement. On reprend les fonctions et l'ergonomie, jamais la marque, les textes, les images ni le code.

Statut : proposition. Rien n'a été essayé à l'écran. **Réponses du propriétaire le 29 octobre : voir D-64** (« Archiver » seul mot restaurable ; un tableau par projet plus un tableau libre sans projet ; colonnes libres partout, indépendantes des étapes de la méthode ; ordre T1 à T12 accepté). La réponse sur les colonnes impose une tranche préalable K-LIBRE avant T1.

## En bref

- Nous avons déjà l'essentiel du geste quotidien : ajout rapide de cartes, ordre manuel, colonnes libres, étiquettes de couleur, filtres, limite de cartes, commentaires, pièces jointes, corbeille, vues Liste, Planning et Calendrier.
- Le plus gros manque n'est pas une fonction isolée : la carte du « Tableau libre » n'a ni échéance, ni responsable, ni case Terminé. Sans cela, la moitié des filtres, des vues et des rappels ne servent à rien sur le tableau qui ressemble le plus à Trello.
- Il manque aussi une porte d'entrée : pas de menu du tableau, pas de menu de colonne. Copier, trier, archiver, replier y seraient rangés.
- Il manque tout ce qui réutilise du contenu : copier une carte, une colonne, un tableau, faire des modèles. Il n'y a pas non plus de « Archiver » distinct de « Supprimer ».
- Il manque la recherche sur tous les projets et toute l'automatisation (boutons, règles, cartes qui se répètent).
- Les fonctions de collaboration (mentions, notifications, votes, observateurs) servent surtout à plusieurs. Je les reporterais après le partage de projet (D-61).
- Ce qui dépend d'un service en ligne, d'un abonnement ou d'une boutique d'extensions n'est pas repris (voir plus bas).
- Je recommande de commencer par : (1) la case Terminé (D3, déjà décidée) avec un « Tableau libre » 1.1.0 (échéance, responsable) et un bouton « Nouveau tableau » ; (2) le menu du tableau et de la colonne ; (3) les filtres complets ; (4) « Archiver » et les copies.

## Comment lire les tableaux

Statut : **déjà là** / **en partie** / **à faire** / **à ne pas faire**. Utilité pour vous : haute, moyenne ou basse (pour un chef de projet qui travaille seul d'abord).
Les 228 fonctions relevées sont regroupées ici. Le détail ligne à ligne reste dans l'audit de la session.

## 1. Tableaux

| Fonction | Statut | Ce qui manque | Utilité |
|---|---|---|---|
| Créer un tableau | en partie | Il faut passer par l'assistant « Nouveau projet » et choisir une méthode. Pas de création en un geste (un nom, Entrée). | haute |
| Menu du tableau | en partie | Les fonctions sont éparpillées (Colonnes, Filtrer, Exporter, onglets du projet). Pas de point d'entrée unique. | moyenne |
| Étiquettes du tableau | déjà là | Seulement atteignables depuis une carte, pas depuis le tableau. | haute |
| Fermer, rouvrir | en partie | Existe (clôture avec bilan, réouverture avec motif) mais loin du tableau : il faut ouvrir la fiche du projet. | haute |
| Supprimer définitivement un tableau | à ne pas faire | Contraire à la règle « rien n'est jamais purgé » (D-60). Une corbeille de projets suffit. | basse |
| Archiver et restaurer les cartes | en partie | La corbeille existe, mais le mot « Archiver » et son geste sur la carte n'existent pas. | haute |
| Copier un tableau | à faire | Rien. À décider : on copie les cartes, pas les commentaires ni l'historique. | haute |
| Transformer en modèle, créer depuis un modèle | à faire | Seules les méthodes et leurs cartes de départ existent. Pas de « mon modèle ». | haute |
| Galerie de modèles | en partie | Bibliothèque locale de méthodes seulement. Pas de galerie de tableaux prêts. | moyenne |
| Favoris, récents, recherche par nom, liste de tous les projets | à faire | Pas d'étoile, pas de « Récents », barre latérale limitée à 12 projets, pas de recherche sur la page Projets. | haute |
| Couleur ou image de fond | à faire | Rien. Couleurs unies d'abord ; image locale plus tard ; pas de banque de photos. | basse |
| Champs personnalisés | en partie | Les types existent (dans la méthode) mais on ne peut pas en ajouter en un clic sur un tableau. | moyenne |
| Journal d'activité du tableau | en partie | Il existe (Historique, Journal) mais l'onglet n'a ni filtre « commentaires seulement » ni « afficher plus ». | moyenne |
| Exporter (JSON, CSV), imprimer | en partie | Export d'une vue en tableur et PDF : oui. Il manque colonne et étiquettes dans l'export, un export d'un seul projet et l'impression en colonnes. | moyenne |
| Visibilité, rôles, inviter | en partie | Droits plus fins que Trello, mais seulement en équipe. Pas de niveaux « Membre » ni « Lecture et commentaires » au Partage. Le partage décidé (D-61) est un prêt, pas une liste de membres. | basse |

## 2. Listes (colonnes)

| Fonction | Statut | Ce qui manque | Utilité |
|---|---|---|---|
| Ajouter une colonne | en partie | Seulement sur un tableau libre. Une méthode à étapes impose ses colonnes. | haute |
| Enchaîner la saisie de colonnes | déjà là | Rien. | moyenne |
| Renommer sur place | en partie | Le renommage passe par une fenêtre « Colonnes », pas par un clic sur le titre. | moyenne |
| Déplacer une colonne | en partie | Boutons Monter / Descendre seulement. Pas de glisser, pas de choix de position. | moyenne |
| Insérer une colonne entre deux | à faire | Toujours en fin de tableau. | basse |
| Menu de la colonne | à faire | N'existe pas. C'est la porte d'entrée de presque tout le reste. | haute |
| Limite de cartes | déjà là | Signalée en mots, jamais bloquante. Une confirmation en plus, que Trello n'a pas. | moyenne |
| Trier les cartes d'une colonne | à faire | Ordre manuel seulement. | haute |
| Replier une colonne (et tout replier) | à faire | Rien (« Masquer » est un réglage du projet, pas un repli personnel). | moyenne |
| Archiver / restaurer une colonne | en partie | « Masquer » existe sur méthode à étapes ; sur tableau libre une colonne retirée ne revient pas. | haute |
| Archiver ou déplacer toutes les cartes d'une colonne | à faire | Seulement en retirant la colonne. | moyenne |
| Copier une colonne, la déplacer vers un autre tableau | à faire | Rien. Copie dans le même projet d'abord ; entre projets plus tard. | moyenne / basse |
| Couleur d'une colonne | à faire | Rien. Réutiliser les 8 couleurs nommées des étiquettes. | basse |
| Ajouter une carte en tête de colonne | à faire | Le pied de colonne ajoute en bas seulement. | moyenne |
| Suivre une colonne | à ne pas faire isolément | Sans objet pour une personne seule ; à rattacher à « Pendant votre absence » (partage). | basse |

## 3. Cartes

| Fonction | Statut | Ce qui manque | Utilité |
|---|---|---|---|
| Ajout rapide | déjà là | Pas de collage de plusieurs lignes en plusieurs cartes. | haute |
| Glisser une carte, ordre manuel | déjà là | Rien (essai Windows prévu en dernier). | haute |
| Copier une carte | à faire | Rien. | haute |
| Déplacer vers un autre projet | à faire | Complexe (référence, étiquettes, droits). À cadrer avant de construire. | moyenne |
| Sélection multiple, actions groupées | à faire | Chaque geste vise une seule carte. | haute |
| Archiver / restaurer / supprimer | en partie | Supprimer (en corbeille, restaurable) existe ; « Archiver » en tant que tel non. Pas de suppression définitive. | haute |
| Raccourcis clavier sur la carte | en partie | Seulement Alt + flèches. | moyenne |
| Édition rapide depuis la carte | en partie | Seul le bouton Étiquettes. Titre non modifiable sur la carte. | moyenne |
| Description mise en forme | en partie | Texte brut. | moyenne |
| Étiquettes de couleur | déjà là | Visibles seulement sur le tableau (pas en Liste, Planning, Calendrier). | haute |
| Responsable(s) de la carte | en partie | Un seul responsable ; aucun sur le Tableau libre. | moyenne |
| Échéance, date de début | en partie | Existent dans les méthodes à étapes, pas dans le Tableau libre. Pas d'heure, rappel non réglable par carte. | haute |
| Case Terminé de la carte | à faire | Déjà décidée (D3), en préparation : voir plus bas, non reproposée. | haute |
| Échéance qui se répète | à faire | Rien. | haute |
| Listes à cocher | en partie | Une seule liste sans titre par carte ; pas de progression sur la carte, pas de responsable ni d'échéance par case, pas de « convertir en carte ». | haute |
| Pièces jointes | en partie | Fichiers locaux uniquement ; pas de lien web, pas d'aperçu. | haute |
| Commentaires | en partie | Texte brut ; pas de mise en forme. | haute |
| Mentions, réactions, votes, suivre une carte | à faire (plus tard) | Rien. Peu utiles seul ; utiles avec le partage. | basse |
| Modèles de carte | à faire | Rien. | haute |
| Cartes qui se répètent | à faire | Rien. Création à l'ouverture avec rattrapage dit à l'écran. | haute |
| Numéro de carte | déjà là | Rien (plus clair que chez Trello). | moyenne |
| Vieillissement des cartes | à faire | Rien. Un mot s'ajoutera à l'effet visuel. | moyenne |
| Pastilles sur la carte (description, cases, dates) | en partie | Commentaires et pièces jointes seulement. | haute |
| Couverture, autocollants | à faire (en dernier) | Rien. | basse |
| Cartes miroir | à ne pas faire | Contraire au projet autonome et au prêt à un seul écrivain. | basse |
| Localisation | en partie | Champ « Lieu » en texte possible ; pas de carte géographique. | basse |

## 4. Collaboration et suivi

| Fonction | Statut | Ce qui manque | Utilité |
|---|---|---|---|
| Rôles et droits | déjà là | Plus fins que Trello, mais seulement en équipe. Vocabulaire à simplifier. | moyenne |
| Niveaux « Membre » et « Lecture et commentaires » | à faire | Le Partage ne propose que Lecture et Modification. | moyenne |
| Ajouter une personne | en partie | Seulement des comptes d'équipe déjà créés ; rien pour une personne seule (le prêt de projet couvrira ce cas). | moyenne |
| Invités, demandes d'adhésion, lien d'invitation ouvert | à ne pas faire (tel quel) | Contraires au refus par défaut et au code à usage unique. | basse |
| Centre de notifications | en partie | « Rappels » recalcule le jour ; pas de lu / non lu, pas de notification d'autrui. | moyenne |
| Mentions, @card, @board | à faire (plus tard) | Rien. | basse |
| Surveiller | à faire (plus tard) | Rien ; le résumé « Pendant votre absence » en tiendra lieu. | basse |
| Activité de la carte | en partie | Commentaires et historique séparés ; 50 lignes sans « plus ancien ». | moyenne |
| Modifier / supprimer ses commentaires | déjà là | Pas de modération ; la ligne « supprimé » reste volontairement. | haute |
| Échéance et rappel | en partie | Rappel fixe à 3 jours ; pas « mes cartes » seulement. | haute |
| Imprimer une carte ou un tableau | en partie | Pas de PDF en colonnes ni de carte avec ses commentaires. | moyenne |
| Lien vers une carte | à faire | Rien. « Copier la référence » d'abord. | basse |
| Écrire à plusieurs en même temps | à ne pas faire | Le partage décidé est un relais à un seul écrivain à la fois (D-61). | haute (cadre) |

## 5. Vues, filtres et recherche

| Fonction | Statut | Ce qui manque | Utilité |
|---|---|---|---|
| Filtre par étiquette, personne, « sans étiquette », « sans responsable », « en retard », texte | déjà là | Texte : un seul mot exact ; pas de description ni de commentaires. | haute |
| Filtre par échéance | en partie | « Cette semaine » et « En retard » seulement. Manquent : aujourd'hui, 7 jours, ce mois, sans échéance. | haute |
| Filtre « terminée / non terminée » | à faire | Dépend de la case Terminé (D3). | haute |
| « Mes cartes » | à faire | Rien. | moyenne |
| Un filtre pour toutes les vues | à faire | Le filtre ne vaut que sur le Kanban et se perd en changeant de vue. | haute |
| Mémoire du filtre | en partie | Effacé volontairement (choix D2A). Je propose : gardé pendant la session. | moyenne |
| Recherche sur tous les projets | à faire | Rien. | haute |
| Recherche avec opérateurs, enregistrée | à faire | Rien. Cases à cocher d'abord, opérateurs ensuite. | moyenne / basse |
| Vue Calendrier | en partie | Pas de semaine, pas de glisser, « +N autres » non cliquable (défaut d'accessibilité à corriger). | haute |
| Vue Chronologie (Planning) | en partie | Pas de zoom, pas de regroupement, barres non déplaçables. | haute |
| Vue Tableau (Liste) | en partie | Sans colonne du tableau ni étiquettes. | moyenne |
| Vue Tableau de bord | en partie | Pas de répartition par colonne, échéance, personne, étiquette. | haute |
| Vues de l'espace de travail | à faire | Rien (lecture seule d'abord, avec contrôle des droits). | moyenne |
| Carte géographique | à ne pas faire | Demande un service de cartes en ligne. | basse |
| Raccourcis à une lettre, aide des raccourcis | à faire | Rien (avec un interrupteur, pour l'accessibilité). | moyenne |
| Mode compact | à faire | Rien ; Trello n'en a pas d'officiel. | basse |

## 6. Automatisation, modèles, import, intégrations

| Fonction | Statut | Ce qui manque | Utilité |
|---|---|---|---|
| Boutons de carte et de tableau | à faire | Rien. Meilleur premier pas de l'automatisation. | haute |
| Règles « quand… alors… » | à faire | Rien ; très gros chantier. | haute |
| Commandes sur échéance, commandes de calendrier | à faire | Rien ; exécution seulement quand l'application est ouverte. | moyenne / haute |
| Journal des automatisations | en partie | Le Journal existe ; la couche « par la règle X » non. | moyenne |
| Modèles de tableau et de carte, copies | à faire | Voir Tableaux et Cartes. | haute |
| Import | déjà là | L'import (CSV, tableur, 9 outils) dépasse Trello ; pas de colonne ni d'étiquette comme cibles. | moyenne |
| Import d'un export Trello | à faire | Utile si vous avez des tableaux existants. | moyenne |
| Export JSON, CSV, impression | en partie | Voir Tableaux. | moyenne |
| Extensions | en partie | Extensions signées, hors ligne. Le code seulement sous Linux ; aucune ne peut ajouter un bouton au Kanban. | basse |
| Calendrier externe | en partie | Fichier .ics et CalDAV simulés ; pas d'adresse d'abonnement. | moyenne |
| Courriel vers carte | en partie | Lecture de sa boîte, avec validation ; pas d'adresse propre au tableau. | moyenne |
| Jira, Slack, Drive, API, connecteurs sans code | à ne pas faire pour l'instant | Services tiers ; aucun besoin avéré seul. | basse |
| Application mobile | à ne pas faire pour l'instant | Autre produit. Le travail hors ligne est déjà acquis sur le poste. | basse |

## Tranches proposées

La case Terminé (D3) est déjà décidée et en préparation : elle n'est pas reproposée. Elle sert de base aux tranches 3, 4, 8 et 12. Les coûts sont des hypothèses non calibrées [H], en dollars de séance, repères : D1A environ 13,9 $, D2A environ 17,3 $.

| N° | Tranche | Contenu | Coût [H] | Dépend de |
|---|---|---|---|---|
| T1 | Tableau libre 1.1.0 et « Nouveau tableau » | Échéance, début, responsable sur la carte ; bouton en un champ ; vues Calendrier et Planning pour ce tableau. | 10 à 20 $ | D3 (à coordonner) |
| T2 | Menu du tableau et de la colonne | Point d'entrée unique ; renommer sur place ; ajout en tête ; fermer et rouvrir depuis le menu ; étiquettes ; activité filtrée. | 15 à 30 $ | T1 |
| T3 | Filtres complets | Sans échéance, plages, terminé / non terminé, mes cartes, plusieurs mots ; un filtre pour toutes les vues ; mémoire de session ; touches f et x. | 15 à 28 $ | D3, T1 |
| T4 | Archiver | Mot « Archiver » pour cartes et colonnes ; panneau des éléments archivés ; vider une colonne ; tout déplacer ; colonne qui reçoit les nouvelles cartes au choix. | 25 à 45 $ | D3, T2 |
| T5 | Copier et modèles de carte | Copier une carte ; sélection multiple et actions groupées ; modèles de carte ; collage de plusieurs lignes. | 30 à 55 $ | T2, T4 |
| T6 | Colonnes comme on les manie | Trier une colonne ; replier ; glisser les colonnes ; insérer ; copier une colonne. | 20 à 40 $ | T2, T5 |
| T7 | Listes à cocher v2 et pastilles | Plusieurs listes ; progression sur la carte ; responsable et échéance par case ; convertir en carte ; description mise en forme. | 20 à 35 $ | T1 |
| T8 | Vues | Calendrier (semaine, « +N autres » cliquable), Planning (zoom, couloirs), répartitions du tableau de bord, étiquettes en Liste. | 20 à 35 $ | T1, T3 |
| T9 | Projets : favoris et copie | Favoris, récents, recherche par nom ; copier un tableau, modèles de tableau, galerie locale ; export d'un projet, impression en colonnes. | 35 à 65 $ | F1A (fichier du projet) |
| T10 | Recherche globale | Projets, cartes, réunions avec droits ; puis commentaires et listes à cocher ; tri des résultats. | 15 à 30 $ | T4, droits |
| T11 | Automatisation, premier palier | Socle d'événements ; boutons de carte et de tableau ; échéance qui se répète ; cartes qui se répètent à l'ouverture. | 45 à 80 $ | D3, T5 |
| T12 | Automatisation, règles | Règles sur événement ; commandes sur échéance ; journal « par la règle X » ; garde-fous (plafond, pause). | 40 à 70 $ | T11 |

Ordre recommandé : T1, T2, T3, puis T4, T5, T6 et T7 (T7 peut passer avant T6), puis T8, T9, T10, et enfin T11 et T12.
Après le partage de projet (D-61) : plusieurs personnes par carte, mentions, nouveautés depuis mon dernier passage, votes, réactions, niveaux « Membre » au Partage.
Toute table ou colonne nouvelle devra voyager dans le fichier du projet (F1A). Avant chaque lancement : procédure de contrôle des chevauchements et registre (CTRL-5).

## Ce que je ne reprendrais pas

- **Niveaux d'offre et quotas** (limite de tableaux gratuits, quota mensuel d'automatisation, restrictions payantes) : modèle commercial ; aucun abonnement dans le produit. On garde seulement un plafond de sécurité contre les boucles.
- **Tableau, espace ou profil public, lien d'invitation ouvert, demande d'adhésion** : demandent un service en ligne et contredisent le refus par défaut.
- **Notifications par courriel ou sur mobile, adresse de courriel par carte ou par tableau** : demandent un serveur toujours allumé. À la place : lecture de sa propre boîte, avec validation.
- **Photos en banque d'images, galerie communautaire de modèles** : service en ligne. À la place : image locale, galerie locale.
- **Carte géographique** : fonds de carte en ligne ou lourds, licence à évaluer.
- **Cartes miroir** : contraires au projet autonome et au prêt à un seul écrivain.
- **Annuaire d'extensions par tableau, API ouverte, connecteurs sans code, Slack, Drive** : marché d'extensions et services tiers ; pas de besoin avéré pour une personne seule.
- **Suppression définitive** : contraire à D-60 (2) et à la traçabilité ; une corbeille ou une archive suffit.
- **Application mobile** : autre produit, hors du périmètre actuel.
- Aucune marque, aucun texte, aucune image, aucun code de Trello.

## Questions pour vous

1. **Qu'est-ce qu'un « tableau » ?** Ma recommandation : un projet de méthode « Tableau libre » avec un bouton « Nouveau tableau » en un champ, sans choix de méthode. Autres voies : un second tableau dans un projet existant (cher, passe par le Studio) ou un nouvel objet distinct du projet (très cher, casse le Journal et les droits).
2. **Archiver ou supprimer ?** D-62 reprend Trello, mais D-60 (2) interdit toute suppression définitive et la clôture exige un bilan. Ma recommandation : un seul mot « Archiver » (restaurable), pas de suppression définitive, bilan de clôture réduit à une ligne. Autre voie : lever D-60 (2) plus tard, après l'export du projet.
3. **Tableaux à étapes : ajouter des colonnes comme dans Trello ?** Ma recommandation : garder les deux modes (les règles de passage distinguent ProjectOS), proposer « Tableau libre » en premier et expliquer sur le tableau à étapes comment obtenir une colonne en plus. Autre voie : colonne d'affichage rattachée à une étape (15 à 30 $, à décider après usage).
4. **Plusieurs personnes par carte ?** Ma recommandation : garder « Responsable » (un nom) et ajouter « Participants » plus tard, avec le partage. Autre voie : remplacer par une liste de membres tout de suite (15 à 25 $).
5. **Recherche sur tous les projets ?** Ma recommandation : oui, en deux temps, après « Archiver » ; d'abord projets, cartes et réunions, ensuite commentaires et cases. Autre voie : seulement compléter le filtre du tableau.
6. **Automatisation : par quoi commencer ?** Ma recommandation : boutons de carte et de tableau, puis cartes qui se répètent, puis règles. Les règles ne s'exécutent qu'à l'ouverture, sur le poste qui a fait le geste, avec « par la règle X » au Journal, un bouton Pause, et sans quota. Autre voie : ne pas faire de règles.

## Limites

- La liste de Trello a été établie le 29 octobre 2026 à partir de 228 fonctions relevées, par recherche web (résumés de pages d'aide, non relues en entier) ou par connaissance. Elle peut être en retard, surtout pour les menus, les offres et les extensions.
- Les statuts ont été établis par lecture du code et des fiches. Rien n'a été essayé à l'écran, rien n'a été lancé. Tout ce qui est « déjà là » reste « intégré Linux », jamais « vérifié ».
- Les coûts sont des hypothèses non calibrées et ne s'additionnent pas simplement (briques communes : Tableau libre 1.1.0, moteur de copie, menus, texte mis en forme).
- Les fiches D3 (case Terminé) et F1A (fichier du projet) sont en cours de rédaction : les lignes qui en dépendent sont à recouper avec elles.
- Rien n'a été trouvé en branches non intégrées pour ces fonctions, mais la recherche reste à refaire avant chaque tranche (CTRL-5).
- Non vérifiés : le stockage des préférences personnelles (favoris, replis), le comportement réel de la messagerie sur un vrai serveur, tout ce qui concerne Windows et le tactile.
