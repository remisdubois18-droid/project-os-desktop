# SM-07-STUDIO-LECTURE-SANS-ECRITURE — Aucune lecture n'écrit ; la corbeille hors de « Utilisée par »

- **Branche** : `claude/sm-07-studio-lecture-sans-ecriture` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `SM-07-STUDIO-LECTURE-SANS-ECRITURE` (lot SM-07 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, section « SM-07 », critères (1) à (3) ; ligne « SM-07 » de `docs/studio/phase0/ARBITRAGE.md` ; ARB-R-22 : aucune lecture n'écrit).
- **UC** : UC-09 (étapes et jalons), UC-21 (portefeuille), UC-13 (« Utilisée par » d'une méthode). Correction ; aucune fonction neuve.
- **Décisions** : D-133 ; D-158 (lancement) ; D-157 (SM-08 intégré : « Utilisée par » recompté sur les projets lus par `access/service.ts`).
- **Dépendances** : SM-06 intégré (file `core/**`, D-157) ; SM-02 intégré (références). CAL-g (charge et capacité, `portfolio/service.ts`) non lancé : aucun ordre à fixer pour l'instant.
- **Estimation** : 8 à 14 $ [H].

## Constats (relus le 2026-11-05 ; rouvre-les avant de coder, les lignes bougent)

1. `src/backend/modules/core/phases.ts` (vers les lignes 99 à 115) : `sync()` écrit les lignes manquantes de `project_phases` pendant `overview` et `closureOverview`, donc pendant une lecture ; le portefeuille les appelle (`src/backend/modules/portfolio/service.ts` vers 464-467 et 493).
2. `src/backend/modules/core/methods.ts` (vers la ligne 49) : `project_count` compte tous les projets, y compris ceux de la corbeille (`projects.deleted_at` non nul).
3. `src/backend/modules/access/service.ts`, `readableProjectCount` (SM-08, D-157) : recompte sur les projets lus par la même requête que le noyau (corbeille comprise) avec `min(nombre reçu, projets lus)` ; si le noyau exclut la corbeille, ce recompte doit l'exclure de la même façon, sinon un projet à la corbeille lisible ferait compter un projet non lu.

## Mission

**Étape 0** (aucun code) : SHA ; lis la section SM-07 du plan, la ligne d'ARBITRAGE, ARB-R-22, les constats ; relève tout appelant de `sync()` et tout chemin de lecture qui écrit encore (grep `sync(` dans `core/phases.ts`, appels de `phases.overview`/`projects.closureOverview` par d'autres modules) ; écris au journal la forme retenue (fonction pure partagée `src/core/domain/phase-rows.ts` qui calcule en mémoire les lignes d'étapes manquantes ; on n'écrit qu'à la création, à la décision, au plan, au rôle, à la migration et à la réception d'un fichier du projet).

**Étape 1 — essais rouges d'abord** (`tests/integration/sm07-lecture-sans-ecriture.test.ts`, constatés et commités avant le code) : (1) projet sans lignes d'étapes : `total_changes()` inchangé et aucune opération répliquée émise pour `phases.overview`, `projects.closureOverview` et les indicateurs du portefeuille ; (2) sur les projets de référence de SM-02 (dont un sans lignes d'étapes) : onglet des étapes, clôture, indicateurs du portefeuille et cockpit identiques avant et après ; (3) un projet à la corbeille n'est plus compté dans « Utilisée par », ni pour un compte qui lit tout, ni pour un compte à lecture partielle (avec SM-08 : aucun projet non lu déduit). Essai unitaire `tests/unit/sm07-phase-rows.test.ts` de la fonction pure.

**Étape 2 — correction** : `phase-rows.ts` (pure), `core/phases.ts` (`overview`/`closureOverview` sans écriture ; les écritures restent aux gestes cités), `portfolio/service.ts` (même fonction pure), `core/methods.ts` (`project_count` hors corbeille), `access/service.ts` (uniquement la requête de `readableProjectCount`, même exclusion). Aucune migration, aucun contrat changé.

**Étape 3 — preuve** : typecheck, lint:boundaries, lint:overlaps ; vitest `sm07-*`, `sm02-*`, `sm06-*`, `sm08-*`, `t12-*-sans-effet`, essais du portefeuille et des étapes, puis vitest complet ; build ; e2e des étapes, de la clôture, du portefeuille et du Studio, puis e2e COMPLET. Journal, limites.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/core/phases.ts` et `src/backend/modules/core/methods.ts` (file `core/**` tenue par SM-07 pendant le lot, après SM-06 ; COORD ; passage accordé le 2026-11-05 par ORCH).
- Nouveau : `src/core/domain/phase-rows.ts`.
- `src/backend/modules/portfolio/service.ts` (uniquement l'appel des lignes d'étapes ; R ; passage accordé le 2026-11-05 par ORCH).
- `src/backend/modules/access/service.ts` (uniquement la requête de `readableProjectCount` ; COORD, K ; passage accordé le 2026-11-05 par ORCH ; **ORCH y change en parallèle `check()` pour la Demande 24 de CAL-c (D-158)** : fusionne la base avant de livrer).
- Nouveaux : `tests/integration/sm07-lecture-sans-ecriture.test.ts`, `tests/unit/sm07-phase-rows.test.ts`.
- Essais existants qui figeraient une écriture pendant une lecture ou un compte corbeille comprise (uniquement l'assertion rendue fausse, relevée au journal avant modification).
- `docs/chantiers/SM-07-STUDIO-LECTURE-SANS-ECRITURE.md` (cette fiche).

**Jamais** : `src/core/contracts/**`, `src/backend/modules/core/project-migration.ts` (SM-06 clos : n'y touche pas sans Demande), `src/renderer/**`. Tout autre fichier : écris une Demande et continue sans.

## Journal

(Une ligne par étape.)

2026-11-05 — **Lancement par ORCH en autonomie** (D-147, D-158). CAL-d (règles d'échéance, `rules/**`, `workcal/**`) et la relance 1 de SM-09 (Studio, écran) tournent : n'y touche pas. Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée, ou si une décision manque réellement. Leçons : e2e COMPLET avant de livrer ; essais rouges constatés d'abord ; aucun essai qui fige des totaux de tout le produit ; pousse souvent.

2026-11-05 — **Étape 0** (base `8aa0e9c`, tête de `claude/scr-integration`). Appelants relevés : `sync()` est appelé par `overview`, `closureOverview` (lectures : à rendre pures), `plan`, `decide` (écritures : gardent la réparation), `project-migration.ts:222` et `:340` (migration : gardent). Lectures qui appellent `phases.overview` sans écrire eux-mêmes : `connectors/service.ts:1437`, `core/baselines.ts:136` (capture, déjà une écriture) et `:222` (comparaison) — deviennent sans écriture par effet. Portefeuille : `phaseViews` appelle `phases.overview` quand les lignes dérivent (`:493`). Forme retenue : fonction pure `planPhaseRows(projectId, clés, lignes lues, instant)` dans `src/core/domain/phase-rows.ts` rendant les lignes effectives, les insertions, les repositionnements et l'étape courante ; `sync()` l'applique, `overview`/`closureOverview`/portefeuille ne font que la lire. Dans une lecture, la première étape d'un projet sans lignes est « entrée » à la création du projet (déterministe), jamais à l'heure de la lecture.
2026-11-05 — **Étape 1** : essais rouges `tests/unit/sm07-phase-rows.test.ts` (module absent) et `tests/integration/sm07-lecture-sans-ecriture.test.ts` : lecture qui écrit (`total_changes` 155→158 ; lignes recréées), corbeille comptée (2 au lieu de 1 ; 1 au lieu de 0 pour la lecture partielle) ; (2) vert (garde de non-régression).

2026-11-05 — **Étape 2** : `src/core/domain/phase-rows.ts` (`planPhaseRows`, pure) ; `core/phases.ts` : `sync()` l'applique (écritures inchangées : plan, décision, migration), `overview`/`closureOverview` ne font que lire les lignes effectives ; `portfolio/service.ts` : même fonction, plus d'appel à `phases.overview` ; `core/methods.ts` et `access/service.ts` (requête de `readableProjectCount` seule) : `deleted_at IS NULL`. Deux constats de relecture : (a) `sync()` écrit désormais `entered_at` de la première étape à la création du projet (et non à l'heure de la réparation), pour que la lecture avant/après soit identique ; (b) l'essai existant `module-hooks.test.ts` (« mise à jour du logiciel ») fait tourner le service sur un espace dont `projects` n'a pas encore `deleted_at` : le filtre de `methods.ts` ne s'applique que si la colonne existe (aucune assertion modifiée).
2026-11-05 — **Étape 3** (preuve) : typecheck, `lint:boundaries`, `lint:overlaps` verts ; vitest complet 12 939 passés, 19 échecs, tous du lecteur OneNote absent (documents-one, formats-pieces, formats-matrix, one-wasm-component, one-wasm-parity), listés et non corrigés ; build OK ; e2e ciblés (phases, phase-roles, portfolio, studio, studio-2, studio-garde-sortie) 9/9 ; e2e COMPLET 459 passés, 7 ignorés, 1 échec connu (`documents-one.spec.ts`, même cause). Aucune fusion nécessaire : `claude/scr-integration` n'a pas bougé depuis `8aa0e9c`. Aucun essai existant modifié.

2026-11-05 — **Intégration et clôture par ORCH (D-160)**, avec CAL-d et la relance 1 de SM-09. Relecture adverse : deux défauts confirmés, **corrigés par ORCH** (essais rouges d'abord) — (1) une migration depuis une méthode sans étapes datait l'entrée dans la première étape du jour de création du projet (`phases.sync(…, enteredAt)`, la migration passe son instant ; `tests/integration/sm07-integration.test.ts`) ; (2) l'écran de migration ne voyait plus qu'une copie sert un projet à la corbeille et lui recopiait la disposition d'un autre tableau de bord (`targetInUseOf`, `tests/unit-web/sm07-integration.test.ts`). Preuve sur le produit assemblé : vitest complet en 10 tranches : 13 125 réussis, 2 échecs — `formats-matrix` (connu, lecteur ODB absent) et `t12-regles-deux-postes` (date de création exposée, corrigée ensuite : un seul instant à la création) ; essais des règles, automatisations, jours de travail, SM-06 et SM-07 rejoués sur le code final : 839 réussis ; build ; e2e en 12 tranches : 473 réussis, 6 ignorés, 1 échec de charge (`t12-echeances`, mesure de hauteur, 2 sur 2 rejoué seul). Chantier clos ; file `core/**` : SM-11.


## Limites

- Les échecs du conteneur (lecteur OneNote absent) subsistent : non liés à ce lot, non corrigés.
- Une lecture ne répare plus `project_phases` : les lignes manquantes n'apparaissent qu'au prochain geste d'écriture (plan, décision, migration). Ce qu'on lit est identique (essai SM-07 (2)).
- `projectCount` d'une méthode ne compte plus la corbeille, y compris dans l'événement de dépréciation ; un projet restauré est recompté.
- L'essai (1) mesure `total_changes()` et `sync_ops` sur un poste sans synchronisation active ; l'effet entre postes n'est pas mesuré [H].

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Aucune décision, aucun historique, aucune preuve perdus (§25). Restitution : critères vérifiés, fichiers, commandes et résultats, limites.
