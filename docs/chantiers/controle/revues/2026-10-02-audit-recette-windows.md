# Audit préparatoire de la recette Windows — Project OS Desktop, tête `107c7ce`

Rédigé le 2026-10-02 par lecture seule du dépôt `/home/user/project-os-desktop` (branche `claude/cool-curie-c6snmd`,
tête `107c7ce` « STATUS : bornes CSV/XLSX intégrées (verify 2508/34, e2e 97/1) »). Aucun build, aucun test, aucun
lancement de l'application n'a été fait : **aucune ligne de ce document n'est un « résultat vérifié »**.

Repères utilisés dans tout le document :

| Repère | Sens |
|---|---|
| **[Constaté]** | lu dans le code, les e2e ou les documents à `107c7ce` ; la référence `fichier:ligne` est donnée |
| **[Hypothèse]** | déduit du code ou d'une connaissance générale de Windows/Office, non exécuté |
| **[Proposition]** | correction ou ajout proposé ; à décider par la coordination ou le propriétaire |
| **[Point ouvert]** | contradiction ou question à trancher |
| « non trouvé » | libellé absent du dépôt (texte de Windows ou d'Office, ou chaîne réellement absente) |

Les chemins `src/…` sont relatifs à la racine du dépôt. « Option A » = `docs/VERIFICATION_WINDOWS.md` lignes 14 à 216.

**Note de rédaction** : pendant l'audit, la copie de travail partagée est passée à `32639d5` (2026-10-02 13:26Z, moment C
MC31, commits d'une autre session). Toutes les références `fichier:ligne` ci-dessous ont été recalées sur `107c7ce`
(`git show 107c7ce:<fichier>`) pour les 20 fichiers modifiés depuis. Deux faits de `32639d5` comptent pour la recette :
deux migrations de plus (`sync.0007_received_entities`, `sync.0008_station_event_ranges` : 13 depuis `95d065a`, 27 depuis
0.6.0 si l'installateur est construit sur `32639d5` ou après) ; `PointMoveLeave.tsx`, `SyncPage.tsx` et
`sync-move-leave.spec.ts` ont changé (relire N7 sur la construction retenue). **Relever le commit de construction et
recompter les migrations juste avant de construire l'installateur de recette.**

---

## 0. Synthèse

- **Option A à corriger** : 9 étapes ou groupes d'étapes ne correspondent plus (P1–P3 comptées une fois, 1, 3, 16, 31,
  33, 34, 62, 65) et 5 passages de l'en-tête (version, apports, « ne contient pas encore », « 14 mises à jour »,
  fichiers et prérequis). Détail au §1.2 ; précisions non bloquantes au §1.4.
- **Mises à jour de structure** : **11 migrations** ajoutées depuis `95d065a` (0.7.0 du 2026-09-30) ; un espace 0.6.0
  en reçoit donc **25** (14 + 11), un espace 0.7.0 de `95d065a` en reçoit **11** (§1.3). La copie de travail a avancé
  pendant l'audit (`32639d5`, +2 migrations `sync.0007`, `sync.0008` : 27 et 13). Le numéro de version, lui, est resté
  `0.7.0` (`package.json:4`) : deux installateurs différents porteront le même nom (§5, point 1).
- **À ajouter** : 16 parcours nouveaux (N1 à N16, §2) et 9 contrôles Windows transverses (W-a à W-i, §2.17).
- **Deux PC obligatoires** : seulement pour N8 (point joint par le réseau en HTTPS, pare-feu) et pour l'étape 25
  existante. Tout le reste de UC-42 (héberger, rejoindre, synchroniser, conflit, déménagement, sortie) se teste sur
  **un seul PC avec deux profils isolés** (`PROJECT_OS_USER_DATA`, `PROJECT_OS_WORKSPACES_DIR`, `src/main/main.ts:20`
  et `:167`) et un point qui écoute sur `127.0.0.1` (`src/renderer/features/hosting/HostingPage.tsx:92`, `:146`).
- **Différence majeure Windows/Linux** : le coffre du poste (Electron `safeStorage`, DPAPI) est disponible sous
  Windows, y compris sous Playwright [Hypothèse : le commutateur `--password-store=basic` imposé par Playwright,
  `node_modules/playwright-core/lib/server/electron/loader.js:70`, ne concerne que Linux]. Les parcours que les e2e Linux
  arrêtent sur « coffre indisponible » (inscription après « Rejoindre », mot de passe de messagerie, clé de transcription)
  vont plus loin sous Windows ; **4 e2e risquent d'échouer pour cette raison ou pour un script `#!/bin/sh`** (§4.2).
- **Exige un humain** : oreille (enregistrement), icône du micro de Windows, absence de message de réparation dans
  Word/Excel/PowerPoint (l'automatisation ne donne qu'un indice), fenêtre native « remplacer ? », SmartScreen et invites
  du pare-feu, historique du presse-papiers (Win+V), ouverture dans Visio/Project/Outlook/Calendrier, jugement sur la
  lisibilité des refus.

---

## 1. Contrôle de l'option A, étape par étape

