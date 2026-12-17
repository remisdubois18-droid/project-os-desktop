# Convertisseur facultatif (LibreOffice) — détection et lancement

Responsable : chantier L. Code : `src/backend/modules/documents/converter.ts`. Conception : ADR-L3-2 de la fiche L
(`git show 36ebb85d1:docs/chantiers/L-formats.md`).

## Détection

1. Variable `PROJECT_OS_CONVERTER` : chemin du convertisseur, ou `none` pour n'en utiliser aucun (choix réversible,
   à revoir : un réglage à l'écran pourra la remplacer). Le chemin est retenu s'il désigne un fichier exécutable
   (sous Windows : un fichier existant).
2. Sinon, en développement seulement, les dossiers absolus du `PATH` : `soffice.exe` et `soffice.com` sous Windows ;
   `soffice` et `libreoffice` ailleurs. L'application installée ne lit jamais le `PATH` (SEC-N12).
3. Sinon, les chemins usuels (`Program Files\LibreOffice\program\soffice.exe`, `/Applications/LibreOffice.app/…`,
   `/usr/bin/soffice`…).

Une conversion témoin par famille (texte, classeur, présentation, dessin) dit ensuite ce que le convertisseur sait
réellement faire (« disponible », « incomplet » ou « aucun »).

## Lancement

- Cas général : le convertisseur est lancé directement, sans interpréteur de commandes ; hors Windows, dans un groupe
  de processus détaché pour l'arrêter en entier au délai ; sous Windows, arrêt de l'arbre par
  `%SystemRoot%\System32\taskkill.exe /pid <n> /T /F` (chemin absolu, jamais le `PATH` ; sans `SystemRoot` :
  `C:\Windows\System32\taskkill.exe`).
- **Lanceur `.cmd` ou `.bat` sous Windows** (LIV-20261002-1400-L ; portée fixée par la coordination, MC33-L-3, R-42) :
  Node refuse de lancer un tel fichier sans interpréteur (correctif CVE-2024-27980). Il est donc lancé par
  `%SystemRoot%\System32\cmd.exe /d /s /c "<ligne>"` (chemin absolu, jamais le `PATH` ; sans `SystemRoot` :
  `C:\Windows\System32\cmd.exe`), ligne passée telle quelle
  (`windowsVerbatimArguments`), chaque argument entre guillemets selon les règles de Windows puis ses métacaractères
  échappés deux fois (`cmd.exe /c`, puis reprise de `%*` par le lanceur). Méthode de `cross-spawn` (MIT), réécrite sans
  dépendance (`batchCommandLine`, `spawnPlan`).
  - **Portée** : seulement un chemin **désigné explicitement** par `PROJECT_OS_CONVERTER`, posé par la personne ou
    par un essai. La recherche automatique (points 2 et 3) ne retient jamais un `.cmd` ni un `.bat`. Un vrai
    LibreOffice sous Windows est `soffice.exe` ou `soffice.com` et n'emprunte pas cette voie.
  - **Usage** : le faux convertisseur des essais (`tests/fixtures/formats/fake-converter.ts`, lanceur `soffice.cmd`),
    pour que `tests/e2e/documents-pdf.spec.ts` tourne aussi sur l'application installée sous Windows
    (`PROJECT_OS_E2E_EXECUTABLE`).
  - **Ce qui atteint `cmd.exe`** : des chemins du poste seulement (dossier temporaire, profil jetable, dossier de
    sortie, extension, chemin du lanceur) ; jamais un nom de document, puisque l'entrée est copiée en `source<ext>`.
  - **Lanceur attendu** : il reprend ses arguments par `%*`. Un lanceur qui lirait `%1` directement recevrait des `^`
    littéraux : la conversion échouerait, sans rien interpréter.
  - **Preuves** : `tests/unit/formats-converter-windows.test.ts` (plan de lancement par plateforme, extension et environnement
    fournis explicitement, sentinelle `SystemRoot` dans le processus ; en production, `process.env` lui-même ; options
    réellement transmises par `run()`, lancement intercepté, puis vrai lancement sur la plateforme du poste ; arrêt au
    délai sous Windows simulé (`taskkill`) ; ligne relue par un **modèle** de `cmd.exe` et du découpage des arguments de Windows ; contenu du lanceur). **Non vérifié
    sous Windows** : le vrai `cmd.exe`, l'expansion retardée activée par le registre, la page de code pour les
    caractères non ASCII et l'arrêt par `taskkill` restent à observer à la recette Windows (section F du prompt,
    étapes F15 à F19).
