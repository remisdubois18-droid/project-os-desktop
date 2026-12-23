# Lexique de l'interface — un mot par chose

Page de référence : un seul mot pour chaque chose, à l'écran comme dans ce guide.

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
| Huit regroupements du menu d'un projet (Tableau de bord, Tâches, Planning…) | **volet** | espace, famille, onglet | « dans le volet « Documents » » ; un volet contient des rubriques |
| Le dossier du PC qui contient tous les projets d'une personne | **Espace de travail** | espace seul, workspace, base | toujours en entier et avec sa majuscule ; « espace » seul reste permis pour l'espace disque, un blanc dans un texte et la touche Espace |
| Le dossier donné à un seul projet, où ses documents se lisent sans Project OS | **Dossier du projet** | espace du projet | carte de la Fiche projet |
| Le fichier qui contient tout un projet, à remettre pour lecture | **archive du projet** | dossier exporté, export du dossier | « Exporter une archive du projet (à lire) » ; le fichier garde son extension `.posdossier` |
| Façon de travailler d'un projet | **méthode** | méthodologie, modèle | se règle dans le Studio, rubrique Méthodes |
| L'ordinateur | **poste** | machine, nœud | l'application s'utilise seule, sur un poste ; un projet se passe à quelqu'un **par fichier** |
| Faire passer un projet à une autre version de sa méthode | **changement de version** | migration, migrer | « Examiner le passage à la version 1.2.0 », « Annuler le changement de version » |
| Copie complète de l'Espace de travail | **sauvegarde** | backup, export complet | |
| Statuts ou formulaires que l'on copie d'une méthode pour les réutiliser dans une autre | **éléments réutilisables** (un seul : « un ensemble d'éléments réutilisables ») | pack, pack d'éléments | bouton « Éléments réutilisables » de la page Méthodes ; « Insérer … depuis un ensemble d'éléments réutilisables » |
| Une méthode enregistrée dans un fichier pour la passer à quelqu'un | **fichier de méthode** | pack de méthode, pack | « Importer un fichier de méthode », « Exporter la méthode » |
| Modèle d'une carte du Kanban | **modèle de carte** | modèle seul (réservé aux modèles de documents et d'interface) | comme « carte », seulement autour du tableau Kanban ; « Garder comme modèle de carte » reste le bouton de la fiche |
| Total d'un montant (budget, marchés) | **Total « Montant prévu » sur 3 lignes** | « Somme du champ … de … non annulées liées » | une phrase courte ; les lignes annulées ou sans montant sont dites à part (« 1 ligne annulée, non comptée ») |
| Méthode d'un projet dans l'en-tête | **le nom seul** (« Méthode simple ») | « Méthode simple · v1.13.0 » | le numéro de version se lit dans la bulle d'aide du repère, dans la fiche du projet et dans la page Méthodes |

## Les mots métier expliqués à l'écran

Ces mots restent, parce qu'ils sont ceux du métier. Un petit « ? » à côté du mot, ou la bulle d'aide du menu, donne leur sens.
Le texte est le même que dans l'application (`src/core/ui/lexique.ts`) : un essai le vérifie.

| Mot | Ce qu'il veut dire |
|---|---|
| **Élément** | Ce que contient un projet : une action, une décision, une réunion, un document, un risque. |
| **Jalon** | Un moment clé du projet, à une date prévue, où l’on décide si l’on passe à l’étape suivante. |
| **RAID** | Le suivi des risques, des hypothèses, des problèmes et des dépendances du projet, réunis au même endroit. |
| **Registre** | La liste complète et datée d’une même sorte de choses, par exemple toutes les décisions. |
| **Criticité** | L’importance d’un risque ou d’un projet. Pour un risque, elle vient de sa probabilité et de son impact. |
| **Publier** | Rendre une version utilisable et la figer. Pour la modifier ensuite, on crée une nouvelle version. |
| **Changement de version** | Faire passer un projet à une autre version de sa méthode. Rien ne change sans votre accord. |

## Façon d'écrire

- Des phrases courtes : 25 mots au plus, moins de 20 de préférence. Une description de méthode montre une phrase, le reste est
  sous « En savoir plus ».
- Un message cite le nom affiché des choses (« Chef de projet », « Méthode simple »), jamais leur nom interne ; celui-ci est
  sous « Détails ».
- Dire ce que la personne peut faire, pas comment le logiciel fonctionne : « Les montants ne sont pas comparés au budget »
  plutôt que « champ non désigné ».
- Les détails techniques (numéros de format, contrôles de la base, identifiants) vont derrière un bouton « Détails ».
- Pas de mots d'équipe : l'application s'utilise seule, sur un poste. On évite « en équipe », « autres postes » et « point de
  synchronisation » ; un projet se passe à quelqu'un par fichier.
- « Carte » reste le mot du tableau Kanban et de ce qui s'y rattache (modèle de carte, carte d'exemple, créer une carte depuis
  une case, rappels « Cartes du tableau ») ; partout ailleurs, la fiche et les listes disent « élément ».
