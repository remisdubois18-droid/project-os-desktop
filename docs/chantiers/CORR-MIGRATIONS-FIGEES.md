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

## Demandes au coordinateur

## Limites

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Exécute réellement les vérifications. Restitution : fichiers, commandes et résultats, limites.
