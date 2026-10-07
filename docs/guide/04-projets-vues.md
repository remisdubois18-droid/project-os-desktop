# 4. Projets, actions et vues

Cas d’usage : UC-05, UC-08, UC-15, UC-16. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `afef7f9`) |
|---|---|
| Actions en Liste, Kanban, Planning, Calendrier — UC-16 | Vérifié sous Linux (e2e `tranche1.spec.ts`, `kanban-scroll.spec.ts`) |
| Transition bloquée expliquée | Vérifié sous Linux (e2e `tranche1.spec.ts`, `studio.spec.ts`) |
| Tableau de bord (cockpit) — UC-15 | Vérifié sous Linux (e2e `cockpit.spec.ts`, `dashboard.spec.ts`) |
| Formulaires en sections, fiche projet — UC-08 | Vérifié sous Linux (e2e `forms.spec.ts`, `project-form.spec.ts`) |
| Export d’une vue en `.xlsx`, `.ods`, `.csv` — UC-16 | Vérifié sous Linux (e2e `documents-export-vues.spec.ts`) ; ouverture réelle dans Excel et Calc non vérifiée |
| Gains rapides du lot U1 (ergonomie) | `STATUS.md`, paragraphe sur l’ergonomie : « Vérifié sous Linux (e2e `ux-gains-rapides.spec.ts`, `ux-droits-sans-trace.spec.ts`, essais unitaires de U) » ; **Windows non vérifié** |
| Tableau de bord du projet personnalisable (lot U3) | `STATUS.md`, paragraphe sur l’ergonomie : « tableau de bord du projet personnalisable » ; vérifié sous Linux seulement (e2e `ux-personnalisation.spec.ts`) ; **Windows non vérifié** |

La création d’un projet est décrite au [chapitre 1](01-installer-demarrer.md).

Dans l’écran d’un projet, les onglets sont rangés sous quatre intitulés : **Pilotage** (Tableau de bord, Phases et
jalons, Références selon la méthode), **Vues** (les vues de la méthode : Liste, Kanban, Planning, Calendrier…),
**Suivi** (Propositions quand il y en a, Réunions, Documents…), **Projet** (Fiche projet, Historique…). L’onglet
**Actions** du texte ci-dessous est la vue qui liste les actions — son nom exact vient de la méthode.

## Créer et modifier des actions

Onglet **Actions**, **+ Action** : **Titre**, **Responsable**, **Début**, **Échéance**, **Priorité**, puis **Créer**.
L’action reçoit une référence (A-1). Les autres types (décision, réunion, livrable…) se créent par le bouton **Autre… ▾** placé à côté (Échap ferme le menu).

![Liste des actions](images/03-liste.webp)

Cliquez sur un titre pour ouvrir la fiche, modifier, puis **Enregistrer**. Les champs calculés (par exemple une durée)
s’affichent en lecture seule. Si un champ obligatoire d’une section repliée manque, la section s’ouvre.

Dans la fiche, les boutons de **Statut** restent utilisables pendant une saisie non enregistrée : ils enregistrent
d’abord vos modifications, vérifient à nouveau les conditions, puis changent le statut, sans fermer la fiche. Pendant
cette saisie, les raisons d’un statut refusé sont précédées de « Selon la version enregistrée : ». Un compte qui ne peut pas enregistrer
change le statut de la version enregistrée, et la fiche le dit.

![Formulaire en sections](images/16-formulaire-sections.webp)

## Les vues

La même action apparaît, **sous la même référence**, dans toutes les vues. Un élément ouvert dont l’échéance est
passée porte la pastille **En retard** dans la liste, le Kanban et le planning, et le mot « En retard » dans le
calendrier ; le mot est toujours écrit, la couleur ne suffit pas.

- **Kanban** : glissez une carte d’une colonne à l’autre pour changer son état ; un tableau large défile de lui-même
  près du bord ;

![Kanban](images/04-kanban.webp)

- **Planning** : barres de début à échéance ;

![Planning](images/05-planning.webp)

- **Calendrier** : éléments à leur date.

![Calendrier](images/06-calendrier.webp)

Quand une transition est interdite par la méthode, l’application **explique pourquoi** (par exemple « Le champ
« Décideur » doit être renseigné. ») au lieu de l’appliquer.

![Transition bloquée expliquée](images/07-transition-bloquee.webp)

## Exporter une vue

Le bouton d’export d’une vue (**Exporter…**) enregistre ce qui est affiché — mêmes colonnes, filtres, recherche et tri
— en `.xlsx`, `.ods` ou `.csv`, hors du dossier de l’espace. Les valeurs sont écrites en texte, sans formule ; un
fichier existant n’est remplacé qu’après votre confirmation (décision R-41, `STATUS.md` UC-23).

![Exporter une vue](images/l03-export-vue.webp)

## Le tableau de bord

Le **Tableau de bord** du projet est calculé sur les données réelles : avancement, éléments en retard, blocages,
prochaine action, décisions attendues, prochaine réunion, prochain jalon (méthodes à phases), propositions en
attente, activité récente. Chaque élément cité s’ouvre d’un clic.

![Tableau de bord](images/09-cockpit.webp)

La méthode peut composer ce tableau de bord (encarts choisis, listes filtrées : voir le [chapitre 3](03-methodes-studio.md)).

Vous pouvez aussi l’adapter pour vous : **Personnaliser le tableau de bord** permet de retirer un encart (case à
cocher) ou de le réordonner (**↑** / **↓**) ; **Enregistrer le tableau de bord** applique votre choix à tous vos
projets de cette méthode — la méthode elle-même reste inchangée —, **Revenir à la méthode** annule votre
personnalisation. Un encart que la méthode a ajouté depuis votre enregistrement est signalé « Nouveau dans la
méthode » ; si la méthode a changé de version depuis votre personnalisation, un bandeau vous invite à vérifier votre
tableau de bord. Si le nom interne de la méthode est trop long, la personnalisation n’est pas proposée et l’écran le
dit.

![Tableau de bord composé par la méthode](images/ec13-02-projet.webp)

## Fiche projet et historique

L’onglet **Fiche projet** regroupe les informations du projet (code, objectif, dates…), éventuellement en sections, et
les commandes de migration et de clôture. L’onglet **Historique** retrace chaque modification avec son auteur ; il
est conservé après redémarrage.

![Fiche projet en sections](images/ec10-02-fiche.webp)

![Historique après redémarrage](images/08-historique-apres-redemarrage.webp)
