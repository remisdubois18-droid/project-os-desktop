# Vérification sous Windows — exécutions hébergées et recette humaine Windows 11

Mis à jour le 2026-10-17 (chantier CH-V, décision 12B). Libellés relevés dans le code de `b50cb240` de
`claude/cool-curie-c6snmd`, inchangés à `c1ceb05e` (seuls changent les droits NTFS, le verrou du point et les retraits
propres au poste, sans libellé cité ici) et à `cbc6e4e1`, tête du 2026-10-17 (aucun changement de `src/` après
`c1ceb05e`) ; version `0.9.0` dans `package.json`. Ce
document remplace l'ancienne « option A » (recette 0.7.0, installateurs `95d065a` et `09cba6d` périmés) et l'ancienne
« option B » rédigée avant l'autorisation des exécutions hébergées.

Documents liés, sans doublon :

| Document | Rôle |
|---|---|
| ce document | ce que les exécutions hébergées couvrent ; **protocole humain sur un poste** (machine virtuelle Windows 11, compte standard, Office, micro réel), pas à pas |
| `docs/VERIFICATION_DEUX_PC.md` | protocole humain **à deux postes** (UC-42) |
| `docs/VERIFICATION_WINDOWS_CHECKLIST.md` | grille de verdict : une ligne par étape, PASS / FAIL, à remettre à la coordination |
| `docs/RECETTE_WINDOWS_AGENT.md`, `docs/RECETTE_WINDOWS_REPRISE.md` | recettes confiées à un agent sur un poste Windows (historique 2026-10-02 au 2026-10-12) ; leurs verdicts `HUMAIN` sont repris ici |

## 1. Cadre et décisions

- **Confirmé (décisions du propriétaire)** : GitHub Actions Windows pour les essais automatiques et machine virtuelle
  Windows 11 locale pour l'installateur, l'audio et la recette humaine (6A+B, 2026-10-15) ; recette humaine sous
  Windows 11 **après** la qualification de l'installateur (12B) ; aucune signature, diffusion de test restreinte (7A) ;
  chaque exécution Windows facturable attend l'accord du propriétaire (`DECISIONS.md`, R-53 ; R-FONC004-WINDOWS a
  remplacé, dans sa portée, l'interdiction historique des Actions H-06/R-10).
- **Règle de recette** : le propriétaire exécute et juge. Un résultat automatisé vert ne coche aucune ligne humaine ;
  « NON FAIT » ne vaut pas PASS. Aucun espace, aucune sauvegarde ni aucun fichier réel du propriétaire n'est utilisé :
  uniquement des données fictives créées pour la recette.
- **Hors de ce protocole** : exécution des extensions à code sous Windows (activation fermée, 10 cas natifs X4 non
  testés : `chantiers/CORR-WIN-X4.md`) ; lecteur ONE (non activé sous Windows) ; fournisseurs d'assistants et de
  transcription externes réels (jamais essayés, aucun compte réel n'est requis ici) ; lecteurs ODB et Access.

## 2. Ce que les exécutions hébergées couvrent déjà (ne pas refaire)

Source : `.github/workflows/recette-windows.yml`, `docs/STATUS.md` (ligne « Qualification Windows par GitHub Actions »).
Machine : `windows-2022` (Windows Server 2022), **compte administrateur intégré**, jetable, sans session humaine.

| Étendue (job) | Ce qui est exécuté | Dernier résultat consigné |
|---|---|---|
| `tests` | contrôle des types, frontières, Vitest sous Node 24.21.0, rejeu sous le Node d'Electron des essais de retrait de fichiers en lecture seule | run 38980506888 sur `644fd500` (2026-10-16 23 h 16 → 2026-10-17 0 h 23 UTC) : **réussi** ; Vitest 4 485 réussis, 211 ignorés, 0 échec (443 fichiers réussis, 8 ignorés) ; rejeu sous le Node d'Electron 72 réussis, 1 ignoré. Avant : run 38973630195 sur `b50cb240` en échec de l'étape Vitest, un seul essai en échec annoté (`tests/integration/hosting.test.ts:395`, MC11-O-7, verrou du point après un démarrage lent ; 4 482 réussis, 1 échec selon `STATUS.md`), corrigé par `9f123cb5`, inclus dans `644fd500` ; run 38948936384 sur `1ddaf658` : 3 échecs (WebDAV `ECONNRESET`, mémoire du transport, essai ACL d'un refus explicite), non reproduits depuis `d22bb401`, `b0815acc`, `bdaa89df` |
| `e2e-sources` | parcours Playwright sur l'application construite depuis les sources | réussi aux runs 38948936384, 38973630195 et 38980506888 (137 réussis, 5 ignorés) |
| `installateur` | `dist:win`, installation silencieuse `/S` par utilisateur (`%LOCALAPPDATA%\Programs\Project OS`), comparaison de `app.asar` construit et installé, fusibles, parcours e2e sur l'application installée, désinstallation silencieuse | réussi aux mêmes runs (132 réussis, 10 ignorés) ; run 38980506888 : désinstallation silencieuse avec code de sortie 0, exécutable absent ensuite (« `[recette] uninstall exit=0` », « `install folder still present: False` », qui ne teste que `Project OS.exe` : traces restantes non contrôlées) ; l'installateur construit n'est jamais publié (en-tête du workflow) |

Lecture par l'API GitHub le 2026-10-17 vers 0 h 45 UTC : conclusions des jobs, annotations et, pour le run
38980506888, fin des journaux des trois jobs (résumés Vitest et Playwright cités ci-dessus). Pour les runs plus
anciens, les nombres viennent de `STATUS.md`.

**Point ouvert — condition de 12B.** 12B place la recette humaine « après la qualification de l'installateur ».
Lecture proposée par ce document, à confirmer par le propriétaire : recette hébergée complète verte (les trois jobs)
sur la révision à recetter, et installateur de la recette rapproché du job `installateur` de cette révision (§3,
point 8, et H1.10). État au 2026-10-17 vers 0 h 45 UTC :

- **Vérifié** : `644fd500` la remplit (run 38980506888, les trois jobs réussis).
- **Vérifié** : le code change encore après `644fd500` : `src/backend/modules/sync/reduced.ts`, `station.ts`,
  `src/backend/sync-server/authority.ts`, `src/backend/util/acl.ts` (commits `1633b23a`, `a7811a2b`), et la
  construction de l'installateur `scripts/dist-win.mjs` (`2c1716a4`). La tête `cbc6e4e1` ne change ensuite que le
  registre.
- **Vérifié** : la recette demandée sur `2a2dde1c` n'a pas démarré. Run 38986356989 (2026-10-17, 0 h 26 UTC) : job
  « Demande de recette » en échec sans exécution, annotation « The job was not started because recent account
  payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in
  your settings » ; les trois autres jobs sont sautés. Cause :
  facturation du compte GitHub, à régulariser par le propriétaire avant toute nouvelle recette hébergée.
- **Point ouvert** : recetter `644fd500`, ou attendre une recette verte sur `2a2dde1c` ou une révision plus récente.
  Décision du propriétaire ou de la coordination.

Ce que ces parcours **prouvent sous Windows Server** (à ne pas rejouer à la main) : les parcours fonctionnels décrits
par `tests/e2e/*.spec.ts` (espaces, projets, vues, méthodes, documents générés et versions, connecteurs par fichier,
réunions, enregistrement avec micro simulé, comptes et droits, synchronisation entre **deux instances d'un même
poste**, copies partielles et invitées, conflits, déménagement et sortie), l'installation silencieuse par utilisateur,
l'exécutable installé identique au code construit, le trousseau du système (DPAPI) du compte du runner
(`vault.spec.ts`, parcours empaqueté). Les parcours ignorés sous Windows ou sur l'application installée le sont avec
motif (`test.skip` : ONE et ODB réservés à Linux, aiguillages de développement, moteur de transcription factice).

Ce qu'ils **ne peuvent pas prouver** (d'où le protocole humain) :

