# Revue indépendante : construction de l'installateur (MC26-COORD-P-13 et publication désactivée)

- Publication : rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.
- **Date** : 2026-10-02.
- **Têtes relues** : `cb19102` (base) → `c5c2c59` (MC26-COORD-P-13) → `ea03085` (`publish: null`, copie de `aa30c66`).
- **Copie** : copie de lecture détachée `rv-par1-pkg`. C'est une copie de travail liée : `.git` y est un fichier.
- **Fonction** : `UC01.installation` (UC-01), responsable COORD.
- **Cadre** : revue en lecture seule, sans commit ni poussée. Les mutations ont été annulées. À la fin, `git status --short` est vide ; `release/`, `release-autre/` et `dist/` ont été supprimés. Le dépôt principal n'a pas été touché (`git status` vide).
- **Journaux** : `gen/par1/rv-pkg/`.
- **Marques** : [V] vérifié par exécution ; [V lecture] vérifié en lisant le code ; [H] hypothèse ou raisonnement non exécuté ; [P] proposition.

## Synthèse

- **MC26-COORD-P-13 est levé** [V].
  - La suppression du dossier dépaqueté avant electron-builder est tenue par 11 tests sans construction.
  - 14 mutations sur 15 sont détectées. La seule qui passe concerne le câblage propre à Windows (`shell`), qu'on ne peut pas observer sous Linux.
  - En ligne de commande, le comportement est identique à `cb19102` sur 12 scénarios. J'ai rejoué ces scénarios sur les scripts tirés de git.
  - Le défaut préexistant de `check-package.mjs` appelé par un lien est corrigé et reproduit [V].
- **P-14 est levé en partie** [V].
  - Le chemin de l'installateur retiré est lié à la configuration effective : en changeant `artifactName` ou `directories.output`, le test échoue.
  - Il reste deux points. Un dossier construit ailleurs reste sur le disque, sans être ignoré par git. Le message de refus ne donne pas la cause.
- **`publish: null` est correct et sans régression** [V].
  - Constructions réelles : `dist:win` sort en 0 dans une copie liée, alors que GH_TOKEN et GITHUB_TOKEN sont présents, c'est-à-dire dans les conditions de l'échec d'origine.
  - Plus aucun `latest.yml` ni `resources/app-update.yml` n'est produit. Le `.blockmap` est toujours produit.
  - `split-installer.mjs` fonctionne. Rien dans le dépôt n'utilise `latest.yml`.
  - La cause indiquée dans le message du commit est incomplète (PKG-3).
- **Scénario P-3 sur une vraie construction** : refusé, sortie 1 [V].
- **Réserves** : PKG-1 et PKG-2, toutes deux mineures. Aucun constat bloquant ni majeur.

## Constats

