# Revue du moment C : mission 3 du chantier L

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule),
  reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-29.** Relecture indépendante, en lecture seule. Je n'ai modifié aucun fichier du dépôt principal : ni commit, ni push, ni checkout. Son `HEAD` est passé de `5ca4ee3` à `614bc8e` pendant la revue, par la coordination et non par moi. Le worktree jetable a été retiré à la fin (`git worktree remove --force`, puis `prune`).

**Têtes vérifiées**
- Chantier L (`origin/claude/chantier-l-formats`) : **`01a9ed1`**, identique au `fetch` de début et à celui de fin.
- Assemblage (`origin/claude/cool-curie-c6snmd`) :
  - **`5ca4ee3`** au début ;
  - il a avancé pendant la revue à `9e3aba1` (mission 2 de G), puis à **`614bc8e`** (pré-câblage P3-6 : `ProjectPage.tsx`, `core.ts`, propositions).

**Fusions à blanc**
- **`dbe9f69`** = `5ca4ee3` + L. Sans conflit, 41 fichiers modifiés.
- Seconde fusion **`afcd1e4`** = `dbe9f69` + `614bc8e`. Sans conflit, et `git merge-tree` L × `614bc8e` sans conflit.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `npm run verify` | `dbe9f69` | **sortie 0**. `typecheck` OK. « Frontières d'architecture : conformes ». `--statique` : « aucun chevauchement trouvé ». Vitest : **135 fichiers réussis, 1 ignoré (136)** ; **1 585 tests réussis, 7 ignorés (1 592)**, 113,7 s. e2e : **64 réussis, 1 ignoré**, 4,0 min. |
| `npm run verify` | `afcd1e4` (assemblage à jour) | **sortie 0**. Vitest : **138 fichiers réussis, 1 ignoré (139)** ; **1 611 tests réussis, 7 ignorés (1 618)**. e2e : **66 réussis, 1 ignoré**, 4,7 min. `documents-export-vues.spec.ts`, `formats.spec.ts` et `proposals.spec.ts` passent. |
| `npm run licenses` | `dbe9f69` | sortie 0. Composants embarqués OK : electron, react, react-dom, scheduler, zod (MIT). 288 outils de développement. Aucune dépendance ajoutée par L. |
| `node scripts/controle/check-overlaps.mjs --chantier L` | assemblage `5ca4ee3`, puis `614bc8e` | sortie 0. Bloquants nouveaux 0, déjà connus 0, à examiner 0, informations 0. « **aucun chevauchement trouvé** ». Note du script : « L : base commune d8daedc, 11 commits non intégrés ». |
| `npm run formats:matrice` | `dbe9f69` | 10 tests réussis. `git status` vide : **matrice régénérée identique** à celle commitée. |
| `git diff --name-only 5ca4ee3...01a9ed1` | | 41 fichiers, tous attribués à L (voir M3-L-0). |
| `vitest formats-robustesse-8 --reporter=verbose` | `dbe9f69` | 12 réussis. Bombe de texte : 1 286 ms, construction du fichier comprise. |
| Bombes rejouées dans un processus séparé, `node --max-old-space-size=256`, 2 000 000 de `{{projet}}` | `dbe9f69` | Toutes **refusées sans dépasser le plafond de 256 Mo** (docx, odt, pptx ; valeurs de 200 puis 20 caractères). Tas au refus : 115, 155, 147, 153, 196 et 185 Mo. Durées : 1,7 / 1,9 / 1,3 / 3,2 / 1,5 / 5,0 s. |
| 12 essais E1 à E12 | `dbe9f69` | Résultats dans le tableau des constats. Journal : `scratchpad/essais-L3.log`, fichier d'essais : `scratchpad/revue-l3-essais.test.ts.txt`. |
| 15 mutations | `dbe9f69` | Voir la section « Mutations ». Journaux `scratchpad/mut-*.log`. Arbre restauré après chaque mutation (`git status` vide). |

Le dossier `scratchpad` est `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/`. On y trouve aussi `verify-L3.log`, `verify-L3-614bc8e.log`, `licenses-L3.log` et `overlaps-L3.log`.

## Tableau des constats

