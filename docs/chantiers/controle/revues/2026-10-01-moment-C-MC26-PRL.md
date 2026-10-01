# Vérification ciblée de levée : chantiers P, R et L, relance MC25 (LIV-20261001-2225-P, -R, -L : accusés, aucune relance)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-10-01**, de 23:33Z à 23:36Z environ (`date -u`).

**Cadre de la vérification**
- Lecture seule sur le dépôt principal (`git log`, `git show`, `git diff`, `git merge-base --is-ancestor`). Worktree jetable `$SP/rv27-tous`, détaché sur l'assemblage d'essai `mc28-essai` **`21367ae`** ; retiré à la fin de la relecture.
- Aucun test ni parcours lancé pour ces trois chantiers : aucun fichier hors de leur fiche n'a changé (ligne 2). Les tests ciblés et parcours des autres parts de cette relecture (K, M, Q, S) ont tourné sur le même assemblage d'essai, qui contient P, R et L fusionnés (tests ciblés, guide et parcours à deux postes de Q verts : `rev-K.md`, `rev-M.md`, `rev-Q.md`, `rev-S.md`).

**Têtes vérifiées**
- **P : `5c9d568`** (22:32:40Z), un seul commit, parent direct `2ffbfbf` (avance rapide) ; `887bb45` ancêtre.
- **R : `9cd75d9`** (22:32:50Z) : `be8a9cc` (22:32:35Z, parent `2ffbfbf`), fusion `1b7a7a0` (22:32:41Z) de `6584967` (`LIVRAISONS.md` seul), puis `9cd75d9` ; `2de7235` ancêtre.
- **L : `99514f2`** (22:32:12Z), un seul commit, parent direct `2ffbfbf` ; `bdcd335` ancêtre.
- Aucun historique réécrit.

## Commandes et résultats exacts

| # | Commande | Où | Résultat |
|---|---|---|---|
| 1 | `git log --format='%h %p %cI %s'` des têtes ; `git merge-base --is-ancestor` (`887bb45`→`5c9d568`, `2de7235`→`9cd75d9`, `bdcd335`→`99514f2`) | dépôt (lecture) | voir « Têtes vérifiées » ; trois ancêtres confirmés |
| 2 | `git diff --stat 6584967...<tête>` ; `git diff --name-only 2ffbfbf <tête>` | dépôt (lecture) | **P** : `docs/chantiers/P-equipe.md` +5 ; **R** : `docs/chantiers/R-noyau.md` +3 (plus `LIVRAISONS.md` venu de la fusion de `6584967`) ; **L** : `docs/chantiers/L-formats.md` +4. **Rien d'autre** |
| 3 | `git show 5c9d568 be8a9cc 9cd75d9 99514f2 -- docs` | dépôt (lecture) | entrées citées dans « Vérité du compte rendu » |
| 4 | `git show 6584967` (`LIVRAISONS.md`) ; `grep '"verify"\|"check"\|"test:e2e"' package.json` | dépôt (lecture) | coordination : `verify` de `2ffbfbf` « 2393 tests réussis, 34 ignorés ; 95 e2e réussis, 1 ignoré » ; déclencheurs tirés « de 22:22Z à 22:24Z ». `verify` = `check` + `test:e2e` |
| 5 | `grep ignorés docs/chantiers/L-formats.md` ; revue MC25-L (« Nombres ») | lecture | L compte depuis plusieurs tours 5 ignorés : les 29 essais LibreOffice ignorés chez la coordination sont joués sur son poste |
| — | `npm run verify`, `check-overlaps`, tests | — | non lancés (consigne ; aucun code changé) |

## Points de la relance

| Chantier | Point | État | Preuve |
|---|---|---|---|
| P | Accusé seul, fusion de l'assemblage, disponible | **fait** | [V lignes 1, 2] avance rapide sur `2ffbfbf` ; fiche +5 lignes : accusé, vérification, `check-overlaps`, « Disponible » ; aucun autre fichier |
| R | Accusé seul, fusion de l'assemblage, disponible | **fait** | [V lignes 1, 2] avance rapide sur `2ffbfbf`, puis fusion de `6584967` ; fiche +3 lignes ; aucun autre fichier |
| L | Accusé seul, fusion de l'assemblage, disponible ; MC25-L-1 repris par la coordination | **fait** | [V lignes 1, 2] avance rapide sur `2ffbfbf` ; fiche +4 lignes (« MC25-L-1 repris par la coordination ; aucune relance ») ; aucun autre fichier |
| Tous | Commun : `verify` et `check-overlaps` consignés avec l'heure, accusé réduit, redirections, pas de réécriture | **fait** | [V] heures et nombres ci-dessous ; redirections dites (P : `HOME`, `XDG_*`, `TMPDIR`, `npm_config_cache` ; R : `HOME`, `XDG`, `npm_config_cache`, `TMPDIR` `/tmp/claude-0/rt` créé puis retiré ; L : `HOME`/`XDG_*`/`npm_config_cache`, `TMPDIR` court privé) [H : non vérifiable ici] |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| MC26-R-1 | information (chronologie) [H] | « `check-overlaps` après poussée » sur `1b7a7a0` (fusion commitée à 22:32:41Z), consigné dans `9cd75d9` commité à **22:32:50Z** : poussée, contrôle, écriture et commit en 9 secondes. Possible pour un enchaînement scripté ; non vérifiable ici. Le `verify` de R (« 22:24Z » reçu → « 22:32Z » vérifié, e2e « 5.1m ») tient en 8 minutes environ, contre 9 pour la coordination : serré mais plausible | Aucune |
| MC26-P-1 | information (chronologie) [H] | Fusion « 22:23Z » ; `npm run check` « terminé à 22:27Z » (4 minutes) ; `npm run test:e2e` « terminé à 22:32Z » (5 minutes) ; commit 22:32:40Z. Cohérent avec la durée du `verify` de la coordination (22:12Z → 22:21Z) | Aucune |
| MC26-L-1 | information (chronologie) [H] | Reçu « 22:22Z », `verify` « 22:32Z », `check-overlaps` « 22:32Z », commit **22:32:12Z** : le `verify`, le contrôle et le commit tiennent entre 22:22Z et 22:32:12Z, soit au plus 10 minutes avec les 29 essais LibreOffice en plus. Serré mais plausible | Aucune |

