# Chantier O — Hébergement du point de synchronisation (UC-42, lot C6)

- **Branche** : `claude/chantier-o-hebergement` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-42 (lot C6 de `docs/conception/COLLABORATION.md` : hébergements) ; décisions R-03, R-22, R-39
- **État** : actif, lancé le 2026-09-30 à 15:14Z (LIV-20260930-LANCE-O ; session `session_01Frw6mfgnPLzaryA3Mekiuv`)
- **Dépend de** (lecture seule) : serveur du point et protocole du chantier K (`src/backend/sync-server/**`,
  `src/core/sync/**`, `src/backend/modules/sync/**`, `src/core/contracts/api/sync.ts`), variables d'environnement du
  `main.ts` du point (contrat de lancement, K), `scripts/build.mjs` (coordination), module `hosting` pré-câblé vide
  (P7-1, coordination).

## Principes (décidés)

- **Aucun hébergement n'est obligatoire** (CLAUDE.md, R-03, R-22) : l'application reste utilisable seule, hors ligne ;
  aucun fournisseur, compte cloud ni abonnement imposé ; aucun déploiement payant sans décision du propriétaire.
- **Le protocole et le serveur restent à K** : ce chantier lance, empaquette, sauvegarde et documente le point ; il ne
  réécrit ni le protocole, ni la réplication, ni les routes. Tout besoin dans les fichiers de K : « Demandes au
  coordinateur ».
- Aucun achat de certificat (R-24) : certificat autosigné et son empreinte pour la recette ; l'épinglage côté poste est
  à K.

## Mission (vague 7)

1. **Point lancé sur ce poste** : méthodes `hosting.*` (état, démarrer, arrêter, sauvegarder le dossier du point, point
   arrêté) et écran « Point de synchronisation sur ce poste » ; jeton d'amorçage rendu **une seule fois** ; chemins
   locaux jamais captés (`uncapturedMethods`).
2. **Point installable ailleurs** : entrée empaquetée du point (`scripts/build-point.mjs`), exemples d'installation
   (`deploy/point/**` : fichier de conteneur, unité systemd, service Windows si une enveloppe de licence compatible
   existe — licence évaluée avant adoption), sauvegarde et restauration du dossier du point (`src/backend/point-admin/**`).
3. **Documentation d'exploitation** `docs/exploitation/POINT_SYNCHRONISATION.md` : installer, sauvegarder, restaurer,
   mettre à jour, certificat autosigné et empreinte ; profils d'hébergement (faits tenus par K ; texte proposé à K).
4. Tests : unitaires, intégration (point en processus séparé, sauvegarde et restauration), e2e de l'écran.

**D'abord** (revue du moment A, NOUVEAU-V7-03, V7-06, V7-07, V7-15) : un commit **« contrat seul »** de `hosting.*`
(signatures ; l'écran de O reçoit et affiche le jeton d'amorçage ; P renvoie vers cet écran), poussé tôt ; le point est
construit par `scripts/build-point.mjs` (aucune modification de `scripts/build.mjs` ni d'`electron-builder.yml` :
demande au coordinateur) ; la sauvegarde du dossier du point réutilise `backup.create` ou `stream-zip.ts` (aucun
troisième moteur ZIP) et restaure le dossier tel quel ; O déclare `uncapturedMethods` et ses tables propres au poste ;
la sauvegarde et la restauration du dossier du point sont à O, réutilisées par K pour le changement de point.

**Critères** : `npm run verify` vert ; tout ce qui n'est vérifiable que sous Windows, dans un conteneur réel ou chez un
exploitant est écrit « non vérifié » ; aucune promesse de compatibilité sans test (R-22).