| Limite de l'exécution hébergée | Vérifié dans |
|---|---|
| Windows Server 2022 et compte administrateur, jamais Windows 11 ni un compte standard | workflow (commentaire d'en-tête) |
| Installation silencieuse : ni pages de l'installateur, ni SmartScreen / Smart App Control, ni menu Démarrer | workflow (`/S`) |
| Dialogues natifs remplacés par des réponses programmées (`showOpenDialog`, `showSaveDialog`) | `tests/e2e/documents-exemple.spec.ts`, `save-dialog.spec.ts` |
| Ouverture dans l'éditeur remplacée (`shell.openPath`) : aucun Word, Excel ni PowerPoint | `tests/e2e/documents.spec.ts` |
| Micro simulé par un fichier WAV (`--use-file-for-fake-audio-capture`) | `tests/e2e/recordings-micro.spec.ts` |
| Transcription locale : moteur **factice** sur les sources, parcours ignoré sur l'application installée ; le moteur réel n'est contrôlé qu'en présence de fichiers | `tests/e2e/local-stt.spec.ts`, `scripts/check-package.mjs` |
| Deux instances sur un même poste, boucle locale : ni réseau réel, ni pare-feu, ni HTTPS entre machines | `docs/VERIFICATION_DEUX_PC.md` §a |
| Historique du presse-papiers (Win+V), mise à l'échelle, veille | aucun essai |

## 3. Préparation (une fois)

**Proposition** (réglages de la machine au choix du propriétaire ; licences Windows et Office à sa charge, aucune
n'est fournie par le projet) :

1. **Machine virtuelle Windows 11 x64** (l'installateur est construit pour x64 seulement : `arch: [x64]` ; hyperviseur au choix), environ 8 Go de mémoire et 4 processeurs virtuels, sans
   accélération graphique particulière (profil « poste bureautique » de R-34). Noter : hyperviseur, mémoire, nombre de
   processeurs, processeur de l'hôte, numéro de build (`winver`).
2. **Instantané** de la machine avant toute installation de Project OS (retour à l'état propre entre deux essais).
3. **Deux comptes locaux** : un compte administrateur pour préparer la machine seulement ; un **compte standard**
   « recette » pour toute la recette. Contrôle, dans une invite de commandes du compte « recette » :
   `whoami /groups | findstr S-1-5-32-544` → **aucune ligne** (le compte n'est pas membre des Administrateurs ; l'identifiant
   S-1-5-32-544 ne dépend pas de la langue de Windows).
4. **Aucune version antérieure de Project OS sur le poste** : dans le compte « recette », ni « Project OS » dans
   Paramètres → Applications → Applications installées (Windows), ni dossier `%LOCALAPPDATA%\Programs\Project OS`, ni
   dossier `%APPDATA%\Project OS` (réglages du poste, dont le dernier espace ouvert). C'est le cas d'une machine
   virtuelle neuve. **Pourquoi** (vérifié dans le code) : au démarrage, Project OS **rouvre seul le dernier espace
   utilisé** (`lastWorkspace` des réglages : `src/main/main.ts`, `src/backend/app/backend-app.ts`) et, si cet espace
   vient d'une version antérieure, **le met à jour** après une sauvegarde de sécurité dans son dossier
   `files\backup\auto` (`src/backend/workspace/manager.ts`, fenêtre « Mise à jour de l’espace ») ; un espace mis à jour
   ne s'ouvre plus avec la version antérieure (« Cet espace a été créé ou modifié par une version plus récente du
   logiciel. Mettez le logiciel à jour pour l’ouvrir. », `src/backend/db/migrations.ts`), et une sauvegarde faite par
   0.9.0 ne se restaure pas non plus avec elle (« Cette sauvegarde provient d’une version plus récente du logiciel … »,
   `src/backend/modules/backup/archive.ts`). **Si une version antérieure a servi sur ce poste** (cas possible de PC A,
   `VERIFICATION_DEUX_PC.md` c)1) : avant d'installer 0.9.0, avec l'ancienne version, faire une sauvegarde
   (« Sauvegarde et restauration » → « Créer une sauvegarde… ») et une copie du dossier de chaque espace à garder
   (Explorateur, application fermée), puis « Changer d’espace » et quitter. Au démarrage suivant, aucun espace n'est
   alors rouvert : « Changer d’espace » appelle `workspace.close`, et la fermeture d'un espace efface le dernier espace
   des réglages (`closeWorkspace` : `lastWorkspace = null`, `src/backend/app/backend-app.ts`). **Vérifié** dans le code
   actuel et dans celui des installateurs 0.7.0 (`95d065a` et `09cba6d` : `backend-app.ts` l.373-379,
   `src/renderer/shell/WorkspaceLayout.tsx`) ; **hypothèse** pour les autres versions antérieures, 0.8.0 comprise
   (révisions de construction non relevées ici). Si la fenêtre « Mise à jour de l’espace » s'ouvre quand même sur un espace non voulu :
   « Annuler l’ouverture » tant que ce bouton est proposé (ensuite : « Mise à jour en cours : ne fermez pas
   l’application. ») ; l'accueil dit alors « Réouverture du dernier espace annulée à votre demande : l’espace n’a pas été
   modifié. … » (`src/renderer/shell/OpeningOverlay.tsx`, `Welcome.tsx`). La mise à jour d'un espace ancien ne se fait
   que sur une copie, en H12.
5. **Microsoft 365 / Office** (Word, Excel, PowerPoint) activé pour le compte « recette » ; noter la version
   (Word → Fichier → Compte).
6. **Dossier Documents non redirigé** : Project OS propose ses espaces sous le dossier Documents de Windows
   (`app.getPath('documents')`, `src/main/main.ts`). Ce dossier peut être redirigé, par exemple par la sauvegarde des
   dossiers de OneDrive proposée à la connexion d'Office (Windows) : il est alors sous `…\OneDrive\Documents` et les
   espaces fictifs partiraient dans le nuage. Vérifier dans OneDrive (paramètres de sauvegarde des dossiers, Windows)
   que Documents n'est pas sauvegardé pour le compte « recette » ; sinon, désactiver cette sauvegarde dans la machine
   de recette, ou le noter. Dans tous les cas, les chemins de ce document sous `Documents` désignent le dossier
   **relevé en H2.1**, jamais un `%USERPROFILE%\Documents` supposé.
7. **Micro réel** relié à la machine virtuelle (passage du périphérique de l'hôte) ; noter le modèle et le chemin
   (USB transmis, entrée audio de l'hyperviseur…). Un casque suffit.
8. **Installateur** `Project-OS-Setup-0.9.0.exe` de la révision désignée par la coordination. Le workflow hébergé ne
   publie jamais l'installateur qu'il qualifie (« aucun installateur déposé en artefact », en-tête de
   `.github/workflows/recette-windows.yml`) : celui de la recette est **reconstruit à part**, sur un poste Windows de
   développement (`npm.cmd run fetch:local-stt` puis `npm.cmd run dist:win`) ou dans une session Cloud (annexe B). Ce
   n'est donc **pas** le binaire qualifié par le job `installateur`. Relever son empreinte :
   `Get-FileHash .\Project-OS-Setup-0.9.0.exe -Algorithm SHA256` et la comparer à celle publiée avec la demande de
   recette. Copier le fichier dans `C:\Users\Public\Recette\`. Rapprochement avec le job hébergé : H1.10 (empreinte de
   `app.asar` installé).
9. Relever, sans le modifier : `Get-ItemProperty HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem -Name LongPathsEnabled`
   (lecture seule, permise au compte standard).
10. Préparer un **fichier audio fictif** (§H7) et le texte de référence de l'annexe A, imprimé ou sur un autre écran.

Notation des étapes : chaque ligne porte un numéro (`H1.2`…). **Écart, règle générale (« G »)** : capture d'écran,
message exact recopié, numéro d'étape, heure ; ne pas réessayer plus d'une fois ; ne rien corriger ; continuer avec
l'étape suivante si elle ne dépend pas de celle-ci, sinon noter « BLOQUÉ ». Les libellés entre « » sont ceux du code
(fichiers cités sous chaque section) ; les libellés **de Windows ou d'Office** ne sont pas vérifiables dans le dépôt et
peuvent varier selon la version : ils sont signalés « (Windows) ».

## H1. Installateur et premier lancement (UC-01)

Libellés vérifiés dans : `electron-builder.yml` (`nsis`), `build/installer.nsh`, `src/main/main.ts`,
`src/renderer/shell/Welcome.tsx`, `src/renderer/shell/menu/MenuModelChoice.tsx`.

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H1.1 | Compte « recette » : double-clic sur `C:\Users\Public\Recette\Project-OS-Setup-0.9.0.exe` | Installateur non signé : un avertissement de Windows est possible (Windows) | Texte exact et boutons proposés ; état de Smart App Control (Sécurité Windows → Contrôle d'applications et du navigateur) (Windows) | Si Smart App Control **bloque** sans contournement : FAIL documenté, donnée pour `coordination/DOSSIER_SIGNATURE.md` (décision 7A) ; ne changer son réglage que sur décision du propriétaire |
| H1.2 | Si SmartScreen : « Informations complémentaires » → « Exécuter quand même » (Windows) | L'installateur assisté s'ouvre (`oneClick: false`) | Langue des pages | G |
| H1.3 | Page du mode d'installation, si elle s'affiche (assistant d'electron-builder, `perMachine: false`) : choisir l'installation **pour l'utilisateur courant seulement** | Aucune demande d'élévation (UAC) | Libellé exact des deux choix (texte d'electron-builder, non vérifié dans le dépôt) ; noter si une invite UAC apparaît | Invite UAC pour le choix « utilisateur courant » : FAIL |
| H1.4 | Page du dossier (`allowToChangeInstallationDirectory: true`) : garder le dossier proposé → boutons d'installation puis de fin de l'assistant (libellés de l'installateur) | Installation terminée | Dossier proposé (attendu `%LOCALAPPDATA%\Programs\Project OS`, comme relevé par le workflow) ; durée | G |
| H1.5 | Vérifier menu Démarrer et Bureau | Raccourcis « Project OS » présents (`createStartMenuShortcut`, `createDesktopShortcut`, `shortcutName: Project OS`) | — | G |
| H1.6 | Lancer « Project OS » depuis le menu Démarrer | Écran d'accueil : titre « Project OS », cadres « Créer un espace de travail » et « Ouvrir un espace existant » ; pied « Project OS 0.9.0 · fonctionne hors ligne · nom de produit provisoire » ; aucune connexion demandée | Temps jusqu'à l'affichage | Fenêtre absente : relancer une fois ; si une boîte « Project OS n’a pas pu démarrer » s'affiche, recopier son texte |
| H1.7 | Menu « Aide » → « À propos de Project OS » | Boîte « Project OS 0.9.0 », « Gestion de projets locale et configurable. Nom de produit provisoire. » | — | Version différente : FAIL (mauvais installateur) |
| H1.8 | Double-cliquer une seconde fois sur le raccourci, application ouverte | Une seule fenêtre : l'existante revient au premier plan (instance unique, `requestSingleInstanceLock`) | — | Deux fenêtres : FAIL |
| H1.9 | Relancer l'installateur (application fermée) | Avertissement « Une installation existante de Project OS a été trouvée : … Continuer la désinstallera avant d'installer cette version (vos données personnelles sont conservées). Continuer ? » (`build/installer.nsh`) | Choisir « OK » ; noter la suite | Aucun avertissement : ÉCART (comportement interactif de `customInit` non vérifié jusqu'ici) |
| H1.10 | PowerShell du compte « recette » : `Get-FileHash "$env:LOCALAPPDATA\Programs\Project OS\resources\app.asar" -Algorithm SHA256` | Une empreinte de 64 caractères hexadécimaux | Empreinte ; comparaison, faite par la coordination, avec la valeur `built=` de la ligne `[recette] app.asar built=… installed=…` du job hébergé `installateur` **de la même révision** (étape « Silent per-user installation » de `recette-windows.yml`) | Valeurs différentes, ou aucun job de cette révision : ÉCART noté, sans bloquer la suite ; le lien entre l'installateur recetté et l'installateur qualifié n'est alors **pas établi** (construction reproductible d'un poste à l'autre non prouvée : hypothèse) |

La désinstallation se fait en fin de recette (H13).

## H2. Espace, compte standard, droits NTFS, chemins longs (UC-01, UC-02, UC-16, UC-37)

Libellés vérifiés dans : `src/renderer/shell/Welcome.tsx`, `WorkspaceLayout.tsx`, `menu/MenuModelChoice.tsx`,
`menu/model.ts`, `src/core/ui/templates.ts`, `src/renderer/features/projects/NewProjectWizard.tsx`, e2e
`tranche1.spec.ts`, `src/backend/workspace/fs-failure.ts`, `src/backend/util/acl.ts`.

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H2.1 | « Nom de l’espace » = `Recette 0.9` ; garder « Dossier de l’espace » proposé ; « Votre nom » = `Recette` → « Créer l’espace » | Menu latéral « Espace » : « Recette 0.9 » ; dossier proposé sous `<Documents>\Project OS\` (`<Documents>` : dossier Documents de Windows, redirection comprise, §3 point 6) | **Chemin complet proposé**, recopié : c'est « le dossier de l'espace » de H2.6, H6.9 et H13.1 ; s'il passe par `OneDrive`, le noter | G |
| H2.2 | Cadre « Choisissez votre menu » → « Choisir « Complet » » | Groupes du menu : « Travail », « Réunions », « Documents », « Équipe », « Réglages », puis « Autres rubriques » ; en bas « Toutes les rubriques », « Aide », « Personnaliser le menu » | — | G |
| H2.3 | « Nouveau projet » → « Méthode simple » → « Continuer » → « Nom du projet » = `Essai` → « Créer le projet » | En-tête « Méthode simple · v1.3.0 » | — | G |
| H2.4 | Onglet « Actions » → « + Action » → « Titre » = `Première action`, « Échéance » = aujourd'hui → « Créer » ; onglet « Kanban » : glisser A-1 vers « En cours » | A-1 dans la colonne « En cours » | Fluidité du glisser à la souris | G |
| H2.5 | Fermer complètement (Fichier → « Quitter ») puis relancer | « Recette 0.9 » rouvert seul ; A-1 « En cours » ; onglet « Historique » : nom « Recette » et « À faire → En cours » | — | G |
| H2.6 | Invite de commandes du compte « recette » : `icacls "%APPDATA%\Project OS"` puis `icacls "<dossier de l'espace relevé en H2.1>"` | Durcissement CH-102 (`/inheritance:r`, `/grant:r` compte courant et SYSTEM, puis retrait de toute autre attribution : `src/backend/util/acl.ts`) : seulement le compte « recette » et SYSTEM (nom affiché par Windows, par exemple `AUTORITE NT\Système`), en contrôle total `(OI)(CI)(F)` ; aucune ligne pour les Administrateurs (`BUILTIN\Administrateurs`, Windows) | Sortie complète des deux commandes (copie masquée du nom de compte si elle est publiée) ; menu « Journal » de l'espace : ligne « Droits NTFS durcis » et, s'il y en a, « Accès retiré à : … » | Une autre entrée (Administrateurs, Utilisateurs…) : FAIL, à joindre à `securite/SEC102_ACL_NTFS.md` (sur `windows-2022`, compte administrateur, `BA` restait attribué avant le retrait ajouté les 15 et 16 octobre ; un poste ordinaire sous compte standard n'a jamais été relevé) |
| H2.7 | Menu latéral « Autres rubriques » → « Coffre des secrets » (ou « Toutes les rubriques » → « Coffre des secrets » → « Ouvrir ») | Badge « Trousseau du système » ; « Les secrets du poste (clés des fournisseurs, clés des sauvegardes automatiques) sont chiffrés par le trousseau du système. » ; aucune bannière « Le durcissement des droits NTFS … a échoué » | — | Badge « Aucun coffre » ou bannière NTFS : FAIL (message exact) |
| H2.8 | « Changer d’espace » → créer un espace dont le **chemin complet** fait environ 238, puis 250, puis 333 caractères (dossiers imbriqués sous `C:\R\`) | Création réussie, ou refus lisible « L’espace n’a pas pu être créé dans ce dossier. … » (au-delà de 200 caractères, la phrase peut citer la longueur et conseiller un emplacement plus proche de la racine) ; jamais « Erreur interne inattendue » | Valeur de `LongPathsEnabled` (§3) ; message exact pour chaque longueur ; dossiers laissés après un refus | « Erreur interne inattendue » ou fenêtre figée : FAIL |
| H2.9 | Dans l'espace de 238 caractères, si créé : « Nouveau projet », une action, fermer, relancer | Espace rouvert, données présentes | — | G |
| H2.10 | Créer un espace `Essai accentué été` dans un dossier `Dossier avec espaces éèà` créé sous le dossier Documents relevé en H2.1 ; un projet ; relancer | Rouvert, données présentes | — | G |

## H3. Word réel (UC-23, UC-25, UC-26, UC-27, UC-28)

Libellés vérifiés dans : `src/renderer/features/studio/StudioPage.tsx`, `PackDialogs.tsx`,
`src/renderer/features/documents/TemplatesPage.tsx`, `TemplateView.tsx`, `GenerateDialog.tsx`, `DocumentsTab.tsx`,
`DocumentView.tsx`, `common.ts`, `src/core/documents/wordml.ts` (marqueur surligné en jaune), e2e
`documents.spec.ts`, `documents-exemple.spec.ts`. Méthode d'exemple : `docs/exemples/exemple-methode-documentaire.json`
(exemple non validé, copié dans `C:\Users\Public\Recette\`).

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H3.1 | Espace « Recette 0.9 » : menu « Méthodes » → « Importer un pack… » → « Parcourir… » (dialogue Windows) → `exemple-methode-documentaire.json` → « Lire le pack » → « Importer » | Message « Méthode importée : Méthode simple — exemple documentaire v1.0.0 » | Le dialogue d'ouverture est celui de Windows (H10) | G |
| H3.2 | Word : nouveau document, deux lignes `Projet : {{projet}}` et `Rédacteur : {{redacteur}}` ; enregistrer `Modèle recette.docx` dans Documents | Fichier enregistré | — | — |
| H3.3 | « Modèles de documents » → « Importer un modèle… » → « Parcourir… » → `Modèle recette.docx` ; « Destination » : « Modèle privé… » ; « Méthode » = « Méthode simple — exemple documentaire (1.0.0) », « Type de document » = « Document » ; laisser cochée « Retirer les métadonnées identifiantes de la copie … » | Avant l'import : « 2 emplacement(s) détecté(s). » ; « Seront retirées de la copie : … » (auteur posé par Word) ; avertissement « Retirer les métadonnées ne rend pas le modèle anonyme … » | Liste exacte des métadonnées signalées | G |
| H3.4 | « Importer » ; dans le modèle : « Donnée pour « projet » » = « Projet — Nom », « Donnée pour « redacteur » » = « Document — Rédacteur » → « Enregistrer les correspondances » → « Publier la version 1 » | « Toutes les correspondances sont valides … » puis « Publiée v1 » | — | G |
| H3.5 | « Nouveau projet » → « Méthode simple — exemple documentaire » → « Continuer » → `Recette Word` → « Créer le projet » ; onglet « Documents » → « Générer un document » → « Générer » | DOC-1, « Version 1 » ; valeur absente signalée « Document — Rédacteur » | — | G |
| H3.6 | « Ouvrir pour modifier » | Message « Document ouvert dans l’éditeur du poste » ; **Word s'ouvre** sur le document : « Projet : Recette Word » et « [Valeur absente : Document — Rédacteur] » **surligné en jaune** ; aucune proposition de réparation | Word → Fichier → Informations : auteur et société (attendu : vides, métadonnées retirées) | Réparation proposée par Word : FAIL (texte exact) ; autre logiciel ouvert : noter lequel (association de fichiers) |
| H3.7 | Dans Word, remplacer « Recette Word » par `Recette Word modifiée`, enregistrer **sans fermer Word** ; revenir dans Project OS ; « Vérifier les fichiers modifiés » | Soit « DOC-1 : modification hors application enregistrée comme version 2 », soit « Vérification faite : aucune nouvelle version enregistrée. Une copie encore ouverte ou verrouillée dans l’éditeur du poste n’a pas pu être relue … » | **Lequel des deux** (verrou de Word) | Autre message ou erreur : FAIL |
| H3.8 | Fermer Word ; revenir dans Project OS (le retour dans la fenêtre relance la vérification) ; si besoin « Vérifier les fichiers modifiés » | Tableau « Versions » : v2 « Modifiée hors application » ; écart « projet » présenté (« Modifiée dans le document »), sans correction automatique | — | Pas de v2 après fermeture de Word : FAIL |
| H3.9 | Ligne v1 → « Consulter » | « Version ouverte en consultation (lecture seule) » ; Word ouvre la v1 | Word indique-t-il « lecture seule » ? Une modification peut-elle être enregistrée sur ce fichier ? | v1 modifiable et modifiée sur disque : FAIL |
| H3.10 | « Modèles de documents » → cadre « Modèles fournis (exemples modifiables) » → « Aperçu » de « Note (modèle générique) » → « Ajouter à mes modèles » | « Modèle ajouté à l’espace : Note (modèle générique) (copie modifiable, sans association) » ; fiche « Sans rattachement » | — | G |
| H3.11 | Fiche du modèle, cadre « Association » : « Méthode » = « Méthode simple — exemple documentaire (1.0.0) », « Type de document » = « Document » → « Associer » ; relier chaque « Donnée pour « … » » à une donnée proposée → « Enregistrer les correspondances » → « Publier la version 1 » ; projet « Recette Word » → « Générer un document » avec ce modèle → « Ouvrir pour modifier » | Word ouvre **sans réparation** ; Fichier → Informations : ni auteur ni société | Données choisies pour chaque emplacement | Réparation ou auteur présent : FAIL |
| H3.12 | Facultatif : Word → Enregistrer sous « Modèle Word (*.dotx) » (Office) **dans Documents** → importer, relier, publier, générer, « Ouvrir pour modifier » | Word ouvre un document `.docx` (barre de titre), sans réparation | Nom affiché dans la barre de titre | G |
| H3.13 | Facultatif : même essai en « Texte OpenDocument (*.odt) » (Office) | Ouverture sans erreur | Nombre d'emplacements détectés (Word peut couper `{{…}}`) ; logiciel qui ouvre | G |

## H4. Excel réel (UC-23, UC-26, UC-39)

Libellés vérifiés dans : `src/core/spreadsheets/xlsx-template.ts` (marqueur sans surlignage, formules jamais
remplacées), `src/renderer/features/documents/ExportViewAction.tsx`, `src/main/shell-handlers.ts`
(`showOverwriteConfirmation` sous Windows), `src/renderer/features/connectors/ConnectionForm.tsx`, `labels.ts`, e2e
`connectors.spec.ts`, `save-dialog.spec.ts`.

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H4.1 | Excel : A1 `Projet`, B1 `{{projet}}` ; A2 `Rédacteur`, B2 `{{redacteur}}` ; A3 `Calcul`, B3 `=1+1` ; colonne A en gras ; enregistrer `Classeur recette.xlsx` ; fermer Excel | — | — | — |
| H4.2 | Importer `Classeur recette.xlsx` comme en H3.3–H3.4 (même méthode, même type, mêmes données) ; publier ; « Recette Word » → « Générer un document » → « Modèle » = « Classeur recette (v1, Document) » → « Générer » → « Ouvrir pour modifier » | Excel s'ouvre **sans réparation** ; B1 = « Recette Word » ; B2 = « [Valeur absente : Document — Rédacteur] » (non surligné) ; B3 affiche 2, la barre de formule montre `=1+1` ; colonne A en gras | — | Réparation, formule perdue ou gras perdu : FAIL |
| H4.3 | Dans Excel : B1 → `Recette Word modifiée`, enregistrer, fermer ; revenir dans Project OS | Nouvelle version « Modifiée hors application » — **ou** message disant que la relecture n'est pas possible | **Lequel** (conservation par Excel des repères de relecture non vérifiée) | Erreur ou blocage : FAIL |
| H4.4 | Projet « Essai » → onglet « Actions » → « Exporter… » → « Format » = « Classeur Excel (.xlsx) » → « Choisir l’emplacement et exporter » → dialogue Windows, nom proposé, Documents → Enregistrer ; ouvrir dans Excel | « Vue exportée : … ligne(s), … colonne(s) — <chemin> » ; Excel **sans réparation** ; en-têtes puis A-1 ; aucune formule | — | G |
| H4.5 | Même export en « Classeur ODF (.ods) » puis « Valeurs séparées par « ; » (.csv) » ; ouvrir chacun par double-clic | `.ods` ouvert sans erreur ; `.csv` : une colonne par champ, accents corrects | Logiciel qui ouvre chaque fichier | Accents altérés dans le `.csv` : FAIL |
| H4.6 | Refaire l'export `.xlsx` vers le **même** fichier ; le dialogue Windows demande s'il faut remplacer → « Oui » (Windows) | Le dialogue Windows pose la question (`showOverwriteConfirmation`) ; message « Vue exportée : … ; fichier existant remplacé — <chemin> » (EC-51 traité par R-41 : l'ancien refus « Un fichier porte déjà ce nom … » ne doit plus apparaître) | Texte exact de la question de Windows | Aucune question de Windows, ou refus de Project OS : FAIL |
| H4.7 | Facultatif (UC-39) : Excel, feuille `Suivi` ; ligne 1 `Référence`, `Titre`, `Statut`, `Calcul` en gras ; ligne 2 : `A-1`, `Première action`, `À faire`, `=1+1` ; enregistrer `suivi-essai.xlsx`, fermer. « Connecteurs » → « Nouvelle connexion » → « Nom de la connexion » = `Classeur essai`, « Genre de connecteur » = « Tableur d’échange (CSV ou Excel) », « Emplacement du fichier » = « Sur ce poste », projet « Essai » → « Fichier existant… » → `suivi-essai.xlsx` ; « Feuille synchronisée » = « Suivi » ; décocher « Synchroniser « … » » pour tout sauf Titre et Statut → « Créer la connexion » → « Analyser la synchronisation » → « Appliquer la synchronisation » ; rouvrir dans Excel | L'analyse cite la feuille « Suivi » et « Une cellule qui contient une formule n’est jamais remplacée » ; « Synchronisation de « Classeur essai » appliquée » ; Excel **sans réparation**, formule et gras conservés | Valeurs écrites dans « Statut » ; maîtres proposés par défaut | Réparation ou formule remplacée : FAIL |
| H4.8 | Facultatif (UC-39) : A-1 a une échéance (H2.4) ; « Connecteurs » → « Nouvelle connexion » → « Nom de la connexion » = `Agenda essai`, « Genre de connecteur » = « Agenda (ICS) », « Sens de l’agenda » = « Agenda sortant (Project OS vers fichier) », « Emplacement du fichier » = « Sur ce poste », projet « Essai » → « Nouveau fichier… » → `agenda-essai.ics` dans Documents → « Créer la connexion » → « Analyser la synchronisation » → « Appliquer la synchronisation » ; ouvrir le fichier avec Outlook ou l'application Calendrier (Windows) | « Synchronisation de « Agenda essai » appliquée » ; l'échéance de A-1 apparaît en événement **journée entière** à la bonne date (`DTSTART;VALUE=DATE`, `src/core/connectors/ics.ts`) | Logiciel utilisé ; demande d'un compte par l'agenda | Date décalée ou heure affichée : FAIL |

## H5. PowerPoint réel (UC-23, UC-26)

Libellés vérifiés dans : `src/core/presentations/drawingml.ts`, `TemplatesPage.tsx`.

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H5.1 | PowerPoint : une diapositive avec une zone de texte `{{projet}}` → `Présentation recette.pptx` ; importer (H3.3), relier « projet » → « Projet — Nom », publier ; « Recette Word » → générer avec ce modèle → « Ouvrir pour modifier » | « 1 emplacement(s) détecté(s). » ; PowerPoint ouvre **sans réparation** ; la diapositive affiche « Recette Word » | Nombre d'emplacements détectés (PowerPoint peut couper le texte) | Réparation : FAIL |

## H6. Micro réel et accord avant capture (UC-30 ; R-31)

Libellés vérifiés dans : `src/renderer/features/recordings/RecordingsPage.tsx`, `MeetingRecordingPanel.tsx`,
`src/renderer/features/meetings/MeetingsTab.tsx`, e2e `recordings-micro.spec.ts`. Règle vérifiée : rien n'est
enregistré sans accord, un indicateur est visible pendant la capture, on peut toujours arrêter.

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H6.1 | Projet « Essai » → onglet « Réunions » → « Planifier une réunion » → « Objet » = `Réunion enregistrée` → « Planifier » ; ouvrir R-1 | Panneau « Enregistrement » : « Aucun accord d’enregistrement en vigueur » ; « Démarrer l’enregistrement » **inactif** | Icône du micro de Windows dans la zone de notification (attendu : absente) | G |
| H6.2 | Menu « Enregistrements » | Cadres « Conservation — Audio des enregistrements » et « Conservation — Transcriptions » : « Règle en vigueur : aucune (rien n’est supprimé) » | — | G |
| H6.3 | Cadre « Notice aux participants » : « Finalité » = `Essai de recette`, « Responsable », « Destinataires (dont un moteur de transcription externe, s’il est utilisé) », « À qui s’adresser » (valeurs fictives) → « Enregistrer la notice » | Aucun message d'erreur ; texte conservé | — | G |
| H6.4 | « Choisir une réunion » : « Projet » = « Essai », « Réunion » = « R-1 — Réunion enregistrée » | Cadre « Réunion « Réunion enregistrée » », notice affichée ; « Accorder l’enregistrement » inactif tant que la case n'est pas cochée | — | G |
| H6.5 | Cocher « Les participants ont reçu l’information ci-dessus » → « Accorder l’enregistrement » | « Enregistrement accordé le <date> par Recette » | — | G |
| H6.6 | Projet « Essai » → « Réunions » → R-1 → « Démarrer l’enregistrement » ; parler dix secondes | « ● Enregistrement en cours — 00:10 — … Ko écrits », le compteur avance | Icône du micro de Windows (attendu : présente) | « Micro indisponible ou refusé : … » : noter le message ; Paramètres → Confidentialité et sécurité → Microphone → autoriser l'accès des applications de bureau (Windows) ; recommencer une fois |
| H6.7 | « Pause », attendre cinq secondes | « ❚❚ Capture en pause (micro coupé) » ; compteur arrêté | **L'icône du micro de Windows reste-t-elle affichée pendant la pause ?** | G |
| H6.8 | « Reprendre », parler cinq secondes → « Arrêter et conserver » | Indicateur disparu ; fiche « capture-<date>.webm — … Ko — importé le … par Recette » ; « Aucun moteur de transcription activé (section « Fournisseurs »). La transcription reste facultative. » | Icône du micro (attendu : disparue) | G |
| H6.9 | Explorateur : `<dossier de l'espace relevé en H2.1>\files\recordings\<dossier de la réunion>\` → glisser le `.webm` dans Microsoft Edge ; écouter | Voix d'avant et d'après la pause, rien de la pause | Qualité à l'oreille (bonne, acceptable, mauvaise) | Son absent ou pause enregistrée : FAIL |
| H6.10 | « Démarrer l’enregistrement », attendre trois secondes → « Abandonner » | Aucune nouvelle fiche ; icône du micro disparue | — | G |
| H6.11 | « Démarrer l’enregistrement », parler dix secondes ; Gestionnaire des tâches → « Project OS » → « Fin de tâche » (Windows) ; relancer, revenir à R-1 | Bandeau « Capture interrompue le … : … Ko déjà écrits sur le disque. » avec « Conserver la partie enregistrée » et « Supprimer » ; le micro ne se rouvre pas seul ; « Conserver la partie enregistrée » → fiche `capture-…-partielle.webm`, audible (H6.9) | — | G |
| H6.12 | « Enregistrements » → R-1 → « Retirer l’accord » ; revenir à R-1 | « Aucun accord d’enregistrement en vigueur » ; « Démarrer l’enregistrement » inactif ; « Historique des accords (2) » : « enregistrement : accordé », « enregistrement : retiré » ; fiches conservées | — | G |

## H7. Transcription locale hors ligne, mesurée en français (UC-31 ; R-34)

Libellés vérifiés dans : `src/renderer/features/providers/ProvidersPage.tsx`, `ProviderDialog.tsx`,
`src/core/providers/catalog.ts` (« Transcription locale (moteur sherpa-onnx embarqué) »),
`src/core/providers/localStt.ts` (modèle `whisper-small-int8`, destination « ce poste (moteur embarqué, aucune
donnée envoyée) », délai 1 h, 4 h d'audio au plus), `RecordingsPage.tsx`. Critère CH-T : depuis une installation
propre, transcription **sans réseau**. Le moteur réel n'a jamais tourné dans une exécution hébergée (§2).

Avant H7 : réaccorder l'enregistrement de R-1 (H6.4–H6.5).

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H7.1 | Menu « Fournisseurs » → cadre « Transcription » → ligne « Transcription locale (moteur sherpa-onnx embarqué) » → « Configurer… » | Dialogue « Nouvelle connexion : Transcription locale (moteur sherpa-onnx embarqué) » ; « Moteur embarqué : la transcription se fait sur ce poste, sans adresse ni clé … » ; aucun champ d'adresse ni de clé | — | G |
| H7.2 | « Tester le moteur embarqué » (peut durer une minute) | Cadre « Auto-test du moteur embarqué » : « Test réussi » | Durée de l'auto-test ; versions affichées dans les étapes du test | « Test échoué » : FAIL (étapes recopiées) — moteur absent ou incompatible avec ce poste |
| H7.3 | « Fermer » ; tableau « Connexions de l’espace » : la connexion « Désactivée », « test réussi » → « Activer… » | Fenêtre « Activer « … » » : destination « ce poste (moteur embarqué, aucune donnée envoyée) » ; case « J’accepte ce traitement de ces données sur ce poste. » ; « Activer » | — | G |
| H7.4 | **Couper le réseau** de la machine virtuelle (carte réseau déconnectée dans l'hyperviseur, ou mode avion) | — | Méthode de coupure | — |
| H7.5 | « Enregistrements » → R-1 → « Importer un fichier audio… » (dialogue Windows) → fichier de l'annexe A (lu à voix haute, durée connue) | Nouvelle fiche ; cadre « Transcrire » : « Moteur », « Langue (code à deux lettres, facultatif) » = `fr` | Format du fichier (`.wav`, `.m4a` du Magnétophone de Windows, `.webm` d'une capture H6) | Format refusé ou décodage impossible : noter le message, refaire avec un `.wav` |
| H7.6 | « Voir le traitement local » → cocher « Je lance la transcription de cet audio sur ce poste, pour cette fois. » → « Transcrire sur ce poste » ; **chronométrer** du clic à l'apparition du texte | Bouton « Transcription locale en cours… » puis ligne « Transcription v1 — Transcription locale (moteur sherpa-onnx embarqué), modèle « whisper-small-int8 », ce poste (moteur embarqué, aucune donnée envoyée) — … caractères » ; réseau toujours coupé | Mesures de l'annexe A (durée audio, durée de traitement, mémoire, processeur) | Échec ou demande de réseau : FAIL (message exact) |
| H7.7 | Pendant une transcription d'au moins 10 minutes d'audio (fichier plus long, fictif) : taper une minute dans Word | — | Gêne ressentie : aucune, légère, gênante ; mémoire maximale relevée | Gel de Windows ou de Word : FAIL |
| H7.8 | Comparer le texte obtenu au texte de référence (annexe A) | — | Mots faux, manquants, ajoutés ; nombres et dates ; ponctuation | — |
| H7.9 | **Rétablir le réseau** | — | — | — |
| H7.10 | **Choix du modèle (décision du propriétaire, R-34)** : au vu de H7.6–H7.8, le propriétaire écrit sa décision : garder `whisper-small-int8`, ou demander l'évaluation d'un autre modèle (plus petit si trop lent, plus grand si trop imprécis) | — | Décision écrite, datée, motivée ; la recette ne change rien au produit | — |

## H8. Coffre réel de Windows (UC-40 ; M-4)

Aucune connexion réseau : ne jamais appuyer sur « Tester la connexion ». La clé saisie est fictive. Libellés vérifiés
dans : `ProvidersPage.tsx`, `ProviderDialog.tsx`, `src/renderer/features/vault/VaultPanel.tsx`.

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H8.1 | « Fournisseurs » → tableau « Assistants », ligne « OpenAI » → « Configurer… » → « Enregistrer le réglage » | Titre « Réglage : OpenAI » ; cadre « Clé du fournisseur (coffre du poste) » : « Aucune clé » et « Gardée dans le coffre de ce poste, jamais dans l’espace ni ses sauvegardes. » | — | « Aucun coffre n’est en service sur ce poste … » : FAIL (cf. H2.7) |
| H8.2 | « Nouvelle clé » = `cle-essai-recette-0123456789` → « Enregistrer la clé » → « Fermer » | « Clé enregistrée » ; la clé n'est jamais réaffichée ; « Connexions de l’espace », ligne « OpenAI » : « Clé » = « dans le coffre du poste », « Désactivée » | — | G |
| H8.3 | Quitter complètement, relancer, « Fournisseurs » | Toujours « dans le coffre du poste » ; « Régler » → « Clé enregistrée » | — | Clé perdue : FAIL |
| H8.4 | Bloc-notes → ouvrir `%APPDATA%\Project OS\secrets.json` → Ctrl+F `cle-essai` | Introuvable | — | Clé lisible en clair : FAIL majeur |
| H8.5 | « Régler » → « Effacer la clé » → « Fermer » → « Retirer » sur la ligne « OpenAI » | « Aucune clé » ; la ligne quitte le tableau ou est marquée retirée | Lequel | G |

## H9. Presse-papiers et historique Win+V (P-8)

Libellés et comportements vérifiés dans : `src/renderer/features/team-setup/PromoteWizard.tsx`, `copy-messages.ts`,
`src/renderer/components/token-forget.ts`, `src/main/secret-clipboard.ts`, `src/renderer/features/hosting/HostingPage.tsx`.
Un point **local** suffit (aucun second poste) ; les jetons sont fictifs et révoqués en fin de section.

Deux minuteries de 60 s, à ne pas confondre :

- la **fenêtre** « Jeton du compte … » se ferme d'elle-même 60 s après l'émission du jeton (`HOSTING_TOKEN_DISPLAY_MS`,
  `token-forget.ts` ; texte de la fenêtre : « Effacé de l’écran au bout de 60 s, même sans « J’ai remis le jeton » … »).
  Toute fermeture (bouton, Échap, croix, clic hors de la fenêtre, ou cette fermeture d'elle-même ; `src/renderer/components/ui.tsx`) vide le presse-papiers s'il contient encore le
  jeton copié par « Copier le jeton », puis affiche le résultat sous l'assistant ;
- le **presse-papiers** est vidé 60 s après la copie (`secret-clipboard.ts`). La copie suit toujours l'émission : la
  fenêtre se ferme donc toujours avant cette échéance. Cette seconde minuterie n'est pas observable seule dans cet écran
  (essais : `tests/unit/secret-clipboard.test.ts`) ; elle n'est pas jugée ici.

Le jeton d'amorçage, lui, n'a pas de bouton de copie : copié au clavier (Ctrl+C), il n'est jamais effacé par
l'application (`HostingPage.tsx`). Le Bloc-notes sert de témoin : fermer ses onglets sans enregistrer (celui de
Windows 11 peut garder des onglets non enregistrés, Windows).

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H9.1 | Paramètres → Système → Presse-papiers → activer « Historique du Presse-papiers » (Windows), seulement dans la machine de recette | — | État de la synchronisation entre appareils (attendu : désactivée) | — |
| H9.2 | Espace neuf `Recette équipe locale` ; « Membres et rôles » → « Passer en espace d’équipe… » → « Passer en équipe » ; onglet « Comptes » → « Nouveau compte » = `Bob` → « Créer le compte » | « Espace d’équipe » ; Bob listé | — | G |
| H9.3 | « Point sur ce poste » → « Dossier du point » (« Choisir… », dossier vide hors de l'espace) ; « Joignable depuis » = « ce poste seulement (essais) » ; cocher « Je confirme que ce poste hébergera les données de l’équipe sous ma responsabilité. » → « Créer et démarrer le point » | Cadre « Jeton d’amorçage du point » (« Effacé de l’écran au bout de 60 s, même sans « J’ai noté le jeton » … ») ; « État du point : en marche » | Une invite du pare-feu de Windows apparaît-elle ? (Windows) Ne pas autoriser : « Annuler » ; noter si la suite fonctionne quand même | G |
| H9.4 | **Dans les 60 s** : copier le jeton d'amorçage (clic dans le champ « Jeton d’amorçage » puis Ctrl+C) → « J’ai noté le jeton ». « Mise en place de l’équipe » → onglet « Faire de cet espace un espace d’équipe » : étape 1, rien à faire (l'espace est en équipe depuis H9.2 : « Continuer sans sauvegarde » n'est plus affiché) ; étape 3 : « Adresse du point » = « Adresse à configurer sur les postes » relevée dans « Point sur ce poste », « Profil d’hébergement du point » = « Sur un poste de l’équipe » → « Enregistrer l’adresse du point » ; étape 4 : coller le jeton d'amorçage dans « Jeton d’amorçage du point » | « Adresse enregistrée : … » ; tableau des comptes (colonnes « Compte », « Jeton ») avec la ligne Bob | — | G |
| H9.5 | **Fermeture par le bouton.** « Émettre le jeton… » sur la ligne Bob ; dans la fenêtre, sans attendre : « Copier le jeton » ; Bloc-notes → Ctrl+V ; revenir → « J’ai remis le jeton » ; Bloc-notes → Ctrl+V de nouveau | Fenêtre « Jeton du compte Bob » : « Ce jeton n’est affiché qu’une seule fois … » ; après la copie : « Jeton copié : il sera effacé du presse-papiers dans 60 s, à la fermeture de cette fenêtre ou de l’application, s’il s’y trouve encore. » ; premier Ctrl+V : le jeton ; à la fermeture : « Le jeton copié a été effacé du presse-papiers. » ; second Ctrl+V : rien du jeton | Ce que colle chaque Ctrl+V | Jeton encore collé après la fermeture : FAIL |
| H9.6 | **Texte copié ensuite par la personne.** « Émettre le jeton… » sur Bob (le point ne garde qu'un jeton actif par compte : le précédent est révoqué) → « Copier le jeton » ; Bloc-notes : sélectionner un mot → Ctrl+C ; revenir → « J’ai remis le jeton » ; Bloc-notes → Ctrl+V | « Le presse-papiers ne contenait plus le jeton copié : rien n’a été effacé. » ; Ctrl+V colle le mot | — | Mot effacé du presse-papiers : FAIL |
| H9.7 | **Fermeture d'elle-même.** « Émettre le jeton… » sur Bob ; lancer un chronomètre ; « Copier le jeton » ; ne plus toucher à l'application (un clic hors de la fenêtre la fermerait) ; à 70 s, Bloc-notes → Ctrl+V | Vers 60 s après l'émission, la fenêtre disparaît seule ; message « Le jeton copié a été effacé du presse-papiers. » ; Ctrl+V : rien du jeton | Délai observé | Fenêtre encore ouverte à 70 s, ou jeton encore collé : FAIL |
| H9.8 | Win+V | **Constat** : la fenêtre du jeton prévient que l'historique du presse-papiers « peut le garder » ; aucun effacement de l'historique n'est programmé dans le code | Les jetons de Bob et le jeton d'amorçage figurent-ils dans l'historique ? (oui / non pour chacun) | — (constat, pas de verdict PASS/FAIL) |
| H9.9 | Nettoyage : Win+V → « Effacer tout » (Windows) ; étape 4 → « Révoquer… » sur Bob → « Révoquer le jeton » ; « Point sur ce poste » → « Arrêter le point » | « Jeton de Bob révoqué … » ; « État du point : arrêté » | — | G |

## H10. Dialogues natifs de Windows (transversal)

Les e2e remplacent ces dialogues (§2). Pendant H1 à H9, observer chacun au moins une fois :

| N° | Dialogue (déclencheur dans l'application) | Attendu | À noter |
|---|---|---|---|
| H10.1 | Ouverture de fichier : « Parcourir… » (H3.1, H3.3), « Importer un fichier audio… » (H7.5), « Fichier existant… » (H4.7) | Dialogue Windows, filtre par extension, fenêtre modale au-dessus de Project OS | Langue ; dossier proposé ; filtre affiché |
| H10.2 | Choix d'un dossier : « Parcourir… » de l'accueil, « Choisir le dossier d’un espace… », « Choisir… » (H9.3) | Sélecteur de dossier Windows | Création d'un dossier possible depuis le dialogue |
| H10.3 | Enregistrement : « Choisir l’emplacement et exporter » (H4.4), « Sauvegarde et restauration » → « Créer une sauvegarde… » (mot de passe de 8 caractères au moins) | Dialogue « Enregistrer sous » ; question de remplacement pour un nom existant (H4.6) | Nom proposé |
| H10.4 | Confirmation : « Point sur ce poste » → « Démarrer le point » sur un point arrêté | Boîte « Démarrer le point sur ce poste ? Ce poste hébergera les données de l’équipe … » avec deux boutons | Libellés des boutons (Windows) |
| H10.5 | Boîte « À propos de Project OS » (H1.7) | Boîte modale Windows | — |
| H10.6 | Affichage à 150 % (Paramètres → Système → Écran → Échelle, Windows), facultatif | Textes lisibles, rien de coupé dans l'accueil, « Fournisseurs », « Enregistrements » | Captures |
| H10.7 | Mise en veille d'une minute application ouverte, puis réveil, facultatif | Application utilisable, aucune erreur | — |

## H11. Espace sur un lecteur réseau (UC-02, facultatif)

Libellés vérifiés dans : `src/renderer/shell/NetworkShareNotice.tsx`, `LockTakeOver.tsx`,
`src/core/journal/action-labels.ts`.

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H11.1 | Si un partage existe (lettre réseau ou `\\serveur\partage`) : « Changer d’espace » → créer `Réseau` dans un dossier du partage | Bandeau « Espace rangé dans un dossier réseau. Il s’utilise par une seule personne à la fois … » ; bouton « Masquer » | — | G |
| H11.2 | Si un second poste voit ce partage : poste 1, espace ouvert → Gestionnaire des tâches → « Fin de tâche » ; ouvrir l'espace depuis le poste 2 | Cadre « Espace ouvert sur un autre poste » (nom du poste 1, date) ; « Reprendre l’espace sur ce poste » inactif tant que « Je confirme que le poste « … » n’utilise plus cet espace » n'est pas coché ; après reprise, « Journal » : « Reprise de l’espace » | — | G |

## H12. Mise à jour d'un espace d'une version précédente (UC-03, facultatif)

Seulement sur une **copie** d'un espace fictif créé par une version antérieure (jamais un espace réel). Libellés
vérifiés dans : `src/renderer/shell/OpeningOverlay.tsx`, `src/backend/workspace/manager.ts`,
`src/backend/modules/backup/index.ts`.

| N° | Action | Attendu | À noter |
|---|---|---|---|
| H12.1 | Accueil → « Choisir le dossier d’un espace… » → la copie | Fenêtre « Mise à jour de l’espace » : « Sauvegarde de sécurité avant mise à jour », pourcentage, « Annuler l’ouverture » ; puis « N évolutions de la structure des données » et « Mise à jour en cours : ne fermez pas l’application. » ; l'espace s'ouvre | Version d'origine ; nombre d'évolutions ; présence d'un fichier dans `files\backup\auto` |

## H13. Désinstallation et fin

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H13.1 | Paramètres → Applications → Applications installées → « Project OS » → Désinstaller (Windows) | Désinstallation sans demande d'élévation | Dossiers restants : `%LOCALAPPDATA%\Programs\Project OS`, `%APPDATA%\Project OS`, dossier `Project OS` qui contient l'espace relevé en H2.1 (hypothèse : réglages et espaces conservés, l'option d'effacement des données d'electron-builder n'étant pas activée) ; raccourcis restants | Espaces supprimés : FAIL |
| H13.2 | Réinstaller le même installateur ; relancer | Si les réglages ont été conservés (H13.1), le dernier espace se rouvre, données présentes ; sinon, « Espaces récents » vide et l'espace s'ouvre par « Choisir le dossier d’un espace… » | — | G |
| H13.3 | Fin : restaurer l'instantané de la machine, ou supprimer les espaces de recette | — | — | — |

**Transmettre à la coordination** : la grille de `VERIFICATION_WINDOWS_CHECKLIST.md` remplie, les notes des colonnes
« À noter » (en particulier H1.1, H1.3, H1.10, H2.1, H2.6, H2.8, H3.7, H4.3, H6.7, H7.6–H7.10, H9.7, H9.8), les
captures des écarts, les mesures de l'annexe A, le numéro de build de Windows, l'empreinte de l'installateur, celle
d'`app.asar` installé (H1.10) et la révision. Un FAIL bloque la
conclusion « vérifié sous Windows » pour les UC concernés ; la coordination met alors `STATUS.md` à jour.

## Annexe A — Mesure de la transcription locale (R-34)

**Texte de référence** (fictif, **122 mots** : 124 groupes séparés par des espaces, moins les deux « : » isolés ;
« l'ordre » ou « quarante-huit » comptent pour un mot ; décompte refait par un script le 2026-10-16), lu à voix
normale, nombres prononcés en toutes lettres :

> Le comité de pilotage s'est réuni le mardi douze mars à neuf heures trente. Trois points étaient inscrits à
> l'ordre du jour. Premièrement, le calendrier du lot deux est décalé de quinze jours, car la livraison du matériel a
> pris du retard. Deuxièmement, le budget de fonctionnement reste stable : quarante-huit mille euros engagés sur
> soixante mille prévus. Troisièmement, l'équipe propose de tester la nouvelle procédure d'archivage sur deux
> services pilotes avant la fin du trimestre. Le comité valide le décalage, demande une note de synthèse sur les
> risques et fixe le prochain jalon au vingt-huit avril. Une action est créée : mettre à jour le planning et le
> diffuser à l'ensemble des participants avant vendredi. La séance est levée à dix heures quinze.

**Mesures à noter** (une ligne par fichier transcrit) :

| Mesure | Comment | Valeur |
|---|---|---|
| Poste | hyperviseur, mémoire, processeurs virtuels, processeur de l'hôte, build de Windows | |
| Fichier | format, durée de l'audio (secondes), micro utilisé, bruit de fond | |
| Durée de traitement | chronomètre, du clic sur « Transcrire sur ce poste » à l'affichage de la ligne « Transcription v… » | |
| Rapport temps réel | durée de traitement ÷ durée de l'audio (au-dessous de 1 : plus rapide que la parole) | |
| Mémoire maximale | Gestionnaire des tâches (Windows) → « Détails » : plusieurs processus « Project OS.exe » (principal, rendu, GPU…). Le moteur tourne dans un **processus de travail** à part, lancé à chaque transcription par `child_process.fork` du même exécutable (`src/backend/modules/providers/localEngine.ts`) : il apparaît au début de la transcription et sa ligne de commande se termine par `resources\engine\stt-worker.js` (ajouter la colonne « Ligne de commande », Windows). Relever (1) la plus forte mémoire **de ce processus de travail** pendant la transcription, et (2) la plus forte mémoire totale du groupe « Project OS » de l'onglet « Processus » (Windows) | (1) : … (2) : … |
| Processeur | Gestionnaire des tâches (Windows) → « Performance » : utilisation moyenne pendant la transcription | |
| Erreurs | mots faux + manquants + ajoutés, comparés au texte de référence ; un nombre écrit en chiffres de même valeur compte juste | |
| Taux d'erreur | erreurs ÷ 122 (mots du texte de référence, même règle de comptage) | |
| Impact bureautique | H7.7 : aucune, légère, gênante | |
| Décision | H7.10 (propriétaire) | |

Ces mesures sont faites sur une machine virtuelle : elles ne valent pas mesure sur un poste physique ; le noter dans
la décision.

## Annexe B — Construire l'installateur

```bash
sudo bash scripts/cloud/install-wine.sh   # une fois par session (Wine 32/64 bits, ~1 Go)
npm run fetch:local-stt                   # modèles du moteur local (empreintes épinglées) ; sans eux, la construction échoue
npm run dist:win                          # → release/Project-OS-Setup-<version>.exe (version de package.json)
node scripts/split-installer.mjs          # → release/parts/ : morceaux < 30 Mo + assembler-installateur.cmd
```

Sous Windows, `npm.cmd run dist:win` fonctionne sans Wine. Depuis le 2026-10-02 (`publish: null` dans
`electron-builder.yml`), la construction marche aussi depuis un worktree git ou une archive ZIP des sources : aucune
information de mise à jour n'est produite (l'application n'a pas de mise à jour automatique). Dans une session Cloud,
ne redirigez pas `TMPDIR` vers un chemin très long : Wine échoue alors à lancer l'installateur pendant la construction
(constaté le 2026-10-02). L'application Windows n'est pas observable sous Wine : un succès sous Wine ne vaut pas preuve
sous Windows.

Sur un poste Windows de développement, `scripts\windows\verifier-windows.ps1 -CompteJetable -RevisionAttendue <SHA>`
rejoue localement la chaîne du workflow (installation dans le compte qui l'exécute : compte jetable ou machine
virtuelle dédiée seulement) ; il ne remplace aucune section humaine de ce document.

## Historique (résumé)

- 2026-09-26 → 2026-10-12 : vérification Windows sans Actions (H-06, R-10) : installateur construit sous Wine, option B
  exécutée par le propriétaire (2026-09-30, Windows 10, 0.7.0), recettes par un agent (2026-10-04, 2026-10-05, reprise) ;
  rapports et suites dans `docs/qualite/recette-windows-*.md` et `docs/STATUS.md` (UC-01).
- 2026-10-13 et 2026-10-15 : Actions Windows autorisées (R-FONC004-WINDOWS, puis 6A+B) ; machine virtuelle Windows 11
  pour la recette humaine (12B).
- 2026-10-16 : protocole humain réécrit sur les libellés du code de `b50cb240` (ce document). L'ancienne option A
  (sections 0 à 11, étapes 1 à 67, version 0.7.0) reste lisible dans l'historique git
  (`git show b50cb240:docs/VERIFICATION_WINDOWS.md`) : l'audit `chantiers/controle/revues/2026-10-02-audit-recette-windows.md`
  et `docs/RECETTE_WINDOWS_OUTILS.md` renvoient à ses numéros.
