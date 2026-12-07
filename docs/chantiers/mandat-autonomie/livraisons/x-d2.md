# Livraison x-d2 — effet d'une économie approuvée, au choix de la personne (mandat D-288, extension D, vague 3 bis)

- Branche `claude/mandat-x-d2`, arbre `/home/user/wt-v3-x-d2`, base `9a389c79c` (inscription CH-333 sur `19f911533`).
- Lignes du registre : **EXT-D2** (les trois effets, tracés et annulables), **EXT-D5** (partie économie : effet posé dans « Écarts au
  budget et décisions », part des décisions au prévu), **S19** (économie libérée réconciliée avec une hausse et une commande, sans double
  comptage), **EXT-D3** (garde de non-régression : aucun montant négatif écrit, aucune ligne de recette).
- Décision confirmée : **D-290 (Q10)**, mot pour mot : pour une économie approuvée par une demande de changement, trois effets au choix de
  la personne — libérer (baisse de l'enveloppe), réaffecter vers une autre ligne, constater plus tard (par défaut, aucun montant changé) ;
  chaque effet tracé et annulable ; jamais de montant négatif ni de recette.
- **Décision de la coordination après relecture (choix a)** : « Libérer » = baisse de l'**enveloppe seule**, comme le dit D-290. La baisse
  du prévu de la ligne choisie est une **case facultative, décochée par défaut** (« Baisser aussi le prévu de B-1 de 500 € ») ; la ligne
  choisie reste l'ancre de la trace. Choix de la session, à confirmer (voir « Choix à confirmer »).
- Données fictives dans tous les essais. Statut : **livré sur la branche, non intégré** ; « terminé » attend l'intégration et la
  vérification sur le produit assemblé.

## Ce que le chef de projet peut faire

**Onglet « Impacts et fins réelles » > « Report au budget »**. Sur la rangée d'une économie approuvée, la phrase « Impact sur le coût négatif
(économie) : montré, jamais reporté. » reste mot pour mot, et un bouton **Choisir l’effet** ouvre le panneau « Effet de l’économie de C-2 ».
Trois choix :

- **Constater plus tard** (coché par défaut) : rien n'est écrit ; aucun bouton n'écrit ; la page dit « Rien n’est écrit : l’économie reste à
  constater plus tard. ».
- **Libérer** : la personne choisit la ligne qui porte la trace de l'effet ; par défaut, seule l'enveloppe baisse (« Enveloppe : 11 000 € →
  10 500 € » ; « B-1 Licences : prévu inchangé (2 000 €) ; la ligne porte la trace de l’effet. ») ; message « Économie libérée : enveloppe
  baissée à 10 500 € ; prévu de B-1 inchangé. ». Case **Baisser aussi le prévu de B-1 de 500 €** cochée : l'aperçu dit les deux montants
  (« B-1 Licences : prévu 2 000 € → 1 500 € ») et, si la ligne est répartie par année, le signal qui apparaîtra (« Signal attendu sur B-1 :
  « Répartition supérieure au prévu de 500 € » (la répartition par année n’est pas changée). ») ; message « Économie libérée : enveloppe
  baissée à 10 500 € ; prévu de B-1 baissé à 1 500 €. ». La case est inactive, avec sa phrase, si le prévu de la ligne ne couvre pas
  l'économie (« Le prévu de B-4 (300 €) est inférieur à l’économie : il ne peut pas baisser. »).
- **Réaffecter** : une ligne dont le prévu couvre l'économie, puis la ligne qui la reçoit (différente) ; aperçu « B-1 Licences : prévu
  2 000 € → 1 500 € », « B-2 … : prévu 1 000 € → 1 500 € », « Enveloppe et prévu total inchangés. » (et le signal de répartition de la source,
  s'il y en a un) ; message « Économie réaffectée : prévu de B-1 baissé à 1 500 € ; prévu de B-2 porté à 1 500 €. ».

Chaque écriture est suivie de sa trace (une par écriture). Si une écriture échoue en cours, la page dit ce qui a été écrit (« Enveloppe
baissée à 10 500 €, mais le prévu de B-1 n’a pas été baissé (la ligne B-1 a changé depuis l’aperçu). La trace dit ce qui a été écrit ;
« Annuler » le remet. »), la décision montre l'effet réellement posé et un second effet est refusé.

**Annuler** (aussitôt après le geste, comme le report B-2) remet exactement ce qui a été écrit, retire les traces et remet l'enveloppe si elle
n'a pas changé : « Effet de l’économie annulé : prévu de B-1 remis à 2 000 €. Traces retirées. Enveloppe remise à 11 000 €. ». Un effet déjà
posé bloque un second effet : « Effet déjà posé (économie libérée : B-1) : un second effet est refusé tant que cette trace existe. Limite :
deux postes peuvent poser le même effet avant synchronisation. » ; il bloque aussi le report au budget de la même demande : « Un effet
d’économie est déjà posé pour cette demande (…) : le report au budget est refusé tant que cette trace existe. ».

Le bloc **Écarts au budget et décisions** dit l'effet posé et compte, pour le prévu, les hausses reportées et les baisses de prévu posées par
une économie après la référence (colonne « Dont décisions posées depuis ») :

| Effet posé | Texte de la décision | Part au prévu |
|---|---|---|
| Aucun (défaut) | « économie approuvée : aucun effet au budget, à constater plus tard (par défaut). » | 0 |
| Libérée, enveloppe seule | « économie libérée (B-1) le 07/12/2026 : enveloppe baissée, prévu inchangé. » | 0 |
| Libérée, case cochée | « économie libérée (B-1) le 07/12/2026 : enveloppe et prévu baissés. » | − montant |
| Réaffectée | « économie réaffectée de B-1 vers B-2 le 07/12/2026. » | 0 |
| Réaffectation interrompue (source seule écrite) | « économie réaffectée de B-1 le 07/12/2026 : écriture interrompue, aucune ligne ne l’a reçue. » | − montant |

Recette (case cochée) : prévu 2 000 € → 2 500 €, écart +500 €, dont décisions +500 €, reste 0 € ; enveloppe 10 000 € → 10 500 €. Par défaut
(enveloppe seule) : prévu 2 000 € → 3 000 €, dont décisions +1 000 € (la hausse), reste 0 € ; enveloppe 10 000 € → 10 500 €.

### Cas prudents (une phrase les dit, l'économie reste à constater plus tard)

| Cas | Ce que dit la rangée ou le panneau |
|---|---|
| Sans `items.update` ou sans `links.create` (droit « non » ou partiel) | « Votre compte ne peut pas modifier d’élément ou poser de lien dans ce projet : l’économie reste à constater plus tard. » |
| Projet non modifiable | « Ce projet n’est pas modifiable : l’économie reste à constater plus tard. » |
| Traces des effets non lues (`links.list`) | « Les traces des effets d’économie ne sont pas lues pour votre compte : l’économie reste à constater plus tard. » ; le bloc des écarts n'est pas montré. |
| Aucune ligne qui puisse porter la trace | « Aucune ligne du budget ne peut porter la trace de cette économie (prévu saisi, ligne non annulée) : l’économie reste à constater plus tard. » |
| Budget de la méthode sans prévu | « Le budget de la méthode ne suit pas le prévu : l’économie reste à constater plus tard. » |
| Demande déjà reportée au budget (`changes.reported`) | Pas de « Choisir l’effet » ; la phrase du report (« Déjà reportée au budget (…) ») suffit. |
| Droits ou traces pas encore lus | Ni bouton ni phrase : la rangée est celle d'avant. |
| « Libérer » : pas d'enveloppe, enveloppe vide, sans `projects.update`, enveloppe < économie | Choix inactif : « Libérer n’est pas offert : pas d’enveloppe dans la méthode. » ; « … : enveloppe non saisie (elle n’est jamais comptée comme 0). » ; « … : votre compte ne peut pas modifier la fiche du projet. » ; « … : l’enveloppe (300 €) est inférieure à l’économie (500 €). » |
| « Réaffecter » sans deux lignes, dont une qui couvre l'économie | Choix inactif : « Réaffecter n’est pas offert : il faut au moins deux lignes du budget, dont une qui porte l’économie. » |
| Fiche du projet changée entre l'aperçu et la confirmation (libérer) | « La fiche du projet a changé : rouvrez l’aperçu. » ; rien n'est écrit. |
| Ligne changée entre l'aperçu et la confirmation | Libérer, case cochée : l'enveloppe est écrite et tracée, le prévu non, c'est dit ; réaffecter, source changée : « La ligne B-1 a changé depuis l’aperçu : rouvrez l’aperçu. », rien d'écrit ; cible changée : la source seule est écrite et tracée, c'est dit. |
| « Annuler » après un changement de la ligne | « Ligne B-1 gardée : elle a changé depuis l’effet ; sa trace reste. L’enveloppe reste baissée, comme la ligne. » ; en réaffectation, les deux lignes sont gardées dès que l'une a changé. |
| « Annuler » après un changement de l'enveloppe | Ligne remise, traces retirées, enveloppe non touchée : « L’enveloppe a changé depuis le report : elle n’est pas remise. » (phrase B-2 réutilisée). |

## Changements visibles (justifiés, testés)

| Avant | Après | Pourquoi |
|---|---|---|
| Économie approuvée : « montré, jamais reporté », sans geste. | Même phrase, plus **Choisir l’effet** (ou la phrase de son cas prudent). | EXT-D2, D-290. |
| Décision : « économie approuvée : aucun effet au budget (le choix de son effet, libérer, réaffecter ou constater plus tard, n’est pas encore offert). » | « économie approuvée : aucun effet au budget, à constater plus tard (par défaut). » et les textes du tableau plus haut. | D-290 ; le préfixe vérifié par l'e2e `mandat-extd.spec.ts` (l. 78 et 96) est gardé. |
| Colonne « Dont hausses reportées depuis » | « Dont décisions posées depuis ». | EXT-D5, S19. |
| Hausse approuvée : « Aperçu du report au budget » dès que les traces du report sont lues. | Refusé, avec une phrase, si une trace d'effet d'économie existe pour la demande (R-B). | Un seul effet par demande. |
| Note de la règle de la section | Une phrase ajoutée sur « Choisir l’effet » ; les deux fragments vérifiés sont gardés. | Documentation à l'écran. |
| Le bloc des écarts s'affichait dès les traces du report lues. | Il attend aussi les traces des effets d'économie. | Jamais « à constater » d'une économie déjà libérée. |

Inchangé : le report d'une hausse, son aperçu, son « Annuler » (`applyBudgetReport` écrit l'enveloppe par `writeEnvelope`,
`undoBudgetReport` la remet par `restoreEnvelope`, même comportement ; `changements-report-budget` vert), `loadReportedLinks`,
`loadBudgetReportRights`, la phrase BUDGET_REFUSAL.negative.

## Règles (une seule implémentation chacune)

- `src/core/changes/report-budget.ts` (ajouts ; aucune ligne existante retirée) :
  - `savingAmount` : montant de l'économie, par `budgetReportAmount` (statut `negative`) ; aucune seconde règle du signe ;
  - `envelopeReleaseOf` : `release` (arrondi au centime), `no_field`, `empty`, `no_right`, `insufficient` (après < 0 : refusé), `nothing` ;
    les trois cas prudents communs sont tirés dans l'aide privée `envelopeOrCaution`, partagée avec `envelopeRaiseOf` (résultats inchangés) ;
  - `savingLineCandidates(def, setup, items, amount)` : types qui suivent le prévu (configuration reçue de l'écran), prévu numérique saisi (ni
    vide ni formule), état non « annulé » (`stateCategory`), `canGive` = prévu ≥ montant ;
  - `plannedChangeOf` : avant, après ; refus si après < 0 ;
  - `BudgetDecisionEffect` : `released` (avec `planned`) et `reallocated` ajoutés ; `saving` reste l'économie sans effet ;
  - `budgetDecisions(rows, tracesOf, savingTracesOf?)` : la trace `changes.reported` l'emporte, puis les traces d'économie, puis le montant ;
  - `budgetVariances` : part des décisions au prévu = hausses reportées + effet au prévu des économies posées après la référence
    (`savingPlannedCents`, lu des traces : −montant pour un prévu baissé, +montant pour un prévu monté) ; enveloppe « — ».
- `src/renderer/features/changes/load.ts` : genres `changes.released` (enveloppe baissée, vers la ligne ancre), `changes.released_planned`
  (prévu de cette ligne baissé), `changes.reallocated` (source baissée), `changes.reallocated_to` (cible montée), conformes à
  `LINK_KIND_PATTERN` ; `loadSavingLinks` (quatre `callIfAllowed('links.list', …)`, `null` sans le droit). `loadReportedLinks` non touché.
- `src/renderer/features/changes/report-budget.ts` :
  - `writeEnvelope` et `restoreEnvelope` : **aides uniques** de l'écriture et de la remise de l'enveloppe, pour le report et l'économie (R-D) ;
  - `loadSavingRights` (nouvelle) ; `savingPreviewOf` (avec `splitSignalOf`, même règle que l'onglet Budget : `lineYearsOutlook`,
    `plannedSplitSignal`) ; `savingChoicesOf`, `savingSourcesOf`, `lowerPlannedWhy`, `savingWriteOf`, `savingPreviewSentences` ;
  - `applySavingEffect` : chaque écriture suivie de sa trace ; une trace refusée arrête l'effet ; ne lève jamais ;
  - `undoSavingEffect` : rev de notre écriture ; en réaffectation, les deux rev relus par `items.get` avant toute remise ; traces retirées si
    `links.delete` est lu permis ; enveloppe par `restoreEnvelope` ;
  - `budgetDecisionsOf` (branchement des traces de l'écran, éprouvé tel quel par l'intégration), `savingTraceTextOf`, `savingOfferOf`.
- `SavingEffectPanel.tsx` (nouveau) et `BudgetReportSection.tsx` : panneau, case, rangée, refus du report (R-B) ; aucun appel au rendu ;
  jamais `finance.budget` (D-267).

**Aucun contrat, aucune méthode d'API, aucun droit, aucune migration.** `docs/CONTRACTS.md` § 8 : aucune ligne (à confirmer à l'intégration).

