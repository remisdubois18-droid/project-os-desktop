# DOC-1D-POINT — Documents entre postes, correctif DOC-1d : le point rouvre son espace et sert l'état réduit avec des versions répliquées

- **Branche** : `claude/doc-1d-point` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-42, UC-27, UC-25
- **État** : lancé le 2026-10-27 par ORCH (vague 43), **bloquant de DOC-1a** (`docs/chantiers/DOC-1A-DOCUMENTS.md`, « Demandes » 1). Décisions D-49, D-51. **Livré sur la branche le 2026-10-27, choix A** (voir « Cause et choix »). Statut atteint : *intégré (Linux), postes simulés* ; preuve à deux instances réelles : DOC-4. Preuves exécutées : voir le rendu de session et le journal.
- **Estimation** [H] : 3 à 8 $.

## Mission

DOC-1a (fusionnée) réplique les documents et leurs versions entre postes, mais a constaté, **par exécution**, que l'espace du **point** ne se rouvre pas et ne sert pas l'état réduit dès qu'une version répliquée existe : `requiredFiles` (`src/backend/workspace/integrity.ts`) exige sur le disque tout fichier d'une ligne `document_versions`, alors que le point ne reçoit les contenus que dans son magasin propre (`contenus-du-point/`), jamais dans son espace. Conséquences prouvées : (a) le point **ne se rouvre pas** (« Un fichier conservé référencé par la base est absent ») ; (b) `fetchReducedSnapshot` échoue pour un projet qui contient un tel document : **jonction d'un nouveau poste et réalignement refusés** ; (c) une version de plus de 128 Mio (`withoutContent`, D-SD-5) laisse sur chaque poste récepteur une ligne sans fichier, donc un espace qui ne se rouvre pas non plus. Le poste récepteur, lui, se rouvre.

Lis `docs/chantiers/DOC-1A-DOCUMENTS.md` en entier (journal, relecture, demandes 1 à 8), `docs/conception/COLLAB_DOCUMENTS_2026-10-27.md` (§3.3, §3.9), `docs/revue/SONDES_DOC0_2026-10-27.md` et le code : `workspace/integrity.ts`, `sync-server/authority.ts` (état réduit), `sync/contents.ts`, `sync/scopes.ts`, `sync/realign.ts`.

