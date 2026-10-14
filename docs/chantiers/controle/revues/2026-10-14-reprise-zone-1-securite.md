> Revue en lecture seule du 2026-10-14, état **avant** correctifs (base `132e18f3`). Suites données : `2026-10-14-reprise-suites.md`.

# Revue indépendante, zone 1 — sécurité (delta fdf2c1a4..HEAD 132e18f3)

Mode : lecture seule (git show/diff, lecture de fichiers). Aucune routine du dépôt lancée. Trois micro-essais Node
dans le scratchpad (hors dépôt) pour établir les constats marqués « démontré ». Données fictives uniquement.
Méthode : j'ai relu le code, pas les rapports de clôture ; les rapports (SEC01_CLOTURE, REGISTRE_CONSTATS) ne servent
qu'à savoir ce qui est annoncé.

Légende de gravité : bloquant / majeur / mineur / info. Statut de preuve : D = démontré (essai ou lecture sans
ambiguïté), L = établi par lecture du code, S = soupçonné (dépend d'un comportement non exécuté ici).

## 0. Synthèse

- Bloquant : 0.
- Majeur : 4 (M-1 contournement du contrôle de schéma D-2 ; M-2 SEC-B-16 « corrigé » surévalué ; M-3 ACL NTFS jamais
  appliquées pour un compte dont le SID n'est pas `S-1-5-*` ; M-4 jeton de rotation perdu si l'écriture au coffre échoue).
- Mineur : 14. Info : 9.
- Les correctifs de fond A-1, A-3, CH-80 (SQL cité), CH-82, CH-85 sont effectifs dans le code. CH-87 effectif.
  CH-95, CH-102, B-16 partiels. D-2 (livré avec CH-80) contournable.

## 1. Constats

### M-1 (majeur, D) — Le contrôle des objets de schéma D-2 ignore tout nom commençant par « sqlite » + 1 caractère
- `src/backend/modules/backup/schema.ts:31` : `OBJECTS_SQL = … WHERE name NOT LIKE 'sqlite_%'`. En LIKE, `_` est un
  joker d'un caractère : tout objet nommé `sqliteX…` (ex. `sqlitez_evil`) est exclu à la fois du catalogue attendu
  ET de la liste des écarts (`schemaObjectProblems`, mêmes lignes 31-71). SQLite n'interdit que le préfixe littéral
  `sqlite_`.
- Essai (scratchpad `audit/work/t1.mjs`) : `CREATE TRIGGER sqlite_evil …` est refusé par SQLite, mais
  `CREATE TRIGGER sqlitez_evil AFTER INSERT ON items BEGIN DELETE FROM items; END` et `CREATE VIEW sqlitev_x …`
  sont acceptés et absents de `SELECT … WHERE name NOT LIKE 'sqlite_%'`.
- Scénario : un `.posbackup` en clair hérité (toujours accepté, `archive.ts:~583` « Archive non chiffrée … acceptée »)
  ou une archive chiffrée forgée par quelqu'un qui connaît le mot de passe contient un déclencheur `sqlitez_…` sur
  `items`/`events`. `requireExpectedSchema` répond « conforme », la restauration est servie, le déclencheur s'exécute
  à chaque écriture de l'espace restauré (altération/effacement de données, pas d'évasion hors de la base).
  C'est exactement la classe SEC-D-2 que CH-80 prétend fermer.
- Le test `tests/integration/sec-d2-objets-schema.test.ts:71` réutilise le même `NOT LIKE 'sqlite_%'` pour sa
  comparaison « espace sain » et n'a aucun cas de nom `sqlite?…` : il ne peut pas voir le défaut.
- Même motif ailleurs : `src/backend/modules/sync/service.ts:1768` (liste de tables, impact plus faible).
- Correctif attendu : `substr(name,1,7) = 'sqlite_'` ou `name NOT LIKE 'sqlite\_%' ESCAPE '\'`, plus un test hostile.

