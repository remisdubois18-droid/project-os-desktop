# Relance 1 de la tranche decision-motif (moment C, CH-356)

Consigne de la coordination, après la relecture indépendante de ta branche `claude/mandat-decision-motif` (tête `c96c048a4`).
Verdict : **prête avec corrections**, aucun point bloquant. Le bloc est conforme dans la fiche du projet, pour le point, le jalon et la
clôture.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/decision-motif.md`. Commence par
fusionner `origin/claude/mandat-autonomie-cp` dans ta branche (fusion, jamais de réécriture). Un commit par point au moins. Rejoue ce
que chaque point touche, puis la fin du § 5 de ta consigne.

**Extension d'attribution (CH-356)** : `src/renderer/features/projects/views/KanbanBoardMenu.tsx`, l'appel de `ClosureDialog` dans
`ClosureEntryDialogs` (l. 48 environ) et son import seulement.

## R1. Le motif aussi depuis le menu du tableau

**Constat.** `KanbanBoardMenu.tsx:48` appelle `ClosureDialog` sans `why`. Méthode Agile, étapes non passées : depuis ce menu, la
fenêtre ne propose que « Passage par exception justifiée » et ne dit pas pourquoi, alors que `ClosurePanel.tsx:1-4` promet les mêmes
textes aux deux portes. Ton passage « facultatif » est nécessaire.

**À faire.** `why={closureWhy(o, kinds)}` dans cet appel, import de `closureWhy` depuis `'../ClosurePanel'`. Essai unit-web (motif
présent depuis le menu, absent quand « Validé » est proposé) ; mutation.

## R2. Une seule règle « point pour information » (CH-12)

`decision-why.ts:42-43` réécrit la règle avec `p.level === 'info'`. Emploie la règle déjà portée par l'aperçu du point
(`p.canApprove ? [] : p.checks`, à vérifier sur les données réelles) ou la fonction du noyau qui la porte ; aucune copie. Rejoue les
essais du bloc.

## R3. Note de livraison et guide

- Mutation 2 : rejoue-la et donne le vrai nombre de rouges sur la tête ; ligne 26 : « 2 essais » → le vrai compte pour le jalon avec un
  point manquant.
- Hash complet du second commit (`c96c048a4c321c9d7e75db363b864ed2835a7161`) et des suivants.
- Phrase pour le guide 05 : sans « le dit » ambigu ; cite aussi les prérequis ordinaires (documents, visa, points obligatoires).
  Exemple : « Quand « Validé » n'est pas proposé, la fenêtre de décision dit pourquoi : documents ou visa manquants, points
  obligatoires non décidés, ou décision réservée à un autre rôle. » Le guide 05 est tenu par j4b : la phrase va dans ta note, la
  coordination la pose.
- Limite : le motif reste celui de l'ouverture tant que la fenêtre est ouverte (comme les décisions proposées).

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
