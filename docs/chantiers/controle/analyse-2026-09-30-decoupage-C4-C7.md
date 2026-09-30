# Découpage des lots C4 à C7 (UC-42) : proposition pour le moment A de la vague 7

Travail en lecture seule, le 2026-09-30, après `git fetch --all --prune`. Bases lues : coordination `d8ea387`,
K `4d05a1a`, M `538d1c2`, L `05c914c`, N `e1a6b21`, G `b17f472`. Marques : **[V]** fait vérifié (code, fiche ou
commande), **[H]** hypothèse, **[P]** proposition. Aucune décision du propriétaire n'est prise ici.

## 1. État vérifié

### 1.1 Ce que C3 fait déjà [V]

- **Capture et journal local** : crochet `ctx.capture.setHook` posé par `sync`. Tables propres au poste `sync_ops`,
  `sync_received`, `sync_state`, `sync_authority_log`, `sync_divergences` (`src/backend/modules/sync/index.ts:215`).
  États `open/pending/applied/refused/local/interrupted`, fixés par `finalState` (`src/core/sync/journal.ts`).
  `baseRevsOf` relève `{id, rev}` et `{itemId, baseRev}`, mais **rien ne s'en sert pour détecter** (commentaire
  « Détection des conflits : C4 »).
- **Inscription et jetons** : `sync.register`, dont le nœud est attribué par le point et gardé dans le coffre ;
  `sync.node` ; `sync.join` (état du point = archive de sauvegarde, retrait des données propres au poste par
  `station.ts`) ; `sync.issueAccountToken` et `sync.revokeAccountToken` (jeton d'amorçage) ; réinscription avec
  `confirm` ; concordance du poste d'origine (`concordance.ts`, SHA-256 des tables répliquées).
- **Réplication** : autorité `src/backend/sync-server/authority.ts`. Même backend embarqué, rejeu par le dispatcher
  sous le compte auteur, ordre total par numéro du point, idempotence (« doublon »), gardes (compte du jeton, nœud,
  horodatage, heure non future → `retry`). Protocole `project-os-sync/1` (`src/core/sync/protocol.ts`), avec les
  routes `/v1/health`, `register`, `snapshot`, `ops` (POST et GET), `tokens`.
- **Hors ligne et reprise** : synchronisation à la demande (`sync.syncNow`, sans boucle de fond). Envoi par lots
  (200 opérations, 4 Mio) ; réception bornée (8 Mio par réponse, 2000 réponses, 30 min) ; une seule reprise sur
  `ECONNRESET` ; renvoi explicite (`resend`) des opérations « ancien nœud » ou « poste non inscrit » ; horloge en
  avance gardée « à envoyer ».
- **Périmètre répliqué** : seuls `core` et `access` déclarent des tables répliquées (`core/index.ts:16`,
  `access/index.ts:70`). `recordings` et `sync` ne déclarent que des données propres au poste. Tous les autres
  modules sont `undeclared`, donc « écrit localement, non synchronisé ».
- **Tests** : `tests/integration/sync-replication.test.ts` (deux postes et un point, coupure, droit retiré hors ligne,
  processus séparé), `sync-review-m3.test.ts`, `sync-relance-lk3.test.ts`, `sync-review-m2r2.test.ts`, `sync.test.ts` ;
  sur la branche K seulement, `sync-station-verrou.test.ts` ; `tests/unit/sync.test.ts`, `sync-point.test.ts` ;
  `tests/e2e/sync.spec.ts`. Dernier `npm run verify` rapporté par K : vert, 1879 tests vitest, 74 Playwright.
  **Je ne l'ai pas relancé.**

### 1.2 Ce qui existe déjà de C4 à C7 [V]

Recherche `git grep` (conflit, conflict, arbitr, sha256, empreinte, promot, promu, `/v1/files`, `/v1/contents`,
`sync.promote`, `sync.move`, `sync.resolve`, host) sur la coordination **et** les branches K, L, M, N, G non
intégrées : **aucun code de C4 à C7**. Les commits de K en avance (LK5 : `station.ts`, `service.ts`, deux tests)
portent sur C3. Ceux de M sont la partie M de l'ADR-K8, en documentation seulement.

- **C4 (conflits)** :
  - un conflit de révision d'un même objet est refusé par le rejeu du point (`requireRev`,
    `src/backend/modules/core/errors.ts:7`, `CONFLICT`). Le poste le garde à l'état `refused` et **sa copie locale
    reste modifiée** : aucun réalignement, aucune fusion (`service.ts:782-785`) ;
  - une opération reçue qui échoue ici est seulement présentée (`sync_received.outcome = 'failed'`) ;
  - pour les références, seule la détection existe : `sync_divergences` (migration `sync.0003_references`), affichée
    dans le journal. Il n'y a ni numérotation définitive (ADR-0013 « proposée ») ni écran d'arbitrage, et aucune
    méthode `sync.conflicts` ;
  - le commentaire de tête d'`authority.ts:11` (« créations concurrentes refusées ») est inexact depuis LK3-6 :
    point mineur à corriger par K.
