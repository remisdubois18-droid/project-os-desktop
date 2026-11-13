# CH-91 / SEC-01 — Limites documentées, vérifiées dans le code

> Chantier de **vérification et de preuve** : lecture du code assemblé, petits tests d'assertion, rapport — pas de refonte.
> Branche `devin/sec-limites`, worktree `sec-limites`, HEAD de départ `3c0a819d`. Poste Windows 11, Node 24.21.0.
> Verdicts : **vrai** / **faux** / **partiel** — aucun constat ne s'est révélé faux : aucune ligne nouvelle au
> `REGISTRE_CONSTATS.md` n'est requise par ce chantier.

## A. Les huit limites/réclamations documentées

### A.1 — `sync_received` sans `account_id` : **vrai — levée par CH-99** (`sync.0015_received_account`, worktree `sec-syncid`)

- **État vérifié au CH-91** : colonnes `id, point_seq, method, account_name, outcome, error, received_at` ; `sync_ops` portait seule `account_id TEXT NOT NULL` ; le filtre du journal portait sur `account_name` (« deux comptes de même nom partageraient ces lignes »).
- **État après CH-99** : `ALTER TABLE sync_received ADD COLUMN account_id TEXT` (migration additive idempotente `sync/index.ts`, épinglée `migrations-frozen`) ; les trois écritures portent l'identifiant réel du compte auteur (`service.ts` : `receiveInReplay` — `r.accountId` de l'opération reçue ; ligne « own » — `op.account_id` du journal ; ligne `applied`/`failed` du rejeu — `op.accountId`). Le filtre du journal porte désormais sur `account_id`, avec repli documenté sur le nom pour les seules lignes sans identifiant.
- **Remplissage des lignes anciennes** : compte de l'opération locale pour les réceptions « own » (et toute ligne dont l'identifiant est une opération du journal, dont « à appliquer au retour ») ; compte relevé par objet touché (`sync_received_entities`, EC-56) pour les appliquées ; `NULL` sinon (auteur non déductible — nom seul conservé ; collision résiduelle limitée à ces lignes anciennes entre homonymes). Même remplissage après report d'une copie d'avant la colonne au réalignement (`realign.ts`).
- Essais : `tests/unit/sync-received-account.test.ts` (colonne ajoutée, remplissage par provenance, NULL sinon, idempotence) ; `tests/integration/sec-b17-journal-compte.test.ts` (deux comptes homonymes : journaux séparés, repli nom sur ligne `NULL`) ; `sec91-limites.test.ts` retourné en garde-fou inverse (la colonne doit rester) ; `sync-source-rejeu.test.ts` (`account_id` porté aux trois issues, contrat `SyncReceivedFailure.accountId`).

### A.2 — Ascendance POSIX éteinte sous Windows ; `lstat` refuse les jonctions ; pas de contrôle de propriété sous Windows : **vrai**

