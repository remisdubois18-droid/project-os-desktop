# Consigne de chantier — Durcissement de l'application

Audit complet du 21/12/2026 (version 0.9.1, construction e1751fd). Chantier lancé par la coordination le 21/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `durcissement` · vague 3
- Branche : `claude/audit2112-durcissement`, partie de `main` à `e1751fd7b2b279fd21e278c6a09b4081e785f198`
- Modèle et effort : Opus, effort élevé. Niveau 2, effort élevé. Sécurité : garde des chemins, accès aux dossiers, outils de débogage.
- But : Réduire ce qu'un script injecté ou un fichier piégé pourrait atteindre, et fermer les portes laissées ouvertes (port de débogage, aperçus en clair).

## Ordre de travail

1) SAP-04. 2) SAP-02, SAP-03. 3) FDP-05 et les mineurs. 4) Proposition FDP-04.

## Fichiers

Attribués à ce chantier :

- src/main/main.ts (tu en es le responsable ; Fiabilité, Premiers pas et Qualité du code y font des changements courts)
- src/main/background.ts, src/backend/app/settings.ts
- path-access.ts, path-grants.ts, shell-handlers.ts, paths.ts (garde des chemins) et tests/e2e/sec-n11-chemins-choisis.spec.ts
- scripts/cdp*, scripts/check-package.mjs, resources/sqlite/, resources/engine (EFC-08), src/backend/modules/providers/localEngine.ts
- src/backend/modules/documents/conversions.ts (FDP-05)
- src/core/extensions/manifest.ts, src/core/extensions/permissions.ts

Partagés avec un autre chantier (zone limitée) :

- src/backend/modules/backup/archive.ts : seulement l'appel ou l'export de `cleanStaleTemps`.

À ne pas modifier (autre chantier) :