### M-2 (majeur, L) — SEC-B-16 annoncé « corrigé », mais les jetons existants n'expirent jamais
- `authority.ts:356` `tokenEntryState` : `expiresAt === undefined` ⇒ valable. `migrateTokenFile` (`:~299`) pose `v:2`
  sans inventer d'échéance : tout jeton émis avant CH-97 reste valable jusqu'à révocation ou rotation volontaire par
  le poste. La rotation proactive est côté poste (`sync/service.ts:1057`) : un poste jamais relancé, ou un jeton volé,
  garde un accès sans limite.
- Même avec échéance : la rotation (`authority.ts:1841`) ne demande que le jeton présenté ; un détenteur de jeton volé
  peut le renouveler indéfiniment (l'ancien vit 30 s de grâce, le titulaire légitime est alors éconduit — c'est
  détectable, pas empêché). L'expiration borne un voleur inactif, pas un voleur actif.
- Le registre classe B-16 « corrigé » ; le périmètre réel est « jetons neufs, mono-poste ». À requalifier « partiel »
  ou à planifier la révocation/expiration forcée des jetons sans `expiresAt`.

### M-3 (majeur, S fort) — `currentUserSid()` n'accepte que `S-1-5-…` : comptes Entra ID (`S-1-12-1-…`) jamais durcis
- `util/acl.ts:~103` : `/S-1-5-\d+(?:-\d+)+/`. Essai : sur une sortie `whoami /user` d'un compte AzureAD
  (`S-1-12-1-…`), la regex renvoie `undefined` ⇒ `currentUserSid()` = `null` ⇒ `hardenDirectory/hardenFile` rendent
  `unavailable` ("le compte Windows courant n'a pas pu être identifié") et n'appliquent AUCUNE ACL.
- Conséquence : sur un poste ouvert avec un compte Entra ID/Azure AD (cas courant en parc d'entreprise), SEC-D-5
  est sans effet. Pour l'espace, un événement `security.acl.failed` est écrit ; pour le dossier des réglages
  (`main.ts:212`) le seul signal est `console.warn`, invisible dans l'application installée.
- La doc `SEC102_ACL_NTFS.md` affirme « compte renommé, de domaine ou Microsoft garde son accès » : Entra ID n'est pas
  couvert. Le test (`tests/unit/acl-ntfs.test.ts`) vérifie `toMatch(/^S-1-5-…/)` et ne tourne que sous Windows :
  il ne peut pas détecter ce cas. Statut S car `whoami` d'un compte Entra n'a pas été exécuté ici.

### M-4 (majeur, L) — Rotation de jeton : le jeton neuf est perdu si l'écriture au coffre échoue
- `sync/service.ts:1077-1103` : le point a déjà rotationné (ancien jeton révoqué dans 30 s) avant que
  `this.secrets.set(this.secretKey, …)` ne soit tenté. Si `set` lève (coffre applicatif reverrouillé entre-temps —
  `vaultLockedError` —, disque, crash du processus), le nouveau jeton n'est qu'en mémoire/réponse HTTP : il n'est
  jamais rejouable. Au cycle suivant le poste présente l'ancien jeton, refusé (403) ; le titulaire doit demander un
  nouveau jeton à l'administrateur du point. Pas de fuite, mais perte d'accès et pas de reprise automatique.
- Pas de garde « écrire d'abord le jeton suivant puis confirmer » (le protocole n'a pas de phase de confirmation).

### m-1 (mineur, D) — Bypass de la temporisation CH-95 par alias de chemin (casse, `\\?\`, 8.3)
- `app/vault.ts:~157` : la table `unlockDelays` est indexée par `resolve(this.file)`. `path.win32.resolve` ne replie pas
  la casse (essai : `resolve('C:\\Users\\x\\s.posvault') === resolve('c:\\users\\X\\S.posvault')` ⇒ `false`).
  `vault.forget` puis `vault.declare` du même fichier sous une autre casse repart d'un compteur neuf (le commentaire
  ligne 77 revendique la survie à `forget`+redéclaration, vrai seulement pour le même libellé).
- Un moteur de rendu compromis peut ainsi enchaîner les essais au rythme de scrypt (~10/s). Défense en profondeur
  seulement (mot de passe ≥ 8 caractères, pas de compteur persistant de toute façon). Correctif : clé =
  `realpathSync` + `toLowerCase()` sous win32, ou compteur global par processus.

