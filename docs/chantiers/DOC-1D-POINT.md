# DOC-1D-POINT — Documents entre postes, correctif DOC-1d : le point rouvre son espace et sert l'état réduit avec des versions répliquées

- **Branche** : `claude/doc-1d-point` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-42, UC-27, UC-25
- **État** : lancé le 2026-10-27 par ORCH (vague 43), **bloquant de DOC-1a** (`docs/chantiers/DOC-1A-DOCUMENTS.md`, « Demandes » 1). Décisions D-49, D-51.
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

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après les demandes 1, 3, 5 et 7 de DOC-1a.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