Méthode : chaque libellé entre « » de l'option A a été recherché dans `src/renderer`, `src/main`, `src/backend`,
`src/core` et `tests/e2e` (script de recherche sur 144 lignes de l'option A ; libellés composés vérifiés à la main), puis
le comportement attendu a été relu dans le code. Ne figurent ci-dessous que les écarts.

### 1.1 En-tête de l'option A (lignes 14 à 66)

| Ligne | Texte actuel | Constat à `107c7ce` | Correction proposée |
|---|---|---|---|
| 16–17 | « Version à vérifier : 0.7.0, construite … depuis le commit `95d065a` … 112,0 Mo, SHA-256 `3E01…DF61` » | [Constaté] la version reste `0.7.0` (`package.json:4`) ; l'installateur produit s'appellera encore `Project-OS-Setup-0.7.0.exe` (`electron-builder.yml`, `artifactName: Project-OS-Setup-${version}.${ext}` ; `scripts/split-installer.mjs` prend la version de `package.json`). Son contenu diffère (11 migrations, §1.3). Taille, empreinte et nombre de morceaux : inconnus (aucun build ici). | [Proposition] relever la version avant de construire (par exemple 0.8.0 ; décision de la coordination). À défaut : écrire le commit `107c7ce`, la taille et l'empreinte relevées après `npm run dist:win` et `node scripts/split-installer.mjs`, et prévenir que l'« À propos » ne distingue pas les deux 0.7.0. |
| 21–41 | « Par rapport à 0.6.0, elle ajoute : … » | Liste figée au 2026-09-30. | Ajouter « Depuis la 0.7.0 du 2026-09-30 » avec la liste du §2 (équipe et point de synchronisation, rejoindre, conflits, déménagement et sortie ; messagerie et CalDAV simulés ; formats R6 ; convertisseur LibreOffice, aperçus, `.rtf`, formats anciens, XML de projet, `.vsdx` ; rôles de projet ; coût dans les références ; exports avec remplacement confirmé). |
| 43–49 | « Ce qu'elle ne contient pas encore : … le travail sur un même espace depuis plusieurs PC (l'écran « Point de synchronisation » existe, mais rien ne permet de rejoindre un espace : c'est normal) ; … l'avertissement au moment des écritures d'une extension (R-36 : en cours) ; … l'aperçu fidèle des documents » | [Constaté] **faux sur trois points** : « Rejoindre une équipe » existe sur l'accueil (`src/renderer/features/team-setup/index.tsx:18`, `JoinWizard.tsx:56`) et dans « Mise en place de l'équipe » (`TeamSetupPage.tsx:26`) ; point sur ce poste (`HostingPage.tsx:106`), conflits (`sync/ConflictsSection.tsx:66`), déménagement et sortie (`sync/PointMoveLeave.tsx:83`, `:124`). Le compte rendu R-36 est intégré (`extensions/AppliedWrites.tsx:40`) mais invisible sous Windows (code non exécuté, §2.9). « Aperçu fidèle (PDF) » existe si LibreOffice est installé (`documents/ExportPdfAction.tsx:31`). Restent vrais : transcription locale absente (`src/core/providers/catalog.ts:220`, état `designed`), WebDAV/CalDAV non vérifiés sur un vrai serveur, signature absente. | Réécrire : « Ne contient pas encore : la synchronisation des fichiers (documents, pièces jointes, enregistrements : `team-setup/PromoteWizard.tsx:364`) et des réunions (`sync/SyncPage.tsx:313`) ; le partage des enregistrements (R-35) ; l'épinglage du certificat d'un point (`src/backend/modules/sync/index.ts:438`) ; la transcription locale ; un connecteur réseau ou un fournisseur vérifié sur un vrai serveur ; l'exécution des extensions à code sous Windows (refus explicite) ; la signature. » |
| 51–59 | « 0.7.0 fait évoluer la structure des données (14 mises à jour) … Un espace mis à jour — ou créé — par 0.7.0 ne s'ouvre plus avec 0.6.0 » | [Constaté] 25 mises à jour depuis un espace 0.6.0, 11 depuis un espace 0.7.0 de `95d065a` (§1.3). Un espace mis à jour par la nouvelle construction sera aussi refusé par la 0.7.0 du 2026-09-30, avec le message « Cet espace a été créé ou modifié par une version plus récente du logiciel. Mettez le logiciel à jour pour l’ouvrir. » (`src/backend/db/migrations.ts:41`, `:58`). | Remplacer 14 par 25 (0.6.0) / 11 (0.7.0 du 2026-09-30) ; étendre l'avertissement et la section 0 aux espaces créés avec la 0.7.0 du 2026-09-30 ; déclarer périmés les installateurs `3E01…DF61` (95d065a) et `EE76…4FB8` (09cba6d). |
| 62–66 | « les morceaux `.part1` à `.part4` … Il vous faut Microsoft Word et Excel (PowerPoint facultatif), un micro … et Microsoft Edge » | Nombre de morceaux inconnu (l'installateur contient désormais `dist/point/` : `scripts/build.mjs:25-26`). | « les morceaux `.part1` à `.partN` » ; ajouter les prérequis facultatifs : LibreOffice (convertisseur, §2.12), Visio ou LibreOffice Draw (`.vsdx`), MS Project (MPX, XML), Outlook (vCard, ICS), un second PC (N8) ; et rappeler que le poste du propriétaire refuse les applications non signées (`docs/coordination/REGISTRE_DECISIONS.md:349-352`). |

### 1.2 Étapes qui ne correspondent plus

| Étape | Texte actuel de la recette | Texte ou comportement réel (référence) | Correction proposée | Nature |
|---|---|---|---|---|
| **Section 0 (P1–P3)** | Titre « Avant d'installer 0.7.0 (seulement si vous avez un espace créé avec 0.6.0) » | [Constaté] un espace créé par la 0.7.0 du 2026-09-30 (`95d065a`) reçoit lui aussi 11 mises à jour à sa première ouverture et devient illisible pour cette 0.7.0 (`src/backend/db/migrations.ts:36-45`). Au démarrage, l'application rouvre le dernier espace (`src/main/main.ts:198-201`). Libellés de P1–P3 inchangés (`features/backup/BackupPage.tsx:124`, `:49`, `:93` ; `shell/WorkspaceLayout.tsx:122` ; `main.ts:167` → `Documents\Project OS`). | « Avant d'installer (si vous avez un espace créé avec 0.6.0 **ou avec la 0.7.0 du 2026-09-30**) » ; P1 à faire avec la version installée, quelle qu'elle soit. | fond |
| **1** | « [« Installateur reconstitué et vérifié », empreinte affichée] » | [Constaté] le script écrit sans accents : `Installateur reconstitue et verifie : <fichier>` puis `Empreinte SHA-256 : <empreinte>` et `Vous pouvez maintenant lancer <fichier>.` (`scripts/split-installer.mjs:46-48`) ; en cas d'écart : `Empreinte inattendue : fichier supprime. …` (`:62`). Déjà vrai à `95d065a` (même texte, ligne 48 à l'époque ; seule la sélection du fichier source a changé, `:11-16`). | « [« Installateur reconstitue et verifie : Project-OS-Setup-<version>.exe » (sans accents), puis « Empreinte SHA-256 : … »] » | libellé |
| **3** | « menu « Aide » → « À propos de Project OS » » → « « Project OS 0.7.0 » » ; écran « Créer un espace de travail » | [Constaté] libellés exacts (`main.ts:76`, `:79`, `:84` ; `shell/Welcome.tsx:128`). Mais (a) « 0.7.0 » ne prouve plus quelle construction est installée (`package.json:4`) ; (b) l'accueil montre en plus « Autres façons de commencer » (`shell/welcome-actions.tsx:13`) avec « Rejoindre une équipe depuis ce poste » (`JoinWizard.tsx:56`) ; (c) le pied de l'accueil dit « Project OS 0.7.0 · fonctionne hors ligne · nom de produit provisoire » (`Welcome.tsx:214`). | Attendu : « « Project OS <version relevée> » ; l'accueil propose aussi « Rejoindre une équipe depuis ce poste » : ne pas l'utiliser ici (parcours N1) ». Si la version n'est pas relevée, contrôler l'empreinte de l'installateur à l'étape 1. | fond |
| **16** | « Modèle ajouté « Sans association », origine « Bibliothèque générique (generique.note v1) » » | [Constaté] « Sans association » n'existe pas. Notification : « Modèle ajouté à l’espace : Note (modèle générique) (copie modifiable, sans association) » (`features/documents/TemplatesPage.tsx:201`) ; liste : « Sans rattachement · Bibliothèque générique » (`TemplatesPage.tsx:325`, `:18`) ; fiche : « Sans rattachement » et badge « Bibliothèque générique (generique.note v1) » (`TemplateView.tsx:427-428`). Déjà vrai à `95d065a` (`TemplateView.tsx:427` identique). | « [Notification « Modèle ajouté à l’espace : Note (modèle générique) (copie modifiable, sans association) » ; dans la fiche : « Sans rattachement » et « Bibliothèque générique (generique.note v1) »] » | libellé |
| **31** | « … « Mise à jour de l’espace… » avec « 14 évolutions de la structure des données » … » | [Constaté] `${pending.length} évolutions de la structure des données` (`src/backend/workspace/manager.ts:201`) ; 25 migrations en attente pour un espace 0.6.0 (§1.3). Autres libellés inchangés (`shell/OpeningOverlay.tsx:22`, `:32`, `:52`, `:55` ; `src/backend/modules/backup/index.ts:30`). | « « 25 évolutions de la structure des données » (11 pour un espace créé par la 0.7.0 du 2026-09-30) » | fond (nombre) |
| **33** | « « Version du logiciel » = « 0.7.0 » ; « Mises à jour prévues » = les 14 identifiants, de `core.0007_proposal_kinds` à `packs.0001_versions` » | [Constaté] colonnes inchangées (`BackupPage.tsx:164-165`, `:176-177`) ; liste = migrations en attente dans l'ordre des modules (`src/backend/modules/registry.ts:25-44`). | « « Version du logiciel » = version de l'installateur ; « Mises à jour prévues » = **25 identifiants**, de `core.0007_proposal_kinds` à `hosting.0001_point_du_poste` (pour un espace 0.7.0 du 2026-09-30 : 11, de `core.0009_project_roles` à `hosting.0001_point_du_poste`) » | fond (nombre) |
| **34** | « « Compatible : 14 mise(s) à jour de structure seront appliquées à l’ouverture. » » | [Constaté] `Compatible : ${compat.pending.length} mise(s) à jour de structure seront appliquées à l’ouverture.` (`src/backend/modules/backup/archive.ts:530`). | « « Compatible : 25 mise(s) à jour de structure seront appliquées à l’ouverture. » » (11 pour un espace 0.7.0 du 2026-09-30) | fond (nombre) |
| **62** | « Windows demande s'il faut le remplacer → « Oui » » → « Project OS refuse : « Un fichier porte déjà ce nom à cet emplacement : choisissez un autre nom. » … (écart EC-51 : à signaler tel quel) » | [Constaté] **comportement changé** (décision R-41, lot R3) : l'export passe par `shell.chooseSaveTarget` (`documents/ExportViewAction.tsx:32`) ; sous Windows, un nom existant accepté par la fenêtre du système rend `replaceConfirmed: true` (`src/main/shell-handlers.ts:43-44`) ; le service remplace le fichier de façon atomique (`src/backend/util/export-target.ts:97-104`, `:138-155`). Message : « Vue exportée : 1 ligne(s), 6 colonne(s) ; fichier existant remplacé — <chemin> » (`ExportViewAction.tsx:37`). Le message de l'ancienne étape ne subsiste que pour les extensions (`src/backend/modules/extensions/service.ts:1992`). | Action inchangée. Attendu : « [« Vue exportée : 1 ligne(s), 6 colonne(s) ; fichier existant remplacé — <chemin> » ; le fichier contient le nouvel export] ». Ajouter 62 b (fichier ouvert dans Excel) et 62 c (fichier en lecture seule) : parcours N13. Retirer la mention de l'écart EC-51. | fond |
| **65** | « « Point de synchronisation de l’équipe » ; « Espace individuel : rien n’est activé … » — normal : le travail à plusieurs postes n'est pas utilisable dans 0.7.0 » | [Constaté] libellés exacts (`sync/SyncPage.tsx:71` ; `src/backend/modules/sync/service.ts:264`), plus une ligne « État : testé sur serveur simulé : entités du noyau et droits de l’équipe (C3) ; conflits, créations concurrentes et fichiers non synchronisés (C4, C5) » (`SyncPage.tsx:83` + `sync/service.ts:278`). **La conclusion est fausse** : le travail à plusieurs postes est utilisable en espace d'équipe (N1 à N8), avec les limites de `SyncPage.tsx:310-315` et `PromoteWizard.tsx:364`. | Attendu : « [titre ; « Espace individuel : rien n’est activé (aucun point de synchronisation ; passage en équipe dans « Membres et rôles »). » — normal pour un espace individuel ; le travail à plusieurs postes se vérifie aux parcours N1 à N8] ». | fond |

### 1.3 Décompte des « mises à jour de la structure » (migrations)

[Constaté] Méthode : identifiants `id: '<module>.<NNNN>_…'` relevés dans les sources non-test à `4ca40ef` (0.6.0, 16
migrations), `95d065a` (0.7.0, 30) et `107c7ce` (41) ; toutes celles de `107c7ce` sont branchées dans les listes des
modules (par exemple `src/backend/modules/recordings/migrations.ts:133`, `:169` dans `recordingsMigrations`, utilisée
par `recordings/index.ts:46`). Les migrations en attente sont présentées dans l'ordre de `BACKEND_MODULES`
(`src/backend/modules/registry.ts:25-44`, via `src/backend/db/migrations.ts:46`).

| Ordre | 11 migrations ajoutées depuis `95d065a` |
|---|---|
| 1 | `core.0009_project_roles` |
| 2 | `extensions.0005_station_grants` |
| 3 | `extensions.0006_station_data` |
| 4 | `connectors.0003_messagerie` |
| 5 | `sync.0004_origin_at` |
| 6 | `sync.0005_conflicts` |
| 7 | `sync.0006_conflict_memory` |
| 8 | `recordings.0003_author_account` |
| 9 | `recordings.0004_excerpts` |
| 10 | `packs.0002_source` |
| 11 | `hosting.0001_point_du_poste` |

- Espace 0.6.0 → 14 (liste de l'option A, de `core.0007_proposal_kinds` à `packs.0001_versions`) + 11 = **25**, de
  `core.0007_proposal_kinds` à `hosting.0001_point_du_poste`.
- Espace 0.7.0 de `95d065a` → **11**, de `core.0009_project_roles` à `hosting.0001_point_du_poste`.
- [Point ouvert à `107c7ce`, levé à `32639d5`] `recordings.0003_author_account` et `recordings.0004_excerpts` ne figurent
  pas dans la liste `INTEGRATED` de `tests/unit/migrations-frozen.test.ts` (lignes 71-110) à `107c7ce` ; elles y sont
  ajoutées à `32639d5`, avec `sync.0007_received_entities` et `sync.0008_station_event_ranges` (nouvelles).
- [Constaté] À `32639d5` (après `107c7ce`) : 2 migrations de plus, à la suite de `sync.0006_conflict_memory` dans le module
  `sync` → **13** depuis `95d065a` et **27** depuis 0.6.0, la dernière restant `hosting.0001_point_du_poste`.

### 1.4 Précisions non bloquantes

| Étape | Précision |
|---|---|
| 2 | [Hypothèse] `electron-builder.yml` : `oneClick: false`, `perMachine: false` → l'installateur assisté affiche une page de mode d'installation ; libellés du gabarit (non du produit) : « Juste pour moi » / « Pour tous ceux qui utilisent cet ordinateur (tous les utilisateurs) » (`node_modules/app-builder-lib/templates/nsis/assistedMessages.yml`, clés `onlyForMe`, `forAll`). Choisir « Juste pour moi » pour rester sans droits administrateur. Dossier attendu `%LOCALAPPDATA%\Programs\Project OS\` (déduit de `node_modules/app-builder-lib/out/targets/targetUtil.js:41` et `templates/nsis/multiUser.nsh:30`) ; `scripts/windows/verifier-windows.ps1:93` le cherche récursivement. |
| 4 | Si « Recette 0.7 » existe déjà (recette précédente), le dossier proposé devient « Recette 0.7 (2) » (`src/backend/app/backend-app.ts:449-453`). Proposer un nom neuf, par exemple « Recette 107c7ce ». |
| 5 | Méthode simple actuelle : **v1.3.0** (`src/core/methods/builtin/simple.ts:17`) ; 1.4.0 et 1.5.0 réservées, jamais livrées (`simple.ts:11-14`). Badge `ctx.method.name · v{version}` (`features/projects/ProjectPage.tsx:143`). Inchangé. |
| 13–15, 53 | Chaque version de document porte désormais aussi « Aperçu du texte », « Aperçu fidèle (PDF) », « Exporter en PDF… » (`documents/DocumentView.tsx:342-344`) : sans effet sur ces étapes. |
| 19–20 | [Hypothèse] l'application « Calendrier » de Windows peut être absente des versions récentes : prévoir Outlook. |
| 26–30 | Libellés inchangés (`providers/ProviderDialog.tsx:129`, `:136`, `:230`, `:237`, `:243-251`, `:266`, `:281` ; `ProvidersPage.tsx:110`, `:136`, `:138`, `:150`, `:162`). Sous Windows, le cadre « Clé du fournisseur » doit afficher le champ « Nouvelle clé » (DPAPI) : c'est la seule preuve du coffre réel, aucun e2e n'enregistre de clé (`docs/chantiers/M-fournisseurs.md:244`). |
| 36 | À l'ouverture de la copie : « Mise à jour de l’espace » avec 25 évolutions. |
| 43, 46 | Le fichier sur disque s'appelle `<identifiant>-capture-<date>.webm` (`src/backend/modules/recordings/service.ts:680`), la fiche affiche `capture-<date>.webm` (`:804`). |
| 63 | Nouveau bloc en tête de l'écran : « Convertisseur facultatif (export PDF, formats binaires anciens) » (`documents/FormatsPage.tsx:53`, `ExportPdfAction.tsx:47`) : noter son état (« disponible », « incomplet », « aucun », `ExportPdfAction.tsx:66`). |
| 66 | Paragraphe modifié : « Le moteur local n’est pas encore disponible : une évaluation des candidats est en cours (licence, taille, vitesse, qualité en français, poste Windows courant) ; aucun n’est choisi à ce jour. » (`providers/ProvidersPage.tsx:223-225`). Attendu inchangé ; la raison affichée à la place du bouton est « « Transcription locale (moteur à choisir) » est seulement conçu : aucun test automatisé ne l’exerce encore, il ne peut pas être activé. » (`src/core/providers/status.ts:40`). |
| Option B | Hors option A : les nombres « 76 e2e » datent de `09cba6d` ; à `107c7ce`, 69 fichiers e2e, 98 tests (97 réussis + 1 ignoré sous Linux d'après le message de `107c7ce`). 17 fichiers e2e n'ont jamais tourné sous Windows (§4.2). |

### 1.5 Étapes contrôlées et conformes (références principales)

Libellés retrouvés tels quels ou composés à l'identique (référence de la chaîne principale) :

| Étapes | Références |
|---|---|
| 4–7 | `WorkspaceLayout.tsx:60`, `ProjectsPage.tsx:26`, `NewProjectWizard.tsx:91`, `:98`, `:141`, `ProjectPage.tsx:152` |
| 8–15 | `studio/StudioPage.tsx:208`, `documents/TemplatesPage.tsx:109`, `:161`, `:298`, `documents/common.ts:27`, `:31`, `TemplateView.tsx:203`, `:226`, `:431`, `:580`, `src/core/documents/sources.ts:59`, `:61`, `DocumentsTab.tsx:83`, `:94`, `GenerateDialog.tsx:47`, `DocumentView.tsx:223`, `:336`, `src/core/documents/wordml.ts:50` |
| 17–18 | `TemplateView.tsx:371`, `sources.ts:39-43`, exemple `docs/exemples/exemple-methode-documentaire.json` (type « Document » : champs Rédacteur, Échéance, Description) |
| 19–23 | `connectors/ConnectorsPage.tsx:69`, `:139`, `ConnectionForm.tsx:205`, `:208`, `:231`, `:233`, `:302`, `:403`, `connectors/labels.ts:13`, `SyncPanel.tsx:94`, `:122`, `:128`, `:194` |
| 24–25 | `shell/NetworkShareNotice.tsx:13`, `shell/LockTakeOver.tsx:30`, `:46`, `projects/action-labels.ts:41` |
| 29 | `main.ts:171` (`%APPDATA%\Project OS\secrets.json`) |
| 31–37 | `Welcome.tsx:166`, `OpeningOverlay.tsx:22-55`, `BackupPage.tsx:151`, `:181`, `:184`, `RestoreBackupDialog.tsx:97`, `:103`, `:112`, `:181`, `:193`, `:199`, `action-labels.ts:39`, `backup/index.ts:44` |
| 38–49 | `meetings/MeetingsTab.tsx:50`, `:130`, `recordings/MeetingRecordingPanel.tsx:117`, `:182`, `:189`, `:196`, `:204`, `:208`, `:212`, `:215`, `:222`, `:242`, `:247`, `:251`, `RecordingsPage.tsx:57-66`, `:82-84`, `:313`, `:320`, `:393`, `:420-437`, `:472-477`, `src/core/recordings/retention.ts:36` |
| 50–61 | `GenerateDialog.tsx:64`, `ExportViewAction.tsx:16-18`, `:45`, `:57`, `:66` |
| 63–64, 66–67 | `FormatsPage.tsx:60`, `src/core/formats/types.ts:56`, `src/core/formats/matrix.ts:80`, `access/MembersPage.tsx:120`, `src/backend/modules/access/service.ts:56`, `ProvidersPage.tsx:222`, `catalog.ts:220`, `packs/LibraryPage.tsx:436`, `:440`, `:442` |

### 1.6 Textes du produit contradictoires relevés pendant le contrôle

| Référence | Texte | Problème | Statut |
|---|---|---|---|
| `src/renderer/features/sync/SyncPage.tsx:310-315` | « … rejoindre un espace et émettre ou révoquer un jeton ne se font que par l’API et les tests ; … » | Faux : `JoinWizard.tsx`, `PromoteWizard.tsx:301`, `:304`. Un recetteur lira une limite qui n'existe plus. | [Point ouvert] responsable K |
| `src/backend/modules/sync/service.ts:278` | « testé sur serveur simulé : … ; conflits, créations concurrentes et fichiers non synchronisés (C4, C5) » | C4 (conflits) est intégré (`ConflictsSection.tsx`) ; seul C5 (fichiers) reste. | [Point ouvert] K |
| `src/renderer/features/hosting/HostingPage.tsx:36-37` | « Il sert au premier administrateur pour émettre les jetons des comptes (section « Point de synchronisation de l’équipe »). » | L'émission se fait dans « Mise en place de l’équipe », étape 4 (`PromoteWizard.tsx:269-301`), pas dans la section citée. | [Point ouvert] O |
| `docs/STATUS.md`, ligne UC-42 | « C5 et C7 (d)(e) : écrans intégrés (MC30) » | Aucun écran C5 trouvé dans `src/renderer` (seuls C7 (d)(e) : `PointMoveLeave.tsx`) ; aucune méthode `sync.*` de fichiers appelée par l'interface ; C5 est côté protocole (`src/backend/sync-server/contents.ts:1-5`). | [Point ouvert] coordination |
| `docs/exploitation/POINT_SYNCHRONISATION.md:144-146` | « c'est l'épinglage de l'empreinte par le poste … qui l'authentifie » | L'épinglage est refusé : « Épinglage du certificat du point pas encore disponible dans cette version… » (`src/backend/modules/sync/index.ts:438`). Conséquence pour N8. | [Point ouvert] K, O |
| `docs/guide/13-comptes-equipe.md` | — | Le guide (à `6e3e7a9`) ne décrit ni « Point déménagé à une nouvelle adresse » ni « Sortie de ce poste de l’équipe » (ajoutés par `b9c6a23`), ni les citations d'enregistrement (`1f4a4f0`). | [Proposition] S |

---

## 2. Ce que la recette Windows doit ajouter depuis 0.7.0 (`95d065a`)

Source de la liste : `git log --oneline 95d065a..107c7ce -- src/renderer` (76 commits), diff des 62 fichiers de
`src/renderer`, `src/main`, `src/preload`, chapitres du guide et fiches de chantiers (O, P, L, M, N). Chaque parcours
donne : accès exact, données, résultat attendu (texte réel), différence Windows, et moyen de vérification.

### 2.0 Préparer le poste : profils isolés et lancement

[Constaté] `src/main/main.ts:20` : `PROJECT_OS_USER_DATA` remplace le dossier des réglages (coffre `secrets.json`,
espaces récents, état initial du point) ; `main.ts:167` : `PROJECT_OS_WORKSPACES_DIR` remplace le dossier proposé
pour les nouveaux espaces (défaut `Documents\Project OS`). `main.ts:20` est exécuté avant
`app.requestSingleInstanceLock()` (`main.ts:126`).

[Hypothèse] Le verrou d'instance unique d'Electron est propre au dossier des réglages : deux profils distincts peuvent
tourner en même temps. Prouvé sous Linux par les parcours Q à deux instances (`tests/qualite/equipe-deux-instances.spec.ts`,
`launchAvecCoffre` de `tests/qualite/aides.ts:77-111`) ; **non vérifié sous Windows**.

PowerShell (Windows PowerShell 5.1 ou PowerShell 7) :

```powershell
$exe = (Get-ChildItem "$env:LOCALAPPDATA\Programs" -Recurse -Filter 'Project OS.exe' -ErrorAction SilentlyContinue |
        Select-Object -First 1).FullName
function Start-ProfilProjectOS([string]$racine) {
  New-Item -ItemType Directory -Force "$racine\userData", "$racine\espaces" | Out-Null
  $env:PROJECT_OS_USER_DATA = "$racine\userData"
  $env:PROJECT_OS_WORKSPACES_DIR = "$racine\espaces"
  Start-Process -FilePath $exe            # l'environnement de la session est hérité
}
Start-ProfilProjectOS 'C:\Recette\A'
Start-ProfilProjectOS 'C:\Recette\B'
Remove-Item Env:PROJECT_OS_USER_DATA, Env:PROJECT_OS_WORKSPACES_DIR
```

Limites de la simulation à un PC : même nom de poste pour A et B (`os.hostname`) ; même session Windows, donc même clé
DPAPI, mais un `secrets.json` par profil ; pas de réseau réel ni d'horloges différentes ; pare-feu non sollicité
(boucle locale). Nettoyage : fermer A et B, supprimer `C:\Recette`.

---

### 2.1 N1 — Accueil : « Rejoindre une équipe » (refus expliqués) — UC-42 (C7 c), guide chap. 1 et 13

| | |
|---|---|
| Accès | Profil neuf (B), aucun espace : accueil → cadre « Autres façons de commencer » (`shell/welcome-actions.tsx:13`) → « Rejoindre une équipe depuis ce poste » (`team-setup/JoinWizard.tsx:56`) |
| Champs | « Adresse du point à rejoindre » (`JoinWizard.tsx:72`), « Profil d’hébergement du point à rejoindre » (`:75` ; valeur par défaut « Serveur du réseau local de l’équipe », `sync/service.ts:71`), « Jeton de votre compte » (`:84`), « Dossier où placer l’espace rejoint » (`:87`) + « Choisir… » (propose `<dossier>\Espace d’équipe`, `:30`), bouton « Rejoindre l’équipe » (`:94`) |
| a. Tout vide | Alerte « Paramètres refusés » : « Jeton : au moins 24 caractères, tel qu’il a été remis. » et « Dossier où placer l’espace rejoint : obligatoire. » (`team-setup/validation.ts:13-15`, `:30` ; e2e `team-setup.spec.ts:243-245`) |
| b. Adresse `http://serveur.exemple` + jeton de 24 caractères + dossier vide | « HTTPS exigé hors de ce poste : le jeton ne part jamais en clair (http seulement vers localhost, 127.x.x.x ou [::1]). » (`src/backend/modules/sync/service.ts:98`, appelé par `sync/index.ts:211`) |
| c. Adresse `http://127.0.0.1:9` (aucun point) | « Point injoignable : … » (`sync/service.ts:1684`, `sync/index.ts:217`) |
| d. Dossier non vide | « Le dossier choisi pour l’espace rejoint existe déjà et n’est pas vide : choisissez un dossier nouveau ou vide. » (`sync/index.ts:225`) |
| e. Jeton révoqué (après N4) | « Le point refuse de fournir son état (HTTP …). » (`sync/index.ts:219` ; e2e `team-setup.spec.ts:275`) |
| Windows ≠ Linux | Chemins `C:\…` accentués et avec apostrophe typographique (« Espace d’équipe ») ; avec un jeton valide, le coffre DPAPI permet l'inscription complète (voir N5), alors que l'e2e Linux s'arrête sur un refus faute de coffre. |
| Vérification | e2e `team-setup.spec.ts` (refus a, d, e) ; humain pour b et c. |

### 2.2 N2 — Passage en équipe, comptes, rôles, attributions, refus (UC-36) — guide chap. 13

Dans un espace neuf « Recette équipe » avec un projet « Essai » (ne pas le faire dans « Recette 0.7 », étape 64).

| Pas | Action | Attendu (texte réel) |
|---|---|---|
| 1 | Menu « Membres et rôles » (`access/index.tsx:11`) | « Mode individuel » (`MembersPage.tsx:120`) et la note « Contrôle local : il guide chaque membre et trace les refus, mais il ne protège pas contre une personne qui accède directement aux fichiers de l’espace. … » (`src/backend/modules/access/service.ts:56`) |
| 2 | « Passer en espace d’équipe… » (`MembersPage.tsx:126`) → fenêtre « Passer en espace d’équipe » (`:45`) → « Passer en équipe » (`:57`) | Titre « Espace d’équipe » (`:131`) ; compte courant = votre nom (par défaut le nom de profil, `:72`) ; barre latérale « Compte : <nom> » et « Changer de compte » (`WorkspaceLayout.tsx:105`, `:110`) ; onglets « Mes permissions », « Comptes », « Rôles », « Attributions », « Aperçu des permissions » (`MembersPage.tsx:503-509`) |
| 3 | « Comptes » → « Nouveau compte » = « Bob » → « Créer le compte » (`:194`, `:198`) | Bob dans le tableau « Comptes » |
| 4 | « Rôles » → « Nouveau rôle… » (`:275`) → « Nom du rôle » = « Lecteur contributeur », « Partir de » = « Observateur — … » (`RoleEditor.tsx:64-72` ; préréglages `src/core/access/presets.ts:14-57`) → « Créer le rôle » (`RoleEditor.tsx:58`) → « Capacité » = « Créer un objet » (`:156`) → « Ajouter la permission » (`:248`) → « Enregistrer le rôle » (`:281`) | Rôle listé avec « « Créer un objet » (items.create) » (e2e `access.spec.ts:57`, `:61`) |
| 5 | « Attributions » → « Compte » Bob, « Rôle » Lecteur contributeur, « Portée » « Projet « Essai » » (`MembersPage.tsx:352-380`) → « Attribuer » (`:387`) | Ligne « … le projet « Essai » » (e2e `access.spec.ts:69`) |
| 6 | « Choisir mon compte » = Bob → « Utiliser ce compte » (`:138`, `:159`) | Notification « Compte courant : Bob » (`:154`) ; onglets d'administration masqués |
| 7 | Projet « Essai » → « + Action » → Créer ; puis « Nouveau projet » | Action créée ; création du projet refusée : « Opération refusée : le compte « Bob » n’a pas la permission « Créer un projet » (projects.create) sur … — … Demandez-la à une personne qui gère les droits de l’espace. » (`src/core/access/decision.ts:254` ; e2e `access.spec.ts:96`) |
| 8 | Revenir à votre compte → « Aperçu des permissions » | Tableau « Permissions effectives » (`access/PermissionsTable.tsx:73`), dépliant « Règles et limites du contrôle des droits » (`:52`) ; journal : « Refus d’accès · Refus : « Créer un projet » (projects.create) » (e2e `access.spec.ts:128`) |
| 9 | « Quitter ce compte » (`MembersPage.tsx:163`) | Barre latérale « Aucun compte choisi sur ce poste : les opérations sont refusées. » (`WorkspaceLayout.tsx:107`) et liste des projets vide (`WorkspaceLayout.tsx:70-71`, MC26) |
| 10 | Fermer, relancer | Compte courant conservé sur ce poste (e2e `access.spec.ts:119`) |
| 11 | « Revenir au mode individuel… » (`MembersPage.tsx:168`) → « Motif » obligatoire (`:98`) → « Revenir au mode individuel » | « Mode individuel » ; comptes, rôles, historique conservés (`:97`) |

Windows ≠ Linux : nom proposé = nom du compte Windows (`main.ts:40-46`) ; contrôle local sans authentification (un
autre utilisateur Windows qui ouvre le même dossier choisit librement son compte) : à constater, sans le contourner.
Vérification : e2e `access.spec.ts`, `access-consequences.spec.ts`, `barre-laterale-compte.spec.ts` sur l'application
installée ; humain pour la lisibilité des refus.

### 2.3 N3 — Point de synchronisation sur ce poste (UC-42, lot C6, chantier O) — guide chap. 13

Prérequis : espace d'équipe (sinon « Passez d’abord l’espace en équipe : le point sert un espace d’équipe. »,
`src/backend/modules/hosting/service.ts:207`).

| Pas | Action | Attendu |
|---|---|---|
| 1 | Menu « Point sur ce poste » (`hosting/index.tsx:11`) | Titre « Point de synchronisation sur ce poste » (`HostingPage.tsx:106`) ; « État du point : aucun point sur ce poste » (`hosting/service.ts:56`) suivi de « (testé (tests automatisés du dépôt) ; Windows et installation chez un exploitant : non vérifiés) » (`src/core/providers/status.ts:23` + `hosting/service.ts:163`) |
| 2 | « Dossier du point » = `C:\Recette\Point d’essai` (hors de l'espace), « Joignable depuis » = « ce poste seulement (essais) » (`HostingPage.tsx:146`), « Port » vide → « Créer et démarrer le point » (`:164`) | Cadre « Jeton d’amorçage du point » affiché une seule fois (`:34-37`) ; noter le jeton ; « J’ai noté le jeton » (`:45`) ; cadre « Point de ce poste » (`:170`) : « Adresse à configurer sur les postes » = `http://127.0.0.1:<port>`, « Chiffrement » = « aucun (ce poste seulement) » (`:177`), « Jeton d’amorçage » = **« dans le coffre de ce poste »** (`:23`) ; état « en marche » (`hosting/service.ts:59`) |
| 3 | « Arrêter le point » (`:201`) ; « Archive à créer » = `C:\Recette\point.zip` → « Sauvegarder » (`:249`) | État « arrêté » ; notification « Dossier du point sauvegardé (N fichiers). » (`:246`) |
| 4 | Fermer l'application, Gestionnaire des tâches | Aucun processus « Project OS » restant ; fichier `point-admin.lock` retiré du dossier du point en quelques secondes (e2e `hosting.spec.ts:77-81` ; fiche O, `docs/chantiers/O-hebergement.md` « À regarder en recette Windows », point 4) |
| 5 | Relancer, « Point sur ce poste » → « Démarrer le point » (`:206`) | État « arrêté » au retour (aucun démarrage automatique), puis « en marche » à la **même adresse**, sans « Renouveler le jeton d’amorçage » (jeton relu dans le coffre DPAPI) |
| 6 | Gestionnaire des tâches : terminer le processus « Project OS » du point [Hypothèse : processus enfant `Project OS.exe` lancé avec `ELECTRON_RUN_AS_NODE=1`, `src/backend/point-admin/process.ts:79-81`] | « arrêté sur une erreur » (`hosting/service.ts:60`) avec un bandeau d'erreur (`HostingPage.tsx:121-124`) ; redémarrage possible |
| 7 | « Restaurer un dossier de point » : archive du pas 3 vers un dossier vide → « Restaurer » (`:270`) | « Dossier du point restauré (N fichiers). » (`:267`) |
| 8 | Explorateur : `C:\Recette\A\userData\hosting\` (ou `%APPDATA%\Project OS\hosting\`) | `etat-initial-<point>.posbackup` (`hosting/service.ts:277`) : noter sa taille ; il contient les données propres au poste (`docs/exploitation/POINT_SYNCHRONISATION.md` §2) ; « Oublier ce point » le retire |

Windows ≠ Linux : lancement d'un processus enfant par l'exécutable empaqueté, variables d'environnement minimales
« non vérifié sous Windows » (`process.ts:72-73`) ; arrêt propre « sous Windows, arrêt propre non vérifié »
(`POINT_SYNCHRONISATION.md` §9) ; antivirus ; profil itinérant (`%APPDATA%`, fiche O point 9) ; chemins avec espaces,
accents et casse (fiche O point 6) ; [Hypothèse] aucune invite du pare-feu sur `127.0.0.1`. Vérification : e2e
`hosting.spec.ts` sur l'application installée ; humain pour le Gestionnaire des tâches et l'antivirus.

### 2.4 N4 — Assistant « Mise en place de l’équipe » : jetons, presse-papiers, révocation, inscription (UC-42, C7 a–c, chantier P)

Accès : menu « Mise en place de l’équipe » (`team-setup/index.tsx:15`) → onglet « Faire de cet espace un espace
d’équipe » (`TeamSetupPage.tsx:25`). Régions « Étape n : … » (`PromoteWizard.tsx:39`).

| Étape | Action | Attendu |
|---|---|---|
| 1 | « Sauvegarder l’espace maintenant… » (`PromoteWizard.tsx:202`) ; nom proposé `<espace>-avant-equipe-<date>.posbackup` (`:60-64`) | « Sauvegarde créée et vérifiée : <chemin> » (`:198`) ; ou « Continuer sans sauvegarde » (`:206`) |
| 2 | « Ouvrir « Membres et rôles » » (`:223`) | Renvoi vers N2 |
| 3 | « Adresse du point » = adresse de N3, « Profil d’hébergement du point » = « Sur un poste de l’équipe » (`sync/service.ts:62`) → « Enregistrer l’adresse du point » (`:262`) | « Adresse enregistrée : <url> (…) » (`:264`) |
| 4 | « Jeton d’amorçage du point » (`:278`) → « Émettre le jeton… » (`:301`) sur chaque compte | Fenêtre « Jeton du compte <nom> » (`:397`) : « Ce jeton n’est affiché qu’une seule fois … » (`:406`) |
| 4 b | « Copier le jeton » (`:415`) | « Jeton copié : il sera effacé du presse-papiers dans 60 s, à la fermeture de cette fenêtre ou de l’application, s’il s’y trouve encore. » (`:420` ; 60 s : `src/main/secret-clipboard.ts:28`) |
| 4 c | « J’ai remis le jeton » (`:401`) | « Le jeton copié a été effacé du presse-papiers. » ou « Le presse-papiers ne contenait plus le jeton copié : rien n’a été effacé. » (`team-setup/copy-messages.ts:12`) |
| 4 d | **Humain** : Win+V (historique du presse-papiers) après 4 c ; puis copier un autre texte et refaire 4 b–4 c | Constater si l'historique de Windows garde le jeton (l'écran le prévient : `:426-427`) ; un texte copié ensuite n'est jamais effacé (`secret-clipboard.ts:5-6`) |
| 4 e | « Révoquer… » (`:304`) → « Révoquer le jeton » (`:377`) | « Jeton de <nom> révoqué : le point refuse désormais ce jeton. … » (`:316`) ; N1 e avec ce jeton |
| 5 | « Jeton du compte de ce poste » (`:334`) = jeton de votre compte → « Enregistrer le jeton sur ce poste » (`:346`) → « Inscrire ce poste au point » (`:349`) | **Champ actif sous Windows** (désactivé avec « Coffre du poste indisponible … » sous Linux de test, `:338`) ; « Jeton : jeton enregistré sur ce poste. Inscription : poste inscrit. » (`:23`, `:34`, `:330`) |
| 6 | Lire la note | « Limite de cette version : les entités du noyau et les droits de l’équipe sont synchronisés ; les fichiers (documents, pièces jointes, enregistrements) ne le sont pas encore. … » (`:364`) |
| 7 | Fermer l'application juste après 4 b (sans 4 c) | [Hypothèse] le jeton est effacé à la fermeture (attente de 2 s au plus, `secret-clipboard.ts:97`) ; `STATUS.md` UC-42 : « sous Windows, un effacement non terminé en 2 s laisserait le secret, à observer en recette » |

Windows ≠ Linux : c'est la « recette Windows (coffre disponible) » demandée par la fiche P (`docs/chantiers/P-equipe.md:282`,
`:359`) ; presse-papiers Windows (historique, synchronisation entre appareils). Vérification : e2e `team-setup.spec.ts`
(risque d'échec, §4.2) ; humain pour 4 d et 7.

### 2.5 N5 — Deux profils sur un PC : héberger, rejoindre, synchroniser (UC-42) — un seul PC

Prérequis : §2.0 (A et B ouverts en même temps). Sur A : N2 (comptes « Lou », rôle « Responsable de projet » sur le
projet « Alpha »), N3 (point sur `127.0.0.1`), N4 étapes 3 à 5 (A inscrit), jeton de Lou émis.

| Pas | Où | Action | Attendu |
|---|---|---|---|
| 1 | B (accueil) | N1 avec l'adresse `http://127.0.0.1:<port>`, profil « Sur un poste de l’équipe », jeton de Lou, dossier `C:\Recette\B\espaces\Équipe recette` → « Rejoindre l’équipe » | Bouton « Téléchargement de l’espace… » (`JoinWizard.tsx:94`) puis espace ouvert (nom dans la barre latérale). [Hypothèse Windows] **aucune** notification d'échec ; sous Linux de test : « … L’espace rejoint a été créé et ouvert (…) mais ce poste n’est pas inscrit : inscrivez-le depuis « Point de synchronisation ». » (`sync/index.ts:271`) |
| 2 | B | Barre latérale | « Aucun compte choisi sur ce poste : les opérations sont refusées. » (`WorkspaceLayout.tsx:107`) → « Membres et rôles » → « Choisir mon compte » = Lou → « Utiliser ce compte » |
| 3 | B | « Point de synchronisation » | « poste inscrit depuis le … » (`SyncPage.tsx:22`, `:172-173`) ; jeton « jeton enregistré sur ce poste pour cette adresse » (`SyncPage.tsx:27`) |
| 4 | A | Créer A-1 dans « Alpha » → « Point de synchronisation » → « Synchroniser maintenant » (`SyncPage.tsx:191`) | « N opération(s) envoyée(s), 0 refusée(s) par le point, 0 reçue(s) et appliquée(s). » (`sync/service.ts:965`, `:983` ; N non garanti) |
| 5 | B | « Synchroniser maintenant » | « … N reçue(s) et appliquée(s). » ; A-1 visible dans Alpha sous la même référence |
| 6 | B puis A | B modifie A-1 ; B puis A synchronisent | Modification reçue sur A ; historique signé « Lou » |
| 7 | A | Créer une réunion R-1 dans Alpha ; générer un document ; synchroniser des deux côtés | **Limites attendues** : réunion absente sur B (« les réunions elles-mêmes ne sont pas encore synchronisées », `SyncPage.tsx:313`) ; fichier du document absent sur B (`PromoteWizard.tsx:364`) |
| 8 | A puis B | A : « Arrêter le point » ; B : « Synchroniser maintenant » ; B crée une action ; A : « Démarrer le point » ; B : synchroniser | Refus pendant l'arrêt (« Point injoignable : … », `sync/service.ts:1684`, [Hypothèse]) ; rien de perdu ; l'action de B part au redémarrage (parcours de `tests/qualite/point-sur-ce-poste.spec.ts:64-75`) |

Windows ≠ Linux : deux instances simultanées (hypothèse du §2.0) ; coffre DPAPI réel des deux côtés ; chemins accentués.
Vérification : squelette W2 (§4.3) sur l'application installée ; `tests/qualite/equipe-deux-instances.spec.ts` et
`point-sur-ce-poste.spec.ts` sur les sources ([Hypothèse] non ignorés sous Windows, le coffre étant disponible).

### 2.6 N6 — Conflit de synchronisation et arbitrage (C4) — deux profils

| Action | Attendu |
|---|---|
| A et B (Lou) modifient le titre de A-1 sans synchroniser ; A synchronise, puis B | Sur B, cadre « Conflits de synchronisation » (`sync/ConflictsSection.tsx:66`), carte « même champ modifié sur deux postes » (`src/core/sync/conflicts.ts:144`), tableau « Valeurs en conflit » (`ConflictsSection.tsx:83`) |
| Choisir parmi « Garder la mienne », « Garder celle du point », « Saisir… », « Prendre acte (reste sur ce poste, non synchronisée) » (`ConflictsSection.tsx:13`) puis synchroniser | Titre convergent sur A et B (sauf « Prendre acte ») ; les deux valeurs restent dans l'historique (`sync/index.ts:279-282`) |

Windows ≠ Linux : sur deux vrais PC, l'horloge compte (« Horloge de ce poste en avance de N min sur le point … »,
`SyncPage.tsx:206-208`) — non testable avec deux profils. Vérification : e2e `sync-conflicts.spec.ts` ;
`tests/qualite/propositions-deux-postes.spec.ts`.

### 2.7 N7 — Point déménagé et sortie de ce poste (C7 d, e) — deux profils

| Action | Attendu |
|---|---|
| B sous Lou : « Point de synchronisation » | Cadres « Point déménagé à une nouvelle adresse » et « Sortie de ce poste de l’équipe » (`PointMoveLeave.tsx:83`, `:124`) avec « Réservé aux comptes qui ont la permission « … » : le compte utilisé ici ne l’a pas. … » (`:41` ; e2e `sync-move-leave.spec.ts:86-88`) |
| Compte administrateur sur un poste (A) : « Nouvelle adresse du point » = l'adresse d'un **autre** point (par exemple un point créé par B) → « Suivre le point à cette adresse » (`:110`) | « La nouvelle adresse est un autre point (identité différente) : rien n’est changé, aucun jeton n’y est envoyé. … » (`sync/service.ts:1285`) |
| Même point servi à une autre adresse (A : point arrêté, « Oublier ce point », puis « Créer le point sur ce poste » avec le dossier restauré au pas N3-7 et un autre port ; `HostingPage.tsx:135-136`) → sur l'autre profil (compte administrateur) : « Suivre le point à cette adresse » | « Adresse changée : <url>. Même point (identité vérifiée sans jeton) : file d’envoi conservée ; … » (`PointMoveLeave.tsx:51`) |
| « Faire quitter l’équipe à ce poste… » (`:139`) → fenêtre « Faire quitter l’équipe à ce poste ? » (`:148`) → « Quitter l’équipe » (`:154`) | Liste des conséquences (`:160-166`) avant ; puis « Ce poste a quitté l’équipe : … ; N opération(s) non envoyée(s) gardée(s) ici, présentée(s) au journal. » (`sync/service.ts:1342`) |

Vérification : e2e `sync-move-leave.spec.ts` (écrit pour Linux sans coffre, §4.2). Non décrit par le guide (§1.6).

### 2.8 N8 — Deux PC sur le réseau local (HTTPS, pare-feu) — **exige deux PC**

| Pas | Action | Attendu |
|---|---|---|
| 1 | PC 1 : certificat et clé PEM par `deploy/point/generer-certificat.sh <nom-ou-IP> ./certs` (WSL ou OpenSSL pour Windows ; `docs/exploitation/POINT_SYNCHRONISATION.md` §6) | `point.crt`, `point.key`, empreinte SHA-256 |
| 2 | PC 1 : N3 avec « Joignable depuis » = « les autres postes du réseau (HTTPS : certificat et clé exigés) » (`HostingPage.tsx:147`), « Certificat (PEM) », « Clé du certificat (PEM) » (`:155`, `:158`) | « Chiffrement » = « HTTPS », « Empreinte SHA-256 du certificat » identique à celle du pas 1 (`:178-184`) ; invite du pare-feu Windows pour « Project OS » (texte de Windows : non trouvé) — noter le choix (réseau privé) |
| 3 | PC 2 : accueil → N1 avec `https://<nom-ou-IP>:<port>` et le jeton d'un compte | [Hypothèse forte] **refus** « Point injoignable : … » (`sync/service.ts:1684`) avec un certificat autosigné : l'épinglage n'est pas livré (`sync/index.ts:438`) et le poste vérifie le certificat avec le magasin de confiance de son environnement d'exécution [Hypothèse : celui de Node embarqué dans Electron, pas le magasin de Windows]. À noter tel quel : c'est la preuve attendue pour trancher le point ouvert du §1.6. |
| 4 | Facultatif : certificat émis par une autorité interne de l'organisation, ou variable `NODE_EXTRA_CA_CERTS` sur le PC 2 (non trouvée dans le dépôt ; effet sous Electron non vérifié) | Si le pas 3 réussit : refaire N5 entre les deux PC ; mesurer l'horloge (`SyncPage.tsx:206-208`) |

Windows ≠ Linux : pare-feu Windows Defender, profils réseau public/privé, noms NetBIOS, antivirus. Aucun e2e.

### 2.9 N9 — Extensions qui exécutent du code sous Windows : refus attendu (UC-38) — guide chap. 11

Préparer `C:\Recette\lecture.posext` signé avec l'aide d'essai `buildCodeExtension` /
`publisherKey` de `tests/fixtures/extensions/builder.ts` (squelette W3, §4.3).

| Pas | Action | Attendu |
|---|---|---|
| 1 | « Extensions » (`extensions/index.tsx:12`) → « Installer une extension… » (`ExtensionsPage.tsx:228`) → « Parcourir… » → `lecture.posext` | « Rapport d’inspection » : « Signée par « Éditeur de démonstration » », « Code : un fichier (code/main.js) » (e2e `extensions-code.spec.ts:51-52`) |
| 2 | Accorder « Lire des données », choisir la « Portée » → « Installer l’extension » (`InstallDialog.tsx:247`) | Installée ; accord marqué « Propre à ce poste » (EC-46, `extensions/CodePanel.tsx`) |
| 3 | Lire le bandeau de la région « Exécution isolée » (`CodePanel.tsx:297`, `:304-305`) | « **Aucun environnement isolé vérifié sur ce poste :** Windows : l’isolation des extensions à code n’est pas encore vérifiée par la recette Windows (lot X4) ; leur exécution n’y est pas activée, le code de l’extension n’est pas exécuté, aucun repli. Les extensions de contenu restent utilisables. » (`src/main/extension-host/probe.ts:31-35`) |
| 4 | « Exécuter » (`CodePanel.tsx:406`) | Alerte « Échec explicite : Exécution impossible : Windows : l’isolation … » (`CodePanel.tsx:419-420`, `src/backend/modules/extensions/service.ts:1622`) ; « Activité » : « Refusée : aucun environnement isolé vérifié » (`extensions/labels.ts:44`) |
| 5 | Installer une extension **de contenu** (guide chap. 11) | Installation normale : le refus ne concerne que le code |

Windows ≠ Linux : plateforme non activée par décision (`probe.ts:24-35`) ; le plan X4 (isolation Windows,
`docs/conception/EXTENSIONS_CODE.md` §4) est distinct de cette recette : ne rien contourner. Vérification : e2e
`extensions-code.spec.ts` (corrigé pour Windows le 2026-09-30, jamais rejoué sous Windows : `VERIFICATION_WINDOWS.md:235-236`).

### 2.10 N10 — Fournisseurs, transcription, messagerie, CalDAV, assistants : ce qui est simulé (UC-31, UC-39, UC-40, UC-41)

| Fonction | État affiché / prouvé | Ce que la recette Windows peut constater |
|---|---|---|
| Transcription locale | « Transcription locale (moteur à choisir) » « conçu » (`catalog.ts:220`, `:231`) | Étape 66 (raison `status.ts:40`) |
| Transcription externe, assistants (OpenAI, Anthropic Claude, Google Gemini, Mistral…, `catalog.ts:67-202`) | « testé sur serveur simulé » (`status.ts:18`) | Étapes 26–30 (clé dans le coffre DPAPI) ; l'activation exige un test réussi, donc un vrai service et un compte : décision du propriétaire, hors recette |
| Messagerie IMAP/SMTP | Serveurs simulés seulement (guide chap. 12) | « Connecteurs » → région « Messagerie » (`MailPanel.tsx:303`) → « Nouveau compte de messagerie » (`:304`) → « Créer le compte » (`:119`) → carte « Mot de passe à saisir » ; « Mot de passe (d’application) » → « Enregistrer dans le coffre ». [Hypothèse Windows] badge « Mot de passe enregistré » (`MailPanel.tsx:148`) au lieu du refus attendu par l'e2e Linux (`connectors-mail.spec.ts:41`). **Ne pas cliquer « Tester »** sans un serveur d'essai : il contacte le serveur saisi |
| CalDAV | Serveur simulé, aucun e2e | Formulaire seulement : « Agenda (ICS) » → « Dans un agenda CalDAV » (`ConnectionForm.tsx:215`), champ « Adresse de l’agenda CalDAV (collection, terminée par « / ») » |
| WebDAV | Serveur simulé (`connectors-webdav.spec.ts`) | Rien de plus que 0.7.0 |
| Assistant « Réunion — actions », « Réunion source (facultatif) » (`AssistantsTab.tsx:139`) | Serveur simulé (`providers-meeting-source.spec.ts`) | Visible seulement avec un assistant activé : hors recette humaine |
| Citations d'enregistrement « Citations des actions extraites (N) — gardées sur ce poste, jamais dans les propositions » (`RecordingsPage.tsx:217`) | Après une transcription et une extraction : simulé | Non observable sans moteur |

Windows ≠ Linux : le coffre DPAPI rend possibles des enregistrements de secrets que les e2e Linux refusent ; l'utilisation
d'un vrai serveur reste une décision (aucune dépendance obligatoire). Vérification : `providers.spec.ts`,
`providers-meeting-source.spec.ts`, `recordings.spec.ts`, `recordings-micro.spec.ts` et `connectors-mail.spec.ts`
(deux derniers à risque, §4.2).

### 2.11 N11 — Import d'un projet déjà commencé : fichiers produits par Office (UC-06, lot R6) — guide chap. 10

Accès : « Import » (`imports/index.tsx:14`) → « Importer un projet déjà commencé » (`ImportsPage.tsx:11`) → « Nouveau
projet » → « Nom du nouveau projet » (`ImportWizard.tsx:213`) → « Parcourir… » → « Type d’objet à importer » (`:241`)
→ « Analyser le fichier » (`:253`) → « Voir l’aperçu » (`:501`) → « Importer N ligne(s) » → « Import terminé : … » (`:269`).

| Fichier (produit sur le PC) | Attendu |
|---|---|
| Excel, type CSV à point-virgule (libellé d'Excel : non trouvé) — [Hypothèse] encodage Windows-1252 | Indice « Détecté : Windows-1252 » (`ImportWizard.tsx:325`, `:36`) et « Détecté : point-virgule » (`:337`, `src/core/imports/csv.ts:40`) ; accents corrects dans l'aperçu |
| Excel, « CSV UTF-8 » | « Détecté : UTF-8 (avec BOM) » |
| Excel, « Texte Unicode » (UTF-16 LE, tabulations) | « Détecté : UTF-16 (avec BOM) », séparateur « tabulation » ; prouvé hors e2e seulement (guide chap. 10) |
| Classeur `.xlsx` à plusieurs feuilles | Choix de la « Feuille du classeur » (guide chap. 10) |
| MS Project : « Enregistrer sous » XML (MSPDI) ; `.mpx` si disponible | Filtre « Contacts (vCard) et planification (MPX, XML de projet) » (`ImportWizard.tsx:39`) ; « Table du fichier de planification » (`:315`) ; source « (XML de projet, table « Tâches ») » ou « (planification MPX, table « Tâches ») » (`:293`, e2e `imports-formats-extra.spec.ts:49`) |
| Outlook : contact exporté en `.vcf` | Source « (contacts vCard) » (`:293`) ; vCard 2.1/3.0/4.0, quoted-printable Windows-1252 pris en charge (`src/core/imports/vcard.ts:2-8`) |
| CSV de plus de 5 000 lignes | « Le fichier contient plus de 5 000 lignes : la limite est de 5 000 par import (…). » (`src/backend/modules/imports/service.ts:204`, `:342`) — espace fine insécable (U+202F) dans « 5 000 » |
| Dossier de documents contenant un fichier Word ouvert (`~$…docx`) → onglet « Imports » → « Importer des documents… » | Fichier temporaire écarté (guide chap. 10) |

Windows ≠ Linux : encodages et séparateurs réellement produits par Office français, fins de ligne CRLF, fichiers
temporaires `~$`, fichiers verrouillés par Excel. Vérification : `imports.spec.ts`, `imports-refus.spec.ts`,
`imports-formats-extra.spec.ts`, `tests/qualite/import-mpx.spec.ts`, `import-utf16.spec.ts` (fichiers fabriqués) ;
humain pour les fichiers produits par Office.

### 2.12 N12 — Documents : convertisseur LibreOffice, aperçus, formats anciens, XML de projet, verrou Word (UC-23 à UC-28, chantier L)

| Pas | Action | Attendu |
|---|---|---|
| a | Sans LibreOffice : « Formats pris en charge » | Bloc « Convertisseur facultatif (export PDF, formats binaires anciens) » : « aucun » et « Aucun convertisseur n’a été trouvé sur ce poste (LibreOffice, facultatif) : l’export PDF et l’import des formats binaires anciens sont à faire. » (`ExportPdfAction.tsx:47`, `:66` ; `src/backend/modules/documents/converter.ts:251`) |
| b | DOC-1 → « Exporter en PDF… » (`ExportPdfAction.tsx:34`) | Refus « Export PDF : à faire sur ce poste, faute de convertisseur pour les textes. <détail> » (`documents/conversions.ts:19`, `converter.ts:309`) |
| c | Installer LibreOffice dans `C:\Program Files\LibreOffice` → « Détecter de nouveau » (`ExportPdfAction.tsx:60`) | « disponible » et « Convertisseur : <LibreOffice …> détecté (<chemin>) ; conversion témoin réussie pour les textes, les classeurs, les présentations et les dessins. » (`converter.ts:42-44`, `:282`) ; sinon « incomplet » (`:290`) |
| d | DOC-1 v1 → « Aperçu fidèle (PDF) » (`ExportPdfAction.tsx:31`) | « Aperçu fidèle de la version 1 prêt (PDF produit par …), montré dans son dossier : <chemin> » (`:26`) ; l'Explorateur s'ouvre sur le PDF |
| e | « Exporter en PDF… » → Documents | « Version 1 exportée en PDF par … — <chemin> » (`:20`) ; ouvrir le PDF |
| f | « Aperçu du texte » (`PreviewFileAction.tsx:40`) | Fenêtre « Aperçu du texte — version 1 », « Texte seul (fidélité F1) : … » (`:15-16`) |
| g | « Importer un modèle… » d'un `.doc` Word 97-2003 | Avec convertisseur : « Converti depuis « … » par … : relisez la mise en forme. » (`conversions.ts:132`, `TemplatesPage.tsx:160`) puis « N emplacement(s) détecté(s). » ; sans : « Import de « … » (format binaire ancien, par conversion) : à faire sur ce poste, … » (`conversions.ts:144`, `converter.ts:309`) |
| h | Modèle `.rtf` (Word → « Texte mis en forme (RTF) », libellé Word non trouvé) : importer, relier, générer, « Ouvrir pour modifier » | Ouverture sans erreur (humain) |
| i | Planning MS Project XML importé comme document → version → « Exporter en XML de projet… » (`ExportProjectXmlAction.tsx:31`, visible pour `.mpx`/`.xml`, `:13-15`) | « Version 1 exportée en XML de projet (N tâche(s), M ressource(s)) — <chemin> » (`:26`) ; ouverture dans MS Project : facultatif, humain |
| j | « Ouvrir pour modifier » DOC-1, modifier, **enregistrer sans fermer Word** → « Vérifier les fichiers modifiés » | [Hypothèse] soit une nouvelle version, soit « La copie de travail modifiée n’a pas pu être lue (fichier encore verrouillé par l’éditeur ?). Réessayez après l’avoir fermée. » (`src/backend/modules/documents/service.ts:1419`) : noter lequel |
| k | Délai de conversion dépassé (document qui bloque LibreOffice) | Fiche L, MC10-L-2 (`docs/chantiers/L-formats.md:1538-1541`) : message de délai, aucun `soffice.exe` ni `soffice.bin` restant, dossier `project-os-conversion-*` retiré ; arrêt par `taskkill /T /F` (`converter.ts:96-99`) |

Windows ≠ Linux : chemins `Program Files`/`Program Files (x86)` ; `taskkill` ; verrous de Word ; association `.pdf`.
Vérification : `documents-pdf.spec.ts` (risque Windows, §4.2), `documents-pieces.spec.ts`, `formats.spec.ts` ;
humain pour Word, PowerPoint, Project, LibreOffice.

### 2.13 N13 — Exports : remplacement confirmé, fichier ouvert, lecture seule, casse du chemin (UC-16, R-41)

Remplace l'étape 62.

| Pas | Action | Attendu |
|---|---|---|
| a | Étape 62 corrigée (§1.2) : « Oui » à la question de Windows | « Vue exportée : 1 ligne(s), 6 colonne(s) ; fichier existant remplacé — <chemin> » (`ExportViewAction.tsx:37`) |
| b | Même export, fichier laissé **ouvert dans Excel** | [Hypothèse] renommage refusé par Windows → « Le fichier de la vue n’a pas pu être écrit à cet emplacement. » (`documents/export-view.ts:118`, `export-target.ts:150-153`) ; le fichier ouvert est intact |
| c | Fichier en lecture seule (Propriétés → Lecture seule) | « Le fichier est protégé en écriture : rien n’a été remplacé. Retirez la protection puis recommencez. » (`export-target.ts:144`) |
| d | Destination dans le dossier de l'espace, tapée avec une autre casse (`…\project os\RECETTE…\vue.xlsx`) | « Le fichier de la vue exportée doit être situé(e) en dehors du dossier de l’espace ouvert. » (`src/backend/util/paths.ts:73`, `export-view.ts:74` ; casse ignorée sous Windows, `paths.ts:34`) |
| e | Même contrôle avec « Exporter le graphe (.vsdx)… » et « Exporter en PDF… » | « ; fichier existant remplacé » (`ExportDependenciesAction.tsx:33`) ; « (fichier existant remplacé) » (`ExportPdfAction.tsx:20`) |

Windows ≠ Linux : la question « remplacer ? » vient de la fenêtre de Windows (texte non trouvé) ; verrous de fichiers ;
attribut lecture seule. Vérification : `save-dialog.spec.ts` (fenêtres simulées : la vraie fenêtre n'est pas testée,
`save-dialog.spec.ts:1-6`), `documents-export-vues.spec.ts`, squelette W4 ; humain pour la fenêtre native.

### 2.14 N14 — Portefeuille : graphe des dépendances en `.vsdx`, dépendance entrante (UC-21, chantiers L et R)

| Action | Attendu |
|---|---|
| Projet « Recette Word » → onglet « Dépendances » → ajouter une dépendance vers une action d'« Essai » → « Exporter le graphe (.vsdx)… » (`portfolio/ExportDependenciesAction.tsx:50`) | Nom proposé « Dépendances Recette Word.vsdx » (`DependenciesTab.tsx:125`) ; notification « Graphe exporté : N élément(s), M dépendance(s) — <chemin> » (`ExportDependenciesAction.tsx:33`) |
| « Portefeuille » → onglet « Dépendances » → même bouton | Nom « Dépendances du portefeuille.vsdx » (`PortfolioPage.tsx:32`) |
| Ouvrir le `.vsdx` dans Visio ou LibreOffice Draw | Humain : ouverture sans réparation (non vérifiée, guide chap. 7) |
| Projet amont → « Historique » | Ligne « Dépendance entrante » : « Un élément <…> dépend désormais de <…> » (`projects/ProjectHistory.tsx:28-29`) |

Vérification : `portfolio-export-vsdx.spec.ts`, `history-amont.spec.ts`, `portfolio.spec.ts` ; humain pour Visio.

### 2.15 N15 — Studio et phases : rôles de projet (R7), coût dans les références (R5) (UC-09, UC-19)

| Action | Attendu |
|---|---|
| « Méthodes » → « Copier « Méthode par phases » v… » → « Créer le brouillon » → onglet « Phases » → « Libellé du nouveau rôle de projet » = « Chef de projet » → « Ajouter le rôle » ; idem « Sponsor » (`studio/ViewsPhasesEditor.tsx:232`, `:236`) | Rôles listés |
| « Rôle pilote de la phase 1 » = Chef de projet ; « Rôle décideur du jalon de la phase 1 » = Sponsor (`:329`) → « Enregistrer le brouillon » → « Publier… » | Version publiée (e2e `phase-roles.spec.ts:30-36`) |
| Nouveau projet sur cette méthode → « Phases et jalons » → cadre « Rôles du projet » (`projects/PhasesTab.tsx:283`) → « Personne du rôle « Sponsor » » (`:314`) = « Dominique Durand » → « Enregistrer » | Notification « Rôle « Sponsor » attribué à Dominique Durand » (`:274`) ; « Décideur attendu du jalon : Sponsor (Dominique Durand) … » et « Pilote : Chef de projet (non attribué). » (`:391`, `:396`) ; historique « Rôle « Sponsor » attribué à Dominique Durand » (`src/backend/modules/core/phases.ts:216`) |
| Méthode avec module Budget configuré (Studio → « Modules » → « Partir de l’exemple recommandé ») → lignes budgétaires → « Références » → « Créer une référence… » → modifier un montant | Tableau « Coût prévu (budget) » (`projects/BaselinesTab.tsx:65`), lignes « Total prévu », « Total engagé », « Total réalisé » (`:56`), écart |

Windows ≠ Linux : rien de propre au système (affichage des nombres avec espace fine insécable). Vérification :
`phase-roles.spec.ts`, `baselines-cost.spec.ts`, `tests/qualite/roles-projet-equipe.spec.ts` (deux profils).

### 2.16 N16 — Historique et journal : nouveaux libellés, export CSV (UC-37)

| Action | Attendu |
|---|---|
| « Journal » après les parcours précédents | Libellés lisibles (table unique `projects/action-labels.ts:6-78`) : « Reprise de l’espace », « Restauration comme copie », « Clé enregistrée », « Rôle de projet (attribution ou retrait) », « Accord d’enregistrement donné », « Capture démarrée », « Audio capté (partie conservée) »… ; en espace d'équipe, l'auteur est le compte courant |
| « Exporter en CSV… » → ouvrir dans Excel | Accents corrects (BOM UTF-8, `src/core/domain/csv.ts:12`, `:59`), séparateur « ; » |

Vérification : `resilience.spec.ts`, `history-amont.spec.ts` ; humain pour Excel.

### 2.17 Contrôles Windows transverses (W-a à W-i)

| Repère | Contrôle | Attendu / constat |
|---|---|---|
| W-a | Créer un espace nommé « CON » (ou « Aux ») | Dossier proposé `…\Project OS\CON` : aucun traitement des noms réservés dans `sanitizeFileName` (`src/backend/app/backend-app.ts:59-60`, `:449-453`) ni dans `Welcome.tsx:13-15`. Attendu : non trouvé — noter le message obtenu ; [Proposition] ouvrir un écart si le message est obscur |
| W-b | Restaurer sous Windows une sauvegarde faite sous Linux contenant `files/pieces/nul.txt` (fabriquée comme `tests/integration/backup.test.ts:267-279`) | « Cette sauvegarde contient un fichier dont le nom est réservé par Windows (…) : elle ne peut pas être restaurée sur ce poste. Rien n’a été modifié. … » (`src/backend/modules/backup/archive.ts:424-431`) ; jamais exercé sous Windows (`backup.test.ts:281` saute la restauration sous `win32`) |
| W-c | Casse des chemins | N13 d |
| W-d | Chemin long : espace dans un dossier profond, document au titre long → « Ouvrir pour modifier » | Aucun traitement des chemins longs trouvé (non trouvé) ; noter le comportement de Word |
| W-e | « Documents » redirigé vers OneDrive | Espace proposé dans OneDrive (`main.ts:167`) ; la détection réseau ne vise que les chemins UNC (`src/backend/workspace/network.ts:13-21`) : aucun bandeau attendu ; observer verrous et fichiers « à la demande » |
| W-f | Dossier du point (N3) sur un lecteur réseau | À éviter ; si essayé : noter (SQLite du point sur un partage) |
| W-g | Scripts PowerShell contenant des accents | Enregistrer en UTF-8 **avec BOM** pour Windows PowerShell 5.1 (sinon accents altérés) |
| W-h | Profil itinérant | `%APPDATA%\Project OS` contient `secrets.json` (DPAPI lié au compte Windows) et `hosting\etat-initial-*.posbackup` (fiche O point 9) |
| W-i | Poste géré refusant les applications non signées | Fait constaté sur le poste du propriétaire (`REGISTRE_DECISIONS.md:349-352`) : recette sur un autre poste ou avec autorisation du service informatique |

---

## 3. Couverture UC-01 à UC-42

États repris de `docs/STATUS.md` à `107c7ce` (colonne « État »). « e2e Windows » : oui = parcours e2e existant
exécutable sur l'application installée par `PROJECT_OS_E2E_EXECUTABLE` (aucun n'est encore exécuté sous Windows pour les
17 fichiers ajoutés après `09cba6d`) ; partiel = une partie simulée ou absente ; non = aucun e2e.

| UC | État (`STATUS.md`) | Guide | Étapes A | Nouveaux | e2e Windows (fichiers `tests/e2e/`) | Exige un humain / 2ᵉ PC |
|---|---|---|---|---|---|---|
| UC-01 | intégré | 1 | 1–3, 7 | — | partiel : `tranche1` ; installation silencieuse par `verifier-windows.ps1` | SmartScreen, page NSIS, menu Démarrer, `.cmd` |
| UC-02 | vérifié (Linux) | 2 | 4, 7, 24–25, P2–P3 | W-a, W-e, W-f | partiel : `tranche1`, `workspace-lock` (verrou simulé) | lecteur réseau ; étape 25 : 2ᵉ PC |
| UC-03 | vérifié (Linux) | 2 | P1, 31–37 | W-b | partiel : `resilience`, `opening-progress` (espace ancien simulé) | copie d'un vrai espace 0.6.0 ou 0.7.0 |
| UC-04 | vérifié (Linux) | 1 | 5 | — | oui : `tranche1` | — |
| UC-05 | vérifié (Linux) | 1, 4 | 5 | — | oui : `tranche1`, `project-form` | — |
| UC-06 | vérifié (Linux) ; R6 intégrés | 10 | — | N11 | partiel : `imports`, `imports-refus`, `imports-formats-extra` | fichiers produits par Excel, Outlook, Project |
| UC-07 | vérifié (Linux) | 3 | — | — | oui : `studio` | — |
| UC-08 | vérifié (Linux), hors droits | 3, 4 | — | — | oui : `studio-2`, `forms`, `project-form`, `dashboard` | — |
| UC-09 | vérifié (Linux) hors rôles ; rôles intégrés | 5 | — | N15 | oui : `phases`, `phase-roles`, `milestone-suggestion` | — |
| UC-10 | vérifié (Linux) | 3 | 6 | — | oui : `studio`, `workflow-models`, `transition-scope`, `tranche1` | — |
| UC-11 | vérifié (Linux) | 3 | — | — | oui : `rules`, `studio` | — |
| UC-12 | vérifié (Linux) | 3 | — | — | oui : `studio` | — |
| UC-13 | vérifié (Linux) | 3 | 8, 67 | (N9 : pack apporté par une extension) | oui : `studio`, `method-deprecation`, `packs`, `extension-origin` | — |
| UC-14 | vérifié (Linux) | 3 | — | — | oui : `migration` | — |
| UC-15 | vérifié (Linux) | 4 | — | — | oui : `cockpit`, `dashboard` | — |
| UC-16 | vérifié (Linux) | 4 | 6, 60–62 | N13 | oui : `tranche1`, `kanban-scroll`, `documents-export-vues`, `view-columns`, `save-dialog` | Excel ; fenêtre « remplacer ? » native |
| UC-17 | vérifié (Linux), méthode configurée | 6 | — | — | oui : `risks`, `view-columns` | — |
| UC-18 | vérifié (Linux), méthode configurée | 6 | — | — | oui : `finance`, `finance-capacity-unit` | — |
| UC-19 | vérifié (Linux) ; coût intégré | 5 | — | N15 | oui : `baselines`, `baselines-cost` | — |
| UC-20 | vérifié (Linux) | 5 | — | — | oui : `phases` | — |
| UC-21 | vérifié (Linux) | 7 | — | N14 | oui : `portfolio`, `portfolio-export-vsdx`, `history-amont` | Visio ou Draw |
| UC-22 | vérifié (Linux) | 5 | — | — | oui : `phases` | — |
| UC-23 | vérifié (Linux), Word non vérifié | 8 | 9–11, 16–18, 50–59, 63 | N12 | partiel : `documents`, `formats`, `document-active-content`, `documents-macros`, `documents-pieces`, `documents-pdf` (risque) | Word, Excel, PowerPoint, LibreOffice |
| UC-24 | vérifié (Linux) | 8 | 11, 17, 52, 55 | — | oui : `documents`, `formats` | — |
| UC-25 | vérifié (Linux) | 8 | 12, 18, 53, 56 | — | oui : `documents`, `documents-exemple` | — |
| UC-26 | intégré | 8 | 13–15, 53, 56–59 | N12 j | non : éditeur simulé dans `documents` | Office réel (humain ou COM, §4.4) |
| UC-27 | vérifié (Linux) | 8 | 15 | N12 f | oui : `documents` | — |
| UC-28 | vérifié (Linux) | 8 | 14, 57 | — | partiel : `documents` (éditeur simulé) | relecture par Excel (étape 57) |
| UC-29 | vérifié (Linux) | 9 | 38 | — | oui : `meetings` | — |
| UC-30 | vérifié (Linux) sans audio ; capture intégrée (source simulée) | 9 | 38–49 | — | partiel : `meetings`, `recordings`, `recordings-micro` (micro simulé ; risque) | micro réel, oreille, icône du micro, réglage de confidentialité |
| UC-31 | intégré (Linux), externe sur serveur simulé | 9 | 66 | N10 | partiel (simulé) : `recordings`, `recordings-micro` | moteur local absent |
| UC-32 | vérifié (Linux), manuel | 9 | — | — | oui : `meetings` | — |
| UC-33 | vérifié (Linux) | 9 | — | — | oui : `meetings`, `proposals` | — |
| UC-34 | vérifié (Linux) | 9 | — | (N6) | oui : `meetings`, `proposals` | — |
| UC-35 | vérifié (Linux) | 9 | — | — | oui : `meetings` | — |
| UC-36 | intégré (Linux) | 13 | 64 | N2 | oui : `access`, `access-consequences`, `barre-laterale-compte` | lisibilité des refus |
| UC-37 | vérifié (Linux) | 14 | 7, 25, 36 | N16 | oui : `resilience`, `history-amont`, `tranche1` | CSV dans Excel |
| UC-38 | vérifié (Linux) ; code isolé intégré (Linux) | 11 | — | N9 | oui pour le refus Windows : `extensions-code`, `extensions`, `extension-origin`, `extensions-panel`, `extensions-schedule`, `extensions-x3`, `extensions-apply`, `extensions-applied` (harnais) ; `extensions-host` (cas root ignoré) | X4 : plan séparé |
| UC-39 | vérifié (Linux) | 12 | 19–23 | N10, N13 | partiel : `connectors`, `connectors-webdav` (simulé), `connectors-mail` (risque) | Calendrier/Outlook, Excel ; serveurs réels : décision |
| UC-40 | intégré (Linux) | 12 | 26–30, 66 | N10 | partiel : `providers` (aucune clé enregistrée) ; squelette W1 | coffre DPAPI : étapes 26–30 |
| UC-41 | intégré (Linux) | 12 | — | N10 | partiel (simulé) : `providers`, `providers-meeting-source` | compte réel : décision |
| UC-42 | en développement | 13 | 65 | N1, N3–N8 | partiel : `sync`, `sync-conflicts`, `sync-move-leave`, `hosting`, `team-setup` (risque) ; `tests/qualite/` à deux instances (sources) ; squelette W2 | **N8 : deux PC** ; presse-papiers ; pare-feu |

---

## 4. Moyens d'automatisation pour un agent sur le PC Windows

### 4.1 `scripts/run-e2e.mjs` et `PROJECT_OS_E2E_EXECUTABLE`

[Constaté]
- `scripts/run-e2e.mjs:9-13` crée un dossier temporaire propre au passage et y redirige `TMPDIR`, `TMP`, `TEMP` ;
  `:15-19` lance `npx playwright test <arguments>` (avec `shell: true` sous Windows) ; `:21-28` retire le dossier sauf
  si `POS_E2E_KEEP_TMP=1`. Les arguments sont transmis à Playwright : `node scripts/run-e2e.mjs team-setup` ne lance que
  les fichiers dont le chemin contient `team-setup`.
- `tests/e2e/app.ts:13-18` (`sandbox()`) crée `root`, `userData`, `workspaces` dans ce dossier temporaire ;
  `app.ts:29-47` (`launch()`) : si `PROJECT_OS_E2E_EXECUTABLE` est défini, Playwright lance cet exécutable sans
  `dist/main/main.js` ; il passe `PROJECT_OS_USER_DATA` et `PROJECT_OS_WORKSPACES_DIR` du bac à sable. `shot()` écrit
  `test-results/screens/<nom>.png` (`app.ts:49-51`).
- `recordings-micro.spec.ts:57-73` lance aussi l'exécutable désigné ; `extensions-applied.spec.ts:113-166` utilise
  l'Electron du dépôt (harnais d'interface).
