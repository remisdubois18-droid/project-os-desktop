# Chantier O — Hébergement du point de synchronisation (UC-42, lot C6)

- **Branche** : `claude/chantier-o-hebergement` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-42 (lot C6 de `docs/conception/COLLABORATION.md` : hébergements) ; décisions R-03, R-22, R-39
- **État** : actif, lancé le 2026-09-30 à 15:14Z (LIV-20260930-LANCE-O ; session `session_01Frw6mfgnPLzaryA3Mekiuv`) ;
  mission livrée le 2026-09-30 (voir « Compte rendu »), en attente du moment C et de l'intégration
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
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier O — session session_01Frw6mfgnPLzaryA3Mekiuv — branche claude/chantier-o-hebergement — commit (commit « contrat seul », voir le journal) — 2026-09-30T15:21Z
- Session destinataire : session_01Frw6mfgnPLzaryA3Mekiuv
- Question exacte : « Pouvez-vous transmettre à K l'ajout des précisions d'accès des huit méthodes `hosting.*` dans `src/core/access/catalog.ts` ? »
- Contexte : sans précision, les méthodes tombent sous la règle par défaut (écriture sur l'espace, RC-03). Proposition : `hosting.localStatus` en lecture (`r`, espace, `anyScope`) ; `hosting.createLocal`, `startLocal`, `stopLocal`, `renewBootstrapToken`, `forgetLocal`, `backupPoint`, `restorePoint` en administration (`a`, groupe `sync`) : ils lancent un processus sur ce poste et produisent le jeton du premier administrateur du point. Toutes sont non captées (`uncapturedMethods: ['hosting.*']`).
- Options : (a) la proposition ; (b) `hosting.*` réservées à qui peut `sync.configure` ; (c) règle par défaut conservée.
- Bloqué : rien (la règle par défaut est prudente).
- Peut continuer : tout.
- Réponse en vigueur : LIV-20260930-1845-O (option (a), transmise à K ; rapport REP-20260930-1845-VAGUE7 à publier)
- Historique des réponses : LIV-20260930-1845-O (option (a), transmise à K ; rapport REP-20260930-1845-VAGUE7 à publier)

### O-2 — Construction du point dans l'application et l'installateur (NOUVEAU-V7-06)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier O — session session_01Frw6mfgnPLzaryA3Mekiuv — branche claude/chantier-o-hebergement — commit (commit « contrat seul », voir le journal) — 2026-09-30T15:21Z
- Session destinataire : session_01Frw6mfgnPLzaryA3Mekiuv
- Question exacte : « Pouvez-vous appeler `scripts/build-point.mjs` à la fin de `scripts/build.mjs` (après `rmSync('dist')`) et inclure `dist/point/**` dans les fichiers d'`electron-builder.yml` ? »
- Contexte : `scripts/build-point.mjs` (O) construit `dist/point/point.js` (point de K enveloppé par le lanceur de O) et `dist/point/point-admin.js` (sauvegarde et restauration hors de l'application). Le module `hosting` cherche l'entrée à côté du bundle principal (`dist/point/point.js`). Arrêt à la fermeture de l'application : **aucun crochet demandé** (choix réversible, à revoir) : le lanceur de O arrête proprement le point quand l'entrée standard se ferme, ce qui arrive quand l'application se termine.
- Options : (a) appel de `build-point.mjs` depuis `build.mjs` ; (b) script `build` du `package.json` enchaîné (`node scripts/build.mjs && node scripts/build-point.mjs`).
- Bloqué : le point dans l'installateur et dans `npm run dev` (en attendant, l'e2e de O construit lui-même `dist/point`).
- Peut continuer : tout le reste.
- Réponse en vigueur : LIV-20260930-1845-O (option (a) à l'intégration ; arrêt par fermeture de l'entrée standard accepté)
- Historique des réponses : LIV-20260930-1845-O (option (a) à l'intégration ; arrêt par fermeture de l'entrée standard accepté)

### O-3 — Épinglage de l'empreinte du certificat du point (C6 (d))
- Statut : répondue
- Répondant attendu : coordination (pour K)
- Pris en charge par : aucune
- Posée par : chantier O — session session_01Frw6mfgnPLzaryA3Mekiuv — branche claude/chantier-o-hebergement — commit d647d32 — 2026-10-02T13:54Z
- Session destinataire : session_01Frw6mfgnPLzaryA3Mekiuv
- Question exacte : « Pouvez-vous transmettre à K la livraison de l'épinglage `certificateSha256` dans `sync.configure` et `sync.join` (vérification de l'empreinte du certificat du point par le transport du poste) ? »
- Contexte : essai du 2026-10-02 (Linux, Node 22) : un poste ne joint pas un point à certificat autosigné (`DEPTH_ZERO_SELF_SIGNED_CERT`, « Point injoignable ») ; `sync.configure` refuse l'empreinte (`CERTIFICATE_PINNING_UNAVAILABLE`, `src/backend/modules/sync/index.ts`). Contournement vérifié avec Node seul : `NODE_EXTRA_CA_CERTS=<point.crt>` (non vérifié dans Electron ni sous Windows). Sans épinglage, un point sur le réseau de l'équipe exige un certificat d'une autorité reconnue par Node ou ce réglage d'environnement sur chaque poste.
- Options : (a) épinglage par K (agent TLS avec `checkServerIdentity` comparant l'empreinte) ; (b) laisser le contournement documenté (limite écrite, §6 de `POINT_SYNCHRONISATION.md`).
- Bloqué : rien chez O (limite écrite) ; le profil « serveur local » avec certificat autosigné, côté poste.
- Peut continuer : tout.
- Réponse en vigueur : LIV-20261002-1530-O (option (a) : K livre l'épinglage, `sync.movePoint` compris ; registre `UC42.epinglage-point` ; mise à jour du §6 demandée à O à la livraison)
- Historique des réponses : LIV-20261002-1530-O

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
  `STOP`, arrêt forcé après délai **de notre seul processus enfant**. Verrou `point-admin.lock` = `{ pid, nonce,
  startedAt }` avec battement (horodatage rafraîchi toutes les 2 s) : tenu seulement si le processus vit **et** si le
  battement a moins de 15 s ; un point lancé ailleurs s'arrête par `point-admin.stop` portant son nonce ; **aucun
  signal n'est jamais envoyé à un pid lu sur le disque** (revue MC10-O-1). Verrou et demande d'arrêt exclus des
  sauvegardes. Choix réversible : la vérification par `/v1/health` proposée par la revue exige un jeton (route
  authentifiée de K) que l'outil `point-admin` n'a pas.
- **ADR-O4 — Sauvegarde du dossier du point** : ZIP par `stream-zip.ts` (écriture et lecture) avec manifeste
  `project-os-point.json` (taille et SHA-256 par fichier) ; remplacement (`overwrite`) réservé à une archive de point
  reconnue ; chemins comparés sur le chemin réel (règle commune `isWithinDirectory` et `refuseInsideDirectory`, EC-32) ;
  restauration dans un dossier vide ou absent, telle quelle,
  par préparation puis renommage, noms dangereux refusés. Fonctions `backupPointDirectory` et `restorePointDirectory`
  (`src/backend/point-admin/archive.ts`), réutilisables par K (C7 (d)).
- **ADR-O5 — Reprise d'un dossier de point** : `hosting.createLocal` sur un dossier contenant `espace/` du même espace
  (identifiant du manifeste) le reprend tel quel (déménagement sur ce poste, numérotation conservée) ; un dossier d'un
  autre espace est refusé.
- **ADR-O7 — État initial** (révisée après MC11-O-1, MC11-O-2) : l'archive de l'espace produite par `backup.create`
  à chaque création, sous un nom propre au point, est gardée dans les **réglages de ce poste**
  (`<réglages>/hosting/etat-initial-<pointId>.posbackup`), jamais dans le dossier du point ni dans ses sauvegardes
  (elle porte les données propres au poste, R-35, EC-52) ; retirée par `hosting.forgetLocal` ou à l'échec de la
  création ; jamais reprise d'un dossier. L'événement « sauvegarde créée » désigne un fichier réel (MC10-O-6). Un
  ancien `etat-initial.posbackup` du dossier du point (jusqu'à `a951ff8`) est toléré, jamais relu ni sauvegardé.
  Choix réversible, à revoir : une archive sans données propres au poste exigerait une option de `backup.create`
  (module d'un autre responsable) ; non demandée tant que l'archive ne quitte pas le poste.
- **ADR-O8 — Cible de `scripts/build-point.mjs`** (MC16 à MC18 ; choix réversible, à revoir) : **règle fermée** au lieu
  d'une résolution générale des chemins.
  - Dépôt protégé : celui du script (`import.meta.url`), et le script se lance depuis sa racine (sinon refus).
  - Sans argument : `dist/point`. Sinon seulement `dist/<nom>` (un segment sûr ; `dist` vrai dossier du dépôt, jamais
    un lien ; cible absente ou vrai dossier, jamais un lien) ou, hors du dépôt, `<dossier temporaire existant>/<nom>`
    **absent** (rien n'est supprimé hors du dépôt ; ni dans le dépôt, ni un dossier qui le contient).
  - Noms : lettres, chiffres, `.`, `_`, `-`, 255 octets au plus ; refusés aussi : point final, nom fait de points, noms
    réservés sous Windows (`CON`, `PRN`, `AUX`, `NUL`, `COM1` à `COM9`, `LPT1` à `LPT9`, avec ou sans extension ; les
    exposants ¹ ² ³ sont exclus par l'alphabet admis) ; `COM0` et `LPT0` refusés **par prudence** (absents de la liste de
    Microsoft lue par la revue MC19 le 2026-10-01, `MicrosoftDocs/win32` à `e103fa4`).
  - Gardes indépendantes de l'expression des noms : cible enfant direct de `dist` ; jamais une cible égale au dépôt ou
    qui le contient (deux règles). Construction échouée : la cible créée est retirée ; un `dist/` créé par le script
    reste (vide), car il est partagé avec `scripts/build.mjs` (MC19-O-3).
  - Limite : ces gardes se recouvrent ; une garde retirée seule n'est pas toujours observable par le test (MC18-O-2).
- **ADR-O6 — Exemples d'installation** : Containerfile (image officielle `node:22-slim`, aucune image publiée),
  composition, unité systemd (`DynamicUser`, `LoadCredential`), WinSW pour Windows (licence MIT vérifiée le 2026-09-30
  sur la source ; non distribué par le projet). Tous « non vérifiés ».

## Journal

- 2026-09-30 : fiche créée par la coordination (moment A de la vague 7, décision R-39).
- 2026-09-30 15:14Z : **LIV-20260930-LANCE-O reçu**. Base vérifiée : `origin/claude/cool-curie-c6snmd` à `7644a5a`
  (branche créée depuis ce commit).
- 2026-09-30 15:21Z (commit `9c5c914`) : **commit « contrat seul »** de `hosting.*` (NOUVEAU-V7-03) : `src/core/contracts/api/hosting.ts`
  (8 méthodes, types d'état, jeton d'amorçage rendu une seule fois), `src/backend/modules/hosting/index.ts`
  (gestionnaires « non disponible », `uncapturedMethods: ['hosting.*']`). Vérifié : `npm run typecheck`,
  `npm run lint:boundaries`, `npx vitest run tests/unit` (76 fichiers, 1 055 réussis, 4 ignorés). Demandes O-1, O-2.
  Reste : implémentation (étapes 1 à 3). `npm run verify` sur ce commit : vert (1 886 tests réussis, 7 ignorés ; e2e 76
  réussis).
- 2026-09-30 15:37Z (commit `867689c`) : **étapes 1 à 3 livrées** (point du poste, entrée empaquetée, exemples, sauvegarde et restauration,
  documentation). Voir le compte rendu ci-dessous.
- 2026-09-30 15:44Z (commit `630f0b5`) : fusion de `origin/claude/cool-curie-c6snmd` à `7aa9666` (aucun fichier commun) ; `npm run verify`
  sur l'assemblage fusionné : **vert** (160 fichiers, 1 899 réussis, 7 ignorés ; e2e 77 réussis dont
  `tests/e2e/hosting.spec.ts`). `node scripts/controle/check-overlaps.mjs --chantier O` : 0 bloquant ; 4 à examiner
  (3 × `TECH.precablage-vague7` sur les fichiers cédés à O, NOUVEAU-V7-15, à la coordination ; `UC_PARTAGE` UC-42).
  Aucune dépendance nouvelle (`npm run licenses` non nécessaire).
- 2026-09-30 18:39Z (reçu ; commit `2331c66` à 18:47Z) : **LIV-20260930-1845-O reçu** (O-1 et O-2 répondues ; P-3 confirme la section `hosting`). Lots (2)
  et (3) déjà livrés (`867689c`). Fusion de `origin/claude/cool-curie-c6snmd` à `09cba6d` ; `npm run verify` : vert (1 899 réussis, 7 ignorés ; e2e 77 réussis). Reste : rien dans la mission ; suites éventuelles après la revue du moment C.
- 2026-09-30 19:05Z : **LIV-20260930-1910-O reçu** (revue du moment C : à corriger avant intégration). Traités :
  MC10-O-1 (verrou à nonce et battement, arrêt sans signal ; tests : pid vivant d'un processus étranger jamais tué,
  verrou périmé ignoré), MC10-O-2 (chemins réels, `refuseInsideDirectory` pour `backupPoint` et `restorePoint`,
  `createLocal` par un lien symbolique vers l'espace refusé, `overwrite` réservé à une archive de point ; tests),
  MC10-O-3 (tests : jeton absent de `/proc/<pid>/cmdline`, liste exacte des variables transmises), MC10-O-4
  (horodatages du journal ramenés à l'heure réelle des commits), MC10-O-6 (ADR-O7), MC10-O-7 (**vérifié sous Linux** :
  application empaquetée `electron-builder --linux dir` avec `dist/point` dans `app.asar`, e2e `hosting.spec.ts` passé
  avec `PROJECT_OS_E2E_EXECUTABLE`, et `ELECTRON_RUN_AS_NODE=1 <exe> app.asar/dist/point/point.js` → `LISTENING` :
  aucun `asarUnpack` nécessaire ; Windows non vérifié), MC10-O-8 (cible de `build-point.mjs` limitée à `dist/`,
  renommage final dans le `try`). `npm run verify` (base `09cba6d` inchangée) : **vert** (1 905 réussis, 7 ignorés ;
  e2e 77 réussis). Reste : rien de connu ; attente du nouveau moment C.
- 2026-09-30 21:38Z : **LIV-20260930-2130-O reçu** (intégré dans `c893e7b` ; levée sous réserves, revue MC11).
  Fusion de `c893e7b` à 21:40Z. Traités : MC11-O-1 (état initial dans les réglages du poste, hors du dossier du point
  et de ses sauvegardes ; ancien fichier exclu ; test : un fichier de `files/recordings` n'apparaît ni dans le dossier
  ni dans l'archive du point), MC11-O-2 (archive toujours recréée sous un nom propre au point ; test : archive d'un
  autre espace déposée sur place jamais reprise), MC11-O-3 (tests : point en marche au-delà de `STALE_MS` toujours
  verrouillé, second lanceur et sauvegarde refusés ; arrêt par demande portant le nonce, pas un autre ; retrait du
  verrou seulement par son nonce), MC11-O-4 (`env.makeApp` dans les deux fichiers de tests), MC11-O-5 (compte rendu
  mis à jour), MC11-O-6 (verrou et demande d'arrêt écrits en exclusivité après retrait, jamais à travers un lien ;
  test), MC11-O-7 (verrou de notre point mort ignoré : « arrêté sur une erreur », arrêt immédiat ; test), MC11-O-8
  (points d'essai construits dans un dossier temporaire absent ou vide ; `build-point.mjs` sans argument inchangé).
  O-7 : liste « À regarder en recette Windows » dans le compte rendu. Vérifié à 21:51Z (`date -u`) sur `c893e7b` + O :
  `npm run verify` **vert** (192 fichiers, 2 124 réussis, 29 ignorés ; e2e 89 réussis) ; `check-overlaps --chantier O` :
  0 bloquant, 4 à examiner (les mêmes : 3 × `TECH.precablage-vague7`, `UC_PARTAGE` UC-42). Reste : rien de connu.
- 2026-09-30 23:28Z : **LIV-20260930-2345-O reçu** (non intégré : bloquant MC12-O-1). Fusion de `7ecc59a`. Traités :
  MC12-O-1 (`build-point.mjs` : dans le dépôt, seulement un sous-dossier strict de `dist/`, jamais `dist` ; dossier
  temporaire absent ou vide accepté seulement hors du dépôt ; test indépendant de l'ordre, avec un dépôt simulé sous
  `TMPDIR`), MC12-O-2 (test : création échouée ⇒ `réglages/hosting` vide), MC12-O-4 (bouton « Copier » retiré, même
  choix que P-8 ; jeton sélectionné au clic ; choix réversible, à revoir si une méthode `shell.*` de copie arrive),
  MC12-O-5 (message générique hors du code 2 du point ; test : jamais « Node.js v… »), MC12-O-3 (point 9 de la liste
  de recette Windows). Vérifié à 23:39Z (`date -u`) sur `7ecc59a` + O (`9d314d5`), **depuis un clone placé sous
  `/tmp`** : `npm run verify` **vert** (194 fichiers, 2 162 réussis, 29 ignorés ; e2e 89 réussis) ;
  `check-overlaps --chantier O` : 0 bloquant (4 à examiner, les mêmes). Reste : rien de connu.
- 2026-10-01 00:19Z : **LIV-20261001-0045-O reçu** (MC11 et MC12 intégrés dans `b44cce0`, levée). Fusion de
  `b44cce0`. Traités : MC13-O-1 (`build-point.mjs` compare les chemins réels, liens résolus, plus proche parent
  existant ; test : lien hors du dépôt vers le dépôt, cibles `dist` et `autre-dossier` refusées), MC13-O-2 (test : une
  entrée qui sort au code 2 garde son message exact). MC13-O-3 noté (seul le code 2 porte un message destiné à la
  personne ; à revoir si K ajoute un autre code de refus). Vérifié à 00:29Z (`date -u`) sur `b44cce0` + O, depuis un clone
  placé sous `/tmp` : `npm run verify` **vert** (194 fichiers, 2 177 réussis, 29 ignorés ; e2e 89 réussis) ;
  `check-overlaps --chantier O` : 0 bloquant (4 à examiner, les mêmes). Reste : rien de connu dans la mission.
- 2026-10-01 01:27Z : **LIV-20261001-0125-O reçu** (MC13 intégré dans `cde9ca3`, levée). Fusion de `cde9ca3`.
  Traités : MC14-O-1 (`build-point.mjs` résout la cible segment par segment comme le système, `..` appliqué après un
  lien, et agit sur ce chemin contrôlé, jamais sur le texte d'origine ; essais de la revue rejoués : `<lien-src>/../dist`
  et `dist/lx/../y` refusés, fichier extérieur intact), MC14-O-2 (comparaison sans casse sous Windows ; non vérifié
  sous Windows), MC14-O-3 (lien en boucle ou pendant : sortie 64 et message), MC14-O-4 (test des cibles : traces retirées
  dans un `finally`, `dist/` vide créé par le test retiré). Vérifié à 01:37Z (`date -u`) sur `cde9ca3` + O, depuis un
  clone placé sous `/tmp` : `npm run verify` **vert** (195 fichiers, 2 190 réussis, 29 ignorés ; e2e 90 réussis) ;
  `check-overlaps --chantier O` : 0 bloquant (4 à examiner, les mêmes). Reste : rien de connu dans la mission.
- 2026-10-01 07:29Z : **LIV-20261001-0230-O reçu** (MC14 intégré, levée sous réserves). Fusion de `96e1642`.
  Traités : MC15-O-1 (`..` après un segment absent refusé, comme le système ; essais de la revue rejoués : 64, fichier
  extérieur intact, rien écrit dans le dépôt), MC15-O-2 (tout segment existant ramené à son nom réel par
  `realpathSync.native` ; comparaison sans casse sous Windows et macOS ; non vérifié hors Linux, point 10 de la recette
  Windows), MC15-O-3 (test : cible acceptée à travers un lien, point écrit au chemin contrôlé et rien au texte
  d'origine), MC15-O-4 (si `dist/` était absent, le test retire en échec les fichiers du point qu'il aurait pu y
  construire, puis `dist/` s'il est vide ; un `dist/` qui contient autre chose est laissé : choix réversible, à revoir),
  MC15-O-5 (cible qui est un fichier ou qui traverse un fichier : 64 et message). Vérifié à 07:43Z (`date -u`) sur
  `96e1642` + O, depuis un clone placé sous `/tmp` : `npm run verify` **vert** (195 fichiers, 2 202 réussis,
  29 ignorés ; e2e 91 réussis) ; `check-overlaps --chantier O` : 0 bloquant (4 à examiner, les mêmes). Reste :
  rien de connu dans la mission.
- 2026-10-01 09:56Z : **LIV-20261001-0910-O reçu** (MC15 intégré dans `79f6d36`, levée sous réserves). Fusion de
  `79f6d36`. Traités par la règle fermée de l'ADR-O8 : MC16-O-2 (`dist` lien vers la racine, `src` ou le parent :
  refusé, rien vidé ; cible égale au dépôt ou qui le contient : refusée ; tests sur dépôts factices), MC16-O-1
  (seul `dist` en minuscules est admis, même décision avec ou sans casse), MC16-O-3 (`..` jamais admis dans le nom),
  MC16-O-4 (message final avec le chemin réellement écrit ; antislash refusé), MC16-O-6 (nom de plus de 255 octets :
  message). MC16-O-5 : recette Windows (point 10). Vérifié à 10:08Z (`date -u`) sur `79f6d36` + O, depuis un clone
  placé sous `/tmp` : `npm run verify` **vert** (198 fichiers, 2 227 réussis, 29 ignorés ; e2e 91 réussis) ;
  `check-overlaps --chantier O` : 0 bloquant (4 à examiner, les mêmes). Reste : rien de connu dans la mission.
- 2026-10-01 11:47Z : **LIV-20261001-1200-O reçu** (MC16 intégré dans `6221106`, levée sous réserves). Fusion de
  `6221106`. Traités : MC17-O-1 (deux gardes indépendantes de l'expression des noms : cible enfant direct de `dist`, et
  jamais une cible égale au dépôt ou qui le contient, dans les deux règles ; **tous** les essais du test se font dans des
  dépôts factices sous un dossier temporaire, jamais avec le dépôt réel comme dossier courant), MC17-O-3 (le dépôt réel
  n'est plus le dossier courant des essais ; résidu par le lien `src` du dépôt factice corrigé à MC18-O-1), MC17-O-2 (tests des deux règles de fermeture : cible
  hors du dossier temporaire, dossier temporaire qui contient le dépôt), MC17-O-4 (noms à point final, faits de points
  ou réservés sous Windows refusés ; point 10 de la recette Windows complété), MC17-O-5 (`realpathSync.native` dans le
  test). Vérifié à 12:00Z (`date -u`) sur `6221106` + O, depuis un clone placé sous `/tmp` : `npm run verify` **vert**
  (202 fichiers, 2 268 réussis, 30 ignorés ; e2e 93 réussis) ; `check-overlaps --chantier O` : 0 bloquant (4 à
  examiner, les mêmes). Reste : rien de connu dans la mission.
- 2026-10-01 13:25Z : **LIV-20261001-1330-O reçu** (MC17 intégré dans `dc65187`, levée). Fusion de `dc65187`.
  Traités : MC18-O-1 (dépôt factice avec une **copie** de `src`, aucun lien vers le dépôt réel ; absence de traces dans
  le dépôt réel vérifiée dans le `finally`), MC18-O-3 (dépôt protégé = dépôt du script, lancement hors de sa racine
  refusé ; cible retirée si la construction échoue ; tests), MC18-O-4 (`COM0`, `LPT0` refusés ; page de Microsoft non
  relue ici, réseau refusé : choix réversible), MC18-O-5 (ADR-O8 à jour). MC18-O-2 : gardé tel quel (limite écrite dans
  l'ADR-O8). Consigne 6 (`HOME`, `XDG_*` des parcours Electron) : aucun essai Electron hors de l'e2e de la
  coordination dans ce tour. Vérifié à 13:37Z (`date -u`) sur `dc65187` + O, depuis un clone placé sous `/tmp`, avec
  `HOME` et `XDG_*` redirigés vers un dossier temporaire : `npm run verify` **vert** (208 fichiers, 2 311 réussis,
  30 ignorés ; e2e 94 réussis) ; `check-overlaps --chantier O` : 0 bloquant (4 à examiner, les mêmes). Reste : rien de
  connu dans la mission.
- 2026-10-01 15:00Z : **LIV-20261001-1500-O reçu** (MC18 intégré dans `20825d9`, levée). Fusion de `20825d9`.
  Traités : MC19-O-1 (`COM0`, `LPT0` : refus gardé, nommé « par prudence » dans le script et l'ADR-O8), MC19-O-3 (`dist/`
  vide laissé après un échec : gardé, écrit dans l'ADR-O8), MC19-O-4 (inventaire avant/après du premier niveau du dépôt
  réel, de `src/` et de `scripts/`), MC19-O-2 (cas ajoutés : cible relative hors du dépôt factice, noms à caractère non
  admis, cibles absolues au nom réservé), MC19-O-5 (point 10 de la recette Windows complété). Vérifié à 15:11Z
  (`date -u`) sur `20825d9` + O, depuis un clone placé sous `/tmp`, `HOME`, `XDG_*` et `npm_config_cache` redirigés :
  `npm run verify` **vert** (210 fichiers, 2 331 réussis, 30 ignorés ; e2e 95 réussis) ; `check-overlaps --chantier O` :
  0 bloquant (4 à examiner, les mêmes). Reste : rien de connu dans la mission.
- 2026-10-01 16:48Z : **LIV-20261001-1650-O reçu** (MC19 intégré dans `d0d6e65`, levée). Fusion de `d0d6e65`.
  Traités : MC20-O-1 (cas `casse` : voisins dans `dist/` conservés après l'échec ; cas sans `dist/` : `dist/` laissé
  vide), MC20-O-2 (inventaire récursif de `src/` et `scripts/`, premier niveau avec `dist/`, contenu de `package.json` ;
  motif d'exclusion corrigé : seul `test-results/` est exclu). MC20-O-3 : noté (poussée après `verify`, règle 3).
  Vérifié à 16:59Z (`date -u`) sur `d0d6e65` + O, avant toute poussée, depuis un clone placé sous `/tmp`, `HOME`,
  `XDG_*` et `npm_config_cache` redirigés : `npm run verify` **vert** (213 fichiers, 2 349 réussis, 30 ignorés ; e2e 95
  réussis) ; `check-overlaps --chantier O` : 0 bloquant (4 à examiner, les mêmes). Reste : rien de connu dans la mission.
- 2026-10-01 18:33Z : **LIV-20261001-1835-O reçu** (MC20 intégré dans `5a1d5a5`, levée ; aucune relance). Fusion de
  `5a1d5a5` ; disponible. Vérifié à 18:43Z (`date -u`), depuis un clone placé sous `/tmp`, `HOME`, `XDG_*` et
  `npm_config_cache` redirigés : `npm run verify` **vert** (214 fichiers, 2 358 réussis, 30 ignorés ; e2e 95 réussis) ;
  `check-overlaps --chantier O` : 0 bloquant (4 à examiner, les mêmes).
- 2026-10-02 13:51Z : **LIV-20261002-1400-O reçu** (recette Windows par un agent ; version 0.8.0). Fusion de
  `7bf287d`. Traités : (1) renvoi du jeton d'amorçage corrigé dans l'écran et la documentation (« Mise en place de
  l'équipe », étape 4 « Jetons des comptes ») ; **libellés des boutons inchangés** ; (2) essai sous Linux d'un poste
  qui joint un point HTTPS à certificat autosigné (`generer-certificat.sh 127.0.0.1`) : refus (`DEPTH_ZERO_SELF_SIGNED_
  CERT`), épinglage refusé par `sync.configure` ; avec `NODE_EXTRA_CA_CERTS` (Node seul) : jeton émis, poste inscrit ;
  limite écrite au §6 de la documentation d'exploitation ; demande O-3 (épinglage, pour K). **Écart à la consigne** :
  pendant l'essai, une commande `pkill -f` (motif sans cible voulue) a été lancée par erreur ; elle n'a arrêté que le
  shell de l'essai lui-même ; le point lancé pour l'essai a ensuite été arrêté par son numéro de processus. À ne pas
  reproduire. Vérifié à 14:05Z (`date -u`) sur `7bf287d` + O, depuis un clone placé sous `/tmp`, `HOME`, `XDG_*`,
  `TMPDIR` et `npm_config_cache` redirigés : `npm run verify` **vert** (233 fichiers, 2 525 réussis, 34 ignorés ; e2e 97
  réussis) ; `check-overlaps --chantier O` : 0 bloquant (4 à examiner, les mêmes).
- 2026-10-02 15:32Z : **LIV-20261002-1530-O reçu** (intégré dans `1f3c2ca`, levée ; O-3 répondue, option (a)).
  Fusion de `1f3c2ca`. Traités : MC33-O-1 (`generer-certificat.sh` affiche « Empreinte SHA-256 » et dit que
  l'épinglage par les postes n'est pas encore livré, renvoi au §6 ; aide du champ « Certificat (PEM) » complétée ;
  test mis à jour), MC33-O-2 (heure de O-3 ramenée à 13:54Z, commit `d647d32`). Libellés des boutons inchangés.
  Vérifié à 15:43Z (`date -u`) sur `1f3c2ca` + O, depuis un clone placé sous `/tmp`, `HOME`, `XDG_*`, `TMPDIR` et
  `npm_config_cache` redirigés : `npm run verify` **vert** (235 fichiers, 2 538 réussis, 34 ignorés ; e2e 97 réussis) ;
  `check-overlaps --chantier O` : 0 bloquant (4 à examiner, les mêmes).
- 2026-10-02 17:23Z : **LIV-20261002-1800-O reçu** (épinglage O-3 livré par K, intégré dans `64b33c0`). Fusion de
  `64b33c0`. Essai par l'API (Linux, Node 22, point produit par `generer-certificat.sh`, sans ajouter le certificat aux
  autorités de confiance) : bonne empreinte → jeton émis, poste inscrit ; mauvaise empreinte → refus, rien envoyé ;
  forme avec deux-points → « Paramètres invalides ». Mis à jour : §6 et tableau d'état de `POINT_SYNCHRONISATION.md`
  (épinglage livré et testé par l'API, saisie dans l'application à venir, dates de validité non contrôlées MC35-K-E4,
  renouvellement = nouvelle empreinte sur chaque poste, `NODE_EXTRA_CA_CERTS` en information), message de
  `generer-certificat.sh` et test, aide du champ « Certificat (PEM) », commentaires « à épingler » (MC34-O-2). Libellés
  des boutons inchangés. Vérifié à 17:35Z (`date -u`) sur `64b33c0` + O, depuis un clone placé sous `/tmp`, `HOME`,
  `XDG_*`, `TMPDIR` et `npm_config_cache` redirigés : `npm run verify` **vert** (242 fichiers, 2 585 réussis, 34 ignorés ;
  e2e 97 réussis) ; `check-overlaps --chantier O` : 0 bloquant (4 à examiner, les mêmes).
- 2026-10-03 17:40Z : **LIV-20261003-1739-O reçu** (MC36 : intégré dans `0cc98c4`, levée). Fusion de `0cc98c4`.
  Traités : MC36-O-1 (tableau d'état et §6 à l'état de K `bdeed1b` : champ « Empreinte du certificat du point » dans
  la configuration et le déménagement, retrait, diagnostic d'« Essayer la connexion », formes avec deux-points et
  sortie d'OpenSSL ; « Rejoindre une équipe » sans champ tant que P ne l'a pas livré ; expiration non contrôlée,
  MC35-K-E4 ; aucune date ; message et commentaire de `generer-certificat.sh`, aide du champ « Certificat (PEM) »,
  commentaire de `hosting.ts`), MC36-O-4 (`sync.join` cité), MC36-O-2 (le test exige le message entier du script).
  MC36-O-3 : information (aide du champ non lue par un test). Libellés des boutons inchangés. Essai par l'API rejoué
  (Linux, Node 22) : empreinte avec deux-points et sortie complète d'OpenSSL → adresse enregistrée, poste inscrit.
  Vérifié à 17:53Z (`date -u`) sur `0cc98c4` + O, depuis un clone placé sous `/tmp`, `HOME`, `XDG_*`, `TMPDIR` et
  `npm_config_cache` redirigés : `npm run verify` **vert** (249 fichiers, 2 621 réussis, 34 ignorés ; e2e 97 réussis) ;
  `check-overlaps --chantier O` : 0 bloquant (4 à examiner, les mêmes).
- 2026-10-03 19:37Z : **LIV-20261003-1935-O reçu** (MC38 : intégré dans `aacc224`, levée sous réserves). Fusion de
  `5db53ba` (assemblage `aacc224` et livraisons). Traités : MC38-O-1 (tableau d'état, §6 et en-tête de
  `generer-certificat.sh` à l'état de P `9302753` : champ « Empreinte du certificat du point » aussi dans « Rejoindre
  une équipe » ; assemblage cité `aacc224` ; facultatif fait : message du script et aide du champ « Certificat (PEM) »
  citent l'assistant « Rejoindre une équipe » pour un poste qui rejoint), MC38-O-2 (le test compare toute la sortie du
  script, ligne à ligne, et le nombre de lignes ; mutations rejouées : ligne contraire ajoutée avant, préfixe contraire,
  ligne ajoutée après → **détectées**, 1 failed chacune). MC38-O-3 : information. Libellés des boutons inchangés.
  Vérifié à 19:47Z (`date -u`) sur `5db53ba` + O (`23b3d86`), depuis un clone placé sous `/tmp`, `HOME`, `XDG_*`,
  `TMPDIR` et `npm_config_cache` redirigés : `npm run verify` **vert** (250 fichiers réussis, 1 ignoré ; 2 661 réussis,
  34 ignorés ; e2e 97 réussis) ; `check-overlaps --chantier O` (branches des chantiers actifs récupérées) : 0 bloquant
  (4 à examiner, les mêmes), « aucun chevauchement trouvé ».
- 2026-10-03 20:10Z : **LIV-20261003-2012-O reçu** (MC39 : intégré dans `15ed649`, levée). Fusion de `15ed649`.
  Facultatif MC39-O-1 fait : le test du script exige aussi une sortie d'erreur vide (mutation « ligne contraire sur la
  sortie d'erreur » → **détectée**, 1 failed). Chap. 13 du guide : confié à S, rien à faire ici.
  Vérifié à 20:21Z (`date -u`) sur `15ed649` + O (`087da3a`), depuis un clone placé sous `/tmp`, `HOME`, `XDG_*`,
  `TMPDIR` et `npm_config_cache` redirigés : `npm run verify` **vert** (250 fichiers réussis, 1 ignoré ; 2 662 réussis,
  34 ignorés ; e2e 97 réussis) ; `check-overlaps --chantier O` : 0 bloquant (4 à examiner, les mêmes), « aucun
  chevauchement trouvé ».
- 2026-10-03 21:22Z : **LIV-20261003-2120-O reçu** (MC40 : intégré dans `0789d89`, levée ; aucune relance immédiate). Fusion
  de l'assemblage. En attente : à l'intégration annoncée de K `6835ace`, mettre le §6 au nouveau message « Certificat du
  point non reconnu (…) » (MC40-S-2) à la place de « Point injoignable ».
  Vérifié à 21:32Z (`date -u`) sur `0789d89` + O (`78bab54`), clone sous `/tmp`, environnement redirigé : `npm run
  verify` **vert** (2 664 réussis, 34 ignorés ; e2e 97 réussis) ; `check-overlaps --chantier O` : 0 bloquant (4 à
  examiner, les mêmes), « aucun chevauchement trouvé ».
- 2026-10-03 22:16Z : **LIV-20261003-2220-O reçu** (MC41 : K `6835ace` intégré dans `73be456`). Fusion de `73be456`.
  Traité (relance annoncée au MC40, MC40-S-2) : §6, message d'un certificat autosigné joint sans empreinte mis au texte
  de K (« Certificat du point non reconnu (DEPTH_ZERO_SELF_SIGNED_CERT) : … ») au lieu de « Point injoignable » ;
  assemblage cité `73be456`. Essai par l'API rejoué sur `73be456` (Linux, point construit par `build-point.mjs`,
  certificat de `generer-certificat.sh`) : `sync.issueAccountToken` sans empreinte rend exactement ce message.
  Vérifié à 22:26Z (`date -u`) sur `73be456` + O (`739bd5b`), clone sous `/tmp`, environnement redirigé : `npm run
  verify` **vert** (2 674 réussis, 34 ignorés ; e2e 97 réussis) ; `check-overlaps --chantier O` : 0 bloquant (4 à
  examiner, les mêmes), « aucun chevauchement trouvé ».
- 2026-10-03 23:16Z : **LIV-20261003-2320-O reçu** (MC42 : intégré dans `8cab0fa`, levée). Fusion de `8cab0fa`. Traités :
  MC42-O-2 (§6, citation « Le certificat présenté par le point n’a pas l’empreinte épinglée… Rien n’a été envoyé » avec
  les apostrophes typographiques du code, `PIN_MISMATCH_MESSAGE`) ; MC42-O-1 (pour l'essai de 22:15Z : script
  `essai.ts` du dossier de travail de la session, non versionné, regroupé par `npx esbuild essai.ts --bundle
  --platform=node --format=esm --packages=external`, lancé par `node essai.mjs <point.js> point.crt point.key` avec
  `HOME`, `XDG_*`, `TMPDIR` et `npm_config_cache` redirigés, point construit par `node scripts/build-point.mjs
  <dossier temporaire>/pt`, certificat de `generer-certificat.sh 127.0.0.1` ; sortie relevée :
  « jeton/inscription (refus) : Certificat du point non reconnu (DEPTH_ZERO_SELF_SIGNED_CERT) : … » ; le journal de
  l'essai n'a pas été gardé : à l'avenir, commande et journal seront cités ici). MC42-O-3 : en attente de l'annonce de
  la coordination (message de K au déménagement).
  Vérifié à 23:26Z (`date -u`) sur `8cab0fa` + O (`7898993`), clone sous `/tmp`, environnement redirigé : `npm run
  verify` **vert** (2 676 réussis, 34 ignorés ; e2e 97 réussis) ; `check-overlaps --chantier O` : 0 bloquant (4 à
  examiner, les mêmes), « aucun chevauchement trouvé ».
- 2026-10-04 00:19Z : **LIV-20261004-0020-O reçu** (MC43 : intégré dans `217ed52`, levée ; K `442966c` intégré). Fusion
  de `217ed52`. Traités : MC43-O-1 (§6, puce « sans empreinte » : configuration puis émission des jetons, jonction,
  déménagement ; assemblage `217ed52`) ; MC43-O-3 (essai **versionné** : `tests/integration/hosting-certificat.test.ts`,
  point HTTPS réel par `hosting.createLocal`, certificat de `generer-certificat.sh 127.0.0.1` ; le test lit la citation
  du §6 et exige ce message exact pour `sync.issueAccountToken`, `sync.join` (aucun dossier créé) et `sync.movePoint`
  vers `https://localhost:<port>` sans empreinte (adresse et empreinte gardées) ; avec l'empreinte, jeton émis) ;
  MC43-O-2 fait (§5 « Déménagement » : renvoi au cadre « Point déménagé à une nouvelle adresse »). Commande et journal :
  `npx vitest run --no-cache --reporter=verbose tests/integration/hosting-certificat.test.ts` (00:18:46Z, `HOME`,
  `XDG_*`, `TMPDIR` et `npm_config_cache` redirigés) → « ✓ … configuration, émission des jetons, jonction et
  déménagement : message cité au §6, rien de changé 1402ms », 1 passed. Mutations du §6 (un mot ajouté dans la
  citation ; une apostrophe typographique remplacée par une droite) → **détectées**, 1 failed chacune.
  Vérifié à 00:29Z (`date -u`) sur `217ed52` + O (`2477aa1`), clone sous `/tmp`, environnement redirigé : `npm run
  verify` **vert** (252 fichiers réussis, 1 ignoré ; 2 678 réussis, 34 ignorés ; e2e 97 réussis) ;
  `check-overlaps --chantier O` : 0 bloquant (4 à examiner, les mêmes), « aucun chevauchement trouvé ».
- 2026-10-04 01:20Z : **LIV-20261004-0120-O reçu** (MC44 : intégré dans `9db59ce`, levée). Fusion de `9db59ce`. Traités :
  MC44-O-2 — **garde Windows choisie** (choix réversible, à revoir) : `hosting-certificat.test.ts` saute sous Windows
  (`process.platform === 'win32'`, raison écrite dans le test : `sh`, `generer-certificat.sh` avec des chemins Windows
  et `localhost` jamais essayés sous Windows ; même garde que `sync-epinglage.test.ts` de K) ; l'essai n'est donc pas
  vérifié sous Windows (garde non exercée ici, Linux seulement) ; MC44-O-1 — §6 : la configuration enregistre
  l'adresse, ce sont les échanges qui sont refusés (émission des jetons ; jonction, sans dossier créé ; déménagement,
  adresse inchangée) ; MC44-O-3 (facultatif) — en-tête du §6 à l'assemblage `217ed52`, comme la puce. Commande et
  journal : `npx vitest run --no-cache --reporter=verbose tests/integration/hosting-certificat.test.ts` (01:19:58Z,
  environnement redirigé) → « ✓ … message cité au §6, rien de changé 1139ms », 1 passed.
  Vérifié à 01:30Z (`date -u`) sur `9db59ce` + O (`a5e1042`), clone sous `/tmp`, environnement redirigé : `npm run
  verify` **vert** (252 fichiers réussis, 1 ignoré ; 2 679 réussis, 34 ignorés ; e2e 97 réussis) ;
  `check-overlaps --chantier O` : 0 bloquant (4 à examiner, les mêmes), « aucun chevauchement trouvé ».
- 2026-10-04 02:22Z : **LIV-20261004-0225-O reçu** (MC45 : intégré dans `58c52f0`, levée). Fusion de `58c52f0`. Traité :
  MC45-O-1 (en-tête et titre de `hosting-certificat.test.ts` alignés sur le §6 : configuration acceptée, adresse
  enregistrée ; émission d'un jeton, jonction et déménagement refusés avec le message cité). MC45-O-2, MC45-O-3 :
  information (§3 de `RECETTE_WINDOWS_AGENT.md` : 1 essai d'O ignoré attendu sous Windows). Commande et journal :
  `npx vitest run --no-cache --reporter=verbose tests/integration/hosting-certificat.test.ts` (02:22:16Z,
  environnement redirigé) → « ✓ … configuration acceptée (adresse enregistrée) ; émission d’un jeton, jonction et
  déménagement refusés avec le message cité au §6 893ms », 1 passed.
  Vérifié à 02:32Z (`date -u`) sur `58c52f0` + O (`3815b75`), clone sous `/tmp`, environnement redirigé : `npm run
  verify` **vert** (252 fichiers réussis, 1 ignoré ; 2 681 réussis, 34 ignorés ; e2e 97 réussis) ;
  `check-overlaps --chantier O` : 0 bloquant (4 à examiner, les mêmes), « aucun chevauchement trouvé ».
- 2026-10-04 03:14Z : **LIV-20261004-0320-O reçu** (MC46 : intégré dans `d52c9fd`, levée ; aucune relance ; MC46-O-1 : information). Fusion de `d52c9fd`.
  Vérifié à 03:25Z (`date -u`) sur `d52c9fd` + O (`064a4ce`), clone sous `/tmp`, environnement redirigé : `npm run
  verify` **vert** (2 682 réussis, 34 ignorés ; e2e 97 réussis) ; `check-overlaps --chantier O` : 0 bloquant (4 à
  examiner, les mêmes), « aucun chevauchement trouvé ».
- 2026-10-04 13:35Z : **LIV-20261004-1335-O reçu** (recette Windows du propriétaire sur `54f961c`). Fusion de `83e6c36`.
  Traités, d'après le constat (rien exécuté sous Windows ici) :
  - **RW-O-1** (`point-package.test.ts`, arrêt par SIGTERM) : l'attente dépend de `process.platform`. POSIX : code 0,
    verrou retiré. Windows : pas de signaux POSIX, `kill` = fin du processus (`TerminateProcess`) sans code ni crochet
    de sortie ; attendu code `null`, signal `SIGTERM`. Sur les deux systèmes, ce que le système garantit est vérifié :
    processus terminé, verrou **non tenu** (`heldPointLock` nul : processus disparu), **redémarrage à la même adresse**
    (port retenu, `/v1/health` répond), puis arrêt sans signal par demande `point-admin.stop` portant le nonce (code 0,
    verrou et demande retirés ; même chemin que l'application pour un point qu'elle n'a pas lancé). **Arrêt par
    l'application, sous Windows comme ailleurs** : ligne `STOP` sur l'entrée standard (`process.ts`), jamais de signal ;
    arrêt forcé de son propre processus seulement après le délai (sous Windows : fin du processus, verrou laissé non
    tenu). Documentation : §4.2 et §9 de `POINT_SYNCHRONISATION.md`.
  - **RW-O-2** (battement) : essai indépendant, avec son propre dossier et sa propre archive d'état initial
    (`initialArchive`) ; passé seul (`-t battement`) : 1 réussi.
  - **RW-O-3** (cible `<c>/lien-depot/../neuf-lien`) : choix R-42 de la coordination appliqué (choix réversible, à
    revoir) : `build-point.mjs` refuse sur tous les systèmes une cible hors de `dist/` dont le chemin écrit contient un
    segment `.` ou `..` (séparateurs `/` et `\`), code 64, « chemin sans segment « . » ni « .. » ». Test commun : quatre
    cibles (`/../` après un lien, `\..\` après un lien, `/./`, `x/../`), même message, rien écrit à la cible, dans le
    dépôt factice ni à côté ; inventaire du dépôt réel inchangé. Mutation (garde retirée) → **détectée**, 1 failed.
  Commande et journal : `npx vitest run --no-cache --reporter=verbose tests/integration/point-package.test.ts` (13:33:07Z,
  environnement redirigé) → 6 réussis (« lancé seul … 5178ms », « battement … 22219ms », « build-point.mjs … 6658ms »).
  **Reste à vérifier sous Windows** : point 11 de « À regarder en recette Windows ».
  Vérifié à 13:45Z (`date -u`) sur `83e6c36` + O (`c3bfa50`), clone sous `/tmp`, environnement redirigé : `npm run
  verify` **vert** (253 fichiers réussis, 1 ignoré ; 2 733 réussis, 35 ignorés ; e2e 97 réussis) ;
  `check-overlaps --chantier O` : 0 bloquant (4 à examiner, les mêmes), « aucun chevauchement trouvé ».
- 2026-10-04 14:25Z : **LIV-20261004-1425-O reçu** (MC55 : intégré dans `8008ee9`, levée). Fusion de `8008ee9`. Traités
  (commit `41005a4`, 14:25:30Z ; cette entrée suit dans un second commit, oubliée du premier par une erreur de script) :
  MC55-O-1 — l'entrée du 13:33Z surestimait l'essai : sous Linux, après SIGTERM, le verrou est retiré par l'arrêt
  propre, le cas « verrou laissé, non tenu » n'était pas parcouru. Ajouté dans « lancé seul », sous POSIX : arrêt brutal
  `SIGKILL` du point redémarré → code `null`, signal `SIGKILL`, fichier du verrou présent, `heldPointLock` nul,
  redémarrage au même port (`/v1/health`). Mutation M5 (`alive()` toujours vrai) → **détectée** (l. 131, « expected
  { pid: … } to be null »). MC55-O-6 — assertion toujours vraie retirée ; sous `win32`, le fichier du verrou laissé est
  désormais exigé (à vérifier sous Windows). MC55-O-3 — §4.2 : arrêt du service Windows par Ctrl+C (SIGINT émulé par
  Node, écouté par le point ; non vérifié), code d'un arrêt forcé nuancé. MC55-O-4 — point 11 de « À regarder en
  recette Windows » complété (suite de l'essai `build-point` jamais exécutée sous Windows ; 5 réussis et 1 ignoré
  sans `openssl`). MC55-O-5 — §9 : arrêt et redémarrage depuis l'écran constatés par la recette Windows, arrêt propre
  non distingué. MC55-O-2 : information. Commande et journal : `npx vitest run --no-cache --reporter=verbose
  tests/integration/point-package.test.ts` (14:24:04Z, environnement redirigé) → 6 réussis (« lancé seul … 5291ms »).
  Vérifié à 14:35Z (`date -u`) sur `8008ee9` + O (`0587ac1`), clone sous `/tmp`, environnement redirigé : `npm run
  verify` **vert** (253 fichiers réussis, 1 ignoré ; 2 738 réussis, 36 ignorés ; e2e 97 réussis) ;
  `check-overlaps --chantier O` : 0 bloquant (4 à examiner, les mêmes), « aucun chevauchement trouvé ».
- 2026-10-04 15:29Z : **LIV-20261004-1530-O reçu** (MC56 : intégré dans `c1390ca`, levée). Fusion de `c1390ca`. Informations
  traitées : MC56-O-1 (commentaire de `point-package.test.ts` accordé à l'assertion : sous `win32`, le fichier du
  verrou laissé est exigé) ; MC56-O-2 (§4.2 : code de sortie d'un arrêt forcé « fixé par l'outil qui arrête, non
  vérifié : vraisemblablement −1 pour WinSW, 1 pour une fin de tâche »). Commentaire et documentation seulement.
  Vérifié à 15:39Z (`date -u`) sur `c1390ca` + O (`1f46436`), clone sous `/tmp`, environnement redirigé : `npm run
  verify` **vert** (2 742 réussis, 36 ignorés ; e2e 97 réussis) ; `check-overlaps --chantier O` : 0 bloquant (4 à
  examiner, les mêmes), « aucun chevauchement trouvé ».
- 2026-10-04 16:14Z : **LIV-20261004-1615-O reçu** (MC57 : intégré dans `a020ce1`, levée ; aucune relance). Fusion de `a020ce1`.
  Vérifié à 16:25Z (`date -u`) sur `a020ce1` + O (`ac0cc5b`), clone sous `/tmp`, environnement redirigé : `npm run
  verify` **vert** (2 743 réussis, 36 ignorés ; e2e 97 réussis) ; `check-overlaps --chantier O` : 0 bloquant (4 à
  examiner, les mêmes), « aucun chevauchement trouvé ».
- 2026-10-05 10:42Z : **LIV-20261005-1015-O reçu** (information CH-48 : chantier U tient `styles.css`, `components/**`, `shell/navigation.tsx`… ; fichiers d'O inchangés ; imports gardés ; toute demande par la coordination ; titre et état courts de « Point sur ce poste » : demande à venir).
  Vérifié à 10:53Z (`date -u`) sur `4b34514` + O (`8fe9655`), clone sous `/tmp`, environnement redirigé : `npm run
  verify` **vert** (2 762 réussis, 36 ignorés ; e2e 97 réussis) ; `check-overlaps --chantier O` : 0 bloquant (4 à
  examiner, les mêmes), « aucun chevauchement trouvé ».
- 2026-10-05 15:18Z : **LIV-20261005-1530-O reçu** (demande U-4 du chantier U, premier temps ; guide du ton `TON.md`).
  Fusion de `0a52027`. Fait dans `HostingPage.tsx` : titre « Point sur ce poste », identique à l'entrée du menu ; état
  de vérification en **badge court** (règle 6), le détail (`statusLabel`) seulement en infobulle jusqu'à Aide › État de
  vérification (second temps, après l'Aide de U). Badge retenu (choix réversible, à revoir) : « Non vérifié sous
  Windows » — le point de ce poste est un vrai point exercé par les essais, pas un serveur simulé ; la recette Windows du
  2026-10-04 a constaté localement création, arrêt et redémarrage, mais ni l'arrêt propre, ni deux postes en HTTPS, ni
  l'installation chez un exploitant. « Conçu » si l'état devenait `designed`. Libellés des boutons inchangés. Mentions
  « Point de synchronisation sur ce poste » remplacées dans les commentaires, `cli.ts`, le contrat (commentaire seul) et
  `hosting.spec.ts` ; e2e : titre exact, badge visible, détail absent de l'écran. Commande et journal : `node
  scripts/build.mjs && node scripts/run-e2e.mjs tests/e2e/hosting.spec.ts` (15:17:44Z, environnement redirigé) →
  « ✓ point sur ce poste : création, jeton affiché une seule fois, … (26.5s) », 1 passed ; `npx tsc --noEmit` vert.
  Vérifié à 15:32Z (`date -u`) sur `0a52027` + O (`c8b21a3`), clone sous `/tmp`, environnement redirigé : `npm run
  verify` **vert** (260 fichiers réussis, 1 ignoré ; 2 781 réussis, 36 ignorés ; e2e 101 réussis) ;
  `check-overlaps --chantier O` (branche de U comprise) : 0 bloquant (4 à examiner, les mêmes), « aucun chevauchement
  trouvé ».
- 2026-10-05 16:26Z : **LIV-20261005-1630-O reçu** (MC73 : intégré dans `0ab185e`, levée). Fusion de `0ab185e`. MC73-O-1 : « H15:18ZPS » rétabli en « HTTPS » (entrée de 15:18Z : mon script remplaçait le repère d'heure « TT » aussi dans « HTTPS » ; repère changé, aucune autre entrée touchée, recherche faite). MC73-O-2 : commentaire ajouté (libellé « Vérifié » jamais rendu, exigé par le type). MC73-O-3 : information, conforme à U-4 (détail en infobulle jusqu'à l'Aide).
  Vérifié à 16:40Z (`date -u`) sur `0ab185e` + O (`b5ba605`), clone sous `/tmp`, environnement redirigé : `npm run
  verify` **vert** (2 827 réussis, 36 ignorés ; e2e 102 réussis) ; `check-overlaps --chantier O` : 0 bloquant (4 à
  examiner, les mêmes), « aucun chevauchement trouvé ».
- 2026-10-05 17:26Z : **LIV-20261005-1740-O reçu** (MC74 : intégré dans `f82e8ab`, levée). Fusion de `f82e8ab`. Décision R-52 notée : estimations en heures ou en cycles seulement ; avant d'écrire une fonction qu'une bibliothèque éprouvée fait déjà, recherche d'une bibliothèque compatible et raison écrite dans cette fiche ; aucune adoption avant la réponse à Q-23.
  Vérifié à 17:40Z (`date -u`) sur `f82e8ab` + O (`93b2918`), clone sous `/tmp`, environnement redirigé : `npm run
  verify` **vert** (2 844 réussis, 36 ignorés ; e2e 102 réussis) ; `check-overlaps --chantier O` : 0 bloquant (4 à
  examiner, les mêmes), « aucun chevauchement trouvé ».
- 2026-10-08 : **sous-lots L6-a à L6-d** (arbitrage `REP-20261008-1700-O-L6.md`, lot L6 de K, R-48, Q-17, Q-20) sur
  `devin/o-l6-hebergement`. Fait :
  - **L6-a** (`HostingPage.tsx`) : à la création, l'écran dit que ce poste **hébergera les données de l'équipe sous la
    responsabilité de l'utilisateur** (le dossier du point contient une copie complète de l'espace), que
    l'hébergement reste facultatif et où le point écoute ; **confirmation explicite exigée** : case à cocher qui
    débloque « Créer et démarrer le point », boîte de confirmation sur « Démarrer le point ». Le contrat
    `src/core/contracts/api/hosting.ts` n'est **pas** modifié (hors des fichiers du lot) : la confirmation est portée
    par l'écran — à revoir si la coordination veut `confirm: z.literal(true)` dans l'API.
  - **L6-b** (`service.ts`) : `createLocal` et `startLocal` refusent le lancement quand le compte du poste a ouvert
    **un autre exemplaire du même espace** (manifeste de même identifiant dans les espaces récents de ce compte) :
    message lisible, refus gardé en `lastError`, rien de lancé, re-détection à chaque démarrage. Limites consignées
    (commentaire `requireReservedAccount` et §3 de la documentation) : « machine réservée » non vérifiable par le
    produit ; seuls les récents du compte sont visibles ; un manifeste absent ou illisible n'est pas une preuve.
  - **L6-c** (`backup-schedule.ts`, `service.ts`, `index.ts`, migration `hosting.0002_sauvegarde_planifiee`,
    **additive**, `hosting.0001` inchangée, empreinte ajoutée à `migrations-frozen.test.ts`) : tick interne du module
    (WeakMap + `setInterval` non référencé, gabarit du planificateur de N), **jamais** de tâche planifiée du système,
    aucun rattrapage application fermée ; 24 h fixées par le produit ; point **arrêté** : archive roulante
    `point-<id>.zip` réécrite dans `sauvegardes-du-point/` voisin du dossier du point (une seule gardée) ; point en
    marche : report « en retard », jamais d'arrêt automatique ; échec : nouvelle tentative espacée d'une heure. État
    joint à `hosting.localStatus` (champ `backup`, déclaré côté module et écran — contrat inchangé) et dit dans
    l'écran (dernière/prochaine sauvegarde, dernier échec).
  - **L6-d** (`docs/exploitation/POINT_SYNCHRONISATION.md` — le fichier réel du dépôt ; `docs/POINT_SYNCHRONISATION.md`
    n'existe pas) : tableau d'état (ligne « sauvegarde planifiée » : testée par les essais), §3 (responsabilité dite,
    confirmation, refus « compte non réservé » et sa limite, renvoi au §5), §5 (fonctionnement du plan), §9 (limite
    corrigée : la planification ne vaut que pour le point lancé depuis l'application ; le point installé ailleurs
    reste à la charge de l'exploitant). Aucune mention « vérifié » nouvelle.
  - Essais (`hosting.test.ts`, `hosting.spec.ts`) : refus « compte non réservé » à la création et au démarrage avec
    message lisible ; tick de sauvegarde à l'échéance (archive avec manifeste), report « en retard » point en marche,
    honoraison à l'arrêt, plan retiré à l'oubli (archive conservée) ; écran : bouton grisé sans confirmation, carte
    « Sauvegarde planifiée » (prochaine échéance, « aucune encore »), dialogue de confirmation au démarrage.
  Vérifications (ce poste, Windows, Node 24.21.0, Electron 44.4.5 ; `npm run verify` **non** exécuté — consigne) :
  `npm.cmd run typecheck` vert ; `npm.cmd run lint:boundaries` « conformes » ; `npx.cmd vitest run
  tests/integration/hosting.test.ts tests/integration/point-package.test.ts` → **exit 0**, 17 réussis, 3 ignorés
  (1 essai linux `/proc`, 2 essais exigeant `openssl`) ; `npx.cmd vitest run tests/unit/migrations-frozen.test.ts` →
  65 réussis, 1 ignoré ; `node scripts/build.mjs` → exit 0 ; `node scripts/run-e2e.mjs tests/e2e/hosting.spec.ts` →
  **1 réussi**. **Écart de session** : `ELECTRON_RUN_AS_NODE=1` présent dans l'environnement du poste faisait lancer
  l'exécutable Electron en Node (premier essai e2e : « Process failed to launch ») ; variable retirée le temps de
  l'essai → vert. Reste humain (arbitrage) : HTTPS sur deux machines, exploitant/WinSW, recopie du profil itinérant à
  la fermeture de session, preuve « Fin de tâche » réelle, acceptation de Q-20 par le propriétaire.

## Compte rendu (mission de la vague 7)

**UC** : UC-42, lot C6 (hébergements) : point lancé sur ce poste, point installable ailleurs, sauvegarde et
restauration du dossier du point, certificat autosigné et empreinte, documentation d'exploitation.

**Fichiers** (tous attribués à O) :
- contrat `src/core/contracts/api/hosting.ts` (8 méthodes : `localStatus`, `createLocal`, `startLocal`, `stopLocal`,
  `renewBootstrapToken`, `forgetLocal`, `backupPoint`, `restorePoint`) ;
- backend `src/backend/modules/hosting/{index,service}.ts` (migration `hosting.0001_point_du_poste`, table propre au
  poste `hosting_local_point`, `uncapturedMethods: ['hosting.*']`) ;
- `src/backend/point-admin/` : `archive.ts` (sauvegarde et restauration, réutilise `stream-zip.ts`), `certificate.ts`,
  `process.ts` (processus du point), `launcher.ts` (entrée empaquetée : verrou, arrêt par l'entrée standard, puis point
  de K inchangé), `cli.ts` (`point-admin sauvegarder | restaurer | empreinte`) ;
- interface `src/renderer/features/hosting/{index,HostingPage}.tsx` (section « Point sur ce poste », clé `hosting`) ;
- `scripts/build-point.mjs` (`dist/point/point.js`, `point-admin.js`) ; `deploy/point/**` ;
  `docs/exploitation/POINT_SYNCHRONISATION.md` ;
- tests `tests/unit/hosting-archive.test.ts`, `tests/integration/hosting.test.ts`,
  `tests/integration/point-package.test.ts`, `tests/e2e/hosting.spec.ts`.

**Vérifications exécutées (Linux)** :
- `npm run verify` sur l'assemblage fusionné (`7aa9666` + O) : vert (ci-dessus) ;
- intégration : point de K en processus séparé depuis l'entrée empaquetée, jeton d'amorçage rendu une seule fois et
  absent de l'état et de la base de l'espace, `sync.configure` → `sync.issueAccountToken` → `sync.register` →
  `sync.syncNow` réels, `hosting.*` jamais captés, table propre au poste absente de l'espace du point, relance à la même
  adresse, renouvellement (ancien jeton refusé), arrêt inattendu (« arrêté sur une erreur »), coffre sans chiffrement
  (jeton en mémoire, rien d'écrit), sauvegarde refusée en marche, restauration identique fichier par fichier, reprise
  du dossier restauré avec numérotation conservée (`seq` 1, 2), dossier d'un autre espace refusé, certificat
  autosigné (empreinte identique à OpenSSL, clé non assortie refusée, adresse https) ;
- entrée empaquetée lancée seule (comme conteneur ou systemd) : verrou, second point refusé, SIGTERM → sortie 0,
  `point-admin` sauvegarde, restauration, redémarrage du dossier restauré ; script de certificat ; variables des
  exemples toutes lues par `main.ts` de K ;
- e2e (Electron, `ELECTRON_RUN_AS_NODE`) : création refusée en espace individuel, création en équipe, jeton affiché
  une seule fois puis jamais réaffiché, point joignable, arrêt, sauvegarde, relance à la même adresse, **point arrêté
  à la fermeture de l'application**, état conservé à la relance ;
- `systemd-analyze verify deploy/point/project-os-point.service` : syntaxe acceptée (seul refus : `/usr/bin/node`
  absent du conteneur de test) ; licence WinSW (MIT) lue sur la source.

**Limites** (écrites comme telles, non comme faits) :
- **non vérifié** : Windows (lancement depuis l'application, arrêt propre, service WinSW), conteneur réel, serveur
  systemd réel, tout exploitant ; aucune recette réelle (R-26 : « vérifié » seulement par le propriétaire) ;
- construction du point par `scripts/build.mjs` et inclusion dans l'installateur : faites par la coordination à
  l'intégration (O-2, `c893e7b`) ; application empaquetée **Linux** essayée à la main par le chantier le 2026-09-30
  (19:05Z, journal) ; **Windows : recette du propriétaire** (voir « À regarder en recette Windows ») ;
- point du poste non relancé automatiquement au démarrage de l'application ; un point par espace et par poste ;
- l'épinglage de l'empreinte côté poste et le changement d'adresse sans réinscription sont à K (C7 (d)) ;
- précisions d'accès de `hosting.*` : proposition (a) retenue (O-1), écriture dans le catalogue par K ;
- une archive d'espace déposée sur un serveur (premier démarrage hors de l'application) contient les données propres
  au poste qui l'a créée : écrit dans la documentation d'exploitation (§4.3) ;
- état des profils d'hébergement (`HOSTING_PROFILES`, « conçu ») : texte proposé à K au §8 de la documentation
  d'exploitation (moment B de K).

**Questions ouvertes** : aucune (O-1 et O-2 répondues, LIV-20260930-1845-O). Registre : `UC42.hebergements-c6`
intégré (`c893e7b`).

**À regarder en recette Windows** (MC10-O-7, O-7 ; laissé à la recette du propriétaire) :
1. installateur NSIS : `resources/app.asar` contient `dist/point/point.js` et `point-admin.js` ;
2. « Créer et démarrer le point » : le point démarre par l'exécutable de l'application avec `ELECTRON_RUN_AS_NODE=1`
   sur un chemin **dans** `app.asar` (vérifié sous Linux seulement) ; pas de fenêtre de console ; message clair si
   l'antivirus ou le pare-feu bloque (Windows peut demander l'autorisation réseau si « les autres postes du réseau » est
   choisi) ;
3. coffre du poste (DPAPI) : jeton d'amorçage « dans le coffre de ce poste », relance du point après redémarrage de
   l'application sans renouvellement ;
4. « Arrêter le point » et fermeture de l'application : le point s'arrête (verrou `point-admin.lock` retiré en
   quelques secondes, aucun processus `Project OS` restant dans le gestionnaire des tâches) ;
5. arrêt brutal (fin de tâche) du point : état « arrêté sur une erreur », redémarrage possible ;
6. sauvegarde du dossier du point vers un autre disque, restauration dans un dossier vide, reprise par « Créer le
   point sur ce poste » ; chemins avec espaces et accents ; casse des chemins (dossier de l'espace refusé) ;
7. certificat autosigné (script sous WSL ou OpenSSL pour Windows) : empreinte affichée identique à
   `point-admin empreinte` ; un second PC joint le point par HTTPS (épinglage : K) ;
8. service WinSW (`deploy/point/windows/`) : installation, démarrage, arrêt propre par Ctrl+C (non vérifié) ;
9. **état initial dans le profil** (MC12-O-3) : l'archive `hosting/etat-initial-<point>.posbackup` est dans les réglages
   de l'application, `app.getPath('userData')`, soit `%APPDATA%` (profil **itinérant**). Regarder : sa taille, sa
   recopie éventuelle vers le serveur de profils à la fermeture de session (parc à profils itinérants), son retrait par
   « Oublier ce point ». Choix réversible, à revoir selon la recette : dossier local non itinérant
   (`%LOCALAPPDATA%`, demande à la coordination : le dossier des réglages est fixé par `main.ts`) ou retrait après le
   premier démarrage réussi. L'événement « sauvegarde créée » inscrit ce chemin complet dans l'historique (comportement
   général de `backup.create`) ;
10. `scripts/build-point.mjs` (MC15-O-2, MC16-O-5, MC17-O-4, MC17-O-5 ; non exécutable sous Linux) : avec un dépôt sous
   `%TEMP%` et une cible tapée avec un nom court ou une autre casse (`C:\Users\<court>~1\…\Temp\<dépôt>\autre`),
   sortie 64 attendue ; `dist/x.`, `dist/NUL`, `dist/COM1.txt` : 64 ; `%TEMP%\fichier\x` (fichier existant) : 64 ;
   `%TEMP%\neuf` : 0, message « Point construit : » avec le chemin long (sans `~1`) ; le test `point-package.test.ts`
   passe avec un `%TEMP%` en nom court ; `node scripts/build.mjs` depuis la racine, puis depuis une invite dont le chemin
   courant a une autre casse (`cd c:\…`) : construit (MC19-O-5).
11. recette du 2026-10-04 (RW-O-1 à RW-O-3, corrigés sous Linux le 2026-10-04, **à vérifier sous Windows**) :
   `npx vitest run tests/integration/point-package.test.ts --maxWorkers=1` ; attendu : 6 réussis (ou 5 réussis et 1
   ignoré sans `openssl` ; l'essai du script de certificat exige aussi `sh`). Arrêt forcé (`kill`) : code `null`,
   signal `SIGTERM`, fichier du verrou laissé mais non tenu, redémarrage à la même adresse puis arrêt par demande
   portant le nonce (code 0, verrou retiré) ; la **suite** de l'essai `build-point.mjs` (après les cibles avec `..` :
   fermeture par `TMPDIR`/`TMP`/`TEMP`, `dist` lien, lancement depuis un autre dossier, construction échouée) n'a
   **jamais été exécutée sous Windows** (MC55-O-4) ; service WinSW : arrêt par Ctrl+C (SIGINT émulé) ; essai du battement seul (`-t battement`) : réussi ; cibles avec `..` ou `.`
   (`…\lien-depot\..\neuf-lien`, `…/lien-depot/../neuf-lien`) : sortie 64 « sans segment « . » ni « .. » », rien écrit.
# P-6 — 13 octobre 2026 : empreintes ONE dans le point

COORD reprend exclusivement la ligne de définition esbuild de scripts/build-point.mjs
et ajoute scripts/one-manifest-pins.mjs. Les manifestes locaux préparés et vérifiés
sont figés au build dans __PROJECT_OS_ONE_MANIFEST_PINS__. Aucune variable
d'environnement ne fournit d'identité à l'exécution. Aucun comportement réseau,
hébergement ou administration du point n'est modifié. Revue B préalable favorable
sur ce périmètre ; composant absent = indisponible, manifeste présent invalide = échec.


## Reprise ciblée du 13 octobre 2026 — P-6 et revue B

COORD reprend tests/integration/point-package.test.ts : copie des trois scripts réels build-point.mjs, one-manifest-pins.mjs et licences-lib.mjs dans les dépôts fictifs. Toutes les assertions de cibles interdites et conservation du dépôt restent actives.

Revue B indépendante favorable sur ce découpage ; première non-régression : 4 279 réussis, 8 échecs, 35 ignorés, preuves conservées. Aucun test actif pendant cette édition.

### 2026-10-16 — Verrou du point après un démarrage lent (recette Windows 38973630195)

Correctif de la coordination (`9f123cb5`, relu et approuvé ; essais complétés ensuite). Seul échec de la recette
Windows sur `b50cb240` : MC11-O-7 de `tests/integration/hosting.test.ts` (« expected 'running' to be 'failed' »). Le
nonce du verrou du point était relu à l'annonce de l'écoute par `heldPointLock`, qui rend nul un verrou dont le
battement date de plus de `STALE_MS` (15 s) ; un point lent à démarrer (travail synchrone du démarrage, battement
retenu) laissait le nonce non retenu, et un pid réattribué faisait paraître le point mort « en marche ». Le nonce est
désormais lu dans le verrou écrit par ce processus (`ownPointLock`, même pid), au démarrage et, à défaut, à l'arrêt
inattendu. Essais : `tests/unit/point-lock-own.test.ts` (pid d'un autre processus refusé, verrou périmé ou processus
mort acceptés pour leur pid), `tests/integration/hosting-verrou-lent.test.ts` (chaque chemin éprouvé seul ; rouge
sans le correctif, même message que sous Windows). Mécanisme reproduit sous Linux par un démarrage qui bloque la
boucle 16,5 s (relecture) ; sa présence sous Windows reste déduite des durées du journal.

**Points ouverts (antérieurs, relevés par la relecture, déduits du code, non exécutés)** : (1) pendant un démarrage
dont le travail synchrone dépasse 15 s (sous Windows, durcissement NTFS du dossier du point : PowerShell
`Get-CimInstance`, `whoami`, `icacls`), `heldPointLock` juge le point non tenu : un second lanceur pourrait prendre le
dossier, et le contrôle « point arrêté » d'une autre instance laisserait passer ; (2) le lanceur ne s'exclut pas
lui-même : sous Windows, où les pid sont vite recyclés, un nouveau lanceur qui recevrait le pid d'un point mort depuis
moins de 15 s se jugerait « déjà en marche » et sortirait en code 2. Piste : battement du verrou hors de la boucle
principale du point (fil dédié), et comparaison du pid du verrou avec `process.pid` dans le lanceur.
