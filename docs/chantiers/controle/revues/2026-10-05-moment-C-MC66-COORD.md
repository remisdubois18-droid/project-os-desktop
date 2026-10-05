# Revue : branche de la coordination coord-ec59 (EC-59, EC-60)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.
- Date : 2026-10-05, de 07:58Z à 08:15Z environ. Relecteur : `coord` (moment C MC66).
- Tête vérifiée : branche locale `coord-ec59`, commit `0d829be` (2026-10-05T07:56:05Z), base : assemblage `f76fbd9`. Un seul commit.
- Worktree jetable détaché : `$SP/rv66-coord` (retiré à la fin). Essais : `$SP/gen/mc66/essais-coord.txt`. Sonde non versionnée : copie dans `$SP/gen/mc66/coord-sonde.test.ts.txt`.
- Origine : recette Windows du 2026-10-05 (`0fc58b7`), écarts M6 et W2 ; tri `docs/qualite/recette-windows-2026-10-05-suites.md` ; `docs/coordination/ECARTS.md` EC-59 et EC-60.
- Légende : [V] vérifié (commande ou ligne de code), [H] hypothèse, [P] proposition.

## Commandes et résultats exacts

| N° | Commande | Résultat |
|---|---|---|
| 1 | `git diff --stat f76fbd9 0d829be` | 9 fichiers, +413 −133 : `action-labels.ts` (noyau, nouveau ; interface réduite à une ré-export), `audit.ts`, `fs-failure.ts` (nouveau), `manager.ts`, deux essais, registre, fiche A |
| 2 | `diff <(git show f76fbd9:src/renderer/features/projects/action-labels.ts) src/core/journal/action-labels.ts` | Seul le commentaire d'en-tête diffère (lignes 2 à 4 de l'ancien, 2 à 5 du nouveau). Tables et fonction identiques. Mêmes exports : `ACTION_LABELS`, `KIND_ACTION_LABELS`, `MODULE_ACTION_LABELS`, `journalActionText` |
| 3 | `npx vitest run --no-cache` sur `journal-csv-libelles`, `workspace-chemin-long`, `workspace`, `workspace-lock`, `audit`, `audit-lignes-poste` et `tests/unit-web/history-libelles` (seul fichier de `git grep -l history-text tests` qui essaie l'historique ; l'autre, `controle-chevauchements`, ne fait que citer le chemin) | 7 fichiers, **37 réussis sur 37** : 2, 6, 9, 2, 7, 6 et 5 |
| 4 | `npm run typecheck` | sortie 0 |
| 5 | `npm run lint:boundaries` | « Frontières d'architecture : conformes. », sortie 0. Le nouveau fichier du noyau n'a aucun `import` |
| 6 | `npm run lint:overlaps` (statique) | 0 bloquant nouveau, 0 bloquant connu, sortie 0 |
| 7 | Sonde `zz-coord-sonde.test.ts` (non versionnée, `vi.mock('node:sqlite')` : `new DatabaseSync` lève `ERR_SQLITE_ERROR`, `errcode` 14, si le chemin contient un marqueur) | 5 essais réussis ; sorties `SONDE …` ci-dessous et dans le journal des essais |
| 8 | Six mutations, voir § Mutations | 4 détectées, 2 non détectées |

Sorties de la sonde (chemins temporaires masqués) :

