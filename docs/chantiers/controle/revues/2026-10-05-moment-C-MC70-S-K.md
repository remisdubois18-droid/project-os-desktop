# Moment C MC70 : S (guide, MC69-S-1) et accusé de K (LIV-20261005-1230-K)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.
- Date : 2026-10-05, de 12:50Z à 12:54Z environ.
- Arbre de fusion à blanc : `9c10d38` (assemblage `7e982e0` et fusion de K `cfa8a62` et S `b7c09af`). Contrôles de la coordination avant relecture : `check-overlaps --chantier S` et `--chantier K` : sortie 0, 0 bloquant nouveau, 0 bloquant connu ; `node docs/guide/verifier-guide.mjs` dans l'arbre : « 42 états identiques à STATUS.md ; 31 citations retrouvées ; 16 extraits du produit retrouvés ; référence a5b43a0 ».
- Autres branches : O, P, M, R, L, Q, N, G inchangées depuis MC69 ; U inchangé (`3019e60`, non intégré, relancé par LIV-20261005-1230-U) ; `claude/recette-windows` inchangée (`0fc58b7`).

VERDICT S : **levée** ; VERDICT K (accusé) : **levée**

Aucun constat bloquant et aucune réserve. Il reste trois points d'information sur S, sans erreur de fond. K : aucun constat.

| Id | Gravité | Fichier:ligne | Constat | Preuve | Action proposée |
|---|---|---|---|---|---|
| MC70-S-1 | information | `docs/guide/README.md:24` ; `docs/STATUS.md:43` | La nouvelle phrase hors citation remplace « Word et Excel, le micro physique et la transcription restent à vérifier par le propriétaire » par « Word, Excel, le micro réel et les dialogues natifs restent… ». La transcription sort ainsi de la liste. Or la ligne UC-01 de `STATUS.md` garde les deux listes : « … dialogues natifs restent au propriétaire (recette humaine non faite) ; Word et Excel, micro physique et mesure de la transcription restent au propriétaire ». Le risque est faible : le chapitre 9 dit la transcription « Simulé seulement » ou « Conçu, non disponible ». | `git diff 7e982e0...b7c09af -- docs/guide/README.md` ; ligne UC-01 de `STATUS.md` | Facultatif : ajouter « et la mesure de la transcription » au prochain passage. |
| MC70-S-2 | information | `docs/guide/verifier-guide.mjs:156` ; `docs/guide/README.md:24` | `verifier-guide.mjs` ne contrôle que les citations des chapitres `NN-*.md`. Les deux citations de `STATUS.md` dans `README.md` ne sont donc pas vérifiées par l'outil : le compte reste à 31 alors qu'une citation a été ajoutée. Je les ai contrôlées à la main, apostrophes et blancs normalisés comme le fait l'outil : les deux sont exactes et se trouvent dans la ligne UC-01. | Filtre `/^\d\d-.*\.md$/` ; mon contrôle par script : « in UC-01: true » pour `54f961c` et pour `755e5bf3` | Facultatif : étendre le contrôle des citations à `README.md`. |
| MC70-S-3 | information | `docs/guide/01-installer-demarrer.md:7` ; `docs/guide/README.md:24` | Le chapitre 1 renvoie au sommaire pour les recettes « faites le 2026-10-04 et le 2026-10-05 ». Or le sommaire ne donne que la date du 2026-10-05. La première recette n'y est datée que par « assemblage du moment C MC42 ». Ce manque existait déjà avant ce lot. | `grep -o "2026-10-0[45]" docs/guide/README.md` ne trouve que 2026-10-05 | Facultatif : écrire « le 2026-10-04 » devant la première citation du sommaire. |

## Ce qui passe [V]