## Mutations

Sans objet : aucun code, test ni outil changé par P, R ou L dans ce tour (ligne 2).

## Vérité du compte rendu

**P** (`docs/chantiers/P-equipe.md`, entrée « 2026-10-01T22:32Z »)
- **Heures [V]** : « déclencheur à 22:23:23Z » dans la plage de la coordination (22:22Z à 22:24Z) ; fusion 22:23Z ; `check` 22:27Z ; `test:e2e` et `check-overlaps` 22:32Z ; commit 22:32:40Z : aucune heure postérieure au commit.
- **Nombres [V]** : « 2 393 tests réussis, 34 ignorés » ; « 95 réussis, 1 ignoré » : égaux au `verify` de la coordination sur `2ffbfbf` (ligne 4). P n'ajoute aucun test. « `npm run check` » puis « `npm run test:e2e` » : ensemble, c'est exactement `npm run verify` (`package.json`).
- « Aucun changement de code » : vrai (ligne 2).

**R** (`docs/chantiers/R-noyau.md`, entrées « 22:24Z » et « 22:32Z » ×2)
- **Heures [V]** : reçu 22:24Z (plage 22:22Z à 22:24Z) ; vérifié 22:32Z, commit `be8a9cc` 22:32:35Z ; contrôle après poussée 22:32Z, commit 22:32:50Z : aucune heure postérieure à son commit.
- **Nombres [V]** : « Tests 2393 passed | 34 skipped (2427) ; e2e 95 passed » : égaux à la coordination (2 393 + 34 = 2 427).
- « tête distante `1b7a7a0` (fusion de la coordination `6584967`, `LIVRAISONS.md` seul) » : exact ; « Bloquants nouveaux (0) … À examiner (7) » : non rejoué [H] (0 bloquant selon la coordination).

**L** (`docs/chantiers/L-formats.md`, entrée « 2026-10-01T22:32Z »)
- **Heures [V]** : reçu 22:22Z (plage de la coordination) ; `verify` et `check-overlaps` 22:32Z ; commit 22:32:12Z : aucune heure postérieure au commit.
- **Nombres [V]** : « 2 422 tests réussis, 5 ignorés ; e2e 95 réussis » : 2 422 + 5 = **2 427** = 2 393 + 34 de la coordination ; les 29 ignorés de plus chez la coordination sont les essais LibreOffice joués sur le poste de L (même écart à chaque tour : 2 392, 2 399, 2 402 réussis avec 5 ignorés, ligne 5). L n'ajoute aucun test.
- « MC25-L-1 repris par la coordination ; aucune relance » : conforme aux suites de la revue MC25-L.

**Non vérifié [H]** : les `verify` et `check-overlaps` des trois chantiers (consigne) ; les redirections et le retrait des dossiers temporaires sur leurs postes.

## Verdict : levée

**P, R et L : levée.** Aucun n'avait de relance. Chacun a fusionné l'assemblage `2ffbfbf` en avance rapide (R aussi `6584967`, `LIVRAISONS.md` seul) et consigné dans sa seule fiche l'accusé, la vérification et le contrôle des chevauchements, **sans aucun autre changement**. Les heures sont compatibles avec les commits (aucune postérieure) et avec la plage des déclencheurs ; les nombres égalent ceux de la coordination (2 393 réussis et 34 ignorés ; 95 e2e ; pour L, même total 2 427 avec les essais LibreOffice joués). Aucun bloquant, aucune réserve. Informations de chronologie : MC26-P-1, MC26-R-1, MC26-L-1. Aucune décision du propriétaire n'est prise ici.

## Suites données par la coordination (2026-10-01)

- **Intégrés** (`5c9d568` P, `9cd75d9` R, `99514f2` L, « levée ») : accusés et fiches seulement ; heures et nombres exacts.
- **Informations** : MC26-P-1, MC26-R-1, MC26-L-1 (chronologie) : notées, aucune relance.
- **Pour R** : MC18-R-3 fait par la coordination (`e0495ff`, `b094591` : libellé de `reset_from_point` au Journal et dans l'historique du projet, celui de la fiche K-15).
- **Pour L** : MC25-L-1 fait par la coordination (`42c122b` : `scripts/check-package.mjs` inspecte le paquet réellement construit après `dist:win` et `dist:linux` ; LM20 et LM21 refusés en essai réel).
