# SM-06-STUDIO-CHANGEMENT-VERSION — Changer de version de méthode sans perte ni impasse (M1, P1, R1, R2, réouverture)

- **Branche** : `claude/sm-06-studio-changement-version` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `SM-06-STUDIO-CHANGEMENT-VERSION` (lot SM-06 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, section « SM-06 », critères (1) à (7) ; ARB-I-04, ARB-I-05 de `docs/studio/phase0/ARBITRAGE.md`).
- **UC** : UC-14 (changer la version de méthode d'un projet : partiel, corrigé), UC-09 (étapes exécutées). Mission du Studio §24, §25.
- **Décisions** : D-133 ; D-139 Q-MIGRATION et **D-145** (la conception définitive — « à compléter » ou « non applicable » validé par le Responsable de projet, rattrapage sans retour, clôture — est le lot SM-26 ; SM-06 ne pose que la **garde provisoire** et les corrections sûres) ; ARB-I-04 (une étape validée n'est jamais rouverte) ; ARB-I-05 (garde provisoire).
- **Dépendances** : SM-04 intégré (file `core/**`) ; SM-02 intégré (références, essais `sm02-impasses` qui constatent P1, R1, R2) ; F3D intégré.
- **Estimation** : 12 à 22 $ [H].

## Mission

**Étape 0** (aucun code) : SHA ; lis la section SM-06 du plan, ARB-I-04, ARB-I-05, `tests/integration/sm02-impasses.test.ts`, `src/backend/modules/core/project-migration.ts` (instantané : seules `phase_key, position, status, entered_at, exited_at` sont gardées vers la ligne 148 : M1, `planned_end` perdue) et `src/backend/modules/core/phases.ts` (vers la ligne 358 : `def.phases[index + 1]` rendue active sans regarder son statut) ; écris au journal la forme retenue.

**Étape 1 — essais rouges d'abord** (`tests/integration/sm06-changement-version.test.ts`) : (1) M1 : une date de fin prévue (2027-03-01) est retrouvée après un aller-retour de version ; (2) P1, R1, R2 avec une clôture **non dérogeable** : le changement de version est **refusé** par une ligne bloquante du plan (« Après ce changement, l'étape « Cadrage » ne pourrait plus être validée et le projet ne pourrait plus être clôturé. »), rien n'est écrit ; (3) clôture **dérogeable** : changement permis, avec une ligne « à vérifier » ; (4) une étape validée placée après l'étape en cours reste « passée » ; (5) P1, R2 avec clôture dérogeable : décider l'étape en cours ne rend **jamais** « active » l'étape placée avant (l'étape suivante est la première non passée **située après** l'étape décidée) ; (6) les plans des 19 méthodes fournies identiques à la référence de SM-02 ; (7) rien d'historique perdu au retour arrière. Inverse les assertions de `sm02-impasses.test.ts` qui constatent l'impasse, une par une, en disant au journal laquelle et pourquoi.

**Étape 2 — correction** : instantané complet de `project_phases` ; détection P1, R1, R2 dans le plan ; garde provisoire ARB-I-05 ; étape suivante = première non passée après l'étape décidée. Aucun état d'étape neuf (c'est SM-26), aucune migration de base.

**Étape 3 — preuve** : typecheck, lint:boundaries, lint:overlaps, vitest `sm06-*`, `sm02-*`, `sm04-*` et essais de migration de méthode existants, puis vitest complet ; build ; e2e de migration de méthode et du Studio, puis e2e COMPLET. Journal, limites.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/core/project-migration.ts` et `src/backend/modules/core/phases.ts` (uniquement l'instantané, la détection, la garde provisoire et le choix de l'étape suivante ; file `core/**` tenue par SM-06 pendant le lot ; COORD ; passage accordé le 2026-11-04 par ORCH).
- `src/core/domain/migration.ts` (uniquement si la détection y vit ; COORD, STU clos ; passage accordé le 2026-11-04 par ORCH).
- `tests/integration/sm02-impasses.test.ts` (uniquement l'inversion des assertions d'impasse ; SM-02 clos ; passage accordé le 2026-11-04 par ORCH).
- `tests/fixtures/studio-reference/ECARTS.md` (uniquement des lignes d'écart expliquées).
- Nouveaux : `tests/integration/sm06-changement-version.test.ts`, `tests/unit/sm06-*.test.ts`.
- `docs/chantiers/SM-06-STUDIO-CHANGEMENT-VERSION.md` (cette fiche).

Tout autre fichier (écran de migration, contrats) : écris une Demande et continue sans.

## Journal

(Une ligne par étape.)

2026-11-04 — **Lancement par ORCH en autonomie** (D-147) après l'intégration de SM-04. Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée, ou si une décision manque réellement. Leçons : e2e COMPLET avant de livrer ; essais rouges constatés d'abord ; `decisionFor`/`callFor` (D-121) ; pousse souvent.

2026-11-04 — **Précision d'ORCH (D-153)** : lancé alors que SM-04 (livré) est en vérification d'intégration avec CAL-c, hors de la tête de base. Ne touche ni `core/methods.ts`, ni `projectfile/verify.ts`, ni les essais `sm04-*` ; la fusion avec SM-04 se fera à ton intégration.

2026-11-04 — **Étape 0** : base `6db39b6e7061a82e79099f35b4035396c0471578` (tête de `claude/scr-integration`). Lu : section SM-06 du plan, ARB-I-04/05, `sm02-impasses`, `project-migration.ts` (instantané sans `planned_end` : M1), `phases.ts` (`def.phases[index + 1]`). Forme retenue : fonction pure `strandedPhases` + entrée facultative `phaseStates` dans `planMethodMigration` (`core/domain/migration.ts`) ; ligne bloquante si la clôture cible n'est pas `derogable === true` (sans bloc `closure` : jamais dérogeable), sinon ligne « à vérifier » dans `toVerify` ; instantané `project_phases` complet (`planned_end` comprise) ; étape suivante = première non passée après l'étape décidée. Aucun état neuf, aucune migration de base.

2026-11-04 — **Étape 1 (rouge, commit `SM-06 : essais rouges…`)** : `sm06-changement-version.test.ts` (12 essais) : 9 rouges constatés (M1, P1/R1/R2 refusés ×3, « à vérifier » ×3, étape validée après l'étape en cours, retour arrière) ; les 3 verts d'emblée sont des garde-fous : (5) P1 et R2 (le code d'alors ne rendait déjà pas « active » une étape placée avant, la réouverture n'arrivait que si l'étape suivante dans l'ordre était déjà passée, cas (4)) et (6) (plan des 19 méthodes inchangé). `sm02-impasses.test.ts` : 3 essais inversés (rouges avant correction) :
  - **P1** : `plan.blocking` `[]` → ligne bloquante « Étude » ; changement accepté → refusé (VALIDATION) ; état « étude à venir pour toujours / `canClose` faux / `derogable` faux / `projects.close` refusé » → le projet garde ses étapes, finit toutes passées, `canClose` vrai, clôture acceptée. Pourquoi : la garde ARB-I-05 interdit de créer l'impasse quand la clôture n'est pas dérogeable.
  - **R1** : `blocking` `[]` → ligne bloquante « Bilan » ; état « bilan à venir, plus d'étape courante, `phasesComplete`/`canClose` faux » → trois étapes passées, `phasesComplete` et `canClose` vrais (le changement n'a pas lieu).
  - **R2** : `blocking` `[]` → ligne bloquante « Clôture » ; ordre « clôture à venir en tête, `phasesComplete` faux » → ordre d'origine conservé, `canClose` vrai après les deux décisions.

2026-11-04 — **Étape 2 (correction)** : `core/domain/migration.ts` (`strandedPhases`, `phaseStates`, `toVerify`, type `CheckedMigrationPlan`), `project-migration.ts` (instantané + restauration avec `planned_end`, état des étapes passé au plan), `phases.ts` (étape suivante). Les essais SM-06 et `sm02-impasses` passent au vert ; typecheck, lint:boundaries, lint:overlaps verts.

2026-11-04 — **Étape 3 (preuve)** : `npm run typecheck` vert ; `lint:boundaries` conforme ; `lint:overlaps` « aucun chevauchement trouvé » (avis : `ECARTS.md` partagé avec SM-04, non modifié par SM-06 ; `core/providers/catalog.ts` CH-104, hors SM-06) ; vitest ciblé `sm06-*` (12/12) et `sm02-*` verts, `project-migration`, `stu-migration-copie` verts (pas d'essai `sm04-*` sur cette base) ; vitest COMPLET : 12 803 passés, 19 échecs, tous hors SM-06 : lecteur OneNote absent du conteneur (`documents-one`, `one-wasm-component`, `one-wasm-parity`, `formats-pieces`, `formats-matrix` : connus, non corrigés) et `tl1b-notification` (échec de fichier sous charge, 20/20 repassés seul) ; `npm run build` vert ; e2e ciblé (migration, migration-copie, studio, studio-2, studio-garde-sortie) 11/11 ; e2e COMPLET : 456 passés, 7 ignorés, 1 échec = `documents-one.spec.ts:18` (lecteur OneNote, connu). Référence SM-02 inchangée : aucune ligne d'`ECARTS.md` ajoutée.

2026-11-05 — **Intégration et clôture par ORCH (D-157)**, avec SM-08, CAL-c (relance 1), SM-37 et DOC-STATUS, sur la tête `c4fea535` (SM-04 compris) : fusion sans conflit ; relecture adverse indépendante (7 relecteurs, deux sceptiques par constat) : **aucun constat confirmé sur SM-06** (deux réfutés : l'instantané d'avant SM-06 ne portait pas `planned_end`, limite déjà écrite ; « à vérifier » renvoyé par le plan, non affiché : Demande ci-dessous). Preuve sur le produit assemblé : typecheck, frontières, chevauchements ; vitest 13 021 réussis, 1 échec connu (`formats-matrix`) ; build ; e2e 461 réussis, 6 ignorés, 0 échec. Demande `MigrationPlan.toVerify` : confiée à SM-26 (écran de migration). Chantier clos ; file `core/**` : SM-07.

## Demandes au coordinateur

- **Contrat `MigrationPlan`** (`src/core/contracts/entities.ts`, hors fichiers attribués) : ajouter `toVerify: string[]` (lignes « à vérifier », ARB-I-05). Aujourd'hui le champ est renvoyé par le service mais n'est pas typé dans le contrat, et l'écran de migration ne l'affiche pas : à confirmer avec SM-26/SM-11 (écran `ProjectsCompare`/migration) pour que la ligne soit visible.

## Limites

- La ligne « à vérifier » (`toVerify`) est calculée et renvoyée, mais non typée au contrat et non affichée par l'écran de migration (Demande ci-dessus) ; aucun essai d'écran, donc pas de `decisionFor`/`callFor`.
- L'essai (6) montre que le plan des 19 méthodes est inchangé pour un projet neuf (même plan avec et sans état d'étapes) ; la référence SM-02 ne contient pas de plan de migration, elle reste byte à byte identique (`sm02-reference` vert).
- Garde provisoire seulement (ARB-I-05) : « à compléter » / « non applicable » et rattrapage sans retour sont SM-26. Un instantané d'avant SM-06 se restaure avec `planned_end` nulle.
- Les essais (5) P1/R2 étaient déjà verts avant la correction : le code ne rouvrait une étape que dans le cas (4), seul corrigé en comportement.
- Fusion avec SM-04 non faite (D-153).

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Aucune décision, aucun historique, aucune preuve perdus (§25). Restitution : critères vérifiés, fichiers, commandes et résultats, limites.
