# Consigne de la tranche doc-g (mandat D-288, vague 4)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md`. Branche `claude/mandat-doc-g`, note
`docs/chantiers/mandat-autonomie/livraisons/doc-g.md`. Taille : L, à la limite de XL. Cadrage de la coordination en
lecture seule, sur `ae768fef0`.

## Geste du chef de projet

Claire reçoit un PPTX et un XLSX d'un partenaire. Sans quitter Project OS, elle veut :
- dans le PPTX : corriger le titre d'une diapositive, une cellule d'un tableau et les notes ;
- dans le XLSX : corriger la valeur d'une cellule sans formule.

Chaque enregistrement crée une nouvelle version, et l'original reste intact. Les pertes sont dites avant toute saisie.
Décision D-289 (Q1) : pour un fichier reçu, Project OS fait des modifications ciblées.

## Lignes couvertes

- T-PPTX et T-XLSX : `docs/chantiers/mandat-autonomie/cartographie/L2-documents.md`, l. 282-312.
- S14-a, en partie (L2-documents.md:360). Les commentaires et révisions d'un DOCX annoté restent « verrouillés avec
  motif » (Doc-A), sans liste.
- L2bis-C1, C2, C4 et C5 (`L2bis-reunions.md`, l. 329-390).
- L2.3-o : les deux « écarts bloquants » de la matrice des formats (doc-e) passent à « partiel », avec preuve.
- Recette « Tablettes » : modifier un tableau d'un PPTX reçu.

## Fichiers attribués (et seulement ceux-ci)

**Contrat et serveur**
- `src/core/contracts/api/documents.ts`
- `src/backend/modules/documents/service.ts`
- `src/backend/modules/documents/index.ts` : seulement si le gestionnaire de `saveNativeVersion` doit changer.
- `src/backend/modules/documents/pptx.ts`
- `src/backend/modules/documents/xlsx.ts`

**Noyau**
- `src/core/presentations/slide-text.ts` (nouveau)
- `src/core/spreadsheets/sheet-cells.ts` (nouveau)
- `src/core/formats/documents.ts`

**Documentation**
- `docs/formats/MATRICE.md` : régénérée par `npm run formats:matrice`, jamais écrite à la main.
- `docs/conception/FORMATS.md` : § 3 seulement, la phrase « écarts bloquants → Doc-G ».
- `docs/guide/08-documents-modeles.md`

**Écran**
- `src/renderer/features/documents/DocumentView.tsx` : points d'entrée seulement.
- `src/renderer/features/documents/NativeEditor.tsx`
- `src/renderer/features/documents/SlideTextEditor.tsx` (nouveau)
- `src/renderer/features/documents/SheetCellEditor.tsx` (nouveau)
- `src/renderer/features/documents/documents.css`

**Essais nouveaux**
- `tests/fixtures/formats/recus-builder.ts`
- `tests/unit/mandat-doc-g-pptx.test.ts`
- `tests/unit/mandat-doc-g-xlsx.test.ts`
- `tests/integration/mandat-doc-g-edition.test.ts` : porte les marques `formats:pptx:edit` et `formats:xlsx:edit`.
- `tests/integration/mandat-doc-g-pannes.test.ts`
- `tests/unit-web/mandat-doc-g-editeurs.test.ts`
- `tests/e2e/mandat-doc-g-fichiers-recus.spec.ts`

**Essais existants à ajuster** (seulement les attentes rendues fausses par la tranche)
- `tests/unit/mandat-doc-e.test.ts`, l. 85-93 et 140-143 : zéro écart bloquant.
- `tests/integration/mandat-doc-e.test.ts`, l. 225-238 : la panne ne refuse plus que `.pptm`, `.xlsm` et `.odt`. La
  concordance des l. 257-277 reste vraie telle quelle.
- `tests/e2e/mandat-doc-e.spec.ts`, l. 60-74 et 86-88, et le recoupement à partir de la l. 96.
- `tests/integration/documents-natif.test.ts`, l. 117-125 : seulement le motif du refus d'un `.txt`.

**Note** : `docs/chantiers/mandat-autonomie/livraisons/doc-g.md` (nouveau).

## Lus seulement (ne pas modifier)

**Réutilisés sans modification**
- `src/core/connectors/xlsx-sheet.ts` : TECH.xlsx-ecriture, chantier CF clos, « réutilisée en lecture seule » au
  registre. Si une extraction te paraît indispensable, écris le passage demandé.
