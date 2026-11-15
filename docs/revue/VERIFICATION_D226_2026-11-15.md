# Vérification de D-226 — correctifs de la recette Windows unique (2026-11-15)

Arbre vérifié : `integ-g48` sur `949d7f71` avec les correctifs de D-226 non encore versés (paquet, `projectfile/read.ts`, aides et parcours e2e, essais unitaires et d'intégration, workflow, documentation), **sonde temporaire retirée** (`src/main/main.ts` identique à `949d7f71`, `dist` reconstruit), aucun reste `POS_SONDE`. Linux, conteneur du Cloud, Electron sous Xvfb ; composants OneNote et SheetJS présents (`build/`), LibreOffice présent. Commandes (script de tranches d'ORCH) : `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`, `npx vitest run --shard=i/10` (i = 1 à 10), `node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` en 12 tranches. Passage lancé le 2026-11-15 à 02:05.

## Contrôles statiques

- typecheck : 0 erreur ; frontières : conformes ; chevauchements : 0 bloquant (contrôle statique).

## vitest (10 tranches)

| Tranche | Résultat |
|---|---|
| 1 | 1544 passed ; 1 skipped (1545) |
| 2 | 1455 passed ; 1 skipped (1456) |
| 3 | 1948 passed ; 15 skipped (1963) |
| 4 | 1586 passed ; 1 skipped (1587) |
| 5 | 1563 passed ; 1 expected fail (1564) |
| 6 | 1 failed ; 1502 passed ; 29 skipped (1532) |
| 7 | 1544 passed ; 1 skipped (1545) |
| 8 | 1655 passed ; 3 skipped (1658) |
| 9 | 1579 passed ; 1 skipped (1580) |
| 10 | 1469 passed ; 21 skipped (1490) |

Total : **15 845 réussis, 1 échec, 73 ignorés, 1 échec attendu** (g48 : 15 826 réussis ; + 19 essais de D-226 : 6 dans `paquet-sans-dependance-execution`, 13 dans `f1a-lecture-lien-windows`). Le seul échec, inchangé depuis g48 : `tests/unit/formats-matrix.test.ts`, case `formats:odb:import` (preuve ODB, Debian 13 seulement ; Q10 au propriétaire).

## e2e (12 tranches)

| Tranche | Résultat |
|---|---|
| 1 | 56 passed |
| 2 | 3 skipped, 52 passed |
| 3 | 45 passed |
| 4 | 1 skipped, 76 passed |
| 5 | 3 skipped, 69 passed |
| 6 | 1 skipped, 59 passed |
| 7 | 37 passed |
| 8 | 1 skipped, 64 passed |
| 9 | 58 passed |
| 10 | 1 failed, 44 passed |
| 11 | 50 passed |
| 12 | 48 passed |

Total : **658 réussis, 1 échec, 9 ignorés** (668 essais : le garde du fond de fenêtre de `w4-3-fenetres`, ajouté après le passage de g48, compte en plus). L'échec : `tests/e2e/w3-4-a2-restauration-refus.spec.ts:21` (« Vérifier la sauvegarde » resté désactivé 30 s après le choix du fichier) — essai déjà vu instable par W4-3 et W4-7 (D-224), **rejoué seul 3 fois : 3 réussis** ; cause non établie, fichier non touché par D-226. Les 9 ignorés (même nombre qu'à g48, liste non comparée) : bac à sable non root `fin-b2-extension-isolee` ×2 et `extensions-host`, `imports-odb` ×2, `vault` empaqueté DPAPI, `c2-moteur-reel` sans voix, `b1-visionneuse` à lancer avec sa variable, demande `w3-5` 526.

## Passages sous des conditions proches de Windows (avant le passage complet)

Sous Linux, avec une **sonde temporaire jamais versée** dans `src/main/main.ts` qui rend le coffre du système « utilisable » comme DPAPI, et `POS_E2E_WINDOW=1008x663` pour la taille de page de l'ouvrier :

| Passage | Conditions | Résultat |
|---|---|---|
| B | 68 parcours touchés, Linux ordinaire | 172 réussis |
| A | suite e2e complète, sonde | 654 réussis, 4 échecs (corrigés, ou instables verts au rejeu : `d1a:358`, `f1b:88`) |
| C | suite e2e complète, sonde + 1008×663 | 651 réussis, 1 échec (`w3-5:301`, course corrigée, rejouée 3 fois verte) |

`tests/e2e/t6-*` : 18/18 à 1008×663 et à la taille ordinaire après la réécriture de `dragColumn`.

## Limites

- **Rien n'a été rejoué sous Windows** : la demande `.github/recette-windows.demande.json` n'est pas modifiée ; une seconde recette (facturable) attend l'accord du propriétaire (`docs/DECISIONS_OUVERTES_PROPRIETAIRE.md`, section D-226).
- La sonde imite le coffre utilisable, pas DPAPI lui-même ; la taille 1008×663 imite la page de l'ouvrier, pas son échelle d'affichage.
- L'installateur n'a été construit que sous Linux (racine d'`app.asar` = `dist`, `package.json`) ; l'installateur Windows n'a jamais été produit.
- Le risque résiduel de `read.ts` sans `O_NOFOLLOW` (fichier jumeau même taille et même date, entre `lstat` et `open`) est écrit et soumis au propriétaire.
- Les composants facultatifs absents de l'ouvrier (LibreOffice, ONE wasm) laissent leurs essais non joués sous Windows.
- `actionlint` n'a pas été exécuté sur le workflow (exécution refusée par le classeur de sécurité, non contournée) : lecture YAML et relecture seulement.

Rien n'a été vu par une personne.