- **S** :
  - **Citations.** Le guide cite deux passages de la ligne UC-01 de `STATUS.md`. Les deux sont identiques mot pour mot à la ligne 43 de l'arbre, sauf l'apostrophe typographique : « recette complète par un agent sur `54f961c` … 1 ignoré » et « seconde recette par un agent sur `755e5bf3` (0.8.0) : parcours Electron 97 réussis, 1 ignoré (sources, paquet et application installée), installation silencieuse réussie ». La citation de la fiche S est exacte elle aussi.
  - **Ligne UC-01.** Elle est la même à `a5b43a0` et à `7e982e0`. L'état d'UC-01 reste « intégré ».
  - **« Recettes complètes ».** Le mot est fondé : `docs/qualite/recette-windows-2026-10-05-suites.md` qualifie `733be7a` de « recette complète ».
  - **Prudence gardée.** « Windows non vérifié » reste dans la ligne du chapitre 1, dans son titre et dans le sommaire. Restent aussi : « recette humaine non faite » (`README.md:24`), « pas encore faite » (chapitre 1, ligne 26), « rien n'est validé par lui » et « rapports non rejoués par la coordination ».
  - **Outil de contrôle.** `node docs/guide/verifier-guide.mjs` sort en code 0 : « 42 états identiques à STATUS.md ; 31 citations retrouvées ; 16 extraits du produit retrouvés ; référence a5b43a0 ». La référence `a5b43a0` est la même dans les 14 chapitres, dans `README.md` et aux 3 endroits d'`etats.md`.
  - **Fichiers touchés.** Le commit `b7c09af` touche 17 fichiers : 16 sous `docs/guide/` et `docs/chantiers/S-guide.md`. Aucune image n'est touchée.
  - **« Objectif ».** Il est inchangé (chapitre 1, ligne 62), ce qui respecte MC69-S-2.
  - **Données réelles.** Aucun nom de compte Windows, aucune règle propre à une organisation, aucune donnée réelle n'apparaît dans les lignes ajoutées.
  - **Fiche S (ligne 651).** Le compte rendu est exact. `f7ffa9f` est bien un ancêtre de `a5b43a0`. La livraison a été tirée à 12:27:38Z, et la fiche dit « reçu à 12:27Z ». Le commit date de 12:40:16Z, et la fiche dit 12:40Z. La sortie de l'outil citée est identique à la mienne. Les nombres du verify (2762 tests, 36 ignorés, 97 e2e) sont ceux de la coordination sur la même base, et une durée de 11 minutes est plausible. Je n'ai pas relancé `npm run verify` ni `check-overlaps`.
- **K** :
  - **Fichier touché.** Le commit `cfa8a62` touche une seule chose : 2 lignes ajoutées à `docs/chantiers/K-collaboration.md` (ligne 10650), au format des accusés précédents.
  - **Conformité à la livraison.** L'accusé suit `LIVRAISONS.md` et la revue MC69 de U : MC69-K-2 à K-5 et K-7 pour la prochaine version de l'étude ou le moment A ; UA-1, UA-2, UA-3, UA-5, UA-8 et K-6 au lot L0, au moment A ; Q-21 au propriétaire ; aucun lot avant le moment A.
  - **Heures.** Elles sont plausibles : tir à 12:27:40Z, lecture à 12:28Z, `check-overlaps` à 12:28:59Z, commit à 12:29:20Z.
- **Fusion** : `9c10d38` est une fusion à trois parents (`7e982e0`, `cfa8a62`, `b7c09af`). `git diff 7e982e0 9c10d38 --stat` ne liste que 18 fichiers : les 17 de S et la fiche K. Ce diff est identique à la somme des diffs de K et de S depuis `a5b43a0`, lignes `index` exclues. Les changements de `7e982e0` (`STATUS.md` et `LIVRAISONS.md`) sont gardés : l'assemblage n'est pas réécrit. `--remerge-diff` ne s'applique pas à ce type de fusion, d'où cette comparaison.

## Suites données par la coordination

- **Intégration** : K (`cfa8a62`) et S (`b7c09af`) fusionnés dans l'assemblage (`5a95690`, `78365dc`), après `npm run verify` sur l'assemblage réel (résultat consigné dans `LIVRAISONS.md`, entrée MC70).
- **MC70-S-1 à S-3** (facultatifs) : choix réversible de la coordination (R-42) : **pas de livraison immédiate** à S, pour ne pas lui imposer un cycle pour trois points d'information ; ils partent avec la prochaine livraison à S (liste des écrans et textes changés par le lot U1 de U, MC69-S-2). MC70-S-2 concerne l'outil `docs/guide/verifier-guide.mjs`, fichier de S.
- **K** : accusé conforme, rien à livrer.