- **C5 (fichiers)** :
  - rien n'est synchronisé. Les méthodes à chemin local (25, dont `documents.importVersion` et
    `meetings.addAttachment`) et les octets ne sont jamais captés (`LOCAL_PATH_PARAM`,
    `src/core/contracts/capture.ts`) ;
  - les fichiers ne voyagent que dans l'état initial (archive complète, hors `stationFileDirs`) ;
  - éléments réutilisables : `copyFileAtomic`, `sha256File` (`src/backend/util/`), manifeste à empreintes de
    l'archive (`backup/archive.ts`), colonnes `sha256` + `relative_path` (`document_versions`,
    `document_template_versions`, `meeting_attachments`) ;
  - collision possible entre postes : `UNIQUE (document_id, version)` (`documents/migrations.ts:87`) ;
  - transport actuel : JSON en mémoire uniquement. `pointRequest` plafonne à 16 Mio (`service.ts:525`) et le corps
    reçu par le serveur à 64 Kio par défaut (`server.ts:136`). Il n'existe aucun flux binaire ;
  - l'ADR-K8 prévoit un canal `PUT/GET/HEAD /v1/contents/<partage>` et renvoie l'audio à C5 « par le même canal »
    (fiche K, ADR-K8 (b) 2 et (d)).
- **C6 (hébergements)** :
  - les 3 profils `poste`, `serveur-local`, `cloud` sont décrits par leurs faits, tous à l'état « conçu »
    (`HOSTING_PROFILES`, `service.ts:45-73`) ;
  - le point se configure par variables d'environnement (`POS_SYNC_TOKEN`, `HOST`, `PORT`, `TLS_CERT`, `TLS_KEY`,
    `DATA`, `ARCHIVE` ; `sync-server/main.ts`) ;
  - il n'a **aucune entrée empaquetée** : `scripts/build.mjs` ne construit que `main` et `preload`, et le point n'est
    construit que dans les tests (`tests/integration/sync.test.ts:24`). Il n'y a ni recette de conteneur, ni service
    Windows ou systemd, ni documentation d'exploitation, ni sauvegarde propre au point ;
  - le TLS avec un vrai certificat n'est pas vérifié (fiche K), et le client utilise le `fetch` global, sans
    épinglage de certificat (`service.ts:145`).
- **C7 (promotion et changement de point)** : les éléments existent, mais à assembler à la main par l'API :
  `access.enableTeam` (non capté), `backup.create`, démarrage du point avec `POS_SYNC_ARCHIVE`, puis
  `sync.configure`, `issueAccountToken`, `setToken`, `register` (concordance).
  - L'écran le dit : « rejoindre un espace et émettre ou révoquer un jeton ne se font que par l'API et les tests »
    (`SyncPage.tsx:292-297`).
  - Aucun changement de point n'existe. Un nouveau point créé depuis une archive **repart au numéro 0** :
    `sync_authority_log` est une table propre au poste, retirée au premier chargement (`openPointWorkspace`,
    `authority.ts:343`). Jeton et nœud sont liés à l'adresse (`bindSecret`), donc une nouvelle adresse impose une
    ressaisie du jeton et une réinscription.