| N° | Gravité | Constat | Preuve | Correction proposée |
|---|---|---|---|---|
| PKG-1 | mineur (préexistant) | **Un installateur non inspecté reste dans `release/` quand electron-builder échoue après l'écriture de l'installateur NSIS.** `distWin` rend le code d'electron-builder sans retirer `release/Project-OS-Setup-<version>.exe` ni son `.blockmap`. Le retrait (P-6) n'a lieu que si l'inspection refuse le paquet. Ensuite, `split-installer.mjs` découpe cet installateur sans broncher. `publish: null` supprime la cause observée, pas le chemin d'échec. | [V] Outil factice qui écrit l'installateur puis sort en 1 : `dist-win.mjs` sort en 1, et `release/` contient encore `Project-OS-Setup-9.9.9.exe`, `.exe.blockmap` et `win-unpacked`. `split-installer.mjs` découpe ensuite l'installateur, sortie 0 (`rv-pkg/echec-builder/`). [V] Cas réel chez la coordination (`gen/par1/dist-win-2.log`) : lignes 23 à 27, installateur et `.blockmap` écrits ; ligne 32, « Cannot read properties of null (reading 'channel') » ; sortie 1. [V lecture] Même comportement dans `cb19102`. | [P] Dans `distWin`, retirer l'installateur et son `.blockmap` avant electron-builder, comme le dossier dépaqueté. Les retirer aussi à chaque sortie non nulle après electron-builder. Ajouter un cas au test de scène (electron-builder qui écrit puis échoue). |
| PKG-2 | mineur (documentation) | **Documentation et registre pas à jour.** `docs/VERIFICATION_WINDOWS.md:276-278` recommande encore de construire « depuis un clone ordinaire, pas depuis un worktree », car electron-builder « s'arrête en erreur (code 1) » : ce n'est plus vrai depuis `ea03085`. La ligne `UC01.installation` du registre ne cite ni `tests/unit/dist-dossier-perime.test.ts`, ni les fichiers `scripts/dist-*.d.mts`, ni `publish: null`. Les « Suites » de la revue MC26 paquet-2 classent encore P-13 « à reprendre ». | [V lecture] `ea03085` ne modifie que `electron-builder.yml`. `c5c2c59` ne modifie que `scripts/` et le test. [V] `dist:win` réussit dans une copie liée (commande 3). | [P] Réécrire le paragraphe de `VERIFICATION_WINDOWS.md` : copie liée et archive ZIP acceptées depuis `ea03085`, avec la cause exacte (PKG-3). Compléter les preuves de la ligne du registre. Mettre à jour le statut de P-13 et P-14 dans les suites. |
| PKG-3 | information | **La cause indiquée par `ea03085` est incomplète.** Dans electron-builder 26.15.3, l'échec demande deux conditions à la fois : un jeton GH_TOKEN ou GITHUB_TOKEN (ou GITLAB, KEYGEN, BITBUCKET) dans l'environnement, et aucun dépôt détecté par `.git/config`. Le fournisseur est alors deviné comme `github` puis résolu en `[null]`, et `createUpdateInfoTasks` lit `null.channel`. Sans jeton, une copie liée ou une archive ZIP ne produit simplement aucune information de mise à jour. Dans un clone ordinaire, sans `publish: null`, electron-builder écrivait `latest.yml` et `resources/app-update.yml` avec le fournisseur `github`, le **compte** et le nom du dépôt : ces informations partaient dans l'application installée. Avec `publish: null`, il n'y a rien à publier dans les quatre cas. | [V lecture] `app-builder-lib/out/publish/PublishManager.js:337-389` (`getPublishConfigs`, `resolvePublishConfigurations`) et `:211-229` (`getPublishConfigsForUpdateInfo`) ; `util/repositoryInfo.js:11-27`. [V] Simulation avec les fonctions réelles exportées (`rv-pkg/publish-sim.log`). Clé absente : clone sans jeton → github avec compte et dépôt ; copie liée sans jeton → `[]` ; copie liée avec jeton → `[null]`, échec. `publish: null` → `null` dans les 4 cas. [V] Le `app-update.yml` de 48 octets vu dans la revue MC26 a exactement la taille de `updaterCacheDirName: project-os-desktop-updater\n`, donc le cas `[null]` (contenu exact : [H]). [V] `getConfig` garde bien `publish === null`. | [P] Corriger la cause dans la documentation (PKG-2). Aucun changement de code : `publish: null` est la bonne correction, et elle retire aussi le nom du compte GitHub du paquet. |
| PKG-4 | information | **La garde du point d'entrée ajoute aux commandes `dist:*` un cas « ne rien faire et sortir en 0 », qui n'existait pas avant (les scripts s'exécutaient sans condition).** En usage normal, ce cas n'est pas atteint. Il ne l'est qu'avec l'option expérimentale `node --entry-url 'scripts/dist-linux.mjs?x=1'`, ou par un import (ce qui est voulu). Sous Windows, aucun test ne lance `dist-*.mjs` comme point d'entrée : le bloc POSIX est sauté. La mutation MR7 (`shell: false`) n'est pas détectée. | [V] Les deux scripts se lancent : par chemin direct ; dans un chemin avec espaces, accents, `#`, `%20` et `?` ; par un lien vers `scripts/` ; par un lien vers la racine ; avec `--preserve-symlinks-main` ; avec un dossier courant atteint par un lien (`rv-pkg/ep/`). [V] Avec `--entry-url` et une requête : sortie 0, aucun appel ; `check-package.mjs` de `cb19102` fait de même. [V] Le pilote interne `toRealPath` de Node 22.22.2 utilise `fs.realpathSync` (version JS), c'est-à-dire la même fonction qu'`isEntryPoint`. [H] Sous Windows, la casse de la lettre de lecteur et un lecteur `subst` restent identiques des deux côtés, puisque les deux chemins viennent de la même chaîne, sans résolution native. Les jonctions sont résolues des deux côtés. Rien n'a été exécuté sous Windows. Avec `npm test` sous Windows (option B), la garde est tout de même exercée comme point d'entrée pour `check-package.mjs`, en direct (`check-package.test.ts:68`) et par une jonction. | [P] Faire des points d'entrée minces, sans garde : la séquence dans un module sans effet, et `dist-win.mjs` / `dist-linux.mjs` qui l'appellent sans condition. Ce cas de défaillance disparaît alors. À défaut, écrire une ligne au démarrage de chaque séquence, pour qu'une sortie vide se voie. |
| PKG-5 | information (préexistant, P-7) | **`npm run dist:linux -- --win nsis` construit aussi un installateur Windows, que rien n'inspecte.** Les options vont à electron-builder, qui accepte plusieurs plateformes à la fois. `dist-linux` n'inspecte que `release/linux-unpacked`. | [V] `normalizeOptions` d'electron-builder appliqué à `--linux dir --publish never --win nsis` donne deux cibles : `linux 1:dir` et `windows 1:nsis`. [H] Chaîne complète (construction, sortie 0, découpe de l'installateur) non construite. | [P] Dans `distLinux`, refuser les options de plateforme (`--win`, `-w`, `--windows`, `--mac`, `-m`, `--macos`), ou inspecter tous les `*-unpacked` produits. |
| PKG-6 | information (reste de P-14) | **Le dossier laissé par une construction refusée faite ailleurs n'est pas ignoré par git.** Après le scénario P-3, `release-autre/` (avec `tests/`, les fichiers tiers d'essai) apparaît comme non suivi : un `git add -A` l'ajouterait. | [V] commande 4 : `git status` → `?? release-autre/` (seul `release/` figure dans `.gitignore`). Dossier supprimé ensuite. | [P] Refuser dans `distLinux` un `directories.output` autre que `release`. Sinon, ajouter `release*/` à `.gitignore` et citer cette cause possible dans le message « app.asar absent ». |
| PKG-7 | information (hors de ces commits) | **Un test lié au temps échoue sous charge dans la série unitaire complète.** `xlsx-lignes-bornees.test.ts` attend moins de 1 500 ms et a mesuré 2 657 ms ; seul, il passe (9/9). La coordination a vu le même échec lors de sa première série (`p13/vitest-unit.log`). | [V] commandes 8 et 9. [V] `git diff cb19102 ea03085 -- src tests/unit/xlsx-lignes-bornees.test.ts` est vide. | Rien pour ces commits. À signaler au responsable de ce test (seuil sensible à la charge). |

