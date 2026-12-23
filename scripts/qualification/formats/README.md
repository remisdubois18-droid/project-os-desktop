# Recette Excel/XLSB sur la machine virtuelle Windows 11

Fonction `FMT.recette-excel-vm` (responsable : COORD), au service de la recette humaine 12B (décisions du
2026-10-15, R-53). Ces fichiers servent à vérifier, **dans un vrai Excel**, que les XLSB produits par l'export XLSB
de Project OS (`FMT.xlsb-export`) s'ouvrent et gardent leurs données. Ce n'est ni du code du produit, ni une
qualification : **aucun résultat de ce dossier n'a encore été obtenu sous Windows ni dans Excel**, et aucun cas
d'usage ne change de statut du fait de ce dossier.

Origine : portage à la main (2026-10-16) du brouillon Codex de la PR #13 (commits `4a8078f8` et `8115a800`, issue #6),
jamais fusionné. Le suivi racine et les dossiers `diagnostics/` autodéclarés de ce brouillon ne sont pas repris.

## Chaîne

1. **Préparation** (Linux ou Windows, `node`) : `prepare-excel.mjs` atteste que le dépôt est propre au commit
   demandé (`attestSource`), regroupe en mémoire le producteur `prepare-excel-cases.ts`, qui passe par le **vrai**
   `exportXlsbValues` du produit et le SheetJS épinglé, puis publie les trois XLSB et un `manifest.json` dans un dossier
   **neuf**, hors du dépôt (`export-publication.mjs`). Un lot interrompu garde `INCOMPLETE.json`, que tout consommateur
   refuse.
2. **Observation** (VM Windows 11, compte standard, Excel installé) : `supervise-excel.ps1` lance
   `observe-excel.ps1` dans un PowerShell séparé, rattaché à un Job Windows (`excel-lifetime.cs`). L'observateur crée sa
   propre instance d'Excel, la fait identifier par le superviseur (HWND, PID, heure de création, exécutable, compte,
   session, intégrité), puis seulement ouvre les trois fichiers en lecture seule et relève 23 cellules, les fusions,
   la visibilité des feuilles et la structure. Échanges entre les deux : `excel-worker-gate.ps1`.
3. **Verdict** (hors ligne) : `verify-supervised-excel.mjs` exige le reçu du superviseur **et** l'observation, liés
   par empreinte, puis compare l'observation à l'oracle écrit à la main (`excel-contract.mjs`). `verify-excel.mjs` seul
   ne fait que le contrôle préalable ou la comparaison du contenu : son code 0 ne prouve pas la fin d'Excel.

Verdicts : `OBSERVED_MATCH` (0), `MISMATCH` (1), `NOT_TESTED` (2), `SUPERVISION_FAILED` ou entrée invalide (3).
`NOT_TESTED` n'est rendu que par `verify-excel.mjs` lancé seul (Excel ou session absents) : dans la chaîne supervisée
prescrite ici, un observateur qui sort en 2 est traité par le superviseur comme `OBSERVATION_FAILED`, et
`verify-supervised-excel.mjs` rend alors `SUPERVISION_FAILED` (3). Les indicateurs `productWindowsQualified`, `standardAccountQualified`, `applicationUiQualified`
et `authenticityAttested` restent toujours `false` : un fichier JSON relu n'est pas une attestation du système.

## Cas

| Cas | Source | Attendu |
|---|---|---|
| `xlsb-1900` | fixture XLSX, dates 1900 | B5 = 46308,5 |
| `xlsb-1904` | fixture XLSX, dates 1904 | B5 = 44846,5 |
| `xltx-1900` | fixture XLTX (type de contenu « modèle »), dates 1900 | **octets identiques à `xlsb-1900`** |