| Cas | Observé |
|---|---|
| S1 : `node:sqlite` réel, dossier absent ou chemin qui est un dossier (Linux) | `code: ERR_SQLITE_ERROR`, `errcode: 14`, `errstr: "unable to open database file"`. Traduction : « La base de données de l'espace n'a pas pu être ouverte à cet emplacement. Vérifiez que le dossier est accessible en écriture. » |
| S2a : `workspace.create`, chemin de **333** caractères, dossier absent, échec SQLite simulé (cas W2 le plus probable sous Windows, voir § W2) | `VALIDATION` : « L'espace n'a pas pu être créé dans ce dossier. La base de données de l'espace n'a pas pu être créée à cet emplacement. Le chemin du dossier est long (333 caractères) : choisissez un emplacement plus proche de la racine du disque ou un nom plus court. » ; `details.code: SQLITE_CANTOPEN`. Dossier final supprimé, mais **les dossiers parents créés par la tentative restent** (`baseContent: ["Dossier assez long pour la recette"]`) |
| S2b : même chose dans un dossier vide qui existait déjà | même message ; **`files/` reste** dans le dossier ; un nouvel essai au même endroit répond `WORKSPACE_EXISTS` « Le dossier choisi n'est pas vide. » |
| S3a : `workspace.open` d'un espace valide, ouverture de la base refusée (simulée) | **`WORKSPACE_INVALID` : « La base de données de l'espace est endommagée ou illisible. »** (pas de traduction) |
| S3b : `workspace.open`, `workspace.sqlite` remplacé par un dossier (SQLite réel, `errcode` 14) | même réponse `WORKSPACE_INVALID` « endommagée ou illisible » |
| S4 : `workspace.open`, verrou remplacé par un dossier non vide | `VALIDATION` : « L'espace n'a pas pu être ouvert dans ce dossier. Le chemin indiqué désigne un dossier là où un fichier est attendu. » ; `details.code: EISDIR` (lu dans `info.code` de `ERR_FS_EISDIR`) |
| S5 : `explainWorkspaceFsFailure` sur cas limites | `TypeError` de Node (`ERR_INVALID_ARG_TYPE`) : inchangée. `TypeError` artificielle avec `code: 'EINVAL'` : traduite. Code libuv `UNKNOWN` : inchangée (donc `INTERNAL`), alors que `fsErrorMessage` le connaît. `SQLITE_FULL` (13), `SQLITE_IOERR_*` : inchangées. `errcode` 526 et 782 (`CANTOPEN_ISDIR`, `CANTOPEN_FULLPATH`) : traduits. `errcode` sous forme de chaîne, `null`, chaîne seule : inchangés |

## Points de la relance