## Réponses aux questions

### 1. Comportement des deux scripts et du point d'entrée

**Ordre des étapes** [V lecture, V test, V réel] :
- `node scripts/build.mjs` ;
- suppression du dossier dépaqueté (`rm … {recursive, force}`) ;
- pour `dist:win` hors Windows, sonde de Wine ;
- electron-builder (pour `dist:linux`, avec les options de la ligne de commande) ;
- inspection de `release/<plateforme>-unpacked`.

En cas d'échec, le code de sortie est rendu tel quel (1 si le processus a été tué par un signal), et les étapes suivantes ne sont pas lancées.

**Wine et affichage** [V test, V réel] :
- `USE_SYSTEM_WINE=true` et `WINEDEBUG=-all` sont donnés dans une copie de l'environnement ; l'environnement de l'appelant n'est pas modifié (la mutation MR3 est détectée) ;
- sans `DISPLAY`, la commande passe par `xvfb-run -a npx …`.

**Équivalence avec `cb19102`** [V] : le harnais de l'auteur, rejoué sur les scripts tirés de git (`git show cb19102:` et `ea03085:`), donne « 12 scénarios, 0 différence(s) » (`rv-pkg/equiv.log`).

**Sous Windows** :
- `shell: true` et les chemins avec espaces : sans changement par rapport à `cb19102` [V lecture]. Toutes les commandes et tous les arguments transmis sont relatifs et sans espace (`scripts/build.mjs`, `release/win-unpacked`). Le dossier du projet n'apparaît que comme dossier courant, donc un chemin avec espaces ne gêne pas.
- Point d'entrée : voir PKG-4, sûr en raisonnement [H], non exécuté sous Windows. [H] Sous Node 24 (version recommandée par `verifier-windows.ps1`), `spawnSync` avec `shell: true` et des arguments affiche peut-être l'avertissement DEP0190. Ce serait seulement cosmétique, et déjà le cas avant ces commits. Node 24 n'est pas installé ici.