### m-2 (mineur, D) — Une en-tête POSENC hostile fait bloquer le processus principal ~7 s
- `crypto.ts:validateHeader` autorise N ≤ 2^20, r ≤ 8, p ≤ 8 avec `maxmem` 512 Mio. Essai : N=2^18, r=8, p=8 ⇒
  scryptSync ≈ 7,2 s sur cette machine (N=2^19 est refusé par la limite mémoire, pas par le format).
- `AppVaultSecretStore` utilise `PosencReader.openSync` (KDF synchrone, `deriveKeySync`) dans le processus
  principal : un `.posvault` hostile déclaré par l'utilisateur gèle l'interface pendant ce délai à chaque `unlock`.
  Les chemins `.posbackup` utilisent la version asynchrone (thread pool) : DoS CPU borné seulement.
- Aucune borne basse n'existe (N=2 accepté) : sans effet pour la confidentialité des fichiers de l'utilisateur (AAD
  lie l'en-tête), mais un fichier forgé par un tiers qui connaît le mot de passe est déchiffrable à coût nul.

### m-3 (mineur, D sous Linux, S sous Windows) — Ouverture bloquante d'un chemin qui n'est pas un fichier
- `vault.declare` (`peekPosencHeader` → `openSync(path,'r')` puis seulement ensuite aucun `fstat`), `PosencReader.open`
  (`fstatSync` APRÈS `openSync`), `StreamZipReader.open` : un chemin fourni par le rendu et désignant une FIFO bloque
  `openSync` (essai : timeout à 3 s sur `mkfifo`). Sous Windows, périphériques (`CON`, `\\.\pipe\…`) : suspecté.
  DoS du processus principal par un appelant IPC. Correctif : `lstat` avant `open`, ou `O_NONBLOCK`.

### m-4 (mineur, L) — `vault.create`/`vault.declare` : chemin du rendu non confiné
- `app/vault.ts` `create()` accepte n'importe quel `path` absolu/relatif (`resolve`), crée les dossiers
  (`mkdirSync recursive`) et un fichier chiffré (`tmp+rename`, qui écrase si un fichier apparaît entre `existsSync`
  et `rename` — TOCTOU acté C-9). `declare()` fait durcir par `hardenFile` (icacls) au démarrage suivant un chemin
  lu dans `vault.json`. Les deux méthodes sont « always » dans le catalogue d'accès (`core/access/catalog.ts:127-137`) :
  n'importe quel compte d'équipe, même sans droit d'écriture, peut créer/déclarer/oublier un coffre, accepter ou
  révoquer le risque « sans coffre » (révocation en mode `delete` : suppression des secrets en clair). Cohérent avec
  « réglage du poste », mais à écrire dans le modèle de menace.

### m-5 (mineur, L) — Écritures du coffre et des réglages sans `fsync`
- `AppVaultSecretStore.writePayload`, `VaultManager.saveConfig`, `AccountCodeProtections.save`, `AppSettingsStore`
  (`settings.ts`), `authority.writeTokens` : `writeFileSync(tmp)` + `renameSync`, sans `fsyncSync` ni sauvegarde
  précédente. Après coupure électrique NTFS le fichier renommé peut être vide/tronqué : perte totale du coffre
  (aucun secret récupérable, pas de `.bak`), ou, pour `account-code-protections.json` vide, constructeur qui lève
  (voir m-6). `grep fsync src/backend/app/*.ts` : 0 occurrence (alors que `util/files.ts` fournit `writeFileAtomic`).

### m-6 (mineur, L) — Fichier de protections de comptes illisible ⇒ application sans fenêtre, sans message
- `AccountCodeProtections` constructeur lève `VALIDATION` si le fichier est invalide (fail-closed voulu). Mais
  `new VaultManager` est appelé dans `app.whenReady().then(() => {…})` (`main.ts:190-216`) sans `.catch` : le rejet
  n'est pas surfacé (aucune boîte de dialogue, pas de fenêtre) ; l'utilisateur voit un processus sans interface.
  Idem pour toute exception du constructeur `BackendApp`.

### m-7 (mineur, L) — `vault.json` invalide ⇒ réinitialisation silencieuse
- `vault.ts:loadConfig` : JSON invalide ou schéma non conforme ⇒ `VAULT_CONFIG_DEFAULTS` sans trace. Une
  déclaration de coffre ou une acceptation de risque disparaît sans message ; l'écriture suivante (`saveConfig`)
  l'efface définitivement. Fail-closed pour la confidentialité (les secrets deviennent illisibles, pas exposés) mais
  contraire à « jamais silencieux » appliqué aux autres états.

### m-8 (mineur, L) — SEC-B-15 : première pose de code libre (accaparement) ; limites du frein
- `access/service.ts:setAccountCode` : pour un compte sans code, n'importe quel appelant (tout compte du poste, ou
  profil sans compte choisi) pose le premier code sur le compte d'un autre : le titulaire est verrouillé tant qu'un
  gestionnaire ne retire pas le code. Documenté (« la première pose est libre »), mais c'est un déni de service
  d'identité entre utilisateurs d'un même poste.