- `scripts/windows/verifier-windows.ps1:84-101` : construit (`npm run dist:win`), installe en silence (`/S`, `:91`),
  cherche `Project OS.exe` sous `%LOCALAPPDATA%\Programs` (`:93`), puis lance `node scripts/run-e2e.mjs` avec
  `PROJECT_OS_E2E_EXECUTABLE` (`:98-101`).
- `scripts/windows/nuit.ps1` et `installer-nuit.ps1` : tâche planifiée qui pousse le rapport sur la branche
  `claude/recette-windows` (`nuit.ps1:26-38`) — un agent ne doit l'installer qu'avec l'accord du propriétaire.

Commandes (depuis un clone du dépôt à `107c7ce`, Node 24, `npm ci` fait) :

```powershell
$env:PROJECT_OS_E2E_EXECUTABLE = (Get-ChildItem "$env:LOCALAPPDATA\Programs" -Recurse -Filter 'Project OS.exe' |
                                   Select-Object -First 1).FullName
node scripts/run-e2e.mjs                         # toute la suite sur l'application installée
node scripts/run-e2e.mjs hosting team-setup      # quelques fichiers
$env:POS_E2E_KEEP_TMP = '1'; node scripts/run-e2e.mjs recette-windows   # garder profils et espaces pour examen
Remove-Item Env:PROJECT_OS_E2E_EXECUTABLE, Env:POS_E2E_KEEP_TMP -ErrorAction SilentlyContinue
```