- `src/backend/util/ancestry.ts:142-143` — `requireTrustedAncestry` rend `null` dès que `process.platform === 'win32'` (ou `getuid` absent) : aucune marche, aucun contrôle de lien/propriété. `requireTrustedDir` est également inerte sous Windows (`ancestry.ts:68-69`). En-tête du fichier (`ancestry.ts:8-10`) documente la limite.
- `src/backend/util/files.ts:50-79` (`requireConfinedPath`) — la racine `within`, chaque ancêtre existant de la cible (`files.ts:66-76`) et la cible elle-même (`files.ts:77-78`) sont relevés par `lstat` : un lien symbolique — **dont une jonction NTFS** — refuse l'écriture avant tout effet (`VALIDATION`, `LINK_REFUSED` `files.ts:37`). La politique POSIX (`requireTrustedAncestry`, `files.ts:60`) ne reçoit que le `null` inerte sous Windows.
- Essais existants réels sous Windows : `tests/unit/files-ancetres.test.ts` (jonctions créées sans privilège, refus sur 5 voies d'écriture). Essai ajouté : même fichier, la marche rend `null` sous `win32`, non nulle sous POSIX — épinglé des deux côtés.

### A.3 — `.posbackup` hérité en clair accepté à l'inspection et à la restauration, avec avertissement : **vrai** (nuance d'emplacement de l'avertissement)

- `src/backend/modules/backup/archive.ts:451-466` (`openArchiveSource`) : POSENC reconnu à l'en-tête, sinon ZIP ordinaire `encrypted: false` — jamais refusé pour ce motif.
- `archive.ts:536-540` (`verifyArchiveContent`) : l'inspection émet le constat « Archive non chiffrée (format ZIP hérité) — acceptée pour compatibilité. » ; restauration par le même chemin (`restoreArchive`) — la compatibilité est réelle de bout en bout.
- Nuance : l'avertissement n'est **pas** une bannière dédiée — il figure dans la liste des contrôles rendue par `InspectionSummary` (`src/renderer/features/backup/common.tsx`, affichée par `RestoreBackupDialog.tsx`/`BackupPage.tsx` — `info.encrypted ? ' · chiffrée (POSENC v1)' : ''` (2026-11-13 : le texte affiché est maintenant `' · chiffrée'`, V2-4) à côté). La réclamation « avertissement produit » est vraie ; sa forme exacte est « un contrôle listé », pas « une alerte ».
- Contrat : `src/core/contracts/api/backup.ts:35-46` — `.posbackup` réservé au chiffré ; `.zip` en clair réservé aux instantanés internes ; mot de passe ignoré pour l'hérité.
- Essai ajouté : `tests/integration/sec91-limites.test.ts` — `.zip` en clair → `valid:true`, `encrypted:false`, constat de compatibilité dans `checks`, restauration en copie réussie.

### A.4 — `secrets.json` non migré automatiquement vers `.posvault` ; coexistence réelle : **vrai**

- `src/main/main.ts:216-227` : `VaultManager` reçoit `osStore = FileSecretStore(userData/secrets.json, safeStorageCipher(...))` — le magasin OS reste câblé sur `secrets.json` ; le coffre applicatif est un magasin distinct (`src/backend/app/vault.ts`, `DEFAULT_VAULT_FILE = 'secrets.posvault'`).
- `vault.ts` : `migratePlaintext` ne concerne que `secrets.plaintext.json` (repli sous acceptation de risque) — aucune migration `secrets.json` → `.posvault` n'existe dans le code ; la bascule se fait par « retirer la déclaration » (le secret OS reste dans son fichier, `activeStore()` arbitre).
- Coexistence tenue par essai existant : `tests/unit/vault-manager.test.ts:219-234` — clé écrite dans le coffre OS, coffre applicatif créé : l'ancienne clé reste dans l'ancien coffre et redevient visible après `forget`. Interface : `features/vault/` documente les trois états.

### A.5 — Exports JSON/CSV matérialisés en mémoire, pas de flux ; taille maximale réelle : **vrai à la date de l'audit** ; **corrigé par CH-100** (écriture en flux)

- **Constat à la date de l'audit** (avant CH-100) : JSON — méthodes, projets, objets, liens, propositions, événements tous accumulés, autres tables ligne à ligne, puis `JSON.stringify(out)` → document entier en mémoire ; `encryptPayload` → un seul tampon chiffré ; `writeExportFile` l'écrivait d'un coup. CSV — lots de 500 lignes accumulés, `toCsv` → une seule chaîne, même chiffrement « tout en mémoire ». Limite effective : ~2 à 3× la taille du document en clair + bornes V8.
- **Corrigé par CH-100** (worktree `sec-stream`) : les deux exports emploient désormais `writePosencExport` (`backup/export.ts`) — `PosencSink` sur le temporaire de `streamExportFile` (`util/export-target.ts`), fragments de ~256 Kio chiffrés bloc à bloc, bloc authentifié terminal, `fsync`, fermeture, puis publication atomique par renommage (identique aux `.posbackup`). Le document JSON est sérialisé élément par élément — octet-pour-octet la forme `JSON.stringify(doc, null, 2)` historique ; les événements sont paginés par 1000 (`seq` croissant) et les tables ligne à ligne par pages de 500 (`rowid`) ; les listes objets/liens/propositions sont lues projet par projet. Le CSV est émis par lots de 500 lignes (`audit.ts:streamCsv`), octets identiques au `toCsv` historique.
- **Borne mémoire désormais** : une page SQL (500/1 000 lignes) ou une liste d'un projet, un élément sérialisé, ~256 Kio de tampon d'émission et ~4 Mio de bloc POSENC en vol — le document ni son double chiffré ne sont jamais matérialisés. Reste matérialisé **par construction** : catalogue méthodes/projets (petit), et **l'export anonymisé** dont l'annuaire des pseudonymes exige le balayage complet des sections (volume des données, jamais la chaîne du document). Mesure honnête (`tests/integration/backup-export-stream.test.ts`, ensemble vivant sous `gc` forcé) : export de 33,5 Mio → pic `heapUsed` +18,7 Mio (< taille du fichier ; l'ancien chemin exigeait ~100 Mio pour le même document).
- Annulation (`backup.cancel`, `RunControl` vérifié entre deux lots) : erreur `CANCELLED`, temporaire supprimé, rien de partiel à destination — vérifié par essai.

### A.6 — Verrous anti-sortie-IA : `relaysAiOutput` déclaré vs `network.hosts` (CH-86) : **vrai** — le contournement « omettre la déclaration en utilisant `network.hosts` » **ne fonctionne pas**

Deux clés indépendantes verrouillent l'application sans confirmation :

- `relaysAiOutput === true` (déclaration volontaire, D-08) : `broker.ts:578` (toute proposition `pending`), `service.ts:1309-1311` (accord `data.apply` refusé), `service.ts:509-516` (accords retirés à l'installation d'une telle version), `InstallDialog.tsx:163`.
- **Accord `network.hosts` en vigueur à hôtes non vides** (CH-86, indépendant de la déclaration) : `broker.ts:585-587` — relu en base à chaque appel, verrou `confirmation_required` même si le manifeste ne déclare ni `relaysAiOutput` ni `network.hosts`. Couches autour : `data.apply` + `network.hosts` dans un même manifeste → constat bloquant `apply_network` à l'inspection (`manifest.ts:229-231`) ; accord `data.apply` refusé quand la version déclare le réseau (`service.ts:1317-1319`) ; sans `network.hosts` déclaré, aucun accord réseau possible (`service.ts:1295-1297`) et le Worker isolé n'a aucune API réseau — le seul chemin réseau passe par le courtier.

Résidu **documenté** (SEC-G-1, inchangé) : la sortie d'IA peut atteindre l'extension par une voie qui n'est ni `relaysAiOutput` ni `network.hosts` — `files.choose`, `input`, `data.read` — et `data.apply` resterait alors actif. C'est la limite acceptée par décision du propriétaire, pas un défaut du verrou CH-86.

Essais existants couvrant le scénario demandé : `tests/integration/extensions-writes.test.ts:545-622` — accord `network.hosts` posé en base **sans** que le manifeste le déclare → propositions `pending` pour création et modification ; retrait → l'application reprend ; refus à l'accord et à l'inspection éprouvés aussi.

### A.7 — `signAndEditExecutable:false` → pas d'`asarIntegrity` dans le paquet : **vrai**, vérifié sur l'artefact du clone principal (lecture seule)

- `electron-builder.yml:45` : `signAndEditExecutable: false` — commentaire : « Pas de signature ni d'édition des métadonnées de l'exécutable ».
- Artefact : `project-os-desktop\release\win-unpacked\resources\app.asar` — en-tête relu (`tools/check-asar-integrity.cjs`) : 11 entrées, toutes avec champ `integrity` par fichier, **aucun `electronAsarIntegrity`** au niveau de l'en-tête.
- Exécutable `release\win-unpacked\Project OS.exe` (246 302 208 octets, relu) : la chaîne `electronAsarIntegrity` est **absente** du binaire ; sentinelle de fusibles à l'offset 199 416 024, fil `101100011` — position 5 `embeddedAsarIntegrityValidation = 0` (désactivée). Rien dans le paquet n'ancre l'intégrité de l'asar dans l'exécutable — constat SEC-H-1 confirmé sur l'artefact réel, pas seulement la configuration.

### A.8 — Borne « toujours permises » = 57 après CH-87 : **vrai**, exactement 57 et toutes dans le catalogue

- `src/core/access/catalog.ts` : `CapabilityPrecision.always` → `buildRules` dérive une règle par méthode de `API_MODULE_PARAMS` (`src/core/contracts/api/index.ts`).
- Comptage effectué sur l'assemblage : **354 méthodes** de contrat ; **57** règles `always` ; 0 méthode `always` absente des contrats ; 0 méthode de contrat sans règle ; 0 précision orpheline ni conflit. Les 8 `vault.*` de CH-87 sont dans les 57 (49 + 8).
- Épingle existante : `tests/unit/access.test.ts:80-115` — `always.length ≤ 57`, motifs obligatoires (>10 car.), `items.create` exclu, représentants vérifiés.

## B. Inertie des extensions sous `win32` — tous les points d'entrée

Chaîne : `extensions.*` → `ExtensionService.runInternal` (`service.ts:1598-1679`) → `extensionHostFor` → `ElectronExtensionHost.run` (`host.ts:145-356`). **Deux verrous fail-closed successifs** ; le code de l'extension n'est jamais lu ni transmis sous Windows.

| Point d'entrée | Fichier:ligne | Comportement `win32` vérifié |
|---|---|---|
| `extensions.run` | `service.ts:1590-1591` → `runInternal` | Garde `service.ts:1627-1634` : `host?.status()` indisponible → exécution tracée `isolation_unavailable`, erreur `UNSUPPORTED` « Exécution impossible : … aucun repli ». Le code n'est pas extrait (`loadCode` est après, `service.ts:1635+`). |
| `extensions.panelAction` | `service.ts:1823-1848` → `runInternal` | Même garde ; l'issue est gardée pour l'affichage du panneau (`service.ts:1849-1858`). |
| Exécutions planifiées | `scheduler.ts:20-44` → `scheduleTick` `service.ts:1500-1570` → `app.call('extensions.run')` (`service.ts:1557`) | Le tick crée l'exécution via le dispatcher (contrôle d'accès compris) → même garde → `isolation_unavailable` tracée avec `trigger='schedule'`. |
| `extensions.isolation` | `index.ts:71,94-96`, `service.ts:1436-1438` | Lecture seule : `host.status()` → `{ available:false, reason:'Windows : l’isolation … n’est pas encore vérifiée … aucun repli. Les extensions de contenu restent utilisables.' }` ; sans hôte branché : `NO_HOST_STATUS` (`host-port.ts:81-87`). |
| Enregistrement de l'hôte | `main.ts:232-233` → `createExtensionHost()` → `ElectronExtensionHost` | Créé sur **toutes** plateformes ; `status()` → `platformStatus` (`probe.ts:66-85`) → `PLATFORM_ACTIVATION.win32.active === false` (`probe.ts:31-35`) → indisponible. Effet de bord au démarrage (non une exécution) : le constructeur écrit `userData/extension-channel/run-*/channel-preload.js` 0600 (`host.ts:42-77`) — fichier jamais chargé sans `BrowserWindow`. |
| Hôte lui-même | `host.ts:145-150` | Re-vérifie `status()` avant toute session/fenêtre : `isolation_unavailable` sans processus créé — défense en profondeur si la garde du service était contournée. `windowsChecks` (`probe.ts:151-157`, appel `host.ts:141`) : pré-positionné pour la recette X4, **inatteignable** tant que `active:false`. |
| Courtier (`RunBroker`) | `broker.ts`, instancié `service.ts:1645` | Créé **après** la garde hôte ; n'existe que pendant `host.run` — aucune entrée autonome (il ne répond qu'aux messages du Worker isolé). |
| Extensions déclaratives | `index.ts:4-7`, `manifest.ts:233-241`, `service.ts:1606` | « n'exécute pas de code » → `VALIDATION` avant l'hôte ; contributions = contenu (méthodes, modèles) ; champ `execution` seul déclare du code, un seul `code/….js` ; contributions exécutables refusées à l'inspection (`manifest.ts:250-258,294-300`). |
| `extensions.inspect/install/grant/revoke/policy/setPolicy/create/list/get/disable/enable/uninstall/origins/activity/panels/stop` | `index.ts:54-74` | Métadonnées, accords, création de paquet (auteur) : aucune voie d'exécution — vérifié par lecture (pas de `host.run` hors `runInternal`). |
| Autres moteurs d'exécution | recherche `eval`/`new Function`/`node:vm`/`spawn`/`fork` sur `src/` | Aucun dans le périmètre extensions ; les `spawn`/`fork` trouvés (`point-admin/process.ts:82`, `providers/localEngine.ts:99`, `documents/converter.ts:169`) sont hors extensions. |