Étiquettes : [V] fait vérifié, [H] hypothèse, [P] proposition.

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| M3-L-0 | information | **[V] Périmètre respecté.** Les 41 fichiers sont dans les fichiers attribués de L (fiche, l. 200-216) : contrat `documents.ts`, `src/core/{documents,formats,spreadsheets,presentations}/**`, `src/backend/modules/documents/**`, `src/renderer/features/documents/**`, tests `formats*` et `documents*`, `tests/fixtures/formats/**`, `docs/formats/MATRICE.md` (`docs/formats/**` appartient à L, et la matrice est identique au rendu), plus la fiche. **Aucun fichier de la coordination** n'est touché : ni `view-table.ts`, ni `ListView.tsx`, ni `types.ts`, ni `registry.ts`, ni `FORMATS.md`, ni `xml.ts`, ni `zip.ts`, ni `tests/fixtures/documents/**`. | — |
| M3-L-1 | **réserve** | **[V] L'export `.xlsx` et `.ods` n'écrit pas par `src/backend/util/files.ts`.** Il passe par `writeEntries` (`export-view.ts:63,66` → `package.ts:253-267`). Ce motif écrit un temporaire `<cible>.part` et **supprime un `.part` déjà présent**, sans `fsync` et sans les gardes de `writeFileAtomic` (fichier protégé, droits). **Essai E1** : `.part` de l'utilisateur supprimé pour xlsx et ods, conservé pour csv. **E6** : si le dossier n'existe pas, xlsx échoue en `INTERNAL` alors que csv le crée. C'est exactement le défaut relevé et corrigé ailleurs (CH-11 : I NOUVEAU-R4-3, J relance 3, `197289b`), désormais appliqué à un chemin choisi hors de l'espace. | Composer l'archive avec `ZipWriter.inMemory()` (`zip.ts:63`), comme `connectors/files.ts:350`, puis `writeFileAtomic`. Mieux : corriger `writeEntries` lui-même. La génération et `exportTemplateFile` l'utilisent aussi : c'est un défaut antérieur à la mission, à consigner. Ajouter un test « `.part` de l'utilisateur conservé ». |
| M3-L-2 | **réserve** | **[V] Un caractère de contrôle donne un `content.xml` non conforme XML 1.0 dans l'export `.ods`.** `ods-write.ts` (fonction `cell`), puis `odfTextNodes` (`odf.ts:171`) et `escapeXml` (`xml.ts:144`) : rien ne filtre U+0000–U+0008, U+000B, U+000C, U+000E–U+001F. **E2** : titre `Ligne 1\u000BLigne 2`, expat répond « not well-formed (invalid token) ». Le `.xlsx` est correct (`encodeXstring`, `xlsx-sheet.ts:65-68`). Les lecteurs du dépôt acceptent ce fichier, donc les tests ne le voient pas. **[H]** Calc refuse de l'ouvrir ; non vérifiable ici (LibreOffice sans Calc). U+000B est le saut de ligne manuel collé depuis Word. | Remplacer les caractères interdits par XML 1.0 dans `ods-write`, idéalement dans l'encodeur ODF commun. Ajouter un test de bonne formation stricte. |
| M3-L-3 | réserve (antérieur, hors mission, étendu aux formats à plat) | **[V] Même défaut dans la génération.** E10 : une valeur de projet avec U+000B donne un XML mal formé pour **ODT** (`content.xml`), **DOCX** (`word/document.xml`) et **FODT**. **[H]** Même chose en DrawingML ; non essayé. | À consigner comme écart (suite d'EC-05 ou d'EC-49), correction par un encodage XML 1.0 unique dans les moteurs de L. Décision de la coordination. |
| M3-L-4 | mineur | **[V] Aucune borne à l'export.** E3 : une cellule XLSX de 40 000 caractères est écrite sans avertissement. Or les tableurs limitent une cellule à 32 767 caractères, et le lecteur de L refuse au-delà (`MAX_CELL_CHARS`, `spreadsheets/ods.ts:34`). Valeurs de champ non bornées au contrat (`common.ts:10`, `z.string()`). Aucune borne totale non plus (lignes × colonnes). **[H]** Excel « répare » et tronque. | Borne explicite : troncature signalée dans le résultat ou refus expliqué, avec test. |
| M3-L-5 | mineur | **[V] Les adaptateurs à macros acceptent un type principal sans macros.** `xlsx.ts:278`, `pptx.ts:174` ; `docm` ne contrôle pas le type. E9 et E12 : un `.xlsx`, `.docx` ou `.pptx` renommé `.xlsm`, `.docm` ou `.pptm` est accepté, et le document produit porte l'extension à macros avec un type sans macros. Le cas symétrique (`.docm` renommé `.docx`) est déjà écrit dans l'ADR-L3-1. **[H]** Office refuse d'ouvrir un fichier dont l'extension ne correspond pas au type (recette). | Extension produite selon le type réel, ou conversion du type, ou refus expliqué, avec test. |
| M3-L-6 | mineur | **[V] `fileNameOf` (`ExportViewAction.tsx:21`) est une nouvelle copie de la règle « nom de fichier sûr ».** La règle unique est `portableFileName`, `src/core/domain/archive-paths.ts:66`. Cette copie ne retire ni les caractères de contrôle, ni les noms réservés (CON, NUL…), ni les points finaux. CH-11 demande « aucune nouvelle copie ». | `portableFileName(label, 'Vue', 120)`. |
| M3-L-7 | mineur | **[V] Trous de test.** La mutation MU2 n'est pas détectée. Le refus « dossier de l'espace » n'est vérifié que par `code: expect.any(String)`, sans « rien d'écrit » (`documents-export-vues.test.ts:153`). Aucun test du `.part` conservé, des caractères de contrôle ni d'une cellule de plus de 32 767 caractères. `+`, `-`, `@` ne sont couverts que par les tests de l'écrivain CSV commun ; E4 vérifie que l'export les neutralise. | Ajouter ces cas. |
| M3-L-8 | mineur (antérieur) | **[V] Libellé du contenu actif** « du code que le traitement de texte peut exécuter » (`active-content.ts:180,374,389`). Il est désormais affiché aussi pour `.xlsm`, `.pptm`, `.fods` et `.fodp`. | Libellé neutre (« l'application »). |
| M3-L-9 | information | **[V] ADR-L3-1 option (a).** Les macros du modèle sont conservées octet pour octet dans le document produit, après la confirmation explicite donnée à l'import du modèle (`formats-macros.test.ts:48-65`). Aucune remarque sur le document généré (point ouvert de L). | Choix réversible de la coordination au moment C. Si la règle EC-31 devait couvrir les documents produits, c'est une décision métier du propriétaire. [P] Remarque « contient les macros du modèle » sur la version générée. |
| M3-L-10 | mineur (exactitude) | **[V] Mesures des bombes différentes de la fiche.** La fiche annonce 119 à 155 Mo et 1,4 à 4,7 s. Je mesure 115 à 196 Mo et 1,3 à 5,0 s (pptx au-dessus de la fourchette), sur une machine chargée par un autre `verify`. Le constat de fond est confirmé : refus sous le plafond de 256 Mo, contre 880 à 1 161 Mo en M2R6-L-5. | Élargir la fourchette dans la fiche. |
| M3-L-11 | information (hors L) | **[V] Remplacement d'un fichier existant.** `exportView` ne remplace jamais un fichier (`CONFLICT`, `export-view.ts:38`), comme `exportTemplateFile`. Mais la boîte native de `shell.chooseSaveFile` demande déjà « remplacer ? », puis le produit refuse. C'est une règle du produit, pas de L. | Décision de la coordination (texte du dialogue ou option). |

## Points 2 à 4 : résultats vérifiés

**Export des vues (`documents.exportView`)**
- **[V] Une seule règle, `viewTable`.** La table vient uniquement de `viewTable` (`export-view.ts:52-54`). `viewColumnKeys` et `isModuleColumn` servent seulement à choisir les colonnes calculées à charger par `projects.columnValues`, par lots de 20. Libellés, ordre, filtre, tri et textes viennent tous du noyau. Les mutations MU3 et MU4 sont détectées.
- **[V] Options de l'écran reprises** (recherche, masquage des clos, tri).
- **[V] Emplacement hors de l'espace.** `refuseInsideDirectory` est appliqué sur le chemin réel (`paths.ts`). E6 : `VALIDATION`, rien écrit. MU1 détectée.
- **[V] Aucune formule écrite.**
  - CSV : préfixe `'` devant `=`, `+`, `-`, `@` (E4).
  - XLSX : texte en ligne (`inlineStr`), aucun `<f>`.
  - ODS : `office:value-type="string"`, aucun `table:formula`. MU5 détectée.
- **[V] Fichiers relus par les lecteurs du dépôt** (`readSheet`, `readOdsSheets`, `parseCsv`) dans le test de L. Réserve M3-L-2 pour l'ODS.
- **[V] Accès, en attendant la réponse à L-7 :**
  - règle par défaut (écriture, portée espace, groupe par défaut ; `access/catalog.ts:399`), jamais permise par défaut en mode équipe ;
  - aucun `documents.exportView` sur les branches de K ;
  - chemin `targetPath` jamais capté (`capture.ts:46`).
  - **[H]** Appels imbriqués contrôlés : règle de l'assemblage (`modules/types.ts:63`), non ré-éprouvée par cette revue.

**Formats à plat et à macros**
- **[V] XML à plat (E7) :**
  - une DTD à entités (« billion laughs ») et une entité externe (`DOCTYPE SYSTEM`) sont refusées (« déclaration de type non prise en charge ») ;
  - une imbrication de plus de 256 niveaux est refusée ;
  - la taille (50 Mo) est contrôlée avant la lecture, et le budget de nœuds avant l'analyse (`odt.ts`, lecture « à plat ») ;
  - par l'API, un fichier absent rend `NOT_FOUND` et un dossier rend `VALIDATION` (E8, E11).
  - Mutations MU6, MU7 et MU13 détectées.
- **[V] Macros :**
  - jamais exécutées (aucun chemin d'exécution) ;
  - signalées (« Macros (xl/vbaProject.bin) ») ;
  - import refusé sans `acceptActiveContent`, rien d'écrit ;
  - une extension qui apporte un modèle à macros est refusée (`extensions/service.ts:1495-1496`).
  - Mutations MU8 et MU9b détectées.

**Point 1 (EC-49)**
- **[V]** `planRender` est appelé avant `renderContainer` dans les trois moteurs (Word, ODF, DrawingML), avec un budget distinct cumulé sur les parties. Un refus laisse la partie inchangée (test « partie inchangée »).
- **[V]** Refus sous un tas de 256 Mo, prouvé par un test réel en processus séparé. MU10 et MU12b (E19) détectées.
- **[H]** Le modèle lui-même est alloué avant le plan ; il reste borné par le budget de nœuds de la lecture.

## Mutations et résultat (15 : 13 détectées, 1 équivalente, 1 non détectée)

| N° | Mutation | Résultat |
|---|---|---|
| MU1 | `refuseInsideDirectory` retiré | détectée |
| MU2 | Colonne de tri calculée non chargée | **non détectée** (seulement par l'API ; l'écran ne trie que sur une colonne affichée) |
| MU3 | En-tête par clé technique (seconde règle des libellés) | détectée (6 échecs, dont la matrice) |
| MU4 | Recherche ignorée | détectée |
| MU5 | Formule ODS pour « = » | détectée |
| MU6 | Borne de taille des fichiers à plat retirée | détectée |
| MU7 | Fichiers à plat exclus du détecteur de contenu actif | détectée |
| MU8 | Conversion `.dotm` → `.docm` retirée | détectée |
| MU9 | Condition `macros.length > 1` | équivalente pour les variantes à macros ; détectée par `active-content.test` |
| MU9b | Macros non signalées pour un type à macros | détectée (11 échecs) |
| MU10 | Plan retiré du moteur DOCX | détectée (4 échecs, dont le processus plafonné) |
| MU11 | Fichier existant remplacé | détectée |
| MU12 | Texte fixe XLSX non compté (E18) | non détectée par robustesse-8 seule, **détectée par robustesse-7** |
| MU12b | Texte produit XLSX non compté (E19) | détectée |
| MU13 | Budget de nœuds des fichiers à plat retiré | détectée |

## Chevauchements (point 6)

- **[V]** `check-overlaps` ne trouve aucun chevauchement.
- **[V] Un seul écrivain ODS** : `ods-write.ts` est le seul endroit qui écrit un classeur ODF. XLSX et CSV réutilisent `xlsx-sheet.ts` (M, en lecture seule) et `csv.ts` (coordination) ; aucune seconde écriture.
- **[V] Un seul calcul de table de vue** : `view-table.ts`, `ListView.tsx`, `export-view.ts`.
- **[V] Branches voisines** (K `af7a929`, M `c073a9a`, N `293bb5e`, G intégré) : aucun second écrivain ODS ou XLSX, aucun second calcul de table de vue.
- Seul signe de copie : M3-L-6 (règle du nom de fichier).

## Fiche et compte rendu (point 7)

- **[V]** Fichiers et commits annoncés : conformes au diff. Mutations annoncées « toutes détectées » : confirmées pour celles que j'ai rejouées. MU2 n'était pas annoncée.
- **[V]** Les limites déclarées sont exactes (LibreOffice sans Writer, Calc ni Impress ; recette Office), mais elles omettent M3-L-1 à M3-L-6.
- **[H]** Nombres annoncés sur `4f75dd7` (1 562 tests dont 7 ignorés, 132 fichiers, 63 e2e) : non rejoués sur cette tête. Ils sont cohérents avec mes deux passages une fois comptés les ajouts de l'assemblage.

## Ce que la coordination doit faire à l'intégration

1. **Trancher M3-L-1 et M3-L-2** : relance de L (recommandée, correctifs courts) ou intégration sous réserves consignées. Consigner M3-L-3 (défaut antérieur de la génération) et CH-11 (`writeEntries`).
2. **Demande L-8 :**
   - `docs/conception/FORMATS.md` §3 : `.fodt`, `.fods`, `.fodp`, `.docm`/`.dotm`, `.xlsm`/`.xltm`, `.pptm`/`.potm` couverts (import F3, aperçu F1, génération F3, export F3, selon la matrice) ; module « Export des vues » (`.xlsx`, `.ods`, `.csv`, export F2).
   - `FORMATS.md` §5 : ligne FMT-5, variantes à macros réalisées ; export des vues de FMT-2 fait.
   - `docs/STATUS.md` : UC-16 (export des vues) et UC-23 à UC-28.
   - `docs/CONTRACTS.md` : `TEMPLATE_FORMATS` += `fodt`, `fods`, `fodp`, `docm`, `xlsm`, `pptm` (aucune migration, colonne libre vérifiée) ; `documents.exportView` ; `VIEW_EXPORT_FORMATS` ; module de formats `views` (`src/core/formats/types.ts`).
   - Registre, ligne `UC23.export-vues` : chemins `src/backend/modules/documents/export-view.ts`, `src/core/spreadsheets/ods-write.ts`, `src/renderer/features/documents/ExportViewAction.tsx`, `src/core/formats/views.ts` ; statut « intégré » ; preuves `documents-export-vues` (intégration et e2e).
   - Registre, ligne `UC23.formats-plats-macros` : « intégré » ; preuves `formats-plat` (unitaire et intégration), `formats-macros`, `formats-bench`.
   - `ECARTS.md` : mettre à jour EC-05 (formats ajoutés) et EC-49 (M2R6-L-5 levé par le plan ; reste : le budget de nœuds compte aussi les parties binaires).
3. **Prévenir N** : `templateExtensions()` rend désormais aussi `.docm, .dotm, .xlsm, .xltm, .pptm, .potm, .fodt, .fods, .fodp`. Un modèle à macros apporté par une extension est refusé à l'installation, ce qui est cohérent.
4. **Transmettre L-7 à K** : lecture, portée projet recommandée par L. En attendant, la règle par défaut s'applique.
5. **Choisir ADR-L3-1** (a, b ou c) et accuser réception d'ADR-L3-2 (conception seulement). Si le point M3-L-9 devient une règle métier, il revient au propriétaire.
6. **Relancer `npm run verify`** sur l'intégration réelle. L'assemblage a avancé ; `614bc8e` + L est vert (ci-dessus).

## Verdict

**Intégrable sous réserves (listées, relance)** : réserves M3-L-1, M3-L-2 et M3-L-3 (antérieure, à consigner), mineurs M3-L-4 à M3-L-8 et M3-L-10.

**Séparation demandée**
- **Faits vérifiés** : les constats marqués [V], les commandes, les essais et les mutations.
- **Hypothèses** : refus d'ouverture par Calc ou Office (M3-L-2, M3-L-5), réparation par Excel (M3-L-4), DrawingML concerné (M3-L-3), contrôle des appels imbriqués (règle de l'assemblage), nombres sur `4f75dd7`.
- **Propositions** : les colonnes « Correction proposée » et M3-L-11.

## Suites données par la coordination (2026-09-29)

- **Intégration** : mission 3 de L (`01a9ed1`) fusionnée sur `claude/cool-curie-c6snmd` par le commit qui publie cette
  revue, après `npm run verify` sur l'assemblage réel (tête `9efd5d0` + L).
- **Relance 1 de la mission 3** : M3-L-1 à M3-L-8 et M3-L-10 (livraison LIV à L). M3-L-1 : correction dans
  `writeEntries` lui-même (génération, `exportTemplateFile` et export des vues). M3-L-2 et M3-L-3 : encodage XML 1.0
  unique dans les moteurs de L (`escapeXml`, `src/core/documents/xml.ts`, ligne `TECH.xml` du registre : fichier de L).
- **M3-L-3** consigné comme défaut antérieur de la génération (suite d'EC-49) ; **CH-11** : `writeEntries` noté comme
  écriture à rapprocher de l'écriture atomique commune.
- **ADR-L3-1 : option (a) retenue** (choix technique réversible de la coordination) ; M3-L-9 : remarque « contient les
  macros du modèle » sur la version générée demandée à L (information, aucune règle nouvelle). ADR-L3-2 : reçue
  (conception seulement).
- **M3-L-11** : écart ouvert pour la coordination (EC-51 : la boîte d'enregistrement du système propose de remplacer
  un fichier que le produit refuse ensuite de remplacer).
- **L-7** transmis à K ; **L-8** fait (FORMATS, STATUS, journal des contrats, registre, EC-05, EC-49) ; N prévenu pour
  `templateExtensions()`.
