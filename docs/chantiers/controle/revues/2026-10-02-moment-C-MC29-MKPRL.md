# Vérification ciblée de levée : chantiers M, K, P, R et L, relance MC28 (LIV-20261002-0217-M : MC28-M-1 et M-2, corrections de la fiche ; LIV-20261002-0217-K, -P, -R, -L : accusés, aucune relance)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-10-02**, de 02:55Z à 03:01Z environ (`date -u`).

**Cadre**
- Lecture seule sur le dépôt principal (`git log`, `git show`, `git diff`, `git merge-base`). Worktree jetable `$SP/rv30-tous`, détaché sur l'assemblage d'essai `mc31-essai` **`d9e5211`**, `node_modules` lié à `$SP/wt-ec25/node_modules` ; retiré à la fin.
- `HOME`, `XDG_*`, `TMPDIR` (avec `TMP`, `TEMP`) et `npm_config_cache` redirigés sous `$SP/gen/mc31/` (`$SP/gen/mc31/rv30/env.sh`). Journal : `$SP/gen/mc31/rv30/M/neuf.log`. Lien `node_modules` prescrit : fichier passager de vite dans `node_modules/.vite-temp` (accepté au moment C MC28) ; date du dossier changée à 02:57:34Z par mon `vitest` ; le seul fichier qui y reste (`vitest.config.mts.timestamp-1790801831848-….mjs`, vide) est daté du 2026-09-30 20:57:11Z, antérieur à cette revue, non créé par moi ; `git status` du dépôt principal vide à la fin.
- Contrôle des chevauchements : résultats de la coordination (`$SP/gen/mc31/ov-{M,K,P,R,L}.log`) relus, non relancés.

**Têtes vérifiées** (toutes : précédente tête ancêtre, `6e3e7a9` ancêtre, tête contenue dans `d9e5211` ; aucun historique réécrit [V `git merge-base --is-ancestor`, 15 relations])