- **Registre** [V] : lignes `UC42.synchronisation`, `UC42.point-synchronisation`, `UC42.replication-c3` (K,
  intégré) ; `UC42.partage-enregistrements` (K, en développement) ; `TECH.capture-operations` (coordination).
  **Aucune ligne pour C4 à C7.**

## 2. Travail restant par lot

### C4 : conflits (tableau §6 de `COLLABORATION.md`)
- **Reste à faire** [P] :
  1. fusion automatique de champs différents : au point comme à la réception, relire les champs changés depuis
     `baseRev` dans `events` (avant et après) ; s'ils ne recoupent pas ceux de l'opération, rejouer avec la révision
     courante. Faisable dans `sync` **sans toucher `requireRev`** ;
  2. conflit sur un même champ : conflit enregistré, deux valeurs gardées, **réalignement de la copie locale** sur
     celle du point sans nouvelle capture ;
  3. suppression d'un côté, modification de l'autre ;
  4. transition devenue invalide : déjà refusée et présentée, à qualifier comme conflit ;
  5. références : numéro définitif attribué par le point, provisoire hors ligne (ADR-0013) ;
  6. code de projet en double ;
  7. deux nouvelles versions d'un même document (dépend de C5) ;
  8. écran d'arbitrage (garder la mienne, prendre celle du point, saisir) et événement « conflit arbitré ».
- **Fichiers existants touchés** [V] : `src/backend/modules/sync/service.ts` (réception, refus, réalignement),
  `sync-server/authority.ts` (fusion au point, références définitives), `src/core/sync/journal.ts`,
  `src/core/sync/protocol.ts` (références définitives), `src/core/contracts/api/sync.ts`,
  `src/renderer/features/sync/SyncPage.tsx`, et une nouvelle migration `sync.0005_*` (fichier de migrations de K).
  Tout est à K.
- **Fichiers nouveaux probables** [P] : `src/core/sync/conflicts.ts` (classement et fusion à trois voies, logique
  pure), `src/backend/modules/sync/conflicts.ts`, `tests/integration/sync-conflicts*.test.ts`.
- **Dépendances** : ADR-0013 à faire accepter ; C5 pour le cas « deux versions de document » ; références
  provisoires affichées par le noyau (coordination) si une marque « provisoire » est retenue.
- **Chevauchement avec K** : **total**. C4 modifie les mêmes fonctions que l'ADR-K8 (réception, journal, point).

### C5 : fichiers synchronisés par empreinte
- **Reste à faire** [P] :
  - (a) mécanisme de référence de fichier capturable : le fichier est d'abord déposé dans un magasin de contenus de
    l'espace (dépôt non capté), puis un appel **capturable** porte `fileRef`, sans chemin ;
  - (b) canal binaire en flux sur le point (dépôt et lecture par empreinte, contrôle de l'empreinte et de la taille,
    droit de lecture du projet vérifié à la demande), de préférence le **même canal que l'ADR-K8** ;
  - (c) côté poste : dépôt des contenus manquants avant l'envoi, lecture avant le rejeu (sinon `retry`), contrôle de
    l'empreinte ;
  - (d) modules : variantes `fileRef` de `documents.importVersion` et `documents.importTemplateVersion` (L), de
    `meetings.addAttachment` (responsable des réunions), déclarations de réplication des tables `document_*` et
    `meeting_*`, identifiants pris par `newEntityId()` ;
  - (e) génération de document (`documents.generate`) : octets non déterministes au rejeu. Soit la déclarer
    `declared` (locale, limite écrite), soit la capter par son effet (fichier produit puis `fileRef`), à trancher ;
  - (f) nettoyage des contenus orphelins, limites de taille, sauvegarde du point.
- **Fichiers existants touchés** : `sync-server/server.ts`, `authority.ts`, `protocol.ts`, `modules/sync/service.ts`
  (K) ; `capture.ts`, `modules/types.ts`, `workspace/layout.ts` (coordination) ; `modules/documents/**`,
  `contracts/api/documents.ts`, `features/documents/**` (L) ; `modules/meetings/**` (C clos, fichiers tenus par la
  coordination [H]).
