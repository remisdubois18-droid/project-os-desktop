# Composants facultatifs des formats : préparation et preuves par plate-forme

État au 2026-10-15, après la recette Windows hébergée (GitHub Actions `windows-2022`). Ce document dit comment chaque composant
facultatif se prépare, où il existe, et comment la matrice des formats traite une preuve que le poste ne peut pas produire. Il
ne qualifie aucun format sous Windows.

## Décisions confirmées (rappel)

- Lecteurs ONE et ODB : Linux x64 seulement, confinés par Bubblewrap (décision 11A du propriétaire, 2026-10-15). Le produit
  répond « plate-forme non prise en charge » ailleurs (`src/backend/modules/documents/one.ts`, `src/backend/modules/imports/odb.ts`).
  Voir `LECTEUR_ONE.md` et `ODB.md`.
- Lecteur Access : composant facultatif (Jackcess 5.0.3, empreinte épinglée) et Java 21 minimum installé séparément, jamais livré
  avec le produit (`docs/DEPENDENCIES.md`, « Lecteur Access »).

## Composants, plates-formes et préparation

| Composant | Formats | Existe sur | Préparation | Recette Windows hébergée | Recette du propriétaire |
|---|---|---|---|---|---|
| Lecteur Access (Jackcess + Java 21) | `.mdb`, `.accdb` | toute plate-forme avec un JDK 21 | `npm run prepare:access` : téléchargement unique de Jackcess (Maven Central, SHA-256 épinglé dans `scripts/prepare-access.mjs`), compilation de la passerelle, sonde MDB et ACCDB réelle, puis `build/access` | étape dans les tâches « tests », « e2e-sources » et « installateur » : Java 21 pris dans `JAVA_HOME_21_X64`, désigné par `JAVA_HOME` et `PROJECT_OS_BUILD_JAVA` | étape de `scripts/windows/verifier-windows.ps1`, avant `npm ci` ; JDK 21 déjà installé exigé (jamais installé par la recette, qui tourne en compte standard) |
| Données XLSB (SheetJS CE 0.20.3) | `.xlsb` (export) | toute plate-forme | `node scripts/sheetjs/prepare.mjs`, hors ligne, sources épinglées dans le dépôt ; exécuté par `scripts/build.mjs` à chaque construction | rien à ajouter | rien à ajouter |
| Lecteur ODF Base | `.odb` | Linux Debian 13 amd64 | runtime Debian 13 désigné par `PROJECT_OS_ODB_TEST_RUNTIME` pour les essais réels (`ODB.md`, `ODB_PACKAGING.md`) | impossible : non préparable, non activé | idem |
| Lecteur OneNote | `.one` | Linux x64 avec Bubblewrap | `node scripts/one/build.mjs` (Rust 1.90.0, sources épinglées) vers `build/one/linux-x64` | impossible : le produit ne l'active pas sous Windows ; la construction native Windows relève du workflow de qualification séparé (`qualification-one-windows.yml`) et ne change pas le statut tant qu'elle n'est pas qualifiée | idem |

## Règle de preuve par plate-forme (formats:matrice)

La matrice `MATRICE.md` est générée et identique sur tous les postes ; elle affiche « couvert » une case que des essais du dépôt
prouvent. `tests/unit/formats-matrix.test.ts` vérifie que la marque `formats:<format>:<opération>` figure dans le titre d'un essai
réellement passé (ni ignoré, ni « à faire », ni en échec, ni `it.fails`).

- Une marque n'est « prouvée » que si un essai qui la porte a réellement tourné et réussi sur ce poste.
- Sur la plate-forme du composant, une marque non prouvée reste un échec de la recette.
- Sur une autre plate-forme, une marque déclarée liée à une plate-forme (table `PLATFORM_BOUND_PROOFS` du test : `formats:one:import`,
  `formats:one:preview`, `formats:odb:import`) dont tous les essais ont été collectés puis ignorés est « non éprouvée sur cette
  plate-forme » : l'essai « cases d'un composant facultatif absent de cette plate-forme » est alors ignoré avec un motif explicite
  et la liste est écrite dans le journal. Ce n'est ni un échec, ni une preuve, ni un succès.
- L'exception ne couvre pas un essai en échec, un essai « à faire », une marque que plus aucun essai ne porte, ni un composant qui
  se prépare sur le poste : la preuve `formats:accdb:import` est exigée partout, y compris sous Windows.
- `FORMATS_PROOF_STRICT=1` supprime l'exception (poste de référence qui doit tout prouver).

## Limites et hypothèses

- Les étapes Access de la recette hébergée et du script du propriétaire n'ont pas encore été exécutées sous Windows : emplacement
  de `JAVA_HOME_21_X64`, comportement de Defender sur le renommage de `build/access`, durée des essais Access restent à constater.
- L'ouverture des bases Access, ODB et des sections OneNote dans les applications d'origine n'est qualifiée sous aucun système.

## Proposition (non réalisée)

Porter l'information « composant lié à une plate-forme » dans la déclaration des formats (`src/core/formats/types.ts`) plutôt que
dans le test, pour qu'elle figure aussi dans `MATRICE.md` et à l'écran « Formats pris en charge » (chantier L).