| Point | État | Preuve |
|---|---|---|
| 1. Table déplacée identique, importeurs, frontières, noyau pur | **fait** | [V] Commande 2 : seul le commentaire diffère. [V] Importeurs : `JournalPage.tsx:11` et `history-text.ts:5` passent par la ré-export de l'interface ; `audit.ts:8` et `journal-csv-libelles.test.ts:10` lisent le noyau ; `tests/unit-web/history-libelles.test.ts` lit la ré-export. Aucun autre importeur (`git grep action-labels -- src tests scripts`). [V] Commandes 3 à 5. [V] `scripts/check-boundaries.mjs:9` : le noyau n'importe que le noyau ; le nouveau fichier n'importe rien |
| 2. CSV : colonne « Code de l'action » en dernière position, consommateurs | **fait (code) ; en partie (documentation)** | [V] `audit.ts:332` (en-tête), `:344` `journalActionText(e.action, e.entityKind)`, `:348` `e.action`. C'est le même appel que l'écran (`JournalPage.tsx:246`). [V] Anti-injection : `toCsv` applique `csvCell` à chaque cellule (`core/domain/csv.ts`, `FORMULA_START`), donc aussi à la nouvelle colonne. [V] Consommateurs du CSV : `audit.test.ts:136` ne lit que le début de l'en-tête (`N°;Date (UTC);Auteur;Projet;`), inchangé ; e2e `resilience.spec.ts:156-161` ne vérifie que la présence du fichier ; aucun autre essai, script ni écran ne lit l'en-tête. Documents non mis à jour : voir MC66-CO-3 (déclaration des formats et écran « Formats pris en charge », `MATRICE.md`, recette M6, `STATUS.md`, registre UC37, `CONTRACTS.md`). Le guide (`docs/guide/14-historique.md:22`) ne décrit pas les colonnes : rien à changer. [V] Libellé selon le genre de l'élément : appliqué, mais aucun essai ne le vérifie (mutation M1 non détectée, MC66-CO-2) |
| 3. `fs-failure.ts` : ce qui est traduit et ce qui ne l'est pas | **fait, avec des limites** | [V] Ne sont traduits que les codes `^E[A-Z]+$` (dans `code` ou `info.code`) et `ERR_SQLITE_ERROR` avec `errcode & 0xff === 14`. Une `PosError` est rendue telle quelle. [V] Sonde S5 : `TypeError` de Node non traduite (`ERR_…` contient un `_`) ; erreur de migration SQL (`errcode` 1) non traduite (essai du commit) ; `SQLITE_FULL` et `SQLITE_IOERR` non traduits. Une `TypeError` artificielle avec un code `E…` serait traduite : cas théorique, Node ne produit pas cela (information). [V] Le masque `& 0xff` est juste pour 526 et 782 (sonde), mais aucun essai ne le prouve (mutation M4 non détectée). [V] `VALIDATION` : même choix que `backup/archive.ts:106-108` (`explain`). L'écran d'accueil l'affiche : `Welcome.tsx:52-54` → `ErrorBanner` (`ui.tsx:43-60`) montre `message`. `issues` est vide (`details` n'est pas un tableau) et `reasons` aussi. À la réouverture du démarrage, `Welcome.tsx:115` montre le titre et le message. La reprise du verrou (`foreignLockOf`, `LockTakeOver.tsx:19-23`) ne lit que `WORKSPACE_LOCKED` : non touchée. [V] Aucun chemin dans `message` : le dossier et le message d'origine, qui contient le chemin complet, ne sont que dans `details` (sonde S2a, S4) ; `ErrorBanner` n'affiche pas `details` |
| 4. `manager.ts` | **fait pour la création ; en partie pour l'ouverture** | [V] `create` (`manager.ts:105-112`) enveloppe `createIn`. Le nettoyage d'origine est conservé dans `createIn` (`:156-160`, `rmSync` si `createdDir`) et s'exécute avant la traduction (sonde S2a : dossier final supprimé). [V] `open` (`:171-181`) : seules la lecture du manifeste et la pose du verrou sont enveloppées. `WORKSPACE_LOCKED` est une `PosError`, rendue telle quelle (`fs-failure.ts:34`) ; `workspace-lock.test.ts` (2 sur 2) passe, refus et reprise confirmée compris. [V] Le reste d'`open` est inchangé : ouverture de la base, migrations, `beforeMigrate`, `CANCELLED`, contrôle du manifeste. Conséquence : un échec du système à l'ouverture de la base reste « endommagée ou illisible » (sonde S3a, MC66-CO-1). [V] `readManifest` ne lève que des `PosError` (`layout.ts:117-143`) : l'envelopper ne change rien aujourd'hui |
| 5. Essais, typage, frontières, mutations | **fait** | Commandes 3 à 6 ; § Mutations |
| 6. W2 sous Windows | **[H], voir § W2** | Création : message nouveau probable. Ouverture d'un espace rangé au-delà d'environ 243 caractères : réponse « endommagée ou illisible » (MC66-CO-1) |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| MC66-CO-1 | **réserve** | **EC-60 « à l'ouverture » n'est couvert qu'en partie.** EC-60 demande un « message clair (chemin trop long, longueur constatée, que faire) à la création et à l'ouverture ». À l'ouverture, seuls le manifeste et le verrou sont traduits. Or l'échec le plus probable sous Windows, pour un espace déplacé, copié ou rendu dans un dossier profond, est l'ouverture de la base par SQLite. SQLite n'utilise pas le préfixe `\\?\` (§ W2). Cet échec est pris par le `catch` interne de `manager.ts:184-194` et devient `WORKSPACE_INVALID` « La base de données de l'espace est endommagée ou illisible. » [V] sonde S3a (échec simulé) et S3b (SQLite réel, `errcode` 14). Ce message est faux et inquiétant : il peut pousser à restaurer une sauvegarde. [H] Entre environ 235 et 242 caractères, la base s'ouvre mais le journal `workspace.sqlite-journal` dépasse 260 caractères. La première écriture d'`open` (`upsertActor`, migrations) échoue alors avec `SQLITE_CANTOPEN`, hors de l'enveloppe, et la réponse est « Erreur interne inattendue ». Le titre du commit (« échecs du système expliqués … à l'ouverture ») en dit plus que le code | Dans le `catch` interne d'`open`, avant `WORKSPACE_INVALID` : `const x = explainWorkspaceFsFailure(e, directory, 'ouvert'); if (PosError.is(x)) throw x;`. Envelopper aussi la suite d'`open` (`migrate`, `upsertActor`) pour les seuls échecs du système, en laissant inchangés `PosError`, `CANCELLED` et les erreurs SQL. Ajouter un essai d'ouverture avec `node:sqlite` simulé, comme la sonde S3a |
| MC66-CO-2 | mineur | **Essais trop faibles sur trois garde-fous.** (a) Le libellé selon le genre de l'élément dans le CSV n'est pas essayé : la mutation M1 (`journalActionText(e.action)`) n'est pas détectée. (b) Le masque `& 0xff` n'est pas essayé : la mutation M4 n'est pas détectée. Or un code étendu (`SQLITE_CANTOPEN_FULLPATH` = 782) est plausible sous Windows [H]. (c) Le cas W2 le plus probable (création refusée par SQLite) n'est essayé qu'en unitaire, pas à travers `workspace.create`. (d) `workspace-chemin-long.test.ts:31` vérifie `existsSync(join(parent, 'x'.repeat(10)))`, un chemin qui n'est jamais créé : l'assertion « aucun dossier créé » ne prouve rien | (a) Inscrire un événement `recording_share_gap`/`gap` (ou `recording_share`/`published`) et exiger « Écart avec le point » dans la colonne Action. (b) Cas unitaires `errcode` 526 et 782. (c) Essai d'intégration avec `vi.mock('node:sqlite')`, comme la sonde S2. (d) `expect(readdirSync(parent)).toEqual([])` |
| MC66-CO-3 | mineur | **Documentation non alignée.** (1) `src/core/backup/formats.ts:15-18` (écran « Formats pris en charge ») et `docs/formats/MATRICE.md:412` : « libellés lisibles », avec pour seule preuve `audit.test.ts`, qui ne vérifie pas la colonne Action. Le nouvel essai n'est ni cité ni marqué `formats:csv:export`. (2) `docs/RECETTE_WINDOWS_AGENT.md:542` (M6) ne dit pas que la dernière colonne « Code de l'action » garde les codes : la prochaine recette risque de relever un faux écart. (3) `docs/STATUS.md:79` (UC-37) et la ligne `UC37.ecran-journal` du registre (`:169`) citent encore `src/renderer/features/projects/action-labels.ts` comme table. (4) Aucune colonne « Fichiers » du registre ne cite `src/core/journal/action-labels.ts` : CH-46 ne le mentionne que dans sa description. (5) `docs/CONTRACTS.md`, journal : l'entrée du 2026-10-03 (M-17) désigne la table de l'interface, et le déplacement n'y est pas inscrit (M y ajoute ses libellés). (6) `docs/RECETTE_WINDOWS_OUTILS.md:433` cite `action-labels.ts:69-75` : dans le noyau, ce sont les lignes 70 à 76. (7) EC-59 et EC-60 restent sans état dans `ECARTS.md` (attendu au moment de l'intégration) | Mettre à jour ces sept endroits. (1) Ajouter la preuve `tests/integration/journal-csv-libelles.test.ts` avec la marque `formats:csv:export`, puis régénérer la matrice. (2) M6 : « colonne Action en libellés ; dernière colonne Code de l'action : codes internes, attendu » |
| MC66-CO-4 | mineur (préexistant, plus visible) | **Restes après une création refusée.** [V] Sonde S2a : `mkdirSync(directory, { recursive: true })` crée toute la chaîne de dossiers, mais `createIn` ne supprime que le dossier final ; les dossiers parents restent. [V] Sonde S2b : dans un dossier vide qui existait déjà, `files/` reste. Un nouvel essai au même endroit répond alors « Le dossier choisi n'est pas vide. » Ce comportement existait avant le commit, mais le nouveau message invite justement à recommencer ailleurs | Garder le résultat de `mkdirSync(…, { recursive: true })` (premier dossier créé) et le supprimer en cas d'échec, comme `backup/archive.ts:651, 675`. Si le dossier existait déjà, retirer `files/` |
| MC66-CO-5 | mineur | **Traduction incomplète.** (a) Pour `ENAMETOOLONG`, la longueur n'est pas citée dans le message (`fs-failure.ts:45`), alors qu'EC-60 demande la « longueur constatée ». (b) Le code libuv `UNKNOWN` (lecteur réseau ou support amovible sous Windows) n'est pas traduit (`^E[A-Z]+$`), alors que `fsErrorMessage` le connaît (sonde S5). (c) `SQLITE_FULL`, `SQLITE_IOERR` et `SQLITE_READONLY` ne sont pas traduits : un disque plein pendant la création donne encore « Erreur interne inattendue » [H]. (d) Sous Windows, un chemin long peut donner `ENOENT` [H] : le message commence alors par « Dossier ou fichier introuvable : le support a peut-être été retiré… » avant la mention de la longueur | [P] (a) Ajouter « (N caractères) ». (b) Accepter `UNKNOWN`. (c) Faire correspondre 13 → `ENOSPC`, 10 → `EIO`, 8 → `EROFS` ou `EACCES`. (d) Au-delà de 259 caractères, placer la longueur en tête du message |
| MC66-CO-6 | information | L'enveloppe de `create` couvre tout `createIn`, y compris `migrate`, `startSession` et les crochets `onSessionOpen` des modules (`cleanAutoTemps`, captures, `sync`). Un code `E…` levé là sur un autre fichier serait présenté comme « dans ce dossier ». C'est un risque faible : ces crochets travaillent dans le dossier de l'espace. Hors du champ d'EC-60 : restaurer une sauvegarde dans un dossier profond ouvre SQLite dans le dossier de préparation (`archive.ts:508, 595`), et la réponse attendue est `INTERNAL` « La restauration a échoué : unable to open database file. Aucun espace n'a été créé. » [H] | Aucune correction demandée. Restauration : à observer à la recette Windows (voir § W2) |

## Mutations

Restaurées après chaque essai (`git checkout -- <fichier>`). Essais rejoués : `journal-csv-libelles`, `workspace-chemin-long`, `audit`, `audit-lignes-poste`, `workspace`, `workspace-lock`.

| N° | Mutation | Résultat |
|---|---|---|
| M1 | `audit.ts:344` : `journalActionText(e.action)`, genre de l'élément ignoré | **non détectée** (32 réussis sur 32) : MC66-CO-2 (a) |
| M2 | `audit.ts:344` : `e.action`, code brut dans la colonne Action | détectée (`journal-csv-libelles`, 1 échec) |
| M3 | `fs-failure.ts:19` : `info.code` ignoré | détectée (`workspace-chemin-long`, essai du verrou à l'ouverture) |
| M4 | `fs-failure.ts:25` : `x.errcode === 14` sans masque | **non détectée** : MC66-CO-2 (b) |
| M5 | `manager.ts:110` : `throw e` à la création | détectée (2 échecs : `ENAMETOOLONG`, `ENOTDIR`) |
| M6 | `manager.ts:180` : `throw e` à l'ouverture | détectée (1 échec : verrou) |

## W2 sous Windows : où l'échec à 333 caractères se produit [H]

- **Indice de la recette.** Sur le même poste, un espace de 201 caractères a reçu un document dont le chemin fait 346 caractères. Ce document a été généré et conservé. Word l'a ouvert sous son nom court 8.3. Donc les écritures de fichiers de Node acceptent les chemins de plus de 260 caractères dans Electron 44 (Node 24). [H] Node passe en effet les chemins absolus sous la forme `\\?\` à libuv pour `mkdir`, `open` et `rm`. Sous Node 22, cette conversion n'est plus visible en JavaScript (`fs.mkdirSync.toString()` n'appelle plus `toNamespacedPath`) : elle a été déplacée dans le code C++.
- **Création à 333 caractères, déroulé probable.** `mkdirSync(directory, { recursive: true })` réussit, sauf si un nom de dossier dépasse 255 caractères, auquel cas `ENAMETOOLONG` ou `ENOENT` est traduit. `WorkspaceLock.acquire` (`openSync`) et `mkdirSync(files)` réussissent aussi. Ensuite `new DatabaseSync(<dossier>\workspace.sqlite)` échoue : `node:sqlite` transmet le chemin à SQLite sans le préfixe `\\?\`. La couche Windows de SQLite appelle alors `CreateFileW` sur un chemin de plus de `MAX_PATH`, ce qui échoue sauf si `LongPathsEnabled` et un manifeste `longPathAware` sont réunis. Le résultat est `SQLITE_CANTOPEN` (14, ou un code étendu de même octet bas). C'est ce qui donnait « Erreur interne inattendue » en 0.8.0. Avec `0d829be`, le message serait celui de la sonde S2a : « … La base de données de l'espace n'a pas pu être créée à cet emplacement. Le chemin du dossier est long (333 caractères) : choisissez un emplacement plus proche de la racine du disque ou un nom plus court. » **Le nouveau message serait donc produit dans les trois cas** (`mkdir`, verrou, SQLite), à condition que l'erreur porte un code `E…` ou un `errcode` dont l'octet bas vaut 14.
- **Zone grise, de 235 à 242 caractères environ.** `workspace.sqlite` tient sous 260 caractères mais pas `workspace.sqlite-journal`. La création échoue à la première écriture, avec `SQLITE_CANTOPEN`, donc traduite. L'ouverture d'un espace déjà rangé là échoue à la première écriture, hors de l'enveloppe, donc avec « Erreur interne inattendue » (MC66-CO-1).
- **Ouverture au-delà d'environ 243 caractères** (espace déplacé ou copié dans un dossier profond) : « La base de données de l'espace est endommagée ou illisible. » (MC66-CO-1).
- **Ce que la prochaine recette Windows doit regarder :**
  1. Relever `HKLM\SYSTEM\CurrentControlSet\Control\FileSystem\LongPathsEnabled`.
  2. W2 à 333 caractères, refait par l'interface : message exact. Relever aussi `details.code` et `details.message`, par un appel direct de l'API depuis le script d'outils, pour situer l'échec (`SQLITE_CANTOPEN` attendu [H]).
  3. Relever les dossiers laissés par la tentative : dossiers parents créés (MC66-CO-4).
  4. Créer à environ 238 caractères (zone du journal SQLite) et à environ 250 caractères.
  5. Déplacer l'espace de 201 caractères dans un dossier qui porte son chemin à environ 238, 250 et 333 caractères, puis l'ouvrir : message attendu selon MC66-CO-1 tant qu'il n'est pas corrigé.
  6. Restaurer une sauvegarde dans un dossier de plus de 260 caractères (MC66-CO-6).
  7. M6 : colonne Action en libellés français dans Excel ; dernière colonne « Code de l'action » avec les codes (attendu).

## Vérité du compte rendu

| Annonce (message du commit `0d829be`, fiche A, registre) | Vérification |
|---|---|
| Table déplacée dans le noyau, ré-exportée par l'interface | [V] exact (commande 2) |
| `audit.csv()` : libellé dans Action, « Code de l'action » en dernière colonne | [V] exact (`audit.ts:332-349`) |
| « mutation : colonne brute → échec » | [V] exact (M2) |
| Erreurs `E…`, `SystemError` et `SQLITE_CANTOPEN` traduites en `VALIDATION`, longueur citée au-delà de 200 caractères ; « toute autre erreur reste INTERNAL » | [V] exact (sonde S5). Exception : `ENAMETOOLONG` ne cite pas la longueur (MC66-CO-5) |
| « branché sur la création et sur la lecture du manifeste et la pose du verrou à l'ouverture » | [V] exact. Mais le titre (« échecs du système expliqués … à l'ouverture d'un espace ») en dit plus : l'ouverture de la base n'est pas couverte (MC66-CO-1) |
| « mutations : création et ouverture débranchées → échecs » | [V] exact (M5, M6) |
| Registre (`UC02.espace-local`, CH-46), fiche A (colonnes du CSV) | [V] faits. Restent `UC37.ecran-journal` et la colonne « Fichiers » de CH-46 (MC66-CO-3) |
| Heure | [V] le commit date de 07:56:05Z (auteur et commit) ; la fiche A n'a pas de journal horodaté pour cette tranche |

## Verdict : levée sous réserves

Le code est juste et intégrable : aucun bloquant. EC-59 est corrigé : table unique et pure dans le noyau, CSV en libellés, code en dernière colonne, anti-injection conservée, frontières conformes, 37 essais sur 37. Restent un essai plus fort (libellé selon le genre de l'élément) et la documentation (MC66-CO-2 a, MC66-CO-3). EC-60 est corrigé pour la **création**, vérifié sous Linux, y compris le cas W2 simulé à 333 caractères. Il n'est corrigé qu'**en partie pour l'ouverture** (réserve MC66-CO-1) : un espace dont la base ne peut pas être ouverte par le système est toujours annoncé « endommagé ou illisible ». Le comportement sous Windows reste à revérifier par la recette (§ W2).

## Suites données par la coordination (2026-10-05)

- Verdict retenu : **levée sous réserves**, aucun bloquant. Intégration : K `9e9fa8d`, Q `73095d4` et la branche de la coordination `coord-ec59` (`0d829be`, `296e627`) fusionnés dans l'assemblage `6dc8f4a` ; `npm run verify` de 08:10Z à 08:20Z sur `6dc8f4a`, lancé sans relecteur en parallèle : 2760 tests réussis, 36 ignorés ; 97 e2e réussis, 1 ignoré ; sortie 0. Rien n'a été vérifié sous Windows.
- **MC66-CO-1 (réserve)** : **corrigée** par `296e627` avant l'intégration. L'ouverture de la base fait passer une erreur du système par `explainWorkspaceFsFailure` ; une base lue mais endommagée reste `WORKSPACE_INVALID`. Essai ajouté : base remplacée par un dossier ; la mutation qui retire le branchement est détectée. Correction vérifiée par la coordination, non relue par un relecteur indépendant. Le cas [H] entre 235 et 242 caractères reste à mesurer sous Windows.
- **MC66-CO-2** : en partie corrigée. L'assertion « aucun dossier créé » vérifie réellement le dossier parent, et le code étendu 526 est essayé. Le libellé selon le genre dans le CSV n'est toujours pas essayé : reste ouvert, coordination.
- **MC66-CO-3** : en partie corrigée :
  - essai marqué `formats:csv:export` ;
  - attente M6 de la recette : la dernière colonne garde les codes ;
  - registre `UC37.ecran-journal` ;
  - `STATUS.md` UC-37.
  
  Restent `CONTRACTS.md` (journal du déplacement), `MATRICE.md` et `RECETTE_WINDOWS_OUTILS.md:433` : coordination, au prochain passage.
- **MC66-CO-4** : existait avant ; consignée dans EC-60. Les dossiers parents restent après une création refusée.
- **MC66-CO-5** : reste ouverte dans EC-60 :
  - longueur absente du message `ENAMETOOLONG` ;
  - code `UNKNOWN` non traduit ;
  - disque plein ou erreur d'écriture SQLite à la création.
- **MC66-CO-6** : information. La restauration dans un dossier profond est ajoutée à la liste de la prochaine recette.
- Points W2 pour la prochaine recette Windows : repris dans `docs/RECETTE_WINDOWS_AGENT.md`, §0.4.
