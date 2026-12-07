# Livraison x-d2 — effet d'une économie approuvée, au choix de la personne (mandat D-288, extension D, vague 3 bis)

- Branche `claude/mandat-x-d2`, arbre `/home/user/wt-v3-x-d2`, base `9a389c79c` (inscription CH-333 sur `19f911533`).
- Lignes du registre : **EXT-D2** (les trois effets, tracés et annulables), **EXT-D5** (partie économie : effet posé dans « Écarts au
  budget et décisions », part des décisions au prévu), **S19** (économie libérée réconciliée avec une hausse et une commande, sans double
  comptage), **EXT-D3** (garde de non-régression : aucun montant négatif écrit, aucune ligne de recette).
- Décision confirmée : **D-290 (Q10)**, mot pour mot : pour une économie approuvée par une demande de changement, trois effets au choix de
  la personne — libérer (baisse de l'enveloppe), réaffecter vers une autre ligne, constater plus tard (par défaut, aucun montant changé) ;
  chaque effet tracé et annulable ; jamais de montant négatif ni de recette.
- **Lecture de la coordination, choix de la session, à confirmer** : « Libérer » baisse aussi le **prévu de la ligne qui porte
  l'économie**. D-290 ne dit que « baisse de l'enveloppe » (voir « Choix à confirmer », point a).
- Données fictives dans tous les essais. Statut : **livré sur la branche, non intégré** ; « terminé » attend l'intégration et la
  vérification sur le produit assemblé.

## Ce que le chef de projet peut faire

**Onglet « Impacts et fins réelles » > « Report au budget »**. Sur la rangée d'une économie approuvée, la phrase « Impact sur le coût négatif
(économie) : montré, jamais reporté. » reste mot pour mot, et un bouton **Choisir l’effet** ouvre le panneau « Effet de l’économie de C-2 ».
Trois choix :

- **Constater plus tard** (coché par défaut) : rien n'est écrit ; aucun bouton n'écrit ; la page dit « Rien n’est écrit : l’économie reste à
  constater plus tard. ».
- **Libérer** : la personne choisit la ligne qui porte l'économie ; l'aperçu dit chaque montant avant toute écriture (« Enveloppe : 11 000 € →
  10 500 € » ; « B-1 Licences : prévu 2 000 € → 1 500 € ») ; **Confirmer l’effet** écrit l'enveloppe, puis le prévu de la ligne, puis la
  trace ; message « Économie libérée : enveloppe baissée à 10 500 € ; prévu de B-1 baissé à 1 500 €. ».
- **Réaffecter** : la ligne qui porte l'économie, puis la ligne qui la reçoit (différente) ; aperçu « B-1 Licences : prévu 2 000 € → 1 500 € »,
  « B-2 … : prévu 1 000 € → 1 500 € », « Enveloppe et prévu total inchangés. » ; message « Économie réaffectée : prévu de B-1 baissé à
  1 500 € ; prévu de B-2 porté à 1 500 €. ».

**Annuler** (aussitôt après le geste, comme le report B-2) remet les prévus, retire la trace et remet l'enveloppe si elle n'a pas changé :
« Effet de l’économie annulé : prévu de B-1 remis à 2 000 €. Trace retirée. Enveloppe remise à 11 000 €. ». Un effet déjà posé bloque un second
effet : « Effet déjà posé (économie libérée : B-1) : un second effet est refusé tant que cette trace existe. Limite : deux postes peuvent poser
le même effet avant synchronisation. ».

Le bloc **Écarts au budget et décisions** dit l'effet posé (« économie libérée (B-1) le 07/12/2026. », « économie réaffectée de B-1 vers B-2
le 07/12/2026. », ou « économie approuvée : aucun effet au budget, à constater plus tard (par défaut). ») et compte, pour le prévu, les
hausses reportées **moins** les économies libérées après la référence (colonne « Dont décisions posées depuis »). Recette : prévu 2 000 € →
2 500 €, écart +500 €, dont décisions +500 €, reste 0 € ; enveloppe 10 000 € → 10 500 €.

### Cas prudents (une phrase les dit, l'économie reste à constater plus tard)