**Cas « ne fait rien et sort en 0 »** :
- seulement `--entry-url` avec une requête, ou un import (PKG-4) ;
- les cas proches où le script sort en 0 en n'inspectant qu'une partie sont PKG-5 (`-- --win`) et PKG-1 (installateur laissé, mais sortie non nulle) ;
- `-- --help` sort bien en 1 : le dossier a été supprimé puis n'est pas reconstruit, donc il est refusé [V lecture].

### 2. Robustesse du test

Indépendance et nettoyage [V] :
- trois ordres mélangés (graines 1, 7 et 42) et un passage en concurrence : 11/11 à chaque fois ;
- aucun dossier `dist-perime-*` ne reste dans `TMPDIR` après ces cinq passages.

Temps [V] :
- dans la série complète, le fichier prend 2,7 s ;
- sous forte charge (autres agents), les deux tests POSIX ont pris jusqu'à 6,7 s pour un délai de 20 s (`vitest.config.mts`), soit une marge d'un facteur 3. C'est acceptable.

Plateforme [V lecture, H] :
- le bloc POSIX est sauté sous Windows ;
- les tests de scène, le test P-14, le test d'import et le test de jonction (`symlinkSync(…, 'junction')`, sans droits administrateur) sont écrits pour passer sous Windows. [H] Non exécuté sous Windows.

Ce que le test prouve [V] :
- l'ordre des étapes et le refus du scénario P-3, sur un disque simulé et sur les vrais scripts avec des outils factices ;
- le retrait de l'installateur et du `.blockmap` (P-6) ;
- le lien entre le chemin de l'installateur et la configuration effective (P-14 en partie : MR8 et MR9 sont détectées) ;
- l'import sans effet ;
- le point d'entrée par un lien.

Ce qu'il ne prouve pas :
- le câblage propre à Windows (MR7) ;
- le cas d'un electron-builder qui échoue après avoir écrit l'installateur (PKG-1).

### 3. `publish: null`

Effet exact [V lecture, V simulation, V réel] :
- `getPublishConfigs` rend `null` ;
- `artifactCreatedWithoutExplicitPublishConfig` s'arrête aussitôt : aucune tâche `latest.yml` ;
- `getAppUpdatePublishConfiguration` rend `null` : aucun `resources/app-update.yml` ;
- `--publish never` devient redondant, sans effet nuisible ;
- le `.blockmap` est toujours construit [V].

Aucun usage de ces fichiers [V] : `git grep` ne trouve `latest.yml`, `app-update`, `electron-updater` ni `autoUpdater` dans aucun code, script ou test. Seule exception, une fixture de `check-package.test.ts:82`, qui sert à vérifier que le contrôle accepte un `app-update.yml` (elle reste valable).