Fixture : `scripts/sheetjs/fixtures.ts` (blob Git `375c2125…`, épinglé). Contenu attendu : Unicode et saut de ligne
(A1), `=2+2` en texte et sans formule (B1), fusion C1:D1, chaîne vide (A2, distincte d'une cellule vide), 42 et
-1234,125, vrai et faux, date au format `yyyy-mm-dd hh:mm:ss` (B5), zéros initiaux (D5), feuille masquée
« Feuille 2 α » (A1:A3, espaces conservés).

**Cas XLTX** : l'export XLSB ne garde que les valeurs, pas la nature de modèle ; la source XLTX donne donc exactement
les octets de `xlsb-1900` (vérifié). Son ouverture dans Excel n'est **pas** une observation distincte et ne qualifie
aucun XLTX dans Excel : le cas n'atteste que l'export depuis une source XLTX, côté producteur. Le manifeste exige cette
identité (`SAME_BYTES`) : un changement du producteur qui la romprait est refusé jusqu'à relecture de l'oracle.

## Vérifié (Linux, Node 22.22.2, 2026-10-16)

Essais de la suite Vitest (`npm test`) ; seuls :

```text
npx vitest run tests/unit/formats-excel-contrat.test.ts tests/unit/formats-excel-supervision.test.ts tests/unit/formats-excel-production.test.ts
```

- **Production réelle** (`formats-excel-production.test.ts`) : trois XLSB réels (8 099, 8 101 et 8 099 octets, en
  0o400), relus par le même SheetJS : l'oracle écrit à la main concorde cellule par cellule pour les trois cas ;
  publication et contrôle préalable sur ces fichiers ; `prepare-excel.mjs` **de bout en bout** dans une copie jetable
  et validée du dépôt : code 0, trois XLSB et le manifeste, dossier temporaire retiré, sortie identique d'une
  exécution à l'autre ; refus (code 3, rien d'écrit) d'un autre commit, d'une destination existante et d'un fichier
  ignoré sous `src/`.
- **Contrat** (`formats-excel-contrat.test.ts`) : oracle, 23 différences de données ou de structure, preuves
  forgées ou incohérentes, manifeste (dont l'identité XLTX), JSON strict, lectures bornées, commande `verify-excel.mjs`.
- **Reçu, publication, attestation, verdict** (`formats-excel-supervision.test.ts`) : reçus **synthétiques** du
  superviseur, publication `INCOMPLETE` puis manifeste, `attestSource` contre un vrai Git (modification suivie,
  fichier non suivi ou ignoré, lien suivi, `GIT_DIR` hérité), verdict final ; **gardes textuelles** sur le code natif
  (ordre des étapes, absence de fin de processus par nom, méthodes `WorksheetFunction` documentées, type d'élévation,
  aucun `rmSync`). Une garde textuelle n'analyse pas le PowerShell et ne compile pas le C#.

Les essais qui créent un lien symbolique de fichier sont ignorés sous Windows (privilège requis) ; les autres
tourneront dans l'étape Vitest de la recette Windows hébergée, **pas encore exécutée** sur ce dossier.

## Non vérifié

- **Rien n'a été exécuté sous Windows** : ni Win32, ni Job, ni COM, ni Excel, ni VM, ni compte standard. Sous Linux
  seulement (relecture du portage, PowerShell 7.4.6 pour Linux, outil de relecture retiré ensuite) : l'analyseur
  PowerShell accepte les quatre `.ps1` ; `Add-Type` compile `excel-lifetime.cs` sans option ; les chemins hors Windows
  s'exécutent (`observe-excel.ps1` rend `UNAVAILABLE`/`WINDOWS_REQUIRED` en code 2, `supervise-excel.ps1`
  `PRECHECK_FAILED` en code 3, `native-lifetime.ps1` un reçu `FAILED` en code 3). Le comportement Windows du code
  natif est **relu seulement**.
- La relecture SheetJS de la production n'est **pas** une lecture par Excel : elle éprouve l'oracle contre les octets
  réels, avec le même moteur que l'export.