Parcours Q à deux instances (sources, hors `verify`) : `node scripts/build.mjs` puis
`node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts equipe-deux-instances` (idem
`point-sur-ce-poste`, `propositions-deux-postes`, `roles-projet-equipe`). [Hypothèse] sous Windows, ils ne sont pas
ignorés : `launchAvecCoffre` (`tests/qualite/aides.ts:77-111`) n'impose pas `--password-store=basic` et le coffre DPAPI
répond ; le point est construit et lancé par le Node du poste (`aides.ts:117-152`).

### 4.2 e2e probablement en échec sous Windows (hypothèses à confirmer en les lançant)

17 fichiers e2e ont été ajoutés après `09cba6d` (dernier passage Windows) : `barre-laterale-compte`, `baselines-cost`,
`connectors-mail`, `documents-pdf`, `documents-pieces`, `history-amont`, `hosting`, `imports-formats-extra`,
`imports-refus`, `phase-roles`, `portfolio-export-vsdx`, `providers-meeting-source`, `recordings-micro`, `save-dialog`,
`sync-conflicts`, `sync-move-leave`, `team-setup`.

| Fichier:ligne | Attente écrite pour Linux | Pourquoi Windows peut différer | [Proposition] |
|---|---|---|---|
| `connectors-mail.spec.ts:40-45` | refus « chiffrement des secrets n’est pas disponible », « Aucun mot de passe enregistré », aucune commande IMAP | coffre DPAPI disponible : mot de passe enregistré, puis « Tester » contacte le serveur simulé | brancher l'attente sur `safeStorage` disponible ou non |
| `recordings-micro.spec.ts:154` | `providers.setKey` rejeté | idem | idem |
| `team-setup.spec.ts:285` | notification « … mais ce poste n’est pas inscrit … » après « Rejoindre » | inscription probablement réussie (bonne nouvelle fonctionnelle) | accepter les deux issues et vérifier l'état du nœud |
| `documents-pdf.spec.ts:52` | convertisseur simulé « disponible » | le faux convertisseur est un script `#!/bin/sh` sans extension (`tests/fixtures/formats/fake-converter.ts:72-74`), non exécutable sous Windows | lanceur `.cmd` sous `win32` |
| `hosting.spec.ts:77-81` | verrou `point-admin.lock` retiré en 10 s après la fermeture | arrêt propre du point sous Windows non vérifié (`POINT_SYNCHRONISATION.md` §9) | à observer |
| `sync-move-leave.spec.ts:8-10` | écrit pour un poste sans coffre (« aucun nœud à détacher ») | assertions :122-124 probablement tolérantes ; à observer | — |

