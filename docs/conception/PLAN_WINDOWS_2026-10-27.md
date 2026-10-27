# Plan de préparation Windows 11 (CONC-WIN-PLAN)

- **Chantier** : `CONC-WIN-PLAN`, branche `claude/conc-win-plan`, base `claude/scr-integration` à **`dd53e9dbb72b4ae386e6bbed89555d85bda980e6`** (`git rev-parse HEAD`, 2026-10-27, « Fusion T5 (jalon J1), décision D-52… »).
- **Nature** : conception seulement. Aucun code, aucun workflow lancé, aucune dépense, aucune exécution Windows. Les chiffres de coût sont des estimations.
- **Décision servie** : D-50 (`docs/DECISIONS.md:58`), priorité Windows 11 « après la chaîne assistants Projet » ; jalon J1 atteint selon la fiche (`AP-T5-PANNEAU`, commit `2d79014`).
- **Légende** : **[lu]** relevé dans un document ou un fichier cité ; **[déduit]** conclusion tirée de ces lectures ; **[proposé]** proposition de ce plan ; **[ouvert]** point que ni les documents ni le code ne tranchent ; **[H]** estimation chiffrée.
- **Limite de la lecture** : j'ai lu en entier la fiche, `CLAUDE.md`, `VERIFICATION_WINDOWS.md` §1 à §3 et les sections H6 à H8, `VERIFICATION_WINDOWS_CHECKLIST.md`, `CORR-WIN-X4.md`, `COMPOSANTS_FACULTATIFS.md`, `DEVELOPMENT.md`, les workflows de qualification ONE et X4, `electron-builder.yml`, `scripts/dist-win.mjs` (début), `scripts/one/Cargo.toml` et `limits.rs` (cadre). Le reste (`VERIFICATION_DEUX_PC.md`, `RECETTE_WINDOWS_*.md`, `CORR-WIN-RETRAITS.md`, `PASSE_COMPLETE` §1, `STATUS.md`, `recette-windows.yml`, `verifier-windows.ps1`) a été lu par titres, passages ciblés et recherche de mots ; ce qui en est tiré est marqué comme tel quand c'est fragile.

---

## 1. État réel par sujet

### 1.1 Installateur et version

- **[lu]** `package.json` : version `0.9.0`. `scripts/distributed-versions.mjs` : versions remises `0.4.0` à `0.8.0` ; `0.9.0` n'y figure pas.
- **[lu]** `STATUS.md` (ligne T1-W) : le dernier installateur construit en session Cloud est la **0.7.0** (112,0 Mo, `95d065a`, 2026-09-30, découpé en 4 morceaux). Une recette par un agent a eu lieu le 2026-10-04 sur `54f961c` (**0.8.0**) sous Windows réel, installation silencieuse réussie. `PASSE_COMPLETE` §1 B : « aucun installateur de la version actuelle (0.9.0) n'est livré ».
- **[lu]** Le job `installateur` de la recette hébergée construit bien un installateur 0.9.0 (`dist:win`), l'installe en silence, rejoue l'e2e dessus, le désinstalle (run 38980506888 sur `644fd500`), mais « l'installateur construit n'est jamais publié » (en-tête de `recette-windows.yml`).
- **[déduit]** Un installateur 0.9.0 n'a donc **jamais été remis**. Il a été construit et exercé dans un runner jetable, sur une révision (`644fd500`) antérieure de nombreux commits à `dd53e9db`. Le binaire de la recette humaine devra être reconstruit à part ; son lien avec le binaire qualifié ne passe que par l'empreinte d'`app.asar` (`VERIFICATION_WINDOWS.md` §3 point 8, H1.10).
- **[ouvert]** Le numéro de version à remettre : `0.9.0` n'est pas dans `DISTRIBUTED_VERSIONS`, mais le code a beaucoup changé depuis la construction hébergée. Faut-il rester en 0.9.0 ou monter ? Le garde de `dist-win.mjs` n'interdit que les versions déjà remises.
- **[lu]** NSIS par utilisateur, x64 seulement (`electron-builder.yml` : `perMachine: false`, `arch: [x64]`), sans élévation. Construction possible depuis Linux avec Wine (`scripts/cloud/install-wine.sh`, `DEVELOPMENT.md`, annexe B de `VERIFICATION_WINDOWS.md`).

### 1.2 Signature