- src/backend/modules/projectfile/ (Chiffrement)
- src/backend/workspace/ (Fiabilité)

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à la révision `e1751fd7b2b279fd21e278c6a09b4081e785f198` (fusion de la demande 144). Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`).
- Avant de corriger un constat, **vérifie qu'il est toujours vrai** dans le code de `main` (il a pu être corrigé depuis le 21/12). S'il ne l'est plus, dis-le dans ton compte rendu avec la preuve.
- La « correction proposée » vient de l'expert de l'audit. C'est une piste, pas un ordre : garde-la si elle tient, adapte-la si le code montre mieux, et explique tout écart.
- **Ne tranche aucune décision du propriétaire.** Quand une correction contredit une décision écrite (`docs/decisions/D-*.md`, `docs/DECISIONS.md`) ou en demande une nouvelle, arrête-toi sur ce point : écris une proposition courte (deux options au plus, avec avantages et risques, en français simple) dans la demande de modification et pose la question au propriétaire dans cette conversation. Continue les autres points en attendant.
- Ne touche pas aux réglages de GitHub (protection de branche, alertes, secrets) : ce sont des gestes du propriétaire.
- **Fichiers** : ne modifie que les fichiers attribués à ton chantier (section « Fichiers »). Un fichier « partagé » se modifie seulement dans la zone indiquée, par des changements courts. Si tu dois sortir de ce périmètre, dis-le dans le compte rendu et garde le changement le plus petit possible.
- Données : aucune perte possible des données existantes. Toute évolution de format reste lisible pour les espaces et fichiers déjà créés (essai de compatibilité à l'appui).
- Aucun secret, mot de passe ou clé dans le code ni dans les essais (valeurs d'essai générées).
- Pas de `npm audit fix`.
- Essais : ajoute ou mets à jour les essais de chaque correction, puis lance au minimum `npm run check`. Pour un changement visible à l'écran, ajoute ou adapte un parcours `tests/e2e/` et lance-le dans l'application assemblée (`npm run build` puis `node scripts/run-e2e.mjs tests/e2e/<fichier>.spec.ts --trace off`, qui passe par un écran virtuel sous Linux). Une capture ou un essai simulé ne suffit pas.
- Changement visible par la personne qui utilise l'application : une ligne en français simple dans `docs/guide/NOUVEAUTES.md`, à la fin de la section « 0.9.1 — en préparation » (les conflits de cette section seront réglés à l'intégration).
- `docs/STATUS.md` : ne le modifie que si l'état d'un cas d'usage change.
- Relecture : avant de conclure, fais relire ton différentiel complet par un sous-agent Opus distinct, qui n'a pas écrit le code (règle de `CLAUDE.md` pour les niveaux 2 et 3 qui touchent aux données, à la sécurité ou à l'architecture). Corrige ce qu'il trouve de fondé.
- Livraison : pousse ta branche et ouvre **une demande de modification en brouillon** vers `main` (titre en français, corps qui suit le modèle du dépôt s'il existe). Ne la fusionne pas : l'intégration est faite par la coordination après relecture.
- Compte rendu final (dans la demande et dans cette conversation), en français simple, sans jargon : constats traités (avec la référence), fichiers modifiés, commandes de vérification lancées et leurs résultats, limites, décisions encore ouvertes, puis les trois lignes de `CLAUDE.md` (niveau, modèle et effort, vérifications).
- Le rapport d'audit complet : https://claude.ai/artifact/2YpPrhq5TbRyQP7FqBY8to (document « Audit complet de Project OS Desktop (version 0.9.1) »). Les textes utiles sont recopiés ci-dessous.

## Constats à traiter

### SAP-04 — Options de débogage et de bac à sable seulement signalées : le pont devient pilotable par tout programme du poste

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Geste rapide : à faire en premier.
- Constat : Dans l'application installée, --no-sandbox, --disable-web-security ou --remote-debugging-port sont seulement écrits dans la console, que personne ne voit. Le fusible coupe --inspect de Node, pas le débogage distant de Chromium. devTools: false n'empêche pas ce débogage.
- Preuve relevée : main.ts:73-78 (console.warn seulement) ; trust.ts:149-162 (liste des options). Essai scripts/cdp : Electron 44.13.2, fenêtre devTools: false et sandbox: true, lancée avec --remote-debugging-port=9333 ; un client du protocole de débogage de Chromium (CDP) liste la page et lit window.secret (« SECRET-DANS-LA-PAGE »).
- Correction proposée par l'expert : Dans main.ts, si app.isPackaged et weakeningSwitchesPresent(...) n'est pas vide : dialog.showErrorBox avec la liste, puis app.exit(1), avant createWindow. Garder l'exception du seul paquet de recette (POS_DIST_RECETTE), compilée à part. Ajouter un essai unitaire de ce refus.
- Référentiel : Liste de contrôle de sécurité Electron (n°1 à 4, ne pas désactiver le bac à sable ni webSecurity) ; OWASP ASVS 4.0.3 V14.1.3

### SAP-02 — projectfile.inspect, take, apply et recognize ouvrent tout chemin hors de la garde (sonde d'existence, chemin réseau)

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Pour projectfile.* passe par la garde (path-access.ts, GUARDED_PATH_PARAMS) et ne modifie pas src/backend/modules/projectfile/ (Chiffrement y travaille).
- Constat : Plusieurs méthodes acceptent un chemin hors de l'espace sans fenêtre du système. projectfile.inspect, take, apply et recognize ouvrent tout fichier. shell.openPath et shell.showItemInFolder calculent le chemin réel avant de refuser. Sous Windows, un chemin réseau \\serveur\partage est donc contacté avant le refus.
- Preuve relevée : path-access.ts:162-171 (projectfile.* laissées hors de la garde, « listé par la partie locale » non contrôlé) ; projectfile/index.ts:36-38, 59-61, 78, 81-83 (resolve(p.filePath) puis lecture) ; shell-handlers.ts:209 et 258 appellent isWithinDirectory, qui appelle realpathSync.native (paths.ts:21-35) avant toute vérification isNetworkPath. Essai sondes/sap-pont.spec.ts : projectfile.inspect('/etc/passwd') rend « not_project_file », '/etc/nexistepas-sap' rend « unreadable_source » : le fichier est lu et son existence se déduit.
- Correction proposée par l'expert : 1) projectfile.inspect, take, apply, recognize : n'accepter qu'un nom rendu par projectfile.list, ou les classer dans GUARDED_PATH_PARAMS (accès read). 2) Dans shell.openPath, showItemInFolder, backup.checkDirectory et projectfile.* : appeler isNetworkPath avant tout realPathOf et refuser un chemin réseau non couvert par un accord. 3) Ajouter ces cas à tests/e2e/sec-n11-chemins-choisis.spec.ts.
- Référentiel : OWASP ASVS 4.0.3 V12.3.1 et V12.3.2 (chemins fournis par l'utilisateur), liste de contrôle de sécurité Electron n°17 (valider l'expéditeur et les arguments de l'IPC)

### SAP-03 — Un dossier choisi ouvre tout son contenu en lecture et écriture à toutes les méthodes, 2 à 8 h, même la racine

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Un dossier choisi dans la fenêtre du système devient un accord en lecture et écriture de 2 à 8 heures. L'accord vaut pour toutes les méthodes, quel que soit le geste. Il est donné même pour la racine du disque ou le dossier personnel. La confirmation d'un chemin tapé refuse pourtant ces dossiers « trop larges ».
- Preuve relevée : path-grants.ts:136-138 (shell.chooseDirectory : scope dir, read et write, sans contrôle de largeur) ; shell-handlers.ts:170-176 (broadFolderOf appliqué au seul chemin tapé). Essai sondes/sap-accords.spec.ts : avant le choix, extensions.inspect('/etc/hostname') refusé (path_not_chosen). Après choix de « / » : même appel accepté par la garde, et techlog.export écrit un fichier hors espace. shell.confirmPath('/') : refusé « trop large ».
- Correction proposée par l'expert : Dans PathGrants.noteChoice : 1) appliquer broadFolderOf au dossier choisi, et ne donner aucun accord de contenu pour un dossier trop large ; 2) lier l'accord au geste : passer la famille de méthode à shell.chooseDirectory (ex. purpose: 'backup.destination') et ne l'accepter que pour les clés de cette famille ; 3) donner write seulement si le geste écrit (writeDir), read seulement s'il lit.
- Référentiel : OWASP ASVS 4.0.3 V4.1.3 (moindre privilège) et V12.3.1

### FDP-05 — Les aperçus PDF en clair restent dans le dossier temporaire après un arrêt brutal, sans ménage au lancement suivant

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : L'aperçu fidèle écrit le PDF du document dans un dossier « project-os-apercus-* » du dossier temporaire du système. Il n'est effacé qu'à la sortie normale du processus. Après un arrêt brutal, le PDF reste. Aucun ménage n'a lieu au lancement suivant, ni à la fermeture suivante.
- Preuve relevée : src/backend/modules/documents/conversions.ts:37-48 (PREVIEW_PREFIX, mkdtempSync(tmpdir()), effacement sur process 'exit' seulement). Aucun cleanStaleTemps pour ce préfixe (seuls pos-controle- et les dossiers de copie sont nettoyés, src/backend/modules/backup/archive.ts:893). Essai fdp02 : après kill -9, relance puis fermeture propre, le fichier …/project-os-apercus-GDjhKU/01a2965b-…-v1.pdf est toujours là. pdftotext y lit « CANARI-AUDIT-7319-DOCCONTENU ».
- Correction proposée par l'expert : Au démarrage de la partie locale, appeler cleanStaleTemps(tmpdir(), PREVIEW_PREFIX). Effacer aussi le dossier des aperçus à workspace.close et quand la visionneuse se ferme. Mieux : servir l'aperçu depuis la mémoire (protocol.handle), comme print-host.ts le fait déjà pour l'impression.
- Référentiel : RGPD art. 5.1.e (limitation de la conservation) et 32 ; CNIL, guide de la sécurité, fiche « Gérer la fin de vie des données »

### FDP-12 — Une extension peut cumuler lecture de tout l'espace et envoi réseau, sans aperçu ni masquage

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Les permissions « Lire des données » (portée : tout l'espace possible) et « Réseau : hôtes déclarés » se cumulent. Seule l'association « Appliquer sans confirmation » plus réseau est refusée. Les envois d'une extension ne passent ni par le masquage ni par un aperçu, contrairement à l'IA.
- Preuve relevée : src/core/extensions/manifest.ts:229-231 (seule data.apply + network.hosts est bloquée) ; src/core/extensions/permissions.ts:28-62 (data.read « tout l'espace », network.hosts « Envoyer des requêtes HTTPS aux seuls hôtes déclarés »).
- Correction proposée par l'expert : Dans manifest.ts, signaler l'association data.read + network.hosts par un avertissement fort (« peut envoyer vos données à : hôtes »). Limiter alors la portée de lecture à un projet. Journaliser chaque requête sortante (hôte, taille, date) dans le Journal de l'espace, visible par la personne.
- Référentiel : RGPD art. 25 et 32 ; ANSSI, hygiène informatique, mesure 11 (maîtriser les logiciels installés)

### SAP-09 — Installation par compte : modules natifs (SQLite, transcription, Java) chargés sans contrôle d'empreinte

- Gravité : Mineure · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : L'installation se fait par compte, dans un dossier modifiable par la personne. Le module SQLite natif, le moteur de transcription, stt-worker.js et Java sont hors de app.asar. Aucune empreinte n'est contrôlée avant leur chargement.
- Preuve relevée : electron-builder.yml:20-26 (composants hors archive, « contrôlés à l'inspection du paquet ») et 170 (perMachine: false) ; main.ts:59-62 (sqliteBindingPath vers resources/sqlite/*.node, chargé tel quel).
- Correction proposée par l'expert : Compiler dans main.js les empreintes sha256 de sqlite/*.node, engine/stt-worker.js et de l'addon sherpa, et les vérifier avant chargement. Pour les postes gérés, proposer une installation pour tous dans Program Files.
- Référentiel : OWASP ASVS 4.0.3 V10.3.2 et V14.2.4

### SAP-10 — Filtre de session limité aux adresses file: ; WebRTC actif dans la fenêtre principale

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : VER-01
- Constat : La page n'a besoin d'aucun réseau. Le filtre de session n'arrête pourtant que les adresses file:. Les requêtes http, https et ws reposent sur la politique de contenu, et WebRTC n'est pas coupé dans la fenêtre principale.
- Preuve relevée : main.ts:625 (callback cancel seulement si localFileRequestAllowed === false) ; main.ts:507 (default_public_interface_only, alors que l'écran public et les extensions ont disable_non_proxied_udp). Essai sondes/sap-pont.spec.ts : fetch https refusé par la politique de contenu seulement (message « violates the following Content Security Policy directive ») ; RTCPeerConnection présent (« function »).
- Correction proposée par l'expert : En version installée, dans onBeforeRequest de defaultSession, annuler toute adresse dont le schéma n'est ni file: ni devtools:. Passer la fenêtre principale à setWebRTCIPHandlingPolicy('disable_non_proxied_udp') et retirer RTCPeerConnection au chargement par webFrame.
- Référentiel : Liste de contrôle de sécurité Electron n°7 (politique de contenu) et défense en profondeur ; OWASP ASVS 4.0.3 V14.4.3

### SAP-11 — Interface servie par file: et fusible GrantFileProtocolExtraPrivileges ni coupé ni contrôlé

- Gravité : Mineure · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : VER-05
- Constat : L'interface est chargée par loadFile. Le fusible GrantFileProtocolExtraPrivileges n'est ni coupé ni contrôlé par le vérificateur du paquet.
- Preuve relevée : main.ts:550 (loadFile) ; scripts/check-package.mjs:188-194 (cinq fusibles attendus, sans GrantFileProtocolExtraPrivileges ni EnableCookieEncryption) ; electron-builder.yml:27-32.
- Correction proposée par l'expert : Servir l'interface par un protocole propre (app://) avec protocol.handle et registerSchemesAsPrivileged ; couper grantFileProtocolExtraPrivileges dans electronFuses ; l'ajouter à EXPECTED_FUSES.
- Référentiel : Liste de contrôle de sécurité Electron n°18 (éviter file:) et n°19 (fusibles)

### EFC-08 — Le module SQLite et stt-worker.js sont chargés depuis resources/ sans contrôle d'empreinte

- Gravité : Mineure · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Le fusible d'intégrité ne garde que app.asar. Le module natif SQLite, qui reçoit la clé de l'espace, et le script stt-worker.js sont chargés depuis resources/ sans contrôle d'empreinte. L'installation par compte met ces fichiers dans un dossier modifiable par la session.
- Preuve relevée : src/main/main.ts:59-62 : sqliteBindingPath() rend resources/sqlite/<plateforme>.node, chargé sans contrôle. src/backend/modules/providers/localEngine.ts:82 : stt-worker.js lu depuis resources/engine. electron-builder.yml : « perMachine: false » et le commentaire sur onlyLoadAppFromAsar reconnaît que ces composants « restent hors de l'archive ». Seuls sheetjs, one et access sont contrôlés à l'usage.
- Correction proposée par l'expert : 1) Inscrire au moment de la construction les empreintes SHA-256 de resources/sqlite/*.node et de engine/stt-worker.js dans main.js (défini par esbuild). Les vérifier avant chargement, comme pour sheetjs. 2) Une fois la signature décidée, signer aussi les .node et les .dll livrés. 3) Proposer par défaut l'installation pour tous dans Program Files, non modifiable sans droits d'administration.
- Référentiel : Documentation Electron, « ASAR Integrity » et « Fuses » ; ANSSI, recommandations de sécurité relatives aux applications Electron et durcissement des postes ; OWASP SAMM, Design / Security Architecture.

### FDP-04 — Fermer la fenêtre laisse l'espace déchiffré ; aucun verrouillage à l'inactivité ni au verrouillage de Windows

- Gravité : Moyenne · effort estimé : M · traitement : **dépend d'une décision du propriétaire (ne pas coder)**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Le verrouillage automatique change D-316 (l'espace reste ouvert toute la journée) et le mode arrière-plan par défaut (EP-14, US-048). Écris la proposition (verrouillage à la mise en veille de Windows et après N minutes, réglage, effet sur les rappels et la sauvegarde programmée) et demande au propriétaire. Ne code qu'après sa réponse.
- Note de la contre-vérification : Le mode arrière-plan actif par défaut est une décision (EP-14, US-048, settings.ts:116, D-316 : « l'espace reste ouvert toute la journée »).
- Constat : Le mode arrière-plan est actif par défaut. La croix cache la fenêtre : le processus et la clé de l'espace restent en mémoire toute la journée. Rouvrir la fenêtre montre tout, sans mot de passe. Aucun verrouillage n'a lieu après inactivité ni au verrouillage de la session Windows. Le mot de passe demandé « à chaque ouverture » ne protège donc qu'au démarrage.
- Preuve relevée : src/backend/app/settings.ts:45 et 116 (backgroundMode: true) ; src/main/background.ts:1-10 ; docs/decisions/D-316.md (« l'espace reste ouvert (verrou tenu) toute la journée »). Aucune occurrence de powerMonitor, lock-screen ni getSystemIdleTime dans src/main. Essai fdp03 : après la croix, fenêtre invisible et processus vivant ; après show(), le menu de l'espace est visible et aucune saisie n'est demandée (capture 06).
- Correction proposée par l'expert : Dans src/main/main.ts, écouter powerMonitor 'lock-screen' et 'suspend' pour fermer l'espace (workspace.close) et effacer la clé en mémoire. Ajouter un réglage « Verrouiller après N minutes d'inactivité » (15 min par défaut), à partir de powerMonitor.getSystemIdleTime. Quand l'espace n'est pas mémorisé sur le poste, la croix ferme l'espace. Les rappels de 9 h utilisent déjà l'invitation sans nombre.
- Référentiel : ANSSI, hygiène informatique, mesure 13 (verrouillage automatique des sessions) ; RGPD art. 32 ; CNIL, guide de la sécurité, fiche 5 (sécuriser les postes)
