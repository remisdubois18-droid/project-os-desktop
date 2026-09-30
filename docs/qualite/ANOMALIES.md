# Registre des anomalies — chantier Q (qualité)

Ce registre **décrit et prouve** seulement (NOUVEAU-V7-14) : il ne tient ni l'état de correction ni l'attribution. La
coordination recopie chaque anomalie retenue dans `docs/coordination/ECARTS.md` et `LIVRAISONS.md` ; la colonne
« Responsable selon le registre » cite `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` à la date du passage.

Chaque preuve est un test de `tests/qualite/` marqué `test.fail()` (la suite reste verte et se retourne à la
correction). Rejouer l'échec réel, sans la marque :

```
node scripts/build.mjs
QA_PREUVE=1 node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts -g QA-01
```

Gravité : **bloquante** (perte ou corruption de données, droit contourné, parcours impossible) ; **majeure**
(résultat faux sans avertissement, contournement coûteux) ; **mineure** (résultat visible et récupérable, texte
inexact).

## QA-01 — Fichier UTF-16 BE lu comme du Windows-1252, sans explication (UC-06)

- **Commit testé** : `7644a5a` (tête de la coordination), Linux, application construite (`dist/`).
- **Étapes** : créer un espace ; section « Import » ; nouveau projet, méthode simple ; choisir un fichier texte UTF-16
  BE avec BOM (`FE FF`), séparé par des tabulations (en-têtes `Intitulé`, `Responsable`, `Échéance`, `Statut`) ;
  « Analyser le fichier ».
- **Attendu** : le fichier est reconnu comme UTF-16 (colonnes lisibles), ou refusé avec une explication qui nomme
  l'UTF-16 (comme le fait le connecteur de tableur d'échange). Jamais une lecture silencieuse dans un autre encodage.
- **Obtenu** : « Détecté : Windows-1252 » ; colonnes nommées `þÿ\0I\0n\0t\0i\0t\0u\0l\0é\0`, `\0R\0e\0s\0p…` (octets
  nuls entre les lettres) ; aucune correspondance proposée ; seul message : « Associez une colonne au titre ». Rien
  n'empêche d'associer une de ces colonnes au titre et d'importer des titres illisibles.
- **Preuve** : `tests/qualite/import-utf16.spec.ts`, test « QA-01 … » ; cause lue dans `src/core/imports/encoding.ts`
  (`decodeBytes` : seul le BOM `FF FE` est reconnu ; `FE FF` n'est pas de l'UTF-8 valide, donc Windows-1252).
- **Responsable selon le registre** : `UC06.lecture-conversion` → H (clos) ; « vérification de l'UTF-16 de bout en
  bout » attribuée au chantier R, lot R6 (`docs/chantiers/R-noyau.md`).
- **Gravité** : mineure (résultat visiblement illisible, aucune écriture sans action humaine).

## QA-02 — Fichier UTF-16 LE sans BOM lu comme du Windows-1252, sans explication (UC-06)

- **Commit testé** : `7644a5a`, Linux.
- **Étapes** : comme QA-01, avec un fichier UTF-16 LE **sans** BOM.
- **Attendu** : reconnu (octets nuls alternés, motif sans ambiguïté pour un texte à majorité latine) ou refusé avec
  une explication qui nomme l'UTF-16.
- **Obtenu** : « Détecté : Windows-1252 », « Détecté : point-virgule » ; une seule colonne nommée
  `I\0n\0t\0i\0t\0u\0l\0é\0 \0R\0e\0s\0p…` ; aucune correspondance ; même message que QA-01.
- **Preuve** : `tests/qualite/import-utf16.spec.ts`, test « QA-02 … ».
- **Responsable selon le registre** : comme QA-01.
- **Gravité** : mineure.

## QA-03 — L'écran « Formats pris en charge » annonce « UTF-16 refusé » pour l'import CSV, qui l'accepte (UC-06)

- **Commit testé** : `7644a5a`, Linux.
- **Étapes** : section « Formats pris en charge » ; déplier « Valeurs séparées (CSV) (.csv) : détail et limites » de
  la ligne de l'import (détail « Aperçu sans écriture : encodage et séparateur détectés… »).
- **Attendu** : la limite affichée est cohérente avec l'import, qui lit l'UTF-16 LE avec BOM (« Texte Unicode »
  d'Excel), vérifié par le premier test de `import-utf16.spec.ts` (détecté, accents conservés, import, relance).
- **Obtenu** : « Limite : Une seule table par fichier ; UTF-16 refusé (enregistrer en CSV UTF-8). »
  (`src/core/imports/formats.ts`, texte repris du connecteur, qui lui refuse l'UTF-16).
- **Preuve** : `tests/qualite/import-utf16.spec.ts`, test « QA-03 … ».
- **Déjà connu** : correction « UTF-16 de la matrice » confiée à la coordination (NOUVEAU-V7-09,
  `docs/chantiers/R-noyau.md` lot R6). Inscrit ici pour la preuve rejouable seulement.
- **Responsable selon le registre** : coordination (`src/core/imports/formats.ts`, déclarations de l'import, EC-45).
- **Gravité** : mineure (texte inexact).
