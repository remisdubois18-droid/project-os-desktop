# Lexique de l'interface — un mot par chose

Page de référence pour écrire les textes de Project OS (UX-N09, audit du 16/12/2026, décision provisoire D-423). Elle
complète le glossaire détaillé de l'ergonomie (`docs/ergonomie/GLOSSAIRE.md`). Statut : **validé par le propriétaire le
18/12/2026** (règle : « il faut que ça reste explicite pour tout le monde et simple », D-462) ; aucune règle métier n'y est fixée.

## Les mots

| Chose | Mot à l'écran | À éviter | Remarque |
|---|---|---|---|
| Ce que contient un projet (action, décision, réunion, risque…) | **élément** | objet, entité, carte (hors Kanban) | « Nouvel élément : Risque », « Copier l'élément », « Éléments archivés » |
| Écran qui montre et modifie un élément | **fiche** | formulaire, détail | « Ouvrir la fiche » |
| Un élément posé dans une colonne du tableau Kanban | **carte** | — | seulement dans le tableau Kanban, ses menus et ses colonnes |
| Colonne d'un tableau Kanban | **colonne** | étape | par défaut, déplacer une carte dans une colonne qui porte un statut change son statut (réglage du tableau, D-293 Q28) ; une colonne ajoutée ne fait que ranger. La ligne du tableau le dit en une phrase |
| Liste, Kanban, Planning, Calendrier | **vue** | affichage | |
| Entrée du menu de gauche | **rubrique** | section, onglet | |
| Cinq choix de la barre du haut (Ma journée, Portefeuille, Projet, Studio, Paramètres) | **partie** | espace, module | |
| Façon de travailler d'un projet | **méthode** | méthodologie, modèle | se règle dans le Studio, rubrique Méthodes |
| L'ordinateur | **poste** | machine, nœud | l'application s'utilise seule, sur un poste ; un projet se passe à quelqu'un **par fichier** |
| Copie complète de l'espace | **sauvegarde** | backup, export complet | |
| Statuts ou formulaires que l'on copie d'une méthode pour les réutiliser dans une autre | **éléments réutilisables** (un seul : « un ensemble d'éléments réutilisables ») | pack, pack d'éléments | bouton « Éléments réutilisables » de la page Méthodes ; « Insérer … depuis un ensemble d'éléments réutilisables » |
| Une méthode enregistrée dans un fichier pour la passer à quelqu'un | **fichier de méthode** | pack de méthode, pack | « Importer un fichier de méthode », « Exporter la méthode » |
| Modèle d'une carte du Kanban | **modèle de carte** | modèle seul (réservé aux modèles de documents et d'interface) | comme « carte », seulement autour du tableau Kanban ; « Garder comme modèle de carte » reste le bouton de la fiche |
| Total d'un montant (budget, marchés) | **Total « Montant prévu » sur 3 lignes** | « Somme du champ … de … non annulées liées » | une phrase courte ; les lignes annulées ou sans montant sont dites à part (« 1 ligne annulée, non comptée ») |
| Méthode d'un projet dans l'en-tête | **le nom seul** (« Méthode simple ») | « Méthode simple · v1.13.0 » | le numéro de version se lit dans la bulle d'aide du repère, dans la fiche du projet et dans la page Méthodes |
| Méthode proposée dans « Nouveau projet » | **le nom seul et une phrase courte** (« Méthode simple — Pour démarrer vite… ») | « Méthode simple v1.13.0 », liste des rubriques | la version se choisit dans « Paramètres avancés » de l'étape 2 ; le contenu se lit sous « Que contient-elle ? » (audit du 18/12, C5) |

## Façon d'écrire

- Dire ce que la personne peut faire, pas comment le logiciel fonctionne : « Les montants ne sont pas comparés au budget »
  plutôt que « champ non désigné ».
- Les détails techniques (numéros de format, contrôles de la base, identifiants) vont derrière un bouton « Détails ».
- Pas de mots d'équipe : l'application n'a pas de mode équipe. Les tournures « en équipe », « autres postes », « autre
  poste » et « point de synchronisation » sont refusées par un essai (`tests/unit-web/vocabulaire-poste-seul.test.ts`),
  sauf exceptions justifiées dans cet essai (passer un projet par fichier, rouvrir l'espace sur un nouveau PC).

## Décisions du 18/12/2026 (D-462)

- « Packs d'éléments » devient **« Éléments réutilisables »** (écran, boutons, messages, journal, guide). Les identifiants du
  code (`packs.*`, tables, fichiers) ne changent pas.
- Le numéro de version de la méthode quitte l'en-tête du projet.
- Les phrases de calcul sous les montants disent « Total « … » sur N lignes ».
- « Carte » reste le mot du tableau Kanban et de ce qui s'y rattache (modèle de carte, carte d'exemple, créer une carte depuis
  une case, rappels « Cartes du tableau ») ; partout ailleurs, la fiche et les listes disent « élément ».

## Reste à relire (points ouverts)

- Les textes techniques d'historique déjà enregistrés (ancien « Pack d'éléments … créé ») gardent leur ancien libellé : ils ne
  sont pas réécrits.
