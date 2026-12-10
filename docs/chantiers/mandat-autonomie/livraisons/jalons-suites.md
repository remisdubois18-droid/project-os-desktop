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
délégataire prévu : si le titulaire est absent, personne ne pourra décider. » et publie quand même. Dans « Rôles du projet », chaque rôle
dit ce qu'il décide (« décide le jalon de « Cadrage » (approbation réservée) ; décide le point « Arbitrage budgétaire » (approbation
réservée) ; décide la clôture « Clôture du projet » »). Pendant l'absence déclarée de Marie Martin, « Mon travail → Décisions à prendre »
dit « réservée à « Responsable du budget » » puis « Absence de Marie Martin du 09/12 au 15/12 : Luc Petit peut décider à sa place. ».

## Lignes couvertes et preuves

| Ligne | Ce qui est prouvé | Preuve |
|---|---|---|
| EXT-A-4 (suite) | avertissement « à vérifier » pour une sortie, un point ou une clôture réservés sans délégataire (délégataire égal au décideur compté comme aucun, règle unique `milestoneDelegateRoles`) ; aucun avec délégataire, approbation indicative ou sans décideur ; jamais bloquant (`isPublicationBar` faux, problème « à vérifier », méthode importée par la barre unique, publication à l'écran) | unitaire `tests/unit/mandat-jalons-suites-simulation.test.ts` (5) ; intégration `tests/integration/mandat-jalons-suites-roles.test.ts` (import) ; e2e |
| EXT-A-6 (affichage) | « Mon travail » : « réservée à « … » » dans la ligne de fin d'étape ; pendant l'absence, la phrase unique `holderAbsenceText` (j4a) ; absence sans délégataire nommé : la phrase d'avant ; jalon indicatif : ligne d'avant au caractère près | unit-web `tests/unit-web/mandat-jalons-suites-mon-travail.test.ts` (4) ; e2e |
| EXT-A-10 (suite J1, `roleViews`) | `decides` (points et clôture décidés, avec `reserved`) et `phases[].reserved` (sortie réservée) ; rôle qui ne décide rien : vue d'avant, sans membre nouveau ; écran « Rôles du projet » (écriture et lecture seule) | intégration `mandat-jalons-suites-roles` ; unit-web `tests/unit-web/mandat-jalons-suites-roles.test.ts` (3) ; e2e |
| Suite de j4a (relance 1, choix 11) et de j4b (R1) | relevé d'une absence calculé au poste d'origine, ajouté aux paramètres journalisés (`absenceRecord`) ; déclarée sans relevé envoyé : relevé gardé ; relevé envoyé différent : `CONFLICT`, rien d'écrit ; égal (forme d'avant, dans `absence`) : accepté | intégration poste seul `mandat-jalons-suites-roles` (6 essais en tout) |
| Réplication | l'opération journalisée porte le relevé calculé, paramètres d'appel repris à l'identique ; Suppléant changé sur l'autre poste avant la réception, **dans les deux ordres** : relevé d'origine (Luc) au point, sur A et sur B, `replicatedFingerprints` égales, texte de la colonne identique ; absence déclarée sur B : relevé de B partout ; forme d'avant rejouée | intégration `tests/integration/mandat-jalons-suites-deux-postes.test.ts` (5 ; deux postes et un point réels, en processus) |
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