- Le frein `pinFailures` est en mémoire, plafonné à 100 comptes (éviction du plus ancien : `service.ts:1126`), remis
  à zéro au redémarrage ; scrypt N=2^15 ~100 ms. Documenté. `verifyPin` utilise bien `timingSafeEqual` et les bornes
  de lecture sont correctes (`pin.ts`).
- Fail-closed correctement implémenté : marqueur `pin_required.*` en base + registre `AccountCodeProtections`,
  `ProtectedAccountSecretStore.get` lève `missing-verifier` si le vérificateur disparaît d'un coffre.
  Réserve : `ProtectedAccountSecretStore.delete` appelle `protections.forget(key)` même si `target.delete` rend
  `false` (coffre « refusé » qui ne contient pas la clé) ; atteignable seulement après preuve du code ou par un
  gestionnaire (les deux appelants contrôlent avant), donc pas de contournement constaté.

### m-9 (mineur, L) — SEC-A-7 : `shell.copySecret` toujours « copie une chaîne arbitraire du rendu »
- `secret-clipboard.ts:59` ajoute seulement une borne 1-4096. Le constat d'origine (le rendu choisit la chaîne) n'est
  pas levé ; la protection restante est l'effacement à 60 s et à la sortie. Fix partiel (borne), acceptable si le
  risque est « DoS presse-papiers ».

