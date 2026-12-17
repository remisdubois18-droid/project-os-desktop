# Composants facultatifs des formats : préparation et preuves par plate-forme

État au 2026-10-16, après la recette Windows hébergée du 2026-10-15 (GitHub Actions `windows-2022`). Ce document dit comment
chaque composant facultatif se prépare, où il existe, et comment la matrice des formats traite une preuve que le poste ne peut
pas produire. Il ne qualifie aucun format sous Windows.

## D-341 (2026-12-15) : ce que l'installateur Windows livre désormais

Constat INT-02 de l'audit du 2026-12-11 (US-040) : sur un poste Windows de collectivité, Access, OneNote et l'aperçu
fidèle des fichiers Office étaient souvent indisponibles faute de composant installé à part.

| Format ou fonction | Avant | Depuis D-341 | Vérifié |
|---|---|---|---|
| Access `.mdb`, `.accdb` | Java 21 à installer, lecteur à préparer | lecteur Access **et runtime Java 21 réduit** (`resources/java`, Temurin 21.0.13+9, `jlink`, 49 Mo) livrés ; Java du poste en second recours | Linux : essais réels avec le seul runtime livré, Java du poste masqué (`d341-java-embarque.test.ts`), e2e `imports-access.spec.ts` ; Windows : non exécuté |
| OneNote `.one` | inactif sous Windows (W3d) | module WebAssembly (D-57) **actif et livré** (`resources/one/win32-x64`) | même module essayé sous Linux par l'hôte WebAssembly (`one-wasm-component.test.ts`) ; Windows : non exécuté |
| Aperçu fidèle, export PDF, diapositives d'un `.pptx`, exports 97–2003, import `.doc`/`.xls`/`.ppt` | LibreOffice à installer | LibreOffice s'il est là, **sinon Word, Excel, PowerPoint du poste** (`documents/office-converter.ts`) | chemin du produit prouvé avec un lanceur d'essai (`d341-office-convertisseur.test.ts`, e2e `d341-diapositives-office.spec.ts`) ; script exécuté par PowerShell 7 sous Linux ; Office réel : non exécuté |
| `.mpp` | lecteur à préparer + Java | lecteur MPXJ **livré** (`resources/mpp`, réponse du propriétaire à IMP-MPP-Q1 le 2026-12-15) avec le runtime Java ; MPXJ remplaçable par la personne (`mpxj.jar` dans `<réglages du poste>/composants/mpp/`, `REMPLACER-MPXJ.txt`) | Linux : `d341-mpp-remplacement.test.ts` (application installée, remplacement, remplacement incompatible, lien refusé), e2e `imp-mpp-import.spec.ts` (composant de `build/mpp`, pas un paquet installé) ; Windows : non exécuté |
| LibreOffice (aperçu fidèle, PDF, dessins, Visio, Publisher) | à installer à part | **embarqué** : LibreOffice 26.8.3.1 (MSI officiel) proposé par une case de l'installation (cochée par défaut), installé pour le compte sans droits d'administrateur dans `%LOCALAPPDATA%\Programs\Project OS LibreOffice`, retenu en premier par le convertisseur | script d'installation compilé par makensis (`d341-installateur-libreoffice.test.ts`), MSI vérifié par le contrôle du paquet ; installation réelle : non exécutée (pas de Windows ici, Wine inutilisable) |
| ODB | LibreOffice | inchangé (Debian 13 seulement) | — |

Préparation avant `npm run dist:win` : `npm run prepare:composants` (runtime Java des deux cibles, lecteurs Access et
`.mpp` compilés avec le JDK téléchargé : aucun Java à installer sur le poste de construction ; installateur de
LibreOffice) et `node scripts/one/build.mjs
--target wasm` (après `prepare-wasm.mjs`). `scripts/check-package.mjs` refuse un paquet Windows sans runtime Java, sans
lecteur Access, sans lecteur OneNote ou sans lecteur `.mpp` (`npm run prepare:mpp`).

