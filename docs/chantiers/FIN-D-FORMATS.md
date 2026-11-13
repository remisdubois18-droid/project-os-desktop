# FIN-D-FORMATS — Finir les formats et la divergence documentaire (UC-28, UC-23, UC-06)

- **Branche** : `claude/fin-d-formats` (depuis la tête `43fbdd8e`, D-214).
- **UC** : UC-28 (divergence documentaire), UC-23 (modèles documentaires, cases « partielles » de `docs/formats/MATRICE.md`), UC-06 (`.mpp` : vérification d’écran seulement).
- **Décisions** : D-214 (lot lancé) ; R-02 et R-20 (matrice) ; D-57 (ONE sous Windows) ; décision 11A (confinement Linux ONE et ODB) ; consigne historique : `.mpp` binaire non pris en charge.
- **Statut** : étapes 1 à 3 faites et poussées ; résultats complets ci-dessous (vitest complet, e2e complet) ; 1 e2e rouge attendu tant que la Demande 3 n’est pas appliquée.

## Cartographie de départ ([V] lu et exécuté à `43fbdd8e`)

**Divergence (UC-28)**
- [V] Moteur unique : `DocumentsService.divergenceReport` / `compare` (`src/backend/modules/documents/service.ts` ~3604-3740) ; adaptateurs `src/backend/modules/documents/{docx,odt,xlsx,pptx}.ts` ; drapeau `readsBack` de `DocumentFormatAdapter` (`adapters.ts`). `readsBack` est vrai pour DOCX, ODT/ODS (signets `pos:`), XLSX (noms définis `_pos.`), RTF, FODx, DOCM/XLSM ; **faux pour PPTX, PPTM et ODP** (`pptx.ts:138`, `documents.ts:129-135`).
- [V] Écran : `src/renderer/features/documents/DocumentView.tsx` (`DivergencesPanel`) affiche `report.unavailable` en texte atténué (`<p className="muted">`, sans rôle) ou le tableau des écarts.
- [V] Preuves existantes : e2e `tests/e2e/documents.spec.ts` (DOCX seulement : écart, report tracé, relance) ; intégration `tests/integration/b2-emplacements-accents-formats.test.ts` (ODT, ODS, XLSX, RTF : écart relu ; PPTX et ODP : message « non prise en charge ») ; `tests/integration/formats-presentations.test.ts`.
- [V] Limite d’ODP constatée par l’essai existant `formats-libreoffice.test.ts` : LibreOffice Impress 24.2 refuse d’ouvrir une présentation dont un paragraphe porte un signet. [H, non essayé] PPTX : DrawingML n’offre aucun marqueur en ligne vérifié comme conservé par PowerPoint ou Impress.
- [V] Conséquence actuelle pour les présentations : le message « La relecture des valeurs d’un document .pptx n’est pas prise en charge : comparez… » existe mais **aucun e2e ne le montre à l’écran**, et il n’explique ni pourquoi ni quoi faire.