## Vérifications exécutées (Linux)

Première livraison (`b4a859288`, `0a404338e`) : essais rouges d'abord sur les sources de la base `9a389c79c` (24 rouges et 4 verts, gardes
de non-régression, sur 28 ; essai unit-web en échec au chargement ; e2e rouge sur la base extraite et construite dans le scratchpad, au
texte de la décision) ; mutations M1 à M7 rouges (rejouées après la reprise, plus bas).

État après la reprise (commit `1d60e4dbf`), toutes les commandes exécutées sous les verrous :

- `tests/unit/mandat-x-d2-economie.test.ts` (19), `tests/unit-web/mandat-x-d2-economie-ecran.test.ts` (20),
  `tests/integration/mandat-x-d2-economie.test.ts` (14) : **53 sur 53** ;
- non-régression : `changements-*` (unitaire, unit-web, intégration), `mandat-extd` (unitaire, intégration) et
  `mandat-extd-rapprochement-ecran`, `changements-config`, `recovery-fields-ecrans`, `f3b-garde-inventaire`, `w4-1-journal-genres`, gardes de
  mots `aud-5-pluriels-*`, `aud-6-pluriel-*`, `aud-7-mots-ecran`, plus les trois nouveaux : **29 fichiers, 239 essais, tous verts** ;