- `src/backend/modules/connectors/files.ts`, l. 373-388 : modèle d'écriture et de recalcul, dans la zone active de
  CF-FINALISATION.
- `src/core/presentations/drawingml.ts`
- `src/core/documents/pptx-divergence.ts`
- `src/core/imports/xlsx.ts`
- `src/backend/modules/documents/package.ts`

**Passages à écrire dans ta note** (la coordination les fait à l'intégration)
- `src/core/access/profiles.ts:490` : le texte dit « version DOCX » ; il faudra dire aussi PPTX et XLSX.
- `src/core/access/catalog.ts:453-455` : libellés, texte seulement.
- `docs/CONTRACTS.md` § 8 : une ligne.

**Sans changement de ta part**
- `src/backend/modules/sync/recovery-fields.ts:182` : `slides` et `cells` ne sont pas versés au dossier de
  récupération (liste blanche). Garde ce comportement et confirme-le dans ta note.
- `ExportPdfAction.tsx` : garde le PDF sans LibreOffice pour le DOCX seul.
- Projection de la V2 par LibreOffice : Q2, non tranchée.

## Contraintes entre tranches

- **Rendu DOCX.** j2b lit `documents.readNative` sur des versions DOCX pour compter les sections « à rédiger ». La
  réponse de `readNative` pour un DOCX reste identique, champ par champ ; un essai le prouve.
- **Zone de SD.** Tous tes fichiers serveur et écran de documents, ainsi que `documents-natif.test.ts`, sont dans la
  zone du chantier SD, en pause (passage P-6 noté au registre). Fais le plus petit changement possible.
- **Branche SD non intégrée.** `claude/chantier-sd-documents` touche aussi `documents.ts` et `DocumentView.tsx`. N'y
  touche pas ; signale dans ta note les endroits où les deux changements se croiseront.
- **Matrice.** Tu régénères `MATRICE.md`. La tranche T-E d'ODB-FINALISATION la régénérera après toi (prévenue par la
  coordination).

## Consigne d'implémentation

### 1. Contrat : étendre l'API de Doc-A, sans méthode nouvelle

**`documents.readNative`** (contrat l. 1069 ; `service.ts`, l. 4121-4128)
- PPTX et XLSX sans macros (`checkMainType`, `package.ts:238`) : la réponse donne `editable: true` et `blocks: []`,
  plus les membres facultatifs `slides?` ou `sheets?`, et `losses?: string[]`.
- DOCX : réponse identique à aujourd'hui.
- `.pptm`, `.xlsm`, `.potx`, `.xltx`, fichier de plus de 16 Mio ou paquet illisible : `editable: false`, avec le motif.

**`documents.saveNativeVersion`** (l. 1081-1087 ; `service.ts`, l. 4152-4201)
- Membres facultatifs `slides?: {part, paragraph, text}[]` et `cells?: {sheet, ref, value}[]`. Leurs bornes vont dans
  `NATIVE_LIMITS` (l. 690).
- L'enchaînement de Doc-A est repris tel quel :
  1. relevé de la copie de travail `releveFirst` (`index.ts`, l. 218 et 264-271) ;
  2. refus `CONFLICT` sur `baseVersion` (l. 4167-4178) et sur `sourceVersion` (l. 4179-4184) ;
  3. paquet de la version de départ, dont seules les parties touchées sont réécrites (`encodeLike` et `packageBytes`,
     `package.ts:312` et `:353` ; modèle l. 4187) ;
  4. version rangée `imported`, avec la note « Modifiée dans Project OS » (l. 4190) ;
  5. ligne d'historique `version_imported` (l. 4194).

**Autres fonctions**
- `nativeText` (l. 4204-4213) : le fichier temporaire porte l'extension de la version. Aujourd'hui, `.docx` est écrit
  en dur.
- `nativeSource` (l. 4099-4118) et `nativeExport` (l. 4219-4233) restent réservés au DOCX.

### 2. PPTX : `slide-text.ts`, pur, appelé depuis `pptx.ts`

**Lecture**
- Ordre des diapositives : `slideOrder` (`pptx.ts`, l. 236-247). Les diapositives masquées sont comprises et
  signalées.