**Formats (UC-23)** — cases « partielles » de la matrice générée (`src/core/formats/**`) :
| Case | Où déclarée | Ce qui la rend partielle | Preuve exigée par `formats-matrix` |
|---|---|---|---|
| `.xlsb` exporter | `core/formats/conversions.ts:78` | sous-ensemble volontaire : petits XLSX sans formules (SheetJS CE) | `formats:xlsb:export` |
| `.one` importer, prévisualiser | `core/formats/pieces.ts:32,36` | Linux x64 seulement ; Windows non qualifié (D-57) ; ONEPKG non pris en charge | `formats:one:import`, `formats:one:preview` |
| `.odb` importer | `core/imports/formats.ts:51` | profil Debian 13 amd64 / LibreOffice Base 25.2 / Bubblewrap 0.12.0 seulement | `formats:odb:import` |
| `.mpx`/XML de projet : importer, prévisualiser, exporter | `core/imports/formats-extra.ts`, `core/formats/pieces.ts:70-72` | `.mpp` binaire non pris en charge (décision) | `formats:mpp:*` |
- [V exécuté] `npx vitest run tests/unit/formats-matrix.test.ts` à `43fbdd8e` : 1 échec (`chaque case « couverte » est prouvée`), 3 marques sans preuve : `formats:one:import`, `formats:one:preview` (composant ONE non préparé dans ce conteneur : `COMPONENT_MISSING`), `formats:odb:import` (essais ignorés : `PROJECT_OS_ODB_TEST_RUNTIME` absent).
- [V exécuté] Le conteneur est Ubuntu 24.04, LibreOffice 24.2.7, Bubblewrap 0.9.0 (installé par `apt` ici), Python 3.13, JDK présent. `src/backend/modules/imports/odb.ts:230` **refuse** tout hôte qui n’est pas Debian 13 (« qualifié uniquement pour Debian 13 amd64 »).
- [V exécuté] Le lecteur ONE se prépare ici comme `docs/formats/COMPOSANTS_FACULTATIFS.md` le décrit (Rust 1.90.0 via rustup, `node scripts/one/build.mjs` → `build/one/linux-x64`, 148 fichiers, cible qualifiée). `build/` n’est pas versionné : la préparation est une étape de poste, pas du code.

**UC-06** — [V] `.mpp` : `core/imports/formats-extra.ts`, `core/formats/pieces.ts` déclarent « MPP binaire non pris en charge » ; à vérifier à l’écran (étape 4).

**Branches non intégrées (P-8)** [V exécuté `git fetch --all --prune`, 427 branches distantes] : `origin/claude/chantier-l-formats` et `origin/devin/sec-formats` : rien de plus que l’assemblage sur `pptx.ts` (même commentaire à la même ligne) ; `origin/claude/fin-a-collaboration`, `fin-b1-verif-projet` : seulement leur fiche. Aucune branche ne porte une divergence de présentation ou un e2e ODF/classeur.

## Ce qui manque, UC par UC

- **UC-28** : (1) aucun e2e de divergence pour ODT, XLSX, ODS ; (2) présentations : divergence « non prise en charge » jamais montrée ni expliquée à l’écran.
- **UC-23** : chaque case partielle doit être dite précisément (pourquoi non « couverte ») ; la preuve de ONE manque dans ce conteneur faute de composant préparé ; la preuve ODB ne peut pas être produite sur Ubuntu.
- **UC-06** : aucun essai ne montre à l’écran que `.mpp` n’est pas pris en charge.

## Choix (propositions réversibles, dites telles)

1. **Présentations — limite technique écrite et montrée, pas de pseudo-relecture** [P]. Une relecture sans repère (comparaison de texte par position) inventerait des écarts : refusée. Le rapport garde `unavailable` mais le message dit la raison (aucun repère ne survit à l’édition d’une présentation) et la conduite (comparer dans l’éditeur, ou régénérer), s’affiche avec le rôle `status`, et un e2e le montre pour `.pptx` et `.odp`. **Écart signalé** : les écarts « donnée de référence modifiée » d’une présentation seraient calculables sans lire le fichier, mais leur type dit « le document n’a pas changé », ce qu’on ne sait pas : il faudrait un type de contrat neuf (`src/core/contracts/api/documents.ts`, hors attribution) → **Demande 1**.
2. **Preuves de ONE** : le composant est préparé dans le conteneur (commande ci-dessus), pas simulé ; `formats:one:*` passent ou échouent pour leur vraie raison.
3. **Preuve de ODB** [P] : l’exception du test de la matrice (`LINUX_X64_ONLY`) est étendue **à ce que le produit refuse lui-même** (hôte autre que Debian 13), pour la seule marque `formats:odb:import`. Elle reste exigée sur Debian 13. Un témoin unitaire du prédicat (hôte Debian 13 : exigée ; Ubuntu : écartée et signalée) est ajouté ; mutation notée. Ce n’est pas un affaiblissement si le propriétaire confirme (Demande 2) ; sinon, retour arrière d’un hunk.
4. **Cases partielles** : aucune n’est « couvertes » par décision (sous-ensemble volontaire, `.mpp` refusé, Windows non qualifié, profil Debian 13) ; la matrice dit pour chacune, en une phrase, pourquoi (`detail`/`partial` du module), sans règle métier.