- suites complètes `tests/unit` et `tests/unit-web` : **1 231 fichiers verts, 2 sautés ; 15 860 essais verts, 49 sautés** ;
- essais d'intégration qui lisent les sources de l'interface (98 fichiers) : 97 verts ; **1 rouge déjà rouge sur la base**, hors tranche :
  `tests/integration/w4-1-journal-genres-ecran.test.ts` (« document_proof » absent du tableau de l'écran) ;
- `npm run typecheck` : conforme ; `npm run lint:boundaries` : conformes ; `npm run lint:overlaps` (statique) : aucun chevauchement ;
- e2e (`node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off`) : `mandat-x-d2-economie.spec.ts`,
  `changements-report-budget.spec.ts`, `mandat-extd.spec.ts` : **3 sur 3**. Captures `test-results/screens/mandat-x-d2-01-apercu-liberer.png`,
  `mandat-x-d2-02-economie-liberee.png`, `mandat-x-d2-03-economie-reaffectee.png` (dossier ignoré par git) ;
- phrases proposées pour les guides 05 et 06 (plus bas) : posées sur une copie jetable de la branche, les 29 fichiers d'essai qui lisent
  `docs/guide/` passent (380 essais verts).

Parcours d'écran (e2e) : référence initiale, hausse C-1 reportée par le geste, décision C-2 « à constater plus tard » ; panneau ouvert sur
« Constater plus tard », rien écrit ; « Libérer » sur Licences : case décochée par défaut (enveloppe seule à l'aperçu), cochée (deux
montants) ; panne `projects.update` par l'API entre l'aperçu et la confirmation : « La fiche du projet a changé : rouvrez l’aperçu. », rien
écrit ; rouvert et confirmé : décision « économie libérée (B-1) le … : enveloppe et prévu baissés. », écart du prévu +500 € dont +500 €,
enveloppe 10 500 € relue par l'API, traces `changes.released` et `changes.released_planned` ; « Annuler » : 11 000 € et 2 000 €, traces
retirées ; réaffecter de Licences vers B-2 : 1 500 € et 1 500 €, enveloppe 11 000 € ; relance : trace gardée, second effet refusé.

Accès limité (intégration, espace d'équipe, vrais `permissionFor` et `callIfAllowed`) : sans `items.update` (Lou) ou sans `links.create`
(Max) : bouton non offert, aucun appel d'écriture, **0 refus inscrit** ; sans `projects.update` (Paul) : « Libérer » non offert (phrase),
« Réaffecter » offert et écrit ; compte qui lit une partie des lignes (Pia) : seule Licences est proposée ; le pont d'essai note chaque
méthode reçue du code de l'écran : `finance.budget` jamais appelé.

## Reprise après relecture indépendante (verdict : conforme avec réserves)

Chaque point a été appliqué ; essais écrits d'abord, puis le code. **Rouges sur `0a404338e`** (sources d'avant la reprise, essais
nouveaux) : 18 essais rouges sur 53 (dont les deux essais R-A, R-B, le choix a, la part des décisions sur l'enveloppe seule et la
réaffectation interrompue) ; l'e2e mis à jour, sur `0a404338e` construit dans le scratchpad, est rouge à la case « Baisser aussi le prévu »
(absente). Les gardes déjà présentes (R2, R5, R9, en-tête) sont prouvées par leur mutation.

- **R-A, panne au milieu d'un effet sans trace : corrigé (voie préférée).** Chaque écriture est suivie de sa trace, une par écriture
  (`changes.released` après l'enveloppe ; `changes.released_planned` après le prévu de la ligne ; `changes.reallocated` après la source ;
  `changes.reallocated_to` après la cible) ; une trace refusée arrête l'effet. Essais d'intégration qui rejouent la panne du relecteur :
  ligne changée entre l'aperçu et la confirmation (case cochée) : enveloppe 10 500 écrite et tracée, prévu non baissé, c'est dit ; la
  décision dit « enveloppe baissée, prévu inchangé » ; le second effet est refusé (`done`) et l'enveloppe reste à 10 500 (jamais 10 000) ;
  « Annuler » remet 11 000 et retire la trace, l'effet est de nouveau offert. Même chose en réaffectation (cible changée : source écrite et
  tracée, décision « écriture interrompue », part des décisions −500, second effet refusé, « Annuler »).