Assemblage par le propriétaire [V] :
- `split-installer.mjs` ne lit que `release/Project-OS-Setup-*.exe` ;
- `verifier-windows.ps1:88` fait de même ;
- `split-installer.mjs` a été exécuté sur l'installateur de la commande 3 : 4 morceaux, et leur concaténation a la même empreinte SHA-256 que l'installateur.

Compatibilité avec P-14 [V] : `getConfig` rend `publish: null`, et `directories.output` et `nsis.artifactName` sont intacts. Le test P-14 et le test de configuration de L (`formats-tiers.test.ts`) passent.

### 4. Constructions réelles

Voir les commandes 2 à 5.

| Construction | Sortie | Message de `check-package` | Contenu produit |
|---|---|---|---|
| `dist:linux` | 0 | 435 empreintes | `resources/` = `app.asar` seul |
| `dist:win` | 0 | 435 empreintes | installateur, `.blockmap`, `builder-debug.yml`, `win-unpacked/resources/` = `app.asar` et `elevate.exe` ; **aucun `*.yml` de mise à jour** |

- Installateur : **SHA-256 `a15c6769c2b51ca3a63e85ad33706be8d28dcdb52c8a7c51cb491a0689a7d8b8`**, 112 676 299 octets. C'est une construction de revue, non signée, non diffusée et supprimée ensuite. [H] L'empreinte n'est pas reproductible d'une construction à l'autre.
- Les deux constructions ont produit le même `app.asar`.
- P-3 : refusé (sortie 1).
- La coordination comptait 434 empreintes ; il y en a 435 ici, car le nouveau fichier de test compte en plus [H, cohérent].

### 5. Contrôles

Voir les commandes 6 à 9 : `typecheck` sort en 0 ; `lint:boundaries` sort en 0. En plus : `lint:overlaps` sort en 0. La série unitaire donne 1 294 réussis, 1 échec et 5 ignorés (1 300). L'échec relève de PKG-7, hors de ces commits.

## Mutations

Les tests rejoués sont `dist-dossier-perime.test.ts` et `check-package.test.ts` (19 tests). Le témoin donne 19/19 avant et 19/19 après. Chaque mutation est annulée par `git checkout`, et `git diff --quiet` vaut « propre » à chaque fois (`rv-pkg/mut.log`).

| N° | Fichier | Mutation | Résultat |
|---|---|---|---|
| MD1 (auteur) | `dist-linux.mjs` | `rm(OUT)` retiré (MQ4 de la revue MC26) | **détectée** (4 tests en échec, dont le scénario P-3 : sortie 0 au lieu de 1) |
| MD4 (auteur) | `dist-win.mjs` | `rm(UNPACKED)` déplacé après electron-builder | **détectée** (3 tests) |
| MD5 (auteur) | `dist-win.mjs` | installateur et `.blockmap` non retirés en cas de refus | **détectée** (3 tests) |
| MD8 (auteur) | `check-package.mjs` | garde sans chemin réel | **détectée** (test du lien) |
| MD9 (auteur) | `dist-linux.mjs` | garde du point d'entrée retirée | **détectée** (le fichier ne se charge pas : « processus réel lancé ») |
| MR1 | `dist-linux.mjs` | options de la ligne de commande non transmises (`distLinux([])`) | **détectée** (P-3 réel : sortie 0) |
| MR2 | `dist-win.mjs` | plateforme forcée à `win32` au point d'entrée | **détectée** |
| MR3 | `dist-win.mjs` | environnement de l'appelant modifié sur place (`env = baseEnv`) | **détectée** |
| MR4 | `check-package.mjs` | `isEntryPoint` rend vrai en cas d'erreur | **détectée** |
| MR5 | `dist-win.mjs` | `.blockmap` seul non retiré | **détectée** (3 tests) |
| MR6 | `dist-linux.mjs` | inspection lancée même si electron-builder échoue | **détectée** |
| MR7 | `dist-win.mjs` | `shell: false` au point d'entrée (sous Windows, `npx.cmd` deviendrait introuvable) | **non détectée** : propre à Windows, bloc POSIX ; voir PKG-4 |
| MR8 | `electron-builder.yml` | `artifactName` changé | **détectée** (test P-14) |
| MR9 | `electron-builder.yml` | `directories.output` changé | **détectée** (test P-14) |
| MR10 | `dist-win.mjs` | sonde de Wine remplacée par « toujours présente » | **détectée** |

