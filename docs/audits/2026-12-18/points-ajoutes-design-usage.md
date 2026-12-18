
**Parcours d’un débutant**

- Réunion du jour marquée « Tenue » toujours rangée sous « À venir », avec « Passées : Aucune réunion passée » (Projet › Réunions ; capture a1-parcours/37-reunion-apres-cloture.png) : le débutant ne voit pas que sa réunion est terminée.
- Deux boutons bleus en même temps sur la page d'un document, « Générer un document » et « Ouvrir pour modifier » (Projet › Documents ; capture a1-parcours/47-document-ajoute.png), contraire à D-434 (un seul bouton bleu par page).
- Deux règles de mot de passe différentes : 12 caractères pour l'espace, 8 pour la copie de sécurité, sans explication de l'écart.
- Deux compteurs contradictoires sur la même liste des actions, « 7 éléments » sous le titre du projet et « 3 éléments » dans la barre d'outils (Projet › Tâches › Actions ; capture a1-parcours/61-actions-retrouvees.png ; « 3 éléments » écrit deux fois sur la capture 15).
- Le cadre violet qui signale une ligne nouvellement créée est décalé : il commence après la colonne « Réf. » et dépasse le bord droit du tableau, ce qui donne une impression d'affichage cassé.
- Boutons de création nommés de trois façons d'une page à l'autre : « + Action », « + Risque », puis « Nouvelle décision » sans « + » et placé ailleurs.

**Trouver l’information**

- Mon travail : un message technique s'affiche en bas à droite de l'écran d'arrivée : « Les rappels de bureau ne sont pas pris en charge par ce poste : aucune notification n’a été affichée. » Il cache une partie du contenu. Il est peut-être propre à Linux : à vérifier sous Windows.
- Fiche d'une réunion ouverte depuis le tableau de bord : la fiche générale montre des rubriques sans objet pour une réunion (« Garder comme modèle de carte », « Avancement réel / Saisir l’avancement… », « Découpage / Parent / Sous-éléments ») et aucune rubrique utile (participants, ordre du jour). C'est un mur de commandes contraire à G3.
- Libellés des boutons de création : « Nouvel élément : Ligne budgétaire » et « Nouvel élément : Risque » emploient un vocabulaire d'informaticien (« élément ») au lieu de « Ajouter une dépense » ou « Ajouter un risque ». Sur la page RAID, ce second bouton fait doublon avec « + Risque » (G1, G4).
- Matrice des risques : le mot « Critique » sert à la fois pour une ligne d'impact et pour un niveau de criticité (« Critique · 12 »). Une case « impact Critique » porte donc l'étiquette « Moyen · 4 », ce qui est déroutant pour un débutant (G4 : un seul mot pour une même chose).
- Liste des personnes : la colonne « Capacité (tous les projets) » affiche « ▶ Aucune » à chaque ligne. Le bouton « C’est moi » est répété six fois. Le nom de la personne est en petits caractères gris, moins lisible que les boutons (G3, G5).
- Page d'une réunion passée : R-2 porte en même temps les étiquettes « Planifiée » et « À clore », avec « Aucun participant ». Le bloc « Enregistrement, transcription, sondages et envois » est déplié par défaut sous le compte rendu, ce qui allonge la page (G3).

**Écrans de pilotage (tableau de bord, tâches, planning)**

- Tableau de bord : la page Dépendances annonce « 2 dépendances, dont 2 en conflit », et le bas du Gantt liste « Retards sur une dépendance ». Pourtant le tableau de bord ne montre aucun encart « À vérifier ». Le chef de projet ne voit pas ces conflits de planning là où il regarde chaque semaine (démontré par les captures ; la cause est une hypothèse).
- Gantt en Méthode simple : le bouton « Enregistrer une référence… » est proposé alors que cette méthode n'a pas de rubrique Références dans son menu. La personne enregistre une « référence » qu'elle ne peut retrouver nulle part.
- Gantt : une liste déroulante « Automatique » sans nom, sous la bascule Frise / Gantt (c'est l'échelle du temps). Deux boutons d'export voisins, « Exporter vers MS Project… » et « Exporter… », et la même confusion que dans la frise.
- Gantt : A-3 affiche « Marge libre −14 jours (retard) » mais « Critique : non », sans aucune couleur, alors que A-7, avec −2 jours, est en rouge. Il n'y a pas de règle lisible pour savoir ce qui est en danger.
- Tableau de bord : le bouton du bas « Afficher la répartition des cartes du tableau » parle de « cartes » hors du Kanban, contre le lexique (« carte » seulement dans le Kanban), et ne dit pas ce qu'il montre. En haut, trois commandes (Exporter…, Imprimer, Personnaliser le tableau de bord) s'ajoutent à « + Action » et « Autre… ».
- Kanban : sur la même ligne, « Vos colonnes : à votre idée. » et « Déplacer une carte change son statut » donnent deux règles qui paraissent contraires, et le texte « Pourquoi ? » prévu pour les colonnes libres (MODE_STEPS_WHY) dit l'inverse du suivi du statut.