- **[lu]** Décision 7A : aucune signature, diffusion de test restreinte ; R-24 : aucun achat de certificat, nom et signature décidés avant diffusion ; `signAndEditExecutable: false` dans `electron-builder.yml`.
- **[déduit]** L'installateur non signé déclenchera SmartScreen ou Smart App Control sur Windows 11. Aucune exécution hébergée ne peut le voir (installation `/S`). Seul un humain sur Windows 11 le constate (H1).
- **[ouvert]** Smart App Control en mode « activé » peut bloquer purement un exécutable non signé, sans contournement par l'utilisateur sur un poste neuf. Aucun document lu ne dit ce qui se passe sur ce cas ; il se constate à la recette et peut remettre en cause 7A pour toute diffusion hors du poste du propriétaire.

### 1.3 Exécution hébergée `windows-2022`

- **[lu]** `recette-windows.yml` : étendues `tests`, `e2e-sources`, `installateur`, `tout`, plafonds de 150, 90 et 120 minutes ; lancement par un commit de `.github/recette-windows.demande.json` (`cost_authorized: true`) ou `workflow_dispatch`. Machine : Windows Server 2022, **compte administrateur intégré**.
- **[lu]** Dernier résultat entièrement vert : run 38980506888 sur `644fd500` : Vitest 4 485 réussis, 211 ignorés, 0 échec ; rejeu sous le Node d'Electron 72 réussis ; e2e sources 137 réussis, 5 ignorés ; installateur : e2e installé 132 réussis, 10 ignorés ; désinstallation code 0.
- **[lu]** Ce que ce vert **ne prouve pas** : Windows 11, compte standard, SmartScreen, menu Démarrer, dialogues natifs (simulés), Office, micro réel (fichier WAV), moteur de transcription réel (factice), deux postes réels (boucle locale), Win+V, mise à l'échelle, veille (`VERIFICATION_WINDOWS.md` §2).
- **[lu]** La tentative suivante (run 38986356989, `2a2dde1c`) n'a **pas démarré** : « recent account payments have failed or your spending limit needs to be increased ». **[ouvert]** Cet état de facturation n'a pas été revérifié depuis le 2026-10-17 ; rien dans les documents ne dit qu'il est réglé.
- **[lu]** Après `644fd500`, le code a changé (`sync/reduced.ts`, `station.ts`, `authority.ts`, `acl.ts`, `dist-win.mjs`, portages des PR #11, #13, #14) et, depuis, de nombreuses tranches de `claude/scr-integration` (hors de ce que j'ai relevé). **[déduit]** Aucune preuve hébergée n'existe sur la tête `dd53e9db`.
- **[lu]** Essais « remis dans le rejeu sous le Node d'Electron, pas encore rejoués sous Windows » : lecteur Access (`imports-access-cleanup`, `imports-access-leftover`), B1/M3 (`documents-readonly-*`), B3 (`sync-point-etat-lecture-seule`) (`CORR-WIN-RETRAITS.md`, « Constat d'origine »). Plusieurs sont rejoués par la recette demandée le 2026-10-17 qui n'a pas démarré. **[déduit]** À confirmer à la prochaine exécution.
- **[lu]** Un lot d'essais est ignoré sous Windows « avec motif » ; un chantier d'inventaire des ignorés était en cours (`STATUS.md`).

### 1.4 OneNote sous Windows (UC-23, UC-25)

