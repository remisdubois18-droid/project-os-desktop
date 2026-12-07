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
du budget » n'existe que **sur un poste en mode individuel** (V1, D-289) **et** si le compte lit le budget (une seule règle,
`reconciliationAccess`, voir le choix 3). Il lit le budget **une fois, sur demande**, et montre côte à côte :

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
| Le dossier d'opportunité n'offrait aucun rapprochement (D-274). | Section facultative « Rapprochement avec le budget », offerte seulement en mode individuel avec « Lire le budget », figée à la main. En équipe : une phrase dit pourquoi elle n'est pas offerte (lecteur du budget) ; rien sinon. | EXT-D4 : demande explicite du mandat D-288, qui précise D-274 ; prudence D-267 (relecture, voir plus bas). |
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
  - `reconciliationAccess` : **la seule règle d'accès** (ouvert = mode individuel et « Lire le budget » à `yes`) ; elle commande à la fois
    « Rapprocher », « Figer » et la lecture des montants figés à l'écran ;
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

## Essai existant rouge (hors des fichiers attribués, toujours rouge)

`tests/unit-web/bao22-dossier-ecran.test.ts`, essai « garde de source : aucune méthode `finance.*` » (ligne 97). Il interdit toute chaîne
`'finance.…'` dans `OpportunityContent.tsx`. C'est la règle D-274 que EXT-D4 précise : la section appelle `permissionFor('finance.budget', …)`
et `callIfAllowed('finance.budget', …)`, derrière le bouton seulement. Aucun appel n'a lieu au rendu ; l'essai voisin « aucun appel fait au
rendu » reste vert. Passage proposé à la coordination (fichier non touché ; essayé sur une copie locale : 11 sur 11 verts), ou toute garde
équivalente qui n'admet que `permissionFor` et `callIfAllowed` sur `'finance.budget'` :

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
3. **Rapprochement seulement sur un poste en mode individuel** (`reconciliationAccess`, relecture du 2026-12-07). En équipe, ni « Rapprocher »,
   ni « Figer », ni les montants d'un rapprochement figé ne sont montrés, même à un lecteur du budget ; « Retirer » reste offert à un lecteur
   du budget (il ne montre rien). Raisons : le serveur ne filtre pas le rapprochement figé (voir « Limites restantes ») ; et un compte qui ne
   lit qu'une partie des lignes reçoit un `finance.budget` recalculé sur ses seules lignes (`access/service.ts`, `budgetOfReadLines`) : il
   figerait des totaux partiels sous l'étiquette « Budget approuvé », ou lirait des totaux complets qu'il ne doit pas déduire. L'écran ne sait
   pas dire qu'un compte lit **tout** le budget (la règle existe au serveur pour `baselines.compare`, `readsEveryItem`/`readsWholeProject`) :
   le mode individuel (aucun compte, tout est lu) est la seule condition sûre. Prudent et réversible : il suffira d'élargir
   `reconciliationAccess` quand le serveur filtrera.
4. **Auteur du figé** : le nom lu comme « Mes cartes » (`readScreenScope` : compte choisi en équipe, sinon nom de session du poste). Sans nom
   connu, « Figer » est refusé avec une phrase. La date est l'heure du poste ; l'historique du projet garde aussi l'auteur réel de
   l'enregistrement.
5. **Part des décisions** : elle n'est calculée que pour le prévu, où une ligne reportée vaut exactement l'impact. Pour l'enveloppe, la
   colonne dit « — » : un report peut ne pas l'avoir relevée (droit, champ vide), et rien ne le prouve.
6. **Écart du rapprochement** = montant du budget − investissement tapé. Les coûts annuels sont montrés à part, sans écart.
7. Un poste d'une version plus ancienne refusera au rejeu un dossier qui porte `reconciliation` (schéma strict). C'est sans effet en V1 sur
   un seul poste (D-289).

## Reprise après relecture indépendante (2026-12-07)

Chaque point a été vérifié ; tous sont justes et appliqués (ou écrits ici quand ils sortent des fichiers attribués).

- **Bloquant, fuite des montants à un compte sans « Lire le budget » : confirmé et fermé côté écran.** Essai jetable exécuté puis retiré
  (mode équipe, Lou : groupes projects, items, links, history en lecture ; `finance.budget` refusé) : `analysis.get`, `analysis.list` et
  `history.list` portent tous les trois le montant 7 777 du rapprochement figé. Correctif dans les fichiers attribués : `reconciliationAccess`
  (noyau) n'ouvre le rapprochement qu'en mode individuel (choix 3). Essai rouge d'abord : 5 essais rouges sur les sources d'avant la reprise
  (`tests/unit/mandat-extd.test.ts`, `tests/unit-web/mandat-extd-rapprochement-ecran.test.ts`, `tests/integration/mandat-extd.test.ts`).
  **Accès limité éprouvé sur l'API** (`tests/integration/mandat-extd.test.ts`, dernier essai) : avec le vrai `readScreenScope` et le vrai
  `permissionFor`, la règle rend `open` en mode individuel, `team` pour un lecteur du budget en équipe, `no_right` pour Lou ; le dossier
  enregistré en équipe ne porte aucun rapprochement ; Lou ne reçoit ni `"reconciliation":{`, ni 7 777, 10 777 ou 11 000 par `analysis.get`,
  `analysis.list` et les événements du dossier dans `history.list` ; aucun refus inscrit.
- **Réserve, totaux partiels sous « Budget approuvé » : juste (lu dans le code, non exécuté).** Fermée par la même règle : en équipe rien
  n'est lu ni figé ; en mode individuel tout le budget est lu. Aucune seconde règle.