Total : 14 sur 15 détectées, dont 5 sur 5 pour les mutations de l'auteur.

## Commandes et résultats

L'environnement vient de `env.sh` dans tous les cas, sauf pour `dist:win`, où seul `npm_config_cache` est fixé. Les journaux sont dans `gen/par1/rv-pkg/`.

| N° | Commande | Résultat |
|---|---|---|
| 1 | `npx vitest run tests/unit/dist-dossier-perime.test.ts tests/unit/check-package.test.ts tests/unit/formats-tiers.test.ts` | 3 fichiers, **21/21** réussis ; `dist-dossier-perime` : 11 tests (`vitest-cible.log`) |
| 2 | `npm run dist:linux` | **sortie 0**, 29,4 s ; « Paquet release/linux-unpacked : aucun fichier d'essai, racine de app.asar conforme (435 empreintes de tests/ comparées). » ; `resources/` = `app.asar` seul ; aucun `*.yml` sauf `builder-debug.yml` ; `app.asar` SHA-256 `7cd20450…351ab2c7c` (`dist-linux.log`) |
| 3 | `npm run dist:win` (sans `TMPDIR` ni `DISPLAY` ; GH_TOKEN et GITHUB_TOKEN présents ; copie liée) | **sortie 0**, 1 min 47,8 s ; même message (435 empreintes) ; `release/` = `Project-OS-Setup-0.7.0.exe` (112 676 299 octets, SHA-256 `a15c6769c2b51ca3a63e85ad33706be8d28dcdb52c8a7c51cb491a0689a7d8b8`), `.exe.blockmap`, `builder-debug.yml`, `win-unpacked` ; **aucun `latest.yml`** ; aucune ligne « publish » ni « channel » dans le journal ; même `app.asar` que dans la commande 2 (`dist-win.log`) |
| 3b | `node scripts/split-installer.mjs` | sortie 0 ; 4 morceaux et `assembler-installateur.cmd` ; empreinte des morceaux concaténés = celle de l'installateur (`split.log`) |
| 4 | Scénario P-3 : `npm run dist:linux -- -c.directories.output=release-autre -c.extraFiles=tests/fixtures/formats/tiers`, avec `release/linux-unpacked` présent | **sortie 1** : « Paquet release/linux-unpacked refusé : release/linux-unpacked : resources/app.asar absent… » ; ancien dossier supprimé ; `release-autre/linux-unpacked/tests` construit et resté sur place, non ignoré par git (PKG-6) (`p3.log`) |
| 5 | Harnais d'équivalence de l'auteur sur les scripts `git show cb19102:` et `ea03085:` | 12 scénarios, 0 différence (`equiv.log`) |
| 5b | Points d'entrée (chemins difficiles, liens, `--preserve-symlinks-main`, import, `--entry-url`) et `check-package` de `cb19102` appelé par un lien | voir PKG-4 ; ancien script : sortie 0 sans rien inspecter ; nouveau : sortie 1 avec un constat (`ep/`) |
| 5c | `publish-sim.cjs` (fonctions exportées de `PublishManager`) et `getConfig` | voir PKG-3 (`publish-sim.log`) |
| 6 | `npm run typecheck` | **sortie 0** (`typecheck.log`) |
| 7 | `npm run lint:boundaries` (en plus : `npm run lint:overlaps`) | **sortie 0**, « Frontières d'architecture : conformes. » ; chevauchements : « aucun chevauchement trouvé », sortie 0 |
| 8 | `npx vitest run tests/unit` | sortie 1 : **fichiers : 1 en échec, 109 réussis (110) ; tests : 1 en échec, 1 294 réussis, 5 ignorés (1 300)** ; 118,7 s ; échec dans `xlsx-lignes-bornees.test.ts`, seuil de temps de 1 500 ms pour 2 657 ms mesurées (PKG-7) ; `dist-dossier-perime.test.ts` : 11 tests, 2,7 s (`vitest-unit.log`) |
| 9 | `npx vitest run tests/unit/xlsx-lignes-bornees.test.ts` | **9/9** réussis (`vitest-xlsx-seul.log`) |
| 10 | Mélange (`--sequence.shuffle`, graines 1, 7 et 42) et `--sequence.concurrent` sur `dist-dossier-perime` | 11/11 à chaque passage ; 0 dossier temporaire restant |