- **R-B, trace d'économie et report B-2 : corrigé.** Une trace d'effet d'économie refuse le report de la même demande, avec la phrase « Un
  effet d’économie est déjà posé pour cette demande (…) : le report au budget est refusé tant que cette trace existe. » ; essai de l'écran.
- **R-C, gardes non éprouvées : essais ajoutés.** R2 (une économie portant une trace `changes.reported` n'offre pas « Choisir l’effet »),
  R5 (traces d'économie non lues ou pas encore lues : bloc des écarts absent), R9 (deux lignes, source au prévu insuffisant : réaffecter et
  libérer avec le prévu refusés, `ok: false`), en-tête « Dont décisions posées depuis » (rendu réel du bloc). Chacun rougit par sa mutation.
- **R-D, seconde copie de l'écriture de l'enveloppe : extraite.** `writeEnvelope` est la seule écriture de l'enveloppe (report et économie),
  avec la traduction d'un rev périmé en `PROJECT_STALE` ; `changements-report-budget` reste vert, et sa mutation rougit les deux.
- **Choix a, décision de la coordination : appliqué.** « Libérer » baisse l'enveloppe seule ; case « Baisser aussi le prévu de B-1 de 500 € »
  décochée par défaut, aperçu des deux montants quand elle est cochée ; « Libérer » n'exige plus une ligne qui couvre l'économie quand la case
  est décochée (la case est alors inactive, avec sa phrase) ; ligne répartie par année : l'aperçu annonce le signal « Répartition supérieure
  au prévu de … » (même règle que l'onglet Budget) ; part des décisions et écarts justes dans les deux cas (unitaire, intégration S19 case
  cochée et décochée) ; « Annuler » remet exactement ce qui a été écrit (enveloppe seule, ou enveloppe et prévu).

Mutations après la reprise (chacune rougit, puis la source est remise ; 102 essais rejoués : les trois nouveaux, `changements-report-budget`
unitaire, unit-web et intégration, `mandat-extd` intégration) :

| Mutation | Rouges |
|---|---|
| M1 « Libérer » sans la garde « jamais négatif » | 3 |
| M2 économie comptée comme une hausse dans la part des décisions | 6 |
| M3 réaffectation sans baisse de la source | 3 |
| M4 « Annuler » sans contrôle du rev | 3 |
| M5 bouton offert sans `links.create` | 1 |
| M6 « Constater plus tard » qui écrit | 2 |
| M7 `restoreEnvelope` sans comparer la valeur | 4 (dont 3 de `changements-report-budget`) |
| R2 garde `changes.reported` retirée de `savingOfferOf` | 1 |
| R5 bloc des écarts sans attendre les traces d'économie | 1 |
| R9 garde du prévu insuffisant neutralisée dans `savingWriteOf` | 2 |
| En-tête rendu à « Dont hausses reportées depuis » | 1 |
| R-A, libérer : trace posée seulement à la fin | 2 |
| R-A, réaffecter : trace de la source posée seulement à la fin | 2 |
| Choix a : « Libérer » baisse toujours le prévu | 4 |
| Part des décisions : libérée comptée au prévu même sans la case | 4 |
| R-B : report offert malgré une trace d'économie | 1 |
| R-D : `writeEnvelope` sans `PROJECT_STALE` | 2 (dont 1 de `changements-report-budget`) |

## Choix de la session, à confirmer

a. **« Libérer » = enveloppe seule ; baisse du prévu de la ligne choisie par une case décochée par défaut** (décision de la coordination,
   texte de D-290). Effets de bord relevés : case cochée, le prévu peut passer **sous le commandé** (l'onglet Budget signale déjà le
   dépassement ; aucune alerte nouvelle) ; si le **devis ou le prévu a déjà été baissé à la main**, cocher la case le baisserait une seconde
   fois : la case décochée par défaut évite ce double compte, la personne décide ; ligne répartie par année : le signal « Répartition
   supérieure au prévu » apparaît, la répartition n'est pas changée.
b. « Constater plus tard » n'écrit rien ; sa trace est l'approbation de la demande, déjà à l'historique.
c. « Réaffecter » vise une ligne **existante** ; vers une ligne nouvelle : suite possible (réutiliser `budgetLineParams`).
d. « Annuler » n'est offert qu'aussitôt après le geste (comme B-2) ; après relance, la trace reste et bloque un second effet.
e. Un droit « partial » vaut non.
f. Aucune alerte nouvelle si le prévu baissé passe sous le commandé.
g. Deux postes peuvent poser le même effet avant de se synchroniser (dit à l'écran ; sans effet en V1 sur un poste seul, D-289).
h. Une demande qui porte une trace du report (`changes.reported`) n'offre pas « Choisir l’effet » ; réciproquement (R-B), une trace d'économie
   refuse le report.
i. La ligne qui porte l'économie n'est présélectionnée que s'il n'y en a qu'une pour le choix ; la cible jamais ; changer de ligne ou de choix
   décoche la case.
j. En réaffectation, « Annuler » est tout ou rien : si l'une des deux lignes a changé depuis l'effet, les deux sont gardées avec leurs traces.
k. Une trace par écriture ; une réaffectation interrompue (source seule) compte −montant dans la part des décisions, la décision le dit.
l. Une ligne au prévu vide ne peut pas porter la trace (règle des lignes candidates gardée) : le bouton n'est offert que s'il existe une ligne
   au prévu saisi, non annulée.
m. Libellé de colonne « Dont décisions posées depuis ».

## Limites

- Windows et une personne réelle : non joués (Q12).
- Le Journal lit les genres nouveaux comme « lien », comme `changes.reported`.
- Un impact modifié après l'effet fausse la part des décisions (même limite que la hausse).
- Pas d'annulation après relance (d).
- **Deux « Annuler » peuvent être visibles en même temps** (report et économie, chacun dans sa zone). Si l'économie a écrit sur la ligne
  créée par le report (B-2 reportée puis réaffectée), l'« Annuler » du report garde ensuite cette ligne, quel que soit l'ordre (son rev a
  changé depuis la création), et le dit ; l'« Annuler » de l'économie, lui, remet son prévu. Ordre conseillé : l'économie d'abord ; la ligne
  reportée se met ensuite à la corbeille à la main. Non éprouvé par un essai.
- `ENVELOPE_CHANGED` dit « depuis le report » aussi après une économie libérée (phrase réutilisée).
- `loadSavingLinks` sans le droit (`null`) n'est pas éprouvé sur l'API réelle (seulement par les rendus simulés) ; il suit `callIfAllowed`,
  comme `loadReportedLinks`.
- « Annuler » sans `links.delete` remet les montants mais laisse la trace, qui bloque alors un second effet (c'est dit).
- Le second effet n'est refusé que par l'écran, pas par le serveur (comme le second report B-2).
- Une trace refusée par le serveur après une écriture arrête l'effet : la partie écrite reste sans trace (c'est dit, « Annuler » la remet).
- Pendant la lecture des traces d'économie, le report d'une hausse reste offert comme avant (les essais existants du report le demandent) ;
  la garde R-B s'applique dès que les traces sont lues.
- Si la lecture des traces d'économie échoue, le bloc des écarts n'est pas montré.

## Phrases du guide pour la coordination

### Guide 05 (`docs/guide/05-phases-jalons.md`, tenu par j3 : à poser à l'intégration, après j3 ; puis rejouer `pil-guide-constat` et `cal-mots-depart`)

1. Puce « Report au budget », l. 316-317 : remplacer « Une économie (impact négatif) ou un impact nul est montré, jamais reporté. » par :

   > Une économie (impact négatif) n’est jamais reportée en ligne nouvelle : son effet se choisit à part (voir « Effet d’une économie
   > approuvée ») ; un impact nul est montré, jamais reporté.

2. Puce « L’enveloppe monte avec le report », l. 329 : remplacer « une économie n’est toujours pas reportée, enveloppe comprise. » par :

   > une économie n’est jamais reportée : son effet sur l’enveloppe se choisit à part (voir « Effet d’une économie approuvée »).

3. Nouvelle puce, après la puce « **Limite** » (l. 340-341) :

   > - **Effet d’une économie approuvée** (décision du propriétaire, D-290 : au choix de la personne) : sur la rangée d’une économie
   >   approuvée, la phrase « Impact sur le coût négatif (économie) : montré, jamais reporté. » reste, et **Choisir l’effet** ouvre un panneau
   >   à trois choix. **Constater plus tard** est coché par défaut : rien n’est écrit (« Rien n’est écrit : l’économie reste à constater plus
   >   tard. »). **Libérer** baisse l’enveloppe du projet du montant de l’économie ; vous choisissez la ligne qui porte la trace de l’effet, et
   >   son prévu ne change pas, sauf si vous cochez **Baisser aussi le prévu de …** (case décochée par défaut). Une économie de 500 €, une
   >   enveloppe de 11 000 € et une ligne « Licences » prévue à 2 000 € donnent « Enveloppe : 11 000 € → 10 500 € » et, case cochée,
   >   « B-1 Licences : prévu 2 000 € → 1 500 € ». Si cette ligne est répartie par année, l’aperçu annonce le signal « Répartition supérieure
   >   au prévu » que l’onglet **Budget** montrera ; la répartition n’est pas changée. **Réaffecter** baisse le prévu d’une ligne qui couvre
   >   l’économie et monte d’autant une autre ligne existante ; l’enveloppe et le prévu total ne changent pas. L’aperçu dit chaque montant avant
   >   toute écriture ; seul **Confirmer l’effet** écrit. Aucun montant ne devient négatif : **Libérer** n’est pas offert sans enveloppe dans
   >   la méthode, avec une enveloppe non saisie, sans le droit de modifier la fiche du projet, ou avec une enveloppe inférieure à l’économie,
   >   et la page dit pourquoi ; un prévu ne baisse que s’il couvre l’économie. La demande garde une trace de chaque écriture : si une écriture
   >   échoue en cours, la page dit ce qui a été écrit et la décision le montre ; un second effet est refusé tant qu’une trace existe (« Effet
   >   déjà posé (…) »), et la même trace refuse le report au budget de cette demande. **Annuler**, aussitôt après le geste, remet ce qui a été
   >   écrit, retire les traces et remet l’enveloppe si elle n’a pas changé depuis ; une ligne modifiée depuis l’effet est gardée, avec ses
   >   traces et l’enveloppe, et la page le dit. Si la fiche du projet a changé entre l’aperçu et la confirmation, rien n’est écrit. Le bouton
   >   n’apparaît que si vous pouvez modifier les éléments et créer des liens dans le projet ; sinon la page dit pourquoi, et l’économie reste à
   >   constater plus tard. Limite : après une relance, l’effet ne s’annule plus depuis cette page ; deux postes peuvent poser un effet sur la
   >   même économie avant de se synchroniser.

### Guide 06 (`docs/guide/06-risques-budget.md`, tenu par suites-v2 : à poser à l'intégration ; puis rejouer `mandat-l4-1b-charge-retard` (unit-web), `bao26-nivellement`, `bao24-valeur-acquise-ecran`, `bao8-mots-outil`, `cal-mots-depart`)

§ Budget, l. 107-109 : remplacer la phrase « Pour retrouver **pourquoi** le budget a bougé, … aucun montant n’est montré). » par :

> Pour retrouver **pourquoi** le budget a bougé, l’onglet **Impacts et fins réelles** montre le bloc **Écarts au budget et décisions** :
> montants de la première référence et d’aujourd’hui, part due aux décisions posées depuis (hausses approuvées reportées, prévus baissés par
> une économie), et chaque demande approuvée avec l’effet posé : une économie approuvée reste « à constater plus tard » tant qu’aucun effet
> n’est choisi ; libérée, elle a baissé l’enveloppe, et le prévu d’une ligne si la case a été cochée ; réaffectée, elle a déplacé du prévu
> d’une ligne vers une autre, sans changer le total (sans le droit de lire tout le budget, aucun montant n’est montré).

(Vocabulaire de BAO-8 : « prévu », « commandé », « payé » ; aucun « engagé » ni « réalisé » dans ces phrases.) Essai : posées sur une copie
jetable de la branche dans le scratchpad, les 29 fichiers d'essai qui lisent `docs/guide/` passent (380 essais verts). À rejouer après j3 et
suites-v2, sur l'assemblage.

## Passages pour la coordination

- Registre des écarts (SUIVI, l. 512, 513, 515, 516) : statut d'EXT-D2, EXT-D3, EXT-D5 et S19 à mettre à jour **après** vérification sur
  le produit assemblé.
- `tests/integration/mandat-extd.test.ts` (suites-v2) : rejouer la version fusionnée ; son commentaire d'en-tête l. 5 (« aucun effet : Q10
  non répondue ») devient inexact, comme celui de `tests/e2e/mandat-extd.spec.ts` l. 5 : retouche facultative. Les deux restent verts.
- `docs/chantiers/mandat-autonomie/livraisons/x-d.md`, « Points ouverts » (Q10) : réglé par x-d2.
- Après la fusion avec j3 et suites-v2 : `npm run typecheck` sur l'assemblage (x-d2 ne fait que lire leurs types).
- `docs/CONTRACTS.md` § 8 : aucune ligne. Genre de lien nouveau par rapport à la première livraison : `changes.released_planned`.
- Essai déjà rouge sur la base, hors tranche : `tests/integration/w4-1-journal-genres-ecran.test.ts` (« document_proof »).