### 4.3 Squelette Playwright compatible avec `tests/e2e/app.ts`

À créer **dans le clone de recette** sous `tests/e2e/recette-windows.spec.ts` (jamais livré sans décision), puis
`node scripts/run-e2e.mjs recette-windows` avec `PROJECT_OS_E2E_EXECUTABLE`. Les libellés sont ceux du code cité au §2.
Les fenêtres natives de Windows ne sont pas pilotables : elles sont remplacées dans le processus principal comme dans
les e2e (`tests/e2e/connectors.spec.ts:22`, `:28`), ce qui **saute** la question « remplacer ? » de Windows.

```ts
/**
 * Recette Windows pilotée (hors `npm run verify`). Lancement :
 *   $env:PROJECT_OS_E2E_EXECUTABLE = '<chemin de Project OS.exe>' ; node scripts/run-e2e.mjs recette-windows
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { buildCodeExtension, publisherKey } from '../fixtures/extensions/builder';
import { launch, sandbox, shot, type Sandbox } from './app';

const windows = process.platform === 'win32';
const nav = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${r.error.code} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

async function stubSave(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}
async function stubOpen(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

/** Profil persistant (examinable après le test), au lieu du dossier temporaire de `sandbox()`. */
function profil(racine: string): Sandbox {
  rmSync(racine, { recursive: true, force: true });
  const s = { root: racine, userData: join(racine, 'userData'), workspaces: join(racine, 'espaces') };
  mkdirSync(s.workspaces, { recursive: true });
  return s;
}

async function creerEspace(page: Page, s: Sandbox, nom: string, auteur: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, nom));
  await page.getByLabel('Votre nom').fill(auteur);
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}

test.describe.configure({ mode: 'serial' });

test('W1 — coffre DPAPI : clé enregistrée, absente du fichier, relue après relance (étapes 26 à 28)', async () => {
  test.skip(!windows, 'recette Windows');
  const s = sandbox();
  let { app, page } = await launch(s);
  await creerEspace(page, s, 'Recette coffre', 'Recette Windows');
  await nav(page, 'Fournisseurs');
  await page.locator('[data-provider="openai"]').getByRole('button', { name: 'Configurer…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer le réglage' }).click();
  const dlg = page.getByRole('dialog', { name: 'Réglage : OpenAI' });
  await dlg.getByLabel('Nouvelle clé').fill('cle-essai-recette-0123456789');
  await dlg.getByRole('button', { name: 'Enregistrer la clé' }).click();
  await expect(dlg).toContainText('Clé enregistrée');
  await dlg.getByRole('button', { name: 'Fermer' }).last().click(); // la croix porte aussi « Fermer »
  await expect(page.locator('[data-provider-config="OpenAI"]')).toContainText('dans le coffre du poste');
  await shot(page, 'w1-coffre');
  await app.close();
  expect(readFileSync(join(s.userData, 'secrets.json'), 'utf8')).not.toContain('cle-essai');
  ({ app, page } = await launch(s));
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Recette coffre');
  await nav(page, 'Fournisseurs');
  await expect(page.locator('[data-provider-config="OpenAI"]')).toContainText('dans le coffre du poste');
  await app.close();
});

test('W2 — deux profils : point sur A (127.0.0.1), B rejoint depuis l’accueil, synchronisation (N3 à N5)', async () => {
  test.skip(!windows, 'recette Windows');
  test.setTimeout(300_000);
  const sA = profil('C:\\Recette\\A');
  const sB = profil('C:\\Recette\\B');
  const A = await launch(sA);
  const B = await launch(sB); // hypothèse : verrou d'instance unique propre au profil
  try {
    const pa = A.page;
    const pb = B.page;
    await creerEspace(pa, sA, 'Équipe recette', 'Camille');
    const alpha = await api<{ id: string }>(pa, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await nav(pa, 'Membres et rôles');
    await pa.getByRole('button', { name: 'Passer en espace d’équipe…' }).click();
    await pa.getByRole('dialog').getByRole('button', { name: 'Passer en équipe' }).click();
    await expect(pa.getByRole('heading', { name: 'Espace d’équipe' })).toBeVisible();
    const lou = await api<{ id: string }>(pa, 'access.createAccount', { name: 'Lou' });
    const role = await api<{ id: string }>(pa, 'access.createRole', { name: 'Responsable Alpha', fromPreset: 'responsable-projet' });
    await api(pa, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });

    await nav(pa, 'Point sur ce poste');
    await pa.getByLabel('Dossier du point').fill(join(sA.root, 'Point d’essai'));
    await pa.getByRole('button', { name: 'Créer et démarrer le point' }).click();
    const carte = pa.getByRole('region', { name: 'Jeton d’amorçage du point' });
    const boot = await carte.getByLabel('Jeton d’amorçage').inputValue();
    await carte.getByRole('button', { name: 'J’ai noté le jeton' }).click();
    const point = pa.getByRole('region', { name: 'Point de ce poste' });
    await expect(point).toContainText(/http:\/\/127\.0\.0\.1:\d+/);
    await expect(point).toContainText('dans le coffre de ce poste');
    const url = /http:\/\/127\.0\.0\.1:\d+/.exec((await point.textContent()) ?? '')![0];

    await nav(pa, 'Mise en place de l’équipe');
    const etape = (n: number) => pa.getByRole('region', { name: new RegExp(`^Étape ${n} :`) });
    await etape(3).getByLabel('Adresse du point').fill(url);
    await etape(3).getByLabel('Profil d’hébergement du point').selectOption('poste');
    await etape(3).getByRole('button', { name: 'Enregistrer l’adresse du point' }).click();
    await etape(4).getByLabel('Jeton d’amorçage du point').fill(boot);
    const emettre = async (nom: string): Promise<string> => {
      await etape(4).getByRole('button', { name: `Émettre le jeton de ${nom}` }).click();
      const d = pa.getByRole('dialog', { name: `Jeton du compte ${nom}` });
      const t = ((await d.getByTestId('issued-token').textContent()) ?? '').trim();
      await d.getByRole('button', { name: 'J’ai remis le jeton' }).click();
      return t;
    };
    const tokA = await emettre('Camille');
    const tokLou = await emettre('Lou');
    await etape(5).getByLabel('Jeton du compte de ce poste').fill(tokA);
    await etape(5).getByRole('button', { name: 'Enregistrer le jeton sur ce poste' }).click();
    await etape(5).getByRole('button', { name: 'Inscrire ce poste au point' }).click();
    await expect(pa.getByTestId('team-station-state')).toContainText('Inscription : poste inscrit');

    const rej = pb.getByRole('region', { name: 'Rejoindre une équipe' });
    await rej.getByLabel('Adresse du point à rejoindre').fill(url);
    await rej.getByLabel('Profil d’hébergement du point à rejoindre').selectOption('poste');
    await rej.getByLabel('Jeton de votre compte').fill(tokLou);
    await rej.getByLabel('Dossier où placer l’espace rejoint').fill(join(sB.workspaces, 'Équipe recette'));
    await rej.getByRole('button', { name: 'Rejoindre l’équipe' }).click();
    await expect(pb.locator('.sidebar-ws-name')).toHaveText('Équipe recette', { timeout: 60_000 });
    await expect(pb.getByTestId('current-account')).toContainText('Aucun compte choisi sur ce poste');
    await nav(pb, 'Membres et rôles');
    await pb.getByLabel('Choisir mon compte').selectOption({ label: 'Lou' });
    await pb.getByRole('button', { name: 'Utiliser ce compte' }).click();
    await nav(pb, 'Point de synchronisation');
    await expect(pb.getByTestId('sync-node-state')).toContainText('poste inscrit');

    await api(pa, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Créée sur A' });
    await nav(pa, 'Point de synchronisation');
    await pa.getByRole('button', { name: 'Synchroniser maintenant' }).click();
    await expect(pa.locator('p.banner[role="status"]').last()).toContainText('envoyée(s)');
    await pb.getByRole('button', { name: 'Synchroniser maintenant' }).click();
    await expect(pb.locator('p.banner[role="status"]').last()).toContainText('reçue(s) et appliquée(s)');
    await shot(pb, 'w2-b-synchronise');
  } finally {
    await B.app.close();
    await A.app.close();
  }
});

test('W3 — extension à code : refus explicite sous Windows (N9)', async () => {
  test.skip(!windows, 'recette Windows');
  const s = sandbox();
  const code = 'return (await pos.call("items.list", { projectId: input.projectId })).map((i) => i.title);';
  const signee = buildCodeExtension(join(s.root, 'lecture.posext'), code, { sign: { key: publisherKey(), publisher: 'Éditeur de démonstration' } });
  const { app, page } = await launch(s);
  await creerEspace(page, s, 'Recette extensions', 'Recette Windows');
  await api(page, 'projects.create', { name: 'Projet de démonstration', methodKey: 'builtin.simple' });
  await nav(page, 'Extensions');
  await stubOpen(app, signee);
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  const accord = dialog.getByLabel('Accord des permissions');
  await accord.getByLabel(/Accorder « Lire des données »/).check();
  await accord.getByLabel('Portée').selectOption({ label: 'Un type d’objet' });
  await accord.getByLabel('Projet').selectOption({ label: 'Projet de démonstration' });
  await accord.getByLabel('Type d’objet').fill('action');
  await dialog.getByRole('button', { name: 'Installer l’extension' }).click();
  const exec = page.getByRole('region', { name: 'Exécution isolée' });
  await expect(exec.getByLabel('Environnement isolé')).toContainText('Windows : l’isolation des extensions à code n’est pas encore vérifiée');
  await exec.getByRole('button', { name: 'Exécuter' }).click();
  await expect(exec.getByRole('alert', { name: 'Échec de l’exécution' })).toContainText('Exécution impossible : Windows');
  await shot(page, 'w3-refus-windows');
  await app.close();
});

test('W4 — export d’une vue sur un fichier existant : remplacement confirmé (N13 a)', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await creerEspace(page, s, 'Recette export', 'Recette Windows');
  const p = await api<{ id: string }>(page, 'projects.create', { name: 'Essai', methodKey: 'builtin.simple' });
  await api(page, 'items.create', { projectId: p.id, typeKey: 'action', title: 'Première action' });
  const cible = join(s.root, 'Actions.xlsx');
  writeFileSync(cible, 'ancien contenu');
  await stubSave(app, cible); // la fenêtre de Windows est remplacée : sa question n'est pas testée ici
  await nav(page, 'Projets');
  await page.getByRole('button', { name: 'Essai' }).first().click();
  await page.getByRole('tab', { name: 'Actions', exact: true }).click();
  await page.getByRole('button', { name: 'Exporter…' }).click();
  const d = page.getByRole('dialog', { name: 'Exporter la vue « Actions »' });
  await d.getByLabel('Format').selectOption('xlsx');
  await d.getByRole('button', { name: 'Choisir l’emplacement et exporter' }).click();
  await expect(page.getByText(/Vue exportée : .* ; fichier existant remplacé — /)).toBeVisible();
  expect(readFileSync(cible).subarray(0, 2).toString()).toBe('PK'); // archive OOXML
  await app.close();
});
```