## Critères vérifiables

1. e2e `fin-d-divergence-formats.spec.ts` : pour `.odt`, `.xlsx`, `.ods` : import du modèle, correspondances, publication, génération, modification hors application, retour : version 2 et écart affiché avec sa provenance, report confirmé, relance conservée. Vert au passage complet.
2. Même fichier, `.pptx` et `.odp` : après génération puis modification hors application, l’écran dit en `role="status"` que les valeurs ne sont pas relues, pourquoi et quoi faire ; aucune ligne d’écart inventée ; le report est impossible (aucun bouton).
3. `formats-matrix` : plus aucune marque sans preuve sur le poste, sauf `formats:odb:import` écartée et signalée à part (hôte non Debian 13) ; rouge si la marque ou son essai disparaît.
4. UC-06 : e2e : l’import d’un `.mpp` affiche « non pris en charge » avec la conduite (enregistrer en XML de projet).
5. `npm run typecheck` 0 ; `lint:boundaries`, `lint:overlaps` propres ; vitest et e2e complets : résultats exacts ci-dessous.

## Fichiers attribués (D-214)

`src/backend/modules/documents/**`, `src/core/documents/**`, `src/**/formats/**` (`src/core/formats/**`), `docs/formats/MATRICE.md` (générée), `src/renderer/features/documents/**`, essais neufs `tests/**/fin-d-*`, essais de formats existants (témoin exact, jamais affaibli). Aucune migration prévue.

## Jamais

- Réintroduire `Expression_Besoin` ; prendre en charge `.mpp` binaire ; inventer une règle Exempleville.
- Fabriquer des écarts de présentation par comparaison de position sans repère.
- Marquer « couvert » une case sans essai passé ; ignorer ou affaiblir un essai de preuve ; simuler un composant pour faire passer une preuve.
- Toucher `sync/**`, `recordings/**` (FIN-A), modules et écrans de projet (FIN-B1), comptes, extensions, fournisseurs, assistants, transcription (FIN-B2), grille des droits, équipe complète, connecteurs par familles.
- Dire « Word » (UC-23), OneNote sous Windows ou Access « vérifiés » : non disponibles dans ce conteneur (à essayer par le propriétaire sous Windows).

## Demandes

1. **Contrat** (`src/core/contracts/api/documents.ts`, hors attribution) : si le propriétaire veut des écarts côté données pour les présentations, un type d’écart « donnée modifiée, document non relu ». Non lancé.
2. **Propriétaire** : confirmer l’exception de preuve `formats:odb:import` pour un hôte qui n’est pas Debian 13 (choix 3).
3. **Propriétaire, sous Windows** : Word, PowerPoint, Excel réels (conservation des signets, noms `_pos.` après édition, ouverture), OneNote et Access : jamais exercés ici.

## Journal

