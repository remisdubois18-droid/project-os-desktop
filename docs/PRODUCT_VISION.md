# Vision produit — version de cadrage 0.1

## Problème

L'application actuelle aide à suivre une méthodologie définie, mais la vision cible demande de gérer également la création des méthodes, les données, le travail quotidien, les documents, les réunions et l'extension du logiciel. La dispersion entre plusieurs outils produit des doubles saisies, des informations divergentes et une expérience difficile pour les profils moins expérimentés.

## Résultat recherché

Un utilisateur ouvre **un seul logiciel desktop** et trouve son projet, les étapes méthodologiques, ses tâches, le planning, le Kanban, les risques, les finances, les documents, les réunions, les décisions et les validations. Une même information peut apparaître dans plusieurs vues sans devenir plusieurs copies. Le logiciel fonctionne sur un PC sans infrastructure obligatoire et reste extensible.

## Utilisateurs

- **Débutant / chef de projet occasionnel** : choisit une méthode et suit un parcours guidé avec une prochaine action compréhensible.
- **Chef de projet expérimenté** : adapte les vues, champs, règles, documents et processus à son contexte.
- **Administrateur de méthode** : construit, simule, publie et versionne des packs méthodologiques.
- **Participant / décideur** : prépare, participe et valide des actions ou décisions issues des réunions et jalons.
- **Responsable de portefeuille** : suit plusieurs projets, dépendances, capacité et arbitrages.
- **Développeur d'extension** : ajoute une capacité ou un connecteur sans modifier le noyau.

Ces rôles décrivent les besoins ; leur implémentation précise en comptes et permissions reste à définir.

## Parcours de référence

1. Installer le logiciel et créer un espace de travail local.
2. Choisir une méthode fournie, en créer une nouvelle ou dupliquer une méthode existante.
3. Créer ou importer un projet.
4. Piloter les mêmes tâches en liste, Kanban, planning et réunion ; suivre risques, budget et changements.
5. Produire des documents depuis les données du projet et gérer leurs versions.
6. Préparer une réunion, puis valider les actions et décisions proposées à partir de ses notes ou d'une transcription facultative.
7. Franchir les jalons sous contrôle humain, clôturer et archiver avec historique.

## Principes de produit

- **Guidé par défaut, configurable en profondeur** : la complexité du Studio apparaît quand elle est utile.
- **Métier configurable** : phases, statuts, criticité, risques, types de réunions et champs ne sont pas des règles figées dans le code.
- **Noyau fiable** : persistance, intégrité, permissions, historique, sauvegarde et versionnement ne sont pas désactivables par une méthode.
- **Local d'abord** : aucune connexion obligatoire pour les parcours essentiels.
- **IA en supplément** : elle propose, explique, transcrit ou contrôle ; une personne valide les changements officiels.
- **Extensions par capacités** : un module ou fournisseur expose ce qu'il sait faire par contrat stable.
- **Données exportables** : l'utilisateur peut sauvegarder, restaurer et quitter l'outil avec ses données.

## Portée et limites

Le catalogue UC-01 à UC-42 représente la vision cible. La première tranche n'en est qu'un sous-ensemble cohérent. Le nom commercial, la stack, les systèmes d'exploitation pris en charge au-delà du PC Windows visé, le calendrier, la distribution et le modèle de licence du produit ne sont pas encore arbitrés.

La collaboration avec serveur partagé est une évolution à préparer architecturalement ; le premier usage doit rester autonome. Un moteur d'édition Office, un Gantt ou un moteur de transcription peuvent être intégrés depuis des composants existants après vérification technique et juridique.

## Mesures de réussite proposées, à confirmer

- Un nouvel utilisateur peut installer l'application, créer un espace et enregistrer un premier projet sans configurer de serveur.
- Une action créée une fois apparaît de façon cohérente dans toutes ses vues.
- Une méthode publiée peut évoluer sans modifier silencieusement les projets existants.
- Les fonctions essentielles restent utilisables lorsque l'IA est désactivée ou indisponible.
- La restauration d'un espace sauvegardé restitue projets, méthodes, documents et historique liés.