**Écrans des listes (risques, décisions, réunions, budget, documents)**

- Les boutons de création n'ont pas tous la même forme : « + Risque », « + Demande de changement », « + Mise en production », « Nouvelle décision », « Nouveau sondage », « Nouveau schéma », « Planifier une réunion », « Nouvel élément : Ligne budgétaire », « Nouvel élément : Partie prenante ». Pour un même geste, on a trois formules et des « + » sur certains seulement (règles G4 et G5). Captures c-risques-et-decisions-raid.png, c-risques-et-decisions-registre-des-decisions.png, c-budget-et-achats-marches-et-achats.png, c-reunions-et-communication-sondages.png.
- Fiche projet : sur un projet tout neuf, encore en Cadrage, le bloc « Clôture du projet » est déplié en permanence. Il affiche des croix rouges et la liste des 7 actions ouvertes (« Non rempli — 1 sur 8 conformes »), ce qui inquiète et alourdit la page pour rien à ce stade. Capture c-fiche-projet-fiche-projet--entier.png.
- RAID : le filtre de départ s'appelle « Ouverts (à faire et en cours) », alors que les risques ont l'état « Identifié ». Le débutant ne fait pas le lien entre le filtre et ce qu'il voit. Captures c-risques-et-decisions-raid.png et d-risques-et-decisions-raid--entier.png.
- Parties prenantes : la première ligne de la page renvoie ailleurs (« Le plan de communication se trouve dans la rubrique « Communications »… Ouvrir les communications »), avant même le titre et le bouton. C'est un panneau indicateur placé avant le contenu. Captures c-reunions-et-communication-parties-prenantes.png et d-…parties-prenantes.png.
- Fiche projet : le champ « Chef de projet » est vide (« — ») alors que l'application connaît l'utilisateur (« Vous êtes : Camille Martin ») et qu'il a créé le projet. Les champs de date affichent « dd/mm/yyyy » en anglais. Pour les dates, c'est une hypothèse : sous Linux, cela peut venir de la langue du poste, et Windows en français reste à vérifier. Capture c-fiche-projet-fiche-projet.png.
- Communications : dans le cadre « Phrase d'envoi du compte rendu », un grand espace vide d'environ 30 px précède le titre. Sur la même page, il y a trois façons de créer une communication : le bouton bleu « Nouvel élément : Communication prévue », « Ajouter ce standard » et « Nouvelle communication ». Capture c-reunions-et-communication-communications--entier.png.

**Fenêtres et gestes (création, fiche, réunion ouverte)**

- Fiche d'un élément (E3 e3-fiche-d-une-action-bloquee.png et E6b e6b-reunion-fenetre-fiche-et-statut.png) : le pied affiche « Toutes les modifications sont enregistrées » à côté d'un bouton bleu « Enregistrer » actif. Les deux messages se contredisent sur le point le plus sensible pour un débutant : son travail est-il gardé ?
- Fenêtre Nouveau projet (E11 e11-fenetre-nouveau-projet.png, et A5) : les familles du menu y sont appelées « huit espaces », alors que « espace » désigne déjà l'espace de travail (« ESPACE Bureau Projets ») et que le lexique parle de « rubrique » et de « partie ». Le même mot sert pour deux choses différentes.
- Kanban (E4 e4-kanban-menu-du-tableau.png) : deux commandes d'export sur le même écran (« Exporter… » dans la barre, « Exporter le projet… » dans le menu), plus un « Menu ▾ » sur chaque colonne en plus de « Menu du tableau ». Trois menus sur un seul écran de tâches.
- Page Documents (fond de E8 et de E10, e10-rappels-ouverts.png) : quatre boutons empilés aux sens proches, « Générer un document » (bleu), « Générer depuis une liste… », « Créer un livrable… », « Ajouter un document… ». Le débutant ne sait pas lequel choisir pour « faire la note de cadrage ».
- Menu « Autre… » (E2 e2-menu-autre-ouvert.png) : « Action » y figure alors que « + Action » est le bouton juste à côté. Doublon inutile en tête de liste.
- Réunion ouverte (E6 e6-reunion-ouverte.png) : la réunion passée R-2 porte à la fois l'étiquette « Planifiée » et l'étiquette « À clore », en plus de la phrase « Date passée, réunion encore « Planifiée » ». Trois signaux pour un seul état, sur la liste de gauche affichée en permanence.

**Les cinq parties (Mon travail, Portefeuille, Studio, Paramètres, Aide)**

