# Vérification de g47 — vague 3 fusionnée (2026-11-13)

Assemblage : `integ-g47`, tête vérifiée `5fe6c80c` (fusion de W3-1 à W3-6 sur `96d9dddb`) ; mutations et reprises rejouées sur `cbcfd51c` (même code, seuls des documents en plus). Linux, conteneur du Cloud, Electron sous Xvfb ; composants OneNote et SheetJS présents (`build/`). Commandes (lancées par le script de tranches d’ORCH) : `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`, `npx vitest run --shard=i/10` (i = 1 à 10), `node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` en 12 tranches (fichier n° k dans la tranche k mod 12).

## Contrôles statiques

- typecheck : 0 erreur ; frontières : 0 ; chevauchements : 0 bloquant (mode statique ; 106 points « à examiner » ; les six fiches W3 n’ont pas de section « Fichiers attribués »).

## vitest (10 tranches)

| Tranche | Résultat |
|---|---|
| 1 | 1527 passed ; 1 skipped (1528) |
| 2 | 1447 passed ; 1 skipped (1448) |
| 3 | 1944 passed ; 15 skipped (1959) |
| 4 | 1584 passed ; 1 skipped (1585) |
| 5 | 1555 passed ; 1 expected fail (1556) |
| 6 | 1 failed ; 1497 passed ; 29 skipped (1527) |
| 7 | 1507 passed ; 1 skipped (1508) |
| 8 | 1651 passed ; 3 skipped (1654) |
| 9 | 1611 passed ; 1 skipped (1612) |
| 10 | 1420 passed ; 21 skipped (1441) |

Total : **15 743 réussis, 1 échec, 73 ignorés, 1 échec attendu** (1 500 fichiers réussis, 1 en échec, 3 ignorés). Le seul échec : `tests/unit/formats-matrix.test.ts`, case `formats:odb:import` (preuve ODB, Debian 13 seulement ; Q10 au propriétaire).

## e2e (12 tranches, après `node scripts/build.mjs`)

| Tranche | Résultat |
|---|---|
| 1 | 53 passed |
| 2 | 3 skipped, 50 passed |
| 3 | 44 passed |
| 4 | 1 skipped, 75 passed |
| 5 | 3 skipped, 48 passed |
| 6 | 3 skipped, 57 passed |
| 7 | 37 passed |
| 8 | 1 skipped, 64 passed |
| 9 | 58 passed |
| 10 | 38 passed |
| 11 | 47 passed |
| 12 | 1 failed, 1 did not run, 45 passed |

Total : **616 réussis, 11 ignorés, 1 échec, 1 non joué**. L’échec : `tests/e2e/f1b-signature-fichier.spec.ts:88` (instable connu) — après la fermeture de la fenêtre « mon repère », le focus attendu sur « Le repère de mon ordinateur » s’est posé sur le message d’état « Le projet « Déménagement » est enregistré… » ; le non joué est le second essai du même fichier (`:259`, en série). Les 11 ignorés comprennent les trois essais `test.fixme` des Demandes de la vague 3 (W3-1 Demandes 1 et 2, W3-5-A).

## Reprises de `f1b-signature-fichier` (tête `cbcfd51c`, non mutée)

- reprise 1 : `node scripts/run-e2e.mjs tests/e2e/f1b-signature-fichier.spec.ts` → 2 passed
- reprise 2 : `node scripts/run-e2e.mjs tests/e2e/f1b-signature-fichier.spec.ts` → 2 passed
- reprise 3 : `node scripts/run-e2e.mjs tests/e2e/f1b-signature-fichier.spec.ts` → 2 passed

## Mutations rejouées par ORCH (défauts dont la fiche ne notait que le rouge avant correctif)

Chaque mutation retire le correctif du lot dans un arbre séparé (`git worktree`), reconstruit (`node scripts/build.mjs`) et rejoue l’essai du défaut ; l’arbre est remis à l’identique ensuite.

| Défaut | Mutation | Essai | Résultat |
|---|---|---|---|
| W3-1 (clé de la méthode au compte rendu de génération) | `DocumentView.tsx` : `méthode {ctx.project.methodKey}` remis | `w3-1-parcours-sans-ia.spec.ts:11` | **rouge** : « Document généré : clé technique à l’écran → … méthode builtin.phases 1.3.0 … » |
| W3-3 D2 (présence reportée sur le participant suivant) | `Participants.tsx` : `setAttendance('present')` retiré | `w3-3-reunion-assistee.spec.ts:491` | **rouge** : attendu `present`, reçu `excused` |
| W3-5-2 (jeton d’un compte récent refusé sans issue) | `authority.ts` : « Compte inconnu de l’espace du point. » remis | `w3-5-equipe-deux-postes.spec.ts:531` (essai 8) | **rouge** : attendu « synchronis… », reçu « Compte inconnu de l’espace du point. » |

Les 14 autres défauts de la vague 3 portent leur mutation dans la fiche du lot. Rien n’a été vu par une personne ni essayé sous Windows.
