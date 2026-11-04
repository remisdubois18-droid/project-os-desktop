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

## Demandes au coordinateur

## Limites

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Aucune décision, aucun historique, aucune preuve perdus (§25). Restitution : critères vérifiés, fichiers, commandes et résultats, limites.