| Cas | Ce que dit la rangée ou le panneau |
|---|---|
| Sans `items.update` ou sans `links.create` (droit « non » ou partiel) | « Votre compte ne peut pas modifier d’élément ou poser de lien dans ce projet : l’économie reste à constater plus tard. » |
| Projet non modifiable | « Ce projet n’est pas modifiable : l’économie reste à constater plus tard. » |
| Traces des effets non lues (`links.list`) | « Les traces des effets d’économie ne sont pas lues pour votre compte : l’économie reste à constater plus tard. » |
| Aucune ligne qui peut porter l'économie | « Aucune ligne du budget ne peut porter cette économie (prévu saisi au moins égal, ligne non annulée) : l’économie reste à constater plus tard. » |
| Budget de la méthode sans prévu | « Le budget de la méthode ne suit pas le prévu : l’économie reste à constater plus tard. » |
| Droits ou traces pas encore lus | Ni bouton ni phrase : la rangée est celle d'avant. |
| « Libérer » : pas d'enveloppe, enveloppe vide, sans `projects.update`, enveloppe < économie | Choix inactif : « Libérer n’est pas offert : pas d’enveloppe dans la méthode. » ; « … : enveloppe non saisie (elle n’est jamais comptée comme 0). » ; « … : votre compte ne peut pas modifier la fiche du projet. » ; « … : l’enveloppe (300 €) est inférieure à l’économie (500 €). » |
| « Réaffecter » avec une seule ligne | Choix inactif : « Réaffecter n’est pas offert : il faut au moins deux lignes du budget, dont une qui porte l’économie. » |
| Fiche du projet changée entre l'aperçu et la confirmation (libérer) | « La fiche du projet a changé : rouvrez l’aperçu. » ; rien n'est écrit. |
| Ligne changée entre l'aperçu et la confirmation | Libérer : « Enveloppe baissée à 10 500 €, mais le prévu de B-1 n’a pas été baissé (la ligne B-1 a changé depuis l’aperçu). « Annuler » remet ce qui a été écrit. » ; réaffecter, source changée : « La ligne B-1 a changé depuis l’aperçu : rouvrez l’aperçu. », rien d'écrit ; cible changée : la source seule est écrite, dite, annulable. |
| « Annuler » après un changement de la ligne | « Ligne B-1 gardée : elle a changé depuis l’effet ; sa trace reste. L’enveloppe reste baissée, comme la ligne. » ; en réaffectation, les deux lignes sont gardées dès que l'une a changé. |
| « Annuler » après un changement de l'enveloppe | Ligne remise, trace retirée, enveloppe non touchée : « L’enveloppe a changé depuis le report : elle n’est pas remise. » (phrase B-2 réutilisée). |

## Changements visibles (justifiés, testés)

| Avant | Après | Pourquoi |
|---|---|---|
| Économie approuvée : « montré, jamais reporté », sans geste. | Même phrase, plus **Choisir l’effet** (ou la phrase de son cas prudent). | EXT-D2, D-290. |
| Décision : « économie approuvée : aucun effet au budget (le choix de son effet, libérer, réaffecter ou constater plus tard, n’est pas encore offert). » | « économie approuvée : aucun effet au budget, à constater plus tard (par défaut). » ; « économie libérée (B-1) le … » ; « économie réaffectée de B-1 vers B-2 le … ». | D-290 ; le préfixe vérifié par l'e2e `mandat-extd.spec.ts` (l. 78 et 96) est gardé. |
| Colonne « Dont hausses reportées depuis » | « Dont décisions posées depuis » (hausses reportées − économies libérées après la référence ; réaffectation : 0). | EXT-D5, S19. |
| Note de la règle de la section | Une phrase ajoutée sur « Choisir l’effet » ; les deux fragments vérifiés (« l’enveloppe du projet est relevée du même montant », « les autres lignes ne changent pas ») sont gardés. | Documentation à l'écran. |
| Le bloc des écarts s'affichait dès les traces du report lues. | Il attend aussi les traces des effets d'économie (jamais « à constater » d'une économie déjà libérée). | Prudence. |

Inchangé : le report d'une hausse, son aperçu, son « Annuler » (`undoBudgetReport` appelle maintenant `restoreEnvelope`, même comportement ;
`changements-report-budget` vert), `loadReportedLinks`, `loadBudgetReportRights`, la phrase BUDGET_REFUSAL.negative.

## Règles (une seule implémentation chacune)