## Vérité du compte rendu de l'auteur

- « Comportement en ligne de commande identique à `cb19102` sur 12 scénarios » : [V] commande 5.
- « 9 mutations sur 9 détectées » : [V] pour les 5 rejouées (MD1, MD4, MD5, MD8, MD9).
- « Défaut préexistant corrigé » (`check-package` appelé par un lien) : [V] commande 5b.
- « P-14 en partie » : [V] MR8 et MR9. Ce qui reste : PKG-6.
- `ea03085`, « sortie 0 et paquet accepté dans une copie liée » : [V] commande 3. Le motif est à préciser (PKG-3).
- `ea03085` ne touche ni la troncature (P-15), ni les fichiers laissés par une construction refusée (P-14) : ces points restent ouverts.

## Verdict : levée sous réserves

- MC26-COORD-P-13 est **levé** [V].
- Le changement `publish: null` est **accepté** [V] : constructions réelles Linux et Windows en sortie 0, paquets acceptés, scénario P-3 refusé, aucun usage de `latest.yml`.
- **Réserves**, à planifier par la coordination, sans blocage :
  - PKG-1 : retirer l'installateur aussi quand electron-builder échoue, et avant la construction ;
  - PKG-2 : mettre à jour `VERIFICATION_WINDOWS.md`, le registre et les suites MC26.
- **Informations** : PKG-3 à PKG-7.
- **Points ouverts** : P-14 (reste PKG-6) et P-15 (non traité).
- L'exécution sous Windows reste non vérifiée. UC-01 n'est pas clos par cette revue.
- Aucune décision du propriétaire n'est prise ici.

## Suites données par la coordination (2026-10-02)

- **Verdict accepté** : levée sous réserves ; MC26-COORD-P-13 levé ; `publish: null` accepté.
- **PKG-1** : traité avant intégration (`b68b044` : installateur et `.blockmap` retirés avant electron-builder et à toute sortie non nulle après son début, message propre à l'échec ; 3 tests de plus, 6 mutations détectées). Limite voisine traitée aussi (`636f33f`) : `split-installer.mjs` ne prend plus, sans argument, que l'installateur de la version de `package.json` (vérifié à la main : version absente → sortie 1).
- **PKG-2** : traité : `docs/VERIFICATION_WINDOWS.md` réécrit (worktree et archive ZIP acceptés depuis `publish: null`, cause exacte, consigne `TMPDIR` pour Wine) ; preuves de la ligne `UC01.installation` du registre complétées.
- **PKG-3** : la cause exacte (jeton GitHub dans l'environnement et dépôt non détecté) est écrite dans `VERIFICATION_WINDOWS.md` ; aucun changement de code ; effet heureux noté : le compte et le nom du dépôt ne partent plus dans le paquet.
- **PKG-4** : gardé tel quel (R-42, réversible) : cas atteint seulement par `--entry-url` avec une requête ou par un import ; à revoir si une exécution sous Windows montre un défaut.
- **PKG-5, PKG-6** : points ouverts de la coordination, rattachés à P-7 et P-14 (refuser les options de plateforme dans `dist:linux` ; refuser un `directories.output` autre que `release`) ; non bloquants.
- **PKG-7** : seuil de temps de `xlsx-lignes-bornees.test.ts` sensible à la charge : test de la coordination (`b6eb29a`), à élargir au prochain passage s'il échoue dans `npm run verify`.
- **P-15** : reste ouvert.
- Exécution sous Windows non vérifiée ; UC-01 n'est pas clos par cette revue.