- **Réserve, masquage à l'écran non protégé (mutation A) : juste.** Nouvel essai `tests/unit-web/mandat-extd-rapprochement-ecran.test.ts`
  (rendus réels) : sans le droit (`no`, `partial`), en individuel comme en équipe, la date et l'auteur seulement, aucun des montants, ni
  « Rapprocher », ni « Figer », ni « Retirer » ; en équipe, aucun montant même pour un lecteur du budget ; mode inconnu : rien d'offert.
- **Réserve, mutation B (enveloppe vide figée à 0) : juste.** Essai ajouté sur `reconciliationBudgetOf` sans enveloppe et avec une
  enveloppe vide : `null`, jamais 0 ; rangée « non suivi ».
- **Réserve, rapprochement inventé par `analysis.update` : juste.** Le retrait est maintenant réservé à `canBudget` (écran et fonction
  `remove`). Le serveur, lui, accepte toujours un rapprochement écrit par tout compte qui modifie les analyses, avec des montants et un
  auteur quelconques : le schéma (`opportunity.ts`) contrôle la forme, pas le droit ni l'auteur. Voir « Limites restantes ».
- **Réserve, garde rouge de `bao22-dossier-ecran` : juste.** Le passage proposé ne suffisait pas : le commentaire d'en-tête citait
  `` `finance.budget` `` entre accents graves. Commentaire reformulé ; le passage proposé (plus bas) a été **essayé** sur une copie locale de
  l'essai, puis l'essai remis tel quel : 11 sur 11 verts.
- **Réserve, guide 06 § Analyses : juste.** La phrase « le dossier se lit sans le droit « Lire le budget », et ne contient que ce qui y a
  été tapé » est corrigée dans la même puce (« sans rapprochement figé, le dossier ne contient que ce qui y a été tapé »), et la puce du
  rapprochement dit « mode individuel » et l'historique.
- **Réserve, mutation D (dates des traces perdues dans `BudgetReportSection.tsx`) : juste.** Seul l'e2e `mandat-extd.spec.ts` la tue
  (« dont hausses reportées » attendu +1 000 €) : l'essai d'intégration recopie le branchement `tracesOf` au lieu d'appeler l'écran. Accepté,
  l'e2e couvre ce cas.

Mutations de la reprise, chacune rougit puis est restaurée : A, table figée montrée quel que soit le droit : 3 rouges ; B, enveloppe vide
figée à 0 : 1 rouge ; C, `reconciliationAccess` ouvert en équipe : 3 rouges (dont l'essai d'API) ; D', « Retirer » sans `canBudget` : 1 rouge.

Revérification de la reprise, toutes exécutées :

- `npm run typecheck`, `npm run lint:boundaries` (conformes), `npm run lint:overlaps -- --statique` (aucun chevauchement) ;
- vitest ciblés : `tests/unit/mandat-extd.test.ts`, `tests/unit-web/mandat-extd-rapprochement-ecran.test.ts`,
  `tests/integration/mandat-extd.test.ts`, `tests/unit/changements-report-budget.test.ts`, `tests/integration/changements-report-budget.test.ts`,
  `tests/unit-web/changements-report-budget.test.ts`, et tous les `bao22-*` (16 fichiers) : tout vert sauf la garde déjà rouge de
  `bao22-dossier-ecran` (1 essai, plus haut) ;
- e2e (build, puis `PROJECT_OS_REQUIRE_ACCESS=1`) : `mandat-extd.spec.ts`, `bao22-dossier.spec.ts`, `changements-report-budget.spec.ts` :
  3 sur 3. L'e2e reste en mode individuel ; le mode équipe de l'écran est couvert par les rendus réels (unit-web) et l'essai d'API.

## Limites restantes (hors fichiers attribués, pour la coordination)

- **Dossier figé en mode individuel, puis passage en équipe** : le rapprochement reste dans `data` et dans l'événement `analysis.updated`
  (`changes.after = data`, `src/backend/modules/analyses/service.ts`). Vérifié par l'essai jetable : Lou lit alors 7 777 par `analysis.get`,
  `analysis.list` et `history.list`. « Retirer » enlève le rapprochement du dossier, pas de l'historique. Passage à prévoir dans
  `src/backend/modules/access/service.ts` (`filterResult`) : pour un compte qui ne lit pas **tout** le budget du projet (même règle que
  `baselines.compare`), retirer `data.reconciliation` (ou le réduire à `frozenAt`, `frozenBy`) dans `analysis.get`, `analysis.list` et
  `changes[].after` des événements `analysis.*` de `history.list` (et dans tout export de l'historique). Tant que ce filtre manque, le passage
  en équipe d'un espace qui a figé un rapprochement expose ses montants aux lecteurs des analyses. Sans effet en V1 (un poste seul, D-289).
- **Écriture d'un rapprochement par l'API** : `analysis.update` accepte un rapprochement inventé (montants, `frozenBy`) de tout compte qui
  modifie les analyses. Passage à prévoir au serveur (`analyses/service.ts`, `checkedData`, ou `access`) : refuser un `reconciliation`
  nouveau ou changé d'un compte qui ne lit pas tout le budget, et poser `frozenBy` d'après le compte. Hors tranche.

## Points ouverts

- **Q10** (EXT-D2) : l'économie reste « montrée, aucun effet ». Le bloc des écarts est prêt pour l'effet posé : il suffira d'ajouter son
  genre à `BudgetDecisionEffect`.
- Le filtre du rapprochement au serveur (`analysis.get`, `analysis.list`, événements `analysis.*` de `history.list`, voir « Limites
  restantes ») et le branchement de `budgetReadable` dans `export-pdf.ts` relèvent de la coordination ou de leur responsable. Ouvrir le
  rapprochement en équipe (élargir `reconciliationAccess`) attend ce filtre : décision à confirmer.
- Recette sur poste Windows et par une personne réelle : à qualifier (Q12).