- 2026-11-12 — étape 0 : fiche écrite sur le code lu ; `npm ci`, Bubblewrap, lecteur ONE préparés dans le conteneur ; e2e `documents.spec.ts` rejoué vert (3/3) comme base.
- 2026-11-13 — **Étape 1 (UC-28)** : e2e `tests/e2e/fin-d-divergence-formats.spec.ts`. `.odt`, `.xlsx`, `.ods` verts à l’écriture (parcours de `documents.spec.ts` rejoué : import par l’écran, correspondances, publication, génération, modification hors application, écart avec provenance, report confirmé, relance). Mutations constatées rouges puis annulées : (A) `controls = []` dans `service.ts` → les 3 rouges ; (B) `readXlsxControls` neutralisé → `.xlsx` seul rouge ; (C) `readOdfControls` neutralisé → `.odt` et `.ods` rouges. Présentations : essai rouge d’abord (aucun élément `status`, message sans raison), commité ; puis `service.ts` (message : raison + conduite) et `DocumentView.tsx` (`role="status"`) → `.pptx` et `.odp` verts ; `formats-presentations` et `b2-emplacements-accents-formats` verts (le début du message est inchangé).
- 2026-11-13 — **Étape 2 (UC-23)** : `formats-matrix` rouge constaté (`formats:one:import`, `formats:one:preview`, `formats:odb:import`). ONE : composant préparé dans le conteneur (rustup 1.90.0 + `node scripts/one/build.mjs`, puis `prepare-wasm.mjs` et `build.mjs --target wasm`) : `documents-one`, `formats-pieces`, `one-wasm-component`, `one-wasm-parity` passent (ils échouaient faute de composant, pas à cause du produit). ODB : preuve non produisible sur Ubuntu 24.04 (le produit refuse tout hôte hors Debian 13, `imports/odb.ts:230`) ; l’exception du test de la matrice vise désormais ce que le produit refuse (`tests/unit/formats-matrix.test.ts`, prédicat `isDebian13` + témoin) ; la marque reste exigée sur Debian 13. Mutations constatées rouges puis annulées : prédicat affaibli (`||`) → témoin rouge ; `build/one` retiré → `formats:one:*` manquantes, test rouge. `MATRICE.md` inchangé (déclarations non touchées : aucune case n’est passée « couverte » ni « partielle »).
- 2026-11-13 — **Étape 3 (UC-06)** : `.mpp` binaire. (a) Pièce de projet (`documents.previewFile`) : essai rouge (message générique « n’est pas lu par Project OS »), puis `service.ts` : message dit « .mpp non pris en charge » + conduite (XML de projet ou MPX) ; `tests/integration/fin-d-mpp-piece.test.ts` vert. (b) **Assistant d’import** (`tests/e2e/fin-d-mpp-non-pris-en-charge.spec.ts`) : **défaut constaté** : un `.mpp` passe l’analyse comme du texte et l’écran montre « Associez une colonne au titre… » et « Le fichier ne contient aucune ligne de données » : jamais la raison réelle. Correctif (3 lignes, `src/backend/modules/imports/service.ts`, `readSource`, hors attribution) essayé : e2e vert ; **annulé** (Demande 3). L’e2e reste rouge jusqu’à l’application de la Demande 3.

## Demande 3 — à appliquer par ORCH (fichier hors attribution)

`src/backend/modules/imports/service.ts`, méthode `readSource`, juste avant le test `.mdb`/`.accdb`/`.odb` :

```diff
+    if (ext === '.mpp') {
+      throw new PosError('UNSUPPORTED', 'Le format .mpp (Microsoft Project binaire) n’est pas pris en charge : enregistrez le planning en XML de projet ou en MPX depuis l’outil de planification, puis importez ce fichier.');
+    }
```
Preuve : `node scripts/run-e2e.mjs tests/e2e/fin-d-mpp-non-pris-en-charge.spec.ts` rouge sans, vert avec (constaté, hunk annulé).

## Cases partielles de la matrice : pourquoi aucune n’est « couverte » (UC-23)

