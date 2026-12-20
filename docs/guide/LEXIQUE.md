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
| Colonne d'un tableau Kanban | **colonne** | étape | déplacer une carte ne change pas son statut |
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
| Ce que l'on fait d'un clic (bouton, entrée de menu) | **action**, **choix** (« Ajouter une action » dans un bouton automatique du Kanban) | geste | « Autres choix » replie les actions rares d'une page ; « 2 raccourcis proposés » dans « Rechercher ou demander » |
| Code qui permet de vérifier qu'un fichier ou le Journal n'a pas changé | **code de contrôle** | empreinte, hash | « Comparer au code de contrôle noté… » (Journal) |
| Contrôle du Journal | **Aucune modification détectée** / **Journal à vérifier** | intégrité vérifiée, anomalie d'intégrité | |
| Clé secrète qui chiffre la base de l'espace (pas les fichiers, D-368) | **clé secrète qui chiffre la base** (au long, au moins la première fois) | clé seule | « Changer aussi la clé secrète qui chiffre la base » |
| Rangement des mots de passe des services | **coffre à mots de passe** | coffre applicatif | le fichier « .posvault » se nomme seulement là où on le choisit |
| Coffre de Windows ou du système pour une clé | **coffre du système** (à écrire à la place de trousseau) | trousseau | reste à appliquer aux messages du moteur (point ouvert) |
| Bouton qui ouvre la liste d'actions d'un menu | **Actions … ▾** (« Actions du tableau ▾ », « Actions ▾ » d'une colonne), **Créer autre chose… ▾** | Menu ▾, Autre…, Plus ▾ | le nom lu commence par le texte visible |
| Format d'un fichier | le nom du logiciel d'abord, l'extension entre parenthèses à la fin | « Exporter en CSV », « (.vsdx) » seul | « Exporter pour Excel (CSV)… », « Exporter le schéma pour Visio (.vsdx)… », « Importer une invitation de calendrier (.ics)… » |

## Façon d'écrire

- **Phrases courtes : 20 mots au plus par phrase affichée** (MOT-08, audit du 18/12/2026). Commencer par ce que la personne
  doit faire. Une aide tient en une phrase visible ; le reste se replie sous « En savoir plus » (composant `MoreHelp`). L'essai
  `tests/unit-web/mot-08-longueur-phrases.test.ts` compte les mots des fichiers de phrases (`*-messages.ts`, `*-text.ts`) ; les
  phrases plus longues d'avant la règle y sont tolérées fichier par fichier, avec un plafond qui ne peut que baisser.
- Un message d'erreur dit quoi faire. L'encadré d'erreur commun ajoute une conduite à tenir pour une erreur imprévue
  (`src/renderer/components/error-messages.ts`) ; « Échec inattendu. » n'est plus employé.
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

- Audit du 18/12/2026 (chantier C4) : « Références » du planning garde son nom (son écran dit « référence » partout) ; une
  phrase dit maintenant ce que c'est. Renommer la rubrique et ses écrans ensemble reste à décider.
- Le mot « geste » reste dans des aides et messages moins vus (schémas, budget, enregistrements) ; « trousseau » reste dans
  les messages du coffre et du moteur ; « empreinte » reste dans les messages des extensions et des imports.

- Les textes techniques d'historique déjà enregistrés (ancien « Pack d'éléments … créé ») gardent leur ancien libellé : ils ne
  sont pas réécrits.
