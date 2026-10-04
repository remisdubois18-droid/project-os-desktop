# Vérification ciblée de levée : chantiers K, P, R et L, relance MC26 (LIV-20261001-2355-K, -P, -R, -L : accusés, aucune relance obligatoire)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-10-02**, de 01:07Z à 01:09Z environ (`date -u`), après les essais de 00:53Z à 00:56Z cités pour K-18.

**Cadre**
- Lecture seule sur le dépôt principal (`git log`, `git show`, `git merge-base`). Worktree jetable `$SP/rv28-tous`, détaché sur l'assemblage d'essai `mc29-essai` **`0bb7c8d`** ; retiré à la fin de la relecture. Environnement redirigé sous `$SP/gen/mc29/` (`env-rv28.sh`).
- Contrôle des chevauchements : résultats de la coordination (`$SP/gen/mc29/ov-{K,P,R,L}.log`, assemblage `8776506`) relus, non relancés.

**Têtes vérifiées** (toutes : précédente tête ancêtre, aucun historique réécrit ; `149bafb` ancêtre)

| Chantier | Tête | Commits propres (`git show --stat`) | Fichiers |
|---|---|---|---|
| K | **`2d44ad1`** (00:14:38Z) | `63e23cb` (23:57:04Z, parent `149bafb`), `2d44ad1` | `docs/chantiers/K-collaboration.md` seul (+2, +12) |
| P | **`d84f65b`** (00:07:42Z) | `d84f65b` (parent `149bafb`) | `docs/chantiers/P-equipe.md` seul (+6) |
| R | **`a2b21e0`** (00:10:49Z) | `e794fdd` (00:10:28Z, parent `149bafb`), fusion `b7bf00e` (00:10:33Z, de `8776506`), `a2b21e0` | `docs/chantiers/R-noyau.md` seul (+2, +1) |
| L | **`a7b9a71`** (00:10:15Z) | `a7b9a71` (parent `149bafb`) | `docs/chantiers/L-formats.md` seul (+5) |

## Commandes et résultats exacts

| # | Commande ou parcours | Où | Résultat |
|---|---|---|---|
| 1 | `git log --no-merges <précédente>..<tête>`, `git show --stat` de chaque commit propre, `git merge-base --is-ancestor` (précédente et `149bafb`) | dépôt (lecture) | **accusés et fiches seulement** : aucun fichier hors de la fiche du chantier ; aucune réécriture |
| 2 | `grep LIV-20261001-2355 docs/coordination/LIVRAISONS.md` (`0bb7c8d`) | lecture | « Déclencheurs tirés de 23:56Z à 23:58Z, un seul tir chacun » |
| 3 | `$SP/gen/mc29/ov-{K,P,R,L}.log` (coordination, sur `8776506`) | lecture | K, P, R, L : **0 bloquant nouveau, 0 connu**, « aucun chevauchement trouvé » ; à examiner : K 3, P 3, R 7, L 10 |
| 4 | `find tests/unit tests/unit-web tests/integration -name '*.test.ts' \| wc -l` | `0bb7c8d` | 222 fichiers |
| 5 | `grep skipIf\|runIf tests/…` | `0bb7c8d` | essais conditionnés à LibreOffice, `openssl`, IPv6, etc. (`formats-libreoffice`, `formats-plat`, `formats-reels`, …) : explique les nombres de L |
| 6 | K-18 : `npx vitest run --no-cache tests/integration/providers.test.ts`, 12 fois ; essai `K18/ka.mjs` | `0bb7c8d` | 12 sur 12 réussis (25/25) ; détail et cause plausible : revue M de ce tour, MC27-M-1 |
| 7 | `package.json:23-24` | lecture | `verify` = `check` puis `test:e2e` : la vérification de P en deux temps est le même enchaînement |

## Points de la relance

