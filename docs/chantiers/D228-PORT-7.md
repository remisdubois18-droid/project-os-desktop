# D228-PORT-7 — balayage de portabilité Windows des parcours de bout en bout, part 7 sur 8 (D-228)

Branche `claude/d228-port-7`, créée depuis la tête extraite `claude/scr-integration` (`c30e604`). Aucune exécution GitHub Actions, aucun Windows ici :
**rien de ce qui suit n'est prouvé sous Windows**. Les marques : **[certain]**, **[probable]**, **[hypothèse]**, « sans objet ».

## Fichiers attribués

300 fichiers : `LC_ALL=C ls tests/e2e/*.spec.ts` moins les cinq exclus de la liste qui sont des parcours
(`a2-documents-premier-projet`, `b1-visionneuse`, `documents-pdf`, `meetings-slide-page`, `meetings-slides`) — compte vérifié : 305 − 5 = **300**.
(Les autres exclus de la liste sont des essais unitaires et d'intégration, hors de cette part.) Plus cette fiche.

État de la recette Windows connu (D-226) : les parcours ont été joués dans l'ordre alphabétique jusqu'à ~527/668, soit environ jusqu'à
`team-setup`/`tl1-tableau-libre-dates` ; **jamais joués sous Windows** : `tl1…` à `workspace-lock` (≈ 45 fichiers de ma part, dont tous les `w3-*`, `w4-*`, `ux-*`,
`uc08-*`, `vault`). Les fichiers d'avant ont joué, avec 81 échecs dont les causes sont connues et corrigées sous Linux.

Méthode : balayage par motifs sur les 300 fichiers (`/tmp`, `spawn*`/`execFileSync`, `chmod`, `symlink`, `realpath`, `tmpdir`, `file://`, `process.platform`,
`Meta`/`Control`/`Alt`, `keyboard.press`, `setInputFiles`, `dialog`, glisser/coordonnées, `setViewportSize`, `\n`/`\r\n`, casse, noms interdits, `rename/rm/unlink`,
presse-papiers, variables `PROJECT_OS_*`/`POS_*`, `env:` des processus lancés), puis lecture du code appelé quand un motif touche le produit.
Motifs sans occurrence : `/tmp`, `symlink`, `realpath`, `setInputFiles`, `Meta`, `getuid` hors gardes, noms réservés Windows. Lecture complète de tous les fichiers : **non faite** (limite).

## Constats

### Parcours — corrigés (§ Corrections)

| # | Marque | Fichier:ligne (avant correction) | Règle / cause |
|---|---|---|---|
| C1 | **[certain]** (installé) | `a4-rappels`, `rappels`, `tl1-tableau-libre-dates`, `tl1b-rappels-cartes` (`launchWithFake`) | `src/main/main.ts:207` : `PROJECT_OS_FAKE_NOTIFICATION` est ignorée si `app.isPackaged`. Sur l'application installée le fichier du double de notification n'existe jamais : 15 essais qui lisent ce fichier échouent. |
| C2 | **[certain]** (installé) | mêmes fichiers + `sauvegarde-programmee` : `join(s.userData, 'settings.json')`, `join(poste.userData, 'backup', …)` | `src/main/main.ts:40` : `PROJECT_OS_USER_DATA` ignorée en empaqueté ; les réglages sont sous `<profil>\AppData\Roaming\Project OS` (même chemin que `vault.spec.ts:111`). `s.userData` n'existe pas : `ENOENT`/valeur absente. |
| C3 | **[probable]** | `extensions-host.spec.ts:66`, `print-port.spec.ts:47` : `node_modules/electron/dist/electron` | Le binaire se nomme `electron.exe` sous Windows ; le chemin sans extension repose sur la recherche d'extension de libuv. Chemin explicite sous Windows. |
| C4 | **[probable]** | `access-consequences-reach:37`, `connectors-equipe-bandeau:42`, `copie-partielle:40`, `d2a-kanban-etiquettes-filtres:944`, `fin-a-collaboration:42`, `uc08-copie-regle:41`, `team-setup:81` : `env: { PATH, POS_SYNC_* }` | Un processus Node lancé sous Windows sans `SystemRoot` perd Winsock / dossier temporaire. Le produit lui-même transmet `SystemRoot, TEMP, TMP…` à ce même point (`src/backend/point-admin/process.ts:74`, commenté « non vérifié sous Windows »). Les parcours transmettent maintenant `SystemRoot`, `TEMP`, `TMP` sous Windows seulement. |
| C5 | **[probable]** | `c2-moteur-reel.spec.ts:82,87` : `file.split('/').pop()` | `file` est un chemin `join(...)` : sous Windows `\`, le sélecteur `[data-recording="…"]` reçoit le chemin entier. `basename`. (L'essai est sauté sans `build/engine` ; il compterait si le moteur est préparé sur l'ouvrier.) |

### Parcours — [hypothèse] (non modifiés)

| # | Fichier:ligne | Hypothèse |
|---|---|---|
| H1 | `team-setup.spec.ts:528` | `execFileSync('sh', [generer-certificat.sh, …])` avec chemins Windows et `openssl` : l'essai d'intégration homologue `hosting-certificat.test.ts:24` est **sauté sous Windows** par choix (MC44-O-2, « rien n'a été essayé »). Le script porte `MSYS2_ARG_CONV_EXCL`. Si `sh`/`openssl` manquent sur le PATH de l'ouvrier, l'échec n'arrive qu'à la fin d'un long parcours. À décider avec le propriétaire : même saut qu'en intégration, ou essai réel. |
| H2 | `communications.spec.ts` (≈ l. 127, `toMatch(/^Objet : …\n\nBonjour Alice,/)`), `w3-3-reunion-assistee.spec.ts:478` | Le presse-papiers lu par `clipboard.readText()` peut porter `\r\n` sous Windows (écrit par `clipboard.write([new ClipboardItem(...)])`, `src/main/shell-handlers.ts:175`). Non établi ; si oui, c'est le comportement correct de Windows et l'essai devrait normaliser les fins de ligne. |
| H3 | `documents-dossier-partage.spec.ts:123` (`renameSync(share, coupe)` application ouverte) | Renommer un dossier tenu ouvert échoue sous Windows (`EPERM`). Aucun `fs.watch` dans `src/` : le produit ne tient pas de poignée, donc probablement sans effet ; l'antivirus de l'ouvrier peut en tenir une. |
| H4 | `w4-3-fenetres.spec.ts:68` | 30 000 `writeFileSync` : plafond de 300 s posé ; durée sous Windows (Defender) inconnue. |
| H5 | `v2-6-fermeture-fenetre.spec.ts:38,64` | `waitForEvent('close', { timeout: 2500 })` : limite de 2,5 s serrée sur un ouvrier lent. |
| H6 | `kanban-scroll.spec.ts:70-78` (`mouse.move` à `b.y + 140`, `t.y + 120`) | Coordonnées absolues sans l'aide `applyHostedDisplay` ; à 1008×663 la carte et la colonne d'arrivée restent visibles d'après la mise en page, non mesuré. |
| H7 | `d1a-kanban-ordre.spec.ts:156-174` | Glisser à la souris calé sur `innerHeight` : déjà aidé (`applyHostedDisplay`), non rejoué. |
| H8 | `extensions-host.spec.ts:96-99` | `chmodSync(root, 0o777)` / `0o644` : sans effet sous Windows (attribut lecture seule seulement) ; inoffensif. |

### Variables d'essai lues ou ignorées par l'application installée (`src/main/**`, `src/backend/**`)

Ignorées en empaqueté : `PROJECT_OS_DEV_URL`, `PROJECT_OS_USER_DATA`, `PROJECT_OS_WORKSPACES_DIR`, `PROJECT_OS_SIMULATE_ACL_FAILURE`, `PROJECT_OS_FAKE_NOTIFICATION`
(`main.ts:32,40,47,207,383,394`), `PROJECT_OS_NO_KEYRING` (`main.ts:405`), `POS_STT_ENGINE_DIR`, `POS_STT_WORKER`, `POS_STUB_*` (`localEngine.ts:65,73,111`),
`PROJECT_OS_ACCESS_JAVA` (`access.ts:44`), `PROJECT_OS_ACCESS_DIR` (`access.ts:23` : en empaqueté, `resources/access`), `PROJECT_OS_CONVERTER` (donnée de la consigne). Lue même installée : `POS_APP_VERSION` (`main.ts:261,390`, aucun parcours de ma part ne la pose).

Parcours dépendants : `PROJECT_OS_FAKE_NOTIFICATION` — 4 fichiers (C1, traités) ; `noKeyring` — `code-defaut-rattrapage`, `f3c-message-inconnu`, `fin-b2-transcription-externe`, `vault`, `w3-4-c`, `w3-4-d`, `w4-3-fenetres` : déjà gardés (D-226) ; `sauvegarde-programmee` : **non gardé** mais le parcours passe par `ensureTestVault` (coffre créé si absent, déjà utilisable sous DPAPI) : joué ; `POS_STT_*`/`POS_STUB_*` : 5 fichiers déjà sautés en empaqueté ; `PROJECT_OS_ACCESS_DIR` : `imports-access` déjà traité.

### Défauts du produit sous Windows

Aucun établi. (Demandes ci-dessous : une question, non un défaut.)

### Aides (part 0 : non modifiées ici)

Aucun défaut d'aide constaté. À noter : `passerEnEquipe` sur poste à coffre passe par le pont (annotation `D-226`, déjà écrite) ; les parcours qui l'utilisent ne prouvent pas « tout à l'écran » sous Windows.

## Corrections

Linux inchangé (aucune assertion ni branche Linux modifiée ; `git diff` relu). Sous Windows/installé :

- C1 : `a4-rappels`, `rappels`, `tl1-tableau-libre-dates`, `tl1b-rappels-cartes` — `test.skip(SANS_DOUBLE_NOTIFICATION, …)` en tête des 3 + 3 + 1 + 6 essais qui lisent le fichier du double ; motif : variable ignorée par l'application installée. Les essais « minuit application ouverte », « équipe » (compte limité, a4 et tl1b), « Cartes du tableau », focus, projet clos, « Me prévenir » restent joués installés (ils ne lisent pas ce fichier).
- C2 : constante locale `dossierReglages(s)` / `reglagesDuPoste(p)` = `<profil>\AppData\Roaming\Project OS` si `PROJECT_OS_E2E_EXECUTABLE`, `s.userData` sinon (`a4-rappels`, `rappels`, `tl1b-rappels-cartes`, `sauvegarde-programmee`).
- C3 : `extensions-host`, `print-port` : `electron.exe` sous `win32`.
- C4 : sept parcours : `...(process.platform === 'win32' ? { SystemRoot, TEMP, TMP } : {})` dans l'environnement du point.
- C5 : `c2-moteur-reel` : `basename`.

## Demandes

- **D1 (question au propriétaire, pas un défaut)** — H1 : `team-setup.spec.ts:528` lance `generer-certificat.sh` sous Windows alors que l'essai d'intégration homologue est sauté pour cette raison (`hosting-certificat.test.ts:24`, MC44-O-2). Proposition : trancher « même saut sous Windows » (cette fiche ne le fait pas : un saut cacherait la fin du parcours) ou « jouer et lire l'échec ».
- **D2 (produit, à vérifier — pas un défaut établi)** — `src/backend/point-admin/process.ts:73` commente « non vérifié sous Windows » la liste `SystemRoot, TEMP, TMP, HOME, USERPROFILE, LANG` : la recette Windows (`hosting`) le vérifiera ; aucun correctif à demander.

## Hypothèses

Voir H1 à H8 ci-dessus. Aucune n'est modifiée.

## Vérifications

Poste : Linux (conteneur), sans Windows ; Electron préparé par `scripts/ensure-electron.mjs`.

- `npm ci --ignore-scripts` + `node scripts/ensure-electron.mjs` : fait.
- `npm run typecheck` : **0 erreur** (après C1–C5).
- `node scripts/build.mjs` : build terminé.
- Parcours modifiés rejoués sous Linux : verts, voir ci-dessous.
- `POS_E2E_WINDOW=1008x663` : n'est lue que par les aides `helpers/kanban.ts`/`tl2-menus.ts` et quelques parcours ; les fichiers modifiés ne l'utilisent pas, passe non jouée.
- Rien n'est prouvé sous Windows ni sur l'application installée (`PROJECT_OS_E2E_EXECUTABLE` non jouée ici).

### Résultats exacts

Sous Linux, `node scripts/run-e2e.mjs` :
- `rappels`, `a4-rappels`, `tl1-tableau-libre-dates`, `tl1b-rappels-cartes`, `sauvegarde-programmee` : **26 réussis**, 0 échec.
- `extensions-host`, `print-port`, `c2-moteur-reel`, `access-consequences-reach`, `connectors-equipe-bandeau`, `copie-partielle`, `fin-a-collaboration`, `uc08-copie-regle` : **9 réussis, 2 sautés** (`c2-moteur-reel` sans `build/engine` ; `extensions-host` second essai sans `POS_E2E_SANDBOX_USER`, sauts d'avant).
- `team-setup`, `d2a-kanban-etiquettes-filtres` : **14 réussis**.
Aucun instable connu (`f1b`, `t6-inserer-colonne`, `w3-4-a2`) n'est dans les fichiers modifiés. Les branches Windows / installée ne sont pas jouées ici.


## Revue d'intégration (ORCH, D-229)

Revue adverse de la fusion des parts D228-PORT-0 à 7 (tête `06ea1dc3`), à partir du journal Vitest Windows du run 43643654092 (commit `949d7f71`, avant la fusion ; extrait de 4 999 lignes, 280 fichiers). « Réfuté » : l'essai d'origine est vert sous Windows sans la modification. Corrections faites dans l'arbre de correction D-229 ; le reste de cette fiche n'est pas réécrit.

- **C1 : 13 essais sautés, pas 15** (`a4-rappels` 3, `rappels` 3, `tl1-tableau-libre-dates` 1, `tl1b-rappels-cartes` 6). Après la revue, 12 : l'essai « équipe : un compte limité… » de `tl1b` est de nouveau joué sur l'application installée ; seules ses deux lectures du fichier du double de notification sont sous `if (!SANS_DOUBLE_NOTIFICATION)`.
- **C2 n'agit que sur `tl1b-rappels-cartes` et `sauvegarde-programmee`** : dans `a4-rappels` et `rappels`, `dossierReglages` n'est employé que par des essais que C1 saute.
- **C3 et C4 : non nécessaires** (libuv cherche aussi `.com` et `.exe` pour un exécutable sans extension ; libuv recopie du parent SYSTEMROOT, TEMP, PATH, USERPROFILE, WINDIR… quand l'environnement fourni ne les contient pas). Code gardé. La raison écrite de C4 (« Winsock perdu sans SystemRoot ») était fausse, et « même liste que le produit » aussi (`src/backend/point-admin/process.ts:74` transmet en plus HOME, USERPROFILE, LANG) : commentaire corrigé dans team-setup et ajouté dans les six autres parcours (« redondant sous Node, libuv les ajoute ; explicite par prudence » : vrai de SystemRoot et TEMP ; TMP n'est pas dans la liste que libuv recopie, sans effet puisque `os.tmpdir()` lit TEMP d'abord). D1 : la sortie d'erreur captée ne porte rien pour l'étape `openssl req`, que le script fait taire ; retirer ce `2>/dev/null` relève de `deploy/` (non fait).
- **D1 : tranché par ORCH.** `team-setup.spec.ts` reste joué sous Windows, sans saut. L'essai commence par une assertion (pas un saut) que `sh -c "openssl version"` rend 0, avec un message qui dit la cause ; `generer-certificat.sh` est lancé avec `stdio: ['ignore', 'pipe', 'pipe']` et `encoding: 'utf8'`, pour que l'erreur levée porte la sortie d'erreur du script.
