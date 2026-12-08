# Livraison doc-g — corriger dans Project OS une présentation et un classeur reçus (mandat D-288, vague 4)

- Branche `claude/mandat-doc-g`, base `d8e89efb99301f19765665242e219fcc03e574a2` (consignes de la vague 4, CH-335). Session ouverte par la
  coordination selon D-292 (une tranche = une conversation).
- Décision appliquée : **D-289 (Q1)** — pour un fichier reçu, Project OS fait des modifications ciblées. Données fictives (Claire, Marie
  Martin), fichiers fabriqués par `tests/fixtures/formats/recus-builder.ts`.
- **Statut : livré sur la branche, non intégré.** « Terminé » attend l'intégration et la vérification sur le produit assemblé par la
  coordination. PPTX et XLSX sont tous deux prouvés (la règle de sortie « PPTX seul » n'a pas eu à jouer).

## Ce que le chef de projet peut faire

Claire reçoit un PPTX et un XLSX d'un partenaire. Sur la page du document, **Modifier dans Project OS** (ou **Lire dans Project OS** sur la
ligne d'une version) ouvre la présentation ou le classeur. Un bandeau dit d'abord ce qui ne sera ni modifié ni gardé ; elle corrige le
titre d'une diapositive, une cellule de tableau et les notes, ou la valeur d'une cellule sans formule ; **Enregistrer comme version N**
crée une nouvelle version, l'original reste intact à l'octet.

## Lignes couvertes et preuves

| Ligne | Ce qui est couvert | Preuve |
|---|---|---|
| T-PPTX (L2-documents.md l. 297-312) | titre, paragraphes, cellules `a:tc`, notes (cadre « corps », par relation) ; masque, disposition, thème, graphique et son classeur, image intacts | unitaire `mandat-doc-g-pptx` ; intégration `mandat-doc-g-edition` (`formats:pptx:edit`) ; e2e |
| T-XLSX (l. 282-295) | valeurs des cellules sans formule ; formules gardées ; `fullCalcOnLoad` demandé ; perte « recalcul à l'ouverture » dite | unitaire `mandat-doc-g-xlsx` ; intégration (`formats:xlsx:edit`) ; e2e |
| S14-a (l. 360), en partie | XLSX à formules et PPTX à masque corrigés ; **DOCX annoté non listé** : commentaires et révisions restent « verrouillés avec motif » (Doc-A) | ci-dessus |
| L2bis-C1 | titre d'une diapositive et cellule de tableau d'un PPTX reçu modifiés dans Project OS | intégration, e2e étape 3 |
| L2bis-C2 | original gardé, V2 enregistrée (version `imported`, note « Modifiée dans Project OS ») | intégration (V1 à l'octet), e2e étape 4 |
| L2bis-C4 | pertes dites **avant** toute saisie (bandeau en tête, aucun champ avant « Modifier dans Project OS ») ; essai aller-retour qui compare **partie par partie** | e2e étape 2 (position mesurée), unit-web ; intégration `changedParts` |
| L2bis-C5 | données non modifiées préservées : seules les parties touchées diffèrent | intégration (pptx : 3 parties ; xlsx : classeur + 2 feuilles) ; unitaires |
| L2.3-o | les deux « écarts bloquants » de la matrice (doc-e) passent à « partiel F2 », aucun écart bloquant | intégration (`formats:matrice`), `formats-matrix`, `mandat-doc-e` ajustés ; e2e étape 6 |
| Recette « Tablettes » | modifier un tableau d'un PPTX reçu | e2e (cellule « 40 % » → « 75 % ») |

Non couvert, avec motif :
- **L2bis-C3** (projeter la V2 en séance) : hors consigne ; la projection passe par LibreOffice (Q2, non tranchée).
- **S14-b** : reste à Doc-F.
- DOCX annoté : commentaires et révisions non listés (S14-a reste partiel).
- Aucun fichier écrit par PowerPoint ou Excel réel, aucun poste Windows (Q12).

## Changements visibles (justifiés, testés)

- Page d'un document : **Modifier dans Project OS** et **Lire dans Project OS** apparaissent aussi pour une version `.pptx` ou `.xlsx`
  intacte (avant : `.docx` seulement). `mandat-doc-e.spec.ts` ajusté (recoupement : le classeur offre désormais ce bouton).
- Éditeur : bandeau « Avant de modifier dans Project OS : ce qui n'est ni modifié ni gardé ici » en tête ; présentation : diapositives
  (masquée signalée), titre, paragraphes, tableaux, notes ; paragraphe verrouillé montré « — verrouillé : motif » ; classeur : grille par
  feuille, cellule verrouillée grisée avec cadenas et infobulle, liste « N cellules verrouillées » avec chaque motif ; feuille non
  modifiable dite.
- Hors DOCX, masqués : « Comparer et fusionner », « Comparer avec la version N-1 », « Mettre à jour depuis les données », « Exporter en
  DOCX… », « Exporter en PDF… », « Ajouter un paragraphe ici ».
- Motif du refus d'un format non modifiable : « Seuls un document Word (.docx), une présentation PowerPoint (.pptx) et un classeur Excel
  (.xlsx) se modifient dans Project OS. Utilisez « Ouvrir pour modifier » pour ce fichier. » ; `.pptm`, `.xlsm`, `.docm`, `.potx`, `.xltx`,
  `.dotx`, `.ppsx` : motif propre (« Une présentation avec macros (.pptm) ne se modifie pas dans Project OS… »). `documents-natif.test.ts`
  l. 117-125 ajusté (motif seulement).
- « Formats pris en charge » : XLSX et PPTX « partiellement pris en charge » en « Modifier dans Project OS » ; « Aucun écart bloquant parmi
  les opérations indispensables. ».
- **Projets existants** : un document Word se lit et s'enregistre exactement comme avant (réponse de `readNative` identique champ par
  champ, essai dédié) ; aucun fichier existant n'est réécrit.

## Règles (une seule implémentation chacune)

- **Texte d'un paragraphe** : `drawingParagraphText` (`drawingml.ts`), réutilisé. **Ordre des diapositives et notes** : relations
  `sldIdLst` puis `notesSlide` (`relationshipsOf`, `relatedPart` de `pptx.ts`, maintenant exportées et reprises par le classeur pour ses
  objets « Tableau »). La règle « sans perte ou verrouillé » est dans `core/presentations/slide-text.ts` (nouveau, pur).
- **Cellules calculées** : seule règle, `editSheetXml` (`xlsx-sheet.ts`, lu seulement), appelé « à blanc » sur toutes les cellules de la
  grille ; sa liste `blocked` verrouille. À l'écriture, la liste `blocked` du vrai appel fait aussi refuser (`VALIDATION`, rien d'écrit).