Chaque case garde sa preuve exigée par `formats-matrix`, qui passe ; le « partiel » est une limite voulue du produit, pas un manque d’essai :
- `.xlsb` exporter : sous-ensemble volontaire (petits XLSX sans formules, SheetJS CE) ; la lever est une décision de produit.
- `.one` importer et prévisualiser : Linux x64 avec lecteur préparé ; Windows non qualifié (D-57) ; ONEPKG non pris en charge. Prouvées ici (composant préparé).
- `.odb` importer : profil Debian 13 amd64 / LibreOffice Base 25.2 / Bubblewrap 0.12.0 ; non produisible dans ce conteneur (Ubuntu 24.04, LibreOffice 24.2, Bubblewrap 0.9.0) : à prouver sur une machine Debian 13.
- `.mpx` / XML de projet (importer, prévisualiser, exporter) : `.mpp` binaire non pris en charge par décision ; prouvés.

## Ce qui n’est pas dans ce conteneur (à essayer par le propriétaire sous Windows)

Word, PowerPoint et Excel réels (conservation des signets `pos:` et des noms `_pos.` après édition, ouverture) ; OneNote sous Windows (module WebAssembly : essais de parité passés ici seulement sur Linux) ; Access (préparé ici : `build/access`, Jackcess 5.0.3). Rien de cela n’est dit « vérifié ».

## Résultats d’intégration (conteneur Ubuntu 24.04, Linux x64, ONE natif et wasm et Access préparés ; ODB non préparable)

- `npm run typecheck` : 0. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` : aucun chevauchement trouvé.
- `PROJECT_OS_REQUIRE_ACCESS=1 npx vitest run` (tête `f5c14c24` sans la fiche finale) : **1412 fichiers réussis, 3 ignorés ; 15 499 essais réussis, 1 échec attendu (`fails`), 74 ignorés, 0 échec**. `formats-matrix` vert (preuve ODB signalée « non éprouvée sur cette plate-forme », jamais comptée prouvée).
- e2e complet, en deux passages (le conteneur a redémarré au 275e essai) : 1er passage jusqu’à `rappels.spec.ts` : 267 réussis, **2 échecs** ; 2e passage (fichiers suivants + rejeu) : 298 réussis, 1 ignoré, **1 échec**. Les échecs : (1) `fin-d-mpp-non-pris-en-charge.spec.ts` : **rouge attendu**, Demande 3 ; (2) `f1b-signature-fichier.spec.ts:88` (rendu du focus au bouton d’origine, écran de partage de projet, fichiers d’un autre lot) : échoue au passage complet et au rejeu seul ; **non rejoué sur la tête de base**, donc non établi comme préexistant ; aucun lien avec les fichiers de ce lot, à confier à qui tient `sharing`.
- Preuve des écrans de divergence : `fin-d-divergence-formats.spec.ts` 5/5 vert (`.odt`, `.xlsx`, `.ods`, `.pptx`, `.odp`).

## Lignes de `docs/STATUS.md` proposées (ORCH les écrit)

- **UC-28** — « vérifié (Linux) pour DOCX, ODT, XLSX et ODS (e2e `fin-d-divergence-formats` : écart relu avec provenance, report confirmé, relance) ; présentations (`.pptx`, `.odp`) : limite technique écrite et montrée à l’écran (aucun repère fiable ; l’écran dit la raison et la conduite ; aucun écart inventé), non prise en charge ; Word, Excel, PowerPoint réels non vérifiés (Windows) ».
- **UC-23** — « formats : preuves de la matrice produites dans le conteneur avec les composants ONE préparés ; ODB non prouvable hors Debian 13 (exception de preuve alignée sur le refus du produit, à confirmer, Demande 2) ; aucune case partielle n’est devenue couverte (limites voulues, détaillées ci-dessus) ; Word, OneNote Windows, Access non vérifiés ici ».
- **UC-06** — « `.mpp` binaire non pris en charge : dit clairement pour une pièce de projet (vérifié, vitest) ; **assistant d’import : défaut constaté, correctif en Demande 3 (3 lignes), e2e rouge jusqu’à son application** ».

## Clôture (ORCH, 2026-11-13)

FIN-D intégré et clos par l'intégration g44 (D-215) ; correctifs de revue, réponses aux Demandes et limites : D-215.
