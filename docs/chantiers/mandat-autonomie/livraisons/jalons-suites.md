# Livraison jalons-suites — jalon réservé averti au Studio, dit dans « Mon travail » et dans « Rôles du projet » (mandat D-288, vague 8)

- Branche `claude/mandat-jalons-suites`, base `5e40bbc290206923873307c606a75af15d54bc79` (branche `claude/mandat-autonomie-cp`), passage
  au registre CH-364. Consigne : `docs/chantiers/mandat-autonomie/consignes/jalons-suites.md` ; cadrage
  `cadrage/v8-inventaire-lots2.md` (V8-jalons-suites) ; notes `livraisons/j3.md`, `J1.md`, `j4a.md` (relance 1, choix 11 et passage
  facultatif `absenceRecord`), `j4b.md` (R1, `JOURNAL_ADDABLE_KEYS`).
- **Statut : livré** sur la branche (à intégrer et vérifier sur le produit assemblé par la coordination ; jamais « terminé » avant).
- Décisions respectées : **D-297** (délégataire prévu par la méthode, jamais choisi), D-288, D-289 Q4 et D-291 Q25 (deux postes en
  intégration seulement). Aucune règle de décision changée : ce qui fait compter une décision ou un visa est inchangé ; garde EXT-A-7
  inchangée ; aucun droit nouveau.

## Ce que le chef de projet peut faire

Au Studio, Claire voit « À vérifier : Le point « Arbitrage budgétaire » est réservé au rôle « Responsable du budget » sans aucun
délégataire prévu : si le titulaire est absent, personne ne pourra décider. Prévoyez un délégataire si besoin. » et publie quand
même. Dans « Rôles du projet », chaque rôle
dit ce qu'il décide (« décide le jalon de « Cadrage » (approbation réservée) ; décide le point « Arbitrage budgétaire » (approbation
réservée) ; décide la clôture « Clôture du projet » »). Pendant l'absence déclarée de Marie Martin, « Mon travail → Décisions à prendre »
dit « réservée à « Responsable du budget » » puis « Absence de Marie Martin du 09/12 au 15/12 : Luc Petit peut décider à sa place. ».

## Lignes couvertes et preuves