### m-10 (mineur, L) — SEC-A-8 : options affaiblissantes seulement journalisées
- `main.ts:44-48` : en empaqueté, `console.warn` seulement ; aucun refus ni sortie. De plus `--inspect*` est traité par
  Node/Electron avant `app`, `app.commandLine.hasSwitch('inspect')` peut ne jamais le voir (S). Aucun fusible Electron
  (`@electron/fuses` présent dans le lock, 0 usage dans les sources/scripts : `RunAsNode`, `EnableNodeCliInspectArguments`,
  `EnableNodeOptionsEnvironmentVariable`, `OnlyLoadAppFromAsar`, validation d'intégrité asar). `RunAsNode` doit rester
  actif (workers), mais `EnableNodeCliInspectArguments`/`OnlyLoadAppFromAsar` pourraient être coupés. Le contournement
  suppose un attaquant maîtrisant la ligne de commande/environnement du même utilisateur (hors modèle principal).

### m-11 (mineur, L) — SEC-A-5 : `showItemInFolder` accepte tout dossier `PREVIEW_PREFIX*` de `tmpdir()`
- `shell-handlers.ts:canShowItemInFolder` : le motif est `tmp/<PREVIEW_PREFIX…>/<fichier>`, un dossier du même nom créé
  par un autre processus du même utilisateur est accepté. Effet : révéler un fichier dans l'Explorateur, pas
  l'exécuter. Faible.

### m-12 (mineur, L) — Paramètres KDF POSENC/PIN en dessous de la recommandation OWASP
- scrypt N=2^15, r=8, p=1 (`crypto.ts:POSENC_KDF`, `pin.ts:PIN_KDF`) : OWASP liste N=2^17,r=8,p=1 (ou 2^16/p2, 2^15/p3)
  comme équivalent minimal. Pour les `.posbackup`/exports (attaque hors ligne sur copie du fichier) et le `.posvault`,
  avec mot de passe minimal de 8 caractères et aucune règle de robustesse (`backupPassword` : `min(8)`), le coût par
  essai est faible. L'en-tête portant N, relever N à 2^17 est rétro-compatible. C'est un choix de conception, pas un bug.

### m-13 (mineur, L) — Point de synchronisation : jetons stockés avec `mode` à la création seulement
- `authority.ts:318` `writeFileSync(tmp, …, {mode:0o600})` : si `jetons-des-comptes.json.tmp` préexiste (nom
  prévisible), le mode n'est pas appliqué ; pas de `fsync`. Sous Windows l'ACL du dossier du point (CH-102) est la
  vraie protection. De plus aucun nettoyage : jetons expirés/révoqués jamais purgés ⇒ le fichier ne fait que grandir
  (relu entièrement à chaque requête non-bootstrap : `accountOfToken`, `tokenDeniedReason`).

### m-14 (mineur, L) — Fail-open sur absence du catalogue d'intégrité
- `audit.ts:integrity()` : si `expectedSchemaObjects` échoue (`expected.error`), `expectedTriggers` reste `null` et
  `protectionOn` retombe sur « présence du nom seule » (`return true`). Une panne du catalogue dégrade silencieusement le
  contrôle « au corps près » (alors que `requireExpectedSchema` fait l'inverse : il refuse). Incohérent, sans signal.

### i-1 à i-9 (info)
- i-1 (L) `index.ts` `backupBeforeMigrate` : sans `input.vault` (cas du **point de synchronisation**,
  `sync-server/main.ts:36`, qui construit `BackendApp` sans `vault`, donc `MemorySecretStore`) la sauvegarde avant
  migration est chiffrée par une clé aléatoire qui ne vit qu'en mémoire du processus : une archive inutilisable après
  l'arrêt. Pas de fuite ; la « sauvegarde de sécurité » du point n'est pas récupérable (S : non exécuté).
- i-2 (L) `backup.create` : « `.posbackup` toujours chiffrée » n'est imposé que par `endsWith('.posbackup')`
  (`index.ts:~314`). Un nom `x.posbackup.` ou `x.posbackup ` (Windows normalise points/espaces finaux) passe en clair ;
  par ailleurs n'importe quel `.zip` en clair est produit sans mot de passe (instantanés internes assumés).
- i-3 (L) Rétrogradation : `.posbackup` en clair toujours restaurable (assumé). Un fichier de sauvegarde automatique
  chiffré peut être remplacé par un ZIP en clair forgé : aucune authentification n'est exigée (origine non prouvée,
  documenté). Le contrôle de schéma D-2 est alors la seule barrière (voir M-1).
- i-4 (L) Serveur du point : le verrou 429 par IP (`server.ts:~277`) s'applique avant l'authentification ; derrière un
  proxy inverse toutes les requêtes partagent l'IP et 5 mauvais jetons bloquent tout le monde 60 s. Le 413 d'un `PUT`
  de contenu continue de lire (et ignorer) le reste du corps jusqu'à `requestTimeout` 300 s.
- i-5 (L) `tokenDeniedReason` distingue `expired` de `unknown` : oracle « ce jeton a déjà été valable » pour qui le
  détient déjà. Message d'erreur `console.error` d'`accountOfToken` peut inclure un extrait du fichier JSON corrompu
  (empreintes uniquement).
- i-6 (L) `db/sqlite.ts:117-118` : `this.depth++` est exécuté AVANT `exec('SAVEPOINT …')` hors du `try/finally`. Si le
  SAVEPOINT lève (disque, base fermée), `depth` n'est jamais décrémenté (`inTransaction` faux-positif permanent, les
  transactions « de premier niveau » suivantes deviennent des savepoints). Rare ; sinon le nouveau code est correct
  (nom unique, RELEASE, ROLLBACK TO) et `quoteIdent` est correct.