Épinglage existant : `tests/unit/extensions-code.test.ts:101,108,131` — `platformStatus` indisponible sous `win32` (raison « recette Windows »), `PLATFORM_ACTIVATION.win32.active === false`, et toute plateforme inactive doit porter « aucun repli » dans sa raison ; `:165-167` épingle la sémantique de `windowsChecks`. Un essai supplémentaire n'est pas requis : la garantie est déjà testée aux deux niveaux (unitaire + e2e).

`tests/e2e/extensions-host.spec.ts` sous Windows : le premier essai (`spec.ts:275-291`) **s'exécute** — non sauté — et exige `expectExplicitFailure` (`spec.ts:114-138`) : `status.available === false`, chaque exécution → `UNSUPPORTED` + « aucun repli », issue `isolation_unavailable`, journal vide, aucun processus, application utilisable — y compris parcours panneau et planifié. Le second essai (`spec.ts:293-298`) est sauté hors Linux/`POS_E2E_SANDBOX_USER`. Le cas Windows est donc **éprouvé comme succès attendu**, jamais ignoré ni compté « vert » sans assertion.

## C. Delta `npm audit` après Electron 44.7.0

- `npm.cmd audit --json` (worktree, `node_modules` = jonction vers le clone principal) : **10 constats** — 8 modérés + 2 hauts, 0 critique. `npm.cmd audit --omit=dev --json` : **0**.
- Composition : chaîne `electron-builder` (`@electron/get`, `app-builder-lib`, `dmg-builder`, `electron-builder-squirrel-windows`, `electron-builder`, `global-agent`, `roarr` — entrées méta de la même cause) + trois avis nommés :
  - `http-cache-semantics` ≤4.2.0 — **GHSA-ch52-4w7c-c8xp** (haut, divulgation possible de réponses en cache multi-utilisateurs) ; chaîne `got` → `cacheable-request`, `dev:true`, usage : téléchargements au build.
  - `source-map-js` 1.0.0-1.2.1 — **GHSA-68fv-2mgg-jv7q** (haut, déni de service de la boucle par décalages de sections) ; chaîne `vite` → `postcss`, `dev:true`.
  - `sprintf-js` — **GHSA-hp3w-g68c-fv3c** (modéré, DoS par précision non bornée) ; chaîne `@electron/get` → `global-agent` → `roarr`, `dev:true`.