| Ligne | Ce qui est prouvé | Preuve |
|---|---|---|
| EXT-A-4 (suite) | avertissement « à vérifier » pour une sortie, un point ou une clôture réservés sans délégataire (délégataire égal au décideur compté comme aucun, règle unique `milestoneDelegateRoles`) ; aucun avec délégataire, approbation indicative ou sans décideur ; jamais bloquant (`isPublicationBar` faux, problème « à vérifier », méthode importée par la barre unique, publication à l'écran) | unitaire `tests/unit/mandat-jalons-suites-simulation.test.ts` (5) ; intégration `tests/integration/mandat-jalons-suites-roles.test.ts` (import) ; e2e |
| EXT-A-6 (affichage) | « Mon travail » : « réservée à « … » » dans la ligne de fin d'étape ; pendant l'absence, la phrase unique `holderAbsenceText` (j4a) ; absence sans délégataire nommé : la phrase d'avant ; jalon indicatif : ligne d'avant au caractère près | unit-web `tests/unit-web/mandat-jalons-suites-mon-travail.test.ts` (4) ; e2e |
| EXT-A-10 (suite J1, `roleViews`) | `decides` (points et clôture décidés, avec `reserved`) et `phases[].reserved` (sortie réservée) ; rôle qui ne décide rien : vue d'avant, sans membre nouveau ; écran « Rôles du projet » (écriture et lecture seule) | intégration `mandat-jalons-suites-roles` ; unit-web `tests/unit-web/mandat-jalons-suites-roles.test.ts` (3) ; e2e |
| Suite de j4a (relance 1, choix 11) et de j4b (R1) | relevé d'une absence calculé au poste d'origine, ajouté aux paramètres journalisés (`absenceRecord`) ; déclarée sans relevé envoyé : relevé gardé ; relevé envoyé différent : `CONFLICT`, rien d'écrit ; égal (forme d'avant, dans `absence`) : accepté | intégration poste seul `mandat-jalons-suites-roles` (8 essais en tout après la relance 1 ; titulaire faux dans `absenceRecord`, délégataires justes : `CONFLICT`, rien d'écrit ; « rien de journalisé » est prouvé sur le poste A inscrit, `mandat-jalons-suites-deux-postes`) |
| Réplication | l'opération journalisée porte le relevé calculé, paramètres d'appel repris à l'identique ; Suppléant changé sur l'autre poste avant la réception, **dans les deux ordres** : relevé d'origine (Luc) au point, sur A et sur B, `replicatedFingerprints` égales, texte de la colonne identique ; absence déclarée sur B : relevé de B partout ; appel de la forme d'avant (relevé dans `absence`) : journalisé avec `absenceRecord`, mêmes tables partout ; **opération de j4a rejouée** (relance 1, R1) : la ligne de `sync_ops` de A est ramenée à la forme qu'écrivait j4a (relevé dans `absence`, aucune clé `absenceRecord`), Suppléant changé sur B, dans les deux ordres : titulaire et délégataire d'origine (Marie, Luc) au point, sur A et sur B, texte de la colonne identique, `replicatedFingerprints` égales ; opération sans titulaire ni délégataires : refusée au point, rien d'écrit au point ni sur B | intégration `tests/integration/mandat-jalons-suites-deux-postes.test.ts` (9 ; deux postes et un point réels, en processus) |
| UC-20, UC-12 | geste réel à l'écran : essai au Studio et publication, « Rôles du projet », déclaration d'absence avec panne, « Mon travail » | e2e `tests/e2e/mandat-jalons-suites.spec.ts` |

**Non couvert ici** (motif) :
- délégataire d'un **point** de l'étape courante dans « Mon travail » : l'écran ne liste que la fin d'étape (X-F1) ; les points y sont un
  nombre (« n points obligatoires à décider avant »), sans ligne propre. Non élargi (hors consigne) ;
- « Rôles du projet » ne dit pas qu'un rôle est **délégataire** d'un jalon (la consigne demande ce que le rôle décide) ;
- deux postes Windows : hors V1 (D-289 Q4) ; Q12 : aucun poste Windows ni fichier Office réel joué ;
- accès limité : en V1 sans comptes (D-291 Q25), aucun essai d'équipe simulée à lecture partielle ajouté (voir « Limites »).

## Changements visibles (justifiés, testés)

- **Studio, essai et « Problèmes de la méthode »** : nouvel avertissement « à vérifier » (règle `project_role`, libellé existant « Rôle de
  projet ») pour chaque jalon réservé sans délégataire. Une méthode existante qui en porte un voit un « à vérifier » de plus ; aucune
  méthode fournie n'en porte (relu : aucune `approval: 'reserved'` dans `src/core/methods/**`). La publication n'est jamais bloquée.
- **Mon travail → Décisions à prendre**, ligne de fin d'étape : segment « réservée à « Responsable du budget » » après le décideur ; ligne
  de plus (`data-stage-exit-absence`) pendant une absence en vigueur. Jalon indicatif : texte d'avant.
- **Étapes et jalons → Rôles du projet**, colonne « Dans la méthode » : « (approbation réservée) » après une sortie réservée ; points et
  clôture décidés ajoutés (« décide le point « … » », « décide la clôture « … » »). Méthode sans point ni clôture décidés par un rôle et
  sans réserve : texte d'avant.
- **Déclaration d'absence** : aucun texte changé. L'écran envoie toujours le relevé qu'il montre ; le noyau le compare au sien.
- Aucune feuille de style touchée ni ajoutée (classes existantes `small`, `muted`).

## Règles (une seule implémentation chacune)

- `src/core/studio/simulation.ts` : `reservedWithoutDelegateFindings` (fonction nommée), lue par `simulateMethod` ; délégataires prévus
  par `milestoneDelegateRoles` (`role-absence.ts`, lecture seule), sur le modèle interprété (`interpretMethod`).
- `src/backend/modules/core/phases.ts` : `roleViews` (`decides`, `phases[].reserved`) ; `assignRole` → `originAbsenceRecord` (nouvelle
  méthode privée, appelée avant la transaction) et `writeAbsence` (relevé reçu en paramètre au lieu d'être lu dans `absence`).
- `src/renderer/features/my-work/data.ts` : `StageExit.reserved` (lu de `phases.overview().approval`, phrase `holderAbsenceText`),
  `exitMeta`, `exitReservation`.

## Contrat, migration, droit

- **Contrat** (ajouts, et un élargissement : `absence.holder` et `absence.delegates` deviennent facultatifs) :
  - `src/core/contracts/entities.ts` : `ProjectRoleView.decides?: { kind: 'point' | 'closure'; phaseKey; pointKey; label; reserved }[]`
    (absent si le rôle ne décide aucun point ni la clôture) ; `ProjectRoleView.phases[].reserved?: true` (sortie réservée seulement) ;
  - `src/core/contracts/api/core.ts`, `phases.assignRole` : `absenceRecord?: { holder: { person, accountId }, delegates: { roleKey, label,
    person, accountId }[] }` (ajouté par le noyau ; envoyé par un appelant, seulement comparé) ; `absence.holder` et `absence.delegates`
    deviennent **facultatifs** (élargissement : toute requête d'avant reste valable ; aucune réponse ne change de forme).
  - Ligne proposée pour `docs/CONTRACTS.md` § 8 (texte de la relance 1) :

```
| 2026-12-10 | `src/core/contracts/api/core.ts` (entrée `phases.assignRole` seule), `src/core/contracts/entities.ts` (chantier MANDAT-AUTONOMIE, vague 8, tranche jalons-suites, CH-364 ; EXT-A-4, EXT-A-6, EXT-A-10 ; D-297) | **Jalon réservé visible partout ; relevé de l'absence calculé au poste d'origine.** `ProjectRoleView.decides?` (points et clôture décidés par le rôle : `kind`, `phaseKey`, `pointKey`, `label`, `reserved` ; absent si le rôle n'en décide aucun) ; `ProjectRoleView.phases[].reserved?: true` (sortie à approbation réservée seulement) ; `phases.assignRole.absenceRecord?` (`{ holder, delegates }`, calculé au poste d'origine et ajouté à l'opération journalisée, `JOURNAL_ADDABLE_KEYS` de `src/backend/api/dispatcher.ts` ; envoyé par un appelant, seulement comparé, différent : `CONFLICT`) ; `phases.assignRole.absence.holder` et `.delegates` deviennent facultatifs (toute requête d'avant reste valable ; une opération d'avant est rejouée avec le relevé porté dans `absence`). Aucune migration. Un poste ou un point d'une version antérieure refuse une opération qui porte `absenceRecord` (R-ANCIEN, hors V1). | Additif ; élargissement (`holder`, `delegates` facultatifs) |
```

- **Migration** : aucune.
- **Droit** : aucun ; raison de `phases.assignRole` mise à jour dans `src/core/access/profiles.ts` (une ligne). `recovery-fields.ts` :
  inchangé (`absenceRecord` n'est pas saisi par la personne, comme `givenAs` de j4b ; `recovery-fields-inventory` vert).
- **Mécanisme du relevé** (modèle de j4b, R1) : au poste d'origine (`callInfo().replayed` faux), **avant toute écriture**, le noyau
  calcule le relevé (titulaire actuel, `delegatesAt`) ; appel de premier niveau journalisé sans `absenceRecord` envoyé : `journalUnder`
  de la même méthode avec la clé ajoutée (`JOURNAL_ADDABLE_KEYS` : `'phases.assignRole': ['absenceRecord']`). La comparaison avec un
  relevé envoyé (`absenceRecord`, ou `absence.holder`/`absence.delegates`) se fait **dans la transaction, après le contrôle des droits**.
  Au point et au rejeu reçu : `absenceRecord` porté, sinon la forme d'avant (relevé dans `absence`, opérations de j4a), jamais recalculé.
  Rejeu sans titulaire ni délégataires : refus « Titulaire et délégataires de l’absence manquants dans l’opération : rien n’a été
  appliqué. » (relance 1, R3 ; message du point non gardé au poste). Seul un refus du service (`PosError`) pendant les lectures avant la
  transaction rend « aucun relevé » ; toute autre panne remonte (relance 1, R3). Aucun fichier `sync/**` touché.

## Fichiers modifiés

- Code : `src/core/studio/simulation.ts`, `src/core/contracts/entities.ts`, `src/core/contracts/api/core.ts` (entrée
  `phases.assignRole` seule, voir « choix »), `src/backend/modules/core/phases.ts` (`roleViews`, `assignRole`, `originAbsenceRecord`,
  `writeAbsence`, types `AbsenceParam`/`AbsenceRecord`), `src/backend/api/dispatcher.ts` (`JOURNAL_ADDABLE_KEYS` seule),
  `src/core/access/profiles.ts` (une raison), `src/renderer/features/my-work/data.ts`, `src/renderer/features/my-work/MyWorkPage.tsx`
  (ligne d'une décision), `src/renderer/features/projects/PhasesTab.tsx` (`ProjectRoles` seule).
- Studio : **aucun fichier de `src/renderer/features/studio/**` touché** ; l'avertissement est affiché par l'endroit existant,
  `FindingsList` de `src/renderer/features/studio/SimulationPanel.tsx` (onglet de simulation) et la liste « Problèmes de la méthode »
  de `DraftEditor.tsx` (`problemsFromReports`), avec le libellé existant de la règle `project_role`.
- Guide : `docs/guide/03-methodes-studio.md` (une phrase, après le paragraphe des délégataires prévus).
- Essais neufs : `tests/unit/mandat-jalons-suites-simulation.test.ts`, `tests/unit-web/mandat-jalons-suites-mon-travail.test.ts`,
  `tests/unit-web/mandat-jalons-suites-roles.test.ts`, `tests/integration/mandat-jalons-suites-roles.test.ts`,
  `tests/integration/mandat-jalons-suites-deux-postes.test.ts`, `tests/e2e/mandat-jalons-suites.spec.ts`.
- Attentes `mandat-j4a-*` : aucune à changer (toutes vertes).
- Cette note.

## Commandes exécutées (Linux ; `git fetch --unshallow origin` fait, `git cat-file -e 990da057^{commit}` réussi)

| Commande | Résultat |
|---|---|
| Essais neufs sur la base (arbre de travail identique à la base, seuls les fichiers d'essai ajoutés) : unitaire, unit-web ×2, intégration ×2 | **rouges** : 5 fichiers en échec, 19 rouges sur 23 (les 4 verts disent le comportement d'avant : rôle sans décision, refus « attribuez-le », rendu d'avant) ; raisons vérifiées : fonction absente, membre absent, « Paramètres invalides », `VALIDATION` au lieu de `CONFLICT` |
| e2e neuf sur la base (`git worktree add` de `5e40bbc29`, `node scripts/build.mjs`, `run-e2e.mjs`) | **rouge** : avertissement introuvable dans « Problèmes de la méthode » |
| `npx vitest run` des 5 fichiers neufs | 22 verts, puis **24 verts** après relecture (unitaire 5, unit-web 4 + 3, intégration 7 + 5) |
| voisins vitest : `access-phase-roles`, `mandat-j3-*` (intégration, unitaire, unit-web), `mandat-j3b-*`, `mandat-j4a-*`, `mandat-j4b-*`, `phase-roles` (×2), `recovery-fields-inventory`, `recovery-fields-ecrans`, `sm14-points` (×2), `studio-simulation`, `sm29-simulation-method-check`, `e-methode-tableau-libre`, `dispatcher-journaliser-sous`, `corr-version-projet-capture`, `sm11-journal-uid` | 23 fichiers, **258 verts** |
| voisins unit-web : `mandat-f-mon-travail` (X-F1), `mandat-j3-approbation-ecrans`, `mandat-j3b-demande-decision`, `mandat-j4a-roles`, `mandat-j4b-ecrans`, `pil-mon-travail-moi`, `ux-mon-travail-copie`, `ux-mon-travail-liste` | 8 fichiers, **93 verts** |
| intégration : `bao21-visa-*` (4), `mandat-j2b-preuve`, `mandat-j3-*` (2), `mandat-j4a-*` (2), `mandat-j4b-*` (2), `mandat-jalons-suites-*` (2), `mandat-s05-methode-adaptable`, `mandat-s24a-avis-specialises`, `sync-roles-conflits` | 16 fichiers, **113 verts** ; après relecture, `mandat-jalons-suites-*` et `mandat-j4a-*` : 5 fichiers (avec l'unitaire), **35 verts** |
| `npx vitest run tests/unit/` | 789 fichiers verts, 2 sautés ; **11 640 verts**, 49 sautés, 0 rouge |
| `npx vitest run tests/unit-web/` | 522 fichiers, **5 282 verts**, 0 rouge |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` `mandat-jalons-suites`, `mandat-j4a-absence`, `mandat-j4-delegation`, `mandat-f-mon-travail`, `phase-roles`, `sm10-problemes-publication`, `mandat-s05-methode-adaptable`, `mandat-j3-go-mep`, `mandat-j3b-demande-decision`, `pil-mon-travail` `--trace off` | 10 fichiers, **42 verts** ; après relecture (build refait) : `mandat-jalons-suites`, `mandat-j4a-absence`, `mandat-j4-delegation`, **3 verts** |
| `npm run typecheck` | sans erreur (aussi après relecture) |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. » |
| `npm run lint:overlaps` (statique) | « Verdict : aucun chevauchement trouvé » |
| `node docs/guide/verifier-guide.mjs` | 3 erreurs, toutes dans `04-projets-vues.md` (non touché), comme sur la base ; aucune dans 03 |
| Capture de l'encart « Décisions à prendre » (e2e, `test.info().outputPath`) | relue : réserve et phrase d'absence lisibles, sans débordement |

## Mutations (une à la fois, rouges, restaurées)

Script appliquant chaque mutation, rejouant les essais visés, puis restaurant le fichier (aucun `git stash` ; arbre propre vérifié après).

| Mutation | Essais rouges |
|---|---|
| (comptes de la dernière exécution, relance 2, sur les fichiers visés ; M4 adaptée au code corrigé) | |
| M1 clé `absenceRecord` non ajoutée à `JOURNAL_ADDABLE_KEYS` | 10 (deux postes et poste seul : le noyau déclare la clé au dispatcher dès qu'une opération est ouverte, même dans un espace individuel qui ne tient aucun journal ; la déclaration est refusée) |
| M2 relevé recalculé au rejeu (au point et au rejeu reçu) | 5 (deux postes) |
| M3 avertissement bloquant (pris par la barre unique `barIssues`) | 1 (intégration : import de la méthode refusé) ; variante « règle changée » : 1 (unitaire) |
| M4 relevé pris de l'appelant au poste d'origine | 2 (intégration) |
| M5 réserve des points ignorée dans `roleViews` | 1 (intégration) |
| M6 « Mon travail » sans « réservée à » | 1 (unit-web) |
| M7 délégataires lus en copie (`delegateRoles` brut au lieu de `milestoneDelegateRoles`) | 1 (unitaire : délégataire égal au décideur) |
| M8 « Rôles du projet » sans la clôture | 1 (unit-web) |
| M9 (relance 1, R1) rejeu de la forme d'avant → `return null` | 2 (deux postes : opération de j4a rejouée, deux ordres) |
| M10 (relance 1, R2 ; relance 2, R1) `staleHolder` toujours faux | 2 (poste seul ; poste A inscrit : écrit et journalisé) |

## Commits

- `3587ebfb9b3885b76ab66eb9665802032a92e267` — affichage : avertissement de l'essai, « Mon travail », « Rôles du projet ».
- `a706e484178f95ff6d6989af5f249161e447dc80` — journal de l'absence : relevé calculé au poste d'origine, `absenceRecord`.
- `96cace8bffb161a9902c5b88c2dc2618c7329328` — suites de la relecture, e2e, guide 03.
- Commit suivant : cette note (son hash est celui de la tête de la branche).

## Relecture indépendante (agent en lecture seule, code et consigne sans mes conclusions)

Aucun constat bloquant. Retenus et corrigés :
- **Appel interne** sans relevé envoyé sous une opération journalisée : aurait écrit au poste d'origine sans rien porter au rejeu
  (postes divergents). Désormais refusé avant toute écriture (« Titulaire et délégataires de l’absence à fournir pour un appel interne : rien n’a été appliqué. », relance 1). Aucun appelant
  interne aujourd'hui.
- **Lectures hors transaction** (`methodOf`, rôles) : une panne y est désormais laissée à la transaction (après le contrôle des droits),
  jamais dite avant.
- **Deux relevés envoyés** (`absenceRecord` et `absence.delegates`) : chacun est comparé (essai ajouté).
- **Essai d'import** dont le titre promettait l'avertissement : il lit maintenant `simulateMethod` (deux avertissements, `isPublicationBar` faux).

Non retenus, écrits ici :
- Opération reçue sans aucun relevé refusée : une opération bien formée en porte toujours un (journalisée par ce noyau, ou forme de
  j4a) ; impossible d'écrire une absence sans titulaire. Limite écrite.
- Contrat « élargi » plutôt qu'ajout pur, et poste d'une version antérieure : voir « Choix » 1 et « Limites ».
- « Mon travail » ne dit la réserve que pour la fin d'étape : l'écran ne liste ni point ni clôture (voir « Non couvert »).
- Studio sans fichier touché : endroit nommé (« Fichiers modifiés ») ; `locateProblems` situe déjà le chemin `closure` (utilisé par les
  prérequis de clôture de `milestoneProblems`).
- Changements visibles des projets existants : listés plus haut.

## Relance 1 (moment C, consigne `consignes/jalons-suites-relance1.md` sur `a072a5b71`)

`origin/claude/mandat-autonomie-cp` fusionnée (sans conflit). Extension d'attribution CH-364 acceptée (`core.ts`, entrée
`phases.assignRole` ; dans `phases.ts` : `writeAbsence`, `originAbsenceRecord`, `recordOf`, `AbsenceParam`, `AbsenceRecord`).

| Point | Fait | Preuve |
|---|---|---|
| R1 | Essai à deux postes qui rejoue une opération de j4a (ligne `sync_ops` sans `absenceRecord`, relevé dans `absence`), deux ordres | 2 essais ; mutation « rejeu de la forme d'avant → `return null` » : **2 rouges** |
| R2 | Titulaire faux dans `absenceRecord`, délégataires justes : `CONFLICT`, rien d'écrit, aucune ligne `sync_ops` de plus | 1 essai ; mutation « `staleHolder` toujours faux » : **1 rouge** |
| R3 | Refus sans le mot « relevé » (deux phrases) ; `catch` limité à `PosError` ; commentaire du contrat (`absenceRecord` fait foi) ; `profiles.ts` : « l. 637-892 », sans « relevé » ni « phase » ; limite `absenceRecord` ignoré avec `withdraw` | essai « opération sans titulaire ni délégataires : refusée au point » ; `equipe-droits-s2c-relecture-2b` vert |
| R4 | Cette note : réplication, nombres d'essais, citation complète, ligne § 8 et phrase du guide 05 de la relance, noms dans `sync_ops` | — |

**Commandes de la relance 1**

| Commande | Résultat |
|---|---|
| § 5 : 5 fichiers neufs + `mandat-j3-*`, `mandat-j4a-*`, `mandat-j4b-*` (unitaire, unit-web, intégration), `mandat-f-mon-travail`, `phase-roles` ×2, `access-phase-roles`, `sm14-points` ×2, `recovery-fields-inventory`, `studio-simulation`, `sm29-simulation-method-check`, `dispatcher-journaliser-sous`, `equipe-droits-s2c-relecture-2b`, `sync-roles-conflits` | 31 fichiers, **330 verts** |
| `npx vitest run tests/unit/` | 789 fichiers verts, 2 sautés ; **11 640 verts**, 49 sautés, 0 rouge |
| mutations M1 à M8 rejouées | M1 10 rouges, M2 5, M3 1, M4 2, M5 1, M6 1, M7 1, M8 1 ; arbre propre ensuite (comptes repris au tableau des mutations) |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` `mandat-jalons-suites`, `mandat-f-jalons`, `mandat-f-trois-profils`, `mandat-f-mon-travail`, `mandat-j4a-absence`, `mandat-j4-delegation`, `phase-roles`, `sm10-problemes-publication` `--trace off` | 8 fichiers, **23 verts** |
| `npm run typecheck` ; `lint:boundaries` ; `lint:overlaps` | sans erreur ; « conformes » ; « aucun chevauchement trouvé » |

Commits de la relance : fusion `bb9b2bb940e4089796fc9f5335c1aa8fee501f86` ; R1 `cbeb10a74a674320267abb7de16cadc42b50520a` ; R2 `3e25c4d9d0c070f75995009731bd72bb10077023` ; R3 `c5676ee766803c27769d3901b7ee50d414eefc2a` ; R4 : le commit de cette note (tête de la branche).

## Relance 2 (relecture de conformité, consigne `consignes/jalons-suites-relance2.md` sur `c2b323dbd`)

`origin/claude/mandat-autonomie-cp` fusionnée (sans conflit). La ligne du § 8 et la phrase du guide 05 restent dans cette note
seulement : la coordination les pose sur l'assemblage.

| Point | Fait | Preuve |
|---|---|---|
| R1 (A1) | L'essai du titulaire faux sur un espace individuel ne promettait rien sur le journal (il n'y en a pas) : il dit désormais « rien d'écrit ». Rejoué sur le poste A inscrit de la chaîne à deux postes : le poste journalise bien (une écriture ordinaire ajoute des lignes), puis titulaire faux → `CONFLICT`, aucune ligne ajoutée à `sync_ops`, aucun événement, colonne inchangée, aucune absence | `mandat-jalons-suites-deux-postes` (9 essais) ; M10 : rouge sur A (1) et en poste seul (1) |
| R2 | Refus d'un titulaire faux : « Le titulaire du rôle « Responsable du budget » a changé depuis l’ouverture de la fenêtre (Marie Martin) : rouvrez-la pour voir la personne à jour. » (délégataires : phrase d'avant, inchangée) ; `profiles.ts` : « l. 637-896 » (fin réelle de `writeAbsence` après l'ajout de cette phrase, 893 avant) ; accord « laissé » | `mandat-jalons-suites-roles` (phrase exacte) ; `equipe-droits-s2c-relecture-2b` vert |
| R3 (A2) | Note : contrat « ajouts et élargissement », registre déjà inscrit, citation exacte du § 8, tableau des mutations à jour, `catch` ci-dessous | — |

**`catch` relancé (voulu).** Dans `originAbsenceRecord`, seule une `PosError` (refus du service : projet ou méthode introuvable) rend
« aucun relevé » et laisse la transaction refuser après le contrôle des droits. Toute autre panne pendant ces lectures, par exemple une
méthode illisible (définition stockée corrompue), remonte **avant** le contrôle des droits. C'est voulu : une panne n'est jamais
avalée (relance 1, R3) ; elle ne dit rien que le compte ne pourrait apprendre en lisant le projet, et l'appel échoue de toute façon.

**Commandes de la relance 2**

| Commande | Résultat |
|---|---|
| fichiers touchés : `mandat-jalons-suites-roles`, `-deux-postes`, `mandat-j4a-absence`, `equipe-droits-s2c-relecture-2b` | 4 fichiers, **49 verts** |
| § 5 (mêmes 31 fichiers qu'à la relance 1) | 31 fichiers, **331 verts** |
| `npx vitest run tests/unit/` | 789 fichiers verts, 2 sautés ; **11 640 verts**, 49 sautés, 0 rouge |
| mutations M1 à M10 | toutes rouges (tableau des mutations) ; arbre propre ensuite |
| `npm run typecheck` ; `lint:boundaries` ; `lint:overlaps` | sans erreur ; « conformes » ; « aucun chevauchement trouvé » |
| e2e | non rejoués à la relance 2 (non demandés ; seule la phrase du refus d'un titulaire faux change, aucun parcours ne la montre) |

Commits de la relance 2 : fusion `5247aede524651f26b6df764a2bd4966ba73479a` ; R1 `c2cc06c9d8d67a03e87ece895215b8fcba223ff6` ; R2 `fe163fbb8a867081c46cddee0c4def05583e8ed5` ; R3 : le commit de cette note (tête de la branche).

## Choix de la session, à confirmer

1. **`src/core/contracts/api/core.ts` touché hors de la liste attribuée** — extension d'attribution acceptée et inscrite au registre
   par la coordination (relance 1) (entrée `phases.assignRole` seule : ajout de `absenceRecord` et élargissement, `holder` et `delegates` facultatifs) : la consigne
   demande une déclaration « sans relevé envoyé » et une clé du relevé dans `JOURNAL_ADDABLE_KEYS`. Le dispatcher repasse les paramètres
   complétés par le schéma de la méthode (`declareJournal`) : sans `absenceRecord` au schéma, et avec `holder`/`delegates` obligatoires,
   ni l'un ni l'autre n'est possible. Changement minimal, décrit ci-dessus ; déjà inscrit au registre par la coordination (relance 1).
2. Nom de la clé : `absenceRecord` (celui proposé par la note j4a, passage facultatif).
3. L'écran « Absence du titulaire » **envoie toujours** le relevé qu'il montre (`roleAbsenceRecord`, hors de `ProjectRoles`, non
   touché) : il sert de garde « rouvrez la fenêtre » ; le noyau ne le garde jamais à la place du sien. Variante possible : ne plus rien
   envoyer (comme j4b R1).
4. Avertissement rangé sous la règle existante `project_role` (libellé « Rôle de projet ») plutôt qu'une règle nouvelle : aucun
   fichier du Studio à toucher, aucun total de règles changé.
5. « Rôles du projet » : la sortie d'étape reste dans `phases` (marquée `reserved`), points et clôture dans `decides` ; la vue d'un rôle
   qui ne décide aucun point ni la clôture, et dont la sortie n'est pas réservée, est identique à celle d'avant.
6. Appel interne de `phases.assignRole` avec absence sans relevé, sous une opération journalisée (aucun aujourd'hui) : refusé avant
   toute écriture. Prudent, à confirmer si un tel appel apparaît.

## Passages demandés à la coordination

- `docs/CONTRACTS.md` § 8 : la ligne ci-dessus.
- `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` : rien à demander ; `src/core/contracts/api/core.ts` (entrée `phases.assignRole`)
  est déjà inscrit pour CH-364 (relance 1).
- Aucun essai existant devenu faux ; aucun total de droits changé.

## Phrases du guide pour la coordination

- Guide `docs/guide/05-phases-jalons.md` (tenu par s21-options ; la coordination la pose), section « Rôles de projet — information
  seulement » (l. 60), **nouveau paragraphe juste avant « Absence du titulaire »** ; texte vérifié contre l'écran réel (e2e
  `mandat-jalons-suites` : « décide le jalon de « … » (approbation réservée) ; décide le point « … » (approbation réservée) », « réservée à
  « Responsable du budget » », « … peut décider à sa place ») :

  > Dans **Rôles du projet**, la colonne **Dans la méthode** dit ce que chaque rôle pilote et décide : le jalon de fin d'une étape,
  > les points de validation et la clôture, suivis de « (approbation réservée) » quand la méthode lui réserve l'approbation (mandat
  > D-288, tranche jalons-suites). Quand la fin de l'étape courante est réservée, **Mon travail → Décisions à prendre** le dit
  > (« réservée à « Responsable du budget » ») et, pendant l'absence déclarée du titulaire, dit qui peut décider à sa place.

## Questions pour le propriétaire

Aucune nouvelle question métier. (Q24, repli de l'Administrateur, reste ouverte et sans effet en V1.)

## Limites

- Q12 : aucun poste Windows ni fichier Office réel joué ; deux postes réels hors V1 (D-289 Q4) : preuve d'intégration en processus.
- Accès limité : en V1 sans comptes (D-291 Q25), aucun essai d'équipe simulée à lecture partielle ajouté. Constat de lecture :
  `decides` et `phases[].reserved` ne disent que la méthode (déjà lisible par qui lit `phases.overview`) ; « Mon travail » ne lit
  `phases.overview` que si le droit est acquis (X-F1, inchangé).
- **Poste d'une version antérieure** : son contrat strict ne connaît pas `absenceRecord` ; il refuserait une absence déclarée sur un poste
  à jour (« reçue non appliquée »), comme pour `givenAs` de j4b. Même limite que R-ANCIEN (hors V1). Pour la même raison, la ligne
  proposée pour `CONTRACTS.md` dit, mot pour mot : « Additif ; élargissement (`holder`, `delegates` facultatifs) ».
- Opération reçue sans titulaire ni délégataires (mal formée) : refusée (« Titulaire et délégataires de l’absence manquants dans
  l’opération »).
- `absenceRecord` envoyé avec `absence.withdraw`, ou sans `absence` : accepté par le schéma et ignoré partout (aucun code, relance 1).
- `sync_ops.params.absenceRecord` porte les noms du titulaire et des délégataires (comme `absence.holder` depuis j4a) ; la tranche
  anon-v2 relève ces noms dans l'export anonymisé.
- `catch` limité à `PosError` (relance 1, R3) : aucun essai ni mutation simple (il faudrait une panne autre qu'un refus du service
  pendant la lecture de la méthode).
- Non prouvé : méthode du projet migrée sur un poste pendant qu'une absence est déclarée sur l'autre (limite de j4a, inchangée).