- i-7 (L) `util/acl.ts` : `spawnSync(icacls/whoami/powershell)` synchrones dans `whenReady` avant la création de la
  fenêtre (timeouts 60 s / 10 s / 15 s) : « jamais bloquant » vrai pour la réussite, pas pour la latence au premier
  lancement (≈0,2 ms/fichier + CIM ≈0,3 s). Repli `whoami` par PATH si le System32 est absent. Le marqueur
  `.project-os-acl` est lié au chemin et au SID, pas à l'état réel de la DACL : un espace copié puis renommé vers son
  chemin d'origine garde un marqueur « à jour » sur une DACL héritée du nouveau parent.
- i-8 (L) `dispatcher.ts` : la génériquisation C-5 ne couvre que les erreurs non-`PosError` ; les `PosError` portent
  encore `details.message` / `path` natifs (ex. `archive.ts:explain`, `vault.ts` `{path}`). Chemins de l'utilisateur
  lui-même : pas de fuite inter-personnes.
- i-9 (L) `NSIS installer.nsh` : lecture COM de la cible du raccourci, comparaison insensible à la casse de NSIS,
  `SLGP_RAWPATH` : un raccourci dont la cible contient des variables d'environnement ou un nom 8.3 est conservé (sens
  prudent). `$R8` utilisé sans sauvegarde ; fonction `un.` sous `!ifdef BUILD_UNINSTALLER` correct.

## 2. Vérification correctif par correctif (dans le code)

### SEC-A-1 — aiguillages de développement ignorés en empaqueté : EFFECTIF (code), exécution non rejouée
- `main.ts:21-26` : `rawDevUrl` = `undefined` si `app.isPackaged` ; `PROJECT_OS_USER_DATA` (`:33`) et
  `PROJECT_OS_WORKSPACES_DIR` (`:223`) idem. `devUrlOk` (`trust.ts:21`) : http/https, port explicite, hôte
  `localhost|127.0.0.1|[::1]` (le parseur normalise `0x7f.1`). Repli sur fichiers embarqués avec avertissement.
- `PROJECT_OS_NO_KEYRING` honoré seulement hors empaqueté (`main.ts:236`). OK.
- Réserve : `app.isPackaged` est la seule garde (correct en Electron). Aucun fusible (m-10).

### SEC-A-2 — variables désignant du code et environnement du worker : EFFECTIF
- `app/packaged.ts` : `versions.electron && !process.defaultApp` ; conservateur (un enfant `ELECTRON_RUN_AS_NODE` est
  « empaqueté »). Usages vérifiés : `localEngine.ts:42,53,92` (plus de `POS_STT_ENGINE_DIR`/`POS_STT_WORKER`/repli
  `cwd()` en empaqueté ; env en liste blanche `PATH`, `SystemRoot`, `TEMP`, `TMP`, `HOME`, `USERPROFILE`, `LANG` ;
  `execArgv: []`), `point-admin/process.ts:30,66-80` (liste blanche), `converter.ts:65`, `access.ts:23,43`,
  `odb.ts:133-137`, `xlsb.ts:200,221`.
- Limites : un Node « nu » (point autonome, tests) honore toujours les variables (documenté, par construction) ;
  le `PATH` reste hérité (recherche de `soffice`/`java` dans le PATH : détournement par répertoire PATH inscriptible,
  hors périmètre du constat).

### SEC-A-3 — confiance d'origine exacte : EFFECTIF
- `trust.ts` : `isTrustedSender` parse l'URL ; `file:` ⇒ `fileURLToPath` + confinement lexical sous `appDir`
  (`join(__dirname,'../renderer')`), `%2e%2e` et `..` normalisés, UNC rejetés, casse repliée sous win32 ; http(s) ⇒
  `url.origin === devOrigin` seulement. Appliqué à l'IPC (`event.senderFrame.url`, absent ⇒ refus), navigation,
  `will-redirect`, `will-frame-navigate`, permissions, micro. Limite : comparaison lexicale (pas de `realpath`), sans
  incidence pratique ici.
- Autres : `devTools:!isPackaged`, `navigateOnDragDrop:false`, `safeDialogs`, `setDevicePermissionHandler(()=>false)`,
  `will-download` annulé, WebRTC restreint, borne IPC (`IPC_PARAMS_MAX_BYTES` ≈ 440 Mio + 8 Mio, profondeur 64) — la
  borne s'applique APRÈS la désérialisation structurée d'Electron : protection d'API, pas de mémoire.
