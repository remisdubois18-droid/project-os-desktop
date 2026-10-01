# Revue des correctifs de la coordination : MC20-COORD-CSV-2 (1e49d57) et MC25-L-1 (42c122b)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-10-01**, de 23:22Z à 23:36Z environ (`date -u`). Complément demandé en cours de revue : `9103970` (MC18-COORD-4), section à part plus bas, verdict séparé.

Lecture seule sur le dépôt principal : seules commandes `git worktree add`, `git show`, `git log`, `git grep`, `git merge-tree --write-tree` (calcul en mémoire, aucune référence créée), puis `git worktree remove --force` et `prune`. Aucun commit, aucune poussée.

- Worktree jetable `$SP/rv27-paquet`, détaché sur **`42c122b`** (parents `1e49d57`, `445c327`, `6584967`), puis sur **`9103970`** (branche locale `coord-mc26-onglet`, parent `e0495ff`, lui-même sur `42c122b`) pour la section complémentaire ; `node_modules` lié à `$SP/wt-ec25/node_modules` (qui renvoie lui-même au `node_modules` du dépôt principal : vitest y crée et retire ses fichiers passagers `node_modules/.vite-temp`, seule date changée constatée ; rien d'autre de modifié, `find -newer`). Worktree retiré à la fin.
- `HOME`, `XDG_*`, `TMPDIR` redirigés sous `$SP/gen/mc28/P/` et `$SP/gen/mc28/tmp`, `npm_config_cache` sous `$SP/gen/mc28/npm-cache`, `electron_config_cache` et `ELECTRON_CACHE` sous `$SP/gen/mc28/P/cache/electron` (copie de l'archive d'Electron 44.4.5 déjà présente dans `/root/.cache/electron`, lue seulement). Aucun parcours Electron lancé (constructions seulement). `445c327` et `e0495ff` non relus (autres relecteurs).
- Journaux, scripts d'essai et mesures : `$SP/gen/mc28/P/`. Copies des essais : `$SP/gen/mc28/essais-COORD-paquet-csv.test.ts.txt`, `$SP/gen/mc28/essais-COORD-paquet-asar.mjs.txt`.

## Commandes et résultats exacts

| # | Commande ou parcours | Où | Résultat |
|---|---|---|---|
| 1 | `npx vitest run --no-cache tests/unit/check-package.test.ts tests/unit/csv-fin-vide.test.ts tests/unit/formats-tiers*.test.ts` | `42c122b` | **sortie 0**, 3 fichiers, **19 réussis sur 19**, 1,07 s (`P/vitest.log`, `P/vitest-v.log`) |
| 2 | `npm run -s typecheck` (code de sortie lu directement) | `42c122b` | **sortie 0**, 6,5 s (`P/typecheck.log`) |
| 3 | `df -h /` avant chaque construction | — | 14 à 15 Go libres à chaque fois |
| 4 | `npm run dist:linux` | `42c122b` | **sortie 0**, 11,2 s ; dernière ligne : « Paquet release/linux-unpacked : aucun fichier d’essai, racine de app.asar conforme (431 empreintes de tests/ comparées). » (`P/dist-linux.log`) |
| 5 | `node scripts/check-package.mjs release/linux-unpacked` seul, 3 fois (290 Mo, 72 fichiers, 0 lien) | `42c122b` | sortie 0 ; **0,52 / 0,52 / 0,53 s** |
| 6 | `node P/recoupe.mjs` : `listAsar`/`readAsarHeader` contre `@electron/asar` 3.4.1 (`listPackage`, `statFile`, `extractFile`, `getRawHeader`) sur le vrai `app.asar` | paquet de la ligne 4 | **9 fichiers identiques** (chemin, taille, empreinte du contenu), racine `dist`, `package.json` ; en-tête JSON égal ; début des données 2 448 = 8 + 2 440 (`headerSize` de `@electron/asar`) |
| 7 | **LM20** : marqueur aléatoire de 4 Kio posé dans `release/linux-unpacked/resources/`, puis `npx electron-builder --linux dir --publish never -c.extraFiles=tests/fixtures/formats/tiers` puis `node scripts/check-package.mjs release/linux-unpacked` | `42c122b` | construction sortie 0 ; marqueur **effacé** par electron-builder (dossier refait) ; contrôle **sortie 1**, 6 constats (`.gitattributes`, `COPYING.MPL`, `PROVENANCE.md`, trois `.vsd`) (`P/lm20-*.log`) |
| 8 | `-c.asar=false` puis contrôle | `42c122b` | construction 0 ; contrôle **sortie 1** « resources/app.asar absent (paquet incomplet ou asar désactivé) » |
| 9 | `-c.extraResources=tests/fixtures/formats/tiers` puis contrôle | `42c122b` | construction 0 ; contrôle **sortie 1** (`resources/tests/fixtures/formats/tiers/…`) |
| 10 | construction propre, puis `-c.directories.output=release-autre -c.extraFiles=tests/fixtures/formats/tiers`, puis contrôle de `release/linux-unpacked` (périmé), sans argument, et de `release-autre/linux-unpacked` | `42c122b` | contrôle de `release/linux-unpacked` : **sortie 0** ; sans argument : **sortie 0** (seul `release/*-unpacked` lu) ; `release-autre/linux-unpacked` : sortie 1 (MC26-COORD-P-3) |
| 11 | `npm run dist:linux -- -c.extraFiles=tests/fixtures/formats/tiers` | `42c122b` | **sortie 1** ; npm ajoute l'option **au contrôle**, pas à electron-builder : « Paquet -c.extraFiles=… refusé : … resources/app.asar absent » ; `release/linux-unpacked` construit sans `tests/` (MC26-COORD-P-7) |
| 12 | **LM21 réel** : crochet `afterPack` (fichier non suivi `zz-hook.cjs`) copiant un `.vsd` tiers dans `resources/doc/`, `npx electron-builder … -c.afterPack=./zz-hook.cjs`, puis contrôle | `42c122b` | construction 0 ; contrôle **sortie 1** « resources/doc/exemple.vsd a le contenu de tests/fixtures/formats/tiers/libvisio/Visio6TextFieldsWithUnits.vsd » |
| 13 | `node P/essais-asar.mjs` + `essais-asar2.mjs` : archives écrites par `@electron/asar` (`createPackageWithOptions`, `unpack`, `unpackDir`, lien interne), dossiers dépaquetés construits à la main (R1 à R5b, V1 à V8) | `$SP/gen/mc28/P/ess` (supprimé) | tableau « Points vérifiés », B1 et B2 (`P/essais-asar.log`, `P/essais-asar.json`) |
| 14 | `node P/faux-refus.mjs` : empreintes de `tests/` (≥ 64 octets) comparées aux 9 665 fichiers de `node_modules`, à `src/`, `docs/`, `scripts/`, `deploy/` | `42c122b` | **0 fichier identique** (184 ms) |
| 15 | `python3 P/mut-pkg.py` : 5 mutations de `scripts/check-package.mjs`, détecteur `tests/unit/check-package.test.ts` ; `git checkout --` et `git diff --quiet` après chacune | `42c122b` | témoin 7 réussis ; **3 détectées sur 5** (`P/mut-pkg.log`) |
| 16 | Essai `zz-rv27-csv-stats` (non versionné) : même tirage que le test, compte des textes distincts | `42c122b` | virgule : **726** textes distincts sur 20 000 ; tabulation : **1 088** ; `node P/cycle.mjs` : cycle du générateur calculé en flottants **10 466** valeurs (au lieu de 2^31 : produit `seed × 1103515245` au-delà de 2^53) ; ancien test `;` : 1 040 textes distincts |
| 17 | Essais `zz-rv27-csv-essais` (non versionnés) : E1 `""\t""`, `"" \t"x"`, `" "\t"` avec la virgule ; E2 même tirage avec générateur exact (`BigInt`), trois séparateurs | `42c122b` | **2 réussis** ; E2 : 18 532 / 18 491 / 18 433 textes distincts, 11 713 / 11 837 / 11 567 coupes, 1 996 / 1 407 / 1 882 fins vides, **0 écart** (`P/essais-csv.log`) |
| 18 | `python3 P/mut-csv.py` : 3 mutations de `blankRest`, détecteurs `csv-fin-vide.test.ts` et `csv.test.ts` | `42c122b` | témoin 15 réussis ; **2 détectées sur 3** ; MA2 non détectée par les tests, **détectée par E1 et E2** (`P/mut-csv.log`, `P/essais-csv-MA2.log`) |
| 19 | `git status --short` après chaque essai, puis à la fin ; `rm -rf release release-autre dist` | `rv27-paquet` | vide (hors mes fichiers non suivis, retirés) |
| 20 | `npm run -s typecheck` | `9103970` | **sortie 0** (`P/typecheck-9103970.log`) |
| 21 | `npx vitest run --no-cache tests/unit/import-nombres.test.ts` + les 27 fichiers `tests/{unit,integration}/{imports,csv,xlsx,connectors,formats-pieces}*.test.ts` | `9103970` | **sortie 0**, 28 fichiers, **358 réussis sur 358**, 28,9 s (`P/vitest-9103970.log`) |
| 22 | `git merge-tree --write-tree mc28-essai 9103970` | dépôt principal (calcul en mémoire) | sortie 0, sans conflit |
| 23 | `python3 P/mut-nombres.py` : 2 mutations, détecteurs `import-nombres`, `imports`, `csv-tableau-borne`, `xlsx-sheet`, `connectors-guards` | `9103970` | témoin 53 réussis ; **1 détectée sur 2** (MF2 équivalente sur ce moteur) (`P/mut-nombres.log`) |
| — | `npm run verify`, `check-overlaps`, e2e, `dist:win` | — | Non lancés (consigne ; `dist:win` demande Wine : lu seulement) |

## Points vérifiés

### A. `1e49d57` (MC20-COORD-CSV-2, tests seulement)

| Point | État | Preuve |
|---|---|---|
| Diff limité aux tests | **vérifié** | [V] `git show 1e49d57 --stat` : `tests/unit/csv-fin-vide.test.ts` seul, +53 lignes, aucune ligne existante changée |
| Cas ciblés justes (virgule, tabulation) | **vérifié** | [V] Pour `,` et `\t` : `${d}${d}`, ` ${d} ${d}\r\n`, `""${d}" "`, guillemets avec CRLF interne, U+00A0 + U+2003, `" "${d}　` donnent `truncated` et `blankTail` ; tous verts (commande 1). Blancs Unicode bien présents : U+00A0, U+2003, U+3000 (lecture des octets) |
| « Autre séparateur visible = valeur » juste et utile | **vérifié** | [V] Virgule : `;` ; tabulation : `;` et `,` ; fins `${o}\n`, ` ${o} \n`, `${d}${o}${d}\n` : `blankTail` absent, et le test vérifie lui-même par la lecture complète que la fin n'est pas blanche (prémisse contrôlée). Détecte MA1 et MA3 |
| Mutation « séparateur figé à `;` dans `blankRest` » | **détectée** | [V] MA1 : **6 tests en échec**, tous dans le nouveau bloc (les 3 cas × 2 séparateurs), aucun dans l'ancien (qui n'emploie que `;`) : le nouveau bloc comble exactement le trou noté par MC20-COORD-CSV-2 |
| Tabulation hors séparateur = blanc, cohérent avec la lecture complète | **vérifié** | [V raisonnement] `parseCsv` met la tabulation non séparatrice dans la cellule ; `isBlankRecord` teste `c.trim() === ''`, et `trim` retire la tabulation ; `blankRest` la teste par `BLANK_CHAR = /\s/`, qui la contient. Même règle après un champ fermé : `""\t""` est une valeur pour les deux (la tabulation ne remet pas `closed`/`wasQuoted` à zéro) [V E1]. Le commentaire du test (`csv-fin-vide.test.ts:77`) le dit |
| Tirage au hasard « 20 000 textes par séparateur » | **fait en partie** | [V] Prise des bits de poids fort (`Math.floor(seed / 65536)`), comme le proposait la revue. Mais le générateur est calculé en flottants : `seed * 1103515245` dépasse 2^53, le cycle tombe à **10 466** valeurs ; les 20 000 tirages ne donnent que **726** (virgule) et **1 088** (tabulation) textes distincts (commande 16). Conséquence : MA2 non détectée, alors qu'un générateur exact la détecte (commande 17 sous MA2 : E2 en échec sur `"\n,\n ,\" \"\t\"\"\r\n,\r"`). MC26-COORD-P-1 |
| Suggestions de la revue MC20 | **fait en partie** | [V] Virgule, tabulation, U+00A0, U+3000 ajoutés ; U+FEFF (blanc) et U+200B (non blanc) non ajoutés (information ; E1 de la revue MC20 avait établi `\s` ≡ `trim` sur tout le plan de base) |