Points d'attention : W2 utilise `C:\Recette\A` et `C:\Recette\B` (vidés au départ par `profil()`), pour que l'humain
puisse ensuite rouvrir les deux profils (§2.0). Les tests sautent hors Windows. [Hypothèse] W2 exige que deux instances
de l'application installée cohabitent.

Piloter une instance lancée à la main (facultatif) : lancer `Project OS.exe --remote-debugging-port=9222` puis
`chromium.connectOverCDP('http://127.0.0.1:9222')` (méthode de `tests/qualite/aides.ts:81-100`). [Hypothèse] le
commutateur est accepté par l'exécutable empaqueté. Le port de débogage donne le contrôle de l'application à tout
processus local : ne l'ouvrir que le temps de la recette.

### 4.4 Word, Excel et PowerPoint par PowerShell (COM)

Conditions : **Windows PowerShell 5.1** (`powershell.exe` ; `GetActiveObject` n'existe pas dans PowerShell 7) ; une
**session interactive ouverte** (l'automatisation d'Office depuis une tâche planifiée sans session n'est pas prise en
charge par Microsoft) ; script enregistré en UTF-8 avec BOM (W-g). Les constantes d'Office sont citées par leur valeur ;
textes d'Office : non trouvés dans le dépôt.

Création des fichiers des étapes 9, 21, 50, 54, 58, 59 :

```powershell
$docs = [Environment]::GetFolderPath('MyDocuments')     # suit une éventuelle redirection OneDrive

function New-ModeleWord([string]$nom, [int]$format) {     # 16 = .docx, 14 = .dotx, 23 = .odt
  $w = New-Object -ComObject Word.Application
  $w.Visible = $false
  try {
    $d = $w.Documents.Add()
    $d.Content.Text = "Projet : {{projet}}`rRédacteur : {{redacteur}}"
    $d.SaveAs2((Join-Path $docs $nom), $format)
    $d.Close(0)
  } finally { $w.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($w) }
}
New-ModeleWord 'Modèle recette.docx' 16          # étape 9
New-ModeleWord 'Modèle recette dotx.dotx' 14     # étape 50
New-ModeleWord 'Modèle recette odt.odt' 23       # étape 58