| Chantier | Tête (précédente) | Commits propres (heure du commit) | Fichiers propres (hors `LIVRAISONS.md`) |
|---|---|---|---|
| M | `88faf37` (`d3b44b6`) | `88faf37` 02:28:03Z (parent `6e3e7a9`, +19 −3) | `docs/chantiers/M-fournisseurs.md` |
| K | `bf8c9a8` (`c25723f`) | `40d799d` 02:18:20Z (parent `6e3e7a9`, +2 : titre d'accusé) ; `bf8c9a8` 02:27:20Z (+3 : vérifications) | `docs/chantiers/K-collaboration.md` |
| P | `21b7fe2` (`291cc44`) | `21b7fe2` 02:29:10Z (parent `6e3e7a9`, +5) | `docs/chantiers/P-equipe.md` |
| R | `b04e743` (`81c397d`) | `1d9495c` 02:32:23Z (parent `6e3e7a9`, +2) ; `171eddd` 02:32:24Z (fusion de `232cec8`, `LIVRAISONS.md` seul) ; `b04e743` 02:32:35Z (+1) | `docs/chantiers/R-noyau.md` |
| L | `6704acb` (`e121d1f`) | `6704acb` 02:27:55Z (parent `6e3e7a9`, +4) | `docs/chantiers/L-formats.md` |

La différence de `docs/coordination/LIVRAISONS.md` entre `232cec8` et les têtes de M, K, P et L vient de ce qu'elles partent de `6e3e7a9` (avant la consignation des livraisons), pas d'un retrait.

## Commandes et résultats exacts

| # | Commande ou parcours | Où | Résultat |
|---|---|---|---|
| 1 | `git log --format='%h %cI p=%p %s' 6e3e7a9..<tête>`, `git show --stat` de chaque commit propre, `git diff --stat 232cec8 <tête>`, `git diff --stat 1d9495c 171eddd` | dépôt (lecture) | voir « Têtes vérifiées » : **une seule fiche par chantier**, aucun code, aucun test, aucun outil ; la fusion de R n'apporte que `LIVRAISONS.md` |
| 2 | `git merge-base --is-ancestor` (précédente → tête ; `6e3e7a9` → tête ; tête → `d9e5211`) | dépôt (lecture) | oui pour les 15 relations des cinq chantiers |
| 3 | `git show 232cec8 -- docs/coordination/LIVRAISONS.md` | dépôt (lecture) | « Déclencheurs tirés de **02:18Z à 02:20Z** » ; `6e3e7a9` : `verify` de la coordination « 2422 tests réussis, 34 ignorés ; 96 e2e réussis, 1 ignoré » |
| 4 | `grep -rl assistant-server tests` (fichiers `.test.ts`, puis les autres) | `d9e5211` | **8** fichiers vitest (`access-recordings`, `providers-access`, `providers-keepalive`, `providers-simulated`, `providers`, `recordings`, `sync-relance-lk3`, `sync-station-verrou`) ; 4 e2e et 1 parcours qualité ; `providers-loopback.test.ts` : **0** mention (1 test, `it.skipIf(!ip)`) |
| 5 | `npx vitest run --no-cache` sur les 8 fichiers **et** `providers-loopback.test.ts` (02:57:33Z → 02:58:05Z) | `d9e5211` | **« Test Files 9 passed (9) », « Tests 154 passed (154) »**, sortie 0 (`M/neuf.log`) : 153 tests des 8 fichiers (revue MC28) + 1 de `providers-loopback` |
| 6 | `ov-{M,K,P,R,L}.log` (coordination) | `$SP/gen/mc31/` | 0 bloquant nouveau, 0 connu pour les cinq ; à examiner : M 5, K 3, P 3, R 7, L 10 |
| — | mutations, e2e, `verify` | — | non lancés : aucune ligne de code ni de test livrée |

## Points de la relance

| Point | État | Preuve |
|---|---|---|
| **M, MC28-M-1** : sans le correctif, un `GET` échoue aussi (corriger la phrase de la fiche) | **fait** | [V] la phrase « avec un blocage de 5,05 s ou 5,5 s, ou un `GET`, pas d'échec : le client relance d'office un `GET` » est remplacée par « avec un blocage de 5,05 s ou 5,5 s sur un seul tour, pas d'échec » et « Corrigé par MC28-M-1 : l'échec dépend du nombre de réutilisations de la connexion, pas de la méthode — sans le correctif, un `GET` échoue aussi au second tour (revue MC28) ; mon essai `GET` sur un seul tour ne pouvait pas le montrer » : conforme à la revue MC28 (essai MMK3 : `GET` deux tours `["200","fetch failed ECONNRESET"]`) |
| **M, MC28-M-2** : 8 fichiers et 153 tests, non 9 et 154 | **fait, et l'ancien compte expliqué** | [V lignes 4, 5] « **8** fichiers vitest emploient le serveur simulé (nouvel essai compris) ; avec `providers-loopback.test.ts`, qui ne l'emploie pas, la commande lancée comptait 9 fichiers et 154 tests » : exact (9 fichiers, 154 tests réussis avec `providers-loopback`, qui n'importe pas le serveur simulé) |
| M : fiche seulement, aucun code ni test changé | **oui** | [V ligne 1] `88faf37` : `docs/chantiers/M-fournisseurs.md` seul (+19 −3) ; « Aucun code modifié » écrit dans la fiche |
| M : MC28-M-3 (essai de 12 s) | **noté** | [V] « accepté par la coordination » |
| K, P, R, L : aucune relance ; fusion de `6e3e7a9` ; rester disponible | **fait** | [V] K `40d799d`, P `21b7fe2`, R `1d9495c`, L `6704acb` ont pour parent `6e3e7a9` ; R fusionne ensuite `232cec8` ; accusés : K « MC28-K-1 noté ; aucune relance », P « Aucune relance ; aucun changement de code », R « MC28-R-1 noté », L « aucune relance » ; tous « disponible » ou équivalent |
| Accusés et fiches seulement ? | **oui** | [V ligne 1] une fiche par chantier, aucun autre fichier propre |
| Commun : `verify` et `check-overlaps` consignés avec l'heure réelle, jamais postérieure au commit | **fait** | voir « Vérité du compte rendu » |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| MC29-M-1 | information | **Compte rendu MC27 de M corrigé en place.** La phrase inexacte n'est plus dans la fiche (seulement dans l'historique git, `d3b44b6`) ; la correction est signalée dans le texte (« Corrigé par MC28-M-1 », « Corrigé par MC28-M-2 ») et rappelée dans la section MC28. Traçabilité suffisante [V]. La phrase « blocage de 5,05 s ou 5,5 s sur un seul tour, pas d'échec » n'est pas rejouée [H : cohérente avec MMK3, un tour de 6 s sans échec] | Aucune |
| MC29-K-1 | information | **Accusé de K commité 20 s au plus après la lecture.** « lu à 02:18Z » ; `40d799d` à 02:18:20Z ; `check-overlaps` « (02:18:20Z) » sur ce commit, consigné dans `bf8c9a8` (02:27:20Z). Même schéma qu'en MC28-K-1 ; aucune heure postérieure au commit qui la porte | Aucune |
| MC29-R-1 | information | **Contrôle après poussée en 11 s, comme aux tours précédents (MC28-R-1).** « 02:32Z — check-overlaps après poussée sur la tête distante `171eddd` » dans `b04e743` (02:32:35Z) ; `171eddd` daté 02:32:24Z [V heures des commits] ; contrôle statique rapide [H] ; « À examiner par la revue (7) » = `ov-R.log` | Aucune |

## Mutations

Aucune : les cinq chantiers ne livrent que des lignes de fiche (aucun code, aucun test, aucun outil).

## Vérité du compte rendu

| Chantier | Heures (fiche) | Commit qui les porte | Conforme ? |
|---|---|---|---|
| M | reçu 02:19Z ; `verify` 02:19Z → 02:27Z ; `check-overlaps` 02:27Z | `88faf37` 02:28:03Z | **oui** : lecture dans la plage des déclencheurs (02:18Z à 02:20Z), après `6e3e7a9` (02:17:18Z) ; `verify` de 8 min, plausible |
| K | lu 02:18Z ; `check-overlaps` 02:18:20Z (sortie 2, 0 bloquant, « vérification incomplète ») ; `verify` 02:18:25Z → 02:27:13Z, exit 0 | `40d799d` 02:18:20Z (titre) ; `bf8c9a8` 02:27:20Z (vérifications) | **oui** ; MC29-K-1 ; `verify` de 8 min 48 s, plausible |
| P | lu 02:19Z (« déclencheur à 02:19:13Z ») ; `check` fini 02:23Z ; `test:e2e` fini 02:29Z ; `check-overlaps` 02:29Z | `21b7fe2` 02:29:10Z | **oui** ; `check` en 4 min, `test:e2e` en 6 min (R : e2e 6,7 min) : plausible [H] |
| R | reçu 02:20Z ; `verify` « 02:31Z » (e2e 6,7 min) ; `check-overlaps` après poussée 02:32Z | `1d9495c` 02:32:23Z (reçu, `verify`) ; `b04e743` 02:32:35Z (contrôle) | **oui** ; MC29-R-1 |
| L | lu 02:18:46Z ; `verify` (02:27Z), code 0 ; `check-overlaps` 02:27Z | `6704acb` 02:27:55Z | **oui** ; une seule heure pour le `verify` (fin, [H]) ; 8 min depuis la lecture : plausible |

**Nombres** [V cohérence] : M « 2 422 tests réussis, 34 ignorés ; e2e 96 », K « vitest 222 fichiers réussis, 1 ignoré ; 2422 tests réussis, 34 ignorés ; Playwright 96 réussis », P « 2 422 réussis, 34 ignorés ; 96 réussis, 1 ignoré », R « 2422 passed | 34 skipped (2456) ; e2e 96 passed » : égaux au `verify` de la coordination sur `6e3e7a9` (ligne 3) ; tous partent de `6e3e7a9`, qui contient le test ajouté par M (2 421 → 2 422 ; K : 221 → 222 fichiers [H : le fichier ajouté est `providers-keepalive.test.ts`]). L « 2 451 réussis, 5 ignorés ; e2e 96 » : même total 2 456, écart expliqué au tour MC27 (essais conditionnés à des outils de son poste, MC27-L-2) et +1 depuis son tour précédent (2 450). M « 8 fichiers … 9 fichiers et 154 tests » : reproduit (lignes 4, 5). R « À examiner par la revue (7) » = `ov-R.log` (ligne 6).

**Inexact** : rien relevé.

**Non vérifié [H]** : les `verify` des cinq chantiers ; les heures de lecture elles-mêmes (seule leur cohérence avec la plage des déclencheurs et les commits est vérifiée) ; la phrase de M sur les blocages de 5,05 s et 5,5 s (MC29-M-1).

## Verdict : levée (M, K, P, R, L)

**Raison.** M : MC28-M-1 et MC28-M-2 sont faits dans la fiche seule (aucun code ni test changé) ; la phrase sur le `GET` est corrigée conformément à la revue MC28, et le compte « 8 fichiers » est exact, l'ancien « 9 fichiers, 154 tests » étant expliqué et reproduit (avec `providers-loopback.test.ts` : 9 fichiers, 154 tests réussis). K, P, R, L : accusés et lignes de fiche seulement, fusion de `6e3e7a9` (et de `232cec8` pour R) sans réécriture, têtes contenues dans `d9e5211`. Heures dans la plage des déclencheurs (02:18Z à 02:20Z) et jamais postérieures aux commits qui les portent ; nombres exacts ou expliqués ; contrôle des chevauchements : 0 bloquant pour les cinq. Trois informations (MC29-M-1, MC29-K-1, MC29-R-1), sans heure postérieure. Aucune décision du propriétaire n'est prise ici.

## Suites données par la coordination (2026-10-01)

- **Intégrés** (`88faf37` M : fiche corrigée, MC28-M-1 et M-2 faits ; `bf8c9a8` K, `21b7fe2` P, `b04e743` R, `6704acb` L : accusés et fiches, « levée ») ; heures et nombres exacts.
- **Informations** : MC29-M-1, MC29-K-1, MC29-R-1 : notées, aucune relance.
