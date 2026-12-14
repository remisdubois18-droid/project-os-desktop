# Vérification sous Windows — exécutions hébergées et recette humaine Windows 11

Relu le 2026-11-13 contre la tête `e827d538` (ajouts H14 à H20 ; libellés des étapes remplacées relus dans le code) : rien
n’y a encore été joué par une personne.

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
| `tests` | contrôle des types, frontières, Vitest sous Node 24.21.0, rejeu sous le Node d'Electron des essais de retrait de fichiers en lecture seule | **run 43733136882 sur `171bb881` (2026-11-15, D-230/D-231) : 61 fichiers, 1 060 réussis, 0 échec** ; LibreOffice officiel 24.2.7.2 installé et éprouvé (7 témoins), composant OneNote éprouvé (22 essais) ; rejeu sous le Node d’Electron 176 réussis, 6 échecs d’essais (`rmSync`), corrigés sous Linux en D-231 (`docs/revue/RECETTE_WINDOWS_D230_2026-11-15.md`). **D-227 (D-228) : flux préparé, non exécuté** — suite répartie par `vitest_shards` (1 à 8 parts), LibreOffice officiel installé et composant OneNote préparé sous Ubuntu pour les essais qui les exigent. **run 43643654092 sur `949d7f71` (2026-11-14, D-225/D-226) : plafond de 110 min atteint à environ 30 % des fichiers** (≈ 5 500 essais vus) ; 46 échecs dans 8 fichiers (ONE wasm non préparé 10, LibreOffice absent 28, hypothèses Linux des essais 7, un défaut du produit : lien suivi par `projectfile/read.ts`, corrigé) ; rejeu sous le Node d’Electron 104 réussis, 1 ignoré. La suite complète ne tient plus dans une tâche Windows (≈ 6 h) : recette ciblée par `vitest_files` ou répartie, à décider (DECISIONS_OUVERTES, D-226). Avant : run 38980506888 sur `644fd500` (2026-10-16 23 h 16 → 2026-10-17 0 h 23 UTC) : **réussi** ; Vitest 4 485 réussis, 211 ignorés, 0 échec (443 fichiers réussis, 8 ignorés) ; rejeu sous le Node d'Electron 72 réussis, 1 ignoré. Avant : run 38973630195 sur `b50cb240` en échec de l'étape Vitest, un seul essai en échec annoté (`tests/integration/hosting.test.ts:395`, MC11-O-7, verrou du point après un démarrage lent ; 4 482 réussis, 1 échec selon `STATUS.md`), corrigé par `9f123cb5`, inclus dans `644fd500` ; run 38948936384 sur `1ddaf658` : 3 échecs (WebDAV `ECONNRESET`, mémoire du transport, essai ACL d'un refus explicite), non reproduits depuis `d22bb401`, `b0815acc`, `bdaa89df` |
| `e2e-sources` | parcours Playwright sur l'application construite depuis les sources | **run 43733136882 sur `171bb881` (2026-11-15) : 646 réussis, 4 échecs, 18 ignorés sur 668 (1 h 07), puis 11 sur 11 avec LibreOffice réel** ; échecs des attentes des essais, corrigés sous Linux en D-231. Avant : **run 43643654092 sur `949d7f71` : plafond de 60 min atteint à 527/668** (433 réussis, 81 échecs, 13 ignorés, causes non imprimées) ; causes établies et corrigées sous Linux (D-226) : coffre toujours utilisable sous Windows (exigence de code en équipe), fenêtre de 1008×663, extensions à code refusées sous Windows, LibreOffice absent ; non rejoué sous Windows. Avant : réussi aux runs 38948936384, 38973630195 et 38980506888 (137 réussis, 5 ignorés) |
| `installateur` | `dist:win`, installation silencieuse `/S` par utilisateur (`%LOCALAPPDATA%\Programs\Project OS`), comparaison de `app.asar` construit et installé, fusibles, parcours e2e sur l'application installée, désinstallation silencieuse | **run 43733136882 sur `171bb881` (2026-11-15) : installateur construit et installé, fusibles contrôlés, 618 réussis, 5 échecs, 45 ignorés sur l’application installée, puis 10 réussis et 1 ignoré admis avec LibreOffice ; désinstallation code 0, exécutable retiré** ; échecs des attentes des essais, corrigés sous Linux en D-231. Avant : **run 43643654092 sur `949d7f71` : installateur refusé par l’inspection du paquet** (`node_modules/pdfjs-dist` dans `app.asar`, corrigé en D-226 : `pdfjs-dist` en `devDependencies`, paquet Linux reconstruit et accepté sauf modèles de transcription non téléchargeables dans le conteneur) ; ni installation ni parcours sur l’application installée. Avant : réussi aux mêmes runs (132 réussis, 10 ignorés) ; run 38980506888 : désinstallation silencieuse avec code de sortie 0, exécutable absent ensuite (« `[recette] uninstall exit=0` », « `install folder still present: False` », qui ne teste que `Project OS.exe` : traces restantes non contrôlées) ; l'installateur construit n'est jamais publié (en-tête du workflow) |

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
| H2.3 | « Nouveau projet » → « Méthode simple » → « Continuer » → « Nom du projet » = `Essai` → « Créer le projet » | En-tête « Méthode simple · v1.6.0 » (onglet « Tableau de bord » ouvert) | — | G |
| H2.4 | Onglet « Actions » → « + Action » → « Titre » = `Première action`, « Échéance » = aujourd'hui → « Créer » ; onglet « Kanban » : glisser A-1 vers « En cours » | A-1 dans la colonne « En cours » | Fluidité du glisser à la souris | G |
| H2.5 | Fermer complètement (Fichier → « Quitter ») puis relancer | « Recette 0.9 » rouvert seul ; A-1 « En cours » ; onglet « Historique » : nom « Recette » et « À faire → En cours » | — | G |
| H2.6 | Invite de commandes du compte « recette » : `icacls "%APPDATA%\Project OS"` puis `icacls "<dossier de l'espace relevé en H2.1>"` | Durcissement CH-102 (`/inheritance:r`, `/grant:r` compte courant et SYSTEM, puis retrait de toute autre attribution : `src/backend/util/acl.ts`) : seulement le compte « recette » et SYSTEM (nom affiché par Windows, par exemple `AUTORITE NT\Système`), en contrôle total `(OI)(CI)(F)` ; aucune ligne pour les Administrateurs (`BUILTIN\Administrateurs`, Windows) | Sortie complète des deux commandes (copie masquée du nom de compte si elle est publiée) ; menu « Journal » de l'espace : ligne « Droits NTFS durcis » et, s'il y en a, « Accès retiré à : … » | Une autre entrée (Administrateurs, Utilisateurs…) : FAIL, à joindre à `securite/SEC102_ACL_NTFS.md` (sur `windows-2022`, compte administrateur, `BA` restait attribué avant le retrait ajouté les 15 et 16 octobre ; un poste ordinaire sous compte standard n'a jamais été relevé) |
| H2.7 | Menu latéral « Autres rubriques » → « Coffre des secrets » (ou « Toutes les rubriques » → « Coffre des secrets » → « Ouvrir ») | Badge « Trousseau du système » ; « Les secrets du poste (clés des fournisseurs, clés des sauvegardes automatiques) sont chiffrés par le trousseau du système. » ; aucune bannière « Le durcissement des droits NTFS … a échoué » | — | Badge « Aucun coffre » ou bannière NTFS : FAIL (message exact) |
| H2.8 | « Changer d’espace » → créer un espace dont le **chemin complet** fait environ 238, puis 250, puis 333 caractères (dossiers imbriqués sous `C:\R\`) | Création réussie, ou refus lisible « L’espace n’a pas pu être créé dans ce dossier. … » (au-delà de 200 caractères, la phrase peut citer la longueur et conseiller un emplacement plus proche de la racine) ; jamais « Erreur interne inattendue » | Valeur de `LongPathsEnabled` (§3) ; message exact pour chaque longueur ; dossiers laissés après un refus | « Erreur interne inattendue » ou fenêtre figée : FAIL |
| H2.9 | Dans l'espace de 238 caractères, si créé : « Nouveau projet », une action, fermer, relancer | Espace rouvert, données présentes | — | G |
| H2.10 | Créer un espace `Essai accentué été` dans un dossier `Dossier avec espaces éèà` créé sous le dossier Documents relevé en H2.1 ; un projet ; relancer | Rouvert, données présentes | — | G |
| H2.11 | Menu « Journal » : lire la pastille et le tableau ; « Filtres du journal » : « Projet » = Essai puis « Auteur » = Recette ; « Détail » sur la ligne de A-1 ; « Masquer » ; « Réinitialiser les filtres » | Pastille « Intégrité vérifiée » ; tableau N° / Date / Auteur / Projet / Élément / Action ; le compteur baisse avec les filtres ; « Détail » ouvre un tableau « Champ / Avant / Après » (« À faire » puis « En cours ») ; « Réinitialiser les filtres » rend toute la liste (UC-37) | Pastille (si « Anomalie d’intégrité », copier le message) ; toute lenteur de plus d’une seconde | Pastille « Anomalie d’intégrité » ou lenteur : noter, ne pas corriger |
| H2.12 | « Journal » → « Exporter en CSV… » → « Mot de passe de l’export » = `essai-journal-1`, « Confirmation » = `essai-journal-2` ; corriger la confirmation → « Exporter » → dialogue Windows « Exporter le journal (CSV chiffré) », nom `journal.csv`, filtre « Fichier CSV chiffré », Documents ; refaire vers le même fichier | « Les deux mots de passe ne correspondent pas. » et « Exporter » inactif tant que les deux diffèrent ; puis « Journal exporté (chiffré) : » suivi du nombre d’événements ; au second export, question de remplacement de Windows puis « … ; fichier existant remplacé » ; le fichier ouvert dans le Bloc-notes est illisible (UC-37) | Texte exact de la question de remplacement (Windows) | G |
| H2.13 | Facultatif, partage réseau : rubrique « Dossier des documents » (menu « Toutes les rubriques ») → « Choisir un dossier… » (sélecteur « Dossier partagé des documents ») → dossier d’un partage `\\serveur\partage\Documents recette` ou lettre réseau ; refaire avec un chemin de plus de 200 caractères, puis avec une casse différente (`DOCS` et `docs`) ; couper le partage puis « Contrôler le dossier » ; « Ranger de nouveau les documents dans l’espace » | « Réglage enregistré : » suivi du nombre de fichiers copiés « (empreinte vérifiée) » ; jamais « Erreur interne inattendue » ; partage coupé : message lisible ; « Ranger de nouveau les documents dans l’espace » : retour à la copie locale (UC-02, UC-25) | Chaque refus, avec son message exact | « Erreur interne inattendue » : FAIL |
| H2.14 | « Nouveau projet » → « Méthode vierge » → « Continuer » → « Nom du projet » = `Vierge` → « Créer le projet » | En-tête « Méthode vierge · v1.1.0 » ; aucune demande de configuration (UC-04) | — | G |
| H2.15 | Menu « Méthodes » → bouton « Méthodes prêtes à l’emploi… » → fenêtre « Méthodes prêtes à l’emploi » → « Ajouter à l’espace » sur une carte ; puis « Nouveau projet » avec cette méthode | La méthode apparaît dans l’espace ; si elle propose des éléments de départ : fenêtre « Nouveau projet — éléments de départ » ; décocher un élément : projet créé sans lui ; rien en anglais, rien de coupé à 150 % (UC-04) | Nom de la méthode ajoutée ; l’ajout demande le droit d’importer une méthode | G |
| H2.16 | « Nouveau projet » → « Méthode simple » → « Continuer » ; lire la phrase d’obligations ; « Retour » puis « Continuer » ; déplier « Paramètres avancés » ; « Créer le projet » | Phrase « Seul le nom du projet est obligatoire. » ; saisie gardée après « Retour » ; aucun mot « Phase » à l’écran (UC-05) | — | G |
| H2.17 | Projet « Essai » : « Échéance » d’A-1 mise à la veille ; onglet « Tableau de bord » ; Quitter puis relancer | Carte « En retard » = 1 et elle cite A-1 ; carte « Prochaine action » lisible, rien de coupé ; mêmes valeurs après la relance (UC-15) | — | G |
| H2.18 | Menu « Mon travail », puis « Tous mes projets » | La liste montre d’abord ce qui me concerne ; « Tous mes projets » montre tout ; rien en anglais (UC-15) | — | G |

## H3. Word réel (UC-23, UC-25, UC-26, UC-27, UC-28)

Libellés vérifiés dans : `src/renderer/features/studio/StudioPage.tsx`, `PackDialogs.tsx`,
`src/renderer/features/documents/TemplatesPage.tsx`, `TemplateView.tsx`, `GenerateDialog.tsx`, `DocumentsTab.tsx`,
`DocumentView.tsx`, `common.ts`, `src/core/documents/wordml.ts` (marqueur surligné en jaune), e2e
`documents.spec.ts`, `documents-exemple.spec.ts`. Méthode d'exemple : `docs/exemples/exemple-methode-documentaire.json`
(exemple non validé, copié dans `C:\Users\Public\Recette\`).

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H3.1 | Espace « Recette 0.9 » : menu « Méthodes » → bandeau « Créer une méthode » → « Importer un fichier » → fenêtre « Importer un pack de méthode » → « Parcourir… » (dialogue Windows) → `exemple-methode-documentaire.json` → « Lire le pack » → « Importer » | Message « Méthode importée : Méthode simple — exemple documentaire v1.0.0 » | Le dialogue d'ouverture est celui de Windows (H10) ; « Importer un pack… » n’existe que dans la bibliothèque des packs d’éléments, pas ici | G |
| H3.2 | Word : nouveau document, deux lignes `Projet : {{projet}}` et `Rédacteur : {{redacteur}}` ; enregistrer `Modèle recette.docx` dans Documents | Fichier enregistré | — | — |
| H3.3 | « Modèles de documents » → « Importer un modèle… » → « Parcourir… » → `Modèle recette.docx` ; « Destination » : « Modèle privé… » ; « Méthode » = « Méthode simple — exemple documentaire (1.0.0) », « Type de document » = « Document » ; laisser cochée « Retirer les métadonnées identifiantes de la copie … » | Avant l'import : « 2 champs à remplir détectés. » ; « Seront retirées de la copie : … » (auteur posé par Word) ; avertissement « Retirer les métadonnées ne rend pas le modèle anonyme … » | Liste exacte des métadonnées signalées | G |
| H3.4 | « Importer » ; dans le modèle : « Donnée pour « projet » » = « Projet — Nom », « Donnée pour « redacteur » » = « Document — Rédacteur » → « Enregistrer les liens » → « Publier la version 1 » | « Liens enregistrés » ; « Tous les champs sont reliés à des données de la méthode « Méthode simple — exemple documentaire » (version 1.0.0). » ; puis notification « Version 1 publiée » et badge « Publiée v1 » | — | G |
| H3.5 | « Nouveau projet » → « Méthode simple — exemple documentaire » → « Continuer » → `Recette Word` → « Créer le projet » ; onglet « Documents » → « Générer un document » → « Générer » | DOC-1, « Version 1 » ; valeur absente signalée « Document — Rédacteur » | — | G |
| H3.6 | « Ouvrir pour modifier » | Message « Document ouvert dans l’éditeur du poste » ; **Word s'ouvre** sur le document : « Projet : Recette Word » et « [Valeur absente : Document — Rédacteur] » **surligné en jaune** ; aucune proposition de réparation | Word → Fichier → Informations : auteur et société (attendu : vides, métadonnées retirées) | Réparation proposée par Word : FAIL (texte exact) ; autre logiciel ouvert : noter lequel (association de fichiers) |
| H3.7 | Dans Word, remplacer « Recette Word » par `Recette Word modifiée`, enregistrer **sans fermer Word** ; revenir dans Project OS ; « Vérifier les fichiers modifiés » | Soit « DOC-1 : modification hors application enregistrée comme version 2 », soit « Vérification faite : aucune nouvelle version enregistrée. Une copie encore ouverte ou verrouillée dans l’éditeur du poste n’a pas pu être relue … » | **Lequel des deux** (verrou de Word) | Autre message ou erreur : FAIL |
| H3.8 | Fermer Word ; revenir dans Project OS (le retour dans la fenêtre relance la vérification) ; si besoin « Vérifier les fichiers modifiés » | Tableau « Versions » : v2 « Modifiée hors application » ; écart « projet » présenté (« Modifiée dans le document »), sans correction automatique | — | Pas de v2 après fermeture de Word : FAIL |
| H3.9 | Ligne v1 → « Consulter » | « Version ouverte en consultation (lecture seule) » ; Word ouvre la v1 | Word indique-t-il « lecture seule » ? Une modification peut-elle être enregistrée sur ce fichier ? | v1 modifiable et modifiée sur disque : FAIL |
| H3.10 | « Modèles de documents » → cadre « Modèles fournis (exemples modifiables) » → « Aperçu » de « Note (modèle générique) » → « Ajouter à mes modèles » | « Modèle ajouté à l’espace : Note (modèle générique) (copie modifiable, sans méthode) » ; fiche « Sans méthode » | — | G |
| H3.11 | Fiche du modèle, cadre « Méthode du modèle » : « Méthode » = « Méthode simple — exemple documentaire (1.0.0) », « Type de document » = « Document » → « Choisir la méthode » ; relier chaque « Donnée pour « … » » à une donnée proposée → « Enregistrer les liens » → « Publier la version 1 » ; projet « Recette Word » → « Générer un document » avec ce modèle → « Ouvrir pour modifier » | Notification « Méthode choisie » ; « Tous les champs sont reliés à des données de la méthode … » ; Word ouvre **sans réparation** ; Fichier → Informations : ni auteur ni société | Données choisies pour chaque emplacement | Réparation ou auteur présent : FAIL |
| H3.12 | Facultatif : Word → Enregistrer sous « Modèle Word (*.dotx) » (Office) **dans Documents** → importer, relier, publier, générer, « Ouvrir pour modifier » | Word ouvre un document `.docx` (barre de titre), sans réparation | Nom affiché dans la barre de titre | G |
| H3.13 | Facultatif : même essai en « Texte OpenDocument (*.odt) » (Office) | Ouverture sans erreur | Nombre d'emplacements détectés (Word peut couper `{{…}}`) ; logiciel qui ouvre | G |
| H3.14 | Fiche du modèle publié de H3.4 → copier → « Même méthode (les liens sont repris) » ; refaire avec « Sans méthode (à choisir plus tard) » | La copie reprend les liens et l’original reste publié ; avec « Sans méthode (à choisir plus tard) », « Choisir la méthode » est proposé (UC-24) | — | G |
| H3.15 | Facultatif : menu « Import » → « Parcourir… » → un fichier `.mpp` réel de Microsoft Project → « Analyser le fichier » | Refus lisible « Le format .mpp (Microsoft Project binaire) n’est pas pris en charge : enregistrez le planning en XML de projet ou en MPX … » ; jamais « Erreur interne inattendue » (UC-06) | Message exact | « Erreur interne inattendue » : FAIL |
| H3.16 | Propriétaire, avec un export réel d’un outil : menu « Import » → « Fichier à importer » → export réel → « Analyser le fichier » → « Profil d’outil » : choisir l’outil ; « Enregistrer sous… » ; réimporter un second export → « Appliquer… » | Colonnes reconnues ou non ; mises à jour sans doublon au second import (UC-06) | Si les colonnes ne sont pas reconnues : le nom exact de chaque colonne (D-40) ; outil et version | G |
| H3.17 | Après H3.8 : document DOC-1 → « Fiche et statut » → changer le statut par le workflow ; onglet « Documents » : « Rechercher (titre, statut, texte) » = `simplifier`, puis `introuvable` ; Quitter puis relancer | Colonne « Statut » du tableau « Versions » à jour ; DOC-1 trouvé avec `simplifier`, liste vide avec `introuvable` ; statut, versions et recherche conservés après la relance (UC-27) | — | G |
| H3.18 | Facultatif, LibreOffice installé : générer un document à partir d’un modèle `.odt` (puis `.ods`) → « Ouvrir pour modifier » ; modifier, enregistrer au format d’origine, fermer ; « Vérifier les fichiers modifiés » | « Document ouvert dans l’éditeur du poste » ; LibreOffice s’ouvre sur la copie ; version 2 « Modifiée hors application » (UC-26, UC-28) | Logiciel ouvert ; toute question de format posée à l’enregistrement | G |
| H3.19 | Complément de H3.8 : fiche du document, tableau des écarts, ligne « projet » → « Reporter dans la donnée » → « Confirmer le report » | Le tableau montre « projet » avec « Modifiée dans le document » ; après le report, l’écart disparaît du tableau (UC-28) | Le bouton « Reporter dans la donnée » n’est proposé que si l’écart s’y prête : noter s’il est absent | G |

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
| H4.4 | Projet « Essai » → onglet « Actions » → « Exporter… » → « Format » = « Classeur Excel (.xlsx) » → « Choisir l’emplacement et exporter » → dialogue Windows, nom proposé, Documents → Enregistrer ; ouvrir dans Excel | « Vue exportée : » suivi des nombres de lignes et de colonnes et du chemin ; Excel **sans réparation** ; en-têtes puis A-1 ; aucune formule | — | G |
| H4.5 | Même export en « Classeur ODF (.ods) » puis « Valeurs séparées par « ; » (.csv) » ; ouvrir chacun par double-clic | `.ods` ouvert sans erreur ; `.csv` : une colonne par champ, accents corrects | Logiciel qui ouvre chaque fichier | Accents altérés dans le `.csv` : FAIL |
| H4.6 | Refaire l'export `.xlsx` vers le **même** fichier ; le dialogue Windows demande s'il faut remplacer → « Oui » (Windows) | Le dialogue Windows pose la question (`showOverwriteConfirmation`) ; message « Vue exportée : … ; fichier existant remplacé — <chemin> » (EC-51 traité par R-41 : l'ancien refus « Un fichier porte déjà ce nom … » ne doit plus apparaître) | Texte exact de la question de Windows | Aucune question de Windows, ou refus de Project OS : FAIL |
| H4.7 | Facultatif (UC-39) : Excel, feuille `Suivi` ; ligne 1 `Référence`, `Titre`, `Statut`, `Calcul` en gras ; ligne 2 : `A-1`, `Première action`, `À faire`, `=1+1` ; enregistrer `suivi-essai.xlsx`, fermer. « Connecteurs » → « Nouvelle connexion » → « Nom de la connexion » = `Classeur essai`, « Genre de connecteur » = « Tableur d’échange (CSV ou Excel) », « Emplacement du fichier » = « Sur ce poste », projet « Essai » → « Fichier existant… » → `suivi-essai.xlsx` ; « Feuille synchronisée » = « Suivi » ; décocher « Synchroniser « … » » pour tout sauf Titre et Statut → « Créer la connexion » → « Analyser la synchronisation » → « Appliquer la synchronisation » ; rouvrir dans Excel | L'analyse cite la feuille « Suivi » et « Une cellule qui contient une formule n’est jamais remplacée » ; « Synchronisation de « Classeur essai » appliquée » ; Excel **sans réparation**, formule et gras conservés | Valeurs écrites dans « Statut » ; maîtres proposés par défaut | Réparation ou formule remplacée : FAIL |
| H4.8 | Facultatif (UC-39) : A-1 a une échéance (H2.4) ; « Connecteurs » → « Nouvelle connexion » → « Nom de la connexion » = `Agenda essai`, « Genre de connecteur » = « Agenda (ICS) », « Sens de l’agenda » = « Agenda sortant (Project OS vers fichier) », « Emplacement du fichier » = « Sur ce poste », projet « Essai » → « Nouveau fichier… » → `agenda-essai.ics` dans Documents → « Créer la connexion » → « Analyser la synchronisation » → « Appliquer la synchronisation » ; ouvrir le fichier avec Outlook ou l'application Calendrier (Windows) | « Synchronisation de « Agenda essai » appliquée » ; l'échéance de A-1 apparaît en événement **journée entière** à la bonne date (`DTSTART;VALUE=DATE`, `src/core/connectors/ics.ts`) | Logiciel utilisé ; demande d'un compte par l'agenda | Date décalée ou heure affichée : FAIL |
| H4.9 | Projet « Essai » → onglet « Actions » → « Exporter… » → « Format » = « Document PDF à imprimer (.pdf) » → « Choisir l’emplacement et exporter » (dialogue Windows) | « Vue exportée : » suivi des nombres de lignes et de colonnes et du chemin ; le PDF montre les en-têtes puis A-1, accents corrects, texte non coupé (UC-16) | Lecteur PDF utilisé | Accents altérés ou texte coupé : FAIL |
| H4.10 | Si LibreOffice Calc est installé : ouvrir par double-clic le `.ods` de H4.5 | Ouverture sans erreur ni réparation ; en-têtes puis A-1 ; aucune formule ; accents corrects (UC-16, UC-28, UC-39) | Version de Calc ; sinon noter « Calc non installé » | G |
| H4.11 | Facultatif, après H4.7 : `suivi-essai.xlsx` laissé ouvert dans Excel → « Connecteurs » → « Analyser la synchronisation » puis « Appliquer la synchronisation » ; fermer Excel et relancer l’analyse | Réussite, ou message « Le fichier « … » ne peut pas être lu (ou écrit) : il est verrouillé ou protégé en écriture (ouvert dans un tableur ?). Fermez-le, puis relancez l’analyse. Rien n’a été modifié. » ; jamais « Erreur interne inattendue » ; après fermeture, l’analyse aboutit ; classeur intact (formule `=1+1`, gras) (UC-39) | Réussite ou message ; texte exact | « Erreur interne inattendue » ou formule perdue : FAIL |
| H4.12 | Facultatif, serveur et mot de passe d’application du propriétaire, données fictives : « Connecteurs » → « Nouvelle connexion » → « Tableur d’échange (CSV ou Excel) » → « Sur un serveur WebDAV (dont Nextcloud) » → adresse d’un fichier d’essai ; « Mot de passe d’application » → « Enregistrer dans le coffre » → « Tester la connexion », « Analyser la synchronisation », « Appliquer la synchronisation » ; variante « Agenda (ICS) » → « Dans un agenda CalDAV », adresse terminée par « / » | Chaque étape aboutit sans message technique (UC-39) | Serveur, version, message exact de toute erreur | G |
| H4.13 | Facultatif, instance et clé d’API en lecture : « Depuis un outil » → « Adresse de base de l’outil (API) » → création ; « Jeton d’accès ou clé d’API » → coffre → « Tester la connexion » → « Analyser la synchronisation » → « Appliquer » ; seconde application | L’analyse liste les demandes sans rien écrire dans l’outil ; « Appliquer » crée les éléments ; la seconde application ne crée aucun doublon (UC-39) | Outil, version, premier écart | G |
| H4.14 | Facultatif, boîte d’essai dédiée : « Nouveau compte de messagerie » (« Serveur IMAP », « Boîte lue » = `INBOX`) → « Mot de passe (d’application) » → « Enregistrer dans le coffre » → « Tester » → « Lire les derniers messages » ; « Envoyer un message » | Aucun message marqué lu, déplacé ni supprimé ; « Message exact » montré avant tout envoi (UC-39) | Fournisseur de messagerie, message exact de toute erreur | G |
| H4.15 | Budget par fichier, export réel de l’outil comptable : menu « Import » → « Parcourir… » → `.csv` ou `.xlsx` de trois lignes (accents, une cellule d’Engagé vide) → « Type d’élément à importer » = ligne budgétaire → « Analyser le fichier » → « 2. Correspondances » : destinations « Montant prévu », « Montant engagé », « Montant réalisé » → « Nom de la correspondance » = `Export mensuel` → « Enregistrer sous… » → « Voir l’aperçu » → « Importer 3 lignes » ; onglet « Budget » ; second export aux colonnes réordonnées → « Correspondance enregistrée » = Export mensuel → « Appliquer… » | « Import terminé : 3 créés, 0 mis à jour, 0 inchangé, 0 ignoré, 0 en erreur. » ; « Correspondance « Export mensuel » enregistrée. » ; onglet « Budget » : totaux justes, cellule vide comptée pour 0 et signalée ; au second export « Correspondance « Export mensuel » appliquée. » (UC-18) | Noms exacts des colonnes de l’export ; totaux relevés | G |

## H5. PowerPoint réel (UC-23, UC-26)

Libellés vérifiés dans : `src/core/presentations/drawingml.ts`, `TemplatesPage.tsx`.

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H5.1 | PowerPoint : une diapositive avec une zone de texte `{{projet}}` → `Présentation recette.pptx` ; importer (H3.3), relier « projet » → « Projet — Nom », publier ; « Recette Word » → générer avec ce modèle → « Ouvrir pour modifier » | « 1 champ à remplir détecté. » ; PowerPoint ouvre **sans réparation** ; la diapositive affiche « Recette Word » | Nombre d'emplacements détectés (PowerPoint peut couper le texte) | Réparation : FAIL |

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
| H6.8 | « Reprendre », parler cinq secondes → « Arrêter et conserver » | Indicateur disparu ; fiche « capture-<date>.webm — … Ko — importé le … par Recette » ; « Aucun moteur de transcription activé pour l’instant. La transcription reste facultative. » | Icône du micro (attendu : disparue) | G |
| H6.9 | Explorateur : `<dossier de l'espace relevé en H2.1>\files\recordings\<dossier de la réunion>\` → glisser le `.webm` dans Microsoft Edge ; écouter | Voix d'avant et d'après la pause, rien de la pause | Qualité à l'oreille (bonne, acceptable, mauvaise) | Son absent ou pause enregistrée : FAIL |
| H6.10 | « Démarrer l’enregistrement », attendre trois secondes → « Abandonner » | Aucune nouvelle fiche ; icône du micro disparue | — | G |
| H6.11 | « Démarrer l’enregistrement », parler dix secondes ; Gestionnaire des tâches → « Project OS » → « Fin de tâche » (Windows) ; relancer, revenir à R-1 | Bandeau « Capture interrompue le … : … Ko déjà écrits sur le disque. » avec « Conserver la partie enregistrée » et « Supprimer » ; le micro ne se rouvre pas seul ; « Conserver la partie enregistrée » → fiche `capture-…-partielle.webm`, audible (H6.9) | — | G |
| H6.12 | « Enregistrements » → R-1 → « Retirer l’accord » ; revenir à R-1 | « Aucun accord d’enregistrement en vigueur » ; « Démarrer l’enregistrement » inactif ; « Historique des accords (2) » : « enregistrement : accordé », « enregistrement : retiré » ; fiches conservées | — | G |
| H6.13 | Projet « Essai » avec A-1 en retard : onglet « Réunions » → « Planifier une réunion » → « Objet » = `Point hebdo` → « Planifier » ; ouvrir la réunion → onglet « Préparation (0) » ; « Ajouter à l’ordre du jour » sur A-1 ; « Retirer » ; Quitter puis relancer | « Dossier de préparation » avec des sections tirées des données (dont A-1 en retard) ; « Ordre du jour » : un point et onglet « Préparation (1) » ; « Retirer » le retire ; l’ordre du jour est conservé après la relance (UC-29) | — | G |
| H6.14 | Réunion de H6.13 avec deux points et un participant : onglet « Tenue » ; minuteur : « Démarrer », 5 s, « Pause », « Remettre à zéro » ; « Suivant » puis « Précédent » ; notes → « Enregistrer les notes » ; « Saisir un élément… » ; participant dont la présence n’est pas qualifiée | « Point 2 sur 2 » puis « Point 1 sur 2 » ; élément créé dans le projet ; bandeau « À faire avant de tenir la réunion. » : « La présence de ce participant n’est pas qualifiée : <nom>. Indiquez présent, excusé ou absent avant de tenir la réunion. » ; le bandeau disparaît quand la présence est qualifiée (UC-30) | — | G |
| H6.15 | Réunion en « Tenue » → « Projeter » ; « Suivant » ; « Écran noir » puis second clic ; « Arrêter la projection » ; « Projeter » de nouveau puis fermer la fenêtre principale | Seconde fenêtre avec le point en cours et le chronomètre, jamais les notes ; « Suivant » change le point projeté ; l’affichage revient au second clic sur « Écran noir » ; « Arrêter la projection » ferme la fenêtre ; la fenêtre publique se ferme avec la fenêtre principale (UC-30) | Emplacement de la fenêtre, plein écran, cas d’un seul écran | G |
| H6.16 | Facultatif : joindre `Présentation recette.pptx` (H5.1) à la réunion → « Présentation » → « Afficher les diapositives » | Avec LibreOffice : « Diapositive courante », « Suivante », « Notes de l’orateur (visibles ici seulement) » dans la console, jamais sur la fenêtre publique ; sans LibreOffice : message d’indisponibilité et « Ouvrir le .pptx » (UC-30) | Durée de « Préparation des diapositives… » | G |

## H7. Transcription locale hors ligne, mesurée en français (UC-31 ; R-34)

Libellés vérifiés dans : `src/renderer/features/providers/ProvidersPage.tsx`, `ProviderDialog.tsx`,
`src/core/providers/catalog.ts` (« Transcription sur ce poste (moteur inclus) »), `TranscribeStep.tsx`,
`transcription-text.ts`,
`src/core/providers/localStt.ts` (modèle `whisper-small-int8`, destination « ce poste (moteur embarqué, aucune
donnée envoyée) », délai 1 h, 4 h d'audio au plus), `RecordingsPage.tsx`. Critère CH-T : depuis une installation
propre, transcription **sans réseau**. Le moteur réel n'a jamais tourné dans une exécution hébergée (§2).

Avant H7 : réaccorder l'enregistrement de R-1 (H6.4–H6.5).

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H7.1 | Menu « Fournisseurs » → cadre « Transcription » → ligne « Transcription sur ce poste (moteur inclus) » → « Configurer… » | Dialogue « Nouvelle connexion : Transcription sur ce poste (moteur inclus) » ; phrase « Moteur inclus : la transcription se fait sur ce poste, sans adresse ni clé ; le modèle est celui livré avec l’application. » ; aucun champ « Adresse du point d’accès » | — | G |
| H7.2 | Cadre « Contrôle du moteur » → « Vérifier le moteur » (jusqu’à une minute) | Pastille « Test réussi » et étapes cochées | Durée du contrôle ; versions affichées dans les étapes | « Test échoué » : FAIL (étapes recopiées) — moteur absent ou incompatible avec ce poste |
| H7.3 | « Fermer » ; tableau « Connexions de l’espace » : la connexion « Désactivée », « test réussi » → « Activer… » | Fenêtre « Activer « … » » : destination « ce poste (moteur embarqué, aucune donnée envoyée) » ; case « J’accepte ce traitement de ces données sur ce poste. » ; « Activer » | — | G |
| H7.4 | **Couper le réseau** de la machine virtuelle (carte réseau déconnectée dans l'hyperviseur, ou mode avion) | — | Méthode de coupure | — |
| H7.5 | « Enregistrements » → Projet = Essai, Réunion = R-1 → « Importer un fichier audio… » (dialogue Windows) → fichier de l'annexe A (lu à voix haute, durée connue) | Fiche du fichier ; « Langue de l’enregistrement » = « Français » ; phrase « La transcription se fait sur ce poste : le son et le texte ne sont envoyés nulle part. » ; aucune case à cocher | Format du fichier (`.wav`, `.m4a` du Magnétophone de Windows, `.webm` d'une capture H6) | Format refusé ou décodage impossible : noter le message, refaire avec un `.wav` |
| H7.6 | « Transcrire » ; **chronométrer** du clic à l'apparition du texte | Messages « Préparation du moteur (une seule fois) », « Chargement du moteur », « Repérage des passages parlés », « Transcription en cours » avec la barre « Avancement de la transcription » ; puis « Transcription n° 1 — N caractères » (N = nombre de caractères) ; « Détails techniques » (replié) donne « whisper-small-int8 » et « ce poste (moteur embarqué, aucune donnée envoyée) » ; réseau toujours coupé | Mesures de l'annexe A (durée audio, durée de traitement, mémoire, processeur) | Échec ou demande de réseau : FAIL (message exact et conseil affiché) |
| H7.7 | Pendant une transcription d'au moins 10 minutes d'audio (fichier plus long, fictif) : taper une minute dans Word | — | Gêne ressentie : aucune, légère, gênante ; mémoire maximale relevée | Gel de Windows ou de Word : FAIL |
| H7.8 | Comparer le texte obtenu au texte de référence (annexe A) | — | Mots faux, manquants, ajoutés ; nombres et dates ; ponctuation | — |
| H7.9 | **Rétablir le réseau** | — | — | — |
| H7.10 | **Choix du modèle (décision du propriétaire, R-34)** : au vu de H7.6–H7.8, le propriétaire écrit sa décision : garder `whisper-small-int8`, ou demander l'évaluation d'un autre modèle (plus petit si trop lent, plus grand si trop imprécis) | — | Décision écrite, datée, motivée ; la recette ne change rien au produit | — |
| H7.11 | Facultatif, compte réel, audio fictif de l’annexe A seulement : « Fournisseurs » → connexion de transcription externe → « Nouvelle clé » → « Enregistrer la clé » → « Tester la connexion » → activer avec l’accord ; « Enregistrements » → R-1 → « Où transcrire ? » = la connexion externe → « Voir les données envoyées » → cocher « J’accepte l’envoi de cet audio à cette destination, pour cet envoi. » → « Envoyer et transcrire » | « Envoi et transcription en cours… » puis « Transcription n° … » ; « Historique des accords » : ligne « envoi vers … : » suivie de « (envoyé) » (UC-31) | Fournisseur, délai, taux d’erreur | G |
| H7.12 | Avoir une action en retard ; bouton « Rappels » → « Réglages des rappels » : « Notification de bureau » cochée et « Au lancement de l’application » ; Quitter (« Fichier > Quitter ») puis relancer ; décocher puis relancer | Une seule notification Windows, avec des nombres seulement ; décochée : aucune notification (UC-31) | Texte exact ; tout blocage par l’assistant de concentration | G |
| H7.12 bis | Rappels application « fermée » (D-316, EP-14) : réglages par défaut (« Une fois par jour » à 9 h, case « Garder Project OS dans la zone de notification… » cochée), régler l’heure sur la prochaine heure pleine ; fermer la fenêtre par la croix ; attendre l’heure ; puis redémarrer Windows (ou fermer et rouvrir la session) avant l’heure réglée du lendemain, sans ouvrir Project OS | Croix : fenêtre rangée, icône « P » bleue près de l’horloge, message « Project OS reste ouvert dans la zone de notification… » une seule fois ; à l’heure : une notification (nombres seulement) ; après le redémarrage : Project OS démarré sans fenêtre (icône présente, entrée « Project OS » activée dans Gestionnaire des tâches > Applications de démarrage), notification à l’heure ; clic sur l’icône : fenêtre ; clic droit > « Quitter Project OS » : fermeture ; case décochée : entrée de démarrage retirée, la croix quitte ; désinstallation : entrée de démarrage retirée | Icône nette (100 % et 200 %), texte exact, mode Ne pas déranger | G |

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
| H8.6 | Facultatif, clé d’essai fournie par le propriétaire, aucune donnée réelle : « Fournisseurs » → tableau « Assistants » → « Configurer… » → « Nouvelle clé » → « Enregistrer la clé » → « Tester la connexion » ; clé refusée ; « Activer » ; terminer par « Effacer la clé » et « Retirer » comme H8.5 | « Test réussi » (étapes cochées) ; clé jamais réaffichée ; colonne « Clé » = « dans le coffre du poste » ; clé refusée : « Test échoué » lisible sans clé en clair ; « Activer » demande l’accord, ligne « Activée » (UC-40) | Fournisseur, modèle, durée | Clé visible en clair : FAIL majeur |
| H8.7 | Facultatif, Ollama installé ou compte réel, texte fictif : « Ollama (local) » → « Configurer… » → « Tester la connexion » → « Activer » en cochant « Réunion — actions » seulement, avec l’accord ; projet « Essai » → onglet « Assistants » → « Compte rendu (texte envoyé) » = `Marie prépare le budget avant vendredi.` → « Voir les données envoyées » → « Envoyer à … » ; « Valider » ; retirer l’accord et réessayer | « Contenu exact de la requête » montré avant l’envoi ; message « Aucun élément n’a été créé. » après l’envoi ; « Valider » crée l’action ; accord retiré : plus d’envoi (UC-41) | Durée, qualité, avertissement de pare-feu | G |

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
| H10.8 | Fermeture de la fenêtre avec une saisie non enregistrée (V2-6, non essayé sous Windows) : « Projets » → « Nouveau projet » → choisir une méthode → « Nom du projet » = `Essai fermeture` sans valider ; fermer la fenêtre par la croix, puis par Alt+F4 (puis, facultatif, par la barre des tâches) | Dialogue « Quitter sans enregistrer ? » avec « Continuer la saisie » (choix par défaut), « Abandonner les modifications » et, si chaque saisie sait s’enregistrer, « Enregistrer et fermer » ; « Continuer la saisie » laisse l’assistant ouvert avec la saisie ; « Abandonner les modifications » ferme l’application ; sans saisie modifiée, la fenêtre se ferme directement. Même question avec « Personnaliser le menu » modifié. Le brouillon du Studio garde son propre dialogue (« Enregistrer / Quitter sans enregistrer / Annuler ») | Les trois façons de fermer ; focus sur « Continuer la saisie » |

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
| H12.2 | Dans « Recette 0.9 » : « Sauvegarde et restauration » → mot de passe (8 caractères au moins) + « Confirmation » → « Créer une sauvegarde… » ; « Vérifier une sauvegarde… » ; sur un poste vierge ou après désinstallation : accueil → « Restaurer une sauvegarde… » → « Parcourir… » → fichier `.posbackup` → « Mot de passe de la sauvegarde » → « Vérifier la sauvegarde » → « À l’identique » → « Dossier du nouvel espace » → « Restaurer » ; refaire avec un mauvais mot de passe | « Sauvegarde valide » ; l’espace s’ouvre avec le projet « Essai » ; mauvais mot de passe : refus lisible, aucun espace créé ; la restauration en copie est refusée (D-44) (UC-03) | Messages exacts |
| H12.3 | Facultatif : « Sauvegarde programmée » → « Dossier des sauvegardes » → « Parcourir… » → clé USB (`E:\Sauvegardes Project OS`), puis volume FAT32 ou exFAT, puis partage `\\serveur\partage` → « Enregistrer la programmation » → « Sauvegarder maintenant » | La sauvegarde est listée et « Vérifier » la dit valide (UC-03) | Tout refus d’antivirus ou de OneDrive |
| H12.4 | Facultatif : restauration sur poste neuf d’une sauvegarde dont les documents sont rangés dans un dossier partagé (H2.13) : champ « Dossier des documents partagé de l’entreprise » → « Parcourir… » ; essayer un dossier introuvable, puis un dossier qui ne contient pas les documents | Alerte « Restauration impossible » en français, sans message technique ; avec le bon dossier, la restauration aboutit (UC-02, UC-03, UC-25) | Message exact de chaque refus |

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

## H14. Studio et versions de méthode (UC-07 à UC-14)

Libellés vérifiés dans : `src/renderer/features/studio/` (`StudioPage.tsx`, `PackDialogs.tsx`, `ArchiveDialogs.tsx`, `FormLayoutEditor.tsx`, `WorkflowsEditor.tsx`, `ConditionsEditor.tsx`), `projects/MigrationPanel.tsx`, `extensions/CreateDialog.tsx`, `InstallDialog.tsx`.

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H14.1 | Page « Méthodes » → méthode publiée → « Exporter… » → fenêtre « Exporter « <nom> » v<version> » → cocher « Exporter sans mon nom » → « Parcourir… » (dialogue Windows, Documents) → « Exporter » ; refaire sans la case | « Pack exporté : <chemin> » ; dans le Bloc-notes, le `.json` a son champ `author` vide ; sans la case, il porte le nom (UC-13) | — | G |
| H14.2 | « Consulter « <nom> » v<version> » d’une méthode d’essai → « Archiver la version <v> de « <nom> » » | « Archiver la version » grisé tant que « Motif de l’archivage » est vide ; après le motif : « Archivée le … » avec le motif ; la version n’est plus proposée dans « Nouveau projet » ; archivage écrit au « Journal » ; rien n’est supprimé (UC-13) | — | G |
| H14.3 | « Copier » la méthode d’un projet et publier la copie ; fiche du projet → « Version de la méthode » → « Changer pour une copie de cette méthode » → « Examiner le passage à « <copie> » » → « Passer à « <copie> » v<version> » ; « Annuler la migration » ; Quitter puis relancer | « Historique » nomme les deux méthodes, rien n’est perdu ; « Annuler la migration » rend la méthode d’origine ; état conservé après la relance (UC-14) | — | G |
| H14.4 | Brouillon d’une copie de « Méthode simple » : « Plus d’options » → « Réglages détaillés » → onglet « Types d’éléments », type « Action » : « Libellé du nouveau champ » = `Charge (j)`, « Type du nouveau champ » = Nombre → « Ajouter le champ » ; « Minimum » = 0 ; « Enregistrer le brouillon » ; publier, créer un projet, « + Action » : saisir `2.5` ; Quitter puis relancer | « Toutes les modifications sont enregistrées » ; « Validation : aucune erreur bloquante. » ; « Charge (j) » est proposé dans « + Action » et `2.5` est enregistré ; valeur conservée après la relance (UC-07) | — | G |
| H14.5 | Même brouillon : « Ajouter une section — Action » → intitulé → « Ajouter la section » ; placer un champ dedans ; publier, créer un projet, « + Action » ; une section dont un champ est en erreur ; relancer | Section repliable avec son champ ; la section en erreur s’ouvre seule ; mise en page identique après la relance (UC-08) | — | G |
| H14.6 | Onglet « Tableau de bord » du brouillon → « Composer le tableau de bord » → « Retirer l’encart Dernières modifications » ; « Encart à ajouter au tableau de bord » = « Liste de la vue « Actions » » → « Ajouter l’encart » ; « Titre de l’encart » = `Actions en cours` ; « Statuts retenus » : « En cours » ; remonter l’encart en tête ; enregistrer, publier, créer un projet | L’encart est le premier du tableau de bord, avec le lien vers la vue ; rien de coupé à 1366 × 768 et 150 % (UC-08) | — | G |
| H14.7 | Onglet « Étapes », « Rôles de projet » : « Libellé du nouveau rôle de projet » = `Sponsor` → « Ajouter le rôle » ; « Rôle décideur du jalon de l’étape 1 » = Sponsor ; publier, créer un projet ; onglet « Étapes et jalons », « Rôles du projet » : « Personne du rôle « Sponsor » » = une personne → « Enregistrer » ; Quitter puis relancer ; « Retirer » | Notification « Rôle « Sponsor » attribué à … » et « Décideur attendu du jalon : Sponsor (…) » ; attribution présente après la relance ; notification de retrait ; onglet « Historique » : attribution et retrait écrits (UC-09) | — | G |
| H14.8 | Onglet « Statuts » du brouillon, « Déclarées », transition « Tout statut → Terminée » : « Ajouter une condition sur les éléments liés » (type « Décision », statut « À instruire » coché dans le groupe « Statuts des éléments liés »), « Message d’explication » = `{n} décision liée reste à instruire.` ; publier ; projet avec A-1 et D-1 reliés (onglet « Dépendances », « Dépendance ajoutée ») ; Quitter puis relancer ; prendre la décision D-1 | Dans la fiche d’A-1, « Terminée » est grisé avec « 1 décision liée reste à instruire. » ; même refus après la relance ; une fois D-1 décidée, « Terminée » est possible. Le message est saisi par l’auteur de la méthode, le produit n’en fournit pas (UC-10) | — | G |
| H14.9 | Brouillon : trois champs « Nombre » `Charge (j)`, `Taux journalier`, `Coût (€)` ; sur « Coût (€) » cocher « Champ calculé (formule) », « Opération — Formule » = « Multiplication », valeurs « Charge (j) — nombre » et « Taux journalier — nombre » ; essayer « Titre — texte » ; aperçu avec 2.5 et 450 ; onglet « Vues » : colonne « Coût (€) » dans « Actions » ; publier ; projet : Charge 2.5 et Taux 450 ; Quitter puis relancer | « Formule cohérente. » ; « Titre — texte » donne une erreur écrite ; « Résultat : 1125 » ; coût 1125 dans le projet, même valeur après la relance (UC-11) | — | G |
| H14.10 | Projet « Méthode simple », « + Action » : Début aujourd’hui, Échéance +4 jours ; puis échéance avant le début ; puis « En cours » sans responsable. Projet « Méthode par phases » : « Décider le jalon… » avec des prérequis non remplis → « Exception justifiée… » → « Motif de l’exception justifiée » → « Passer avec une exception justifiée » ; onglet « Historique », « Exceptions justifiées uniquement » | Durée 5 ; « L’échéance ne peut pas précéder la date de début. » et « Enregistrer » refusé ; « devrait avoir un responsable » et A-1 dans « À vérifier » du tableau de bord ; ligne « EXCEPTION JUSTIFIÉE : « … » » à l’historique (UC-11) | — | G |
| H14.11 | Brouillon dont une transition exige « Responsable » → « Réglages détaillés » → onglet « Simulation » : « Statut actuel de l’exemple » = « En cours » ; saisir « Responsable (exemple) » ; ajouter un statut sans issue | « Aucune alerte : aucun statut inaccessible, impasse, condition impossible ni cycle sans issue détecté. » ; transition vers « En validation » « bloquée » avec « Le champ « Responsable » doit être renseigné. » puis « autorisée » ; rien n’est enregistré ni créé ; le statut sans issue donne « Impasse » ou « Statut inaccessible » avec « Voir : … » (UC-12) | — | G |
| H14.12 | Menu « Extensions » → « Créer une extension… » : « Nom de l’extension » = `Essai partage`, « Identifiant » = `partage.essai`, « Version » = `1.0.0`, cocher la méthode publiée → « Parcourir… » → dialogue « Enregistrer l’extension » (nom proposé `partage.essai-1.0.0.posext`) → « Créer le fichier » ; « Installer une extension… » → « Parcourir… » → dialogue « Choisir une extension » → « Rapport d’inspection » → « Installer l’extension » ; « Désactiver… » (confirmer) ; « Réactiver » ; « Désinstaller… » (confirmer) | « Extension créée : <chemin> » ; « Rapport d’inspection » avec « Code exécutable : aucun signalé … » ; « Extension installée : Essai partage 1.0.0 » suivi des ajouts ; le projet de la méthode reste intact après la désactivation (UC-38) | Tout message | « Erreur interne inattendue » : FAIL |

## H15. Pilotage : risques, budget, références (UC-17, UC-18, UC-19)

Libellés relevés dans `src/renderer/features/projects/` (`BaselinesTab.tsx`, `CockpitView.tsx`) et `src/core/methods/library/cinq-temps-*.ts`.

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H15.1 | Copier `docs\exemples\exemple-methode-pilotage.json` dans `C:\Users\Public\Recette\` ; « Méthodes » → « Importer un fichier » → « Parcourir… » → « Lire le pack » → « Importer » ; « Nouveau projet » → cette méthode → `Pilotage` → « Créer le projet » | « Méthode importée : Méthode simple — exemple de pilotage v1.0.0 » ; projet créé (UC-17, UC-18) | — | G |
| H15.2 | Onglet « Risques » → « Nouvel élément : Risque » → « Titre » = `Indisponibilité du prestataire`, « Probabilité » = « Probable », « Impact » = « Critique » → « Créer » ; onglet « Tableau de bord » | Matrice à Probable × Critique ; registre avec le niveau « Critique » (12) écrit en toutes lettres et coloré ; encart « Risques principaux » qui le cite ; « Voir la matrice et le registre » ouvre « Risques » (UC-17) | — | G |
| H15.3 | Projet « Pilotage » : onglet « Budget » → « Nouvel élément : Ligne budgétaire » → « Objet de la dépense » = `Serveurs`, « Montant prévu » = `10000`, « Montant engagé » = `12500` → « Créer » ; onglets « Charge » puis « Tableau de bord » | B-1 affiche « Dépassement (engagé) » ; l’onglet « Charge » s’ouvre ; encart « Budget » qui cite B-1 ; « Voir le budget détaillé » ouvre « Budget » (UC-18) | — | G |
| H15.4 | Ajouter la méthode par H2.15 ; « Nouveau projet » → « Management de projet (inspirée du PMBOK® Guide) » → `Refonte réseau` → « Créer le projet » ; ligne budgétaire « Montant prévu » = `12000` ; onglet « Références » → « Créer une référence… » → « Enregistrer la référence » | Onglet « Références » proposé (il l’est quand la méthode a un type de demande de changement) ; référence n° 1 ; tableau de coût à 12 000 « prévu » (UC-19) | Si l’espace propose aussi la version « 8e édition » de cette méthode : laquelle a été utilisée | G |
| H15.5 | Onglet « Changements » → « Demande de changement » `Doubler la capacité` → « Instruire » → « Impact sur le délai (jours) » = `5` → « Enregistrer » ; « Approuver » → « Commentaire pour « Approuver » » = `Accord du comité` → « Confirmer » ; refaire sans impact renseigné | « Approuvée » ; sans impact renseigné : refus lisible (UC-19) | — | G |
| H15.6 | « Budget » : « Montant prévu » = `14000` ; onglet « Références » : « Créer une référence… » avec « Demande de changement approuvée » préremplie ; comparer à l’état actuel ; Quitter puis relancer ; « Comparer à la référence n° 1 » puis « n° 2 » ; projet « Méthode simple » sans budget | La ligne « prévu » montre 12 000, 14 000, écart +2 000 ; deux références ; état actuel contre la n° 2 : aucun écart ; mêmes valeurs après la relance ; sans budget : aucun tableau de coût, jamais de « 0 » inventé (UC-19) | — | G |

## H16. Étapes, jalons, clôture, archivage (UC-20, UC-22)

Libellés relevés dans `src/renderer/features/projects/ClosurePanel.tsx`, `ProjectsPage.tsx` et le Studio. Le mot « Phase » n’apparaît que dans le nom de la méthode fournie « Méthode par phases ».

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H16.1 | « Nouveau projet » → « Méthode par phases » → `Déploiement messagerie` → « Créer le projet » ; onglet « Tableau de bord » | « Étapes du projet » : Cadrage, Réalisation, Clôture, Cadrage en cours ; le tableau de bord annonce le jalon « Validation du cadrage » (UC-20) | — | G |
| H16.2 | Onglet « Livrables » → « + Livrable » → `Note d’objectifs` ; onglet « Étapes et jalons » → « Date prévue du jalon « Validation du cadrage » » = une date passée ; onglet « Tableau de bord » | L-1 est rattaché à Cadrage ; le tableau de bord dit « date dépassée » (UC-20) | — | G |
| H16.3 | « Étapes et jalons » : lire les prérequis ; « Décider le jalon… » : « Refusé » + « Motif du refus » = `Objectifs à reformuler` → « Enregistrer la décision » | Prérequis « Au moins un livrable du cadrage est validé. » non rempli, citant L-1 ; « Validé » absent ; la décision est à l’historique et Cadrage reste en cours (UC-20, UC-09) | — | G |
| H16.4 | Valider L-1 ; « Décider le jalon… » → « Validé avec réserves » + « Réserves » = `Budget à confirmer` ; avec une « Action » ouverte : « Passage par exception justifiée » + « Motif de l’exception justifiée » ; puis « Validé » ; Quitter puis relancer | Réalisation devient l’étape en cours ; Clôture en cours, décision tracée (nom, date) et non modifiable ; « Toutes les étapes sont passées » ; mêmes décisions et même date prévue après la relance ; aucun mot « Phase » hors du nom de la méthode (UC-20) | — | G |
| H16.5 | « Nouveau projet » « Méthode simple » `Migration messagerie`, « + Action » ; fiche du projet : « Clôturer le projet… » → « Bilan de clôture » → « Enregistrer la décision » ; « Archiver » ; page « Projets » : filtres « Actifs », « Clôturés », « Archivés » ; Quitter puis relancer ; « Sortir des archives » ; « Rouvrir le projet… » | « Archiver » absent tant que le projet est actif ; badge « Clôturé » puis « Archivé » ; une fois archivé : « Rouvrir le projet… » absent, « Sortir des archives » présent, aucun bouton « + … » de création ; le projet archivé est dans « Archivés » et plus dans « Clôturés » ; bilan dans l’historique des décisions après la relance ; « Sortir des archives » rend « Clôturé » ; « Rouvrir le projet… » demande un « Motif de la réouverture » puis le projet est actif (UC-22) | — | G |

## H17. Portefeuille et export Visio (UC-21)

Libellés relevés dans `src/renderer/features/portfolio/` (`PortfolioPage.tsx`, `ExportDependenciesAction.tsx`) et `projects/`.

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H17.1 | Deux projets `Infrastructure` et `Messagerie`, une action dans chacun ; projet `Messagerie` → « Dépendances » → « Élément du projet (aval) » = A-1 → « Rechercher la cible (référence, titre, projet) » = `serveurs` → « Dépend de (amont) » → « Ajouter la dépendance » | Ligne « Projet Infrastructure » ; « 1 dépendance de ce projet » (UC-21) | — | G |
| H17.2 | Menu « Portefeuille » → onglets « Indicateurs », « Dépendances », « Charge partagée » | Chaque valeur ouvre le projet source (UC-21) | Durée d’affichage de chaque onglet (aucun seuil écrit) | G |
| H17.3 | « Dépendances » → « Exporter le graphe (.vsdx)… » → dialogue Windows « Exporter le graphe des dépendances », filtre « Diagramme Visio (.vsdx) » ; double-clic dans Visio ; refaire vers le même fichier, « Oui » puis « Non » au remplacement | « Graphe exporté : » suivi des nombres d’éléments et de dépendances et du chemin ; Visio ouvre sans réparation deux formes et une flèche amont → aval ; « Oui » : « … ; fichier existant remplacé » ; « Non » : fichier inchangé (UC-21) | Version de Visio ; sinon LibreOffice Draw | G |

## H18. Réunions : propositions et compte rendu (UC-32 à UC-35)

Libellés relevés dans `src/renderer/features/meetings/` (`MeetingView.tsx`, `ReviewPanel.tsx`). Non ajouté : l’alerte de contradiction (`already_decided`, UC-34), faute de geste d’écran établi par un essai de bout en bout.

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H18.1 | R-1 → « Tenue » : participants « Alex » (présent) et « Sam » (« Présence » = « Absent »), un texte dans un point → « Enregistrer les notes » ; « Compte rendu » → « Générer le brouillon » → « Publier la version 1 » ; « Publier la version 2 » | « Présents : Alex », « Absents : Sam », « Faits et échanges » reprend la note ; version 1 « Figée » ; « Publier la version 2 » inactif avec « Aucune différence avec la version 1 : rien à publier. » (UC-32) | — | G |
| H18.2 | Compte rendu publié → « Format » = « Document Word (DOCX) » → « Ranger dans la réunion » ; « Enregistrer sous… » (dialogue Windows) ; ouvrir dans Word ; refaire en « Page web (HTML) » dans Edge | « Copie rangée dans la réunion : … .docx » ; « Compte rendu enregistré : … » ; Word ouvre sans réparation ; Edge affiche la page (UC-32) | Nom, dossier et question de remplacement du dialogue Windows | G |
| H18.3 | Dans un point : « Proposer une action ou une décision » → action `Rédiger le cahier des charges`, « Responsable » = `Alex` → « Enregistrer la proposition » ; puis une décision `Héberger en interne` | Onglet « Propositions (2 en attente) » ; onglet « Actions » du projet : aucune ligne nouvelle (UC-33) | — | G |
| H18.4 | Onglet « Propositions » : l’action → « Modifier puis accepter » → changer « Échéance » → « Accepter avec ces modifications » ; la décision → « Rejeter » | A-2 dans « Actions » ; « Confirmer le rejet » inactif tant que « Motif du rejet » est vide, puis actif ; plus aucune proposition en attente (UC-33) | — | G |
| H18.5 | A-1 « Recenser les besoins » existe ; nouvelle proposition d’intitulé `Recenser les besoins` ; changer l’intitulé | Alerte « Doublon possible de A-1 » sans blocage ; « Extrait source (note de réunion) » prérempli ; l’alerte disparaît quand l’intitulé change ; « Enregistrer la proposition » reste possible (UC-34) | — | G |
| H18.6 | Après H18.4 : onglets « Actions », « Kanban », « Planning », « Calendrier » ; fiche A-2 ; « Compte rendu » → « Publier la version 1 » ; « Planifier une réunion » (R-2) ; Quitter puis relancer | A-2 sous la même référence partout (« À faire » au Kanban) ; fiche A-2 : « validée par <nom> » et « modifiée avant validation » ; A-2 proposée parmi les suites de R-2 ; tout conservé après la relance (UC-35) | — | G |

## H19. Communications à copier (UC-23)

Libellés relevés dans `src/renderer/features/communications/`.

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H19.1 | Projet « Essai » avec une action en retard → « Communications » → « Modèle standard » = « Alerte de retard » → « Ajouter ce standard » | Aperçu aux valeurs réelles, jamais inventées ; « À compléter dans le texte copié : … » si une valeur manque (UC-23, UC-25) | — | G |
| H19.2 | « Format de copie » = « Mail (objet + corps) » → « Copier » → Ctrl+V dans Outlook | Objet puis corps, texte lisible, accents corrects (UC-23) | Comportement de l’objet | G |
| H19.3 | « Format de copie » = « Teams (Markdown simple) » → « Copier » → coller dans Teams | Texte lisible (UC-23) | Mise en forme obtenue | G |
| H19.4 | « Format de copie » = « Word (mise en forme riche) » → « Copier » → coller dans Word | Notification « Copié avec mise en forme : collez dans Word » ; titres et listes conservés (UC-23) | — | G |

## H20. Comptes et partage de projet en équipe (UC-36)

Libellés relevés dans `src/renderer/features/access/` (`MembersPage.tsx`, `SharingTab.tsx`). Non ajouté : deux attributions de rôle concurrentes sur deux postes (UC-09), en attente de FIN-A.

| N° | Action | Attendu | À noter | En cas d'écart |
|---|---|---|---|---|
| H20.1 | Espace d’équipe (H9.2) avec « Nina » et « Max » : « Membres et rôles » → « Choisir mon compte » = Nina → « Utiliser ce compte » ; « Nouveau projet » `Projet de Nina` | Nina est propriétaire ; onglet « Partage » visible (UC-36) | — | G |
| H20.2 | « Partage » → « Donner accès » : « Personne » = Max, « Accès » = Lecture ; passer « Accès de Max » en Modification ; compte = Max | Projet visible pour Max ; onglet « Partage » sans « Donner accès » ni « Changer le propriétaire » (UC-36) | — | G |
| H20.3 | Compte = Nina → « Changer le propriétaire » : « Nouveau propriétaire » = Max, « L’ancien propriétaire garde » = Lecture, « Motif » = `Essai` | Bouton inactif sans motif ; Max propriétaire, Nina en Lecture, jamais zéro propriétaire (UC-36) | — | G |
| H20.4 | « Membres et rôles » → « Comptes » : cocher « Max lit tout l’espace » ; compte = Max ; « Désactiver » Max ; « Utiliser ce compte » = Max ; « Réactiver » | Max voit tout en lecture, écriture refusée ; après « Désactiver », « Réactiver » apparaît et « Utiliser ce compte » = Max est refusé ; « Réactiver » rétablit ; colonne « Responsable (N+1) » lisible (UC-36) | — | G |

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
| Durée de traitement | chronomètre, du clic sur « Transcrire » à l'affichage de la ligne « Transcription n° … » | |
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
