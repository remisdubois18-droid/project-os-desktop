# FMT-PPTX2 — Repères invisibles retirés à l'export et à la copie

- **Branche** : `claude/fmt-pptx2`
- **UC** : UC-28
- **État** : prévu — moment A du 2026-11-18 (D-256) ; passe à « actif » au lancement de la session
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

(aucune pour l'instant)

## Questions au propriétaire

1. **Copie `.pptx` sans repères.** Aucun export d'une copie `.pptx` n'existe aujourd'hui : pour envoyer la présentation
   elle-même, on l'ouvre dans l'éditeur du poste et on l'enregistre ailleurs (les repères partent avec, hors de portée
   de l'application). Voulez-vous un bouton « Exporter une copie sans repères (.pptx) » sur la fiche du document ? Il
   faudrait une méthode d'API nouvelle (contrat `documents.ts`, droit d'export comme `documents.exportPdf`). Sans votre
   accord, FMT-PPTX2 ne la construit pas et le guide dit la limite.

## Journal

- 2026-11-18 — fiche écrite au moment A (D-256).