- Notes : lues par la relation `notesSlide` et le seul cadre « corps », comme `slideNotes` (l. 283-314). Jamais par le
  numéro de fichier.
- Texte d'un paragraphe : `drawingParagraphText` (`drawingml.ts:114`).

**Ce qui se modifie** : les paragraphes des formes (groupes compris), le texte des cellules `a:tc` (sans ajout de
ligne ni fusion) et les notes.

**Règle « sans perte ou verrouillé »** (Doc-A, choix 10)
- Un paragraphe est modifiable si :
  - tous ses passages ont des `a:rPr` égaux, hors `dirty` et `err` (choix de la session, à confirmer) ;
  - il n'a ni `a:fld`, ni `mc:AlternateContent`, ni repère FMT-PPTX (`pptx-divergence.ts:49`).
- Un paragraphe modifiable est réécrit en un seul passage, avec la mise en forme commune.
  - `a:pPr` et `a:endParaRPr` sont gardés.
  - `a:br` correspond à un saut de ligne (choix de la session, à confirmer).
- Les autres paragraphes sont verrouillés, avec leur motif.

**Jamais réécrits** : masques, dispositions, thème, graphiques et leur classeur, SmartArt, médias,
`presentation.xml`.

**Pertes dites avant l'édition**
- La disposition n'est pas recalculée : un texte plus long peut déborder de sa zone.
- Les marques de vérification orthographique sont retirées des paragraphes réécrits.
- Le texte hérité du masque n'est pas modifiable ici.
- L'aperçu fidèle n'existe qu'avec le convertisseur (Q2).

### 3. XLSX : `sheet-cells.ts`, pur, appelé depuis `xlsx.ts`

**Lecture**
- `modelOf` (`xlsx.ts`, l. 64-97), puis `readSheet` (`imports/xlsx.ts:451`), bornés par les lignes et colonnes de
  `NATIVE_LIMITS`.
- Une feuille au-delà de la borne est dite non modifiable. Elle n'est jamais tronquée en silence.

**Cellules calculées** : une seule règle, celle d'`editSheetXml` (`xlsx-sheet.ts:136` ; plages l. 178-191). On
l'appelle « à blanc » sur toutes les cellules lues, et sa liste `blocked` donne les cellules à verrouiller.

**Écriture**
- `editSheetXml`, puis `requestRecalcOnLoad` (l. 321) sur `xl/workbook.xml`, sur le modèle de `files.ts`,
  l. 373-388.
- Si `blocked` n'est pas vide : refus `VALIDATION`, et rien n'est écrit.

**Verrouillés par prudence** (choix de la session, à confirmer)
- le texte enrichi ;
- une cellule masquée d'une plage fusionnée ;
- l'en-tête d'un objet « Tableau » ;
- un booléen ou une erreur ;
- une feuille protégée ou masquée.

Une cellule numérique exige un nombre écrit à la française.

**Pertes dites**
- Les résultats des formules ne sont recalculés qu'à l'ouverture dans un tableur.
- Les listes de validation ne sont pas contrôlées.

### 4. Écran

- `DocumentView.tsx`, l. 225 et 466 : « Modifier dans Project OS » et « Lire dans Project OS » apparaissent aussi pour
  une version `.pptx` ou `.xlsx` intacte.
- `NativeEditor.tsx` garde un seul enchaînement d'enregistrement, de refus et de reprise (l. 301-302, 331-332 et 539).
  - Il aiguille vers les deux éditeurs nouveaux.
  - Il montre le bandeau des pertes en tête, avant toute saisie.
- Les gestes de Doc-H (comparer, fusionner) sont masqués hors DOCX.

### 5. Matrice

- `PPTX_EDIT` et `XLSX_EDIT` sur le modèle de `DOCX_EDIT` (`formats/documents.ts`, l. 33-39) : couvert, fidélité 2,
  preuve `tests/integration/mandat-doc-g-edition.test.ts`.
- Ils sont ajoutés par `withOperations` aux lignes XLSX (l. 157-166) et PPTX (l. 176-183).
- `FormatsPage.tsx` n'a pas à changer : il affiche déjà « Aucun écart bloquant… » (l. 106-107).
- Chaque mot du détail de la matrice a son essai (réserve R1 de doc-e).

### 6. Ordre et règle de sortie

PPTX d'abord, puis XLSX. Si le XLSX n'est pas prouvé :
- ne déclare que le PPTX ;
- le XLSX reste « écart bloquant » ;
- ta note le dit.

