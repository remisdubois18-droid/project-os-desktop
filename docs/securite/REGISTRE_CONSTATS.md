# SEC-01 — Registre consolidé des constats

> Consolidation des 8 audits en lecture seule (SEC-A à SEC-H), commit de base `381f36be`+. Chaque constat : gravité, type, emplacement, reproduction (données fictives), propriétaire, correctif proposé, exigence de test. Gravité : critique / élevée / moyenne / faible / info. Type : démontrée (code), soupçon (à investiguer), défense (durcissement), décision (produit requis), documentée (risque accepté écrit).
>
> Aucune vulnérabilité **critique** n'a été trouvée. **3 élevées** : A-1, A-2, A-3 — toutes dans les aiguillages et la confiance du processus principal, correctifs localisés.

## Élevées — à corriger avant clôture du lot

| Constat | Titre | Gravité | Type | Emplacement | Chantier | Correctif |
|---|---|---|---|---|---|---|
| SEC-A-1 (=H-2a) | `PROJECT_OS_DEV_URL` honoré en empaqueté → contenu distant/fichier arbitraire chargé avec pont privilégié ; famille : `PROJECT_OS_USER_DATA`, `PROJECT_OS_WORKSPACES_DIR` | élevée | démontrée | `src/main/main.ts:18,37-39,123,168` ; `app/settings.ts`, `workspace/manager.ts` | CH-78/79 | Ignorer en `isPackaged` ; en dev, valider origine locale explicite |
| SEC-A-2 (=H-2b, H-5, H-9) | Variables désignant du code : `POS_STT_WORKER`, `POS_STT_ENGINE_DIR`, `POS_POINT_ENTRY`, `PROJECT_OS_CONVERTER` ; repli `cwd()` ; worker hérite tout `process.env`+`execArgv` | élevée | démontrée | `localEngine.ts:39-71`, `point-admin/process.ts:29-30`, `documents/converter.ts:28,61-66` | CH-79 | Ignorer en empaqueté ; env liste blanche + `execArgv:[]` ; pas de repli cwd en prod |
| SEC-A-3 (=B-14) | Confiance d'origine par préfixe : `startsWith('file://')` / `startsWith(DEV_URL)` → tout fichier local ou origine-suffixe devient « de confiance » (pont IPC + micro) | élevée | démontrée, latente | `main.ts:37-39` + consommateurs 115-117,153-161,187-194 | CH-78 | Origines exactes parsées ; `file:` limité à l'arborescence applicative |

## Moyennes