- Ma journée › Mon travail : le livrable L-1 « Cahier des charges », responsable Camille Martin, échéance 28/12/2026 (dans 10 jours), n'apparaît ni dans « À venir (30 jours) 0 » ni dans « Tous mes éléments ouverts (3) ». L'écran de tous les jours oublie un travail qui revient à la personne. Démontré sur les captures ; la cause n'a pas été cherchée.
- Ma journée : à l'arrivée, un message en bas à droite dit « Les rappels de bureau ne sont pas pris en charge par ce poste : aucune notification n'a été affichée. » Cette phrase technique s'affiche sur l'écran du matin. Elle vient peut-être de Linux ; son comportement sous Windows est une hypothèse à vérifier.
- Réouverture : les boutons « Ouvrir l'espace » et « Ne pas ouvrir » se touchent, sans espace entre eux, sur l'écran vu à chaque démarrage.
- Fenêtre Nouveau projet : la Méthode par phases est présentée en premier, alors que la Méthode simple, cochée et conseillée pour démarrer, vient en second et à moitié hors de l'écran.
- Paramètres › Coffre à mots de passe : la même carte empile quatre champs de mot de passe (« pour ce poste », actuel, nouveau, confirmation) et deux boutons gris. On ne voit pas quel champ sert à « se souvenir » et lequel sert à « changer ».
- Tableau de bord du projet (b-ma-journee-refonte-de-l-intranet, texte index.json) : l'encart « Avancement » donne des pourcentages par catégorie (« Actions : 1 sur 8 (13 %) ») mais pas le pourcentage total (11 %) que le Portefeuille affiche pour le même projet. Le seul chiffre en pourcentage visible n'est donc pas celui du Portefeuille.

**Cohérence visuelle**

- Gantt : le rouge plein marque le chemin critique (gantt.css:44-46), donc A-7 et A-8, qui ne sont pas en retard, sont en rouge vif. A-1, réellement en retard (échéance 15/12), est en indigo, sans aucun signe de retard. Le même rouge veut dire « en retard » partout ailleurs (Actions, tableau de bord). Le jeune chef de projet lit le contraire de la réalité. Gravité proposée : modérée.
- Tableau « Éléments du Gantt » sous le planning : 12 colonnes dont les en-têtes sont coupés sur une ligne. On lit « Marge Marge » et « Début … Début Fin » au lieu de « Marge totale / Marge libre » et « Début réel / Fin réelle » (texte d'index.json). Une seconde barre de défilement horizontale s'ajoute en bas de la page, sous celle du Gantt.
- Communications : deux façons de créer une chose très proche sur le même écran. D'un côté « Nouvel élément : Communication prévue » (bleu, carte « Plan de communication »), de l'autre « Ajouter ce standard » et « Nouvelle communication » (carte « Vos communications »). Rien ne dit en quoi elles diffèrent.
- Studio : le bouton bleu « Nouvelle méthode… » n'a presque pas de marge intérieure, le texte touche les bords. Il ne ressemble pas aux autres boutons bleus (« + Action », « Créer l'espace »).
- Réunion ouverte : la ligne d'onglets mélange de petits intertitres en capitales grises (AVANT, PENDANT, APRÈS) et des onglets (« Préparation (0) », « Tenue », « Propositions », « Compte rendu »), séparés par des traits verticaux. On ne voit pas tout de suite ce qui se clique.
- Premier lancement : le champ « Mot de passe de l'espace » et le champ « Confirmer » n'ont pas la même largeur (environ 550 px contre 363 px), parce que « Afficher le mot de passe » est posé à côté du second. Cela rompt l'alignement du tout premier formulaire.

**Mots et libellés**

- Fiche d'une action : deux règles d'enregistrement se contredisent. Le pied de fenêtre dit « Toutes les modifications sont enregistrées » à côté des boutons « Annuler » et « Enregistrer ». Sous le statut, on lit « Un changement de statut s'enregistre aussitôt ; les champs de la fiche, avec « Enregistrer » ». Le débutant ne sait pas si « Annuler » efface ce qu'il vient de faire.
- Fiche d'une action : des libellés obscurs que personne n'a relevés. « Quel jalon compte l'élément ? » est une tournure incompréhensible. « Modifier avec les signes de mise en forme » parle d'une écriture technique. On lit aussi « Liste à cocher — Aucune case. Pourquoi ? » et « Réutiliser cet élément / Copier l'élément », sur un écran de tous les jours.
- RAID : le mot « Critique » a deux sens dans la même matrice. C'est un niveau d'impact (ligne « Critique ») et un niveau de risque (« Critique · 12 », « Critique (criticité ≥ 12) »). La légende « Faible (criticité ≥ 1) » et la mention « Non cotés : 0 » ajoutent des mots de calcul.
- Planning en Gantt : aucune colonne à gauche ne donne le nom des lignes. Les libellés des barres sont coupés (« hier des charges », « L-… », « A… »), et la vue s'ouvre avec des barres coupées au bord gauche. On ne sait pas à quoi correspond chaque ligne sans défiler jusqu'au tableau du dessous.
- Planning en Gantt : deux boutons d'export côte à côte (« Exporter vers MS Project… » et « Exporter… »). On trouve aussi « Recalculer le planning… » et une liste « Automatique » sans étiquette qui dise ce qu'elle règle.
- Kanban : « Vos colonnes : à votre idée. » suivi de « Pourquoi ? » ne veut rien dire pour un débutant. Chaque carte répète en texte « Étiquettes » et « Archiver », soit 16 liens sur l'écran, ce qui charge la page (G3).