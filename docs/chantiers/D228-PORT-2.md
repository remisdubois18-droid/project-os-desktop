# D228-PORT-2 — balayage de portabilité Windows des essais, part 2 sur 8 (D-228)

Branche `claude/d228-port-2`, tête `claude/scr-integration` (`c30e604`). Part : 251 fichiers Vitest de `tests/integration/`, de `f1a-sans-migration.test.ts` à `sm33-durees-etapes.test.ts`, hors exclus (compte vérifié : 251).

**Limite générale** : aucun Windows n'est disponible ici et aucune recette GitHub Actions n'a été lancée. **Rien de ce qui suit n'est prouvé sous Windows.** Les marques sont **[certain]** / **[probable]** / **[hypothèse]** / sans objet ; elles sont déduites de la lecture des essais et du code du produit, et de règles de Node et de Windows. « Certain » veut dire « certain par la règle », pas « observé ».

**Méthode** : balayage par motifs (chemins avec `/`, `/tmp` `/proc` `/etc` `/home`, `sh`/`bash`, `mkfifo`/`unshare`/`openssl`, `chmod`, `0o…`, `mode &`, `getuid`, `process.kill` et signaux, `symlink`, `realpath`, `tmpdir`, `process.platform`, `\n`/EOL, `TZ`, noms réservés, `rmSync`/`renameSync`/`truncateSync`) sur les 251 fichiers, puis lecture des passages touchant le système de fichiers, les processus, les chemins ou le temps, et du code `src/` appelé. Le travail a été réparti entre six relecteurs (un sixième de la part chacun) ; le responsable a traité lui-même les quatre fichiers à noms réservés et a relu le diff complet. Les fichiers sans motif n'ont pas été lus ligne à ligne : voir « Limites de lecture ».

## Fichiers attribués

251 fichiers (liste calculée par la commande de la consigne). 14 sont modifiés ; les 237 autres n'appellent aucune correction.

Modifiés : `f1b-liste`, `f1b-sans-regression`, `f2-depot`, `f2-liste`, `f3-donner`, `f3b-fin-forge`, `f3d-retour-lecture-seule`, `imports`, `imports-access-leftover`, `imports-replication-deux-postes`, `meetings-attachments`, `sec2e-invite`, `sm21-mise-a-jour`, `sm29-publication-modeles` (tous `tests/integration/*.test.ts`), plus cette fiche. Aucun fichier de `src/`, `tests/helpers/`, `tests/e2e/`, des aides, des exclus, de `.github/`, `scripts/` ni de configuration n'est touché.

## Constats

### A. Essais dont l'hypothèse Linux est dans l'essai (corrigés)