- Hypothèses du code natif, à confirmer sur la VM : une cellule vide rend `Value2` nul (VT_EMPTY) et une chaîne vide
  rend `""` ; `WorksheetFunction.CountA` d'une cellule concorde. La remarque de la documentation Microsoft de CountA
  (« Empty cells and text values in the array or reference are ignored »), lue au pied de la lettre, ferait rendre 0
  pour **toute** cellule texte, pas seulement pour A2 : chaque cellule texte donnerait alors `EXCEL_READ_FAILED` et la
  chaîne ne pourrait jamais rendre `OBSERVED_MATCH` (échec fermé, jamais une fausse concordance). L'usage courant de
  `CountA(Range)` compte le texte ; à confirmer sur la VM avant tout verdict, sinon classer par `Value2` seul ; Excel garde la
  chaîne vide de A2 (sinon `MISMATCH`, ce qui serait un vrai constat) ; `Add-Type` de PowerShell 7 référence sans
  option les assemblages de `SafeProcessHandle` et de `WindowsIdentity` (les aides natives X4 de la tête compilent par
  `Add-Type` du code qui utilise `System.Diagnostics.Process` et `SecurityIdentifier`, mais pas ces deux types).
- `realpathSync.native` de l'attestation et de la destination : choisi pour les noms courts 8.3 de Windows, non
  exécuté sous Windows.
- Le producteur s'exécute sous `node`, pas sous le Node d'Electron du produit : octets supposés identiques (SheetJS en
  JavaScript pur), non vérifié.

## Corrections du portage par rapport au brouillon

- `observe-excel.ps1` appelait `WorksheetFunction.IsBlank`, **absente** du modèle objet d'Excel (la page
  `Excel.WorksheetFunction` de la documentation Microsoft liste IsErr, IsError, IsEven, IsFormula, IsLogical, IsNA,
  IsNonText, IsNumber, IsOdd, IsText, ainsi que IsoWeekNum et Ispmt, mais aucune IsBlank ; la page
  `Excel.WorksheetFunction.IsBlank` n'existe pas) : chaque relevé de cellule aurait levé une exception
  (`EXCEL_READ_FAILED`), et la chaîne n'aurait jamais pu rendre `OBSERVED_MATCH`. Remplacé par `Value2` nul, recoupé par
  `CountA`.
- `excel-lifetime.cs` : le « compte standard » exige aussi le type d'élévation `Default` (classe 18 du jeton, valeur 1) ;
  un administrateur non élevé (approbation UAC, type `Limited`) passait les trois autres contrôles.
- Retraits alignés sur `TECH.retrait-lecture-seule` : le dossier de préparation est retiré par `removeTreeSync` du
  produit (exporté par le producteur, regroupé en mémoire et chargé depuis une URL `data:` avant toute création de
  dossier ; aucun code écrit sur le disque), avec les reprises bornées de `removeWorkDirectory` sur un refus passager ;
  le marqueur `INCOMPLETE.json` par `unlinkSync` ; plus aucun `rmSync`.
- Identité XLTX imposée par le manifeste et par le producteur (voir « Cas »).
- Essais `node --test` du brouillon portés dans Vitest (`tests/unit/formats-excel-*.test.ts`), avec la production
  réelle et la commande de bout en bout en plus ; `native-lifetime.ps1` placé à côté du code qu'il éprouve.

## Exploitation sur la VM (à faire, rien n'est encore établi)

Prérequis : Windows 11 x64 ; compte **standard** dédié, session interactive dans une VM restaurable (instantané) ;
PowerShell ≥ 7.4 ; Node ≥ 22.13 ; Excel déjà installé, avec un droit d'usage établi par le propriétaire (aucun achat
implicite ; `-OfficeUseAuthorized` est une déclaration, pas un contrôle de licence) ; aucun Excel ouvert dans la
session. Dépôt cloné avec `core.autocrlf=false` (sinon les empreintes épinglées de la fixture et de la passerelle
SheetJS ne correspondent plus), puis `npm ci`.