- **Fichiers nouveaux probables** : `src/backend/content-store/**` (magasin et transport en flux),
  `tests/integration/contents*.test.ts`.
- **Dépendances** : ajout de contrat par la coordination (voir §3.3) ; déclarations des modules (lot préalable à
  nommer, « C3-modules ») ; transport unique `boundedFetch` de M (`TECH.transport-http`). Un transport en flux est
  une **nouvelle fonction** à faire accepter par M ou par la coordination, sinon il fait double emploi.
- **Chevauchement avec K** : fort pour (b) et (c), parce qu'ils touchent les mêmes fichiers que le canal de
  l'ADR-K8. Nul pour (d) et (e), à condition que (a) soit figé.

### C6 : hébergements
- **Reste à faire** [P] :
  - (a) entrée empaquetée du point : bundle `dist/point/main.js`, lancé par Node ≥ 22.13 ou par l'exécutable de
    l'application (`ELECTRON_RUN_AS_NODE` ou `utilityProcess`, à mesurer [H]) ;
  - (b) lancement du point depuis l'application pour le profil « poste » : démarrer, arrêter, état, jeton
    d'amorçage dans le coffre ;
  - (c) recettes d'installation, sans fournisseur imposé : conteneur (fichier `Containerfile` seulement, aucune image
    publiée), unité systemd, service Windows (enveloppe à évaluer, licence comprise : WinSW, NSSM… [H]) ;
  - (d) certificat sans achat (R-39) : autosigné ou autorité interne, **épinglé par empreinte côté poste**, ce qui
    modifie le client de K (voir §3.3) ;
  - (e) sauvegarde et restauration du dossier du point (espace + `jetons-des-comptes.json`, point arrêté) ;
  - (f) profils enrichis et écran des conséquences (localisation, sécurité, conservation) ;
  - (g) documentation d'exploitation ;
  - (h) états : « testé » par des tests automatisés ; « vérifié » seulement après la recette réelle sur 2 PC Windows
    avec un serveur local, puis sur un exploitant choisi, **hors de l'échéance** [H].
- **Fichiers existants touchés** : `scripts/build.mjs`, `package.json`, `electron-builder.yml` (coordination) ;
  `HOSTING_PROFILES` dans `modules/sync/service.ts` et `SyncPage.tsx` (K) pour (f).
- **Dépendances** : `main.ts` du point en lecture seule, dont les variables d'environnement forment le contrat de
  fait ; précisions d'accès des nouvelles méthodes (K, `src/core/access/**`).
- **Chevauchement avec K** : faible pour (a), (b), (c), (e), (g) ; réel pour (d) et (f).