- **Lecture des valeurs** : `readSheet` (`imports/xlsx.ts`, lu seulement), bornée par `NATIVE_LIMITS.rows`/`columns`. **Écriture** :
  `editSheetXml` puis `requestRecalcOnLoad`, sur le modèle de `connectors/files.ts` l. 373-388 (recalcul demandé si le classeur porte une
  formule). **Dates** : `dateToSerial` (`xlsx-sheet.ts`). Aucun second lecteur ni écrivain.
- **Paquet** : `packageBytes`, `encodeLike`, `checkMainType`, `readEntries` (`package.ts`, lu seulement) ; seules les parties touchées
  sont réécrites.
- **Enchaînement** : celui de Doc-A, repris tel quel (relevé `releveFirst`, `CONFLICT` sur `baseVersion` et `sourceVersion`, version
  `imported`, note, historique `version_imported`). Un seul appel `documents.saveNativeVersion` dans `NativeEditor`.

## Contrat et migration

- `src/core/contracts/api/documents.ts`, **ajout seul** : `NATIVE_LIMITS.paragraphs` (5 000) et `NATIVE_LIMITS.cells` (10 000) ;
  `NativeDocument.slides?`, `sheets?`, `losses?` ; types `NativeSlide`, `NativeSlideParagraph`, `NativeSheet`, `NativeSheetCell` ;
  `documents.saveNativeVersion` : membres facultatifs `slides?: {part, paragraph, text}[]` et `cells?: {sheet, ref, value}[]`. Aucune
  méthode ni aucun droit nouveaux.
- Ligne proposée pour `docs/CONTRACTS.md` § 8 : voir « Passages demandés à la coordination ».
- **Aucune migration** (version rangée `imported`). Le rejeu passe par `documents.recordVersion` (le fichier) : `slides` et `cells` ne sont
  jamais rejoués.
- `recovery-fields.ts:182` inchangé et confirmé : `'documents.saveNativeVersion': create('note')` — liste blanche, `slides` et `cells` ne
  sont pas versés au dossier de récupération (`recovery-fields-inventory` vert).

## Fichiers modifiés