### B. `42c122b` (MC25-L-1)

**B1. Justesse du lecteur asar sans dépendance**

| Cas | Résultat | Preuve |
|---|---|---|
| Format : `Pickle(uint32 taille d'en-tête)` puis `Pickle(chaîne JSON)`, données à `8 + taille d'en-tête` | **juste** | [V] Lecture de `readAsarHeader` (`check-package.mjs:29-43`) conforme au format (octets 0-3 = 4, 4-7 = taille du second pickle, 12-15 = longueur de la chaîne) ; décalage des fichiers = `dataStart + offset`, comme `@electron/asar` |
| Vrai paquet `dist:linux` | **identique à `@electron/asar`** | [V] Commande 6 : 9 fichiers, mêmes chemins, tailles et contenus ; en-tête égal |
| Fichiers dépaquetés (`unpack: '*.txt'`, `unpackDir: 'dist/big'`) | **juste** | [V] R2 : recoupe identique (4 fichiers) ; `offset: null` pour les deux dépaquetés (dossier dépaqueté compris : chaque fichier porte `unpacked`) ; leur contenu est lu par le parcours du dossier (`resources/app.asar.unpacked/…`) : **refusés** |
| Lien symbolique interne à l'archive | **juste** | [V] R2 : entrée `link` ignorée par `listAsar` comme par la recoupe (la cible est lue par ailleurs) |
| Archive vide (`{"files":{}}`) | lue juste ; **acceptée** (sortie 0) | [V] R3. Hors du risque visé (aucun fichier d'essai), mais un paquet sans `dist/` passe (MC26-COORD-P-8) |
| Archive tronquée dans les données | **acceptée en silence** | [V] R4c : archive coupée à 912 octets (100 octets gardés d'un fichier tiers de 16 726 octets, `main.js` et `package.json` absents) : aucun constat, **sortie 0** ; `readSync` ne vérifie pas le nombre d'octets lus (MC26-COORD-P-8) |
| En-tête tronqué (40 octets) | refus, sortie 1, **trace brute** | [V] R4b : `SyntaxError … JSON.parse` non rattrapée (sens sûr) |
| Très grand en-tête annoncé (4 Gio dans un fichier de 64 octets) | refus, sortie 1 en 83 ms, **trace brute** | [V] R5 : `RangeError [ERR_OUT_OF_RANGE] … Received -32` (`readSync` limite la longueur à un entier signé 32 bits) |
| Vrai grand en-tête (20 000 fichiers, en-tête de 4,97 Mo) | **identique** | [V] R5b : 20 001 fichiers identiques à `@electron/asar`, 0 constat, 485 ms recoupe comprise |

**B2. Voies de contournement**

| Voie | Résultat | Classement | Preuve |
|---|---|---|---|
| `-c.extraFiles=tests/fixtures/formats/tiers` (LM20) | **refusée** | — | [V] commande 7 |
| Crochet `afterPack` copiant un fichier tiers (LM21) | **refusée** | — | [V] commande 12 |
| `-c.extraResources=…` | **refusée** | — | [V] commande 9 |
| Fichier tiers sous `resources/app.asar.unpacked` | **refusée** | — (mais non couverte par le test : MP4, MC26-COORD-P-5) | [V] V4, R2 |
| `-c.asar=false` (plus d'`app.asar`) | **refusée** | — | [V] commande 8, V6 |
| Fichier tiers renommé, n'importe où dans le dossier | **refusée** | — | [V] V8 (`notice.txt`), test « même renommé sous dist/ » |
| `-c.directories.output=…` (ou `directories.output` dans `electron-builder.yml`, clé que le test de L ne refuse pas) avec un `release/linux-unpacked` d'une construction précédente | **non refusée** : le contrôle lit le dossier périmé, sortie 0 | **faille à corriger** (MC26-COORD-P-3) | [V] commande 10. Sur une machine sans construction précédente : refus « app.asar absent » (sens sûr) |
| `dist-win.mjs` et un `release/win-unpacked` périmé | sans changement de dossier de sortie : **sans objet** (electron-builder refait le dossier : marqueur effacé, commande 7) ; avec un autre dossier de sortie : **même faille** | faille à corriger (MC26-COORD-P-3) | [V] commande 7 ; [H, lecture] `dist-win.mjs:31` chemin fixe `release/win-unpacked` |
| Lien symbolique vers un fichier tiers ou vers leur dossier, posé dans le dossier dépaqueté (crochet) | **non refusée** (`walk` ne suit que `isFile()`/`isDirectory()` du `Dirent`) | faille mineure à corriger (MC26-COORD-P-4) | [V] V5, V5b : sortie 0. [H] `makensis` lit la cible d'un lien : contenu dans l'installateur Windows |
| Fichier tiers modifié d'un octet, ou avec un octet ajouté | non refusée | hors du risque visé (une inclusion par erreur de configuration copie à l'identique ; une modification est délibérée) | [V] V1, V1b |
| Fichier tiers compressé (gzip), ou dans une autre archive (`resources/autre.asar`) | non refusée | hors du risque visé (délibéré) | [V] V2, V7 |
| Moins de 64 octets | non refusée | hors du risque visé : **tous les fichiers tiers font de 113 à 37 888 octets** ; 3 fichiers de `tests/` sur 434 sous 64 octets, aucun tiers | [V] V3 ; `find -size -64c` |
| Options passées par `npm run dist:linux -- …` | ne vont plus à electron-builder mais au contrôle : sortie 1, message trompeur | information (sens sûr) (MC26-COORD-P-7) | [V] commande 11 |
| `npx electron-builder …` lancé directement | aucun contrôle | hors du mécanisme (seules les commandes `dist:*` contrôlent) | [V lecture] `package.json:26`, `dist-win.mjs:31` |

**B3. Faux refus et temps**

| Point | État | Preuve |
|---|---|---|
| Paquet légitime actuel (licences d'Electron `LICENSE.electron.txt`, `LICENSES.chromium.html`, `app-update.yml` de 48 octets) | **accepté** | [V] commandes 4 et 5 |
| Fichiers communs | **aucun faux refus constaté** | [V] commande 14 : aucun des 9 665 fichiers de `node_modules` (dont 328 licences, trois MPL 2.0 de `lightningcss`, différentes de `COPYING.MPL` à l'octet), ni `src/`, `docs/`, `scripts/`, `deploy/`, n'a le contenu d'un fichier de `tests/`. [H] Un futur fichier de mentions tierces reprenant à l'identique le texte canonique de la MPL 2.0 serait refusé (sens sûr) ; une dépendance d'exécution (`node_modules` à la racine de `app.asar`) aussi, par construction (commentaire du script) |
| Temps | **négligeable** | [V] 0,52 s pour 290 Mo (tout fichier de 64 octets et plus est lu et haché, binaire d'Electron compris) ; `dist:linux` complet 11,2 s |

**B4. `dist-win.mjs` (lecture seule, Wine absent)**

[V lecture] Ordre : `build.mjs` (sortie si échec), electron-builder `--win nsis` (sortie si échec, `r.status ?? 1`), puis contrôle de `release/win-unpacked`, code de sortie du contrôle rendu (`?? 1` si signal). Ordre et codes justes. Mais l'installateur `Project-OS-Setup-*.exe` est **déjà écrit** quand le contrôle refuse : il reste dans `release/` (MC26-COORD-P-6). Le contrôle lit `release/win-unpacked`, dossier dont NSIS tire l'installateur : même contenu [H, fonctionnement connu d'electron-builder].

## Constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| MC26-COORD-P-1 | **mineur** (force du test, `1e49d57`) | **Le tirage « 20 000 textes par séparateur » n'en donne que 726 (virgule) et 1 088 (tabulation) distincts.** [V] commande 16 : `seed * 1103515245` dépasse 2^53, le calcul en flottants perd les bits bas et le générateur boucle sur 10 466 valeurs (même défaut, antérieur, dans le tirage `;` : 1 040 textes). [V] MA2 (« la tabulation est toujours un séparateur » dans `blankRest` : perte d'une valeur `"` après `""\t` avec la virgule) **non détectée** par les tests, **détectée** par le même tirage avec un générateur exact (18 500 textes distincts, commande 17) et par le cas ciblé `""\t""` | Générateur exact : `seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff` (ou `BigInt`) dans les trois tirages ; ajouter pour la virgule les cas `""\t""` et `"" \t"x"` (champ fermé, tabulation non séparatrice, guillemet) |
| MC26-COORD-P-2 | information (vérité, `1e49d57`) | Message du commit : « 20 000 textes » (726 et 1 088 distincts, P-1) ; « n'employait que … des blancs ASCII » : l'ancien test contenait déjà U+00A0 et U+2003 (`csv-fin-vide.test.ts:13`, `' ; \n'`), inexactitude reprise de la revue MC20. U+FEFF et U+200B, suggérés par la revue MC20, non ajoutés | Aucune ; le noter |
| MC26-COORD-P-3 | **réserve** (`42c122b`) | **Le contrôle lit un dossier fixe (`release/linux-unpacked`, `release/win-unpacked`) ; si le paquet est construit ailleurs, il valide un dossier périmé.** [V] commande 10 : `-c.directories.output=release-autre -c.extraFiles=tests/fixtures/formats/tiers` : fichiers tiers dans `release-autre/linux-unpacked`, contrôle de `release/linux-unpacked` (construction précédente) **sortie 0**, de même sans argument. `directories.output` n'est pas une clé refusée par le test de L (`formats-tiers.test.ts:40`) : un changement légitime (par exemple `output: release/${version}`) suffit à rendre le contrôle muet dès qu'un ancien `release/*-unpacked` existe, et un crochet `afterPack` (LM21) passe alors aussi. Sur une machine propre : refus « app.asar absent » (sens sûr) | Dans `dist-win.mjs` et `dist:linux` : supprimer `release/win-unpacked` (resp. `release/linux-unpacked`) **avant** electron-builder ; ou lire `directories.output` par `getConfig` (comme le test de L) et refuser s'il diffère de `release` ; ou refuser un `app.asar` antérieur au début de la construction |
| MC26-COORD-P-4 | mineur (`42c122b`) | **Les liens symboliques du dossier dépaqueté ne sont ni suivis ni refusés.** [V] V5 (lien vers un `.vsd` tiers) et V5b (lien vers le dossier des fichiers tiers) : sortie 0. `walk` (`check-package.mjs:20-26`) ne garde que `entry.isFile()` et `entry.isDirectory()` d'un `Dirent`, faux pour un lien. Demande un crochet délibéré ; [H] NSIS lit la cible | Refuser tout lien symbolique du dossier dépaqueté (aucun dans le paquet actuel : `find -type l` vide), ou le suivre par `statSync` |
| MC26-COORD-P-5 | mineur (couverture, `42c122b`) | **Deux garde-fous du script ne sont pas tenus par son test.** [V] MP4 (`app.asar.unpacked` non parcouru) et MP3 (racine : seule l'entrée « tests » refusée) : 7 réussis sur 7. Le test n'a ni fichier dépaqueté ni entrée de racine autre que `tests` | Ajouter un cas `resources/app.asar.unpacked/dist/x.vsd` (fichier tiers) et une entrée de racine `node_modules` ou `src` |
| MC26-COORD-P-6 | mineur (`42c122b`) | **Un installateur refusé reste dans `release/`.** [V lecture] `dist-win.mjs:27-32` : NSIS écrit `Project-OS-Setup-*.exe` avant le contrôle ; refus = sortie 1 seulement | Sur refus, renommer ou supprimer `release/*.exe` (et le `.blockmap`), ou écrire « ne pas diffuser » en tête du message |
| MC26-COORD-P-7 | information (`42c122b`) | **`npm run dist:linux -- <options>` passe désormais les options au contrôle, plus à electron-builder.** [V] commande 11 : sortie 1, « Paquet -c.extraFiles=… refusé : … app.asar absent », options ignorées par la construction. Sens sûr, mais comportement changé et message trompeur | Refuser dans le contrôle un argument commençant par `-` avec un message clair, ou porter `dist:linux` dans un script comme `dist-win.mjs` |
| MC26-COORD-P-8 | information (robustesse, `42c122b`) | Archive tronquée dans les données **acceptée** (R4c, sortie 0) ; archive vide acceptée (R3) ; en-tête tronqué ou démesuré : trace brute, sortie 1 (R4b, R5). Aucun de ces cas ne fait entrer un fichier d'essai | Vérifier le nombre d'octets lus (`readSync` = taille, sinon « archive tronquée »), exiger `dist` et `package.json` à la racine, rattraper les erreurs de lecture en refus avec message |
| MC26-COORD-P-9 | information (`42c122b`) | Voies non refusées hors du risque visé : fichier modifié d'un octet (V1, V1b), compressé (V2), dans une autre archive (V7), moins de 64 octets (V3 ; aucun fichier tiers concerné). [H] Un fichier d'essai importé dans le code et fondu dans `dist/main` par le bundler ne serait pas vu (contenu dans un fichier plus grand) | Aucune ; la limite pourrait être écrite dans l'en-tête du script |
| MC26-COORD-P-10 | information (vérité, `42c122b`) | Message du commit : « recoupée avec @electron/asar sur un vrai paquet (9 fichiers identiques) » [V] ; « LM20, LM21 et -c.files ajoutant tests/ refusés » : LM20 et LM21 [V] rejoués, `-c.files` non rejoué [H] (refus de la racine `tests` [V] par le test) ; « 6 mutations détectées sur 6 » : non rejoué ; mes 5 mutations, différentes : 3 détectées (P-5) | Aucune |

## Mutations

### `1e49d57` : `blankRest` (`src/core/imports/csv.ts:162`)

Détecteurs : `tests/unit/csv-fin-vide.test.ts`, `tests/unit/csv.test.ts` ; témoin 15 réussis. `git checkout -- src/core/imports/csv.ts` et `git status --short` vide après chacune.

| Mutation | Sens du risque | Résultat |
|---|---|---|
| MA1 : séparateur figé à `;` (`ch === ';'`) | perte (tabulation : `;` après la coupe lu comme blanc) ; refus en trop (virgule) | **détectée** : 6 tests, tous du nouveau bloc |
| MA2 : tabulation toujours séparatrice (`ch === delimiter \|\| ch === '\t' \|\| …`) | perte (virgule : `""\t""` lu comme blanc) | **non détectée** par les tests ; détectée par E1 (cas ciblé) et E2 (tirage exact) (MC26-COORD-P-1) |
| MA3 : tout séparateur connu est un blanc (`;`, `,`, `\t`) | perte | **détectée** : 4 tests (« autre séparateur visible », tirages) |

**2 détectées sur 3.**

### `42c122b` : `scripts/check-package.mjs`

Détecteur : `tests/unit/check-package.test.ts` ; témoin 7 réussis. `git checkout --` et `git diff --quiet` vrai après chacune.

| Mutation | Lieu | Résultat |
|---|---|---|
| MP1 : parcours non récursif (`if (entry.isDirectory()) continue`) | `:23` | **détectée** (3 tests) |
| MP2 : position des données sans `dataStart` | `:53` | **détectée** (« même renommé sous dist/ ») |
| MP3 : à la racine, seule « tests » refusée | `:76` | **non détectée** (MC26-COORD-P-5) |
| MP4 : `app.asar.unpacked` non parcouru | `:91` | **non détectée** (MC26-COORD-P-5) |
| MP5 : sortie toujours 0 | `:118` | **détectée** (2 tests) |

**3 détectées sur 5.**

## Verdict

- **`1e49d57` (MC20-COORD-CSV-2) : intégrable.** Les nouveaux cas sont justes et ciblent le trou noté (virgule, tabulation, blancs Unicode, autre séparateur visible lu comme valeur, prémisse contrôlée par la lecture complète) ; la mutation « séparateur figé à `;` » est détectée par 6 tests ; le choix « tabulation hors séparateur = blanc » est celui de `trim` et de `isBlankRecord`. Mineur : MC26-COORD-P-1 (générateur en flottants : environ 700 à 1 100 textes distincts au lieu de 20 000 ; MA2 non détectée).
- **`42c122b` (MC25-L-1) : intégrable sous réserves.** Lecteur asar juste (identique à `@electron/asar` sur le vrai paquet, sur des fichiers dépaquetés, des liens internes et 20 000 fichiers) ; `dist:linux` réel : sortie 0 en 11,2 s ; LM20, LM21, `extraResources`, `asar=false` et un fichier sous `app.asar.unpacked` refusés en réel ou sur archive écrite par `@electron/asar` ; aucun faux refus ; 0,5 s. Réserve : **MC26-COORD-P-3** (dossier de sortie fixe : un `release/*-unpacked` périmé est validé quand le paquet est construit ailleurs). Mineurs : P-4 (liens symboliques), P-5 (deux garde-fous non testés), P-6 (installateur refusé laissé dans `release/`).

Aucune décision du propriétaire n'est prise ici.

## 9103970 (MC18-COORD-4, complément de la coordination)

**Tête vérifiée** : `9103970` (23:26:10Z), parent `e0495ff` (non relu), sur `42c122b`. Diff propre au commit : `src/core/imports/csv.ts` (+7 −4), `plan.ts` (+2 −2), `xlsx.ts` (+2 −2), `tests/unit/import-nombres.test.ts` (nouveau, 35 lignes).

### Points vérifiés

| Point | État | Preuve |
|---|---|---|
| Aucune règle changée, seulement le texte | **vérifié** | [V] `git show 9103970` : `num` renommé `formatCount` et exporté (même corps, U+202F) ; `plan.ts:101` et `xlsx.ts:326` : seules les interpolations changent ; conditions, codes (`VALIDATION`) et détails de `PosError` (`{ line, cell, maxCells }`) inchangés ; typage vert (commande 20) ; 358 tests d'import, CSV, XLSX et connecteurs verts (commande 21) |
| Aucun autre message de refus oublié dans les trois fichiers | **vérifié** (refus) ; restes hors refus | [V `grep '\${'`] Refus avec des quantités : les deux de `csv.ts`, celui de `plan.ts:101`, celui de `xlsx.ts:326` : tous par `formatCount`. Les numéros de ligne et de cellule restent sans séparateur (identifiants, comme « ligne 12345 » : cohérent). Restes non groupés, hors refus : `csv.ts:281` « `${r.cells.length}` valeurs pour `${headers.length}` colonnes » (signalement de ligne ; une ligne peut dépasser 999 valeurs), `plan.ts:215` « `${same.length}` objets » ; `plan.ts:81` et `:95` bornés à 500 (MC26-COORD-P-12) |
| Pas de cycle d'import nouveau | **vérifié** | [V] `csv.ts` n'importe que `../contracts/api/imports` (type) et `../contracts/errors` ; aucun fichier de `src/core/contracts` ni `documents/xml.ts` n'importe `core/imports` (`grep` vide) ; `plan.ts` et `xlsx.ts` passent d'un import de type à un import de valeur de `./csv`, sans retour. Aucun autre `formatCount` dans `src` (pas de conflit dans `export *` de `index.ts`) |
| `tests/unit/import-nombres.test.ts` juste | **vérifié** | [V] Attendus écrits avec U+202F (lecture des octets : `'1 000'`, `'5 001 lignes : la limite est de 5 000 par import.'`, `/12 345 cellules/`) ; le premier attendu du plan est construit par `formatCount` (tautologique), mais le second est littéral ; feuille : seuil 3 (sans séparateur) et 12 345 (avec) |
| Compatibilité avec l'assemblage d'essai | **vérifié** | [V] commande 22 : sans conflit avec `mc28-essai`. [V `git grep`] Aucun test de `mc28-essai` n'attend l'ancien « contient 5001 lignes » ; M a sa propre aide `countText` (`src/core/connectors/spreadsheet.ts:48`), de corps identique à `formatCount` ; R garde `fr = toLocaleString('fr-FR')` (`imports/service.ts:146`), même rendu dans ce moteur |

### Constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| MC26-COORD-P-11 | information (test) | **Le retour à `toLocaleString('fr-FR')` dans `xlsx.ts` n'est pas détectable ici.** [V] MF2 : 53 réussis sur 53 ; Node 22 (ICU 78.2, complet) rend `12345` en `12 345`, comme `formatCount`. L'indépendance vis-à-vis des données de langue (but annoncé) n'est donc pas prouvable par un test sur ce moteur ; Electron embarque aussi l'ICU complet [H]. La « mutation feuille détectée » du message du commit est donc une autre mutation [H] | Aucune (le code est juste) ; éventuellement le noter dans le test |
| MC26-COORD-P-12 | information (libellés) | Quantités encore écrites sans séparateur dans ces fichiers, hors refus : `csv.ts:281`, `plan.ts:215` ; hors de ces fichiers : `countText` de M (doublon exact de `formatCount`), `fr` de R (`toLocaleString`), modules de documents (`toLocaleString('fr-FR')`) | Facultatif : `formatCount` dans `csv.ts:281` ; proposer à M et R, propriétaires, de reprendre `formatCount` |

### Mutations

Détecteurs : `import-nombres`, `imports`, `csv-tableau-borne`, `xlsx-sheet`, `connectors-guards` ; témoin 53 réussis ; `git checkout --` et `git diff --quiet` vrai après chacune.

| Mutation | Lieu | Résultat |
|---|---|---|
| MF1 : plan, nombres bruts (code d'avant) | `plan.ts:101` | **détectée** (« plan d’import au-delà de la limite de lignes : nombres groupés ») |
| MF2 : feuille, `maxCells.toLocaleString('fr-FR')` (code d'avant) | `xlsx.ts:326` | **non détectée : équivalente sur ce moteur** (MC26-COORD-P-11) |

### Verdict : intégrable

Texte seulement, aucune règle changée ; tous les refus de l'import des trois fichiers écrivent leurs quantités par une seule aide à espace fine insécable ; pas de cycle ; test juste ; 358 tests voisins et typage verts ; fusion sans conflit avec `mc28-essai`. Informations : P-11, P-12.

## Suites données par la coordination (2026-10-01)

- **1e49d57** (MC20-COORD-CSV-2, « intégrable ») et **9103970** (MC18-COORD-4, « intégrable ») : intégrés.
- **42c122b** (MC25-L-1, « intégrable sous réserves ») : réserve MC26-COORD-P-3 et mineurs P-1, P-4 à P-8 corrigés par la coordination (`8f684bf` : dossier dépaqueté supprimé avant electron-builder par `scripts/dist-linux.mjs` et `dist-win.mjs` ; installateur retiré si refusé ; options après `--` rendues à electron-builder ; lien symbolique refusé ; archive vide, tronquée ou illisible refusée avec un message ; tests d'un fichier sous `app.asar.unpacked` et d'une autre entrée de racine ; générateur du test CSV exact et cas `""\t""`), vérifiés (`2026-10-01-moment-C-MC26-COORD-paquet-2.md`, « levée ») ; intégrés.
- **Informations** : P-2, P-9 à P-11 notées ; P-12 (quantités hors des refus sans séparateur, `countText` de M identique à `formatCount`) : information transmise à M (MC19-M-10, facultatif).
