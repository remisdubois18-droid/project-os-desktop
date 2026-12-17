# Lexique de l'interface — un mot par chose

Page de référence pour écrire les textes de Project OS (UX-N09, audit du 16/12/2026, décision provisoire D-410). Elle
complète le glossaire détaillé de l'ergonomie (`docs/ergonomie/GLOSSAIRE.md`). Statut : **proposition**, à valider par le
propriétaire ; aucune règle métier n'y est fixée.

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

## Façon d'écrire

- Dire ce que la personne peut faire, pas comment le logiciel fonctionne : « Les montants ne sont pas comparés au budget »
  plutôt que « champ non désigné ».
- Les détails techniques (numéros de format, contrôles de la base, identifiants) vont derrière un bouton « Détails ».
- Pas de mots d'équipe : l'application n'a pas de mode équipe. Les tournures « en équipe », « autres postes », « autre
  poste » et « point de synchronisation » sont refusées par un essai (`tests/unit-web/vocabulaire-poste-seul.test.ts`),
  sauf exceptions justifiées dans cet essai (passer un projet par fichier, rouvrir l'espace sur un nouveau PC).

## Reste à relire (points ouverts)

- « Packs d'éléments » (Studio) : mot en attente du propriétaire (glossaire, « pack » proposé).
- Numéro de version de la méthode affiché dans l'en-tête du projet (« Méthode par phases · v1.10.0 ») : utile pour savoir
  quelle version suit un projet ; le cacher derrière « Détails » est à décider.
- Les textes du Kanban parlent de cartes ; les textes de la fiche parlent d'éléments. Des phrases de calcul (« Somme du
  champ « Montant » de … ») restent sous les montants des marchés et du budget.
