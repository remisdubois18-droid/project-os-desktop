# CORR-MIGRATIONS-FIGEES — L'essai des migrations figées vérifie que la liste est complète

- **Branche** : `claude/corr-migrations-figees` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `CORR-MIGRATIONS-FIGEES`.
- **UC** : aucun UC fonctionnel ; règle 11 (migrations figées) et mission du Studio §46 (« 0 migration non testée »). Correction ; aucune fonction neuve.
- **Origine** : Phase 0 du Studio (`docs/studio/STUDIO_CURRENT_STATE.md`, `docs/studio/phase0/ARBITRAGE.md`, lot CORR-MIGRATIONS-FIGEES) : trois migrations intégrées ne sont dans aucune liste de `tests/unit/migrations-frozen.test.ts` (`meetings.0004_minutes_source_fingerprint`, `meetings.0005_minutes_choice`, `recordings.0010_transcript_correction`), et l'essai ne vérifie pas que sa liste est complète.
- **Décision** : D-140 (choix d'ORCH, défaut prouvé). **Estimation** : 4 à 8 $ [H].

## Mission

**Étape 0** (aucun code) : SHA ; lis `tests/unit/migrations-frozen.test.ts` (listes `FROZEN`, `RELEASED_0_4_0`, `INTEGRATED` ou équivalentes, empreintes) et la façon dont les migrations sont déclarées (`src/backend/modules/registry.ts`, `BACKEND_MODULES`, `migrations.ts` de chaque module) ; relève au journal toutes les migrations absentes des listes (au moins les trois ci-dessus).

**Étape 1 — essai rouge d'abord** : un essai de complétude dans le même fichier : toute migration de tous les modules de `BACKEND_MODULES` figure dans une des listes ; constate qu'il échoue sur les migrations absentes.

**Étape 2 — correction** : ajoute chaque migration absente à la bonne liste avec son empreinte calculée comme les autres (jamais en changeant une migration) ; essai vert.

**Étape 3 — preuve** : typecheck, lint:boundaries, lint:overlaps, vitest de `tests/unit/migrations-frozen.test.ts` puis vitest complet. Journal, limites (une future migration oubliée fera désormais échouer l'essai : à dire au journal).

## Fichiers attribués (seuls modifiables)

- `tests/unit/migrations-frozen.test.ts` (uniquement l'essai de complétude et les entrées manquantes ; fichier de COORD ; passage accordé le 2026-11-04 par ORCH, annonce dans `docs/coordination/LIVRAISONS.md`).
- `docs/chantiers/CORR-MIGRATIONS-FIGEES.md` (cette fiche).

## Journal

(Une ligne par étape.)

2026-11-04 — **Accord d'ORCH avant lancement** (D-140). Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée. Aucune migration n'est modifiée : seules les listes de l'essai le sont. Pousse souvent : la machine peut redémarrer.
- 2026-11-04 — **Étape 0** : branche déjà créée à la tête de `claude/scr-integration`, SHA `ec73877e7dd66f48c1837d5fb9ea69041920f3ac` ; `npm ci --ignore-scripts` fait. Les listes de l'essai sont `FROZEN`, `RELEASED_0_4_0`, `INTEGRATED`, `INTEGRATED_READS`, `INTEGRATED_SOURCES` (+ `INTEGRATED_HELPERS`) ; migrations lues sur `BACKEND_MODULES`. Absentes de toutes les listes : exactement `meetings.0004_minutes_source_fingerprint`, `meetings.0005_minutes_choice`, `recordings.0010_transcript_correction` (les trois, aucune autre).
- 2026-11-04 — **Étape 1** : essai « complétude » ajouté ; **rouge constaté** (1 échec, message listant exactement ces trois migrations ; 136 autres verts).
- 2026-11-04 — **Étape 2** : les trois ajoutées à `INTEGRATED` (DDL seul : une colonne, deux tables, une colonne ; pas de lecture ni de boucle, donc ni `READS` ni `SOURCES`), empreintes calculées par la sortie de l'essai (`MIGRATIONS_FINGERPRINTS_OUT`) ; aucune migration modifiée ; essai **vert** (140 passés, 1 ignoré).
- 2026-11-04 — **Étape 3** : typecheck, lint:boundaries, lint:overlaps verts ; vitest du fichier vert ; vitest complet : 19 échecs / 12668 passés, tous dans les familles connues du conteneur (lecteur OneNote facultatif absent) : `documents-one` (4), `formats-pieces` (3 fichiers : integration, matrix, unit), `one-wasm-component` (10), `one-wasm-parity` (2) — non corrigés, hors périmètre. Aucun e2e (seul un fichier d'essai change).

2026-11-04 — **Intégration et clôture par ORCH (D-141)** : fusionné avec F3D, CAL-a et SM-01 ; `migrations-frozen` 140 réussis ; typecheck et chevauchements verts ; vitest et e2e complets du lot F3D + CAL-a verts (457, 0 échec). Chantier clos.

## Demandes au coordinateur

## Limites

- Une future migration oubliée dans une liste fera désormais **échouer** l'essai de complétude (voulu) : l'auteur doit l'ajouter à `INTEGRATED` avec son empreinte au même moment que son intégration.
- La complétude vérifie la présence dans l'une des cinq listes, pas que la migration soit dans la liste « adaptée » (une migration de données qui lit avant d'écrire doit aussi figurer dans `INTEGRATED_READS`/`INTEGRATED_SOURCES` : jugement de l'auteur).
- Les trois empreintes sont celles du SQL tel qu'intégré à `ec73877` ; elles ne prouvent pas ce qu'un poste a déjà appliqué.
- 19 échecs du vitest complet liés au lecteur OneNote absent de ce conteneur, non traités.

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Exécute réellement les vérifications. Restitution : fichiers, commandes et résultats, limites.