| Constat | Titre | Gravité | Type | Emplacement | Chantier | Correctif |
|---|---|---|---|---|---|---|
| SEC-D-1 | Identifiants SQL issus du schéma d'une base hostile interpolés non cités (`SELECT … FROM ${t}`, `INSERT INTO ${table} (${cols})`, clés PK, étapes `via`) | moyenne | démontrée | `sync/service.ts:1592`, `realign.ts:150,172`, `scopes.ts:131-164`, `authority.ts:959,993,1401` | CH-80 (+CH-82 pour authority) | Liste blanche `[A-Za-z_][\w]*` + guillemets sur tout identifiant d'introspection |
| SEC-D-2 | Déclencheurs/vues hostiles préservés à la restauration et à la jointure ; `integrity()` ne contrôle que les noms, pas le SQL | moyenne | démontrée | `sync/station.ts:109-131`, `backup/audit.ts:270-309`, `db/migrations.ts` | CH-80 | Liste attendue d'objets de schéma ; comparer le texte `sql` |
| SEC-E-2 | Parties compagnons XLSX (`sharedStrings`, `workbook`, `dateStyles`) sans budget d'éléments → OOM backend | moyenne | démontrée | `core/imports/xlsx.ts:58-137` (vs garde IMP-6 :437-468) | CH-81 | Helper `partXml` appliquant `rawDepthExceeds`+`rawElementsExceed` |
| SEC-A-4 | Fenêtre principale sans les garde-fous des hôtes isolés (`will-redirect`, `will-frame-navigate`, `will-download`, device perms, WebRTC, `navigateOnDragDrop`, `devTools`, `safeDialogs`) | moyenne | défense | `main.ts:95-125,153-161` | CH-78 | Aligner sur le modèle des hôtes |
| SEC-F-1 | Crash du point si `accountOfToken` lève (jetons corrompus) — DoS durable, sans filet processus | modéré | vulnérabilité confirmée | `authority.ts:197-233`, `server.ts:233`, `main.ts:79-95` | CH-82 | try/catch→500 + `uncaughtException`/`unhandledRejection` |
| SEC-F-2 | Inscriptions de nœuds non bornées + fichier de jetons relu/réécrit entier par requête | faible-modéré | vulnérabilité confirmée | `authority.ts:196-261` | CH-82 | Plafond de nœuds/compte + purge |
| SEC-F-3 | Snapshot servie entièrement en mémoire, non bornée côté point | faible-modéré | vulnérabilité confirmée | `authority.ts:318,404`, `server.ts:394-395` | CH-82 | `createReadStream` + borne configurable |
| SEC-F-5 | Permissions POSIX non resserrées sur le dossier/espace/contenus du point (~0644/0755) | faible-modéré | vulnérabilité confirmée | `contents.ts:99-186`, `hosting/service.ts` | CH-82 | 0700 dossiers / 0600 fichiers |
| SEC-C-1 | `sync_ops` conserve le texte intégral des envois IA (`providers.run` non capté) — persiste en clair, voyage dans export/`.posbackup` | moyenne | démontrée + **décision** | `sync/service.ts:1036-1050`, `capture.ts:91` | décision → CH-80 | Selon décision : retenir (documenter) ou `PARAMS_WITHHELD` pour ops non rejouées |
| SEC-C-2 | Export JSON inclut toutes les tables de poste (`sync_ops`, `provider_*`, `connector_*`, `recording_*`, `extension_*`, `hosting_*`) | moyenne | démontrée + **décision** | `backup/export.ts:40-129` | décision → CH-80 | Selon décision : exclusion ou section « poste » documentée + avertissement |
| SEC-G-1 | Verrous anti-sortie-IA indexés sur `relaysAiOutput` **déclaré** — extension qui ne déclare pas obtient `data.apply` via `network.hosts` | moyenne | structurel — **décision** | `manifest.ts:225-228`, `service.ts:823-827,1309`, `broker.ts:576` | décision | Documenter risque accepté OU restreindre `data.apply` quand `network.hosts` accordé |
| SEC-H-1 | Installateur/exécutable non signés ; `signAndEditExecutable:false` prive aussi l'ancrage `asarIntegrity` | moyenne | défense + décision distribution (ouverte) | `electron-builder.yml:40` | décision (OPEN_QUESTIONS) | `signExecutable:false` si seule la signature est indécise ; sinon certificat |
| SEC-H-3 | `dist:win` produirait un installateur dégradé : sherpa absent de node_modules (warn non bloquant), `build/engine/dl/` périmé ~640 Mio, `check-package.mjs` ne contrôle pas les extraResources | moyenne | démontrée (état du poste) | `electron-builder.yml:18-37`, `scripts/check-package.mjs` | CH-84 | Garde extraResources dans le pipeline ; `npm ci`+`fetch-local-stt` avant build |
| SEC-H-4 | Electron 44.4.5 alors que 44.7.0 existe (44.5.1 = backports sécurité amont) ; exposition limitée sans contenu distant | faible-moyenne | composant obsolète | `package.json:38`, lock | CH-84 | `npm update electron` + revue + verify |
| SEC-D-5 | Aucun durcissement ACL Windows ; modes POSIX restrictifs seulement sur le magasin de contenus | faible-moyenne | **implémenté** (CH-102 : ACL NTFS compte courant + SYSTEM sur espace, réglages, dossiers de point ; résidu : autre administrateur local, non-NTFS en repli — `docs/securite/SEC102_ACL_NTFS.md`) | `util/acl.ts`, `workspace/manager.ts`, `main.ts`, `hosting/service.ts`, `point-admin/archive.ts` | CH-79 (POSIX) + CH-102 (NTFS) | ACL NTFS via `icacls`, marqueur `.project-os-acl`, journal `security.acl.*` ; hors NTFS : repli documenté |
| SEC-D-4 | `.posbackup` sans authenticité (anti-corruption, pas anti-falsification) | faible-moyenne | **corrigé** (CH-85 : enveloppe POSENC authentifiée par blocs) | `core/backup/format.ts:54-75`, `backup/crypto.ts` | CH-85 | Chiffrement AES-256-GCM authentifié + guide ; résidu : origine non prouvée, documenté |
| SEC-B-15 | Choix de compte sans authentification locale (conçu, non construit ; écritures jamais émises sans jeton du titulaire) | moyenne | **corrigé** (CH-96 : code local opt-in par compte, politique du poste « code exigé » ou aucun — décision propriétaire « les 3 modes ») | `access/service.ts`, `access/pin.ts`, guide 13 | CH-96 | Empreinte scrypt dans le coffre du poste (`access/pin.<id>`), temporisation bornée, retrait administrateur tracé ; **résidu documenté** : réinitialisation possible par un compte gestionnaire (borne « non-administrateur »), fichiers de l'espace hors de portée |
| SEC-B-16 | Jetons de compte sans expiration | moyenne | **corrigé** (CH-97 : `expiresAt` à l'émission — 90 jours, `POS_SYNC_TOKEN_TTL_DAYS` ; rotation par le titulaire `POST /v1/tokens/rotate`, grâce bornée 30 s du sortant ; grand-père conservé ; renouvellement proactif du poste, erreur `token_expired` normalisée ; essais `tests/integration/sync-jetons-b16.test.ts`) | `authority.ts` (`expiresAt`, `tokenEntryState`, `tokenDeniedReason`, `rotateToken`), `server.ts` (`/v1/tokens/rotate`), `core/sync/protocol.ts`, `modules/sync/service.ts` | CH-97 | Durée de vie bornée adoptée (« mono-poste par compte ») ; bootstrap inchangé |

## Faibles — corrections groupées

| Constat | Titre | Emplacement | Chantier |
|---|---|---|---|
| SEC-A-5 (=E-1) | `shell.showItemInFolder` sans confinement (vs `openPath` borné) ; usage légitime : aperçu PDF en %TEMP% | `shell-handlers.ts:95-98` | CH-78 |
| SEC-A-6 (=D-7a) | Charge IPC non bornée avant distribution | `main.ts:187-195` | CH-78 |
| SEC-A-7 | `shell.copySecret` copie une chaîne arbitraire du renderer | `shell-handlers.ts:99` | CH-78 |
| SEC-A-8 | Drapeaux affaiblissants (`--disable-web-security`, `--inspect`…) non détectés pour l'app | `main.ts:24` | CH-78 |
| SEC-A-9 | Preload du canal extensions écrit dans %TEMP% (TOCTOU) | `extension-host/host.ts:48-59` | CH-78 (info — documenter ou renforcer) |
| SEC-A-10 | = SEC-H-1 | `electron-builder.yml:40` | décision |
| SEC-D-3 | Pas de borne absolue de taille décompressée à la restauration | `backup/archive.ts:188-195,469-486`, `stream-zip.ts:362` | CH-80 |
| SEC-D-6 | Pas de contrôle d'ascendance sur les écritures hors magasin (`files/**`) | `util/files.ts:23-255` | CH-80 |
| SEC-D-7 | Entrées API résiduelles non bornées (`fieldValues`, `definition`…) | `contracts/api/common.ts:10-17`, `core.ts:88,136,189`, `shell.ts:8` | CH-81 |
| SEC-D-8 | `settings.json` sans mode restrictif | `app/settings.ts` | CH-79 |
| SEC-D-9 | Manifeste d'espace et écritures directes sans `fsync` | `workspace/manager.ts:156-158`, `recordings/shares.ts:1067` | CH-79 |
| SEC-D-10 | Transactions imbriquées sans SAVEPOINT | `db/sqlite.ts:96-122`, `session.ts:227` | CH-80 |
| SEC-E-3 | Cardinalité `entries` du manifeste `.posbackup` non bornée | `core/backup/format.ts:73` | CH-81 |
| SEC-E-4 | Copies de partage d'enregistrements écrites hors garde-fous du magasin | `recordings/shares.ts:1049-1077` | CH-80 |
| SEC-C-3 | Secrets <4 car. acceptés mais jamais masqués (`scrubSecrets` ≥4) | `contracts/api/providers.ts:103`, `connectors.ts` | CH-83 |
| SEC-C-4 | `.posbackup` embarque le journal de poste complet — non documenté | `backup/archive.ts:199-280` | décision C-2 + doc O |
| SEC-C-5 | `details.message` IPC peut renvoyer des chemins natifs au rendu | `dispatcher.ts:27-36,250-280` | CH-80 |
| SEC-C-6 | Jetons « une fois » retenus dans l'état React | `HostingPage.tsx:62-74,148,269` | CH-83 |
| SEC-C-7 | `0o600 secrets.json` sans effet NTFS (protection = profil) | `app/secrets.ts` | doc |
| SEC-C-8 | Anonymisation ne masque pas un secret posé dans l'espace | `anonymize.ts` | doc |
| SEC-C-9 | Poste sans trousseau OS : refus sec par défaut ; coffre applicatif `.posvault` (POSENC, mot de passe), coffre déclaré, ou acceptation de risque explicite tracée dans `events` + réglages poste (révocable) | `app/vault.ts`, `features/vault/` | CH-87 (décision propriétaire) |
| SEC-F-4 | Aucune borne de connexions ni timeouts explicites du point | `server.ts:425` | CH-82 |
| SEC-F-6 | `POS_SYNC_PORT` invalide → crash au lieu du refus lisible | `sync-server/main.ts:83` | CH-82 |
| SEC-F-11 | `opts.token` (bootstrap clair) capturé par la closure | `server.ts:197` | CH-82 |
| SEC-F-15 | Lacunes de tests (400, PUT tronqué, en-têtes, port, jetons corrompus…) | `sync-server/**` | CH-82 |
| SEC-H-5 | Repli `process.cwd()` moteur STT | `localEngine.ts` | CH-79 |
| SEC-H-8 | Dérive package.json↔lock + plages `^` assumées | `package-lock.json` | CH-84 |
| SEC-H-9 | Worker STT hérite tout env + `execArgv` | `localEngine.ts` | CH-79 |
| SEC-H-11 | DevTools/`--inspect` accessibles en production | `main.ts:95-112` | CH-78 |
| SEC-H-12 | Installateur NSIS : une seconde installation par utilisateur **désinstalle silencieusement l'existante** ; désinstallateur supprime `Project OS.lnk` **par nom** ; raccourci bureau résiduel après désinstallation (comportement electron-builder, données `userData` hors dossier d'install préservées) | `electron-builder.yml` nsis, `build/installer.nsh` | **partiellement corrigé (CH-98)** : suppression des raccourcis désormais **vérifiée par cible** (COM IShellLinkW — un `.lnk` dont la cible ne pointe pas vers l'exécutable désinstallé est préservé ; preuve rejouée sur leurres `notepad.exe`) + avertissement OK/Annuler en réinstallation **interactive** ; **limites assumées** : désinstallation silencieuse de l'existante persistante en mode `/S` (aucune interaction possible) et clé d'identité GUID partagée par conception (détection de mise à niveau) |

## Risques acceptés à documenter (pas de code)

| Constat | Décision | Où |
|---|---|---|
| SEC-G-2 | Extensions inertes hors Linux (fail-closed testé) ; X4 avant activation Windows | registre N |
| SEC-G-3 | WebDAV sans ETag admis (asymétrie vs CalDAV) | docs connecteurs |
| SEC-G-4..G-10 | `data.apply`+réseau averti, mode individuel, overwrite_both_sides, collection CalDAV partagée, coffre ≠ bac à sable, couverture à exécuter, restauration distante | docs securite |
| SEC-F-7/8/9/10/12/13/14 | Rotation bootstrap à l'arrêt, épinglage sans dates, `/v1/identity`, point-admin=détenteur du dossier, GET ops hors file, limitation par IP, point voit tout en clair | `POINT_SYNCHRONISATION.md` (O) |
| SEC-H-6/7/10 | 10 CVE outillage non livrées, binaires builder anciens, pas de canal de diffusion signée | `DEPENDENCIES.md` + OPEN_QUESTIONS |
| SEC-E-5 | Anonymisation : texte libre non repérable | doc export |

## Suites de tests à rejouer sur l'assemblage final

- `tests/security/extensions/**` (17 fichiers), `api-guard`, `access-*`, `sync-*`, `secrets-*`, `backup*`, `capture-*`, `extensions-*`, `point-package`, `sync-contenus-point`.
- e2e : `extensions-host.spec.ts` (échec explicite attendu sous Windows), `sync-epinglage`-réels, `coffre-restart`, `access-consequences`, `connectors-*`, `providers`, `recordings`.
- Nouveaux tests de régression exigés par chaque chantier (échouer avant, passer après).

## CH-90 — revue cryptographique indépendante POSENC/POSVAULT + fuzz (2026-10-12)

Revue des formats maison (`crypto.ts`, `vault.ts`, `stream-zip.ts`) + batterie de fuzz déterministe
(`tests/unit/backup-posenc-fuzz.test.ts`, 107 essais, graine fixe mulberry32, contrefacteur POSENC v1
indépendant) : troncature à chaque offset, corruption octet par octet, en-têtes JSON hostiles,
réordonnancement/suppression/duplication de blocs, même batterie sur `.posvault`, structure ZIP menteuse
sur source déchiffrée. Verdicts par point : (1) nonce unique par écriture et par bloc — conforme ;
(2) AAD en-tête+index+dernier — conforme ; (3) bornes d'en-tête avant KDF/allocation — conforme ;
(4) oracle : message, code et coût identiques — conforme ; (5) stream-zip borné — conforme après
corrections C-1/C-2 ; (6) coffre : verrouillage/scope/erreurs conformes — limites documentées C-5 à C-8 ;
(7) frein = scrypt mesuré ~100 ms/essai, pas de plafond de tentatives — documenté C-6.

| Constat | Titre | Gravité | Type | Emplacement | Statut |
|---|---|---|---|---|---|
| CH-90-C-1 | `PosencReader.chunks()` acceptait une position négative **silencieusement** (repli `subarray` → morceau vide/autre, pas d'erreur) ; `readAt`/`chunks` après `close()` levaient `EBADF` brut ; `readSync` en défaut propageait l'erreur brute | faible | démontrée (fuzz + reproduction) | `crypto.ts` | **corrigé** : bornes identiques à `readAt`, lecteur fermé → `PosError INTERNAL`, E/S → `invalidBody`/`invalidHeader` (tests (h)) |
| CH-90-C-2 | `FileZipSource` : `chunks(-5)` → `RangeError` brut, lecture après `close()` → `EBADF`, `chunks`/`stream` sans borne `position+length ≤ size` | faible | démontrée | `stream-zip.ts` | **corrigé** : `checkRange` commun, `readSync` normalisé (`corrupted`), fermeture → `INTERNAL` (tests (h)) |
| CH-90-C-3 | `closeSync(fd)` dans le `catch` d'ouverture pouvait masquer l'erreur d'origine si le descripteur est lui-même en défaut | info | défense | `crypto.ts` `open`/`openSync` | **corrigé** (try/catch) |
| CH-90-C-4 | Cache des blocs déchiffrés ≤ 8 : jusqu'à ~512 Mio si `chunkBytes` 64 Mio sur un fichier hostile aux bornes — borné mais massif | info | défense en profondeur | `crypto.ts` `plainBlock` | inchangé (allocation bornée par le format ; lecteur local d'archives — noté) |
| CH-90-C-5 | Acceptation « sans coffre » forgeable par écriture directe de `vault.json` (réglage du poste) — contournement de l'API et de son refus « coffre présent » | faible | **documentée** — modèle de menace | `vault.ts` `loadConfig` | risque accepté : poste compromis hors périmètre (`SEC01_MODELE_MENACES` §4) ; atténué par la trace `security.vault.risk_accepted`/`cleartext_backup` au journal de l'espace |
| CH-90-C-6 | Aucune temporisation ni plafond de tentatives à `vault.unlock` : le frein est scrypt (~100 ms/essai mesuré) ; un attaquant copiant le fichier attaque hors-ligne où aucune tempo applicative ne tient | info | **corrigée** (CH-95) | `vault.ts` `unlock` | temporisation progressive in-app ajoutée : fenêtre 0,5 s→30 s avant chaque tentative après échec, `details.retryAfterMs`, état session par chemin (reset au succès, jamais par `lock`/`forget`) ; limite assumée : relance = compteur à zéro, la défense hors-ligne reste scrypt + mot de passe robuste |
| CH-90-C-7 | `readPayload` refuse un coffre > 4 Mio **avant** authentification GCM (message distinct, même code `VALIDATION`) : distingue « gros fichier bien trame » — visible en clair, pas d'info sur le mot de passe | info | documentée | `vault.ts` `readPayload` | conforme : ordre refus-structurel avant coût de lecture est voulu |
| CH-90-C-8 | Mot de passe et clé dérivée vivent dans le tas JS jusqu'au GC (chaînes immuables, aucune zeroisation possible ; la clé dérivée n'existe que pendant une opération) | info | documentée — limite Node.js | `vault.ts`, `crypto.ts` | hors portée applicative (modèle de menace) |
| CH-90-C-9 | `create()` du coffre : `existsSync` puis tmp+rename — TOCTOU inter-processus (POSIX remplacerait un fichier apparu entre-temps) | info | documentée — mono-instance applicative supposée | `vault.ts` `writePayload` | hors portée (verrou d'instance Electron) |

## Revue du 2026-10-14 (reprise, zones 1 à 4)

Revue en lecture seule du 2026-10-14, puis correctifs le même jour par la coordination (seule agente). Le détail par
constat (statut, commit, essai, limites) est dans `docs/chantiers/controle/revues/2026-10-14-reprise-suites.md` ; les
revues elles-mêmes sont à côté (`2026-10-14-reprise-zone-*.md`). Les constats de sécurité sont résumés ci-dessous.

| Constat | Titre | Gravité | Statut |
|---|---|---|---|
| Z1 M-1 | Contrôle de schéma D-2 contourné par un nom « sqlite? » | majeure | **corrigé** (`e352dffa`) |
| Z1 M-2 / Z2 m7 | Jetons « grand-père » sans échéance | majeure | **décision propriétaire** (échéance par défaut de 90 jours proposée) |
| Z1 M-3 | Comptes Entra ID (`S-1-12-1-…`) jamais durcis ; échec des réglages visible seulement en console | majeure | **corrigé**, Windows non vérifié (`489a1080`) |
| Z1 M-4 / Z2 M2 | Rotation de jeton : jeton neuf perdu, poste coupé du point | majeure | **corrigé** (`8e0d3a5e`, rotation en deux temps) |
| Z1 m-1 | Frein du coffre contourné par un alias de chemin | mineure | **corrigé**, Windows non vérifié (`b1eecd33`) |
| Z1 m-2 | En-tête POSENC hostile : ~7 s de blocage du processus principal | mineure | **corrigé** (`b1eecd33`) |
| Z1 m-3 | Ouverture bloquante d'une FIFO fournie par l'interface | mineure | **corrigé** sous POSIX, Windows non vérifié (`b1eecd33`) |
| Z1 m-5, m-13 | Fichiers privés sans `fsync` ; mode des jetons non appliqué | mineure | **corrigé** (`b1eecd33`) |
| Z1 m-6 | Démarrage en échec sans fenêtre ni message | mineure | **corrigé** (`b1eecd33`) |
| Z1 m-7 | `vault.json` illisible remis à zéro en silence | mineure | **corrigé** (`b1eecd33`) |
| Z1 m-10 | Options affaiblissantes journalisées ; aucun fusible Electron | mineure | **décision** (Playwright et XLSB dépendent des fusibles) |
| Z1 m-12 | Paramètres KDF sous OWASP | mineure | **décision** |
| Z1 m-14 | Catalogue d'intégrité indisponible : repli muet | mineure | **corrigé** (`4e428615`) |
| Z1 m-4, m-8, m-9, m-11 | Chemins du coffre, première pose de code, presse-papiers, `showItemInFolder` | mineure | **accepté** (limites documentées) |
| Z2 M1 | Copies notées servies avant réception, retraits perdus | majeure | **corrigé** (`a9598639`) |
| Z2 m2, m3 | Troncature à 1000 copies ; cache jugé sur la taille seule | mineure | **corrigé** (`96a83dfd`) |
| Z3 | `expectedAccountId` absent du pont (U-16 (a)) | majeure | **corrigé** (`7eb61fb8`) ; régression corrigée (`23808de2`) |
| Z4 | Worker XLSB sans confinement ; dépendance au fusible `RunAsNode` non écrite | majeure | **corrigé** par le modèle de permissions de Node, réseau non couvert, Windows non vérifié (`0fdc2390`) |
| Z4 | Recette de nuit : pointe mouvante exécutée, compte jetable déclaratif | majeure | **corrigé**, Windows non vérifié (`0fd4910a`) |
| Z4 | Compte jetable laissé si la suppression du profil échoue | majeure (soupçonnée) | **corrigé**, Windows non vérifié (`0fdc2390`) |
| Audit S1 | Valeur égale au nom de compte Windows du propriétaire dans des chemins d'essai | à arbitrer | **décision propriétaire** (coïncidence ou non) ; valeur jamais reproduite |

