# Vérification de D-227 intégrée (D-228, 2026-11-15)

Arbre vérifié : `integ-g48` sur `ffdfc9c2` (au-dessus de `c30e6044`) — liste du dossier partagé sûre sans `O_NOFOLLOW` (`D227-LISTE-SURE`) et flux de recette Windows avec LibreOffice, composant OneNote et répartition de la suite unitaire (`D227-RECETTE-COMPOSANTS`). Linux, conteneur du Cloud, Electron sous Xvfb ; composants OneNote et SheetJS présents (`build/`), LibreOffice présent. Commandes (script de tranches d’ORCH) : `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`, `npx vitest run --shard=i/10` (i = 1 à 10), `node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` en 12 tranches. Passage lancé le 2026-11-15 vers 06:35 sur l’arbre de travail versé ensuite tel quel dans `ffdfc9c2` (06:39), fini à 08:12.

## Contrôles statiques

- typecheck : 0 erreur ; frontières : conformes ; chevauchements : 0 bloquant (contrôle statique).

## vitest (10 tranches)

| Tranche | Résultat |
|---|---|
| 1 | 1544 passed ; 1 skipped (1545) |
| 2 | 1444 passed ; 4 skipped (1448) |
| 3 | 1976 passed ; 15 skipped (1991) |
| 4 | 1 failed ; 1593 passed ; 1 skipped (1595) |
| 5 | 1599 passed ; 1 expected fail (1600) |
| 6 | 1 failed ; 1502 passed ; 29 skipped (1532) |
| 7 | 1544 passed ; 1 skipped (1545) |
| 8 | 1655 passed ; 3 skipped (1658) |
| 9 | 1579 passed ; 1 skipped (1580) |
| 10 | 1469 passed ; 21 skipped (1490) |

Total : **15 905 réussis, 2 échecs, 76 ignorés, 1 échec attendu** (D-226 : 15 845 réussis, 73 ignorés ; + 61 essais de D-227 : 17 dans `f2-liste-lien-windows`, dont 3 notes de saut sous Linux, et 44 dans `recette-windows-flux` ; la répartition entre tranches a changé avec le nombre de fichiers).

Les deux échecs :

- `tests/unit/formats-matrix.test.ts`, case `formats:odb:import` : preuve ODB, Debian 13 seulement, **inchangé depuis g48** (Q10 au propriétaire).
- `tests/integration/doc-versions-poste-restaure.test.ts:53` (« sauvegarde postérieure au geste… ») : coupé par son plafond de 20 s sous la charge des tranches parallèles ; **rejoué seul 3 fois : 5 réussis à chaque fois, environ 11 s** ; fichier non touché par D-227.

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
| 10 | 45 passed |
| 11 | 50 passed |
| 12 | 48 passed |

Total : **659 réussis, 0 échec, 9 ignorés** (668 essais). Les 9 ignorés, listés cette fois : bac à sable non root `fin-b2-extension-isolee` ×2 et `extensions-host` ; `imports-odb` ×2 ; `vault` empaqueté DPAPI ; `c2-moteur-reel` sans voix ; `b1-visionneuse` à lancer avec `B1_SANS_LIBREOFFICE=1` ; demande `w3-5` 526.

## Essais propres à D-227 (dans les tranches et avant intégration)

- `f2-liste-lien-windows` : rouge contre l’ancienne lecture (10 échecs ; l’en-tête de la cible « Piratage » apparaissait dans la liste) ; mutations rejouées par le relecteur des essais et par la contre-vérification : relevé `lstat` remplacé par `stat` (8 échecs), recoupement retiré (6), fermeture du descripteur retirée sur un écart (1, compte des descripteurs).
- `recette-windows-flux` : filtre de la demande extrait du YAML et exécuté par `bash` et `jq` sur des demandes d’essai (autorisées, refusées, parts invalides) ; composant OneNote reconstruit par les commandes de la tâche Ubuntu et comparé (manifeste `dd5c7078…1386`, module `90341eb0…81ba`, 152 fichiers, identiques à `build/one/win32-x64`).

## Limites

- **Rien n’a été rejoué sous Windows** ni sur GitHub : la demande `.github/recette-windows.demande.json` n’est pas modifiée ; la seconde recette (facturable) attend le choix « ciblée » ou « complète » du propriétaire.
- Le flux de recette n’a jamais tourné : l’adresse de l’MSI de LibreOffice, la signature, les propriétés et la durée d’installation sous Windows ne sont pas vérifiées ; seul le nom du signataire est contraint (CHAINE-2, à fermer en épinglant l’empreinte après la première exécution revue).
- La liste sûre est vérifiée sous Linux, avec Windows simulé (`noFollow` à 0) ; le risque du fichier jumeau de même taille et de même date reste (ratifié, D-227 point 1) ; le dossier réservé remplacé par une jonction après son contrôle n’est pas couvert (SEC-1, préexistant, au propriétaire).
- `actionlint` n’a pas été exécuté par ORCH (exécution refusée par le classeur de sécurité, non contournée) ; un relecteur dit l’avoir passé dans son arbre (0 constat, non rejoué par ORCH).

Rien n’a été vu par une personne.