À faire (rouge d'abord, puis vert) :
1. **Établis la cause exacte** (fichier:ligne) et choisis **le moindre changement sûr** parmi : (A) tolérer l'absence du fichier d'une ligne `document_versions` dans l'espace d'**équipe** du point (l'empreinte d'un fichier **présent** reste vérifiée ; une absence sur un poste non-point reste signalée) ; (B) faire poser les fichiers dans l'espace du point par l'autorité. Dis ton choix et pourquoi dans la fiche. **Aucune règle de sécurité n'est affaiblie** : pas de contournement du contrôle d'intégrité pour un espace individuel, ni pour une ligne qui n'est pas une version de document répliquée ; le cas `withoutContent` (au-delà de 128 Mio, D-SD-5) est une absence **voulue et dite** (la ligne porte son état), pas une corruption.
2. **Retourne les canaris `it.fails`** en `it` (ils deviennent rouges quand le correctif est livré) : `tests/integration/documents-replication-deux-postes.test.ts` « le point se rouvre… », `tests/integration/sync-dossier-recuperation.test.ts` (16e), `tests/integration/sync-realign-sauvegardes-magasin.test.ts` « document importé… puis réalignement ». Ajoute l'essai du cas `withoutContent` (poste récepteur qui se rouvre) et celui de la **jonction d'un nouveau poste** après un document répliqué (état réduit servi, fichier des versions rendu par le magasin).
3. **Restes de DOC-1a à solder dans la même passe** (petits) : `src/backend/modules/sync/scopes.ts` : `objectFileDirsOf` doit recopier `servedSubdir` (puis retirer le contournement `withServedSubdirs` de `station.ts`) ; nouvelle action d'historique `documents.version_displaced` ajoutée aux listes d'actions connues de `src/backend/modules/backup/audit.ts` et `src/backend/modules/access/service.ts` (**seulement** le nom de l'action) ; `ContentCycle.filesAltered` (fichier du Dossier partagé d'un autre contenu que la ligne reçue, jamais écrasé) dit dans le message du cycle de `sync/service.ts` ; essais pour chacun.
4. **Limite à écrire, pas à corriger ici** : `ManagedFiles.deposit` envoie un `HEAD` par ligne gérée à chaque cycle (coût croissant avec le nombre de versions).

Preuve : essais rouges d'abord ; `npm run typecheck` des deux projets ; lint des frontières ; `documents*`, `sync-*`, `workspace*`, `backup*`, `access*`, `recovery-*`, `capture-declarations`, `collab-doc-*` verts ; e2e `documents*.spec.ts`, `sync*.spec.ts`, `hosting.spec.ts`, `copie-partielle.spec.ts` rejoués (deux passes après `node scripts/build.mjs`) ; `sh tests/qualite/avec-trousseau.sh equipe-deux-instances` rejoué (`apt-get install -y -qq gnome-keyring libsecret-tools dbus`). Une relecture adversariale de ton diff avant de pousser (un fichier réellement manquant sur un poste doit toujours être signalé ; aucun contenu servi à un compte qui ne lit pas le projet).

**Hors mission** : version en attente (DOC-1c), modèles (DOC-2), relecture globale (DOC-1b), dossier de récupération de la version refusée (DOC-1b), message « votre copie part de la version N » (DOC-1c/1b).

## Fichiers attribués (seuls modifiables)

- `src/backend/workspace/integrity.ts`, `src/backend/sync-server/authority.ts` (uniquement l'exigence des fichiers de versions de documents ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/backend/modules/sync/scopes.ts`, `src/backend/modules/sync/station.ts`, `src/backend/modules/sync/service.ts` (uniquement `servedSubdir` et le message `filesAltered` ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/backend/modules/backup/audit.ts`, `src/backend/modules/access/service.ts` (uniquement le nom d'action `documents.version_displaced`)
- `tests/integration/documents-replication-deux-postes.test.ts` (uniquement le canari retourné ; passage accordé le 2026-10-27 par ORCH, P-6), `tests/integration/sync-dossier-recuperation.test.ts`, `tests/integration/sync-realign-sauvegardes-magasin.test.ts` (canaris retournés), `tests/integration/point-reouverture-versions.test.ts` (nouveau ; nom hors du motif `documents*`)
- `docs/chantiers/DOC-1D-POINT.md` (cette fiche)

## Cause et choix (A, pas B)

**Cause exacte** : `requiredFiles` (`src/backend/workspace/integrity.ts`, boucle sur `declarations`, entrée `document_versions`) liste tout fichier d'une ligne `document_versions` comme obligatoire ; `requireFilesOnDisk` (ouverture, `workspace/manager.ts`) et `requireFileInventory` (`backup/archive.ts` : création de la sauvegarde, restauration) le refusent absent (« Un fichier conservé référencé par la base est absent »). Or le point n'a, dans son espace, que les fichiers d'avant l'inscription : les contenus répliqués sont dans `contenus-du-point/`. D'où : (a) le point ne se rouvre pas ; (b) `snapshot` (`sync-server/authority.ts`, `backup.create` puis `backup.restore` puis `createArchive`) échoue, donc jonction et réalignement ; (c) une ligne `withoutContent` (> 128 Mio) laisse une ligne sans fichier sur chaque poste récepteur.

**Choix A** (tolérer l'absence), parce que B (faire poser les fichiers dans l'espace du point par l'autorité) double le stockage du point, ajoute une écriture hors transaction après chaque rejeu (une ligne sans fichier si la copie échoue, un refus à retirer ensuite), et ne règle pas (c). A tient en un drapeau `absentOk` sur le fichier requis, dans deux cas seulement : (1) **espace du point**, marqué par `sync_state.point_space` (table propre au poste, posée par `openPointWorkspace`, retirée des états servis par `removeStationData`) ; (2) version de plus de 128 Mio (`CONTENT_MAX_BYTES`, D-SD-5) dans un **espace d'équipe**. L'empreinte et la taille d'un fichier **présent** sont toujours vérifiées ; un espace individuel, un poste d'équipe qui n'est pas le point et toute autre table gardent l'exigence entière (essais rouges-puis-verts qui le prouvent, dont marqueur forgé en espace individuel).

**Ce que l'état réduit sert** : la tolérance ne suffit pas à la jonction (le poste qui restaure l'état doit y trouver les fichiers). `reducedArchive` pose donc, **après** `reduceToScope`, le fichier de chaque version restée dans la portée du compte, pris au magasin du point sous le **projet de la ligne** (jamais un contenu d'un projet non lu : la ligne a été retirée avant). Une demande d'état complet (ancien poste) passe par ce même chemin dès qu'une version n'a pas son fichier dans l'espace du point (`versionFilesAbsent`).

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après les demandes 1, 3, 5 et 7 de DOC-1a.
2026-10-27 — Départ de la session sur `claude/doc-1d-point`, tête `f81c718aea5815257c5e89898ba160c72dbf7271` (= `origin/claude/doc-1d-point`, vérifiée par `git rev-parse`) ; `claude/scr-integration` locale est à `77a8c329…`, plus ancienne, non utilisée.
2026-10-27 — Rouge d'abord : trois canaris retournés en `it` (rouges), 9 essais nouveaux de `point-reouverture-versions.test.ts` rouges (3 gardes de sécurité verts dès le départ, voulus).
2026-10-27 — `integrity.ts` (drapeau `absentOk`, marque du point), `authority.ts` (marque posée à l'ouverture, fichiers des versions rendus par le magasin dans l'état servi), `scopes.ts` (`servedSubdir`), `station.ts` (contournement retiré), `service.ts` (message `filesAltered`), `audit.ts` et `access/service.ts` (nom d'action).
2026-10-27 — Verts : les trois canaris et les 12 essais de `point-reouverture-versions.test.ts`. Correctif en cours de route : l'indicateur « réduit » du point reste forcé pour une portée partielle (détecté par `sync-join-reduit`).
2026-10-27 — Preuves : `npm run typecheck` (deux projets) et `lint:boundaries` propres ; essais ciblés (documents, sync-, workspace, backup, access, recovery-, capture-declarations, collab-doc, audit, sec2c, migrations-frozen) verts sauf échecs d'environnement identiques sur la base `f81c718` (voir rendu) ; e2e `documents*`, `sync*`, `hosting`, `copie-partielle` en deux passes : 18 passés, 9 échecs identiques aux deux passes ET à la base `f81c718` (environnement sans coffre : « exige un code par compte », lecteur OneNote absent) ; `avec-trousseau.sh equipe-deux-instances` : 4 échecs « exige un code par compte » (même cause, non rejoué sur la base).

## Demandes au coordinateur

1. **`reduced.ts` et `realign.ts`** (fichiers de DOC-1a, hors de cette fiche) appellent encore `withServedSubdirs` : `objectFileDirsOf` recopie maintenant `servedSubdir`, `withServedSubdirs` (`station.ts`) est devenue une fonction qui rend ses dossiers inchangés. À faire : retirer les appels et les imports (`reduced.ts` l. 35 et 101, `realign.ts` l. 96 et 832), puis la fonction.
2. **Fiche `DOC-1A-DOCUMENTS.md`** : demande 1 (bloquant), 3, 5 et 7 soldées par cette tranche ; à marquer et à lever des canaris `it.fails` (retournés ici). Demandes 2, 4, 6 et 8 inchangées.
3. **Sauvegardes du point restaurées ailleurs** : la marque `point_space` voyage dans les sauvegardes complètes du point (elle n'est retirée que des états servis aux postes). Un administrateur qui restaurerait une sauvegarde du point comme espace ordinaire sur un PC obtiendrait un espace qui tolère des fichiers de versions absents. À décider (propriétaire de `backup/`) : retirer `sync_state` à la restauration hors point.

## Limites

- **Espace du point existant avant ce correctif** : sans marque, un point qui aurait déjà répliqué un document ne se rouvrirait pas ; la marque est posée à la première ouverture par `openPointWorkspace` (donc après le premier échec). Aucun point en service n'a de document répliqué (DOC-1a n'est pas livrée), non traité.
- **Version > 128 Mio sur le poste de son auteur** : l'absence de son fichier y est aussi tolérée (la ligne ne dit pas « sans contenu », elle porte sa taille réelle) ; un fichier présent mais altéré est toujours refusé.
- **Texte de recherche** d'une ligne reçue par la jonction : celui du point (vide si > 1 Mio, ligne du point sans fichier dans son espace) ; inchangé depuis DOC-1a (§3.3).
- **Coût du dépôt (point 4 de la mission)** : `ManagedFiles.deposit` envoie un `HEAD` par ligne gérée à chaque cycle ; avec N versions, N requêtes par cycle. Non corrigé ici.
- **Taille de l'état réduit** : il porte désormais les fichiers des versions de la portée du compte (comme avant DOC-1a pour les documents d'avant l'inscription) ; il peut devenir volumineux avec beaucoup de versions.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