**Hors mission** : protocole, réplication, conflits, fichiers (K) ; écrans de mise en place de l'équipe (chantier P) ;
choix d'un exploitant (propriétaire).

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/hosting.ts`, `src/core/hosting/**`
- `src/backend/modules/hosting/**` (migrations `hosting.NNNN_nom`), `src/backend/point-admin/**`
- `src/renderer/features/hosting/**`
- `scripts/build-point.mjs`, `deploy/point/**`
- `docs/exploitation/POINT_SYNCHRONISATION.md`
- `tests/unit/hosting*.test.ts`, `tests/integration/hosting*.test.ts`, `tests/integration/point-package*.test.ts`, `tests/e2e/hosting*.spec.ts`
- `docs/chantiers/O-hebergement.md`

## Demandes au coordinateur

Format du protocole `docs/coordination/README.md`.

### O-1 — Précisions d'accès des méthodes `hosting.*` (catalogue de K)
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier O — session session_01Frw6mfgnPLzaryA3Mekiuv — branche claude/chantier-o-hebergement — commit (commit « contrat seul », voir le journal) — 2026-09-30T15:25Z
- Session destinataire : session_01Frw6mfgnPLzaryA3Mekiuv
- Question exacte : « Pouvez-vous transmettre à K l'ajout des précisions d'accès des huit méthodes `hosting.*` dans `src/core/access/catalog.ts` ? »
- Contexte : sans précision, les méthodes tombent sous la règle par défaut (écriture sur l'espace, RC-03). Proposition : `hosting.localStatus` en lecture (`r`, espace, `anyScope`) ; `hosting.createLocal`, `startLocal`, `stopLocal`, `renewBootstrapToken`, `forgetLocal`, `backupPoint`, `restorePoint` en administration (`a`, groupe `sync`) : ils lancent un processus sur ce poste et produisent le jeton du premier administrateur du point. Toutes sont non captées (`uncapturedMethods: ['hosting.*']`).
- Options : (a) la proposition ; (b) `hosting.*` réservées à qui peut `sync.configure` ; (c) règle par défaut conservée.
- Bloqué : rien (la règle par défaut est prudente).
- Peut continuer : tout.
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### O-2 — Construction du point dans l'application et l'installateur (NOUVEAU-V7-06)
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier O — session session_01Frw6mfgnPLzaryA3Mekiuv — branche claude/chantier-o-hebergement — commit (commit « contrat seul », voir le journal) — 2026-09-30T15:25Z
- Session destinataire : session_01Frw6mfgnPLzaryA3Mekiuv
- Question exacte : « Pouvez-vous appeler `scripts/build-point.mjs` à la fin de `scripts/build.mjs` (après `rmSync('dist')`) et inclure `dist/point/**` dans les fichiers d'`electron-builder.yml` ? »
- Contexte : `scripts/build-point.mjs` (O) construit `dist/point/point.js` (point de K enveloppé par le lanceur de O) et `dist/point/point-admin.js` (sauvegarde et restauration hors de l'application). Le module `hosting` cherche l'entrée à côté du bundle principal (`dist/point/point.js`). Arrêt à la fermeture de l'application : **aucun crochet demandé** (choix réversible, à revoir) : le lanceur de O arrête proprement le point quand l'entrée standard se ferme, ce qui arrive quand l'application se termine.
- Options : (a) appel de `build-point.mjs` depuis `build.mjs` ; (b) script `build` du `package.json` enchaîné (`node scripts/build.mjs && node scripts/build-point.mjs`).
- Bloqué : le point dans l'installateur et dans `npm run dev` (en attendant, l'e2e de O construit lui-même `dist/point`).
- Peut continuer : tout le reste.
- Réponse en vigueur : aucune
- Historique des réponses : aucune

## ADR proposées (choix réversibles, à revoir ; règle R-42)

- **ADR-O1 — Jeton d'amorçage** : produit par O (32 octets aléatoires, base64url), gardé dans le coffre du poste
  (`hosting/bootstrap-<pointId>`) pour relancer le point, rendu une seule fois (création, renouvellement). Sans
  chiffrement réel du coffre : gardé **en mémoire seulement** (jamais écrit en clair), état `memory`, à renouveler
  après la fermeture de l'application (choix réversible, à revoir : l'autre option, refuser la création, rendait la
  fonction inutilisable sous Linux sans trousseau et dans l'e2e).
- **ADR-O2 — État du point du poste** : table propre au poste `hosting_local_point` dans l'espace ouvert
  (`stationTables`), méthodes non captées (`hosting.*`) ; un point par espace et par poste.
- **ADR-O3 — Lancement** : processus séparé (Node : `process.execPath` ; Electron : même exécutable avec
  `ELECTRON_RUN_AS_NODE=1`), entrée `dist/point/point.js` ; arrêt par la fermeture de l'entrée standard ou la ligne
  `STOP`, arrêt forcé après délai ; fichier `point-admin.lock` (pid) dans le dossier du point, exclu des sauvegardes.
- **ADR-O4 — Sauvegarde du dossier du point** : ZIP par `stream-zip.ts` (écriture et lecture) avec manifeste
  `project-os-point.json` (taille et SHA-256 par fichier) ; restauration dans un dossier vide ou absent, telle quelle,
  par préparation puis renommage, noms dangereux refusés. Fonctions `backupPointDirectory` et `restorePointDirectory`
  (`src/backend/point-admin/archive.ts`), réutilisables par K (C7 (d)).
- **ADR-O5 — Reprise d'un dossier de point** : `hosting.createLocal` sur un dossier contenant `espace/` du même espace
  (identifiant du manifeste) le reprend tel quel (déménagement sur ce poste, numérotation conservée) ; un dossier d'un
  autre espace est refusé.
- **ADR-O6 — Exemples d'installation** : Containerfile (image officielle `node:22-slim`, aucune image publiée),
  composition, unité systemd (`DynamicUser`, `LoadCredential`), WinSW pour Windows (licence MIT vérifiée le 2026-09-30
  sur la source ; non distribué par le projet). Tous « non vérifiés ».

## Journal

- 2026-09-30 : fiche créée par la coordination (moment A de la vague 7, décision R-39).
- 2026-09-30 15:14Z : **LIV-20260930-LANCE-O reçu**. Base vérifiée : `origin/claude/cool-curie-c6snmd` à `7644a5a`
  (branche créée depuis ce commit).
- 2026-09-30 15:25Z : **commit « contrat seul »** de `hosting.*` (NOUVEAU-V7-03) : `src/core/contracts/api/hosting.ts`
  (8 méthodes, types d'état, jeton d'amorçage rendu une seule fois), `src/backend/modules/hosting/index.ts`
  (gestionnaires « non disponible », `uncapturedMethods: ['hosting.*']`). Vérifié : `npm run typecheck`,
  `npm run lint:boundaries`, `npx vitest run tests/unit` (76 fichiers, 1 055 réussis, 4 ignorés). Demandes O-1, O-2.
  Reste : implémentation (étapes 1 à 3). `npm run verify` sur ce commit : vert (1 886 tests réussis, 7 ignorés ; e2e 76
  réussis).
- 2026-09-30 15:45Z : **étapes 1 à 3 livrées** (point du poste, entrée empaquetée, exemples, sauvegarde et restauration,
  documentation). Voir le compte rendu ci-dessous.