- Comparé à SEC-H-6 (Electron 44.4.5) : **delta nul** — mêmes 10 constats, mêmes avis, `--omit=dev` toujours 0. Aucun des 10 ne porte sur le paquet `electron` ; la montée 44.4.5 → 44.7.0 (SEC-H-4, CH-84) corrige des CVE amont (Chromium/Node) que `npm audit` ne trace pas.
- Applicabilité : `files:` = `dist/**` + `package.json` (`electron-builder.yml:9-12`) — **aucun `node_modules` livré** ; les 10 paquets vulnérables n'existent que dans la chaîne de construction/test du poste. `node_modules/electron/package.json` = **44.7.0** (et lock) — SEC-H-4 soldé.

## Essais

| Essai | Statut |
|---|---|
| `vitest run tests/integration/sec91-limites.test.ts` (nouveau, 2 cas) | **réussi** |
| `vitest run tests/unit/files-ancetres.test.ts` (9 cas, +1 nouveau) | **réussi** (jonctions réelles sous Windows) |
| `vitest run tests/unit/extensions-code.test.ts` (21 cas) | **réussi** |
| `npm run typecheck` (tsc node + web) | **réussi** (0 erreur) |
| `npm audit --json` / `--omit=dev --json` | exécuté (10 / 0) |
| Relecture artefact `release/win-unpacked` (clone principal) | exécutée en lecture seule (`tools/check-asar-integrity.cjs`, sondage des fusibles) |
| `tests/e2e/extensions-host.spec.ts` | **non exécuté** dans ce chantier — lu ligne à ligne ; sa branche Windows (`expectExplicitFailure`) a été jouée par la suite complète post-CH-87 (125/125 + 1 ignoré, SUIVI). Le relancer ici nécessiterait la construction e2e complète ; la logique qu'il éprouve est aussi épinglée par les essais unitaire/intégration ci-dessus. |

## Limites de cet audit

- `npm audit` audite le lockfile + `node_modules` partagé avec le clone principal (jonction) : cohérent avec l'assemblage vérifié ; les avis Chromium/Node propres au binaire Electron ne sont pas couverts par cet outil (relevé séparé : SEC-H-4).
- L'inspection de l'artefact porte sur `release/win-unpacked` **existant** du clone principal (construit par CH-84/87) ; pas de reconstruction dans ce chantier.
- La sonde Windows (`windowsChecks`) est lue, non exercée — inatteignable tant que `PLATFORM_ACTIVATION.win32.active === false` ; son épreuve réelle reste la recette X4 (avant toute activation).
- Aucun constat n'étant faux, `REGISTRE_CONSTATS.md` n'est pas modifié ; la nuance d'emplacement de l'avertissement A.3 est consignée ici.
