# D228-PORT-5 — balayage de portabilité Windows des essais, part 5 sur 8 (D-228)

Tête : `claude/scr-integration` (c30e604). Branche : `claude/d228-port-5`. **Rien n'est prouvé sous Windows** : analyse statique et rejeu sous Linux ; chaque constat garde sa marque.

## Fichiers attribués

251 fichiers Vitest (214 `tests/unit/`, 37 `tests/unit-web/`), de `tests/unit-web/ux-icones.test.ts` à `tests/unit/g46-pluriels-extensions-delegation.test.ts`, hors exclus ; compte vérifié (251) par la commande de la consigne. Traitée en quatre lots lus par des relecteurs distincts ; modifiés : 5 essais (voir Corrections).

## Constats

- **[certain]** `tests/unit-web/w4-4-confirmations.test.ts:19`, `tests/unit-web/w5-1-gardes-navigation.test.ts:21` : `new URL('file:///D:/…').pathname` rend `/D:/…` ; Node sous Windows refuse ce chemin (ENOENT).
- **[probable]** `tests/unit/corr-audit-47-temporaire-prive.test.ts:78` : `describe.skipIf(windows)` sautait aussi deux essais « plus aucun reliquat » indépendants des modes POSIX.
- **[probable]** `tests/unit/formats-excel-contrat.test.ts:193`, `tests/unit/formats-excel-supervision.test.ts:117` : saut `skipIf(WIN)` inutile, l'ouvrier est administrateur (D-226), le lien de fichier y est créé ; le produit refuse par `lstat().isSymbolicLink()` (`excel-contract.mjs:40`, `export-publication.mjs:15`).
- Sans objet (lus) : le reste des fichiers (déjà portés : jonctions, `skipIf` POSIX, `path.win32`, `split('\\')`, LF garanti par `core.autocrlf false` du workflow, chemins fictifs jamais accédés). Détail par lot ci-dessous.

### Détail des lots