```text
pwsh -NoProfile -File scripts/qualification/formats/native-lifetime.ps1 -NodeExecutable C:\chemin\node.exe -EvidenceFile C:\qualification\lifetime.json
node scripts/qualification/formats/prepare-excel.mjs --out C:\qualification\cas --source-sha <commit exact>
pwsh -NoProfile -File scripts/qualification/formats/supervise-excel.ps1 -PreparedDirectory C:\qualification\cas -EvidenceDirectory C:\qualification\preuves -NodeExecutable C:\chemin\node.exe -ExcelExecutable "C:\Program Files\Microsoft Office\root\Office16\EXCEL.EXE" -ExcelSha256 <empreinte relevée> -ManifestSha256 <manifestSha256> -DisposableSessionConfirmed -OfficeUseAuthorized
node scripts/qualification/formats/verify-supervised-excel.mjs --prepared C:\qualification\cas --manifest-sha <manifestSha256> --observation C:\qualification\preuves\observation.json --supervision C:\qualification\preuves\supervision.json
```

Chemins à adapter : ce sont des emplacements d'exploitation, pas des chemins vérifiés. Garder le `manifestSha256`
rendu par la préparation à part des cas. Ne jamais lancer `observe-excel.ps1` directement ; le dossier `control/` des
preuves n'est pas une pièce à conserver. `native-lifetime.ps1` (sans Excel) éprouve d'abord la compilation du C# et la
fin d'un Node et de son descendant par le Job ; il exige lui aussi un compte standard.

## Limites connues

- Une activation COM bloquée avant que le HWND existe peut laisser un `EXCEL.EXE` hors du Job : le superviseur ne
  choisit alors aucun processus à terminer ; le reçu porte `untrackedActivationPossible=true` et `CLEANUP_UNPROVEN`,
  et la VM doit être restaurée avant un nouvel essai.
- L'observateur est lancé par `Process.Start`, puis rattaché au Job : il n'est pas créé suspendu (la recette X4
  `scripts/windows/qualify-extensions.ps1` le fait). Le signal `start.json` empêche toute activation d'Excel avant le
  rattachement ; un enfant lancé par PowerShell lui-même avant ce rattachement resterait hors du Job. **Condition
  préalable à tout passage sur la VM** (contre-vérification du tri) : créer l'observateur suspendu, puis compiler et
  lancer `native-lifetime.ps1` sous Windows.
- `attestSource` n'atteste pas `node_modules` (esbuild, zod) ; le manifeste ne garde que le commit (`sourceSha`).
- Le Job gère la durée de vie des processus suivis ; ce n'est ni une isolation des fichiers ou du réseau, ni une
  qualification du confinement de Project OS. Les services ou intermédiaires d'Office hors du Job ne sont pas déclarés
  terminés.
- Une observation concordante concerne trois fichiers synthétiques dans un Excel précis : ni l'interface de
  Project OS, ni un compte standard qualifié, ni un autre Excel.

## Références consultées

- Documentation VBA d'Excel (dépôt public `MicrosoftDocs/VBA-Docs`, pages `Excel.WorksheetFunction.md`,
  `Excel.WorksheetFunction.CountA.md`, `Excel.Range.Value2.md`, lues le 2026-10-16) ; pas de page
  `Excel.WorksheetFunction.IsBlank.md`.
- Objets Job, `AssignProcessToJobObject`, `GetWindowThreadProcessId`, `QueryFullProcessImageNameW`,
  `GetProcessTimes`, `GetTokenInformation` (`TOKEN_INFORMATION_CLASS`, `TOKEN_ELEVATION_TYPE`) et `Application.Hwnd` :
  documentation Microsoft (learn.microsoft.com), citée par le brouillon ; non relue ici (site inaccessible depuis cet
  environnement), valeurs des classes et constantes relues dans le code seulement.