- **Contrat** (ajouts seuls) :
  - `src/core/contracts/entities.ts` : `ProjectRoleView.decides?: { kind: 'point' | 'closure'; phaseKey; pointKey; label; reserved }[]`
    (absent si le rôle ne décide aucun point ni la clôture) ; `ProjectRoleView.phases[].reserved?: true` (sortie réservée seulement) ;
  - `src/core/contracts/api/core.ts`, `phases.assignRole` : `absenceRecord?: { holder: { person, accountId }, delegates: { roleKey, label,
    person, accountId }[] }` (ajouté par le noyau ; envoyé par un appelant, seulement comparé) ; `absence.holder` et `absence.delegates`
    deviennent **facultatifs** (élargissement : toute requête d'avant reste valable ; aucune réponse ne change de forme).
  - Ligne proposée pour `docs/CONTRACTS.md` § 8 :
    `| 2026-12-10 | src/core/contracts/api/core.ts, src/core/contracts/entities.ts (chantier MANDAT-AUTONOMIE, vague 8, tranche jalons-suites, CH-364 ; EXT-A-4, EXT-A-6, EXT-A-10 ; D-297) | **Jalon réservé visible partout ; relevé d'absence calculé à l'origine.** ProjectRoleView.decides? (points et clôture décidés, reserved) ; ProjectRoleView.phases[].reserved? ; phases.assignRole.absenceRecord? (relevé calculé au poste d'origine et ajouté à l'opération journalisée, JOURNAL_ADDABLE_KEYS de src/backend/api/dispatcher.ts) ; phases.assignRole.absence.holder et .delegates deviennent facultatifs. Aucune migration. Poste d'une version antérieure : refuse `absenceRecord` (comme `givenAs`). | Additif (élargissement : `holder`, `delegates` facultatifs) |`
- **Migration** : aucune.
- **Droit** : aucun ; raison de `phases.assignRole` mise à jour dans `src/core/access/profiles.ts` (une ligne). `recovery-fields.ts` :
  inchangé (`absenceRecord` n'est pas saisi par la personne, comme `givenAs` de j4b ; `recovery-fields-inventory` vert).
- **Mécanisme du relevé** (modèle de j4b, R1) : au poste d'origine (`callInfo().replayed` faux), **avant toute écriture**, le noyau
  calcule le relevé (titulaire actuel, `delegatesAt`) ; appel de premier niveau journalisé sans `absenceRecord` envoyé : `journalUnder`
  de la même méthode avec la clé ajoutée (`JOURNAL_ADDABLE_KEYS` : `'phases.assignRole': ['absenceRecord']`). La comparaison avec un
  relevé envoyé (`absenceRecord`, ou `absence.holder`/`absence.delegates`) se fait **dans la transaction, après le contrôle des droits**.
  Au point et au rejeu reçu : `absenceRecord` porté, sinon la forme d'avant (relevé dans `absence`, opérations de j4a), jamais recalculé.
  Rejeu sans aucun relevé : refus « Relevé de l'absence manquant dans l'opération ». Aucun fichier `sync/**` touché.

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
| (rejouées après la relecture, mêmes résultats ; M4 adaptée au code corrigé) | |
| M1 clé `absenceRecord` non ajoutée à `JOURNAL_ADDABLE_KEYS` | 7 (deux postes ×5 ; poste seul ×2 : l'opération est journalisée même sans point configuré, la déclaration est refusée) |
| M2 relevé recalculé au rejeu (au point et au rejeu reçu) | 3 (deux postes : « Suppléant changé » ×2 ordres, « absence déclarée sur B ») |
| M3 avertissement bloquant (pris par la barre unique `barIssues`) | 1 (intégration : import de la méthode refusé) ; variante « règle changée » : 1 (unitaire) |
| M4 relevé pris de l'appelant au poste d'origine | 1 (intégration : relevé envoyé différent accepté) |
| M5 réserve des points ignorée dans `roleViews` | 1 (intégration) |
| M6 « Mon travail » sans « réservée à » | 1 (unit-web) |
| M7 délégataires lus en copie (`delegateRoles` brut au lieu de `milestoneDelegateRoles`) | 1 (unitaire : délégataire égal au décideur) |
| M8 « Rôles du projet » sans la clôture | 1 (unit-web) |

## Commits

- `3587ebfb9b3885b76ab66eb9665802032a92e267` — affichage : avertissement de l'essai, « Mon travail », « Rôles du projet ».
- `a706e484178f95ff6d6989af5f249161e447dc80` — journal de l'absence : relevé calculé au poste d'origine, `absenceRecord`.
- `96cace8bffb161a9902c5b88c2dc2618c7329328` — suites de la relecture, e2e, guide 03.
- Commit suivant : cette note (son hash est celui de la tête de la branche).

## Relecture indépendante (agent en lecture seule, code et consigne sans mes conclusions)

Aucun constat bloquant. Retenus et corrigés :
- **Appel interne** sans relevé envoyé sous une opération journalisée : aurait écrit au poste d'origine sans rien porter au rejeu
  (postes divergents). Désormais refusé avant toute écriture (« Relevé de l’absence requis pour un appel interne »). Aucun appelant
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

## Choix de la session, à confirmer

1. **`src/core/contracts/api/core.ts` touché hors de la liste attribuée** (entrée `phases.assignRole` seule, ajout seul) : la consigne
   demande une déclaration « sans relevé envoyé » et une clé du relevé dans `JOURNAL_ADDABLE_KEYS`. Le dispatcher repasse les paramètres
   complétés par le schéma de la méthode (`declareJournal`) : sans `absenceRecord` au schéma, et avec `holder`/`delegates` obligatoires,
   ni l'un ni l'autre n'est possible. Changement minimal, décrit ci-dessus ; à confirmer par la coordination (sinon : passage).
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
- `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` : `src/core/contracts/api/core.ts` (entrée `phases.assignRole`) à inscrire pour
  CH-364 si le choix 1 est retenu.
- Aucun essai existant devenu faux ; aucun total de droits changé.

## Phrases du guide pour la coordination

- Guide `docs/guide/05-phases-jalons.md` (tenu par s21-options pendant la vague), paragraphe « Rôles du projet », à la suite de la
  description de la colonne « Dans la méthode » :
  « La colonne **Dans la méthode** dit aussi, pour chaque rôle, les points de validation et la clôture qu’il décide, et « (approbation
  réservée) » quand la méthode lui réserve l’approbation d’un jalon. Pendant l’absence déclarée du titulaire d’un rôle qui décide la fin
  de l’étape courante, **Mon travail → Décisions à prendre** dit qui peut décider à sa place. »

## Questions pour le propriétaire

Aucune nouvelle question métier. (Q24, repli de l'Administrateur, reste ouverte et sans effet en V1.)

## Limites

- Q12 : aucun poste Windows ni fichier Office réel joué ; deux postes réels hors V1 (D-289 Q4) : preuve d'intégration en processus.
- Accès limité : en V1 sans comptes (D-291 Q25), aucun essai d'équipe simulée à lecture partielle ajouté. Constat de lecture :
  `decides` et `phases[].reserved` ne disent que la méthode (déjà lisible par qui lit `phases.overview`) ; « Mon travail » ne lit
  `phases.overview` que si le droit est acquis (X-F1, inchangé).
- **Poste d'une version antérieure** : son contrat strict ne connaît pas `absenceRecord` ; il refuserait une absence déclarée sur un poste
  à jour (« reçue non appliquée »), comme pour `givenAs` de j4b. Même limite que R-ANCIEN (hors V1). Pour la même raison, la ligne
  proposée pour `CONTRACTS.md` dit « Additif (élargissement : `holder`, `delegates` facultatifs) ».
- Opération reçue sans aucun relevé (mal formée) : refusée (« Relevé de l’absence manquant dans l’opération »).
- Non prouvé : méthode du projet migrée sur un poste pendant qu'une absence est déclarée sur l'autre (limite de j4a, inchangée).