function New-ClasseurExcel([string]$nom, [scriptblock]$remplir) {
  $x = New-Object -ComObject Excel.Application
  $x.Visible = $false; $x.DisplayAlerts = $false
  try {
    $wb = $x.Workbooks.Add(); $ws = $wb.Worksheets.Item(1)
    & $remplir $ws
    $wb.SaveAs((Join-Path $docs $nom), 51)       # 51 = classeur .xlsx
    $wb.Close($false)
  } finally { $x.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($x) }
}
New-ClasseurExcel 'suivi-essai.xlsx' {             # étape 21
  param($ws) $ws.Name = 'Suivi'
  $ws.Range('A1').Value2 = 'Référence'; $ws.Range('B1').Value2 = 'Titre'; $ws.Range('C1').Value2 = 'Statut'; $ws.Range('D1').Value2 = 'Calcul'
  $ws.Range('B2').Value2 = 'Première action'; $ws.Range('C2').Value2 = 'À faire'; $ws.Range('D2').Formula = '=1+1'
  $ws.Rows.Item(1).Font.Bold = $true
}
New-ClasseurExcel 'Classeur recette.xlsx' {        # étape 54
  param($ws)
  $ws.Range('A1').Value2 = 'Projet';    $ws.Range('B1').Value2 = '{{projet}}'
  $ws.Range('A2').Value2 = 'Rédacteur'; $ws.Range('B2').Value2 = '{{redacteur}}'
  $ws.Range('A3').Value2 = 'Calcul';    $ws.Range('B3').Formula = '=1+1'
  $ws.Columns.Item(1).Font.Bold = $true
}