### C7 : promotion et changement de point
- **Reste à faire** [P] :
  - (a) assistant « Promouvoir cet espace » : passage en équipe, archive, point (local par C6, ou distant avec
    l'archive à y déposer), adresse, jeton du premier administrateur, inscription ;
  - (b) écran « Rejoindre un espace d'équipe » (`sync.join`) ;
  - (c) écran « Jetons des comptes » (émettre et révoquer) ;
  - (d) **changement de point**, en deux formes :
    - « déménagement » : dossier du point recopié en entier, même numéro. Le poste accepte la nouvelle adresse sans
      réinscription si l'identité du point concorde ; il faut exposer une identité du point sur `/v1/health` et
      relier de nouveau le jeton et le nœud ;
    - « nouveau point depuis l'archive » : numéro remis à 0, réinscription de tous les postes, renvoi explicite ;
  - (e) sortie de l'équipe d'un poste inscrit (aujourd'hui refusée).
- **Fichiers existants touchés** : pour (a) à (c), aucun, puisqu'ils n'appellent que des méthodes publiques
  existantes, plus le registre d'interface (coordination). Pour (d) et (e) : `modules/sync/service.ts`,
  `contracts/api/sync.ts`, `sync-server/server.ts`, `protocol.ts` (K).
- **Dépendances** : (a) dépend de l'API `hosting.*` de C6 pour le profil « poste » ; (d) dépend de K.
- **Chevauchement avec K** : nul pour (a) à (c) si elles n'ajoutent aucune logique ; **total** pour (d) et (e).

## 3. Proposition de découpage entre chantiers

### 3.1 Reste à K, qui garde le protocole et le module `sync` [P]

File de K, dans cet ordre :
1. **Commit de contrat seul**, livré dans les premières heures (voir §3.3, point 4). Il débloque les autres chantiers.
2. ADR-K8, partie K (après la revue K-14), **en concevant le canal de contenus comme le canal générique de C5** : une
   seule forme de route et de magasin, deux règles d'accès (partage, fichier du projet).
3. C5, partie protocole : routes en flux, envoi et réception des contenus, contrôle d'accès des fichiers au point.
4. C4 entier, côté protocole et données : fusion, réalignement, ADR-0013, codes en double, `sync.conflicts` et
   `sync.resolveConflict`, conflits de versions de documents.
5. C7 (d) et (e) : changement de point et sortie d'équipe.
6. Précisions d'accès des méthodes `hosting.*` (RC-03).

C4 et C7 (d) **ne peuvent pas être séparés de K sans chevauchement** : ils restent à K, en file. **Aucun second
chantier ne touche** `src/core/sync/**`, `src/backend/modules/sync/**`, `src/backend/sync-server/**`,
`src/core/contracts/api/sync.ts`, `src/renderer/features/sync/**`, `tests/*/sync*`.

### 3.2 Nouveaux chantiers sans fichiers de K [P] (lettres à choisir par la coordination)

- **Chantier « Hébergement du point » (C6)**, ligne proposée `UC42.hebergements-c6`. Fichiers attribuables :
  - `src/core/contracts/api/hosting.ts`, `src/backend/modules/hosting/**`, `src/renderer/features/hosting/**` (point
    lancé sur ce poste : `hosting.localStatus`, `startLocal`, `stopLocal`, `backupPoint`) ;
  - `src/backend/point-admin/**` (sauvegarde et restauration du dossier du point, point arrêté ; n'importe les
    fonctions de K qu'en lecture) ;
  - `scripts/build-point.mjs` (ou une ligne ajoutée par la coordination dans `build.mjs`) ;
  - `deploy/point/**` (`Containerfile`, exemple de composition, unité systemd, service Windows) ;
  - `docs/exploitation/POINT_SYNCHRONISATION.md` ;
  - `tests/unit/hosting*.test.ts`, `tests/integration/hosting*.test.ts`, `tests/integration/point-package*.test.ts`,
    `tests/e2e/hosting*.spec.ts`.

  Pour (d), le chantier fournit seulement un certificat autosigné et son empreinte (recette, script `openssl`
  documenté) ; l'épinglage côté poste reste à K. Pour (f), les faits des profils restent chez K ; le chantier écrit
  le texte d'exploitation et le propose à K. Taille : **moyenne**.
- **Chantier « Mise en place de l'équipe » (C7 (a) à (c), puis éventuellement l'écran d'arbitrage de C4)**, ligne
  proposée `UC42.promotion-c7`. Fichiers attribuables :
  - `src/renderer/features/team-setup/**` (assistant de promotion, rejoindre, jetons des comptes ; il n'appelle que
    `access.enableTeam`, `backup.create`, `sync.*`, `hosting.*`, **aucune logique métier ni de protocole**) ;
  - `tests/e2e/team-setup*.spec.ts` ;
  - `tests/integration/team-setup*.test.ts` : parcours complet promotion → point en processus séparé → second poste
    qui rejoint, par l'API.

  L'écran d'arbitrage (`src/renderer/features/conflicts/**`, `tests/e2e/conflicts*.spec.ts`) ne peut lui être confié
  **que si** K a poussé le contrat de `sync.conflicts` et de `sync.resolveConflict`. Sinon il reste à K.
  Taille : **moyenne**.
- **Chantier facultatif « Magasin de contenus » (C5 (a) et (f))**, ligne proposée `UC42.contenus-c5`. Fichiers :
  `src/backend/content-store/**` (magasin `files/.contents/`, écriture atomique, contrôle SHA-256, nettoyage des
  orphelins, lecture et écriture en flux bornées côté client et côté serveur, présentées comme des fonctions pures
  sans montage de route) et `tests/integration/contents*.test.ts`. K monte ces fonctions dans `server.ts` et les
  appelle depuis `service.ts`. **Condition** : K confirme d'abord que le canal de l'ADR-K8 reposera sur ce magasin ;
  sinon, garder C5 entier chez K. La coordination et M doivent aussi accepter le transport en flux (voir C5).
  Taille : **moyenne**.
- **Responsables existants, par moment B** : L pour les variantes `fileRef` des documents et la déclaration de
  réplication de `documents` (fichiers de L) ; le responsable des réunions (coordination [H]) pour
  `meetings.addAttachment` et la déclaration de `meetings`. Ces travaux ne commencent qu'après les ajouts de contrat
  de la coordination (§3.3).

### 3.3 Contrats additifs à écrire AVANT les lancements [P]

1. **`src/core/contracts/capture.ts`** (coordination) :
   - `export interface FileRef { sha256: string /* 64 hex minuscules */; size: number; fileName: string; mediaType?: string }` ;
   - `export const FILE_REF_PARAM = /^(fileRef|fileRefs)$|FileRef$/;` : une méthode qui porte un `FileRef` de premier
     niveau **est capturable**. Règle écrite : `sync` garantit la présence du contenu au point avant d'accepter
     l'opération, et sur le poste avant le rejeu ; sinon `retry`, jamais un échec silencieux ;
   - `export function fileRefsOf(params: unknown): FileRef[]` (premier niveau seulement, comme les autres règles).
2. **`src/backend/modules/types.ts`** (coordination) :
   - `ModuleContext.files: FilesPort` avec :
     - `stage(absolutePath: string, opts?: { maxBytes?: number }): Promise<FileRef>` : copie dans le magasin de
       l'espace ;
     - `has(ref: FileRef): boolean` ;
     - `materialize(ref: FileRef, relativePath: string, opts?: { readOnly?: boolean }): Promise<void>` : par
       `copyFileAtomic`, empreinte vérifiée ;
     - `pathOf(ref: FileRef): string` : lecture seule ;
   - `ReplicationDeclaration.managedFiles?: readonly { table: string; pathColumn: string; sha256Column: string; sizeColumn: string }[]` :
     fichiers désignés par des lignes répliquées ; sert à la concordance, à l'état initial et au nettoyage ;
   - `ReplicationDeclaration.sharedContent` de l'ADR-K8, à écrire **dans le même commit** : l'un des deux champs doit
     désigner le même magasin, pour éviter deux mécanismes.
3. **`src/backend/workspace/layout.ts`** (coordination) : `CONTENTS_DIR = 'files/.contents'`. C'est un nom réservé ;
   il n'est jamais déclaré dans `stationFileDirs`.
4. **Commit de contrat seul de K** (K est responsable de ces fichiers ; la coordination le demande, elle ne l'écrit
   pas) :
   - dans `src/core/contracts/api/sync.ts` :
     - `SyncConflict { id; opId; kind: 'same-field'|'deleted-modified'|'transition-invalid'|'reference'|'project-code'|'document-version'|'right-removed'; entityKind; entityId; projectId: string|null; fields: { key; base; mine; theirs }[]; detectedAt; state: 'open'|'resolved'; resolution: 'mine'|'theirs'|'manual'|null; resolvedBy: string|null; resolvedAt: string|null }` ;
     - `'sync.conflicts': z.strictObject({ state: z.enum(['open','resolved']).optional(), limit: … }).optional()` ;
     - `'sync.resolveConflict': z.strictObject({ id, choice: z.enum(['mine','theirs','manual']), values: z.record(z.string(), z.unknown()).optional() })` ;
     - `certificateSha256?: string` dans `sync.configure` et dans `sync.join` (épinglage du certificat du point,
       C6 (d)) ;
   - dans `src/core/sync/protocol.ts` : `pointId` dans la réponse de `/v1/health` (C7 (d)) ; routes
     `PUT/GET/HEAD /v1/contents/<sha256>` décrites (C5 et ADR-K8).
5. **`src/core/contracts/api/hosting.ts`** : pré-câblé par la coordination avec ses signatures, puis attribué au
   chantier C6. Paramètres conformes aux règles de nommage : `directory`, `archivePath`, `certificatePath`,
   `keyPath` sont des chemins locaux, donc jamais captés. Toutes les méthodes sont déclarées
   `uncapturedMethods: ['hosting.*']`. Le jeton d'amorçage est rendu **une seule fois** par `startLocal`, comme
   `issueAccountToken`. Inscription dans les registres (`backend/modules/registry.ts`,
   `renderer/features/registry.ts`, `contracts/api/index.ts`) et modules d'interface `team-setup` et `hosting`
   pré-câblés vides.
6. **Registre** : lignes `UC42.conflits-c4` (K), `UC42.fichiers-c5` (K, protocole), `UC42.contenus-c5` (nouveau
   chantier ou K), `UC42.fichiers-modules` (L, réunions), `UC42.hebergements-c6` (nouveau chantier),
   `UC42.promotion-c7` (nouveau chantier) et `UC42.changement-point-c7` (K).

## 4. Taille et ordre conseillé (échéance de 2 à 3 jours)

| Rang | Travail | Responsable | Taille | Condition de départ |
|---|---|---|---|---|
| 0 (heures) | Contrats §3.3 (1, 2, 3, 5) et pré-câblages vides | coordination | petit | aucune |
| 0 (heures) | Commit de contrat seul (§3.3, point 4) | K | petit | accord de K |
| 1 | C6 : empaquetage, lancement local, recettes, sauvegarde, documentation | nouveau chantier | moyen | contrat `hosting.*` |
| 1 | C7 (a) à (c) : écrans de mise en place | nouveau chantier | moyen | `hosting.*` pré-câblé |
| 1 | ADR-K8 (partie K) conçu comme canal C5 | K | gros | revue K-14 |
| 1 | Déclarations et `fileRef` des documents et des pièces | L, réunions | moyen | contrats 1 et 2 |
| 2 | C5 : magasin (facultatif) puis protocole des fichiers | nouveau chantier ou K, puis K | moyen + gros | canal confirmé |
| 2 | C4 : fusion, réalignement, ADR-0013, arbitrage | K (écran : C7 si contrat) | gros | après ADR-K8 |
| 3 | C7 (d) et (e) : changement de point, sortie d'équipe | K | moyen | `pointId` |

[H] En 2 à 3 jours, K ne peut pas mener l'ADR-K8, C5 (protocole), C4 et C7 (d) jusqu'au bout avec leurs revues. Il
faut s'attendre à ce que C4 et C7 (d) restent **inachevés et écrits comme limites**. Si le propriétaire veut C4 en
priorité, c'est un arbitrage de priorité entre l'ADR-K8 et C4, qui lui revient. Aucun hébergement ne peut être dit
« vérifié » dans l'échéance : il faut la recette Windows (EC-01) et le choix d'un exploitant par le propriétaire, et
aucun déploiement payant sans sa décision (R-39).

## 5. Limites de cette analyse (non vérifié)

- `npm run verify` et les tests n'ont pas été relancés : les chiffres cités sont ceux des comptes rendus de K.
- `utilityProcess` ou `ELECTRON_RUN_AS_NODE` n'ont pas été mesurés pour le point dans l'application empaquetée
  (archive `asar`, `node:sqlite` sous Windows).
- Le magasin de certificats utilisé par `fetch` dans Electron 44, et l'effet de `NODE_EXTRA_CA_CERTS`, ne sont pas
  vérifiés.
- La construction d'image n'a pas été essayée : le client Docker est présent, mais aucun démon dans cette session.
- Les licences d'une enveloppe de service Windows ne sont pas évaluées.
- Le responsable actuel du module `meetings` est déduit du registre (C clos) ; il est à confirmer par la
  coordination.
- La compatibilité de la partie M de l'ADR-K8 avec un magasin commun n'a été lue qu'en titres (fiche M, lignes
  643-695).
- La faisabilité de la fusion de champs à partir de `events` suppose que chaque modification d'objet y garde les
  valeurs avant et après de chaque champ (ADR-0005). Ce n'est pas revérifié pour tous les services.