- Preload inchangé (surface de 3 membres, `contextIsolation` actif).

### SEC-B-15 — code local par compte : EFFECTIF avec réserves (m-8)
- scrypt + sel aléatoire par pose, comparaison `timingSafeEqual`, enregistrement lu avec bornes, illisible ⇒ refus
  (pas « sans code »), marqueur indépendant du coffre, fail-closed si le vérificateur manque, frein progressif
  250 ms→30 s en mémoire, épreuve avant toute écriture dans `selectAccount`, secrets jamais captés (`SECRET_PARAM`
  couvre `secret`, `currentSecret`, `password`…). Non couvert : accaparement de la première pose, frein non persistant.

### SEC-B-16 — jetons expirants : PARTIEL (M-2, M-4)
- Constaté : `expiresAt` à l'émission (90 j, 1-3650 via `POS_SYNC_TOKEN_TTL_DAYS`), `rotate` avec grâce 30 s bornée,
  `issueToken`/`revoke` immédiats, jeton illisible ⇒ fermé, tolérance d'horloge bornée, 403 `token_expired`
  distinct. Manque : jetons sans échéance valables sans limite ; rotation par voleur actif ; perte du jeton neuf.

### CH-80 (SQL cité) — EFFECTIF pour D-1 ; D-2 contournable (M-1)
- `quoteIdent` (`sqlite.ts:34`) double bien les guillemets ; tous les sites listés par le registre sont cités :
  `realign.ts:151,173,258,405,478,532,594`, `scopes.ts:176` (+ `IDENT` en amont), `station.ts:111-112,194`,
  `authority.ts:1115,1146,1180,1588`, `service.ts:831,1731,2032`, `archive.ts:71`, `export.ts:85-107`,
  `anonymize.ts:157`, `contents.ts`, `shared-contents.ts`. Recherche inverse (`FROM|INTO|UPDATE|TABLE|PRAGMA … ${`) :
  seules interpolations non citées restantes = constantes (`recordings/migrations.ts:161` boucle sur
  `['recordings','recording_transcripts']`). Limite d'archive 256 Gio avant extraction (`archive.ts`, `BACKUP_MAX_TOTAL_BYTES`),
  `free === null` ⇒ extraction tentée avec message (choix explicite). Savepoints : voir i-6. Chemins d'archive :
  `isSafeArchivePath` refuse `:`, `\`, `..`, points/espaces finaux ; doublons repliés en casse ; `wx`.

### CH-82 — point de synchronisation : EFFECTIF
- 500 générique sur jeton/ base indisponible (`server.ts:307-316`), filets `uncaughtException/unhandledRejection` ⇒ 500 aux
  requêtes en vol puis arrêt (`main.ts`), plafond 16 nœuds par compte (`authority.ts:97,428`), état initial servi en flux
  `createReadStream` avec borne 1 Gio et nettoyage, modes 0700/0600 (`contents.ts:54-69,161,216`, `writeStream mode`),
  timeouts/`maxConnections` 256, `POS_SYNC_PORT` validé, jeton d'amorçage retiré de la fermeture
  (`delete opts.token`, `delete process.env.POS_SYNC_TOKEN`), comparaison du jeton d'amorçage en temps constant sur
  empreinte. Réserves : m-13, i-4, i-5. Le jeton d'amorçage transite par l'environnement du processus fils
  (`point-admin/process.ts:67`) : lisible par un processus de même utilisateur (documenté).

### CH-85 (POSENC) — EFFECTIF cryptographiquement
- Nonce = préfixe 4 o aléatoire || index 8 o BE ; clé dérivée par fichier (sel 16 o aléatoire) ⇒ pas de réutilisation
  clé/nonce ; AAD = ligne d'en-tête exacte (octets) || index || indicateur « dernier » ⇒ troncature, réordonnancement,
  duplication, retypage (`kind`) détectés ; étiquette 16 o imposée (`authTagLength`) ; `scanBlocks` impose blocs
  intermédiaires pleins et dernier bloc final ; un message unique pour mot de passe faux/altération
  (`invalidKey`/`invalidBody` même texte) ; en-tête bornée avant KDF ; relecture de contrôle à la création en
  déchiffrant. La lecture est paresseuse (authentification bloc par bloc à la lecture) : le dernier bloc
  (répertoire central) est lu en premier, donc une troncature est détectée à l'ouverture. Réserves : m-2, m-3, m-12,
  mot de passe non normalisé Unicode (info), mode des fichiers créés par défaut (`PosencSink` `wx` sans mode).
- ZIP en flux : `readEntry` borne la taille décompressée (contrôle par bloc de 64 Kio), CRC, `dataOffset+compressedSize ≤ cdOffset`.

### CH-87 (POSVAULT) — EFFECTIF avec réserves
- Verrouillé ⇒ `vaultLockedError`, jamais de repli (`index.ts:workspaceAutoKey` relance l'erreur de verrou ; tout autre
  échec ⇒ `null` ⇒ erreur `vaultRequired`/`INTERNAL`, sauf `riskAccepted`). Le repli en clair n'est possible que si
  `vault.state().riskAccepted` (statut calculé : pas de coffre applicatif, pas de trousseau OS, risque accepté). Trace
  `security.vault.risk_accepted/revoked/cleartext_backup`. `acceptRisk` refusée si un coffre existe. Clés de coffre
  validées (`assertSecretKey` : pas de `__proto__`). Migration `secrets.json` : copie `.bak` 0600, relecture de
  vérification, échec partiel explicite avec clés masquées.
- Réserves : m-1, m-4, m-5, m-6, m-7 ; mot de passe et clé dérivée en mémoire JS jusqu'au GC (documenté C-8) ;
  `status()` renvoie `vaultPath` au rendu.

### CH-95 (frein anti-force-brute du coffre) — PARTIEL
- Le mécanisme est bien codé (fenêtre refusée sans dérivation, pas d'oracle, échec VALIDATION compté seulement), mais
  contournable par alias de chemin (m-1) et remis à zéro au redémarrage (documenté).

### CH-102 (ACL NTFS) — PARTIEL / NON VÉRIFIÉ à l'exécution
- Commande bien formée (`spawnSync` sans shell, tableau d'arguments, SID par `*`, System32 absolu, rejet des chemins
  relatifs, `/inheritance:r`). Défauts : M-3 (SID `S-1-12-*`), échec ⇒ ouverture continue (fail-open voulu, journalisé
  pour l'espace ; non visible pour les réglages du poste), i-7. Les 14 essais de `acl-ntfs.test.ts` et les 4 de
  `workspace-acl.test.ts` sont `describe.skipIf(!WIN)` : non exécutables et non exécutés ici.

## 3. Ce que je n'ai PAS pu vérifier

- Aucun test, build ni lancement exécuté (lecture seule, routines interdites) : je ne confirme donc pas les chiffres
  « 3 531 réussis », « 125/125 e2e », ni l'application distribuée (CH-88), ni NSIS (installer.nsh relu seulement),
  ni `check-package`.
- Comportement Windows réel : `icacls`, `whoami /user` pour un compte Entra ID, périphériques `CON`/pipes, `Get-CimInstance`,
  case-folding des alias de chemin, SDDL. M-3 et m-3 (Windows) reposent sur la lecture et la connaissance des formats.
- `app.commandLine.hasSwitch('inspect')` et l'ordre de traitement Electron des drapeaux Node (m-10).
- Non relus ou relus partiellement : `access/reach.ts`, `backup/anonymize.ts`, `export.ts` (hors streaming),
  `odb-isolation.ts`, `ancestry.ts`, `external-process.ts`, `authority.ts` (rejeu des opérations, portées),
  `sync/service.ts` hors rotation, `contents.ts`/`shared-contents.ts` du point, `connectors`/`providers` (stockage des
  secrets), `extension-host`, TLS du point (`server.ts` jusqu'à la ligne 100 seulement), rendu React (jetons « une fois »).
- La couverture de test de CH-83 (jeton « une fois » oublié) et de CH-81 (budgets XML) : non examinées.
- Effets de bord de la propagation NTFS sur un `userData` volumineux (temps réel de `icacls`).