- `src/core/changes/report-budget.ts` (ajouts ; aucune ligne existante retirée) :
  - `savingAmount` : montant de l'économie, par `budgetReportAmount` (statut `negative`) ; aucune seconde règle du signe ;
  - `envelopeReleaseOf` : `release` (arrondi au centime), `no_field`, `empty`, `no_right`, `insufficient` (après < 0 : refusé), `nothing` ;
    les trois cas prudents communs sont tirés dans l'aide privée `envelopeOrCaution`, partagée avec `envelopeRaiseOf` (résultats inchangés,
    garde EXT-D3 existante verte) ; `roundCents`, règle unique de l'arrondi ;
  - `savingLineCandidates(def, setup, items, amount)` : types qui suivent le prévu (`setup.types`, préparés par l'écran avec
    `budgetLineTypes`), prévu numérique saisi (ni vide ni formule), état non « annulé » (`stateCategory`, la règle d'exclusion du budget),
    `canGive` = prévu ≥ montant. La configuration du budget est reçue en paramètre (garde `changements-config.test.ts` verte) ;
  - `plannedChangeOf` : avant, après ; refus si après < 0 ;
  - `BudgetDecisionEffect` : genres `released` et `reallocated` ajoutés ; `saving` reste l'économie sans effet (« à constater plus tard ») ;
  - `budgetDecisions(rows, tracesOf, savingTracesOf?)` : la trace `changes.reported` l'emporte, puis les traces d'économie, puis le montant ;
  - `budgetVariances` : part des décisions au prévu = hausses reportées − économies libérées après la référence ; enveloppe « — » (choix 5
    de x-d).
- `src/renderer/features/changes/load.ts` : genres `changes.released`, `changes.reallocated`, `changes.reallocated_to` (conformes à
  `LINK_KIND_PATTERN`) ; `loadSavingLinks` (trois `callIfAllowed('links.list', …)`, `null` sans le droit, aucun refus inscrit).
  `loadReportedLinks` non touché.
- `src/renderer/features/changes/report-budget.ts` : `loadSavingRights` (nouvelle ; `items.update`, `links.create`, `links.delete`,
  `projects.update`, « yes » seulement) ; `savingPreviewOf`, `savingChoicesOf`, `savingWriteOf`, `savingPreviewSentences` ;
  `applySavingEffect` (ne lève jamais ; libérer : enveloppe, prévu, trace ; réaffecter : source −, cible +, traces) ; `undoSavingEffect`
  (rev de notre écriture ; en réaffectation, les deux rev relus par `items.get` avant toute remise, puis la cible baissée avant que la
  source remonte) ; `restoreEnvelope`, **extraite d'`undoBudgetReport`** et employée par les deux « Annuler » ; `budgetDecisionsOf` (le
  branchement des traces de l'écran, déplacé de `BudgetReportSection.tsx` pour être éprouvé tel quel par l'essai d'intégration) ;
  `savingOfferOf` (état du bouton).
- `src/renderer/features/changes/SavingEffectPanel.tsx` (nouveau) et `BudgetReportSection.tsx` : panneau et rangée ; aucun appel au rendu ;
  jamais `finance.budget` (D-267).

**Aucun contrat, aucune méthode d'API, aucun droit, aucune migration** : `projects.update`, `items.update`, `items.get`, `links.create`,
`links.delete`, `links.list` existent. `docs/CONTRACTS.md` § 8 : aucune ligne (à confirmer à l'intégration).

## Vérifications exécutées (Linux)

- **Essais rouges d'abord**, sur les sources de la base `9a389c79c` (arbre de travail sans changement de source, seuls les quatre essais
  nouveaux présents ; aucun `git stash`) :
  - vitest des trois essais nouveaux, dans leur première écriture : **24 rouges, 4 verts** sur 28 (les 4 verts sont des gardes de
    non-régression : `envelopeRaiseOf` inchangé, `budgetDecisions` sans troisième paramètre, économie libérée avant la référence,
    réaffectation à 0), et l'essai unit-web en échec au chargement (`SavingEffectPanel` absent). Un douzième essai d'intégration (source
    changée avant la confirmation d'une réaffectation) a été ajouté après le code, pour un chemin que la note décrit ; la mutation M3 le
    rougit ;
  - e2e `mandat-x-d2-economie.spec.ts` sur la base extraite et construite dans le scratchpad (`git archive`, `node_modules` lié, copies de
    `build/one`, `build/access`, `build/sheetjs`) : **rouge** à la décision de C-2 (texte d'avant : « … n’est pas encore offert »).
- **Vert après le code** :
  - `tests/unit/mandat-x-d2-economie.test.ts` (17), `tests/unit-web/mandat-x-d2-economie-ecran.test.ts` (13),
    `tests/integration/mandat-x-d2-economie.test.ts` (12) : **42 sur 42** ;
  - non-régression : `tests/unit/changements-*.test.ts`, `tests/unit-web/changements-*.test.ts`, `tests/integration/changements-*.test.ts`,
    `tests/unit/mandat-extd.test.ts`, `tests/integration/mandat-extd.test.ts`, `tests/unit-web/mandat-extd-rapprochement-ecran.test.ts`,
    `tests/unit/changements-config.test.ts`, `tests/unit/recovery-fields-ecrans.test.ts`, `tests/integration/f3b-garde-inventaire.test.ts`,
    `tests/integration/w4-1-journal-genres.test.ts`, gardes de mots `tests/unit/aud-5-pluriels-*.test.ts`, `tests/unit/aud-6-pluriel-messages.test.ts`,
    `tests/unit/aud-7-mots-ecran.test.ts`, `tests/unit-web/aud-6-pluriel-parentheses.test.ts`, plus les trois nouveaux : **29 fichiers,
    228 essais, tous verts** ;
  - suites complètes `tests/unit` et `tests/unit-web` : **1 231 fichiers verts, 2 sautés ; 15 851 essais verts, 49 sautés** ;
  - essais d'intégration qui lisent les sources de l'interface (91 fichiers) : 90 verts ; **1 rouge déjà rouge sur la base**, hors tranche :
    `tests/integration/w4-1-journal-genres-ecran.test.ts` (« document_proof » absent du tableau de l'écran ; rejoué rouge sur la base
    extraite) ;
  - `npm run typecheck` : conforme ; `npm run lint:boundaries` : conformes ; `npm run lint:overlaps` (statique) : aucun chevauchement ;
  - e2e (`node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off`) :
    `mandat-x-d2-economie.spec.ts`, `changements-report-budget.spec.ts`, `mandat-extd.spec.ts` : **3 sur 3**. Captures
    `test-results/screens/mandat-x-d2-01-apercu-liberer.png`, `mandat-x-d2-02-economie-liberee.png`, `mandat-x-d2-03-economie-reaffectee.png` (dossier ignoré par git, non versionné).
- **Parcours d'écran** (e2e) : référence initiale, hausse C-1 reportée par le geste, décision C-2 « à constater plus tard » ; panneau ouvert sur
  « Constater plus tard », rien écrit (montants relus par l'API) ; panne `projects.update` par l'API entre l'aperçu et la confirmation :
  « La fiche du projet a changé : rouvrez l’aperçu. », rien écrit ; libérer sur Licences : message, décision « économie libérée (B-1) le … »,
  écarts du prévu +500 € dont +500 €, enveloppe 10 500 € relue par l'API, trace `changes.released` ; « Annuler » : 11 000 € et 2 000 €,
  trace retirée, retour à « à constater plus tard » ; réaffecter de Licences vers B-2 : 1 500 € et 1 500 €, enveloppe 11 000 € ; relance :
  trace gardée, second effet refusé.
- **Pannes** (intégration, API réelle) : rev du projet périmé (rien écrit) ; ligne changée entre l'aperçu et la confirmation (enveloppe
  écrite et dite, « Annuler » la remet) ; « Annuler » après un changement de la ligne (ligne, trace et enveloppe gardées) ; « Annuler » après
  un changement de l'enveloppe (`ENVELOPE_CHANGED`) ; réaffectation : source changée avant la confirmation (rien écrit, aucun événement,
  « La ligne B-1 a changé depuis l’aperçu : rouvrez l’aperçu. »), cible changée (source seule écrite, annulable), source changée après
  l'effet (les deux gardées, traces gardées).
- **Accès limité** (intégration, espace d'équipe, vrais `permissionFor` et `callIfAllowed`) : sans `items.update` (Lou) ou sans
  `links.create` (Max) : `effect` faux, bouton non offert, aucun appel d'écriture, **0 refus inscrit** ; sans `projects.update` (Paul) :
  « Libérer » non offert (phrase), « Réaffecter » offert et écrit ; compte qui lit une partie des lignes (Pia : Licences et C-2 par objet) :
  seule Licences est proposée, « Réaffecter » non offert ; le pont d'essai note chaque méthode reçue du code de l'écran : `finance.budget`
  jamais appelé.
- **S19** (intégration) : devis augmenté (hausse reportée), commande engagée (commandé 1 500 €, payé 1 200 € sur Licences), économie
  libérée : totaux prévu 2 500 €, commandé 1 500 €, payé 1 200 €, enveloppe 10 500 € ; somme des lignes = total ; écarts expliqués.
- **EXT-D3** : aucun paramètre écrit ne porte un nombre négatif, aucune méthode autre que `projects.update`, `items.update`, `links.create`
  (unitaire, sur le vrai code de l'écran) ; `finance.budget` sans ligne nouvelle ni montant négatif (intégration).

### Mutations (chacune rougit, puis la source est remise)

Essais rejoués à chaque mutation : les trois nouveaux, `changements-report-budget` (unitaire, rendus réels, intégration) et `mandat-extd`
(intégration), 91 essais.

| Mutation | Rouges |
|---|---|
| M1 « Libérer » sans la garde « jamais négatif » (`insufficient` retiré) | 3 (unitaire ×2, rendus réels) |
| M2 économie comptée comme une hausse dans la part des décisions | 4 (unitaire ×2, intégration ×2 : Libérer, S19) |
| M3 réaffectation sans baisse de la source | 3 (intégration) |
| M4 « Annuler » sans contrôle du rev (rev relu, ligne changée ignorée) | 3 (intégration) |
| M5 bouton offert sans `links.create` | 1 (intégration, accès limité) |
| M6 « Constater plus tard » qui écrit | 2 (rendus réels, intégration) |
| M7 `restoreEnvelope` sans comparer la valeur | 4 (dont **3 de `changements-report-budget` (intégration)**) |

## Choix de la session, à confirmer

a. **« Libérer » baisse aussi le prévu de la ligne qui porte l'économie** (lecture de la coordination ; D-290 dit seulement « baisse de
   l'enveloppe »). Raisons : la trace a besoin d'une ligne ; le mandat parle de « baisse du prévisionnel » ; la recette veut que les deux
   décisions expliquent l'écart du prévu ; S19 interdit le double comptage. Variante hors tranche : une case « prévu déjà baissé à la main ».
b. « Constater plus tard » n'écrit rien ; sa trace est l'approbation de la demande, déjà à l'historique.
c. « Réaffecter » vise une ligne **existante** ; vers une ligne nouvelle : suite possible (réutiliser `budgetLineParams`).
d. « Annuler » n'est offert qu'aussitôt après le geste (comme B-2) ; après relance, la trace reste et bloque un second effet.
e. Un droit « partial » vaut non.
f. Aucune alerte nouvelle si le prévu baissé passe sous le commandé : l'onglet Budget signale déjà le dépassement.
g. Deux postes peuvent poser le même effet avant de se synchroniser (dit à l'écran ; sans effet en V1 sur un poste seul, D-289).
h. Une demande qui porte une trace du report (`changes.reported`) n'offre pas « Choisir l’effet », même si son impact est devenu négatif
   (la trace du report l'emporte, comme dans les décisions).
i. La ligne qui porte l'économie est choisie par la personne ; elle n'est présélectionnée que s'il n'y en a qu'une. La cible n'est jamais
   présélectionnée.
j. En réaffectation, « Annuler » est tout ou rien : si l'une des deux lignes a changé depuis l'effet, les deux sont gardées avec leurs traces.
k. Le message de l'effet a sa propre zone (« economie-message »), à côté de celle du report, pour ne pas changer le report.
l. La phrase réutilisée `ENVELOPE_CHANGED` dit « depuis le report » aussi après une économie libérée (réutilisation demandée) ; une phrase
   « depuis l’effet » serait plus juste : à décider.
m. Libellé de colonne « Dont décisions posées depuis » (au lieu de « Dont hausses reportées depuis »).

## Limites

- Windows et une personne réelle : non joués (Q12).
- Le Journal lit les genres nouveaux comme « lien », comme `changes.reported`.
- Un impact modifié après l'effet fausse la part des décisions (même limite que la hausse).
- Pas d'annulation après relance (d).
- Si la lecture des traces d'économie échoue, le bloc des écarts n'est pas montré (il ne dit jamais « à constater » sans les avoir lues).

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
   >   tard. »). **Libérer** baisse l’enveloppe du projet et le montant prévu de la ligne que vous choisissez pour porter l’économie : une
   >   économie de 500 €, une enveloppe de 11 000 € et une ligne « Licences » prévue à 2 000 € donnent « Enveloppe : 11 000 € → 10 500 € » et
   >   « B-1 Licences : prévu 2 000 € → 1 500 € ». **Réaffecter** baisse le prévu de la ligne qui porte l’économie et monte d’autant une autre
   >   ligne existante ; l’enveloppe et le prévu total ne changent pas. L’aperçu dit chaque montant avant toute écriture ; seul **Confirmer
   >   l’effet** écrit. Aucun montant ne devient négatif : ne sont proposées que les lignes non annulées dont le prévu est saisi (au moins égal
   >   à l’économie pour la porter) ; **Libérer** n’est pas offert sans enveloppe dans la méthode, avec une enveloppe non saisie, sans le droit
   >   de modifier la fiche du projet, ou avec une enveloppe inférieure à l’économie, et la page dit pourquoi. La demande garde la trace de
   >   l’effet : un second effet est refusé tant que cette trace existe (« Effet déjà posé (…) »). **Annuler**, aussitôt après le geste, remet
   >   les montants prévus, retire la trace et remet l’enveloppe si elle n’a pas changé depuis ; une ligne modifiée depuis l’effet est gardée,
   >   avec sa trace et l’enveloppe, et la page le dit. Si la fiche du projet ou une ligne a changé entre l’aperçu et la confirmation, la page
   >   le dit ; ce qui a déjà été écrit reste annulable. Le bouton n’apparaît que si vous pouvez modifier les éléments et créer des liens dans
   >   le projet ; sinon la page dit pourquoi, et l’économie reste à constater plus tard. Limite : après une relance, l’effet ne s’annule plus
   >   depuis cette page ; deux postes peuvent poser un effet sur la même économie avant de se synchroniser.

### Guide 06 (`docs/guide/06-risques-budget.md`, tenu par suites-v2 : à poser à l'intégration ; puis rejouer `mandat-l4-1b-charge-retard` (unit-web), `bao26-nivellement`, `bao24-valeur-acquise-ecran`, `bao8-mots-outil`, `cal-mots-depart`)

§ Budget, l. 107-109 : remplacer la phrase « Pour retrouver **pourquoi** le budget a bougé, … aucun montant n’est montré). » par :

> Pour retrouver **pourquoi** le budget a bougé, l’onglet **Impacts et fins réelles** montre le bloc **Écarts au budget et décisions** :
> montants de la première référence et d’aujourd’hui, part due aux décisions posées depuis (hausses approuvées reportées, moins les économies
> libérées), et chaque demande approuvée avec l’effet posé : une économie approuvée reste « à constater plus tard » tant qu’aucun effet n’est
> choisi ; libérée, elle a baissé l’enveloppe et le prévu d’une ligne ; réaffectée, elle a déplacé du prévu d’une ligne vers une autre, sans
> changer le total (sans le droit de lire tout le budget, aucun montant n’est montré).

(Vocabulaire de BAO-8 : « prévu », « commandé », « payé » ; aucun « engagé » ni « réalisé » dans ces phrases.)

Essai des phrases (fichiers non touchés dans la branche) : posées sur une copie jetable de la branche dans le scratchpad, les 29 fichiers
d'essai qui lisent `docs/guide/` (dont `pil-guide-constat`, `cal-mots-depart`, `bao8-mots-outil`, `bao26-nivellement`,
`bao24-valeur-acquise-ecran`, `mandat-l4-1b-charge-retard`) passent : 380 essais verts. À rejouer après j3 et suites-v2, sur l'assemblage.

## Passages pour la coordination

- Registre des écarts (SUIVI, l. 512, 513, 515, 516) : statut d'EXT-D2, EXT-D3, EXT-D5 et S19 à mettre à jour **après** vérification sur
  le produit assemblé.
- `tests/integration/mandat-extd.test.ts` (suites-v2) : rejouer la version fusionnée ; son commentaire d'en-tête l. 5 (« aucun effet : Q10
  non répondue ») devient inexact, comme celui de `tests/e2e/mandat-extd.spec.ts` l. 5 (« l'économie montrée sans effet : Q10 non
  répondue ») : retouche facultative. Les deux essais restent verts (préfixe gardé).
- `docs/chantiers/mandat-autonomie/livraisons/x-d.md`, « Points ouverts » (Q10) : réglé par x-d2.
- Après la fusion avec j3 et suites-v2 : `npm run typecheck` sur l'assemblage (x-d2 ne fait que lire leurs types).
- `docs/CONTRACTS.md` § 8 : aucune ligne.
- Essai déjà rouge sur la base, hors tranche : `tests/integration/w4-1-journal-genres-ecran.test.ts` (« document_proof »).
