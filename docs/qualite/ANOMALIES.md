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
- **Rejeu du 2026-09-30 sur `ab8496e`** (assemblage avec R, `746a050`) : le fichier est refusé avec une explication
  qui nomme l'UTF-16 ; critère principal satisfait, marque `test.fail()` retirée. Reste : QA-05.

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
- **Rejeu du 2026-09-30 sur `ab8496e`** : refusé avec explication ; marque retirée. Reste : QA-05.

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

## QA-04 — Parcours 3 : l'action validée depuis l'assistant n'est pas reliée à la réunion (UC-33, UC-41)

- **Commit testé** : `7aa9666` (tête de la coordination fusionnée), Linux.
- **Étapes** : projet (méthode simple) ; onglet « Réunions » : planifier R-1, étape « Tenue », saisir et enregistrer
  les notes générales ; « Fournisseurs » : régler Ollama (local) vers un serveur simulé local, tester, activer avec
  accord ; onglet de projet « Assistants » : coller les notes de R-1, « Voir les données envoyées », envoyer ;
  valider la proposition « Envoyer le compte rendu aux participants » ; revenir à R-1, étape « Propositions ».
- **Attendu** : parcours 3 de `docs/USE_CASES.md` (« préparer → noter → proposer éléments → valider humainement → même
  action dans toutes les vues ») : l'action proposée par l'assistant à partir des notes d'une réunion est reliée à
  cette réunion (« Éléments produits par cette réunion », provenance), comme une proposition faite depuis les notes.
  Le contrat le prévoit : `providers.run` accepte `sourceItemId`, « objet source facultatif (ex. la réunion), relié
  aux objets créés par validation » (`src/core/contracts/api/providers.ts`).
- **Obtenu** : « Éléments produits par cette réunion (0) — Aucun élément accepté pour l'instant. » L'écran
  « Assistants » n'offre aucun choix de réunion source et n'envoie jamais `sourceItemId`
  (`src/renderer/features/providers/AssistantsTab.tsx`, `input` sans `sourceItemId`) ; l'assistant ne se lance pas
  depuis la réunion.
- **Témoin** : le même envoi fait par l'API avec `sourceItemId` = R-1 relie bien l'action validée à la réunion (test
  « témoin QA-04 », réussi) : seul l'écran manque.
- **Preuve** : `tests/qualite/parcours3-reunion-assistee.spec.ts`, tests « QA-04 … » et « témoin QA-04 … ».
- **Responsable selon le registre** : `UC41.assistants-ia` → M.
- **Gravité** : mineure (l'action est créée et visible dans toutes les vues ; seul le lien à la réunion manque).

## QA-05 — Fichier UTF-16 refusé, mais « Détecté : Windows-1252 » affiché à côté du refus (UC-06)

- **Commit testé** : `ab8496e` (assemblage de la coordination `47b597b` avec la correction UTF-16 de R, `746a050`),
  Linux.
- **Étapes** : comme QA-01 (UTF-16 BE avec BOM) et QA-02 (UTF-16 LE sans BOM) : « Analyser le fichier ».
- **Attendu** : un écran cohérent : si le fichier est reconnu comme UTF-16 et refusé, l'encodage affiché ne dit pas
  « Windows-1252 » (et le nombre de lignes de données ne vient pas d'une lecture que le refus déclare fausse).
- **Obtenu** (BE avec BOM) : alerte « Ce fichier semble encodé en UTF-16 sans marque d'ordre des octets ou en UTF-16
  « big-endian », qui ne sont pas lus : enregistrez-le en « Texte Unicode » ou en CSV UTF-8 depuis votre tableur. »,
  et au-dessus « Encodage : Automatique (Windows-1252) — Détecté : Windows-1252 », « 5 ligne(s) de données ». Même
  affichage pour UTF-16 LE sans BOM.
- **Preuve** : `tests/qualite/import-utf16.spec.ts`, deux tests « QA-05 … » (`QA_PREUVE=1 … -g QA-05`).
- **Responsable selon le registre** : `UC06.lecture-conversion` et `UC06.assistant` → H (clos) ; correction UTF-16 du
  lot R6 → R (fichiers `src/renderer/features/imports/**` attribués au lot R6).
- **Gravité** : mineure (import bloqué, message juste ; seul l'affichage de l'encodage le contredit).