| Chantier | Point | État | Preuve |
|---|---|---|---|
| K | Accusé réduit, fusion de `149bafb` | **fait** | [V] `63e23cb` : une ligne « 2026-10-01T23:56Z — LIV-20261001-2355-K reçu (lu à 23:56Z ; … assemblage 149bafb fusionné) », parent `149bafb` |
| K | MC26-K-1 (heure réelle de réception) | **fait** | [V] 23:56Z, dans la plage des déclencheurs (23:56Z à 23:58Z) et antérieure au commit (23:57:04Z) |
| K | MC26-K-2 (facultatif, nettoyage du script de mutations tué) | **noté, non fait** (facultatif) | [V] fiche : « `git worktree prune` en tête du prochain script de mutations » |
| K | Vérifications et demande K-18 | **fait** | [V] `2d44ad1` : `check-overlaps` 23:57:04Z (= commit `63e23cb`), 0 bloquant, 3 `UC_PARTAGE` connus (coordination : 3 à examiner) ; `verify` 1 : sortie 1 (`providers.test.ts` « coffre des secrets > retrait », ECONNRESET) ; fichier seul 3 fois : 25/25 (je trouve 12 fois 25/25) ; `verify` 2 (00:03:06Z → 00:14:27Z) : sortie 0, « 221 fichiers réussis, 1 ignoré » (222 fichiers [V ligne 4]), 2 421/34, Playwright 96 |
| P | Accusé, fusion de `149bafb` | **fait** | [V] « 2026-10-01T23:57Z : LIV-20261001-2355-P reçu (lu à 23:57Z ; déclencheur à 23:57:04Z) ; assemblage `149bafb7` fusionné (avance rapide) » ; parent `149bafb` ; MC26-P-1 noté (heure de lecture) |
| P | Vérification | **fait** | [V fiche] `npm run check` vert à 00:01Z (2 421, 34) ; `npm run test:e2e` à 00:07Z (96, 1 ignoré) ; `check-overlaps --chantier P` 00:07Z : 0 bloquant (coordination : idem) ; commit 00:07:42Z |
| R | Accusé, fusion de `149bafb` puis de `8776506` | **fait** | [V] « 2026-10-01T23:58Z — LIV-20261001-2355-R reçu … assemblage `149bafb` (avance rapide) » ; `b7bf00e` fusionne `8776506` (`LIVRAISONS.md` seul) |
| R | Vérification et contrôle après poussée | **fait** | [V fiche] `verify` 00:10Z, sortie 0, « 2421 passed \| 34 skipped (2455) ; e2e 96 passed (6.9m) » ; `check-overlaps` après poussée sur `b7bf00e` : 0 bloquant, 7 à examiner (coordination : 7) |
| L | Accusé, fusion de `149bafb` | **fait** | [V] « 2026-10-01T23:57Z — LIV-20261001-2355-L reçu (lue à 23:57Z) … lue à 23:57:06Z … Fusion de l'assemblage (avance rapide) » ; parent `149bafb` |
| L | Vérification | **fait** | [V fiche] `verify` 1 (00:01Z) : code 1, échec hors L (`imports-planning-bornes.test.ts`, MC15-R-2, délai de 20 s sous charge ; seul : 10/10) ; `verify` 2 (00:10Z) : code 0, « 2 450 tests réussis, 5 ignorés ; e2e 96 » ; `check-overlaps --chantier L` (00:01Z) : 0 bloquant (coordination : idem) |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| MC27-K-1 | information (pour M, transmis par K) | **K-18 : échec intermittent de `providers.test.ts` non reproduit, cause plausible dans l'outil de test.** [V] 12 passages seuls : 12 sur 12 (25/25). [H, mécanisme reproduit isolément] connexion gardée ouverte par `fetch` et fermée par le serveur simulé (5 s d'inactivité) quand la boucle d'événements du fichier est retardée sous la charge de `verify`. Détail : revue M de ce tour, MC27-M-1 | Pour M (voir MC27-M-1) |
| MC27-L-1 | information (pour R et la coordination) | **Échec sous charge signalé par L dans un fichier de R** : `tests/unit/imports-planning-bornes.test.ts` « MC15-R-2 … sous Electron », délai de 20 s dépassé pendant le premier `verify` de L, 10 sur 10 seul (fiche de L). Non rejoué par moi (essai sous Electron, mes parcours e2e étaient employés pour Q) [H] : même famille que K-18 (essai sensible à la charge) | Coordination : transmettre à R (délai de l'essai, ou essai rendu indépendant de la charge) |
| MC27-L-2 | information (nombres) | **Nombres de L différents de ceux des autres chantiers, mais exacts pour son poste** : « 2 450 réussis, 5 ignorés » contre « 2 421 réussis, 34 ignorés » ailleurs ; même total **2 455** ; les 29 essais en plus sont conditionnés à des outils présents sur le poste de L (LibreOffice, etc., [V ligne 5]) ; L annonçait déjà « 5 ignorés » à MC24 | Aucune |
| MC27-P-1 | information | P écrit « verify vert » dans le titre de son commit et l'a fait en deux commandes (`npm run check`, puis `npm run test:e2e`) : c'est le même enchaînement (`package.json:24`) [V] | Aucune |

## Mutations

Aucune : les quatre chantiers ne livrent que des lignes de fiche (aucun code, aucun test, aucun outil).

## Vérité du compte rendu

| Chantier | Heures (fiche) | Commit | Conforme ? |
|---|---|---|---|
| K | reçu 23:56Z ; `check-overlaps` 23:57:04Z ; `verify` 23:57:26Z → 00:02:17Z (sortie 1) puis 00:03:06Z → 00:14:27Z (sortie 0) ; entrée 00:14Z | `63e23cb` 23:57:04Z ; `2d44ad1` 00:14:38Z | **oui** : aucune heure postérieure au commit qui la contient ; réception dans la plage des déclencheurs |
| P | reçu 23:57Z (déclencheur 23:57:04Z) ; `check` 00:01Z ; `test:e2e` 00:07Z ; `check-overlaps` 00:07Z | `d84f65b` 00:07:42Z | **oui** |
| R | reçu 23:58Z ; `verify` 00:10Z ; `check-overlaps` après poussée 00:10Z | `e794fdd` 00:10:28Z ; `b7bf00e` 00:10:33Z ; `a2b21e0` 00:10:49Z | **oui** ; le contrôle après poussée tient entre 00:10:33Z et 00:10:49Z (16 s), comme à MC26 (MC26-R-1) [H] |
| L | reçu 23:57:06Z ; `verify` 1 00:01Z, `check-overlaps` 00:01Z ; `verify` 2 00:10Z | `a7b9a71` 00:10:15Z | **oui** ; deux `verify` en 13 minutes (4 min jusqu'à l'échec Vitest, puis 9 min) : plausible [H] |

**Nombres** : K, P, R « 2 421 réussis, 34 ignorés », e2e 96 (1 ignoré) = en-tête de `STATUS.md` de `149bafb` ; K « 221 fichiers réussis, 1 ignoré » = 222 fichiers [V] ; R « (2455) » = 2 421 + 34 ; L « 2 450, 5 » : même total (MC27-L-2) ; à examiner : K 3, R 7 = résultats de la coordination [V ligne 3].

**Inexact** : rien relevé.

**Non vérifié [H]** : les `verify` des quatre chantiers ; les heures de lecture elles-mêmes (seule leur cohérence avec la plage des déclencheurs et les commits est vérifiée).

## Verdict : levée (K, P, R, L)

Les quatre têtes ne contiennent que des accusés et des lignes de fiche (aucun code, aucun test), fusionnent `149bafb` (et `8776506` pour R) sans réécriture ; heures cohérentes avec les déclencheurs (23:56Z à 23:58Z) et jamais postérieures aux commits ; nombres exacts ou expliqués (L : même total, essais conditionnés à son poste) ; contrôle des chevauchements : 0 bloquant pour les quatre. MC26-K-1 fait ; MC26-K-2 facultatif, noté. Informations : MC27-K-1 (K-18, renvoyée à M), MC27-L-1 (essai de R sensible à la charge), MC27-L-2, MC27-P-1. Aucune décision du propriétaire n'est prise ici.

## Suites données par la coordination (2026-10-01)

- **Intégrés** (`2d44ad1` K, `d84f65b` P, `a2b21e0` R, `a7b9a71` L, « levée ») : accusés et fiches seulement ; heures et nombres exacts.
- **K-18** (demande de K, information) : transmise à M avec la cause plausible trouvée par le relecteur (MC27-K-1, MC27-M-1) ; aucune action de K.
- **Pour R** (information) : MC27-L-1 : `tests/unit/imports-planning-bornes.test.ts` (« MC15-R-2 … sous Electron ») a dépassé son délai de 20 s sous la charge du premier `verify` de L ; non reproduit ici ; à garder en vue (délai ou charge du test).
- **Informations** : MC27-L-2 (nombres de L exacts pour son poste, essais LibreOffice joués) ; MC27-P-1 : notés.