| # | Fichier:ligne | Marque | Règle | Constat |
|---|---|---|---|---|
| 1 | `f1b-liste.test.ts:55-56`, `f1b-sans-regression.test.ts:97`, `f2-liste.test.ts` (liste des noms non portables), `f3b-fin-forge.test.ts:139` | [probable] | Noms réservés (`CON`, `NUL`, `AUX`… même avec extension) : périphérique, rien n'est créé, l'ouverture sans console peut échouer ; `a:b.posprojet` écrit le flux `b.posprojet` du fichier `a` ; point final retiré (`fin.posprojet.` devient `fin.posprojet`, un nom valide qui est une vraie copie du retour) ; `x.posprojet:flux` crée `x.posprojet` vide | L'écriture de ces noms peut lever une exception, ou créer un autre fichier que celui prévu : le décompte `ignored` de `f2-liste` et le nombre de messages de `f3b-fin-forge` ne valent plus |
| 2 | `f3d-retour-lecture-seule.test.ts:53` | [certain] | `documents.pathToOpen` rend le fichier de version, écrit en `0o444` par le produit (`documents/service.ts:2319`, `:2327`) : attribut lecture seule, `writeFileSync` en EPERM même pour un administrateur | L'essai écrit « hors application » dans ce fichier ; sous Linux il ne passe que parce que le conteneur est root |
| 3 | `sm29-publication-modeles.test.ts` (`appendFileSync` ×2, `rmSync`) | [certain] | Même règle : version publiée en `0o444` (`documents/service.ts:1405`) | `appendFileSync` en EPERM sous Windows |
| 4 | `imports.test.ts:180` | [certain] | `AUX` est un nom de périphérique, même avec extension | `writeLegacy('aux.csv')` ne crée pas le fichier source |
| 5 | `sm21-mise-a-jour.test.ts:200`, `:223` | [probable] | `readTechLog()` est du JSONL (`tech-log.ts:99`) : les `\` d'un chemin Windows y sont doublés | `not.toContain(directory)` serait toujours vrai : l'essai ne prouvait plus l'absence de chemin |
| 6 | `imports-replication-deux-postes.test.ts:92`, `imports-access-leftover.test.ts:156`, `:169`, `meetings-attachments.test.ts:134` | [certain] pour la règle, assertion vacuante (pas un échec) | Même règle JSON ; `env.root.split('\\')[0]` ne donne que `C:` sous Windows | Une fuite de chemin local ne serait pas vue |
| 7 | `sec2e-invite.test.ts:313` | [probable] | Un cadre de `new Error().stack` peut porter des `\` ; le test cherche `modules/extensions/` | `thrown` resterait à 0 et `toBeGreaterThan(0)` échouerait. Je n'ai pas pu vérifier le séparateur rendu par Vitest 5.1.0 |

### B. Gardes Windows déjà justes, complétées (pas de correction d'échec)

`f2-depot.test.ts:65-80` et `f3-donner.test.ts:42` : `skipIf(windows)` / `process.platform !== 'win32'` justes (pas de `umask` ni de mode `0640`/`0600` sous Windows) ; la branche Windows n'affirmait rien. Ajouts : essai-témoin Windows et `else` Windows (`mode & 0o222 !== 0` : le fichier déposé n'est pas en lecture seule).

### C. Hypothèses (rien modifié)

- `sm22-revue-g37.test.ts:106-127` : `process.env.TZ = 'Europe/Paris'` affecté à l'exécution, attendu « 14/11/2026 » ; le runner est en UTC, l'effet de l'affectation de `TZ` sous Windows n'est pas établi (produit : `obligations.ts:844-849`, jour local). Mêmes affectations hors part dans `cal-pret-echeance-serveur.test.ts:17-23` et `cal-d-integration.test.ts:21-26`. À trancher une fois, sur la recette ; correction possible : saut avec témoin ou horloge injectée.
- `point-package.test.ts:168-190` et `hosting.test.ts:422-430` : dépendent de `sh` et `openssl` de Git sur le PATH (script avec `MSYS2_ARG_CONV_EXCL`) ; cas « openssl présent, sh absent » échouerait.
- Renommage ou retrait d'un dossier avec un fichier encore ouvert (EBUSY/EPERM) : `module-hooks.test.ts:282`, `f3-donner:215-218`, `f3-rendre:78-81`, `f3b-fin-api:105`, `f3b-fin-mesure:27`, `f3c-message-inconnu:119`/`:71`, `recordings.test.ts:93-96` et ses essais de capture ; libuv ouvre avec `FILE_SHARE_DELETE`, donc probablement sans effet.
- `rmSync` récursif d'arbres en `0o400`/`0o444` : `local-transcription:71`, `module-hooks:13`, `journal-csv-libelles:34` (`tests/helpers/backend.ts:41` signale un refus sous le Node d'Electron, non établi sous Node 24).
- Bornes de temps en millisecondes, non mises à l'échelle du profil lent : `imports-bornes-csv.test.ts:37`/`:94` et `imports-formats-extra.test.ts:141` (`toBeLessThan(3_000)`, alors que `scaledBound` existe), `pil-voir-tout.test.ts:190-210`, `f1a-volumineux.test.ts:27-31`/`:44` (`< 2000 ms`), `sec2c-journal.test.ts:305` (5 s).
- Fichiers « creux » par `truncateSync` (NTFS : réellement alloués, coût en temps et en disque) : `point-reouverture-versions.test.ts:111` (128 Mio), `meetings-edge.test.ts:142` (100 Mo), `f2-liste:181`, `f1b-liste:78`.
- Chemin de plus de 260 caractères : `recordings.test.ts:208-212` (Node préfixe `\\?\`, en principe sans effet).
- Fixtures comparées octet pour octet hors `.gitattributes` : `docs/packs/*.pack.json` (`scr-p-pack.test.ts:146-147`), `tests/fixtures/studio-reference/*.json` et `espace-reference/contenu.json` (`sm02-*:60`/`:46`). Sans effet sur le runner (`autocrlf false`, fichiers en LF aujourd'hui) ; échec possible sur un poste en `autocrlf=true`. Proposition : y ajouter `text eol=lf` (`.gitattributes` n'est pas attribué ici).
- Course de temps `recordings.test.ts:233`/`:254` (boucle de 5000 `setImmediate`), refus `ECONNREFUSED` plus lent (`providers-message-garde.test.ts:173`), `readFileSync` de fichiers SQLite ouverts (`f1b-cle:18-20`, `g42-revue-sm35:208-212`), profondeur de pile (`sm04-garde-entree`).

### D. Sans objet notable (gardes déjà justes ou comportement correct sous Windows)

`hosting.test.ts:406` (`/proc`, `skipIf` Linux), `files-remove-tree-montage-reel` (`skipIf(!LINUX)`), `ouverture-non-bloquante` (`mkfifo`, POSIX seul), `hosting-certificat` (`runnable` exclut win32), `point-package.test.ts:103-132` (SIGTERM/SIGKILL = `TerminateProcess`, garde `win32` correcte), `hosting`/`hosting-verrou-lent`/`sm21-restauration-studio` (`process.kill` SIGKILL, verrou repris par `process.kill(pid, 0)`), `sec-e4-copie-partage` (jonction + saut EPERM), `sec-ouverture-programmes` (points et espaces finaux), `packs.test.ts:258` et `point-reouverture-versions:204-212` (`0o444` = READONLY), `f2-liste:217` et `f2-depot:270` (`chmod 0o000`/`0o555` sautés sous Windows). Les symlinks se créent (administrateur) ; le produit les refuse par `lstat`.

## Corrections

14 fichiers ; la branche Linux est identique (mêmes assertions, même force), vérifié à la relecture de `git diff c30e604` : seules des lignes sont ajoutées, sauf `f3d` (une ligne `import` élargie), `sm21`/`sm29` (appels remplacés par la même opération précédée d'un `chmod`/liste étendue) et le titre de l'essai `aux.csv` (`it` devient `it.skipIf(win32)`).

- Constat 1 : les écritures de noms réservés sont enveloppées d'un `try/catch` qui ne rattrape rien hors Windows (`if (process.platform !== 'win32') throw e`) ; `f2-liste` recalcule sous Windows `expected` d'après les entrées réellement présentes (tout ce qui n'est pas `valide.posprojet` reste ignoré et compté, la branche Linux garde son décompte exact) ; `f3b-fin-forge` ne tente pas sous Windows `fin.posprojet.` et `x.posprojet:flux` (noms normalisés par NTFS, non éprouvables tels quels).
- Constats 2 et 3 : `chmodSync(…, 0o644)` avant l'écriture ou le retrait (aide `modifiable()` dans `sm29`). C'est ce que ferait une modification hors application.
- Constat 4 : l'essai d'origine est sauté sous Windows (motif en commentaire) ; un essai-témoin sans condition éprouve la même règle avec un nom que Windows accepte (`suivi   projet.csv` rangé sous `suivi projet.csv`, octets identiques, `backup.create` réussi).
- Constats 5 et 6 : ajout de la forme JSON échappée (`JSON.stringify(x).slice(1, -1)`) ; les contrôles d'origine sont gardés.
- Constat 7 : `caller.replace(/\\/g, '/')` avant `includes`.
- Partie B : essai-témoin Windows (`skipIf(!windows)`) et `else` Windows.

Un essai-témoin Windows lisant la ligne de commande du point par WMI (`Get-CimInstance`) avait été proposé pour `hosting.test.ts` ; **retiré** : il n'était exécutable nulle part ici et un essai jamais joué ne doit pas entrer dans la recette payante sans éprouvé préalable. Proposé en Demande 3.

## Demandes

1. **[probable, lecture seule] `workspace.close` ne ferme pas les écrivains de capture audio.** `src/backend/modules/recordings/service.ts:214` (table `writers`), `:696-697`, `:766`, `:894` ; `src/backend/util/files.ts:201-282` (le descripteur de `open(partialPath, 'wx')` n'est fermé que par `finish` ou `abort`) ; aucun hook de fermeture dans `recordings/index.ts` (seul `markInterruptedCaptures()`, `:127`). Scénario : démarrer une capture puis fermer l'espace. Sous Windows un fichier `.project-os-partial` tenu ouvert peut empêcher de déplacer ou supprimer le dossier de l'espace (libuv ouvre en `FILE_SHARE_DELETE`, ce qui peut l'éviter). Preuve : lecture du code et essais `recordings.test.ts:1206-1235`, `:1299-1370`, `:1429-1465`. Correctif proposé : à la fermeture de l'espace, `abort({ keepPartial: true })` sur chaque écrivain.
2. **Aide `tests/helpers/journal-technique.ts:17-19`** (part 0) : `INJECTION.cheminWindows` a des `\` simples ; dans un journal JSON ils sont doublés, donc `not.toContain(cheminWindows)` est vacuant sous Windows (`expectNoSensitive` reste utile par les morceaux `Users`, `secret.docx`, `/home/`). Correctif : tester aussi `JSON.stringify(v).slice(1, -1)`.
3. **Aide `tests/helpers/sm19-modeles.ts`** (part 0) : `modelePublie()` rend des versions en `0o444` ; tout essai qui modifie ces fichiers doit lever la protection ; un utilitaire commun serait préférable. `tests/helpers/backend.ts:23-37` : `makeApp` passe `codeRequirement: 'off'`, pas les `new BackendApp` directs (écart de profil, pas Windows). Témoin Windows de `hosting.test.ts:406` (WMI) à écrire et à éprouver une fois sous Windows.
4. Autres demandes hors part : `.gitattributes` (constats de la section C) ; `sec-replay-noyau-identifiants.test.ts:90-92` écrit hors de l'espace sans nettoyage (identique sous Linux).

Aucun défaut du produit n'a été prouvé ; la Demande 1 est une lecture de code.

## Hypothèses

Voir la section C des Constats (toutes sans modification).

## Vérifications

Exécutées dans le conteneur Linux (root, Node du dépôt) :

- `npm ci --ignore-scripts` puis `node scripts/ensure-electron.mjs` : faits.
- `npm run typecheck` : **0 erreur** (`tsc -p tsconfig.node.json && tsc -p tsconfig.web.json`).
- Fichiers modifiés rejoués verts un à un par leur relecteur (par exemple : `f2-liste`, `f1b-liste`, `f1b-sans-regression`, `f3b-fin-forge` : 50 réussis, 2 sautés ; `f2-depot` et `f3-donner` : 48 réussis, 2 sautés ; `f3d` : 11/11 ; `imports` et `meetings-attachments` : 23/23 ; `sec2e-invite` : 10/10 ; `sm21-mise-a-jour` et `sm29` : 9 réussis).
- `imports-access-leftover.test.ts` : 6 essais sautés (composant Access non préparé ici) : **la correction de ce fichier n'a pas été exécutée**, même sous Linux.
- Part entière rejouée une fois à la fin : voir le résultat exact ci-dessous.
- Le témoin Windows ajouté dans `f2-depot.test.ts` est sauté sous Linux : **non éprouvé**.

Résultat exact de `npx vitest run` sur les 251 fichiers de la part (Linux, root, 296 s) : **250 fichiers réussis, 1 sauté (`imports-access-leftover`, composant Access non préparé), 0 échec ; 2 077 essais réussis, 61 sautés (2 138)**. Aucun des échecs connus du conteneur (`formats-matrix`, `documents-one`, `formats-pieces`, `one-wasm-*`) ne figure dans la part : ils sont exclus.

### Limites de lecture

Les relecteurs n'ont pas lu chaque fichier ligne à ligne : tous ont été balayés par motifs, les passages fichiers, processus, chemins et temps lus, mais pas le reste. Non lus ligne à ligne (balayage par motifs et zones citées seulement) : `recordings-shares`, `recordings`, `recordings-excerpts`, `providers-*` volumineux, `scr-p-pack`, `portfolio-perf`, `portfolio-bench*`, `klibre-deux-postes`, `pil-voir-tout`, `meetings-*` (hors passages cités), `point-balayage*`, `sm04-garde-entree`, `sm06`, `sm07-*`, `sm08`, `sm10`, `sm11-deux-postes`, `sm14-points`, `sm15`, `sm17-*`, `sm19-modele-herite`, `sm20-*`, `sm22-*`, `sm23-*`, `sm26-parite-attendus`, `sm30`, `sm33`, `sec2a-portefeuille-totaux`, `sec-imports-oracle`, `f1b-fabrication`, `f1b-verification-forgee`, `f1b-reconnaissance`, `f3-gardes-usage`, `f3-mise-a-jour*`, `f3-relais-table`, `f3-reprendre`, `f3b-deux-postes`, `f3b-fin-deux-postes`, `f3b-fin-sans-effet`, `f3b-garde-*`, `f3b-gestes`, `f3b-trace-resume`, `finance`, `g38`, `g39`, `g46`, `history-amont`, `imports-access`, `imports-replication-durcissement`, `formats-dotx`. Un défaut qui ne passe par aucun des motifs de balayage peut y subsister.

Décisions encore ouvertes : traitement de la Demande 1 (produit) ; `TZ` à l'exécution sous Windows (constat C, à observer à la recette) ; fixtures à ajouter à `.gitattributes`.


## Revue d'intégration (ORCH, D-229)

Revue adverse de la fusion des parts D228-PORT-0 à 7 (tête `06ea1dc3`), à partir du journal Vitest Windows du run 43643654092 (commit `949d7f71`, avant la fusion ; extrait de 4 999 lignes, 280 fichiers). « Réfuté » : l'essai d'origine est vert sous Windows sans la modification. Corrections faites dans l'arbre de correction D-229 ; le reste de cette fiche n'est pas réécrit.

- **Constat 1 (noms réservés) : réfuté.** `f2-liste.test.ts` est vert sous Windows dans sa forme d'origine (journal, ligne 3389) : `CON.posprojet`, `a:b.posprojet`, `nom .posprojet`, `nom..posprojet.` y sont écrits sans erreur et le décompte exact d'origine passe. Corrections retirées : `f2-liste` (décompte exact d'origine), `f1b-liste` et `f1b-sans-regression` (plus de `try/catch` qui avalait sous Windows l'échec d'écriture de `CON.posprojet` et `a:b.posprojet`), `f3b-fin-forge` (plus de `continue` sur `fin.posprojet.` et `x.posprojet:flux` : l'écriture y est déjà dans un `try/catch`). `f1b-*` et `f3b-fin-forge` ne figurent pas dans l'extrait du journal : leur retour à la forme d'origine s'appuie sur `f2-liste`, qui écrit les mêmes noms par le même `writeFileSync`. Simulations dans des copies (`process.platform` à « win32 ») : `f3b` tentait 3 noms au lieu de 5 ; `f1b-*`, avec une écriture rendue impossible (dossier `CON.posprojet` posé avant), restaient verts en avalant l'échec, la forme rendue le dit (EISDIR, rouge).
- **Constat 4 (`aux.csv`) : réfuté.** Essai vert sous Windows sans modification (journal, ligne 209). `it.skipIf(win32)` et son commentaire retirés ; l'essai-témoin `suivi   projet.csv` est gardé. Simulation : la forme de la fusion sautait l'essai sous « win32 », la forme rendue le joue.
- **Constat 7 (`sec2e-invite`) : réfuté.** Fichier vert sous Windows sans modification (journal, lignes 2048-2058 ; essai « port des invités qui lève », ligne 2056). La normalisation des `\` est sans objet ; gardée, neutre.
- **Constat 6, `meetings-attachments.test.ts:134` : ajout redondant.** Sous Windows, `env.root.split('\\')[0]` vaut la lettre du lecteur (« C: »), préfixe du chemin brut comme de sa forme JSON : si la chaîne ne la contient pas, elle ne contient aucune des deux. Les deux contrôles ajoutés n'ajoutent rien ; gardés, neutres (fichier vert sous Windows, journal ligne 3035).