$pp = New-Object -ComObject PowerPoint.Application   # étape 59 ; PowerPoint refuse Visible = $false
try {
  $p = $pp.Presentations.Add(0)                      # 0 = sans fenêtre
  $s = $p.Slides.Add(1, 12)                          # 12 = diapositive vide
  $s.Shapes.AddTextbox(1, 50, 50, 600, 80).TextFrame.TextRange.Text = '{{projet}}'
  $p.SaveAs((Join-Path $docs 'Présentation recette.pptx'), 24)   # 24 = .pptx
  $p.Close()
} finally { $pp.Quit() }
```

[Hypothèse] Remplir `Content.Text` d'un seul coup donne un seul segment de texte par emplacement ; la vérification
orthographique de Word peut néanmoins découper `{{projet}}` (cas noté aux étapes 51, 58) : comparer le nombre affiché
« N emplacement(s) détecté(s). » (`TemplatesPage.tsx:161`) à celui d'un fichier saisi à la main.

Modification hors application (étapes 14 et 57), après « Ouvrir pour modifier » :

```powershell
$w = [Runtime.InteropServices.Marshal]::GetActiveObject('Word.Application')
$d = $w.ActiveDocument
[void]$d.Content.Find.Execute('Recette Word', $true, $false, $false, $false, $false, $true, 0, $false, 'Recette Word modifiée', 1)
$d.Save(); $d.Close(); $w.Quit()

$x = [Runtime.InteropServices.Marshal]::GetActiveObject('Excel.Application')
$x.ActiveWorkbook.Worksheets.Item(1).Range('B1').Value2 = 'Recette Word modifiée'
$x.ActiveWorkbook.Save(); $x.ActiveWorkbook.Close(); $x.Quit()
```

Copie de travail ouverte : `<espace>\files\documents\<id>\<réf> <titre>.<ext>`, versions dans
`…\<id>\versions\v<n>-…` (`src/backend/modules/documents/service.ts:1101`, `:1123`).

Indice d'ouverture « sans réparation » (jamais une preuve) :

```powershell
function Test-OuvertureOffice([string]$chemin, [int]$delai = 60) {
  $job = Start-Job -ArgumentList $chemin -ScriptBlock {
    param($p)
    switch -Regex ([IO.Path]::GetExtension($p).ToLower()) {
      '^\.(docx|dotx|docm|odt|rtf)$' { $a = New-Object -ComObject Word.Application
        $d = $a.Documents.Open($p, $false, $true); $t = $d.Content.Text; $d.Close(0); $a.Quit(); $t }
      '^\.(xlsx|xltx|xlsm|ods)$'     { $a = New-Object -ComObject Excel.Application
        $wb = $a.Workbooks.Open($p, 0, $true); $t = ($wb.Worksheets.Item(1).UsedRange.Value2 | Out-String); $wb.Close($false); $a.Quit(); $t }
      default                        { $a = New-Object -ComObject PowerPoint.Application
        $pr = $a.Presentations.Open($p, -1, 0, 0)
        $t = ($pr.Slides | ForEach-Object { $_.Shapes | Where-Object { $_.HasTextFrame } | ForEach-Object { $_.TextFrame.TextRange.Text } }) -join "`n"
        $pr.Close(); $a.Quit(); $t }
    }
  }
  if (Wait-Job $job -Timeout $delai) { Receive-Job $job }
  else { Stop-Job $job; 'BLOQUÉ : une fenêtre d’Office attend une réponse (réparation ou conversion ?) : capture et examen humain' }
  Remove-Job $job -Force
}

Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
function Find-MessageOffice([string]$motif = 'répar|récupér|illisible|endommag|problème') {
  $pids = (Get-Process WINWORD, EXCEL, POWERPNT -ErrorAction SilentlyContinue).Id
  $racine = [System.Windows.Automation.AutomationElement]::RootElement
  $texte = New-Object System.Windows.Automation.PropertyCondition(
    [System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Text)
  foreach ($f in $racine.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)) {
    if ($pids -notcontains $f.Current.ProcessId) { continue }
    foreach ($t in $f.FindAll([System.Windows.Automation.TreeScope]::Descendants, $texte)) {
      if ($t.Current.Name -match $motif) { [pscustomobject]@{ Fenetre = $f.Current.Name; Texte = $t.Current.Name } }
    }
  }
}

function Save-Ecran([string]$fichier) {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $img = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  [System.Drawing.Graphics]::FromImage($img).CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
  $img.Save($fichier, [System.Drawing.Imaging.ImageFormat]::Png)
}
```

Usage : après « Ouvrir pour modifier » (cliqué par l'humain ou par Playwright), attendre 10 s, lancer
`Find-MessageOffice`, `Save-Ecran`, et `Get-Process WINWORD | Select-Object MainWindowTitle` (étape 53 : le titre ne doit
pas être « Document1 »). Les mots-clés du motif sont indicatifs : les messages d'Office ne sont pas dans le dépôt (non
trouvés). Après un « BLOQUÉ », l'instance cachée d'Office reste ouverte : la fermer par le Gestionnaire des tâches (ne pas
tuer l'Office de l'utilisateur en cours de travail). Une ouverture sans exception ni blocage reste un **indice** : Excel
peut réparer selon ses réglages ; la preuve demandée par l'option A reste l'œil humain (ou la capture).

### 4.5 Indices automatisables pour le micro et l'audio

- [Hypothèse] Windows note l'usage du micro par application dans
  `HKCU:\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone\NonPackaged\<chemin de l'exe avec # à la place de \>`
  (valeurs `LastUsedTimeStart`, `LastUsedTimeStop` ; `LastUsedTimeStop` à 0 pendant l'usage). Relever ces valeurs avant
  l'étape 38, pendant 43, pendant la pause 44, après 45 et après 47 : indice que le micro n'est ouvert qu'après
  l'accord et fermé à l'arrêt. À confirmer sur le poste (comportement de Windows, non trouvé dans le dépôt). Le
  processus qui capte est le processus de rendu de Chromium : vérifier quel chemin est inscrit.
- Fichier capté : présent dans `<espace>\files\recordings\<id de la réunion>\` (`recordings/service.ts:680`), taille
  croissante pendant la capture (« … Ko écrits », `MeetingRecordingPanel.tsx:196`), en-tête WebM `1A 45 DF A3`
  (`Format-Hex -Path <fichier> -Count 4`).
- Côté produit : journal « Capture démarrée », « Capture en pause », « Capture reprise », « Audio capté »
  (`action-labels.ts:69-75`).

### 4.6 Ce qui ne peut pas être automatisé honnêtement

| Sujet | Pourquoi |
|---|---|
| Écouter l'enregistrement (étapes 46, 48) | Seule une oreille dit « on entend votre voix d'avant et d'après la pause ; rien de la pause » ; une mesure d'énergie du signal serait un indice, pas la preuve |
| Icône du micro dans la zone de notification (38, 43–45, 47) | Élément de l'interface de Windows : capture d'écran possible, interprétation humaine ; le registre (§4.5) n'est qu'un indice |
| Absence de message de réparation (13, 18, 23, 53, 56, 58, 59, N12, N14) | Voir §4.4 : indice seulement |
| SmartScreen, page de l'installateur, invite du pare-feu (2, N8) | Fenêtres du système ; les contourner (par exemple retirer la marque de provenance des morceaux) changerait ce qu'on vérifie |
| Fenêtre native « remplacer ? » (62, N13) | Remplacée par les e2e ; la vraie fenêtre ne se pilote pas par Playwright |
| Historique du presse-papiers Win+V (N4) | Interface du système |
| Deuxième PC, pare-feu, réseau (25, N8) | Exige deux machines |
| Ouverture dans Visio, Project, Outlook, Calendrier, Edge | Jugement humain (COM possible pour Visio et Project s'ils sont installés, non préparé ici) |
| Lisibilité des messages et du guide | Jugement |

---

## 5. Points ouverts et propositions

1. **[Proposition] Numéro de version** : relever `package.json:4` avant de construire l'installateur de recette ;
   sinon deux « 0.7.0 » de contenus différents (11 migrations d'écart), indiscernables dans « À propos »
   (`main.ts:84`), dans l'accueil (`Welcome.tsx:214`) et dans la colonne « Version du logiciel » des sauvegardes
   automatiques (`BackupPage.tsx:164`, `:176`). Décision : coordination ou propriétaire.
2. **[Point ouvert] C5** : `STATUS.md` (UC-42) annonce des écrans C5 intégrés ; aucun écran C5 n'est trouvé dans
   `src/renderer` (§1.6).
3. **[Point ouvert] Deux PC** : sans épinglage (`sync/index.ts:438`), un point en HTTPS avec certificat autosigné ne
   semble pas joignable par un second PC ; la documentation d'exploitation dit l'inverse (§1.6, N8).
4. **[Proposition] e2e Windows** : rendre `connectors-mail`, `recordings-micro`, `team-setup`, `documents-pdf`
   indépendants de la disponibilité du coffre et du shell POSIX (§4.2) avant la prochaine option B.
5. **[Point ouvert] Textes du produit** : `SyncPage.tsx:310-315`, `sync/service.ts:278`, `HostingPage.tsx:36-37`
   (§1.6).
6. **Migrations** : à `107c7ce`, `recordings.0003_author_account` et `recordings.0004_excerpts` absentes de `INTEGRATED`
   (`tests/unit/migrations-frozen.test.ts:71-110`) ; corrigé à `32639d5`, qui ajoute aussi `sync.0007` et `sync.0008` :
   recompter les mises à jour (11 ou 13 ; 25 ou 27) selon le commit de construction.
7. **[Proposition] Guide** : chapitre 13 sans « Point déménagé » ni « Sortie de ce poste » (§1.6).
8. **[Hypothèse à vérifier en premier]** deux instances simultanées de l'application installée avec deux profils
   (§2.0) : si elles ne cohabitent pas, N5 à N7 exigent deux sessions Windows ou deux PC.
9. **[Point ouvert] Noms réservés** pour le nom d'un espace (W-a) : aucun traitement trouvé.
10. **Ordre conseillé** pour la prochaine recette humaine : section 0 (si espace existant), 1 à 3, N13 (remplace 62),
    9, 10, 7, 8 (avec 25 mises à jour), N2, N3, N4, N5 (deux profils), N9, N12, puis le reste ; N8 seulement si un
    second PC est disponible.