## Recette

### Essais rouges d'abord

- Unitaire : les modules n'existent pas.
- Intégration : `readNative` d'un `.pptx` rend `editable: false`.
- E2e : aucun bouton sur un `.pptx`.

### Unitaire

- PPTX : repérage, verrouillages, réécriture, notes par relation, cellules de tableau, `a:br`.
- XLSX : grille, cellules calculées par l'appel « à blanc », nombres, dates, texte enrichi, fusion.

### Intégration

Sur des fichiers fabriqués par `recus-builder` :
- PPTX : masque, disposition, thème, graphique avec son classeur, notes, tableau, diapositive masquée, police déclarée.
- XLSX : textes partagés, format de date, SUM, formule partagée, formule matricielle, fusion, validation, deux feuilles.

Attendus :
- la V2 est créée ;
- la V1 est identique à l'octet ;
- les parties non touchées sont identiques, une à une ;
- la police est gardée ;
- les formules et `fullCalcOnLoad` sont présents ;
- la recherche Ctrl + K trouve le nouveau texte ;
- `formats:matrice` reflète les nouvelles opérations.

Relecture par python-pptx et openpyxl s'ils sont installés (modèle : `mandat-b2-diaporama.test.ts`, l. 57-58). Ils ne
sont jamais la seule preuve d'une marque.

### E2e : le geste du chef de projet

1. Importer le PPTX reçu, puis « Modifier dans Project OS ».
2. Lire le bandeau des pertes.
3. Modifier le titre d'une diapositive, une cellule du tableau et les notes.
4. « Enregistrer comme version 2 » : V1 et V2 sont listées.
5. XLSX : modifier une valeur. La cellule à formule reste verrouillée, avec son motif. La V2 est enregistrée.
6. « Formats pris en charge » montre XLSX et PPTX « partiellement pris en charge », et « Aucun écart bloquant ».
7. Fermer puis rouvrir l'application : la V2 est retrouvée.

### Pannes

- Version concurrente pendant la saisie : refus `CONFLICT` ; le brouillon reste ; reprise en V3.
- Copie de travail modifiée hors de Project OS : elle est relevée, puis la sauvegarde est refusée.
- Écriture du fichier de version empêchée : rien n'est écrit.
- Version altérée sur le disque : refus.
- `.pptm` ou fichier de plus de 16 Mio : non modifiable, avec le motif.
- Cellule calculée ou paragraphe verrouillé envoyé par appel direct : refus `VALIDATION`, rien n'est écrit.

### Accès limité

- Un lecteur des documents lit, mais ne peut pas enregistrer (`FORBIDDEN`).
- Un compte sans le projet n'obtient rien.

### Mutations

- M1 : `blocked` ignoré.
- M2 : toutes les parties réécrites.
- M3 : paragraphe à mise en forme mixte accepté.
- M4 : notes prises par numéro de fichier.
- M5 : recalcul retiré.
- M6 : V1 réécrite au lieu d'une nouvelle version.
- M7 : opération déclarée dans la matrice sans essai.
- M8 : bandeau des pertes absent (e2e).

### Voisins à rejouer

- `documents-natif`, `mandat-doc-e`, `mandat-doc-h-fusion`, `mandat-doc-c`, `formats-*`, `fmt-pptx-*`,
  `bao21-visa`, `b1-visionneuse`.
- Ces essais doivent rester verts sans retouche :
  - `equipe-droits-s2b-totaux`
  - `equipe-droits-g0-contrat`
  - `f3b-garde-inventaire`
  - `recovery-fields-inventory`

### Limites à écrire

- Q12 : aucun fichier Office réel, aucun poste Windows.
- Q2 : aperçu et projection de la V2 par LibreOffice.
- DOCX annoté non listé : S14-a reste partiel.
- S14-b reste à Doc-F.

## Contrat et migration

- `documents.ts` : par ajout seul.
- Aucune migration (version rangée `imported`).
- Le rejeu passe par `documents.recordVersion` (le fichier). `slides` et `cells` ne sont donc jamais rejoués.
- Aucune méthode d'API nouvelle ni aucun droit nouveau. `catalog.ts`, `domains.ts`, `profiles.ts` et
  `recovery-fields.ts` ne changent pas dans ta branche.