#### Lot 00
- tests/unit-web/w4-4-confirmations.test.ts:19 et tests/unit-web/w5-1-gardes-navigation.test.ts:21 — **[certain]** `new URL('file:///D:/a/…').pathname` rend `/D:/a/…` ; Node sous Windows refuse ce chemin (`readdirSync` ENOENT : `\D:\a` n'est pas un chemin valide). Les essais « zéro window.confirm » et les lectures de sources échoueraient.
- tests/unit/acl-ntfs.test.ts — sans objet : déjà conçu pour Windows (`WIN`, `system32()`, `skipIf(WIN)` du faux poste, `removeTestTree` avec reprises) ; flux simulé sous POSIX seulement.
- tests/unit/appvault.test.ts:386-407 (dev/ino/mtime figés par `utimes`) — sans objet (conçu depuis le constat Windows, `ino` stable en NTFS pour une écriture sur place).
- tests/unit/a4-rappels-notification.test.ts:151-186, a5-projet-corbeille-migration.test.ts:19 — sans objet (`tmpdir()` + `join`, aucun chemin comparé à une chaîne ; `AppSettingsStore` ne normalise pas les chemins `/x`, `src/backend/app/settings.ts`).
- tests/unit/a5-projet-corbeille-domaine.test.ts:47-49 — sans objet (`join`, chemins normalisés `\`→`/` avant comparaison, `readFileSync` relatif au cwd).
- tests/unit/access.test.ts:415, access-paths-win32.test.ts — sans objet (chemins fictifs POSIX et `C:\` gérés, `path.win32` explicite).
- Autres fichiers (unit-web jsdom, règles d'accès, contrats) : aucun motif d'accès système ni de plateforme ; sans objet.


#### Lot 01
- Aucun [certain] ni [probable] trouvé.
- backup-dossier-synchronise:73 : lien symbolique réel déjà `runIf(platform !== 'win32')` ; les autres cas injectent `platform` (`win32`/`posix` de node:path dans `synced-folder.ts:69-70`) : sans objet. :124 `win32.resolve('OneDrive','x')` donne un chemin à lecteur sous Windows, la variable relative reste ignorée (`synced-folder.ts:109`) : sans objet.
- bounded-file:23,41 (O_NOFOLLOW, mkfifo) : déjà `skipIf(win32)`. utimes sur descripteur ouvert (:32-37) : permis par NTFS.
- check-boundaries, b1-portee-pdfjs : le script découpe par `sep` (`check-boundaries.mjs:92-93`) et les messages assertés sont des textes de règle, pas des chemins : sans objet.
- check-package*.test : messages passés par `posix()` (`check-package.mjs:53,143,148`) ; `resolvePackageDir` = realpath (nom 8.3 de %TEMP%) utilisé des deux côtés par le produit : sans objet.
- aud-*, backend-dispatcher-prive, capture-declarations, cal-mots-depart : lisent `src/` avec `split('\n')` ; fins de ligne LF garanties par `core.autocrlf false` du workflow ; les docs lus ont déjà `.replace(/\r\n/g,'\n')` : sans objet.
- cal-* : aucune API de date locale (getHours, TZ, toLocale, Intl) : sans objet. backup-format:66 `toLocaleString('fr-FR')` dans un titre seulement.
- backup-posenc-fuzz:509-531 (ino, mtimeNs, date figée) : écrit pour NTFS déjà (writeFileSync tronque en place, utimes) : sans objet.


#### Lot 02
- corr-audit-47-temporaire-prive.test.ts:78 [probable] : `describe.skipIf(windows)` sautait aussi les 2 essais « plus aucun reliquat » (fin de réception, échec du point), qui ne dépendent pas des modes POSIX. Règle : sous Windows les modes `st.mode & 0o777` ne reflètent pas les ACL (seul READONLY), mais l'absence de reliquat est vérifiable.
- check-package.test.ts:134 [hypothèse] : `symlinkSync('/etc/hostname', …)` (cible Linux inexistante sous Windows) ; lien pendant créé en fichier (admin, vu D-226) ; `lstat` suffit au contrôle (check-package.mjs:143). Non modifié.
- controle-chevauchements-branches.test.ts [hypothèse] : dépôt git réel en %TEMP% (8.3), `git` de Git for Windows ; `--racine dir` non comparé en chaîne. Non modifié.
- documents-xlsb*.test.ts, dist-dossier-perime.test.ts, documents-one.test.ts, contrat-k14-rejeu.test.ts:~175 : déjà portés (jonction, `split('\\')`, skipIf POSIX/linux, `removeTreeSync`) : sans objet.
- Autres 50 fichiers : logique pure ou lecture de sources en LF (autocrlf=false du workflow) ; `/tmp/...` de contrat-c5, dispatcher-journaliser-sous = chaînes d'entrée, sans accès disque : sans objet.


#### Lot 03
- tests/unit/formats-excel-contrat.test.ts:193 (« refuse un lien final ») — [probable] saut inutile sous Windows (`it.skipIf(WIN)`) : l'ouvrier est administrateur (D-226), `symlinkSync` de fichier y réussit ; `readEvidence` (scripts/qualification/formats/excel-contract.mjs:40-41) refuse par `lstat().isSymbolicLink()`, vrai pour un lien de fichier NTFS.
- tests/unit/formats-excel-supervision.test.ts:117 (« refuse un lien final ») — [probable] même cause ; `assertOrdinaryAncestors` (export-publication.mjs:15-16) refuse par `lstat().isSymbolicLink()`.
- tests/unit/formats-excel-supervision.test.ts:~154 (« lien symbolique suivi parmi les sources ») — [hypothèse] reste sauté sous Windows : il faut que Git for Windows range un lien (`core.symlinks`, non garanti) ; non modifié.
- tests/unit/external-process.test.ts:55-62 — [hypothèse] `process.cwd()` de l'enfant comparé à `cwd` = `mkdtemp(tmpdir())` en nom court 8.3 (`RUNNER~1`) : Windows rend normalement le répertoire tel que passé à CreateProcess, non vérifié.
- tests/unit/formats-private-tmp.test.ts:22-24 — [hypothèse] observation par `fs.watch` d'un dossier créé puis retiré aussitôt (ReadDirectoryChangesW) ; attendu fiable, non vérifié.
- Sans objet (déjà portables, lus) : files.test.ts (mode, `0o222` lecture seule = attribut READONLY, POSIX gardé, ligne 161 vrai sous Windows : libuv rend 0o444), files-remove-tree*.test.ts (jonction, `skipIf` non-Linux pour octets Latin-1, `removeTreeSync` sans `rmSync`), files-ancetres.test.ts (jonction, saut sur EPERM, `requireTrustedAncestry` null sous win32 d'après util/files.ts:376), formats-excel-production (jonction node_modules, `git -c core.autocrlf=false`), formats-robustesse-8 (chemins via `join`/JSON.stringify), extensions-code (sonde simulée, plateformes passées en paramètre), formats-tiers (`.gitattributes ** -text`), f1a/f2/f3/g42/g46 (chaînes pures, `\n` internes), f2-nom-reglages (chaînes opaques `/espaces/a`, aucune normalisation dans settings.ts).


## Corrections

- `w4-4-confirmations`, `w5-1-gardes-navigation` : `.replace(/^\/(?=[A-Za-z]:)/, '')` sur `RENDERER` ; valeur inchangée sous Linux.
- `corr-audit-47-temporaire-prive` : `describe.skipIf` → `describe` + `it.skipIf(windows)` sur le seul essai des modes 0700/0600 ; assertions inchangées.
- `formats-excel-contrat`, `formats-excel-supervision` : le lien est créé ; sous Windows seulement, saut motivé si EPERM/EACCES ; assertions Linux inchangées.

## Demandes

Aucune : aucun défaut du produit constaté sous Windows (`src/` non modifié).

## Hypothèses

- `acl-ntfs` : essais réels sous `%TEMP%` en nom 8.3 (probable).
- `audit-data-lock.test.ts:71-78, 126-129, 24/144` : fichier de verrou ouvert que `acquire` remplace ; course d'un enfant « ancien protocole » ; `SIGKILL` traduit en TerminateProcess.
- `check-package.test.ts:134` : lien vers `/etc/hostname` (cible absente sous Windows ; `lstat` suffit).
- `controle-chevauchements-branches` : dépôt git réel en `%TEMP%` 8.3.
- `formats-excel-supervision` (~154) : lien rangé par Git, dépend de `core.symlinks` ; `external-process:55-62` : `cwd` en 8.3 ; `formats-private-tmp:22-24` : `fs.watch`.
- Défaut éventuel d'aide : aucun relevé.

## Vérifications

- `npm ci --ignore-scripts` + `ensure-electron` ; `npm run typecheck` : 0 erreur.
- Chaque lot rejoué : 58 (474 réussis, 17 ignorés), 67 (964, 4 ignorés), 62 (928), 64 (864).
- Ma part entière rejouée à la fin (`npx vitest run` des 251 fichiers) : **251 fichiers réussis, 3230 essais réussis, 21 ignorés**, 0 échec.
- `git diff` relu : aucune assertion Linux modifiée. Aucune exécution GitHub Actions ; `.github/recette-windows.demande.json` intact.


## Revue d'intégration (ORCH, D-229)

Revue adverse de la fusion des parts D228-PORT-0 à 7 (tête `06ea1dc3`), à partir du journal Vitest Windows du run 43643654092 (commit `949d7f71`, avant la fusion ; extrait de 4 999 lignes, 280 fichiers). « Réfuté » : l'essai d'origine est vert sous Windows sans la modification. Corrections faites dans l'arbre de correction D-229 ; le reste de cette fiche n'est pas réécrit.

- **`formats-excel-supervision.test.ts:112` : commentaire périmé corrigé.** « lien de fichier hors Windows seulement » devient « lien de fichier joué partout, saut motivé sous Windows seulement si le privilège manque » (ce que fait l'essai suivant depuis cette part).
- **`corr-audit-47-temporaire-prive.test.ts` : contrôle positif ajouté.** Les deux essais « plus aucun reliquat », seuls joués sous Windows, vérifient d'abord qu'un fichier temporaire a bien été vu pendant la réception : sans ce contrôle, un temporaire écrit ailleurs que là où l'essai regarde les laissait verts à vide (mutation des préfixes cherchés : rouges avec le contrôle, verts sans lui ; annulée). Vrai sous Linux (3/3).
- **`w4-4-confirmations`, `w5-1-gardes-navigation` : `fileURLToPath`.** L'expression régulière de cette part (barre initiale retirée devant une lettre de lecteur) marchait pour `D:\…` mais pas pour un dossier partagé (`\\serveur\…` : l'hôte est perdu) ; remplacée par `fileURLToPath`, comme `t12-sans-methode-cachee` (part 3) et `t11-balayage` (part 6).
