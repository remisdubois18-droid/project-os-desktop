# FMT-PPTX2 — Repères invisibles retirés à l'export et à la copie

- **Branche** : `claude/fmt-pptx2`
- **UC** : UC-28
- **État** : actif — session lancée le 2026-11-18 (moment A, D-256) ; livré sur la branche, à intégrer par l'orchestrateur
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen
- **Mission** : Appliquer la réponse du propriétaire du 2026-11-18 (D-255, Question 1 de FMT-PPTX) : repères invisibles
  des présentations, « Les retirer » (à l'export PDF et à la copie). Une présentation `.pptx` produite par Project OS
  porte des repères invisibles autour de chaque valeur générée (caractères d'étiquette Unicode U+E007B / U+E007D +
  étiquette + sceau + U+E007F, posés par FMT-PPTX). Quand elle **sort de l'espace** — export en PDF, copie exportée,
  pièce jointe d'un envoi —, le fichier produit ne contient plus aucun repère. Le fichier de travail et les versions
  rangées dans l'espace **gardent** leurs repères : sans eux, la relecture des écarts ne marche plus. Aucune donnée ni
  version de l'espace n'est réécrite ; seul le fichier qui sort est nettoyé.

## Résultats attendus

- Chaque chemin de sortie de l'inventaire ci-dessous (Précisions, « Chemins de sortie ») produit un fichier sans repère :
  le texte extrait (texte du PDF par `pdftotext` ou `pdfjs-dist` ; texte des parties XML d'une copie) ne contient aucun
  caractère U+E007B ni U+E007D, ni aucune étiquette de repère.
- Relecture des écarts inchangée : après chaque export, la version et la copie de travail de l'espace gardent leurs
  repères (empreinte identique), et `documents.divergences` rend le même rapport qu'avant l'export.
- Présentation sans repère (modèle, `.pptx` importée, `.odp`) : chemin de sortie inchangé, octet pour octet.
- Guide ch. 8 (paragraphe « Présentations PowerPoint ») et limite `.pptx` de la matrice des formats
  (`src/core/formats/documents.ts`) à jour ; demande de régénération de `docs/formats/MATRICE.md` écrite.
- Preuves : essais unitaires et d'intégration (LibreOffice réel quand il est là), un e2e d'export PDF depuis l'écran.

## Fichiers attribués (seuls modifiables)

- `src/core/documents/pptx-outbound.ts`
- `src/backend/modules/documents/pptx-outbound.ts`
- `tests/unit/fmt-pptx2-*.test.ts`
- `tests/integration/fmt-pptx2-*.test.ts`
- `tests/e2e/fmt-pptx2-*.spec.ts`
- `tests/fixtures/documents/pptx-outbound/**`
- `docs/chantiers/FMT-PPTX2-REPERES-EXPORT.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/core/documents/pptx-divergence.ts` (FMT-PPTX, clos) : ajout d'une aide exportée seulement si elle manque
  (par exemple un test « ce texte porte-t-il un repère ? ») ; aucune ligne existante modifiée, aucune règle de pose ou
  de lecture changée.
- `docs/guide/08-documents-modeles.md` : une phrase ajoutée au paragraphe « Présentations PowerPoint » (ce qui sort sans
  repère) ; la phrase existante à remplacer est un passage borné (ci-dessous).

## Passages bornés

Zone de la session SD (« actif ») pour les quatre premiers ; passage annoncé à sa fiche par l'orchestrateur.

- `src/backend/modules/documents/conversions.ts` (SD) : dans `exportPdf` (l. 95-108), `previewPdf` (l. 111-130) et
  `derivePdf` (l. 146-185), **seul l'argument « fichier source » de `convertFile`** (l. 103, 122, 164) change : il
  devient la copie sans repère rendue par ton aide (`pptx-outbound.ts`) quand la source est une présentation OOXML qui
  porte des repères. Rien d'autre (contrôles, messages, destination, `notesOf`) n'est touché.
- `src/backend/modules/documents/office-export.ts` (SD) : l. 73 seulement, même changement de l'argument source de
  `convertFile` pour la famille « présentation » (`.ppt`, `.pot`, `.pps`). La branche XLSB n'est pas touchée.
- `src/backend/modules/documents/service.ts` (SD) : dans `exportTemplateFile` (l. 2204-2232) seulement, après la copie
  temporaire (l. 2216-2217) et avant `copyExportFile`, un appel à ton aide qui nettoie la copie temporaire d'un modèle
  de présentation. Aucune autre méthode, aucun message de `divergences` (la Demande 5 de FMT-PPTX reste à SD).
- `src/core/formats/documents.ts` : ligne `.pptx`, l. 135, la fin de la limite (« les repères suivent le texte copié
  (presse-papiers, couche de texte d'un PDF exporté) ») réécrite pour dire ce qui sort nettoyé et ce qui ne l'est pas.
  Aucune autre ligne.
- `docs/guide/08-documents-modeles.md` : l. 330-331, la phrase « Les repères suivent le texte copié (…) » remplacée.
  Aucune autre ligne existante.

## Règles de la session (communes aux chantiers de D-256)

- Lis `CLAUDE.md`, puis `docs/ARCHITECTURE_GUARDRAILS.md`, `docs/CONTRACTS.md` (§ 7 et journal § 8), et cette fiche.
- Pars de `claude/scr-integration` ; travaille et pousse **seulement** sur ta branche (ci-dessus). Commits en français,
  terminés par les deux lignes d'attribution de la session. Aucun identifiant de modèle dans le dépôt.
- **Ne modifie que les fichiers attribués.** Un fichier « partagé » ne reçoit que **tes propres ajouts** (lignes
  nouvelles, jamais une ligne existante modifiée), annoncés au journal de cette fiche ; l'orchestrateur les fusionne.
  Tout autre besoin (contrat d'un autre, fichier d'un autre chantier, `src/main/**`, `preload`, `backend-app.ts`,
  `src/backend/modules/types.ts`, `package.json` hors ligne attribuée) : écris une **demande** dans la section
  « Demandes au coordinateur » et continue le reste.
- Essais **rouges d'abord** (garde la sortie), puis verts ; prouve au moins trois mutations tuées. `npm run typecheck`,
  `npm run lint:boundaries` et les essais touchés doivent passer ; e2e seulement par
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs`. Un seul vitest à la fois.
- Aucune dépendance obligatoire à un serveur, un cloud ou une IA pour les fonctions essentielles. Toute dépendance
  nouvelle : licence évaluée et écrite avant adoption (produit sous licence propriétaire, R-09 et R-25 : pas de GPL ni
  d'AGPL dans le produit). Le produit ne lit jamais une variable d'environnement d'essai.
- Ne touche jamais `.github/` ; aucun workflow GitHub ; aucune exécution facturable.
- Tu ne prends aucune décision métier à la place du propriétaire : un choix ouvert va en « Questions au propriétaire ».
- Fin : journal de la fiche tenu (fichiers, preuves, limites, demandes), guide mis à jour s'il est attribué ; ne touche
  ni `docs/DECISIONS.md`, ni `docs/STATUS.md`, ni le registre (l'orchestrateur les tient à l'intégration).

## Précisions du moment A pour FMT-PPTX2

Lu au moment A sur `integ-g51` (`9a6adba9`) : `docs/chantiers/FMT-PPTX-ECARTS.md` (clos, D-255), le code des exports
et des envois, et les branches non intégrées (aucune méthode « exporter une copie » trouvée, `git log --all -S`).

### Chemins de sortie (inventaire du moment A, à revérifier en début de session)

| Chemin | Code | Concerné | Ce que fait FMT-PPTX2 |
|---|---|---|---|
| Export en PDF (« Exporter en PDF ») | `documents.exportPdf`, `conversions.ts:95` ; écran `ExportPdfAction.tsx` | **oui** (couche de texte du PDF) | conversion depuis la copie sans repère |
| Aperçu fidèle (PDF écrit dans le dossier temporaire du système, ouvert hors de l'application, enregistrable) | `documents.previewPdf`, `conversions.ts:111` | **oui** | idem |
| Visionneuse du document et diapositives d'une réunion (texte du PDF copiable) | `documents.viewVersion` → `derivePdf` (`view.ts:125`) ; `deriveSlideDeckPdf` (`conversions.ts:192`, réunions) | **oui** (copier-coller) | idem, dans `derivePdf` seulement |
| Copie exportée vers `.ppt`, `.pot`, `.pps` | `documents.exportOfficeFile`, `office-export.ts:73` ; écran `ExportOfficeAction.tsx` | **oui** (les étiquettes passent dans le binaire) | conversion depuis la copie sans repère |
| Copie du fichier d'un modèle (avec ou sans retrait des métadonnées ; aussi par la création d'extension, `extensions/service.ts:2225`) | `documents.exportTemplateFile`, `service.ts:2204` | **oui, si** le modèle vient d'une présentation générée | copie temporaire nettoyée |
| Copie `.pptx` de la présentation telle quelle | **aucune méthode** aujourd'hui (seul « Ouvrir » donne la copie de travail à l'éditeur du poste) | sans objet | Question 1 au propriétaire |
| Courriel par la messagerie (SMTP) ou Microsoft 365 | `connectors/mail-wire.ts:591` `buildMessage` (texte seul) ; `connectors/microsoft/service.ts:783` `me/sendMail` (même message) | **non aujourd'hui** : aucune pièce jointe | aide prête pour CONN-M365-2 (« compte rendu : joindre le document », D-255) : Demande 1 |
| Fichier du projet et relais (reprise d'un projet) | `projectfile/service.ts` (inventaire seulement, aucun octet de document) | non | rien |
| Dossier des documents partagé, synchronisation entre postes, sauvegarde et export complet de l'espace | `documents/folder.ts`, `sync/**`, `backup/**` | **non : restent dans l'espace** (la relecture des écarts, sur un autre poste comme après restauration, a besoin des repères) | rien ; limite écrite au guide |
| Texte de recherche, aperçu du texte, aide à la relecture, notes de l'orateur | `pptx.ts` (`stripMarkers`, FMT-PPTX) | déjà sans repère | essai de non-régression seulement |
| L'éditeur du poste (PowerPoint, Impress) : copier-coller, « Enregistrer sous », PDF, envoi depuis l'éditeur | hors de l'application | **non maîtrisable** | limite écrite au guide |

### Points d'appui (aide unique, CH-12 : ne pas réécrire)

- Retrait : `stripMarkers` (`src/core/documents/pptx-divergence.ts:103`) et `stripPartMarkers` (`:129`, texte `a:t`) ;
  détection : `PPTX_MARKER_CHARS` (`:48`). Ne réécris pas de troisième lecture des repères.
- Paquet : `readEntries`, `parsePart`, `encodeLike`, `packageBytes`, `ooxmlXmlParts` (`src/backend/modules/documents/package.ts`) ;
  modèle de réécriture : `render` de `pptx.ts:70-92` (parties de texte, `stripPartMarkers`, `encodeLike`).
- Dossier de travail privé et retrait garanti : `runInWorkDirectory` (`src/backend/util/files.ts:496`), comme
  `exportTemplateFile`. Octets contrôlés par l'empreinte : `versionFile` (`service.ts:3920`) puis `readVerifiedBytes`
  (`view.ts:95`) si tu relis les octets.
- Écriture de la destination : rien à changer (`prepareExportTarget`, `writeExportFile`, `copyExportFile`, R-41).
- Essais : `exigerLibreOffice` (`tests/helpers/exigence-composants.mts:39`) ; texte d'un PDF : `pdfText` de
  `tests/integration/b2-emplacements-accents-libreoffice.test.ts:47` (pdftotext) ou des e2e `plan-pdf-frise.spec.ts:30`
  (pdfjs-dist) ; présentation générée réelle : parcours de `tests/integration/fmt-pptx-ecarts.test.ts`.

### Forme proposée (proposition, à confirmer par la session)

- `src/core/documents/pptx-outbound.ts` : fonctions pures — nettoyer le texte d'une partie XML (nœuds de texte **et**
  valeurs d'attributs : un repère collé dans un commentaire, un texte de remplacement `descr` ou un graphique doit aussi
  partir) ; dire si une partie porte encore un repère.
- `src/backend/modules/documents/pptx-outbound.ts` : `withOutboundSource(source, what, task)` — présentation OOXML
  (`.pptx`, `.potx`, `.ppsx`, et `.pptm`/`.potm` par prudence : une valeur repérée a pu y être collée) qui porte au moins un
  repère : copie nettoyée de **toutes** les parties XML dans un dossier de travail privé, même nom de fichier, puis
  `task(chemin)` ; sinon `task(source.path)` sans copie (chemin inchangé). Après nettoyage, **contrôle final** : une
  partie XML qui porte encore U+E007B ou U+E007D → refus « rien n'a été écrit » (jamais une sortie douteuse).
  Une fonction sœur pour un fichier temporaire déjà copié (`exportTemplateFile`) et pour des octets (pièce jointe future).

### Pièges

- **Le fichier de l'espace ne change jamais** : ni la version (empreinte contrôlée), ni la copie de travail. Un essai
  le prouve (empreintes avant et après chaque export ; rapport `divergences` identique).
- **Drapeaux emoji** : un U+E007F isolé et les étiquettes U+E0020–U+E007E suivies de U+E007F sans U+E007B/U+E007D
  devant sont des drapeaux légitimes (décision m2 de FMT-PPTX : `stripMarkers` les garde). L'essai « aucun caractère
  d'étiquette » se fait sur une présentation sans emoji ; un essai à part prouve qu'un drapeau emoji d'une valeur sort
  intact.
- Les repères sont posés dans des **runs à part** : après retrait, des runs vides restent ; sans effet visible, mais
  vérifie que LibreOffice convertit sans écart de rendu (pas de comparaison au pixel exigée).
- XML encodé autrement qu'en UTF-8, référence numérique `&#xE007B;` : passe par `parsePart`/`encodeLike`, jamais par une
  recherche d'octets.
- Une partie binaire incorporée (classeur d'un graphique, objet OLE) peut porter une valeur collée : non nettoyée ; écris-le
  en limite si tu ne le traites pas.
- `derivePdf` sert aussi aux diapositives d'une réunion (pièce jointe qui n'est pas un document) : même nettoyage,
  aucun effet sur la réunion.
- Ne change pas la réponse des API (aucun champ nouveau) : aucun contrat touché. Si un champ « repères retirés » te
  semble utile à l'écran, écris-le en demande (contrat `documents.ts`, PLAN-PDF clos : attribution par l'orchestrateur).

### Inventaires et essais d'autres chantiers

- Aucune méthode d'API nouvelle, aucune migration, aucune entrée de droit : `src/backend/modules/sync/recovery-fields.ts`,
  `tests/integration/recovery-fields-inventory.test.ts`, `tests/integration/f3b-garde-inventaire.test.ts`,
  `tests/unit/migrations-frozen.test.ts`, `tests/integration/connectors-portees.test.ts` et `src/core/access/catalog.ts`
  ne changent pas. Si la session en ajoute une, ses entrées vont dans un bloc commenté « FMT-PPTX2 » (aucun groupe
  nouveau dans `ACCESS_GROUPS`) et dans `recovery-fields.ts` (passage borné, annoncé).
- Essais qui deviendront rouges, à mettre en Demande (l'orchestrateur les adapte) : `tests/unit/formats-matrix.test.ts`
  (« MATRICE.md est identique », la limite `.pptx` change) ; à surveiller : `tests/integration/formats-pdf.test.ts`,
  `formats-office-export.test.ts`, `formats-libreoffice.test.ts`, `documents-readonly-*.test.ts` (exports PDF), et les
  essais de FMT-PPTX (`fmt-pptx-*`), qui ne doivent pas changer.

## Demandes au coordinateur

**État après la relance 1** : D1 (matrice), D4 (lignes d'import) et D5 (`LINUX_SEULEMENT` de `d228`) traitées par
l'orchestrateur ; D2 close par la décision Q3 (le dossier de récupération garde ses repères : rien à brancher) ; D3
classée sans suite (aucune présentation n'est jointe par CONN-M365-2) — l'aide `outboundBytes` a été retirée (m6).

1. **Régénérer `docs/formats/MATRICE.md`** (limite `.pptx` de `src/core/formats/documents.ts` réécrite, passage borné) :
   `UPDATE_FORMATS_CORPUS=1 npx vitest run tests/unit/formats-matrix.test.ts`, puis relancer l'essai. L'essai « MATRICE.md
   est identique » est rouge sur la branche jusque-là (attendu, annoncé par la fiche).
2. **Chemin de sortie hors de l'inventaire du moment A** : l'export du dossier de récupération
   (`src/backend/modules/sync/recovery.ts:723`, `copyExportFile(step.source, …)`, responsable K / `sync`) copie hors de
   l'espace le fichier d'un document gardé en récupération, **avec ses repères** s'il s'agit d'une présentation générée.
   Non touché (fichier d'un autre chantier). À trancher : ce fichier est le travail de la personne, destiné à être
   repris (et relu : les repères y servent) ; le nettoyer ou non relève du propriétaire. Si oui, l'aide
   `withOutboundSource` (ou `outboundBytes`) de `src/backend/modules/documents/pptx-outbound.ts` s'y branche en une ligne
   (passage borné à attribuer à la session responsable de `sync`).
3. **CONN-M365-2** (« compte rendu : joindre le document », D-255) : une pièce jointe est une sortie ; l'aide
   `outboundBytes(fileName, bytes, what)` de `src/backend/modules/documents/pptx-outbound.ts` rend les octets sans repère
   (essayée, `tests/integration/fmt-pptx2-sortie.test.ts`). À brancher par la session responsable de l'envoi
   (`connectors/mail-wire.ts`, `connectors/microsoft/service.ts`) ; aucune frontière nouvelle (module documents → port à
   ouvrir par l'orchestrateur si le connecteur ne peut pas l'importer, `lint:boundaries`).
4. **Ajouts annoncés hors des fichiers attribués** (passages bornés, à fusionner) : une ligne `import { withOutboundSource }`
   ajoutée en tête de `conversions.ts` et de `office-export.ts`, une ligne `import { stripOutboundCopy }` en tête de
   `service.ts` (nécessaires à l'appel ; aucune autre ligne d'en-tête touchée).
5. **Classer le nouvel essai LibreOffice « Linux seulement »** : `tests/unit/d228-exigence-composants.test.ts` (non
   attribué) tient la liste fermée `LINUX_SEULEMENT` ; `tests/integration/fmt-pptx2-sortie.test.ts` y manque (2 échecs :
   « liste fermée LINUX_SEULEMENT » et « fichiers à garde LibreOffice = … exactement »). Entrée proposée :
   `'tests/integration/fmt-pptx2-sortie.test.ts': 'FMT-PPTX2 (D-256) : en-tête « Linux seulement » ; texte du PDF lu par pdftotext (poppler-utils), que la recette Windows n’installe pas'`.
   L'en-tête de l'essai porte déjà le motif exigé.

## Questions au propriétaire

**Réponses (2026-11-18, D-256)** — Q1, propriétaire, mot pour mot : « Pas maintenant » : rien à construire, la limite reste
écrite au guide. Q2 et Q3, **décisions de l'orchestrateur** (choix prudents) : (Q2) une présentation **sans repère** sort
exactement comme avant, octet pour octet, **quelle que soit sa taille et son encodage** ; une présentation qui porte des
repères mais qu'on ne peut pas nettoyer (trop grosse, partie illisible) est **refusée** avec un message clair qui dit
l'export concerné ; (Q3) le dossier de récupération **garde ses repères** (il est destiné à être repris), et le guide le
dit. Appliquées à la relance 1 (journal).

1. **Copie `.pptx` sans repères.** Aucun export d'une copie `.pptx` n'existe aujourd'hui : pour envoyer la présentation
   elle-même, on l'ouvre dans l'éditeur du poste et on l'enregistre ailleurs (les repères partent avec, hors de portée
   de l'application). Voulez-vous un bouton « Exporter une copie sans repères (.pptx) » sur la fiche du document ? Il
   faudrait une méthode d'API nouvelle (contrat `documents.ts`, droit d'export comme `documents.exportPdf`). Sans votre
   accord, FMT-PPTX2 ne la construit pas et le guide dit la limite.
2. **Présentation illisible ou trop grosse à l'export.** Pour ne jamais laisser sortir un repère, une présentation OOXML
   que l'application ne sait pas lire (paquet abîmé, partie dans un encodage inconnu) ou qui dépasse la capacité de
   lecture (50 Mo) n'est plus exportée en PDF ni en `.ppt` : « rien n'a été écrit », ouvrez-la dans l'éditeur du poste.
   Avant FMT-PPTX2, LibreOffice la convertissait peut-être. Choix fait par prudence (règle de la fiche : jamais une sortie
   douteuse) ; voulez-vous plutôt laisser sortir ces fichiers tels quels, avec un avertissement ?
3. **Dossier de récupération** : voir la Demande 2 — un document gardé en récupération et exporté doit-il sortir sans
   repères (comme les autres sorties) ou avec (pour être repris et relu) ?

## Journal

- 2026-11-18 — fiche écrite au moment A (D-256).
- 2026-11-18 — session FMT-PPTX2. **UC couvert** : UC-28 (repères des présentations retirés de ce qui sort de l'espace).
  - **Contrôle des chevauchements** : `node scripts/controle/check-overlaps.mjs --statique --chantier FMT-PPTX2` au début
    et à la fin : « aucun chevauchement trouvé » (une information : CH-125, `pptx-outbound.ts` sous `documents/**` de SD,
    attribution double connue).
  - **Inventaire revérifié** (`grep` de `convertFile(`, `writeExportFile(`, `copyExportFile(` dans `src/`) : conforme au
    moment A, plus deux chemins : création d'extension (`extensions/service.ts:2225` → `exportTemplateFile`, donc couverte)
    et export du dossier de récupération (`sync/recovery.ts:723`, non couvert : Demande 2, Question 3).
  - **Fichiers créés (attribués)** : `src/core/documents/pptx-outbound.ts` (pur : `stripOutboundMarkers` — textes,
    attributs, commentaires, CDATA, via `stripMarkers` de FMT-PPTX ; `rawXmlHasMarker` — caractère littéral ou référence
    numérique ; `isOutboundPresentation`) ; `src/backend/modules/documents/pptx-outbound.ts` (`withOutboundSource`,
    `stripOutboundCopy`, `outboundBytes` ; copie nettoyée dans un dossier de travail privé `runInWorkDirectory`, contrôle
    final sur le fichier écrit, refus `UNSUPPORTED` « rien n'a été écrit », `details.markers = 'not_removed'`) ;
    `tests/unit/fmt-pptx2-outbound.test.ts` ; `tests/integration/fmt-pptx2-sortie.test.ts` ;
    `tests/e2e/fmt-pptx2-export-pdf.spec.ts`. Aucun ajout à `pptx-divergence.ts` (aides existantes suffisantes).
  - **Passages bornés appliqués** : `conversions.ts` (`exportPdf`, `previewPdf`, `derivePdf` : l'appel `convertFile`
    reçoit la copie sans repère via `withOutboundSource`) ; `office-export.ts` (même changement, l. 73-74, branche XLSB
    intacte) ; `service.ts` (`exportTemplateFile` : `stripOutboundCopy(temp, t.format, …)` après la copie temporaire) ;
    `src/core/formats/documents.ts` (fin de la limite `.pptx`) ; `docs/guide/08-documents-modeles.md` (phrase « Les repères
    suivent le texte copié (…) » remplacée par ce qui sort nettoyé et ce qui ne l'est pas). Imports : Demande 4.
  - **Aucun contrat, aucune méthode d'API, aucune migration, aucun droit** : réponses des API inchangées.
  - **Essais rouges d'abord** (sortie gardée) : avant branchement, `fmt-pptx2-sortie.test.ts` → 5 échecs / 10 (texte du
    PDF exporté et des `.ppt`/`.pot`/`.pps` portant les étiquettes U+E007B…U+E007F autour de « A-1 », « Recenser les
    besoins » ; copie du fichier d'un modèle avec repères). Après : 10/10.
  - **Mutations tuées** (5 ; « 6 » écrit par erreur, corrigé à la relance 1, m7) : M1 export PDF non branché → intégration 1 échec et **e2e rouge** (PDF exporté depuis l'écran
    avec étiquettes) ; M2 attributs non nettoyés → unitaire 1 + intégration 1 échecs ; M3 références numériques ignorées
    → unitaire 1 + intégration 1 ; M4 copie de modèle non nettoyée → intégration 1 ; M5 copie non faite (source rendue)
    → intégration 8 échecs.
  - **Vérifications exécutées** : `npm run typecheck` (vert) ; `npm run lint:boundaries` (« conformes ») ;
    `npx vitest run tests/unit/fmt-pptx2-outbound.test.ts` (6/6) ; `npx vitest run tests/integration/fmt-pptx2-sortie.test.ts`
    (10/10, LibreOffice 24.2 réel et `pdftotext` présents ici, rien d'ignoré) ; essais voisins (29 fichiers citant
    `exportPdf`, `previewPdf`, `viewVersion`, `derivePdf`, `exportOfficeFile`, `exportTemplateFile`) : 412 réussis,
    2 ignorés (préexistants) ; `fmt-pptx-ecarts`, `fmt-pptx-libreoffice`, `formats-pdf`, `formats-office-export`,
    `formats-libreoffice` : verts, inchangés ; `node scripts/build.mjs` puis
    `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/fmt-pptx2-export-pdf.spec.ts` : 1 réussi (LibreOffice
    réel, export depuis le bouton « Exporter en PDF… », texte du PDF sans étiquette, empreinte de la version identique).
  - **Essais rouges connus** : `tests/unit/formats-matrix.test.ts` « MATRICE.md est identique » (attendu : Demande 1) ;
    « chaque case couverte est prouvée » rouge **aussi sur la base** `claude/scr-integration` (OneNote WebAssembly et ODB
    absents de ce poste ; constaté par `git stash`), sans lien avec ce chantier.
  - **Suite complète** `npx vitest run` (1627 s) : 17 825 réussis, 22 échoués, 202 ignorés, 2 échecs attendus. Échecs dus à
    ce chantier : `formats-matrix` « MATRICE.md est identique » (Demande 1) et `d228-exigence-composants` (2, Demande 5).
    Échecs sans lien, tous liés au composant OneNote WebAssembly absent de ce poste : `one-wasm-component` (10),
    `one-wasm-parity` (2), `documents-one` (4), `formats-pieces` (unitaire 1, intégration 1), `formats-matrix` « chaque case
    couverte » (1, rouge aussi sur la base, vérifié). Pour les autres échecs OneNote, je n'ai pas relancé la base.
  - **Limites** : parties binaires incorporées (classeur d'un graphique, objet OLE) non nettoyées ; présentation illisible
    ou au-delà de 50 Mo refusée à la sortie (Question 2) ; diapositive 1 de l'échantillon `note.pptx` non dessinée par
    LibreOffice (espaces réservés sans disposition) : la preuve PDF porte sur le tableau de la diapositive 2, la
    diapositive 1 est prouvée au niveau du paquet ; rendu après retrait (runs vides restants) non comparé au pixel ;
    contrôle sous Linux seulement ; aucune copie `.pptx` sans repère (Question 1) ; sorties depuis l'éditeur du poste non
    maîtrisables (écrit au guide).
- 2026-11-19 — **Relance 1** (relecture adverse « à corriger » ; réponses Q1-Q3 ci-dessus). Partie de `claude/fmt-pptx2`.
  - **Contrôle des chevauchements** : `node scripts/controle/check-overlaps.mjs --statique --chantier FMT-PPTX2` au début
    et à la fin : « Verdict : aucun chevauchement trouvé » (information CH-125 inchangée).
  - **I1 (recul, décision Q2)** — fait. `src/backend/modules/documents/pptx-outbound.ts` : détection `markedParts`
    (l. 81) **sans plafond de taille du fichier** : ouverture de l'archive par `ZipReader` et lecture des **seules parties
    XML** (types de contenu, sinon noms `.xml` et relations), une à une, jamais les médias ; total XML décompressé borné à
    `PACKAGE_EXPANDED_MAX_BYTES` (garde contre une archive piégée, médias non comptés). Une partie d'encodage inconnu est
    examinée sur ses octets (`rawBytesMayHaveMarker`, l. 61 : caractères de repère en UTF-8 et UTF-16 aux deux ordres,
    références numériques en ASCII). Sans repère → `task(source.path)` sans copie (`withOutboundSource`, l. 169 ;
    `stripOutboundCopy`, l. 190 : fichier non touché). Avec repère : lecture complète (`entriesOf`, l. 135) ; capacité de
    l'outil dépassée → refus rattaché à l'export (`refusal(what, …)`, l. 140, préfixe « Export PDF : » etc., plus de
    message brut) ; partie illisible qui peut porter un repère → refus (`cleanedEntries`, l. 114). Une partie illisible
    **sans** repère n'empêche plus la sortie. Choix gardé : un paquet que `ZipReader` ne sait pas ouvrir reste refusé (on ne
    peut pas dire qu'il est sans repère) — **point ouvert** si le propriétaire préfère le laisser passer.
    Essais (`tests/integration/fmt-pptx2-sortie.test.ts`) : l. 218 (> 50 Mo sans repère : chemin d'origine, copie de modèle
    non touchée), l. 227 (> 50 Mo avec repères : refus « Export PDF : … » et « Export PowerPoint 97-2003 : … »,
    `markers: 'not_removed'`), l. 241 (partie ISO-8859-1 sans repère : chemin d'origine ; avec `&#xE007B;` : refus nommant
    la partie), l. 315 **par l'API avec LibreOffice réel** (`documents.importVersion` puis `documents.exportPdf` d'une
    version de 51 Mo sans repère et d'une version à partie ISO-8859-1 : PDF écrit ; version de 51 Mo avec repères : refus
    « Export PDF : … » et `documents.exportOfficeFile` `.ppt` refusé, aucun fichier écrit).
  - **I2** — fait. `tests/integration/fmt-pptx2-controle-final.test.ts` (nouveau) : `stripOutboundMarkers` simulé
    défaillant (`vi.mock`) ; `withOutboundSource` et `stripOutboundCopy` refusés avec `markers: 'not_removed'`, tâche jamais
    appelée, aucun dossier `project-os-sortie-*` laissé. Le contrôle final (`checkOutbound`, l. 146) relit la copie par la
    même détection que l'entrée (`markedParts`).
  - **m1** — fait, retrait (pas seulement la limite). `src/core/documents/pptx-outbound.ts` : `ORPHAN_TAIL_RE` (l. 47) —
    suite d'étiquettes qui contient `#` encodé (U+E0023) suivi du sceau hexadécimal encodé (8 à 32) et U+E007F, jamais
    un drapeau ; détectée par `rawXmlHasMarker` (l. 57) et retirée par `stripOutboundText` (l. 62) dans les textes,
    attributs et commentaires. Essai : `tests/unit/fmt-pptx2-outbound.test.ts:64`. **Limite écrite** (commentaire l. 40-46) :
    une coupure **dans** le sceau laisse des chiffres hexadécimaux encodés et U+E007F, indiscernables d'une fin de
    drapeau : gardés. Une référence numérique du reste (`&#xE0023;` écrit par un éditeur) n'est pas reconnue dans une
    partie lisible.
  - **m2** — fait. `cleanRaw` (`src/core/documents/pptx-outbound.ts:68-77`) : dans un attribut nettoyé, `\n`, `\r`, `\t`
    réécrits `&#10;`, `&#13;`, `&#9;`. Essai : `tests/unit/fmt-pptx2-outbound.test.ts:77`.
  - **m3** — fait. `tests/integration/fmt-pptx2-sortie.test.ts:288` (aperçu fidèle) et `:300` (`derivePdf`) :
    `toContain('A-1 Recenser les besoins')` (l'export et la visionneuse l'avaient déjà, l. 282 et 294).
  - **m4** — fait. `tests/e2e/fmt-pptx2-export-pdf.spec.ts` : `hasSoffice()` (l. 25, un seul `return`) puis
    `annoterLibreOffice(exigerLibreOffice(…))`, `test.skip` dans le parcours (l. 74) comme `meetings-slides.spec.ts` ;
    texte du PDF lu par `pdfjs-dist` (l. 42, dépendance du produit, comme `plan-pdf-frise.spec.ts`) au lieu de `pdftotext` :
    plus aucun outil du poste qui ferait s'ignorer le parcours sans bruit, et plus de restriction à Linux.
  - **m6** — fait. `outboundBytes` retiré (aucun appelant ; D3 classée sans suite) avec ses deux usages d'essai ;
    `rawBytesMayHaveMarker` non exporté.
  - **m7** — fait : « Mutations tuées (6) » corrigé en 5 dans le journal de la session.
  - **Guide** (`docs/guide/08-documents-modeles.md`, dans le passage déjà remplacé, l. 331-337) : présentation sans repère
    sortie telle quelle quelle que soit sa taille ; refus nommant l'export pour une présentation à repères non nettoyable ;
    dossier de récupération : repères gardés (Q3). Aucune autre ligne. Matrice (`src/core/formats/documents.ts`) inchangée.
  - **Non faits (orchestrateur)** : `docs/formats/MATRICE.md`, `d228-exigence-composants` (à noter : l'e2e ne dépend plus
    de `pdftotext` ; l'essai d'intégration `fmt-pptx2-sortie` si), commentaire périmé de `pptx-divergence.ts:29`, registre,
    STATUS.
  - **Rouges d'abord** (sorties gardées) : `npx vitest run tests/unit/fmt-pptx2-outbound.test.ts` → « Tests 2 failed | 6
    passed (8) » (m1 : `expected false to be true` ; m2 : `descr="Ligne 1\nX\r\nLigne\t…`) ;
    `npx vitest run tests/integration/fmt-pptx2-sortie.test.ts` → « Tests 4 failed | 10 passed (14) » (« PosError : Le
    fichier dépasse la taille maximale de 50 Mo. » ×3, « Export PDF : … partie ppt/legacy/ancien.xml illisible : encodage
    déclaré « ISO-8859-1 » … »). I2 : l'essai passe sur le code (le contrôle existait mais n'était jamais mis en échec) ;
    sa valeur est prouvée par mutation (ci-dessous).
  - **Mutations tuées** (4) : M6 `checkOutbound` désactivé dans `writeCleaned` → `fmt-pptx2-controle-final` « Tests 2
    failed (2) » ; M7 restes de repères coupés non retirés → unitaire « 1 failed | 7 passed (8) » ; M8 retours à la ligne
    d'attribut non gardés → unitaire « 1 failed | 7 passed (8) » ; M9 partie illisible toujours tenue pour repérée →
    intégration (`-t "encodage inconnu"`) « 2 failed | 12 skipped (14) ». Sources restaurées après chaque mutation.
  - **Vérifications exécutées** (le conteneur a été recréé : `npm ci` d'abord) : `npm run typecheck` (sortie 0) ;
    `npm run lint:boundaries` (« Frontières d’architecture : conformes. ») ; `npx vitest run tests/unit/fmt-pptx2-outbound.test.ts`
    « Tests 8 passed (8) » ; `npx vitest run tests/integration/fmt-pptx2-controle-final.test.ts` « Tests 2 passed (2) » ;
    `npx vitest run tests/integration/fmt-pptx2-sortie.test.ts` « Tests 14 passed (14) » (LibreOffice et `pdftotext`
    présents, rien d'ignoré) ; essais voisins (32 fichiers de `tests/unit` et `tests/integration` citant `exportPdf`,
    `previewPdf`, `viewVersion`, `derivePdf`, `exportOfficeFile`, `exportTemplateFile` ou `pptx-outbound`) : « Test Files
    32 passed (32) », « Tests 436 passed | 2 skipped (438) » ; `fmt-pptx-ecarts`, `fmt-pptx-libreoffice`, `fmt-pptx-reperes` :
    « Tests 29 passed | 1 skipped (30) », même décompte sur la base sans mes changements (`git stash`) : l'essai ignoré est
    `fmt-pptx-libreoffice` (« LibreOffice Impress ou le module Python uno absent »), préexistant ;
    `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/fmt-pptx2-export-pdf.spec.ts` :
    « 1 passed » ; même parcours avec un faux `soffice` en échec en tête du PATH : avec `PROJECT_OS_REQUIRE_LIBREOFFICE=1`
    « 1 failed » (« PROJECT_OS_REQUIRE_LIBREOFFICE=1 : LibreOffice exigé par la recette mais absent… »), sans la variable
    « 1 skipped ». Suite complète non relancée à cette relance.
  - **Limites et points ouverts** : paquet impossible à ouvrir refusé (voir I1) ; coupure d'un repère dans le sceau, et
    reste d'un repère coupé écrit en références numériques, non retirés (m1) ; parties binaires incorporées non nettoyées
    (inchangé) ; contrôle LibreOffice sous Linux seulement ; intégration sur le produit assemblé à faire par l'orchestrateur.
