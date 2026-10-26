# 6. Risques et budget

Cas d’usage : UC-17, UC-18. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `1cd89de0`) |
|---|---|
| Risques : registre, matrice, cotation configurable — UC-17 | Vérifié sous Linux, **sur méthode configurée** (e2e `risks.spec.ts`, `view-columns.spec.ts`) |
| Budget, achats, charge et capacité — UC-18 | Vérifié sous Linux, **sur méthode configurée** (e2e `finance.spec.ts`, `finance-capacity-unit.spec.ts`) |
| Encarts Risques et Budget au tableau de bord | Vérifié sous Linux (e2e `risks.spec.ts`) |

> **Aucune méthode fournie n’active les risques ni le budget.** Aucun seuil n’est imposé. Pour les utiliser :
> configurez le module dans le Studio (onglet **Modules**, [chapitre 3](03-methodes-studio.md)), éventuellement en
> partant de l’**exemple recommandé**, marqué « Valeurs d’exemple non validées », ou importez une méthode d’exemple
> qui les active. Les échelles, seuils et catégories des captures sont des **exemples**.

## Risques

Onglet **Risques** du projet :

- **Nouvel élément : Risque** : titre, **Probabilité**, **Impact** (listes définies par la méthode), stratégie de
  traitement ;
- la **matrice** probabilité × impact et le **registre** montrent les mêmes risques ; chaque niveau est écrit et
  coloré ; un clic sur une référence ouvre la fiche ;
- un risque incomplet apparaît parmi les « non cotés » ;
- l’explication du calcul (score, seuils) est affichée.

![Registre et matrice](images/e01-risques-matrice.webp)

Un risque clos (dans la méthode d’exemple : transition **Clore**, commentaire obligatoire) sort de la sélection par
défaut (« Risques ouverts ») ; le champ **Sélection** « Tous les états (y compris terminés et annulés) »
le montre. Le niveau de risque peut aussi figurer en colonne dans une liste ou sur les cartes d’un Kanban.

![Niveau de risque dans une liste](images/ec09-liste-niveau.webp)

## Budget

Onglet **Budget** : **Nouvel élément : Ligne budgétaire** (objet de la dépense, catégorie, montants prévu, engagé,
réalisé). L’onglet affiche les totaux avec **leur règle de calcul**, les écarts, les alertes (dépassement, seuil
d’alerte de la méthode, enveloppe de la fiche projet) et les ventilations. Une ligne annulée est exclue des totaux,
et c’est écrit.

![Budget](images/e03-budget.webp)

## Charge et capacité

Onglet **Charge** : charge par ressource et par période (semaine ou mois, selon la méthode), à partir des éléments (responsable, dates, charge). Saisissez
une **capacité** par ressource ; une surcharge est signalée avec son calcul. L’onglet indique toujours **quelle
capacité est appliquée** : celle du projet ici ; la capacité partagée du portefeuille est rappelée sans être
appliquée. Une capacité saisie dans une autre unité est signalée, jamais convertie.

![Charge et surcharge](images/e04-charge.webp)

Limite : une ressource est un **nom libre** (champ personne) ; deux noms proches sont traités comme deux ressources.

## Au tableau de bord

Les encarts « Risques principaux » et « Budget » résument la situation et ouvrent les onglets détaillés.

![Encarts Risques et Budget](images/15-cockpit-risques-budget.webp)