- **[lu]** Lecteur `.one` actif sous Linux x64 seulement ; ailleurs « plate-forme non prise en charge » (`one.ts`). Confinement Linux : Bubblewrap obligatoire, sans repli (décision 11A, 2026-10-15) : espaces de noms utilisateur, réseau, PID, IPC, UTS, racine tmpfs, environnement vidé. **11A ne dit rien des autres plateformes** (`COMPOSANTS_FACULTATIFS.md`).
- **[lu]** Ce qui existe côté Windows : `limits.rs` installe un **Job Object** (mémoire 512 Mio par processus, CPU 5 s, un processus actif, kill-on-close) et le vérifie ; le contrat accepte `windows-job-object` (`src/core/documents/one.ts:118`). Le parseur refuse en outre toutes les méthodes FileSystem (`DenyFs`) et le parent impose 8 s, plafonds de flux et destruction des descendants. `LECTEUR_ONE.md` : « Ces quotas et `DenyFs` ne constituent pas à eux seuls un bac à sable du système ».
- **[lu]** Qualification Windows (workflow `qualification-one-windows.yml`, diagnostic administrateur) : préparation native et **31 essais natifs réussis**, statut **INCOMPLETE** avec exactement deux raisons : `STANDARD_ACCOUNT_NOT_ATTESTED`, `JOB_REFUSAL_NOT_TESTED` (schéma `qualify-windows.mjs`). `productWindowsQualified` est `false` par construction.
- **[lu]** Le paquet Windows n'embarque pas le lecteur : seul `linux.extraResources` porte `build/one/linux-x64` (`electron-builder.yml`). Rust 1.90.0 MSVC épinglé par empreintes (`windows-toolchain.json`) ; dépendance Windows : `windows-sys` 0.61.2 (`Cargo.toml`).
- **[déduit]** Il manque pour un lecteur Windows : (a) un **confinement de système de fichiers et de réseau** (le Job Object n'en fournit pas), (b) la preuve sous un compte standard, (c) le refus par le Job parent, (d) l'ajout du composant au paquet Windows et du manifeste épinglé, (e) la levée de l'inactivité, avec revue de la table d'exceptions de `formats-matrix` (`COMPOSANTS_FACULTATIFS.md`).
- **Alternatives de confinement à Bubblewrap** (aucune n'est dans le dépôt ; toutes sont **[proposé]** et à éprouver par un essai) :

| Option | Principe | Pour | Contre ou inconnue | Licence |
|---|---|---|---|---|
| A. AppContainer (conteneur d'application sans capacité) + Job Object | Lancer le binaire dans un AppContainer : sans capacité réseau et avec accès disque limité aux seuls objets autorisés | Mécanisme du système, sans dépendance livrée ; c'est déjà l'alternative nommée par la conception des extensions (`EXTENSIONS_CODE.md` : « conteneur d'application sans capacité réseau ») ; partage possible du lanceur avec X4 | Code natif à écrire (`windows-sys` : fonctionnalités supplémentaires à épingler) ; ACL sur le dossier du binaire ; comportement de Defender et des profils non essayé | API Windows ; `windows-sys` déjà adopté (MIT ou Apache-2.0 selon son propre dépôt **[ouvert : vérifier l'avis livré]**) |
| B. Jeton restreint + intégrité basse + Job | Version « historique » du bac à sable | Disponible partout, y compris Windows 11 Famille | N'interdit pas à elle seule le réseau ; exige une vérification d'un refus réel de lecture | API Windows |
| C. Lecteur compilé en WebAssembly, exécuté dans le Node de l'application | Pas d'API hôte dans le module : le confinement est celui du moteur | Même mécanisme sur toutes les plateformes ; supprime Bubblewrap à terme ; cohérent avec la piste « moteur sans API hôte » de `EXTENSIONS_CODE.md` | Compilation de `onenote_parser` en `wasm32` non essayée ; limites de mémoire et de temps à imposer côté hôte ; remet en cause une décision 11A (Linux) si étendu | Parseur MPL-2.0 (sources fournies, `LECTEUR_ONE.md`) ; chaîne Rust déjà épinglée |
| D. Windows Sandbox | Bac à sable du système | Fort | Absent de Windows Famille (le propriétaire a déjà essayé sous « Windows 10 Famille », `STATUS.md`) ; lourd, démarrage lent, hors parcours d'import | Fonction Windows, à licence Windows |
| E. WSL2 + Bubblewrap | Reprendre le profil Linux | Même profil que 11A | Dépendance lourde installée par l'utilisateur ; hors périmètre « un seul clic » ; non reproductible par exécution hébergée sans effort | Bubblewrap LGPL-2.0+ **[ouvert, non lu dans le dépôt]**, non livré |

- **[proposé]** Étudier **A** d'abord (même mécanisme que X4 : un seul lanceur Windows partagé, un seul responsable au registre, CTRL-5), avec **C** comme repli de conception si A ne tient pas sur Windows Famille. **E** et **D** écartées d'office pour le produit.

### 1.5 Extensions à code sous Windows (UC-38)

- **[lu]** `PLATFORM_ACTIVATION.win32.active=false` (`src/main/extension-host/probe.ts:69`, règle unique `src/core/extensions/platform.ts`), refus à tous les points d'entrée (`STATUS.md`, SEC-2d/2g). Seules les extensions déclaratives fonctionnent.
- **[lu]** X4, run 38873814039 sur `2993651798fd…`, `windows-2022`, compte standard jetable : **27 parcours fonctionnels PASS**, **10 cas natifs `NOT_TESTED`** (fichier utilisateur, réglages, espace, coffre, écriture hors portée, environnement, réseau, enfant, lecture et écriture du processus témoin), motif `NATIVE_INSTRUMENTATION_NOT_IMPLEMENTED`. Le schéma refuse un `PASS` forgé ; le rapport ne peut pas être `qualified`. Coût : 16 lancements, ≈ 69 minutes cumulées.
- **[lu]** La portée revue A/B exclut l'injection, l'écriture de mémoire distante et l'exécution native dans un autre processus ; les compléter exige une **nouvelle attribution et une revue B/C**. `windows-2022` ne serait de toute façon pas une qualification Windows 11 (`CORR-WIN-X4.md`).
- **[déduit]** UC-38 sous Windows exige : instrumentation des dix cas dans le vrai renderer confiné, revue indépendante, exécution sur Windows 11 avec compte standard. Rien de cela n'est faisable en session Cloud seule.

### 1.6 ODB réel (UC-06)

- **[lu]** ODB : profil qualifié **Debian 13 amd64** seulement (LibreOffice Base 25.2, pyuno, Java 21, Bubblewrap 0.12.0 exact) ; Windows et macOS : `PLATFORM_UNSUPPORTED` ; « non préparable » en session Cloud Ubuntu (miroirs Debian refusés, Bubblewrap 0.9.0). Le sort de l'exigence est une décision ouverte du propriétaire (options A, B, C dans `ODB.md`).
- **[déduit]** L'ODB n'a **aucun chemin Windows** : pas de plan Windows possible ici sans une conception propre (ni LibreOffice Base ni Bubblewrap sous Windows ne sont prévus). Le préparer pour Windows relève d'un autre chantier. Le plan Windows ne le couvre pas ; il le signale au propriétaire comme **annonce à retirer ou à assumer** (« Linux seulement »).

### 1.7 Access sous Windows (UC-06)

- **[lu]** Lecteur Access (Jackcess 5.0.3 épinglé + Java 21 installé séparément) disponible sur toute plateforme ; la recette hébergée l'essaie avec `JAVA_HOME_21_X64`, `verifier-windows.ps1` l'essaie si un JDK 21 existe ; sans JDK 21, essais ignorés avec motif.
- **[lu]** `COMPOSANTS_FACULTATIFS.md` « Limites » : ces étapes **n'ont pas été exécutées sous Windows** (présence de `JAVA_HOME_21_X64`, lecture de `java.home`, borne de 10 s, Defender sur le renommage de `build/access`, durée des essais, verdict de `formats:accdb:import`).
- **[ouvert]** Une partie du rejeu sous Electron de l'Access est « pas encore rejouée ». À confirmer à la prochaine exécution hébergée (voir 1.3).
- **[lu]** Le JDK 21 n'est jamais livré (`docs/DEPENDENCIES.md`) : sur le poste du propriétaire, l'import Access exige qu'il l'installe. **[ouvert]** Message d'absence de Java sur Windows 11 : non relevé.

### 1.8 Coffre DPAPI sur un compte standard

- **[lu]** Le DPAPI (Electron `safeStorage`) est vérifié **seulement pour le compte administrateur du runner** (`vault.spec.ts`, parcours empaqueté). Persistance après relance, `secrets.json` sans clé en clair sur compte standard : H8 (humain).
- **[lu]** X4 : le harnais fournit un `VaultManager` à magasin mémoire (commit `40a7c92c`) ; il ne prouve donc rien du DPAPI. Les cas natifs « coffre » sont `NOT_TESTED`.
- **[déduit]** Rien ne prouve DPAPI sous un compte standard, ni un profil itinérant ou une réinitialisation de mot de passe (celle-ci rend les clés illisibles ; comportement produit non relevé). **[ouvert]**

### 1.9 Audio et micro

- **[lu]** Micro simulé (`--use-file-for-fake-audio-capture`) et moteur de transcription factice dans la recette hébergée ; H6 (micro réel, accord avant capture, icône du micro, pause muette) et H7 (transcription locale sans réseau, mesures R-34) sont humains. Le moteur réel n'a jamais tourné en exécution hébergée.
- **[déduit]** Aucun substitut automatique honnête : `RECETTE_WINDOWS_OUTILS.md` §4.5–4.6 range l'icône du micro, l'écoute et la qualité parmi ce qui ne s'automatise pas. Un micro réel dans une VM dépend de l'hyperviseur (passage USB ou entrée audio) : **[ouvert]** non essayé.

### 1.10 Deux postes réels (UC-42)

- **[lu]** `VERIFICATION_DEUX_PC.md` : D1 à D20, deux postes, HTTPS épinglé, pare-feu, conflits, invitée, partages, sortie de l'équipe ; tout ce qui a été prouvé le fut en boucle locale ou à deux postes simulés.
- **[lu]** `PASSE_COMPLETE` §3, §6 : cinq **conflits à deux postes** sont des défauts ouverts connus (A2, A3, A5, A6, RV1) et les documents ne sont pas répliqués entre postes ; la décision « corriger ou accepter » est encore au propriétaire. **[déduit]** Rejouer D8 à D12 aujourd'hui retrouverait ces défauts : la recette à deux postes avant leur traitement coûte une journée humaine pour confirmer ce qui est déjà connu.

---

## 2. Qui peut faire quoi

| Catégorie | Contenu | Commentaire |
|---|---|---|
| **Session Cloud, sans Windows** | Mettre à jour les protocoles H et D et la grille (libellés relevés sur `b50cb240`/`c1ceb05e`/`cbc6e4e1`, antérieurs aux tranches récentes) ; fixer la version à remettre ; construire l'installateur avec Wine, contrôler le paquet (`check-package`), découper (`split-installer`), relever les empreintes ; vérifier par lecture et essais unitaires en plateforme simulée ; concevoir le confinement Windows (options A à C) ; écrire les demandes et workflows (pour attribution) ; trier les rapports de recette | Wine a déjà servi à construire la 0.7.0 en Cloud (2026-09-30). Ne prouve **rien d'exécutable** sous Windows (`CLAUDE.md` : « Exécute réellement les vérifications »). |
| **GitHub Actions Windows (facturable, accord R-53 par exécution)** | Recette hébergée complète sur la tête, avec rejeu Electron, Access, installateur ; qualification ONE (diagnostic) ; qualification X4 ; futurs harnais de confinement en compte standard jetable | `windows-2022` (Server), jamais Windows 11, compte standard seulement dans les harnais qui le créent. Facturation GitHub à régulariser d'abord (§1.3). |
| **VM Windows 11 et humain** | H1 à H13 (installation, SmartScreen, droits NTFS, chemins longs, Word/Excel/PowerPoint, micro réel, transcription, DPAPI, presse-papiers, dialogues, lecteur réseau, mise à jour d'un espace ancien, désinstallation) ; D1 à D20 à deux postes ; relecture des captures du guide | Le propriétaire exécute et juge, données fictives seulement, un résultat automatisé ne coche aucune ligne humaine (`VERIFICATION_WINDOWS_CHECKLIST.md`). |

---

## 3. Lots ordonnés (6)

**Hypothèses de coût [H].** Dollars de session : même ordre de grandeur que les chantiers de conception et de recette précédents (1 à 2 $ pour ce plan, 2 à 3 $ par relance de recette, selon la fiche et D-52). Minutes hébergées : seules deux mesures existent dans les documents : tests ≈ 67 min de base (étape Vitest portée à 110 min de plafond) et X4 ≈ 4,3 min par lancement (69 min pour 16). La durée des deux autres jobs n'est **pas relevée** ; plafonds : 150 + 90 + 120 = 360 min si la recette complète est lancée. Le multiplicateur de facturation des minutes Windows sur un dépôt privé et le quota inclus sont **[ouverts]** (lecture Actions refusée, 403, `CORR-WIN-X4.md`).

### Lot W0 — Mise à niveau Cloud : protocole, version, installateur de recette (aucun Windows)

- **Fichiers** : `docs/VERIFICATION_WINDOWS.md`, `docs/VERIFICATION_WINDOWS_CHECKLIST.md`, `docs/VERIFICATION_DEUX_PC.md`, `docs/STATUS.md` (ligne T1-W), éventuellement `package.json` et `scripts/distributed-versions.mjs` (décision de version). Attribution au registre (CTRL-5) avant de commencer.
- **Contenu** : relever sur la tête réelle les libellés cités par H1–H13 et D1–D20 (ils datent de `c1ceb05e`) ; ajouter les écrans apparus depuis (écran public, dossier partagé, code par défaut en équipe D-52 s'il est intégré, assistants, connexions outils) ; construire l'installateur avec Wine, produire l'empreinte de l'installateur et d'`app.asar`, le découpage vérifié.
- **Preuve exigée** : empreintes relevées et reproductibles sur une seconde construction ; `node scripts/check-package.mjs release/win-unpacked` ; libellés cités = grep réel sur la tête ; **rien ne se dit « vérifié sous Windows »**.
- **Coût [H]** : 6 à 12 $ de session ; 0 minute hébergée.
- **Dépendances** : J1 atteint (fait) ; décision de version (§4) ; stabilité de la tête (une tête qui bouge invalide les libellés).
- **Risques** : libellés périmés après le lot ; Wine absent de l'image ; installateur Wine différent de celui d'Actions (le lien ne passe que par l'empreinte d'`app.asar`).

### Lot W1 — Recette hébergée complète sur la tête (Actions, facturable)

- **Fichiers** : `.github/recette-windows.demande.json` (un commit portant l'accord, branche de travail) ; aucune modification de code attendue. Si un échec apparaît : un chantier distinct par cause.
- **Contenu** : étendue `tout` sur la révision désignée par W0 ; rejeu Electron incluant Access, B1/M3/B3 ; verdict Access sur Windows (JDK 21 fourni par `JAVA_HOME_21_X64`).
- **Preuve exigée** : trois jobs verts sur le SHA désigné, relevés par l'API (comme dans `VERIFICATION_WINDOWS.md` §2), avec le nombre d'essais ignorés et leur motif ; l'étape « Optional Access reader verdict » non rouge.
- **Coût [H]** : 150 à 230 minutes hébergées cumulées en cas de réussite (360 au plus par plafonds) ; 2 à 4 $ de session si vert ; **5 à 15 $** par cycle de correction si rouge (le précédent cycle a demandé plusieurs exécutions : X4 en a demandé 16).
- **Dépendances** : accord du propriétaire (R-53) ; **facturation GitHub réglée** ; W0 pour la révision.
- **Risques** : facturation (échec avant démarrage, déjà vu le 2026-10-17) ; essais chronophages (dépassement de plafond) ; vert hébergé pris à tort pour la recette Windows 11.
- **À ne pas faire** : ne pas lancer avant W0 (sinon la preuve porte sur une tête déjà périmée pour la recette humaine).

### Lot W2 — Recette humaine à un poste, Windows 11 (VM, compte standard)

- **Fichiers** : aucun fichier produit. Livrable : la grille de verdict remplie (`VERIFICATION_WINDOWS_CHECKLIST.md`, §c) et l'annexe A (R-34) ; tri des FAIL par une session Cloud.
- **Contenu** : H1 à H13 : installation non signée, SmartScreen, droits NTFS, chemins longs, Word/Excel/PowerPoint réels, micro réel, transcription locale réseau coupé, **DPAPI sur compte standard** (H8), Win+V, dialogues natifs, désinstallation. Décision R-34 (modèle de transcription).
- **Preuve exigée** : grille datée portant la révision, l'empreinte de l'installateur, le numéro de build de Windows, une capture et le message exact par FAIL.
- **Coût [H]** : 0 minute hébergée ; 3 à 6 $ de session pour trier les FAIL ; **temps humain ≈ 1 journée** [H, à confirmer par le propriétaire].
- **Dépendances** : W0 ; W1 verte (lecture 12B proposée à confirmer, §4) ; VM Windows 11 + licences Windows et Office à la charge du propriétaire ; micro transmis à la VM.
- **Risques** : micro non transmis à la VM (H6, H7 bloqués) ; Smart App Control bloquant l'installateur (1.2) ; Office absent (H3 à H5 « NON FAIT »).

### Lot W3 — OneNote sous Windows : confinement et lecteur (conditionnel à la décision de périmètre)

- **Fichiers (à attribuer au registre avant tout travail)** : `scripts/one/**`, `src/backend/modules/documents/one.ts`, `src/backend/util/one-isolation.ts`, `electron-builder.yml` (ressources `win`), `scripts/one-manifest-pins.mjs`, `tests/unit/formats-matrix.test.ts`, `docs/formats/LECTEUR_ONE.md`, `.github/workflows/qualification-one-windows.yml` ; un seul responsable pour le lanceur Windows partagé avec X4.
- **Étapes** : W3a conception et essai de faisabilité d'AppContainer (option A) et de la compilation `wasm32` (option C) ; W3b implémentation avec essais écrits d'abord, vus rouges ; W3c qualification sous compte standard jetable (réutilise le harnais X4) incluant le **refus par le Job parent** et l'**attestation du compte standard** (les deux raisons de l'INCOMPLETE actuel) ; W3d paquet Windows, levée de l'inactivité, test de la table d'exceptions ; W3e recette humaine (import de sections fictives).
- **Preuve exigée** : rapport `qualification.json` sans raison d'INCOMPLETE sur compte standard ; 0 accès fichier/réseau observé dans un essai positif et négatif ; e2e `documents-one` sur l'application installée ; recette humaine W2/W3e.
- **Coût [H]** : W3a 2 à 4 $ ; W3b 15 à 35 $ ; W3c 5 à 15 $ plus 10 à 40 minutes hébergées (ONE : plafond 60 min, durée réelle non relevée) ; W3d 3 à 6 $. **Total 25 à 60 $ et 60 à 200 minutes** [H, large].
- **Dépendances** : décision de périmètre (§4) ; X4 non requise mais partage de lanceur ; W1 verte avant levée de l'inactivité.
- **Risques** : confinement insuffisant sous Windows Famille ; régression du profil Linux (11A) si option C ; licences à relire (`windows-sys`, composants éventuels) ; décision 11A à réécrire si le profil change.

### Lot W4 — Recette à deux postes réels (UC-42)

- **Fichiers** : aucun produit ; `docs/VERIFICATION_DEUX_PC.md`, grille.
- **Contenu** : D1 à D20 sur deux VM ou deux PC, réseau et pare-feu réels, comptes Windows standard.
- **Preuve exigée** : grille D1 à D20 remplie ; en particulier D5 (épinglage), D8 (conflit), D13 (hors ligne), D20 (sortie).
- **Coût [H]** : 0 minute hébergée ; 4 à 8 $ de session ; **temps humain 1 à 1,5 jour** [H].
- **Dépendances** : W2 verte ; **décision sur les cinq conflits et sur les documents non répliqués** (sinon la recette retrouve des défauts connus) ; deux postes Windows 11 avec réseau commun.
- **Risques** : défauts collaboration connus (A2, A3, A5, A6, RV1) ; pare-feu d'entreprise ; réseau de VM en NAT.

### Lot W5 — Extensions à code sous Windows : instrumentation des 10 cas natifs (conditionnel, recommandé : différé)

- **Fichiers** : attribution nouvelle requise (la portée A/B de X4 exclut l'injection) : `tests/fixtures/extensions/windows-qualification/**`, `scripts/windows/qualify-extensions.ps1`, `tests/integration/windows-extension-qualification.test.ts`, `.github/workflows/qualification-extensions-windows.yml`. **Aucun fichier `src/**` : l'activation reste fermée.**
- **Contenu** : instrumenter les dix opérations natives dans le vrai renderer confiné, revue B/C indépendante, exécution sous compte standard.
- **Preuve exigée** : les 10 cas `PASS` avec `attempted=true`, rapport `qualified`, **puis** décision explicite du propriétaire avant tout changement de `PLATFORM_ACTIVATION.win32.active` (qui reste `false` dans ce plan).
- **Coût [H]** : 20 à 50 $ de session ; 20 à 80 minutes hébergées ; revue indépendante en sus.
- **Dépendances** : décision de périmètre ; lanceur partagé avec W3 ; exécution finale sur Windows 11 (pas `windows-2022`) pour toute activation.
- **Risques** : instrumentation qui affaiblit la protection ; faux PASS ; qualification Server ≠ Windows 11.

### Ordre et dépendances

W0 → W1 → W2 → (W4 après décision collaboration) ; W3 et W5 en parallèle des lots humains si le propriétaire les retient, **après** un responsable unique du lanceur Windows. Chemin critique du jalon « Windows 11 vérifié pour l'essentiel » : W0, W1, W2.

### Ce qui ne doit pas être activé prématurément

- `PLATFORM_ACTIVATION.win32.active=false` : **inchangé** par tous les lots. Aucune activation avant `qualified` sur compte standard, revue B/C et décision du propriétaire.
- Lecteur ONE sous Windows : rester inactif tant que la qualification n'est pas complète ; ne pas ajouter `build/one` aux ressources `win` avant.
- Ne pas retirer les exceptions `OPTIONAL_COMPONENT_PROOFS` pour ONE et ODB tant que ces plateformes ne sont pas qualifiées (`formats-matrix`).
- Ne pas inscrire `0.9.0` (ou la version retenue) dans `DISTRIBUTED_VERSIONS` avant sa remise réelle.
- Ne pas ranger un vert hébergé comme un verdict humain.

---

## 4. Décisions du propriétaire

| # | Question | Recommandation | Pourquoi |
|---|---|---|---|
| 1 | **Exécutions Actions facturables** : autoriser W1 (recette complète unique, ≈ 150 à 230 min, plafond 360), et séparément chaque lancement ONE ou X4 ultérieur ? Régler d'abord la facturation GitHub ? | Autoriser **une** recette complète, après régler la facturation et après W0 ; autorisation par lancement pour le reste (R-53) | La dernière tentative n'a pas démarré faute de facturation ; une autorisation par lancement garde la maîtrise du coût |
| 2 | **Périmètre OneNote Windows** : engager W3 maintenant, plus tard, ou ne pas le promettre sous Windows ? | **Plus tard**, après W2 ; concevoir (W3a) seulement si OneNote est attendu sur le poste de recette | Coût 25 à 60 $, dépend d'un nouveau lanceur natif ; l'import OneNote refuse déjà proprement sous Windows |
| 3 | **Extensions à code sous Windows** (W5) | **Différer** ; garder l'activation fermée | UC-38 fonctionne en déclaratif ; 20 à 50 $ et revue B/C pour un usage non demandé |
| 4 | **ODB** : assumer « Linux seulement » dans le périmètre annoncé ? | Oui (écrit au guide et à `STATUS.md`) | Aucun chemin Windows existant ni prévu ; relève des options A, B, C de `ODB.md` déjà ouvertes |
| 5 | **Poste de recette** : VM Windows 11 (hyperviseur, micro transmis, Office) ou poste physique dédié ? Compte standard « recette » | VM avec instantané, micro USB transmis, compte standard | Instantané entre essais (`VERIFICATION_WINDOWS.md` §3) ; Windows Sandbox absent de Famille |
| 6 | **Condition 12B** : « recette hébergée complète verte sur la révision à recetter » suffit-elle avant la recette humaine ? | Oui (lecture déjà proposée) | `VERIFICATION_WINDOWS.md` §2 la signale comme point ouvert |
| 7 | **Version à remettre** : 0.9.0 ou nouvelle version ? | Monter la version au moment de W0 | Évite de confondre le binaire construit le 2026-10-16 avec celui de la recette |
| 8 | **Signature / Smart App Control** : accepter qu'un poste avec Smart App Control actif refuse l'installateur ? | Constater à W2, décider ensuite | 7A confirmée ; le constat réel manque |
| 9 | **Deux postes** : traiter d'abord les cinq conflits, ou recetter l'état actuel ? | Traiter d'abord (ou accepter par écrit) | Sinon W4 redécouvre des défauts connus |

---

## 5. Relecture adversariale de ce plan

1. **Promesse non prouvable.** « Windows 11 vérifié » n'est atteignable que par W2 (humain). W1 ne fait pas Windows 11. Le plan ne dit nulle part « terminé » ; il écrit les preuves exigées. **[déduit]** Aucun runner hébergé Windows 11 x64 n'est mentionné dans les documents lus ; l'existence d'un tel runner (ou d'un runner ARM) n'a pas été vérifiée **[ouvert]** et ne changerait pas la nécessité d'un humain.
2. **Coûts sous-estimés.** Les minutes de W1 reposent sur une seule mesure (tests ≈ 67 min) ; les deux autres jobs ne sont pas mesurés, et le dernier cycle de qualification (X4) a coûté 16 exécutions avant d'être stable. Les estimations de session sont des ordres de grandeur sans appui chiffré dans les documents : **fourchettes larges, à rouvrir si un lot dépasse 1,5 fois (règle de la fiche)**. Le multiplicateur de facturation et le quota sont inconnus.
3. **Dépendances oubliées.** (a) facturation GitHub (échec antérieur) ; (b) libellés des protocoles périmés (W0) ; (c) JDK 21 pour Access sur le poste du propriétaire ; (d) Office et micro de la VM ; (e) responsable unique du lanceur Windows entre W3 et W5 (CTRL-5) ; (f) UC-36 par défaut en équipe : D-52 change le premier lancement et les essais, donc H2 et D2 ; (g) « décision de version ». **[ouvert]** Je n'ai pas lu le registre des responsabilités ni exécuté la procédure de chevauchements : à faire avant d'attribuer W3 et W5.
4. **Lecture partielle.** `RECETTE_WINDOWS_AGENT.md` (75 Ko), `RECETTE_WINDOWS_REPRISE.md`, `VERIFICATION_DEUX_PC.md`, `STATUS.md` et `PASSE_COMPLETE` n'ont pas été lus en entier ; `recette-windows.yml` et `verifier-windows.ps1` seulement en tête et par recherche. Un fait tiré de ces fichiers peut être incomplet ; les points qui comptent (durées de jobs, Access, tout rejeu) sont marqués **[ouvert]**.
5. **Branches non intégrées.** `git branch -a` ne montre que `claude/scr-integration` et cette branche ; je n'ai pas cherché de travail Windows concurrent hors de ces deux branches (la procédure CTRL-5 n'a pas été exécutée). **[ouvert]**
6. **Options de confinement.** Aucune n'a été essayée ; les cellules « pour » et « contre » sont des déductions de lecture et de connaissance générale de Windows, pas des résultats. L'option C (WebAssembly) suppose une compilation jamais tentée.
7. **Ce que le plan n'a pas fait** : aucun essai, aucune commande de test, aucune exécution ; le seul contrôle porte sur les citations (commandes de lecture de ce chantier).

---

## 6. Limites et points ouverts (restitution)

- **UC couverts** : planification pour UC-01, UC-23, UC-25, UC-38, UC-06, UC-36, UC-42 ; aucun UC n'est vérifié ou modifié par ce document.
- **Décisions du propriétaire** : les neuf du §4.
- **Ouverts non tranchés par les sources** : facturation GitHub et quota ; durée réelle des jobs `e2e-sources` et `installateur` ; comportement de Smart App Control face à l'installateur non signé ; licence exacte de `windows-sys` et de Bubblewrap telle qu'avisée dans le dépôt ; micro transmis à une VM ; comportement du coffre après réinitialisation de mot de passe Windows ; existence d'un runner Windows 11.