Conduite du convertisseur Office (relecture indépendante du 2026-12-15) : document copié dans un dossier de travail,
ouvert en lecture seule, macros coupées (`AutomationSecurity = 3`), alertes coupées, une conversion à la fois ; seule
l'application lancée pour la conversion (nouveau processus de la session Windows de la personne) est fermée, et
seulement si aucun document n'y est ouvert, réussite comme échec ; réglages remis ; présentation protégée par mot de
passe refusée avant tout lancement ; au-delà du délai, l'application lancée pour la conversion est arrêtée.

Points ouverts pour le propriétaire :
- **Mode protégé d'Office non appliqué** : l'automation ouvre le document hors du mode protégé. Un document reçu de
  l'extérieur peut alors appeler un modèle distant (requête réseau, voire identifiants Windows envoyés à un serveur
  tiers). Les macros restent coupées. Atténuations possibles : n'utiliser Office que pour les documents créés dans
  Project OS, ou installer LibreOffice (prioritaire quand il est présent).
- **Arrêt au-delà du délai** : si la personne ouvre un document dans la même application PowerPoint pendant une
  conversion bloquée, l'arrêt ferme aussi ce document.
- **LibreOffice** : l'installateur pèse environ 360 Mo de plus, que la case soit cochée ou non. L'installation par
  extraction administrative du MSI (sans droits d'administrateur) n'a jamais été exécutée sur un vrai Windows ; si une
  règle de l'organisation interdit `msiexec`, l'installation de Project OS le dit et continue sans LibreOffice.
  À vérifier à la recette Windows (journal `%TEMP%\project-os-libreoffice.log`) : que l'extraction range bien le runtime
  Visual C++ dans `System64` (copies x64 seules recopiées à côté de `soffice.exe`, les copies ARM64 de même nom sont
  écartées) et ses polices dans `Fonts` (rangées dans `LibreOffice\share\fonts\truetype`), puis que LibreOffice démarre
  et convertit sur un poste sans runtime Visual C++ installé. Installation « pour tous les utilisateurs » : la page n'est
  pas proposée (LibreOffice s'installe par compte). Mise à jour silencieuse (D-338) : le dernier choix est gardé ; un
  poste qui n'a jamais choisi n'en reçoit pas. Taille : installateur léger estimé à environ 540 Mo, complet à environ
  900 Mo, sous la limite de 1,5 Gio des mises à jour (`UPDATE_INSTALLER_MAX_BYTES`) ; estimation, non mesurée sur un
  installateur construit.
- **Sources de Java et de LibreOffice (D-361, D-382, réglé)** : publiées en ligne automatiquement (publication GitHub
  `sources-tierces-<clé>` du dépôt, adresse donnée par l'avis livré), et au besoin à côté de l'installateur dans
  `sources-tierces/` (`scripts/prepare-sources-tierces.mjs`, ≈ 1,6 Go : sources Temurin, sources LibreOffice et les 150
  bibliothèques que nomme son `download.lst`, FFmpeg d'Electron, dictionnaires) ; `npm run update:sign` refuse de signer
  une version sans elles. L'avis `LOGICIELS-LIBRES.txt` livré le dit, offre une copie sur demande et accorde les droits
  LGPL (§ 6). Détail : `docs/DEPENDENCIES.md`, D-361.

## Décisions confirmées (rappel)

- Lecteur ONE : même profil Bubblewrap que le lecteur ODB (décision 11A du propriétaire, 2026-10-15,
  `git show 36ebb85d1:docs/coordination/reponses/REP-20261015-R-53.md`). Mise en œuvre `fe8dc924` : aucun repli non confiné ; Bubblewrap devient un
  prérequis du lecteur ONE sous Linux. La décision 11A ne dit rien des autres plates-formes.
- Lecteur ONE sous Windows (décision D-57 du propriétaire, 2026-10-27, distincte de 11A) : voie « C d'abord » — module
  WebAssembly sans import dans un processus séparé, niveau de confinement **accepté** ; décision D-55 (extensions à code)
  inchangée. 11A reste vraie et **limitée à Linux**.
- Lecteur Access : composant facultatif (Jackcess 5.0.3, empreinte épinglée) et Java 21 minimum installé séparément, jamais livré
  avec le produit (`docs/DEPENDENCIES.md`, « Lecteur Access »).

## État constaté à cette révision (pas une décision)

- Lecteurs ONE et ODB : actifs sous Linux x64 seulement. Ailleurs, le produit répond « plate-forme non prise en charge »
  (`src/backend/modules/documents/one.ts`, `src/backend/modules/imports/odb.ts`). Voir `LECTEUR_ONE.md` et `ODB.md`.
- Qualification du lecteur ONE sous Windows **en cours**, sans effet sur ce statut (workflow séparé `qualification-one-windows.yml`) :
  constat de la coordination sur `windows-2022`, préparation native et 31 essais natifs réussis, statut **INCOMPLETE** (compte
  standard non attesté, refus par le Job parent non testé). Tant qu'elle n'est pas qualifiée, le lecteur ONE reste inactif sous
  Windows. Si ONE y est un jour activé, la table des exceptions de `tests/unit/formats-matrix.test.ts` doit être revue en même
  temps : sinon elle continuerait d'écarter une preuve Windows devenue exigible.
- Lecteur Access : facultatif pour le produit ; une recette l'éprouve quand le poste a un JDK 21, sans bloquer un poste qui n'en a
  pas (voir ci-dessous).

## Composants, plates-formes et préparation

| Composant | Formats | Existe sur | Préparation | Recette Windows hébergée | Recette du propriétaire |
|---|---|---|---|---|---|
| Lecteur Access (Jackcess + Java 21) | `.mdb`, `.accdb` | toute plate-forme avec un JDK 21 | `npm run prepare:access` : téléchargement unique de Jackcess (Maven Central, SHA-256 épinglé dans `scripts/prepare-access.mjs`), compilation de la passerelle, sonde MDB et ACCDB réelle, puis `build/access` | étape dans les tâches « tests », « e2e-sources » et « installateur » : Java 21 pris dans `JAVA_HOME_21_X64`, désigné par `JAVA_HOME` et `PROJECT_OS_BUILD_JAVA` ; préparation réussie → `PROJECT_OS_REQUIRE_ACCESS=1` pour la suite de la tâche. En échec : « tests » échoue (les essais tournent quand même) ; « e2e-sources » et « installateur » poursuivent Build et les parcours, puis l'étape « Optional Access reader verdict » fait échouer la tâche | étape de `scripts/windows/verifier-windows.ps1`, avant `npm ci`, si un JDK 21 est installé (jamais installé par la recette, qui tourne en compte standard ; dossier réel du JDK lu sur `java.home`) ; préparé → `PROJECT_OS_REQUIRE_ACCESS=1`. Sans JDK 21 : la recette continue et le rapport écrit « Composant Access non préparé (JDK 21 introuvable) : essais Access non exécutés ». Préparation en échec : la recette continue, mais se déclare incomplète (code 1) |
| Données XLSB (SheetJS CE 0.20.3) | `.xlsb` (export) | toute plate-forme | `node scripts/sheetjs/prepare.mjs`, hors ligne, sources épinglées dans le dépôt ; exécuté par `scripts/build.mjs` à chaque construction | rien à ajouter | rien à ajouter |
| Lecteur ODF Base | `.odb` | Linux Debian 13 amd64 (profil qualifié) | poste **Debian 13 amd64** portant LibreOffice Base 25.2, ses pilotes HSQLDB/Firebird, pyuno, Python 3.13, Java 21 et Bubblewrap 0.12.0 exactement (pour Debian 13, `0.12.0-1~deb13u1`, vérifiée sur `snapshot.debian.org` le 2026-12-05 : dans `debian-security` depuis le 2026-08-27 et dans `debian` depuis le 2026-08-31, même fichier), installés séparément ; pour les essais, le script d'essai `scripts/odb/preuve-debian13.sh` fabrique une racine Debian 13.8 figée depuis `snapshot.debian.org` (versions et SHA-256 : `scripts/odb/debian13-versions.txt` ; jamais livré), en ajoutant `libpaper2`, `libtcl8.6`, `libtk8.6` et `libxft2` que l'inventaire exige sans qu'aucune dépendance du profil les amène, plus un dossier désigné par `PROJECT_OS_ODB_TEST_RUNTIME` pour les essais réels. Le harnais prend 162 des 203 emplacements sur l'hôte, qui doit donc les fournir à ces chemins et sous ces noms de bibliothèque (ICU 76, Abseil 20240722…) ; hors harnais, le produit répond `PLATFORM_UNSUPPORTED` sur tout hôte autre que Debian 13 (`ODB.md`, « Composant d'essai », annexe « empaquetage » de `ODB.md`). Sur un poste sans ce runtime, `formats:odb:import` est rangée comme Access : « non éprouvée sur ce poste » (ni échec, ni preuve), sauf `PROJECT_OS_REQUIRE_ODB=1` qui la rend exigée (règle tranchée par D-267 (4)). Hors Debian 13, l'écran donne la conduite : ouvrir la base dans LibreOffice Base, copier la table dans Calc, l'enregistrer en XLSX ou CSV, puis l'importer. Dernière preuve réelle : **5 décembre 2026** (P1 (a), D-284), racine Debian 13.8 figée en session cloud, compte non root : intégration 25/25 deux fois, `formats:odb:import` prouvée, e2e Electron 2/2 deux fois (`ODB_PREUVE_2026-12.md`) ; elle vaut pour LibreOffice 25.2.3 : l'archive de sécurité de Debian 13 porte LibreOffice 26.8 depuis le 2026-11-30, que le lecteur refuse (question ouverte) : une installation Debian 13 ordinaire (mises à jour de sécurité actives) porte désormais LibreOffice 26.8, non qualifiée, et le lecteur y serait indisponible (déduit du code, non exécuté). Pas de lecteur Windows (P2 (a), D-284) | sans objet : ODB inactif sous Windows, marque « non éprouvée sur cette plate-forme » | idem |
| Lecteur OneNote | `.one` | Linux x64 avec Bubblewrap (état constaté) | `node scripts/one/build.mjs` (Rust 1.90.0, sources épinglées) vers `build/one/linux-x64` | le produit ne l'active pas sous Windows ; la construction native Windows relève du workflow de qualification séparé (`qualification-one-windows.yml`, statut INCOMPLETE ci-dessus) et ne change pas le statut tant qu'elle n'est pas qualifiée | idem |

## Essais Access selon le poste

Règle commune à `tests/integration/imports-access.test.ts`, `tests/integration/imports-access-cleanup.test.ts`,
`tests/integration/imports-access-leftover.test.ts`, `tests/integration/imports-access-leftover-interne.test.ts` (depuis la
relecture croisée du 2026-10-16), `tests/e2e/imports-access.spec.ts` et `tests/unit/formats-matrix.test.ts` :

- Le composant est « préparé » quand `component.json` existe là où le produit le cherche : `PROJECT_OS_ACCESS_DIR`, sinon
  `build/access` (sources) ; `resources/access` à côté de l'exécutable (application installée, `PROJECT_OS_E2E_EXECUTABLE`).
- Préparé : les essais s'exécutent toujours ; un composant altéré ou un Java 21 absent les fait échouer.
- Non préparé, sans `PROJECT_OS_REQUIRE_ACCESS=1` : chaque essai Access s'ignore avec le motif « Composant Access non préparé… »,
  jamais compté comme réussi. Les deux témoins CSV des mêmes règles NULL s'exécutent quand même.
- Non préparé avec `PROJECT_OS_REQUIRE_ACCESS=1` (recette qui a préparé le composant) : chaque essai échoue avec un message
  explicite.

## Préparer OneNote et Access dans une session Cloud (constaté le 2026-10-26)

Constat des sessions V9a et V9b (conteneur neuf Ubuntu 24.04, root, Node 22.22.0, JDK 21.0.12, tête `76f142c6`, rapports `git show 36ebb85d1:docs/revue/VERIFICATION_V9A_2026-10-26.md` et `VERIFICATION_V9B_2026-10-26.md`) : **toutes les étapes ont fonctionné**, durées mesurées entre parenthèses. Sans cette préparation, les passes V7 et V8 comptaient 7 échecs vitest « connus » (lecteur OneNote) et des essais Access ignorés : ce n'étaient pas des défauts du produit.

1. `npm ci --ignore-scripts` (≈ 10 s).
2. Bubblewrap, prérequis du lecteur OneNote sous Linux : `apt-get update -qq && apt-get install -y -qq bubblewrap` (≈ 5 s ; version 0.9.0 ; le miroir Ubuntu est joignable).
3. Rust **1.90.0 exactement** (le script de construction l'exige ; l'image porte une version plus récente) : `rustup toolchain install 1.90.0 --profile minimal` (≈ 20 s), puis `node scripts/one/build.mjs --cargo "$(rustup which --toolchain 1.90.0 cargo)" --rustc "$(rustup which --toolchain 1.90.0 rustc)"` (≈ 32 s, hors ligne depuis les sources épinglées du dépôt) → `build/one/linux-x64` (143 fichiers, binaire de 1 056 704 octets, cible qualifiée).
4. Lecteur Access (JDK 21 déjà présent) : `NODE_USE_ENV_PROXY=1 npm run prepare:access` (≈ 3 s) → `build/access` (Jackcess 5.0.3, empreinte épinglée).
5. Suite : `PROJECT_OS_REQUIRE_ACCESS=1 npx vitest run` (≈ 14 min) ; e2e : `node scripts/build.mjs`, `node scripts/ensure-electron.mjs`, puis `node scripts/run-e2e.mjs tests/e2e/documents-one.spec.ts` et `tests/e2e/imports-access.spec.ts`.

Résultat constaté : vitest complet 6 958 essais réussis, **1 échec** (`formats-matrix.test.ts:128`, preuve `formats:odb:import`), 67 ignorés, 5 échecs attendus ; e2e `documents-one`, `imports-access` et `formats` réussis deux fois chacun.

**Ce que cette préparation ne couvre pas** : l'**ODB réel** (25 essais d'intégration, `imports-odb.spec.ts` ×2) exige le profil qualifié Debian 13 / LibreOffice Base 25.2 / Bubblewrap 0.12.0, non préparable dans ces sessions (miroirs Debian refusés par le proxy ; Bubblewrap 0.9.0 installé ici). L'ODB reste **non prouvé sur ce poste** (rangé comme Access, D-267 (4) ; ce constat date d'avant la règle : `formats-matrix` n'échoue plus pour lui). Linux x64 seulement : rien n'est dit de Windows.

## Règle de preuve (formats:matrice)

La matrice `MATRICE.md` est générée et identique sur tous les postes ; elle affiche « couvert » une case que des essais du dépôt
prouvent. `tests/unit/formats-matrix.test.ts` vérifie que la marque `formats:<format>:<opération>` figure dans le titre d'un essai
réellement passé (ni ignoré, ni « à faire », ni en échec, ni `it.fails`).

- Une marque n'est « prouvée » que si un essai qui la porte a réellement tourné et réussi sur ce poste.
- Une marque de la table des exceptions du test (`OPTIONAL_COMPONENT_PROOFS`) n'est écartée que si son composant est absent ici et
  que tous ses essais ont été collectés puis ignorés. Elle est alors signalée à part : l'essai correspondant s'ignore avec un motif
  explicite et la liste est écrite dans le journal. Ce n'est ni un échec, ni une preuve, ni un succès.
  - « non éprouvée sur cette plate-forme » : `formats:one:import`, `formats:one:preview`, hors Linux x64.
    Sur Linux x64, ces preuves restent exigées.
  - « non éprouvée sur ce poste » : `formats:accdb:import`, quand le composant Access n'est ni préparé ni exigé
    (`PROJECT_OS_REQUIRE_ACCESS=1`), sur toute plate-forme. Préparé ou exigé, la preuve est exigée.
  - « non éprouvée sur ce poste » : aussi `formats:odb:import`, sur Linux x64 quand le lecteur ODB n'est ni préparé
    (`PROJECT_OS_ODB_TEST_RUNTIME`) ni exigé (`PROJECT_OS_REQUIRE_ODB=1`), et toujours hors Linux x64, même exigé (D-267 (4) ;
    `ODB_ABSENT_HERE`, `tests/unit/formats-matrix.test.ts`).
- L'exception ne couvre pas un essai en échec, un essai « à faire », ni une marque que plus aucun essai ne porte.
- `FORMATS_PROOF_STRICT=1` supprime toute exception (poste de référence qui doit tout prouver).

## Limites et hypothèses

- Les étapes Access de la recette hébergée et du script du propriétaire n'ont pas encore été exécutées sous Windows : présence de
  `JAVA_HOME_21_X64`, lecture de `java.home` et borne de 10 s de `verifier-windows.ps1` (Windows PowerShell 5.1 et PowerShell 7),
  comportement de Defender sur le renommage de `build/access`, durée des essais Access et verdict de `formats:accdb:import`
  restent à constater. Sous Linux, seuls les essais (préparé, non préparé, exigé) ont été exécutés.
- Les trois essais unitaires ODB à runtime synthétique (`tests/unit/imports-odb.test.ts`) s'ignorent sous Windows avec motif :
  constat, 3 échecs ENGINE_INCOMPLETE sur `windows-2022` ; explication (documentée, non instrumentée sous Windows) : NTFS ne porte
  pas les modes POSIX que l'essai pose. Le produit n'active jamais ODB sous Windows.
- L'ouverture des bases Access, ODB et des sections OneNote dans les applications d'origine n'est qualifiée sous aucun système.

## Proposition (non réalisée)

Porter l'information « composant facultatif lié à une plate-forme ou au poste » dans la déclaration des formats
(`src/core/formats/types.ts`) plutôt que dans le test, pour qu'elle figure aussi dans `MATRICE.md` et à l'écran « Formats pris en
charge » (chantier L).

## Windows : lecteur OneNote en WebAssembly (W3b, construit et qualifié sous Linux, non exécuté sous Windows)

Le lecteur reste **inactif sous Windows** tant que la tranche W3d n'a pas levé l'inactivité (après la recette hébergée) ; la
matrice `formats-matrix` garde son exception jusque-là. Ce qui existe : un module `build/one/win32-x64/project-os-one.wasm`
(construit sous Linux par `node scripts/one/build.mjs --target wasm`) et son hôte `src/backend/util/one-wasm-host.ts`.

**Limite, sans l'édulcorer : le moteur d'exécution WebAssembly n'est pas une frontière du système d'exploitation.** Un défaut du
moteur serait une évasion ; il n'y a ni espace de noms, ni conteneur, ni Job Object. Le confinement tient à : un module **sans
aucun import** (aucune fonction hôte, vérifié avant toute instanciation) ; un **plafond de mémoire de 512 Mio écrit dans le module** ;
un **plafond de temps de 8 s tenu par l'hôte** (processus séparé, tué au délai, détruit après chaque lecture) ; le modèle de
permissions de Node pour le processus hôte. Il n'y a aucun repli non confiné : sans module valide, le lecteur est indisponible.
La décision 11A (Bubblewrap obligatoire) reste vraie et limitée à Linux. Détail et mesures : `docs/formats/LECTEUR_ONE.md`,
section « Windows ».

Préparation : `node scripts/one/prepare-wasm.mjs --rustc <rustc 1.90.0>` installe le composant `rust-std` de
`wasm32-unknown-unknown` épinglé (`scripts/one/wasm-toolchain.json` : URL, taille, SHA-256) ; la construction reste hors ligne.