Code : `src/core/contracts/api/documents.ts`, `src/backend/modules/documents/service.ts`, `src/backend/modules/documents/pptx.ts`,
`src/backend/modules/documents/xlsx.ts`, `src/core/presentations/slide-text.ts` (nouveau), `src/core/spreadsheets/sheet-cells.ts` (nouveau),
`src/core/formats/documents.ts`, `src/renderer/features/documents/DocumentView.tsx` (points d'entrée seulement),
`src/renderer/features/documents/NativeEditor.tsx`, `src/renderer/features/documents/SlideTextEditor.tsx` (nouveau),
`src/renderer/features/documents/SheetCellEditor.tsx` (nouveau), `src/renderer/features/documents/native-office.css` (nouveau, relance 2 ; `documents.css` est revenu identique à la base).
`src/backend/modules/documents/index.ts` : **non modifié** (le gestionnaire de `saveNativeVersion` convient tel quel).

Documentation : `docs/formats/MATRICE.md` (régénérée par `npm run formats:matrice`), `docs/conception/FORMATS.md` (§ 3 seulement : « Report
Doc-G »), `docs/guide/08-documents-modeles.md`, cette note.

Essais nouveaux : `tests/fixtures/formats/recus-builder.ts`, `tests/unit/mandat-doc-g-pptx.test.ts`, `tests/unit/mandat-doc-g-xlsx.test.ts`,
`tests/integration/mandat-doc-g-edition.test.ts`, `tests/integration/mandat-doc-g-pannes.test.ts`, `tests/unit-web/mandat-doc-g-editeurs.test.ts`,
`tests/e2e/mandat-doc-g-fichiers-recus.spec.ts`.

Essais existants ajustés (attentes rendues fausses par la tranche seulement) : `tests/unit/mandat-doc-e.test.ts` (zéro écart bloquant),
`tests/integration/mandat-doc-e.test.ts` (panne : `.pptm`, `.xlsm`, `.odt` ; commentaire d'en-tête), `tests/e2e/mandat-doc-e.spec.ts`
(badges, ligne « Aucun écart bloquant », recoupement), `tests/integration/documents-natif.test.ts` (motif du refus d'un `.txt`).

## Vérifications exécutées (Linux)

Toutes exécutées dans cette session, sur la branche.

| Commande | Résultat |
|---|---|
| Essais rouges sur la base `d8e89ef` (fichiers d'essai nouveaux seuls) | unitaires PPTX et XLSX : échec au chargement (modules absents) ; intégration `edition` + `pannes` : **10 en échec**, 2 réussis (forme DOCX, version altérée) ; e2e : pas de bouton sur un `.pptx` (constaté par `mandat-doc-e.spec.ts` sur la base) |
| `npx vitest run` des 5 fichiers `mandat-doc-g-*` (unitaires, unit-web, intégration) | **45 réussis** sur 45 (après reprise de la relecture) |
| Intégration voisine : `documents-natif`, `mandat-doc-c`, `mandat-doc-e`, `mandat-doc-h-fusion`, `formats-*`, `fmt-pptx-*`, `bao21-visa-*`, `b1-visionneuse-api`, `recovery-fields-inventory`, `mandat-doc-g-*` | **33 fichiers, 348 réussis, 2 ignorés** (composants facultatifs), avant et après la reprise |
| `tests/integration/f3b-garde-inventaire.test.ts` | 22 réussis |
| `tests/unit/` entier (avant la reprise) | **757 fichiers réussis, 2 ignorés ; 11 158 essais réussis, 53 ignorés** |
| `mandat-doc-e`, `equipe-droits-s2b-totaux`, `equipe-droits-g0-contrat`, `formats-matrix` (unitaires, après la reprise) | 46 réussis, 1 ignoré ; **sans retouche** pour les trois gardes d'équipe et la matrice |
| unit-web voisins (`mandat-doc-*`, `b1-visionneuse-*`, `bao21-visa-*`, `formats`, `a2-*`, `sm10`, `sm11`, `e-methode`) | 17 fichiers, 308 réussis |
| `npm run formats:matrice` | 17 réussis, 1 ignoré ; `MATRICE.md` régénérée (« Aucun écart bloquant. ») |
| `npm run typecheck` | sans erreur (code 0) |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. » |
| `npm run lint:overlaps` (statique) | « Verdict : aucun chevauchement trouvé » |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off` : `mandat-doc-g-fichiers-recus`, `mandat-doc-e`, `formats`, `audit-formats`, `documents-natif-pv`, `mandat-doc-h-fusion`, `b1-visionneuse`, `mandat-doc-b2-livrables`, `mandat-doc-b3-livrables` | **20 réussis, 1 ignoré** (`B1_SANS_LIBREOFFICE`, préexistant) ; après la reprise : `mandat-doc-g`, `mandat-doc-e`, `mandat-doc-b3`, `documents-natif-pv`, `mandat-doc-h-fusion` : **11 réussis** |
| python-pptx et openpyxl (présents ici) | V2 relue : titre et notes, valeurs, `=SUM(B2:B4)`, `fullCalcOnLoad` — jamais seule preuve |

Parcours e2e (geste réel) : ajout du PPTX par « Ajouter un document… », « Modifier dans Project OS », bandeau des pertes visible et placé
au-dessus des diapositives (position mesurée), aucun champ avant la saisie, titre + cellule + notes, « Enregistrer comme version 2 » ;
XLSX : D2 verrouillée avec son motif (infobulle et liste), B2 modifiée ; **panne** : version 2 arrivée pendant la saisie → refus, brouillon
gardé, « Comparer et fusionner » absent, reprise en version 3 ; « Formats pris en charge » ; fermeture et relance : V2 relue. **Accès
limité** : prouvé en intégration (espace d'équipe simulé, D-291 Q25 : lecteur → `FORBIDDEN` à l'enregistrement, compte sans le projet →
`FORBIDDEN` à la lecture), pas à l'écran.

## Reprise après relecture indépendante

Relecture par un agent en lecture seule, avec le code et la consigne, sans mes conclusions. Retenus et corrigés :
1. Partie « Tableau » mal formée d'un classeur : erreur interne → refus `VALIDATION` expliqué (profondeur et taille contrôlées aussi) ;
   essai unitaire ajouté.
2. L'ouverture d'office de l'éditeur (Doc-B3, livrable tout juste généré) s'étendait aux `.pptx`/`.xlsx` générés : remise au DOCX seul ;
   essai unit-web ajouté ; `mandat-doc-b3-livrables.spec.ts` vert.
3. `sheetProtection` sans `sheet` actif verrouillait la feuille : corrigé (défaut « faux » du schéma) ; essai ajouté.
4. Des cellules vides mises en forme au-delà des données verrouillaient la feuille (« plus de 30 colonnes ») : la largeur ne compte plus que
   les cellules qui portent une valeur ou une formule ; essai ajouté.
5. `show="false"` n'était pas reconnu comme masquée : corrigé ; essai ajouté.
7. L'essai du `.pptx` « avec macros » pouvait passer sans assertion : la sortie anticipée est retirée.
10. Pertes : un tableau croisé dynamique et les graphiques d'un classeur sont maintenant dits (non actualisés par le recalcul) ; essai ajouté.

Non retenus, avec la raison :
- 6 (la vérification `blocked` du vrai appel d'écriture n'est atteinte par aucun essai) : c'est une seconde garde de la même règle ; la
  règle elle-même est prouvée par M1 sur l'appel « à blanc ». Écrit ici comme limite.
- 8 (l'essai « réponse DOCX identique » compare les clés, pas les valeurs) : le code DOCX n'est pas modifié ; les valeurs sont couvertes par
  `documents-natif`, `mandat-doc-e`, `mandat-doc-b3` et `mandat-doc-h-fusion`, inchangés et verts.
- 9 (≈ 1 s par feuille de 2 000 × 30, toutes les feuilles relues à l'enregistrement) : mesuré par la relecture, gardé tel quel ; limite écrite.
- 11 (la case « Modifier » de la ligne `.pptx, .potx, .ppsx` paraît couvrir `.potx` et `.ppsx`) : la matrice a une ligne par format ; la
  limite de la case dit que modèles et diaporamas ne se modifient pas ici. Question pour la coordination si une ligne à part est voulue.
- Remarque hors défaut (Doc-A) : la reprise après `CONFLICT` bâtit la V3 depuis la version de départ ; les changements de la V2 n'y sont
  pas repris (la V2 reste intacte). Comportement de Doc-A, gardé.

## Mutations (une à la fois, essai rouge constaté, puis restauration vérifiée par empreinte)

| | Mutation | Essais devenus rouges |
|---|---|---|
| M1 | `blocked` ignoré (appel « à blanc » sans effet) | unitaire xlsx (2), intégration `formats:xlsx:edit` |
| M2 | toutes les parties réécrites — classeur (feuilles non touchées réémises) | unitaire xlsx, intégration `formats:xlsx:edit` |
| M2 | toutes les parties réécrites — présentation (diapositives et notes réémises) | unitaire pptx, intégration `formats:pptx:edit` |
| M3 | paragraphe à mise en forme mixte accepté | unitaire pptx (3) |
| M4 | notes prises par numéro de fichier | unitaire pptx (2), intégration `formats:pptx:edit` |
| M5 | recalcul retiré | unitaire xlsx, intégration `formats:xlsx:edit` |
| M6 | V1 réécrite au lieu d'une nouvelle version | intégration (2) et pannes (2) |
| M7 | opération déclarée sans essai (marque `formats:pptx:edit` retirée du titre) | `tests/unit/formats-matrix.test.ts` (« chaque case couverte est prouvée ») |
| M8 | bandeau des pertes absent | e2e `mandat-doc-g-fichiers-recus` (`toBeVisible`), unit-web |

Remarque M1 : l'appel direct qui vise D2 reste refusé même sous M1, par la liste `blocked` du vrai appel d'écriture (deuxième garde).

## Commits

- `5706e3be1567d5d9d8b6228dbc79883a339b71d5` — implémentation, essais, matrice, guide.
- `4627b908dd9fb216c26c85df790568a87014ae99` — brouillon de cette note.
- Commit suivant (tête de branche) : reprise de la relecture et note complétée ; hash donné dans le message de fin de session.

## Choix de la session, à confirmer

1. **Mise en forme « égale »** d'un paragraphe : `a:rPr` comparés après retrait de `dirty` et `err` seulement (consigne) ; `lang` compte :
   un paragraphe où PowerPoint a varié la langue d'un mot est verrouillé (prudent ; peut verrouiller plus que nécessaire sur un vrai
   fichier). Les `a:rPr` des sauts de ligne `a:br` sont comparés aussi.
2. **`a:br`** = saut de ligne (« \n » à l'écran, zone de texte de plusieurs lignes) ; un paragraphe vide réécrit prend la mise en forme de
   `a:endParaRPr`.
3. **Verrouillés par prudence (présentation)** : champ `a:fld`, `mc:AlternateContent`, repère FMT-PPTX, tout enfant de paragraphe autre que
   `a:pPr`, `a:r`, `a:br`, `a:endParaRPr`, passage portant une extension, cellule couverte par une fusion (`hMerge`, `vMerge`).
4. **Verrouillés par prudence (classeur)** : texte enrichi (partagé ou en ligne), cellule masquée d'une fusion, en-tête d'un objet
   « Tableau » (`headerRowCount`, 1 par défaut), booléen, erreur, **date ISO `t="d"`** et **date avec heure** (ajouts de la session) ;
   feuille protégée (`sheetProtection sheet≠0`) ou masquée (`hidden`, `veryHidden`), feuille illisible, au-delà de 2 000 lignes ou 30
   colonnes.
5. **Cellule vide** : modifiable ; une saisie qui est un nombre à la française est écrite comme nombre, sinon comme texte ; une cellule vide
   à format de date attend une date.
6. **Nombre à la française** : espaces (y compris insécables) de milliers et virgule décimale ; **le point décimal est refusé** (ambigu) ;
   affichage sans séparateur de milliers (« 1200 », « 12,5 »).
7. **Demande sans modification** pour un `.pptx` ou un `.xlsx` : refus `VALIDATION` « Aucune modification à enregistrer » (le DOCX garde
   son comportement : tout garder est permis).
8. **Variantes non modifiables** : `.pptm`, `.xlsm`, `.docm`, modèles `.potx`, `.xltx`, `.dotx`, diaporama `.ppsx` (motif propre) ; un
   `.pptx` dont la partie principale est « avec macros » est refusé par `checkMainType` (« sans macros » dans le motif).
9. **Bornes** : `NATIVE_LIMITS.paragraphs` 5 000 et `cells` 10 000 par enregistrement (valeurs réversibles).
10. Les pertes dynamiques (graphiques, SmartArt, médias, diapositives masquées, paragraphes ou feuilles verrouillés) s'ajoutent aux pertes
    communes de la consigne.

## Passages demandés à la coordination

1. `src/core/access/profiles.ts:490` — texte de `documents.saveNativeVersion` : remplacer « ajoute une version DOCX modifiée dans Project
   OS » par « ajoute une version DOCX, PPTX ou XLSX modifiée dans Project OS (DOCX : éditeur par blocs ; PPTX et XLSX : réécriture des
   seules parties touchées, D-288 Doc-G) ». Texte seulement.
2. `src/core/access/catalog.ts:453-455` — libellés, texte seulement : `readNative` « Lire un document en blocs, une présentation ou un
   classeur (édition dans Project OS) » ; `saveNativeVersion` « Enregistrer une version modifiée dans Project OS (Word, PowerPoint,
   Excel) » ; `exportNative` inchangé.
3. `docs/CONTRACTS.md` § 8, ligne proposée : « D-288 Doc-G (ajout) — `documents.readNative` rend aussi, pour un `.pptx` ou un `.xlsx`
   sans macros, `slides?` (`NativeSlide[]`) ou `sheets?` (`NativeSheet[]`) et `losses?` (`blocks` vide) ; `documents.saveNativeVersion`
   accepte `slides?: {part, paragraph, text}[]` ou `cells?: {sheet, ref, value}[]` (bornes `NATIVE_LIMITS.paragraphs`, `cells`) ; une
   seule forme par format, sinon `VALIDATION` ; aucune méthode, aucun droit, aucune migration nouveaux. »
4. `docs/conception/FORMATS.md` § 2, l. 56 (hors du § 3 attribué) : « Au 2026-12-07 : deux écarts bloquants… (tranche à venir) » devient
   « Au 2026-12-07, après la tranche Doc-G : aucun écart bloquant (modifier un classeur Excel et une présentation PowerPoint : partiel F2). »
5. **Croisements avec la branche non intégrée `claude/chantier-sd-documents`** (non fusionnée ici) : elle touche aussi
   `src/core/contracts/api/documents.ts` (blocs autour de `DocumentVersion`, `DocumentSummary` et des types d'en-tête ; mon ajout est
   autour de `NativeDocument` et du schéma de `saveNativeVersion`), `src/renderer/features/documents/DocumentView.tsx` (imports d'en-tête,
   corps de `DocumentView` et actions de la ligne de version : mes deux points d'entrée `NATIVE_EDITABLE` sont sur `nativeAllowed` et le
   bouton « Lire dans Project OS »), `src/backend/modules/documents/service.ts` et `xlsx.ts` (mes ajouts sont en fin de `xlsx.ts` et dans
   `readNative`/`saveNativeVersion`/`nativeText`). À reprendre à la main à l'intégration de SD.
6. Matrice : la tranche T-E d'ODB-FINALISATION régénérera `MATRICE.md` après celle-ci.

## Phrases du guide pour la coordination

Aucune : seul le guide 08 était concerné, et il est attribué à cette tranche.

## Questions pour le propriétaire (choix prudent retenu en attendant)

1. Une langue différente sur un mot (`lang`) suffit-elle à verrouiller un paragraphe d'une présentation reçue ? — **Choix retenu : oui**
   (sans perte ou verrouillé) ; à revoir sur un vrai fichier PowerPoint.
2. Un point décimal (« 12.5 ») doit-il être accepté dans une cellule ? — **Choix retenu : non**, refus expliqué (écrire « 12,5 »).
3. Faut-il pouvoir ajouter des lignes ou des formules dans un classeur reçu ? — **Choix retenu : non** (valeurs seulement, D-289 Q1).

## Limites

- **Q12** : aucun fichier écrit par PowerPoint ou Excel réel, aucun poste Windows ; fichiers fabriqués seulement, relus par l'application
  et, sous Linux, par python-pptx et openpyxl (jamais seule preuve).
- **Q2** : l'aperçu fidèle et la projection de la V2 passent par LibreOffice, non tranché.
- DOCX annoté : commentaires et révisions non listés ; **S14-a reste partiel**. **S14-b** reste à Doc-F.
- La disposition n'est pas recalculée ; les résultats des formules ne le sont qu'à l'ouverture dans un tableur ; les listes de validation ne
  sont pas contrôlées (pertes dites à l'écran).
- Une grille de 2 000 lignes × 30 colonnes affiche jusqu'à 60 000 champs, et sa lecture (appel « à blanc ») prend environ 1 s par feuille,
  à chaque lecture et à chaque enregistrement : utilisable mais lourde (non mesurée sur un poste Windows).
- La seconde garde `blocked` à l'écriture n'est atteinte par aucun essai (la première garde refuse avant).
- `build/access` absent de cet environnement (seul `build/one` est préparé) ; les e2e ont été lancés avec `PROJECT_OS_REQUIRE_ACCESS=1`
  comme demandé et n'en dépendent pas.

## Relance 1 (moment C, verdict « prête avec corrections »)

Consigne : `docs/chantiers/mandat-autonomie/consignes/doc-g-relance1.md` (révision `92c07a39`). Branche de la tranche gardée, aucune
fusion de la branche du mandat.

**Bloquants corrigés**
- **B1, cellule XLSX vide** (`sheet-cells.ts`, `cellValues`) : une saisie avec zéro de tête (`/^-?0\d/` : « 03100 », « 0612345678 ») reste
  du texte ; une cellule au format Texte (`numFmtId` 49 ou code `@`) est de nature texte et reçoit toujours du texte ; « 12.5 » (et
  « 1 234.5 ») est refusé avec le motif d'une cellule numérique ; « 12,5 » donne 12,5. Essais unitaires ajoutés.
- **B2, réponse DOCX de `readNative`** : figée champ par champ (`version`, `latestVersion`, `fileName`, `title`, `editable`, `refusal`,
  `blocks` complets ; `documentId` et `versionId` comparés à ceux de l'import ; ordre des clés), d'après la réponse obtenue sur la base
  `d8e89efb` dans un arbre jetable (`git worktree`), même fichier du corpus.

**Non bloquants corrigés**
1. `readNative` lit l'extension sur la ligne de version (`file_name`) : le fichier n'est plus haché deux fois.
2. Dates d'un classeur 1904 contrôlées avec `ctx.date1904` ; une date qui donnerait un numéro de série négatif est refusée. Essai ajouté.
3. Matrice : limite PPTX complétée (« un diaporama (.ppsx) ») ; pannes `.potx`, `.xltx`, `.ppsx` ajoutées ; `MATRICE.md` régénérée.
4. Motif juste pour un `.pptx`/`.xlsx` envoyé à un chemin réservé au DOCX (export PDF sans convertisseur) : « cette opération ne vaut que
   pour un document Word (.docx) ; pour une présentation ou un classeur, utilisez « Exporter en PDF… » (LibreOffice) ou « Exporter une
   copie… » ». Essai ajouté.
5. Accord : « 1 cellule verrouillée (gardée telle quelle) » ; essai unit-web.
6. Titre du bandeau : « Avant de modifier dans Project OS : ce qui ne se modifie pas ici ou n’est pas gardé » (écran et guide 08).
7. CH-12 : **passage accordé** sur `src/core/connectors/xlsx-sheet.ts` — `export` ajouté à `columnOfRef` et `parseRange`, rien d'autre.
   `sheet-cells.ts` les réutilise (copies `colOf` et `parseRange` retirées) ; `SheetCellEditor.tsx` réutilise `columnLetters` (copie
   `letters` retirée). La numérotation des lignes (`r` absent : ligne suivante) reste locale : aucune fonction exportée ne la porte
   (`imports/xlsx.ts` et `xlsx-sheet.ts` la gardent internes) — à inscrire si la coordination veut l'extraire. `tests/unit/xlsx-sheet.test.ts`
   vert sans retouche.
8. Bornes : une ligne vide mise en forme ne compte plus dans la dernière ligne (même règle que les colonnes). Essai ajouté.
9. Formats de nombre : cellules en pourcentage ou en fraction (intégrés 9, 10, 12, 13 ; codes personnalisés avec `%` ou `?/?`)
   verrouillées avec motif ; le bandeau dit « Les valeurs sont montrées sans leur format d’affichage (monnaie, séparateurs) ». Essais
   ajoutés.
10. Après la génération d'un livrable `.pptx` ou `.xlsx`, « Modifier dans Project OS » reste offert (exclusion `native?.auto` limitée au
    `.docx`). Essai unit-web.
11. Libellés : « feuille de graphique, non modifiable ici » (racine `chartsheet`) ; « Un paragraphe dépasse… », « Une cellule dépasse… »
    (schémas `slides` et `cells`).
12. Seconde garde `blocked` de l'écriture réelle : **écrite comme limite** (ci-dessous) — l'appel « à blanc » et l'écriture appliquent la
    même règle aux mêmes cellules, aucun cas ne la rend atteignable seule.

**Commandes et résultats (relance 1)**

| Commande | Résultat |
|---|---|
| `npx vitest run tests/unit/xlsx-sheet.test.ts tests/unit/mandat-doc-g-*.test.ts tests/unit-web/mandat-doc-g-editeurs.test.ts tests/unit/mandat-doc-e.test.ts tests/unit/equipe-droits-s2b-totaux.test.ts tests/unit/equipe-droits-g0-contrat.test.ts tests/unit/formats-matrix.test.ts` | 8 fichiers, **97 réussis**, 1 ignoré |
| Intégration voisine (`documents-natif`, `mandat-doc-c/e/h`, `formats-*`, `fmt-pptx-*`, `bao21-visa-*`, `b1-visionneuse-api`, `recovery-fields-inventory`, `f3b-garde-inventaire`, `mandat-doc-g-*`) | 34 fichiers, **372 réussis**, 2 ignorés |
| Intégration des connecteurs qui écrivent un classeur (`connect*`, `cf-*` citant XLSX) | 4 fichiers, 87 réussis |
| unit-web voisins (`mandat-doc-*`, `b1-visionneuse-*`, `bao21-visa-*`, `a2-*`, `sm11`) | 12 fichiers, 127 réussis |
| `npm run formats:matrice` | 17 réussis, 1 ignoré ; `MATRICE.md` : une ligne (limite PPTX) |
| `npm run typecheck` / `lint:boundaries` / `lint:overlaps` | code 0 / « conformes » / « aucun chevauchement trouvé » |
| e2e `mandat-doc-g-fichiers-recus`, `mandat-doc-e`, `mandat-doc-b3-livrables` (build puis `PROJECT_OS_REQUIRE_ACCESS=1 … --trace off`) | **6 réussis** |

**Mutations ajoutées** (une à la fois, restauration vérifiée par empreinte)

| | Mutation | Essais devenus rouges |
|---|---|---|
| MB1a | zéro de tête converti en nombre | unitaire xlsx (cellule vide) |
| MB1b | point décimal accepté dans une cellule vide | unitaire xlsx (cellule vide) |
| MB1c | format Texte ignoré | unitaire xlsx (2) |
| MB2 | une valeur d'un bloc DOCX change (texte du bloc 2 suivi d'une espace) | intégration « réponse DOCX identique » |

**Choix ajoutés, à confirmer** : zéro de tête = texte ; format Texte = texte ; pourcentage et fraction verrouillés ; date 1904 antérieure à
1904 refusée ; ligne vide mise en forme ignorée pour les bornes.

**Limites ajoutées**
- La relecture « à blanc » de toutes les feuilles à chaque enregistrement garde la transaction ouverte (environ 1 s par feuille de
  2 000 × 30).
- Seconde garde `blocked` de l'écriture réelle non atteinte par un essai (même règle que l'appel « à blanc », qui refuse avant).
- Formats de nombre autres que pourcentage et fraction (monnaie, séparateurs, scientifique) : valeur brute montrée, perte dite.

**Commit de la relance 1** : `5d768112d256356c87808eb9b227b04950ee33a7`.

## Relance 2 (vérification complète de la vague 4)

**Échec signalé par la coordination** : `tests/unit-web/ui-sombre-clair-identique.test.ts`, cas `documents.css`. La tranche avait ajouté
33 déclarations (`.native-losses ul`, `.native-slide*`, `.native-sheet*`, `.native-cell-locked*`, `.native-locked-text`) à une feuille qui
existait au commit de base `990da057` de la garde UI-SOMBRE. **C'était un vrai échec causé par cette tranche, pas un échec préexistant.**
Il n'avait pas été vu ici : mes passages unit-web étaient limités aux voisins (cet essai n'y figurait pas), et le clone peu profond ne
contenait pas `990da057`. Aucune mention d'un échec « préexistant » de cet essai n'était écrite dans la note ; la seule mention
« préexistant » restante vise l'e2e ignoré `B1_SANS_LIBREOFFICE`.

**Correction**
- `git fetch --unshallow origin`, puis `git cat-file -e 990da057^{commit}` : réussit.
- Les règles de la tranche sont déplacées, **sans changer aucune valeur**, dans la feuille nouvelle
  `src/renderer/features/documents/native-office.css` (passage accordé), importée par `SlideTextEditor.tsx`, `SheetCellEditor.tsx` et
  `NativeEditor.tsx`. Les couleurs y sont déjà des jetons existants (`var(--border)`, `var(--surface-2)`, `var(--text-2)`,
  `var(--border-strong)`), comme dans `documents.css`.
- `git diff d8e89efb9 -- src/renderer/features/documents/documents.css` : **sortie vide**.

**Commandes et résultats (historique complet)**

| Commande | Résultat |
|---|---|
| `npx vitest run tests/unit-web/` (entier) | **495 fichiers, 4 936 réussis, 0 échec** |
| `npx vitest run tests/unit-web/ui-sombre-clair-identique.test.ts` | 94 réussis |
| `npx vitest run tests/unit/mandat-doc-g-*.test.ts tests/integration/mandat-doc-g-*.test.ts` | 4 fichiers, 45 réussis |
| `npm run typecheck` / `npm run lint:boundaries` | code 0 / « Frontières d’architecture : conformes. » |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-doc-g-fichiers-recus.spec.ts tests/e2e/mandat-doc-e.spec.ts --trace off` | **2 réussis** (rendu inchangé) |

**Leçon** : rejouer `tests/unit-web/` en entier, sur un historique complet, avant de livrer une tranche qui touche une feuille de style.

**Commit de la relance 2** : la tête de la branche (hash complet donné dans le message de fin de session).

