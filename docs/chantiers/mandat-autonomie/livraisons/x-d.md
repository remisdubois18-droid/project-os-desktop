# Livraison x-d — arbitrages financiers dans les deux sens, sauf l'effet d'une économie (mandat D-288, extension D, vague 2)

- Branche `claude/mandat-x-d`, base `7a2401a84`. Lignes du registre : EXT-D3, EXT-D5, S19, EXT-D4, EXT-D1.
- **Hors tranche : EXT-D2** (effet d'une économie approuvée : libérer, réaffecter, constater plus tard). La question Q10 n'a pas de réponse.
  Aucune baisse d'enveloppe, aucun montant négatif et aucune recette ne sont écrits par cette tranche.
- Données fictives dans tous les essais.

## Ce que le chef de projet peut faire

**Onglet « Impacts et fins réelles » > « Report au budget »** : le report d'une hausse approuvée est inchangé (EXT-D1). En dessous, un
nouveau bloc en lecture, « Écarts au budget et décisions » (EXT-D5, S19), montre :

- pour le prévu, l'enveloppe, l'engagé et le réalisé : le montant **initial** (première référence du projet), le montant **révisé ou réalisé**
  (aujourd'hui) et l'**écart** ;
- pour le prévu seulement : la part due aux **hausses approuvées reportées depuis la référence**, et le **reste sans décision** (une ligne
  modifiée à la main, par exemple) ;
- **chaque demande approuvée et son effet posé** : « reportée au budget (B-2) le 07/12/2026 » ; « hausse approuvée, pas encore reportée au
  budget » ; pour une économie : « économie approuvée : aucun effet au budget (le choix de son effet, libérer, réaffecter ou constater plus tard,
  n'est pas encore offert) ».

Recette du mandat, vérifiée à l'écran (e2e). Référence initiale : Licences prévu 2 000 €, enveloppe 10 000 €. Hausse C-1 de +1 000 € reportée
par le geste à l'écran, économie C-2 de −500 € approuvée, réalisé 1 200 € saisi. Le bloc montre :

- Prévu : 2 000 € → 3 000 €, +1 000 €, dont +1 000 € reportés, reste 0 € ;
- Enveloppe : 10 000 € → 11 000 € ;
- Réalisé : 0 € → 1 200 € ;
- les deux décisions qui expliquent les écarts.

**Onglet « Analyses » > dossier d'opportunité > « Rapprochement avec le budget »** (EXT-D4). La section est facultative. Le bouton « Rapprocher
du budget » n'existe que si le compte lit le budget. Il lit le budget **une fois, sur demande**, et montre côte à côte :

- les hypothèses tapées : investissement de départ et coûts sur la durée ;
- le budget approuvé : prévu et enveloppe ;
- le réalisé et la prévision : engagé, payé et coût final estimé ;
- l'écart de chaque montant à l'investissement tapé.

Devises différentes : aucun écart n'est calculé, rien n'est converti. « Figer ce rapprochement » en garde une **copie datée et signée** dans le
dossier. Elle est enregistrée par « Enregistrer », comme le reste du dossier. Les montants tapés ne sont **jamais remplacés**. Un rapprochement
figé ne bouge plus quand le budget change. « Retirer le rapprochement figé » le retire ; l'historique du projet garde l'enregistrement qui l'avait
figé.

## Changements visibles (justifiés, testés)

| Avant | Après | Pourquoi |
|---|---|---|
| Rien ne reliait les écarts du budget aux décisions. | Bloc « Écarts au budget et décisions » sous « Report au budget ». | EXT-D5, S19 (recette du mandat). |
| Le dossier d'opportunité n'offrait aucun rapprochement (D-274). | Section facultative « Rapprochement avec le budget », réservée aux comptes qui lisent le budget, figée à la main. | EXT-D4 : demande explicite du mandat D-288, qui précise D-274. |
| PDF du dossier | Sans rapprochement figé : inchangé. Avec : une table « Rapprochement figé » qui dit la date et l'auteur, **sans les montants** (voir le choix 2). | EXT-D4, prudence D-267. |
| Guide 06 | Une phrase sur le bloc des écarts (§ Budget). Une puce sur le rapprochement (§ Analyses), et la limite précisée. | Documentation. |

Inchangé : le report d'une hausse, son « Annuler », la phrase « Impact sur le coût négatif (économie) : montré, jamais reporté. », les totaux
du budget et l'onglet des références. Un dossier d'opportunité existant (sans la clé `reconciliation`) se lit et s'imprime exactement comme
avant ; un essai le vérifie.

## Règles (une seule implémentation chacune)

- `src/core/changes/report-budget.ts` :
  - `budgetDecisions` donne l'effet posé de chaque demande approuvée. Il réutilise `budgetReportAmount` : une économie n'est jamais
    reportable (EXT-D3).
  - `budgetVariances` donne initial, révisé, écart, part des hausses reportées **après** la référence, et reste sans décision. Un report
    antérieur à la référence est déjà dans l'initial : il n'est jamais compté deux fois (S19).
  - Les montants viennent de `baselines.compare`, le même calcul que l'onglet des références : `compareBudgetSnapshots`.
- `src/renderer/features/changes/load.ts` : `loadInitialComparison` lit la première référence. Il passe par `callIfAllowed`, donc aucun
  refus n'est inscrit.
- `src/core/analyses/opportunity.ts` : clé facultative `reconciliation` du dossier, avec un schéma strict ; un refus illisible est dit en
  une phrase. Fonctions :
  - `reconciliationBudgetOf` réutilise `snapshotBudget`, la règle des références ;
  - `reconciliationOf` copie les hypothèses et les totaux ;
  - `reconciliationRows` donne les rangées et les écarts, pour l'écran et pour le PDF.
- `src/core/analyses/opportunity-print.ts` : table du rapprochement ; montants seulement si `budgetReadable`.

**Aucune migration, aucune table, aucun contrat changé** (`src/core/contracts/api/*` non touché). La clé `reconciliation` est un ajout
facultatif au contenu JSON d'une analyse.

## Vérifications exécutées

- **Essais rouges d'abord.** Sources mises de côté (`git stash -- src docs`), essais gardés : 13 essais vitest rouges, plus le chargement
  de `tests/unit/changements-report-budget.test.ts` en échec ; l'e2e `mandat-extd.spec.ts` est rouge (bloc absent).
- **Mutations**, chacune rougit des essais puis est restaurée :
  - M1, économie traitée comme une hausse non reportée : 3 rouges ;
  - M2, garde « aucun négatif » de `budgetReportAmount` retirée : 4 rouges ;
  - M3, report antérieur à la référence compté : 3 rouges ;
  - M4, PDF qui imprime les montants par défaut : 3 rouges ;
  - M5, le geste « Figer » remplace l'investissement tapé : l'e2e rougit (attendu 2 500, reçu 3 000).
- **Vert.**
  - `tests/unit/mandat-extd.test.ts` (8) et `tests/unit/changements-report-budget.test.ts` (20).
  - `tests/integration/mandat-extd.test.ts` (4) et `tests/integration/bao22-dossier-pdf.test.ts` (18, dont 2 nouveaux).
  - `tests/integration/changements-report-budget.test.ts` et `tests/unit-web/changements-report-budget.test.ts`.
  - e2e `mandat-extd.spec.ts`, `changements-report-budget.spec.ts` et `bao22-dossier.spec.ts` (3 sur 3).
  - `npm run typecheck`, `lint:boundaries`, `lint:overlaps --statique`.
- **Suite vitest complète** (`npx vitest run`) : 2 233 fichiers verts, 5 en échec (6 essais), dont :
  - `bao22-dossier-ecran` (voir plus bas) ;
  - 4 fichiers déjà rouges sur la base `7a2401a84`, rejoués sur ses sources : `equipe-droits-s2c-liste` (2),
    `equipe-droits-s2c-relecture-2b`, `sm26-ecrans-attendus` et `mandat-b2-diaporama`. Ils sont hors tranche.
- **Parcours d'écran** (e2e) : report de la hausse, lecture des écarts et des deux décisions, puis rapprochement du dossier, figé et
  enregistré.
- **Pannes** :
  - version concurrente du dossier (e2e et intégration) : l'enregistrement est refusé, et le rapprochement figé reste ;
  - report fait avant la référence ; aucune référence ;
  - budget modifié après le figé : le figé ne bouge pas.
- **Accès limité** (intégration, comptes d'équipe) :
  - un compte qui lit le projet et ses références, mais pas le budget, ne reçoit aucun montant initial ni révisé (`budget: null`), et
    `finance.budget` n'est pas appelé ;
  - un compte sans les références n'appelle rien ;
  - aucun refus n'est inscrit ;
  - le PDF de Lou ne porte pas les montants du rapprochement ;
  - l'export anonymisé donne un pseudonyme à l'auteur du rapprochement.

## Essai existant rouge (hors des fichiers attribués)

`tests/unit-web/bao22-dossier-ecran.test.ts`, essai « garde de source : aucune méthode `finance.*` » (ligne 97). Il interdit toute chaîne
`'finance.…'` dans `OpportunityContent.tsx`. C'est la règle D-274 que EXT-D4 précise : la section appelle `permissionFor('finance.budget', …)`
et `callIfAllowed('finance.budget', …)`, derrière le bouton seulement. Aucun appel n'a lieu au rendu ; l'essai voisin « aucun appel fait au
rendu » reste vert. Passage proposé à la coordination (fichier non touché) :

```ts
// avant
expect(src).not.toMatch(/['"`]finance\.[a-zA-Z]/);
// après (mandat D-288, EXT-D4 : seule la lecture du budget, sous le droit, est admise)
expect(src.replace(/(permissionFor|callIfAllowed)\('finance\.budget'/g, '')).not.toMatch(/['"`]finance\.[a-zA-Z]/);
```

## Choix de la session, à confirmer

1. **Première référence = montants initiaux** : celle dont le numéro est le plus petit. La personne ne choisit pas la référence.
2. **PDF du dossier** : le serveur (`export-pdf.ts`, hors tranche) ne lit pas le budget. Le PDF dit donc seulement « Rapprochement figé le …
   par … », sans les montants, pour tous les comptes (D-267). L'impression des montants est prête (`budgetReadable`) mais n'est pas branchée.
3. **Écran** : un compte qui lit le dossier sans lire le budget voit la date et l'auteur, jamais les montants. **Limite** : `analysis.get`
   rend toujours le contenu complet du dossier, rapprochement compris, à qui lit les analyses (groupe « Projets »). Le filtre du serveur est
   hors tranche.
4. **Auteur du figé** : le nom lu comme « Mes cartes » (`readScreenScope` : compte choisi en équipe, sinon nom de session du poste). Sans nom
   connu, « Figer » est refusé avec une phrase. La date est l'heure du poste ; l'historique du projet garde aussi l'auteur réel de
   l'enregistrement.
5. **Part des décisions** : elle n'est calculée que pour le prévu, où une ligne reportée vaut exactement l'impact. Pour l'enveloppe, la
   colonne dit « — » : un report peut ne pas l'avoir relevée (droit, champ vide), et rien ne le prouve.
6. **Écart du rapprochement** = montant du budget − investissement tapé. Les coûts annuels sont montrés à part, sans écart.
7. Un poste d'une version plus ancienne refusera au rejeu un dossier qui porte `reconciliation` (schéma strict). C'est sans effet en V1 sur
   un seul poste (D-289).

## Points ouverts

- **Q10** (EXT-D2) : l'économie reste « montrée, aucun effet ». Le bloc des écarts est prêt pour l'effet posé : il suffira d'ajouter son
  genre à `BudgetDecisionEffect`.
- Le filtre de `analysis.get` pour un compte sans « Lire le budget » (`access/service.ts`, `filterResult`) et le branchement de
  `budgetReadable` dans `export-pdf.ts` relèvent de la coordination ou de leur responsable.
- Recette sur poste Windows et par une personne réelle : à qualifier (Q12).
