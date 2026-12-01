# TABLEAU-BLANC — Tableau blanc maison : formes, notes, texte, flèches, crayon et images, rangé comme un schéma

> **État de la fiche** : questions répondues (2026-11-20, D-263) ; **prête à inscrire au registre**. Étapes TB-1 et TB-2 faites et poussées
> le 2026-11-26 (journal) ; relances 1 et 2 faites. **TB-3 faite et poussée le 2026-11-27 (journal)** : le tableau blanc est branché
> dans le modèle des schémas (rangé, relu, exporté par le service ; lecture seule à l'écran) ; **TB-4 (canevas, non branché) livrée sur `claude/tableau-blanc-4` le 2026-11-27 (journal)** ; **TB-5 (éditeur, création, parcours) livrée sur `claude/tableau-blanc-5` le 2026-11-30 (journal), à intégrer et vérifier sur le produit assemblé par l'orchestrateur** ; TB-6 reste à lancer.

> **Décision du propriétaire (2026-11-19, D-256, réponse par bouton, mot pour mot)** — à la question « Tableau blanc
> (Excalidraw : licences et failles) » : « Non il faut créer son propre tableau blanc du coup tu reprends ce qui fonctionne
> et on améliore ». Glose de la coordination écrite dans D-256 (`docs/DECISIONS.md` l. 264) : « tableau blanc construit par
> nous, en reprenant des composants libres dont la licence est relue à la version exacte, sans Excalidraw tel quel ».
> Question et réponse : `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` l. 309-310.
>
> **Réponse antérieure (2026-11-18, D-255, mot pour mot)** — schémas : « si possible les 3 laisser le choix a l'utilisateur »
> (`docs/DECISIONS.md` l. 263 ; question n° 4, `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` l. 203 : « carte mentale,
> organigramme des tâches, tableau blanc, BPMN »).
>
> **Réponse du propriétaire de D-258 (2026-11-19, mot pour mot)** — carte reliée aux tâches : « il faut les deux ou alors j'ai
> pas compris la question » (`docs/DECISIONS.md` l. 266 ; reprise dans `SCHEMAS-CONSTRUCTION.md` l. 17). Elle vaut pour la
> carte d'idées ; pour le tableau blanc, la réponse de D-263 (« Au choix : libre ou reliée ») reprend la même règle.
>
> **Réponses du propriétaire aux quatre questions de cette fiche (2026-11-20, D-263, par boutons, mot pour mot)** — aspect du
> trait : « Trait net (Recommandé) » ; images : « Oui, PNG et JPEG bornés » ; note reliée à une tâche : « Au choix : libre ou
> reliée (Recommandé) » ; note sur plusieurs lignes : « Oui, retours à la ligne (Recommandé) ». Détail et effets : section
> « Questions au propriétaire ».
>
> **Décisions de la coordination (citées)** — D-257 (l. 265), suites à ouvrir : « constructions issues des études (sondages
> en anonymat total, tableau blanc maison, éditeur Lexical avec souligné et liens) » ; D-258 (l. 266) : « SCHEMAS (carte
> d'idées et procédure, React Flow et dagre, T0 à T4 ; le tableau blanc maison devient le chantier TABLEAU-BLANC, après
> l'intégration de SCHEMAS ; CH-131) » ; D-262 (l. 270), décision (3) : « titulaire des ajouts au contrat des documents :
> BAO-16 pendant la vague, puis, un seul à la fois, BAO-13 étape 2, BAO-14 étape 4, TABLEAU-BLANC (CH-131) » ; et, en
> attente : « fiches à écrire : TABLEAU-BLANC, SONDAGES tranche 5 ». D-260 (l. 268) range TABLEAU-BLANC parmi les étapes
> suivantes (« [Ouvert] … étapes suivantes : … SONDAGES tranches 5 et 7 ; TABLEAU-BLANC »), sans rien de plus. D-259 et D-261
> ne citent pas le tableau blanc.

Légende de la fiche : **[Décision]** réponse du propriétaire ou décision de la coordination, citée ; **[V]** fait vérifié dans
l'arbre `integ-g54` (tête `a47cfa29`, fusion de BAO-16 en cours d'intégration, base `claude/scr-integration` ; depuis la
première rédaction, seul `src/core/contracts/api/documents.ts` a changé parmi les fichiers cités : une ligne de plus vers l. 23,
numéros de la fiche mis à jour), avec fichier et ligne — **lignes à revérifier au lancement de la session** ; **[P]** proposition de la fiche, à
valider ; **[O]** point ouvert.

- **Préalables** (chacun avec sa preuve) :
  **Jeton CH-131 (relance D-264/D-265)** : la relance de BAO-16 reprend le jeton du contrat des documents pour ses étapes E1 à E5
  (`documents-exports.ts`, et `print-html.ts` pour la figure « graphique ») ; TABLEAU-BLANC (après BAO-13 étape 2 et BAO-14 étape 4) passe après elle. *(Orchestrateur, moment A, D-265, contre-relecture.)*
  1. **SCHEMAS T0 à T4 intégré** [V] : registre, ligne `UC16.schemas` (`REGISTRE_RESPONSABILITES.md` l. 880) « intégré
     (D-260) » ; `git merge-base --is-ancestor origin/claude/schemas HEAD` vrai sur `integ-g54` (tête de `claude/schemas` :
     `961c5dc1`, relance 2 comprise). Le chantier SCHEMAS reste « actif, sans session » (l. 432 ; CH-131 l. 1423).
  2. **Contrat de rangement stable** [V] : le contenu d'un schéma est le schéma `zod` du noyau
     (`src/core/diagrams/model.ts` l. 198-208), importé par le contrat (`src/core/contracts/api/documents.ts` l. 25) ; aucune
     fiche active ne prévoit de changer `src/core/diagrams/**` (recherche dans `docs/chantiers/*.md` : seules BAO-22
     l. 221-224, « Ne touche à aucun de ses fichiers », et BAO-2 l. 400, demande 6, renvoi, le citent).
  3. **Tour du contrat des documents** [Décision D-262 ; V registre CH-131 l. 1423] : l'étape TB-3 (seule à élargir le
     contenu admis par le contrat) attend que **BAO-16** (étapes 1, 2, 4, en cours), puis **BAO-13 étape 2**, puis **BAO-14
     étape 4** soient intégrés. Les étapes TB-1 et TB-2 n'en dépendent pas (voir « Rangement ») [P, à confirmer : TB-D2].
  4. **Aucun tableau blanc déjà écrit ailleurs** [V] : `git log --all -S"whiteboard" -- src` → aucun commit ;
     `git grep -i "whiteboard\|tableau blanc" HEAD -- src` → une seule ligne, le commentaire de `src/core/diagrams/model.ts`
     l. 4 (« Le champ `kind` laisse la place à d'autres sortes (tableau blanc), sans les définir ici ») ; aucune branche
     `*tableau-blanc*` ni `*whiteboard*` (`git branch -a`).
  5. Pour les e2e de TB-5 et TB-6 : partir d'une base où **ONGLETS-PLUS étape 2** est intégrée, si elle l'est au lancement
     (la barre peut passer en menu « Plus » ; l'aide `ongletProjet` le gère) [P].
- **Branche** : `claude/tableau-blanc` (proposée), depuis `claude/scr-integration`.
- **UC** : **aucun UC du catalogue ne décrit un tableau blanc** [V : `grep -i "tableau blanc\|schéma\|dessin"
  docs/USE_CASES.md` → 0 ; même constat que la demande D7 de l'étude `docs/conception/SCHEMAS_2026-11-18.md`]. Servi réellement, par réemploi du rangement de
  SCHEMAS : **UC-27** (« gérer statut, version, recherche et archivage » : chaque enregistrement est une nouvelle version, la
  précédente reste consultable ; le plan textuel est le texte de recherche du document ; archivage des documents). **UC-16**
  (« une action modifiée … avec le même identifiant ») : une note peut désigner une tâche, son libellé suit le renommage
  [Décision D-263 : « Au choix : libre ou reliée (Recommandé) »]. UC-21 et UC-23, rattachés
  à SCHEMAS par la coordination (l. 880), ne sont **pas** servis par ce chantier. **[O]** rattachement à décider par la
  coordination au moment A (demande TB-D3), comme pour SCHEMAS en D-258.
- **État** : prévu — fiche écrite le 2026-11-20 (suite de D-262), questions répondues le 2026-11-20 (D-263) ; **prête à inscrire au registre** ; passe à « actif » au lancement de la session.
- **Niveau du modèle** [P] :
  - **TB-1, TB-2, TB-3 : niveau 3, Fable 5.2** — même raison que SCHEMAS (`SCHEMAS-CONSTRUCTION.md` l. 8-9 : « fichiers
    hostiles, SVG injecté dans l'impression : sécurité, cas d ») : le modèle du tableau blanc est lu depuis un fichier non
    fiable (autre poste, copie de travail modifiée hors de l'application), et ses **tracés à main levée** sont des listes de
    points, vecteur nouveau d'épuisement de la mémoire et du temps de calcul ; l'écrivain SVG étendu alimente `printHtml`
    (figure imprimée sous `PRINT_CSP`) et le PNG.
  - **TB-4, TB-5, TB-6 : niveau 1, Opus 5.5, effort moyen** — écran et parcours ; aucun droit, aucune donnée personnelle
    nouvelle, aucune méthode nouvelle ; ils consomment le modèle et l'écrivain déjà durcis.
  - **TB-7 (images collées ou déposées) : niveau 3, Fable 5.2** [Décision D-263 : « Oui, PNG et JPEG bornés »] — fichier image
    hostile (décodeur du poste exposé), métadonnées personnelles possibles (position GPS, auteur, appareil), et changement de la
    politique de l'impression pour y laisser passer l'image.
  - L'impression d'un SVG ne justifie le niveau 3 **que** pour l'étape qui écrit le SVG (TB-2) et celle qui branche le
    modèle dans la figure imprimée (TB-3) ; l'e2e d'impression (TB-6) n'écrit aucun code de rendu.
- **Mission** : construire **notre propre tableau blanc** [Décision D-256], dans l'onglet « Schémas », comme **troisième sorte
  de schéma** à côté de la carte d'idées et de la procédure [Décision D-255 : « laisser le choix a l'utilisateur »], en
  **reprenant ce qui fonctionne** : le rangement, les versions, les exports, l'impression, la brique React Flow et les gardes
  livrés par SCHEMAS (section suivante), **sans aucun paquet Excalidraw ni tldraw** et sans recopier leur code. Ce qui
  « s'améliore » d'abord [P] : un tableau blanc **rangé et versionné comme document du projet**, **sans aucune requête hors du
  poste**, sous la politique de contenu **inchangée**, avec un **plan textuel** (lecteur d'écran, recherche, impression)
  et des gestes au clavier pour tout ce qui n'est pas du dessin à main levée. Rappel de l'étude BAO-0 : « tableau blanc 10
  jours ou plus (un tableau blanc maison n'est pas réaliste) » (`docs/conception/BRIQUES_LIBRES_2026-11-18.md` l. 136-137) —
  d'où des étapes petites, chacune livrable seule. **Outils** [Décision D-256, lecture de la coordination appliquée] :
  formes, notes, texte, flèches et crayon, livrés par étapes (TB-4 puis TB-5). **Réponses de D-263 appliquées** : trait net,
  sans composant de plus ; **images PNG et JPEG bornées** (TB-7, étape à part, après TB-6) ; note **libre ou reliée** à une
  tâche, comme la carte d'idées ; note **sur plusieurs lignes** (borne propre aux notes, TB-1).

  **Hors mission** : collaboration en direct à plusieurs (UC-42, sujet « équipe » renvoyé à la fin) ; style « fait main »
  (écarté, D-263) ; images autres que PNG et JPEG (SVG, GIF, WebP…) et toute image distante (adresse, lien) ; conversion d'un
  tableau blanc en carte d'idées ou en tâches ; création d'une tâche depuis une note (T2b de SCHEMAS non repris) ; import de
  fichiers `.excalidraw` ; modification de l'écrivain `.vsdx` ; BPMN ; ouverture de la politique de contenu **de la fenêtre** ;
  tout ajout au catalogue des droits.

## Ce qui existe déjà et sera réemployé (règle CH-12 : jamais une seconde implémentation d'une aide partagée)

Vérifié dans l'arbre `integ-g54` le 2026-11-20 (`a47cfa29`) [V]. Tout ce qui suit est **réemployé tel quel** ; les seuls changements sont
les passages bornés listés plus bas.

**Modèle et noyau (`src/core/diagrams/**`, SCHEMAS).**
- Modèle versionné du produit, `schemaVersion: 1` (`model.ts` l. 20), extension `.posschema` (l. 22), bornes
  `DIAGRAM_LIMITS` (l. 28-39 : 4 Mio, 2 000 nœuds, 10 000 liens, positions dans ±100 000), couleurs en **liste fermée de
  jetons** (l. 54), identifiants par motif (l. 58), libellés sans caractère de contrôle (l. 62, l. 73-77), **champ `kind`**
  (`DIAGRAM_KINDS = ['mindmap', 'procedure']`, l. 47 ; `z.enum`, l. 121).
- Chaîne de lecture non fiable : nombres contrôlés avant l'analyse des éléments (`countProblem`, l. 185), `zod` strict,
  structure (`structureProblem`, l. 132), **format plus récent dit et marqué** (`newerFormatIn` / `newerDiagramFormat`,
  l. 223-233 ; refus `details.newerFormat`, l. 239), octets bornés avant tout décodage (`parseDiagramBytes`, l. 253-263),
  écriture bornée (`encodeDiagram`, l. 269-274), schéma vide d'une sorte (`emptyDiagram`, l. 282).
- Écrivain SVG, seul chemin vers une image (`svg-writer.ts` l. 1-12 : `escapeXml`, attributs entre guillemets doubles par
  l'aide `attrs`, aucun `<script>`, `foreignObject`, `href`, `url(`, palette fixe) ; `diagramSvg` l. 167 ; exportés :
  `displayLabel` l. 49, `wrapLabel` l. 63 ; **non exportés** : `PALETTE` l. 19, `num` l. 37, `attrs` l. 40, `el` l. 46,
  `textBlock` l. 94 (passage de TB-2). `escapeXml` vient de `src/core/documents/xml.ts` l. 176 (exporté).
- Géométrie commune écran-export (`geometry.ts` : `diagramBounds` l. 66, `nodeBox` l. 30) ; plan textuel
  (`outline.ts` : `outlineEntries` l. 110, `diagramOutline` l. 115 ; ni titre ni identifiant de tâche) ; conversion `.vsdx`
  (`vsdx.ts` l. 15) ; contrôle d'un PNG et réductions (`png.ts` : `checkPngBytes` l. 40, `pngMatchesDrawing` l. 98,
  `pngScaleFor` l. 110).

**Rangement et service (`src/backend/modules/documents/diagram-*.ts`, SCHEMAS ; contrat `documents.ts`).**
- Méthodes du contrat, **toutes réemployées sans ajout** : `documents.createDiagram` (l. 839-845, contenu
  `diagramModelSchema` l. 844), `documents.saveDiagramVersion` (l. 852-857, `baseVersion` exigée), `documents.readDiagram`
  (l. 863), `documents.exportDiagram` (l. 871-877 : `svg`, `vsdx`, `pdf`), `documents.exportDiagramPng` (l. 883-893),
  `documents.listDiagrams` (l. 898) ; résultats l. 1196-1203.
- Relecture validée commune à tous les exports (`diagram-store.ts` `loadDiagram` l. 34-60 : empreinte, extension, taille avant
  lecture, `parseDiagramBytes`) ; liste par `documents.list` au travers du répartiteur (l. 80-86).
- Exports produits par le service depuis la version rangée (`diagram-export.ts` : `exportDiagram` l. 79-102, `exportDiagramPng`
  l. 104-116 ; destination par l'aide R-41, nom contrôlé l. 49-67 ; libellé de sorte `KIND_LABEL` l. 39).
- Création et version dans `service.ts` (passages SCHEMAS de T0 ; Journal « Schéma créé », « Version N du schéma
  enregistrée ») ; réplication entre postes **sans ligne nouvelle** et anonymisation du plan **vérifiées** par SCHEMAS
  (`tests/integration/schemas-t0-deux-postes.test.ts`, `schemas-t0-anonymise.test.ts`).

**Impression.** `src/core/documents/print-html.ts` : `figures?` (l. 38), modèle revalidé par `checkDiagram` puis dessiné par
`diagramSvg` (l. 132-147), `PRINT_CSP` (l. 58, `img-src 'none'`) inchangée ; SCHEMAS a éprouvé qu'un SVG en ligne passe cette
politique (journal T4). **Conséquence [V par lecture du code]** : un tableau blanc devenu `DiagramModel` s'imprime **sans
toucher `print-html.ts`**.

**Écran (`src/renderer/features/diagrams/**`, `src/renderer/components/diagram/**`, SCHEMAS).**
- Onglet « Schémas » (`features/diagrams/index.tsx` l. 11-23 ; clé `diagrams`), liste et création (`DiagramsTab.tsx` l. 24,
  l. 38), fenêtre « Nouveau schéma » et choix de la sorte (`NewDiagramDialog.tsx` l. 35, l. 63-71 ; `kinds.ts` l. 12-17).
- Éditeur (`DiagramEditor.tsx`) : chargement par `openLatestValid` (l. 106 ; `open-latest-valid.ts` l. 32-58 : dernière version
  lisible, **lecture seule** pour un format plus récent), droit d'écrire lu par `permissionFor` (l. 106), annulation (50 états),
  garde de sortie `useDirtyGuard`, refus du collage et du dépôt d'image ou de HTML (l. 33-35), zone `aria-live`, canevas
  chargé à la demande (l. 29) ; emplacement `EditorExtras` (l. 57-72).
- Exports à l'écran (`ExportActions.tsx`), PNG dessiné dans la fenêtre depuis le SVG du noyau (`png-export.ts`
  `drawDiagramPng` l. 32), libellés de tâches sans aucun appel (`task-labels.ts` l. 23-32), opérations pures revalidées
  (`model-ops.ts`, `cleanLabel` l. 20, `placeNode` l. 169, `moveNode` l. 177).
- Canevas React Flow (`components/diagram/DiagramCanvas.tsx` l. 1-14 : texte rendu par React, jamais `innerHTML` ;
  `ariaLabelConfig` en français l. 21-33 ; `colorMode` suivant `data-theme` ; raccourcis de la brique coupés) ; passage modèle →
  brique à sens unique (`flow.ts` l. 32, l. 73) ; « Ouvrir dans Schémas » depuis l'onglet Documents
  (`features/documents/DocumentView.tsx` l. 270-273) ; 18 jetons `--diagram-…` écrits deux fois dans `styles.css` (bloc
  clair à partir de l. 104, bloc sombre à partir de l. 200).
- React Flow 12.12.1 fournit déjà, dans le paquet installé, `NodeResizer` et `NodeToolbar`
  (`node_modules/@xyflow/react/dist/esm/additional-components/index.d.ts` l. 4-5), `ViewportPortal` et `useViewport`
  (`node_modules/@xyflow/react/dist/esm/index.d.ts` l. 13 et l. 18) [V] : redimensionner une forme et poser un
  calque de dessin dans la vue ne demandent **aucun paquet de plus** [P, à éprouver en TB-4].

**Essais et gardes (SCHEMAS) à garder verts et à imiter.** 21 fichiers vitest `schemas-*` (8 dans `tests/unit/`, 7 dans
`tests/unit-web/`, 6 dans `tests/integration/`) et 5 e2e
`tests/e2e/schemas-*.spec.ts` (tous passent déjà par `ongletProjet`) ; garde `tests/unit/schemas-t2-garde-paquets.test.ts`
(l. 1-10, l. 20-26, l. 30-37) : aucun `tldraw`, `@tldraw/*`, `@excalidraw/*` dans le verrou ni dans les sources, brique importée
seulement dans `renderer/components/diagram/`, liste fermée des méthodes appelées par l'écran — elle **parcourt tout
`features/diagrams/` et les `diagram-*.ts`** : les fichiers du tableau blanc rangés dans ces dossiers sont gardés d'office.

## Rangement : par le `kind` existant, sans méthode nouvelle (proposition)

- **[P] Le tableau blanc est une sorte de schéma** : `kind: 'whiteboard'`, même fichier `.posschema`, mêmes six méthodes, même
  liste, mêmes versions, mêmes exports (SVG, PNG, PDF). **Aucune ligne de `documents.ts` n'est ajoutée** ; aucun droit nouveau
  (`catalog.ts` non touché) ; aucune table, aucune migration ; `recovery-fields.ts` et `f3b-garde-inventaire.test.ts` non
  touchés (aucune méthode d'écriture nouvelle). C'est la voie préférée par la coordination (« s'il peut s'en passer »).
- **[V] Ce n'est pas pour autant « sans contrat »** : `documents.createDiagram` et `documents.saveDiagramVersion` valident
  leur `content` par `diagramModelSchema` importé du noyau (`documents.ts` l. 25, l. 844, l. 855). Élargir le modèle élargit
  donc ce que le contrat admet. Précédent : le journal § 8 de `docs/CONTRACTS.md` l. 1050 inscrit une « précision de
  comportement des schémas » sur « `src/core/contracts/api/documents.ts` (aucune ligne changée), `src/core/diagrams/{model,png}.ts` ».
  **[P]** l'étape qui branche le tableau blanc dans `diagramModelSchema` (TB-3) est traitée comme un changement du contrat des
  documents : elle attend le **tour de TABLEAU-BLANC** (après BAO-16, BAO-13 étape 2, BAO-14 étape 4 ; D-262) et écrit sa ligne
  au journal § 8. TB-1 et TB-2 écrivent des **fichiers nouveaux non exportés** par `src/core/diagrams/index.ts` : le contrat ne
  les voit pas, elles peuvent partir avant le tour. **[O]** lecture à confirmer par la coordination (TB-D2).
- **[P] Compatibilité entre postes de versions différentes.** Un poste d'avant ce chantier refuse `kind: 'whiteboard'` par
  « Sorte de schéma inconnue » (`model.ts` l. 121), refus `VALIDATION` **sans** `newerFormat` : l'écran y chercherait en vain
  une version ancienne lisible (`open-latest-valid.ts` l. 44-55). Proposé :
  - `DIAGRAM_SCHEMA_VERSION = 2` (`model.ts` l. 20) devient la **version la plus récente lue** ; une constante nouvelle
    `DIAGRAM_V1 = 1` est la version écrite et exigée pour la carte d'idées et la procédure ; le tableau blanc s'écrit et
    s'exige en `schemaVersion: 2`. Carte et procédure restent écrites **à l'octet près** comme avant (un poste plus ancien les
    lit toujours). `newerDiagramFormat` (l. 230-233) ne change pas.
  - Un poste d'avant voit alors « écrit par une version plus récente de l'application … Mettez l'application à jour »
    (`model.ts` l. 239) et n'écrase rien.
  - Essais : une copie figée du lecteur v1, tirée de `git show 961c5dc1:src/core/diagrams/model.ts` (fixture
    `tests/fixtures/tableau-blanc/`), refuse un tableau blanc avec `newerFormat: 2` et relit une carte d'idées écrite par le
    nouveau code ; une carte ou une procédure en `schemaVersion: 2` est refusée « Version de format inconnue » **sans**
    `newerFormat` ; un tableau blanc en `schemaVersion: 1` est refusé.
  - Signalé : le titre de `tests/unit/schemas-r2-format-png.test.ts` l. 26 (« schemaVersion 2 : refus qui dit « écrit par une
    version plus récente » ») deviendra faux, son corps (l. 27-31, `DIAGRAM_SCHEMA_VERSION + 1`) restant vrai : le titre est à
    corriger dans le passage de TB-3 (titre seul).
- **[P] Appel repris sur un poste plus ancien.** Une création ou une version de schéma non encore reçue par le point est
  reprise et rejouée (`src/backend/modules/sync/recovery-fields.ts` l. 180-181 : `documents.createDiagram`,
  `documents.saveDiagramVersion`). Rejoué sur un poste d'avant ce chantier, un appel portant un tableau blanc est refusé par
  le contrat (`diagramModelSchema`, forme stricte v1) avec « Version de format inconnue », **sans** `newerFormat` : rien n'est
  écrit, la reprise échoue de façon nommée. Essai en TB-3 (`tableau-blanc-3-reprise`) : lecteur v1 figé appliqué au paramètre
  `content` d'un appel repris → refus nommé, aucun document créé. Limite à écrire au guide : en équipe, tous les postes doivent
  être à jour pour qu'un tableau blanc s'y range.
- **[V] Piège** : plusieurs branches du code traitent « ce qui n'est pas une carte » comme une procédure (`model.ts` l. 172,
  `outline.ts` l. 111, `svg-writer.ts` l. 177-179, `geometry.ts` l. 18, `components/diagram/layout.ts` l. 39,
  `model-ops.ts` l. 81-108). Le tableau blanc ne doit **jamais** tomber dans une branche « procédure » par défaut : chaque
  point de décision reçoit un renvoi explicite (passages bornés), et un essai le garde.
- **[V] Piège** : deux essais de SCHEMAS emploient déjà `kind: 'whiteboard'` comme **exemple de sorte inconnue**
  (`tests/unit/schemas-t1-modele.test.ts` l. 62 ; `tests/unit/schemas-t0-print-figures.test.ts` l. 53). Ils passeront au rouge
  à TB-3 : passage borné pour y mettre une autre valeur inconnue (`'bpmn'`), sans changer ce qu'ils prouvent.

**Forme proposée du modèle [P, arrêtée en TB-1 et écrite au journal].** Réemployer `nodes` et `edges` (mêmes identifiants,
mêmes libellés bornés, mêmes couleurs, même `itemId` facultatif) avec des formes propres au tableau blanc — rectangle, ellipse,
losange, **note**, **texte** — et des liens qui deviennent des **flèches** entre deux éléments ; ajouter une seule liste
nouvelle, `strokes` (tracés à main levée et flèches libres) : `{ id, color, width, points, arrow? }`, `width` dans une liste
fermée (fin, moyen, épais), `points` = suite de nombres finis bornés (positions dans ±100 000, arrondies), un nombre de points
borné **par tracé** et **au total**, contrôlé avant l'analyse des éléments (comme `countProblem`). Bornes proposées, réversibles :
2 000 tracés, 5 000 points par tracé, 100 000 points en tout, sous les 4 Mio du fichier ; simplification des points (algorithme
de Ramer-Douglas-Peucker, fonction pure du noyau, écrite ici) avant enregistrement. Le SVG d'un tracé est un `<polyline>` dont
l'attribut `points` n'est fait **que de nombres** formatés par le code (jamais une chaîne du fichier) ; une note ou un texte est
écrit par `escapeXml` en texte, comme un libellé.

**Note reliée à une tâche [Décision D-263 : « Au choix : libre ou reliée (Recommandé) »].** Même règle et même code que la
branche de la carte d'idées (règle CH-12) : champ `itemId` facultatif du nœud (`model.ts` l. 101-102, motif l. 60), **seul**
l'identifiant est rangé ; libellé de la tâche par `linkableTasks` et `taskLabeler` (`features/diagrams/task-labels.ts`
l. 23-32), sans aucun appel, « Tâche non accessible » sinon (l. 13) ; opération `setNodeItem` (`model-ops.ts` l. 210) réemployée
si son type l'admet, sinon appelée par une opération du tableau blanc qui lui délègue ; ni titre ni `itemId` dans le plan, le
SVG ou le PDF. Seules les **notes** se relient (une forme ou un texte reste libre) [P]. Pas de création de tâche depuis une note.

**Note sur plusieurs lignes [Décision D-263 : « Oui, retours à la ligne (Recommandé) »].** Le libellé des schémas interdit tout
saut de ligne (`model.ts` l. 62, l. 73-77) : cette règle **ne change pas** pour la carte, la procédure, les formes, les textes et
les flèches. Le texte d'une **note** a sa borne propre, dans `whiteboard-model.ts` [P, réversible] : **2 000 signes**, **30
lignes** au plus, séparateur `\n` seul ; refusés : `\r`, `\u2028`, `\u2029`, tabulation et tout autre caractère de contrôle ;
ligne vide en tête ou en fin retirée par l'écran, jamais en silence par le noyau (refus nommé). SVG : une ligne de note = une
ou plusieurs lignes `<text>` (coupe par `wrapLabel`, ligne par ligne). Plan textuel : lignes de la note gardées, en retrait.
Écran : `<textarea>` ; **Entrée fait un retour à la ligne** dans une note, **Ctrl + Entrée** ou Échap (abandon) en sortent
(l'éditeur des schémas valide par Entrée : la règle est dite à l'écran et au guide).

## Résultats attendus — étapes numérotées, chacune vérifiable et poussée seule

Noms des essais : `tableau-blanc-<étape>-<sujet>`. Dans chaque étape : essais **rouges d'abord** (sortie gardée au journal),
puis verts ; au moins trois mutations tuées ; `npm run typecheck`, `npm run lint:boundaries` et les essais touchés passent.

**TB-0 — contrôle avant tout changement (lecture seule).** Se lance **après l'inscription du chantier au registre** (TB-D1) :
avant, `node scripts/controle/check-overlaps.mjs --statique --chantier TABLEAU-BLANC` s'arrête en erreur (code 2). Puis cette
commande (procédure `docs/chantiers/controle/PROCEDURE.md`) ; relevé des essais `schemas-*` verts sur la base ; recherche
dans les branches non intégrées (`git log --all -S"whiteboard"`). Fichiers : cette fiche (journal) seulement.

**TB-1 — modèle pur du tableau blanc, non branché (niveau 3).** Fichier nouveau `src/core/diagrams/whiteboard-model.ts` :
schéma `zod` strict de la forme ci-dessus, bornes, structure (identifiants uniques, flèche vers un élément présent, aucune
flèche d'un élément vers lui-même), lecture des octets bornée. Formes du tableau blanc dans une liste à part
`WHITEBOARD_SHAPES`, propre à ce fichier ; `DIAGRAM_SHAPES` (`model.ts` l. 50) **ne change pas**. **Non exporté** par
`index.ts`. **Relevé pour TB-3** : sur une copie locale non poussée, la session essaie l'union `DiagramModel` (carte et
procédure v1, tableau blanc v2) et consigne au journal la sortie de `npm run typecheck` (fichiers et lignes cassés), puis
rétablit la copie. Essais
`tests/unit/tableau-blanc-1-modele.test.ts` : modèles valides, bornes exactes (tracé de 5 000 points accepté, 5 001 refusé ;
total de 100 001 refusé **sans** lire chaque point), `NaN`, `Infinity`, nombre en chaîne, point impair, clé inconnue,
`__proto__`, couleur ou épaisseur hors liste, libellé avec contrôle ou `<script>` (gardé en texte), 2 000 000 de crochets.
Simplification des points : `tests/unit/tableau-blanc-1-simplifier.test.ts` (valeurs écrites à la main). Note sur plusieurs
lignes : `tests/unit/tableau-blanc-1-note-lignes.test.ts` — 30 lignes acceptées, 31 refusées ; 2 000 signes acceptés, 2 001
refusés ; `\r`, `\r\n`, `\u2028`, `\u2029`, tabulation refusés avec un message nommé ; saut de ligne refusé dans une forme, un
texte, une flèche et un libellé de carte (règle inchangée, `model.ts` l. 62) ; `<script>` sur deux lignes gardé en texte.

**TB-2 — écrivains purs, non branchés (niveau 3).** Fichiers nouveaux `src/core/diagrams/whiteboard-svg.ts` et
`whiteboard-outline.ts` : SVG (formes, notes, textes, flèches, tracés en `<polyline>`), cadre du dessin, plan textuel (textes
des formes, notes et textes dans l'ordre de lecture, de haut en bas puis de gauche à droite ; flèches « A → B » ; puis « N
tracé(s) à main levée, sans équivalent textuel », comme le demande l'étude `docs/conception/SCHEMAS_2026-11-18.md`
l. 318-319). Réemploi d'`escapeXml` (importé de `src/core/documents/xml.ts`), de `displayLabel`, `wrapLabel` et, par le
passage de TB-2 sur `svg-writer.ts` (mot `export` seul), de `PALETTE`, `num`, `attrs`, `el` et `textBlock` — **aucune
recopie**. Ce passage n'est pas un changement de contrat (aucune forme admise ne change). Essais `tests/unit/tableau-blanc-2-ecrivains.test.ts` : balises et attributs relevés un à un contre une
grammaire stricte (sur le modèle de `schemas-t1-ecrivains`), aucun `<script>`, `foreignObject`, `href`, `style`, `url(` ;
attribut `points` fait de nombres seulement ; libellés hostiles rendus en texte ; plan sans titre ni identifiant de tâche.

**TB-3 — branchement dans le modèle des schémas (niveau 3 ; au tour du contrat, TB-D2).** **Préalable** : la coordination
amende la liste des passages de TB-3 d'après le relevé `npm run typecheck` consigné par TB-1, avant le lancement de TB-3.
**État intermédiaire** : si TB-3 est intégrée avant TB-5, elle ajoute dans `DiagramEditor.tsx` (après l. 340) une garde qui
ouvre un tableau blanc **en lecture seule** avec une phrase (« ce poste ne modifie pas encore les tableaux blancs ») ; sinon
TB-3 et TB-5 s'intègrent ensemble. Passages bornés sur
`src/core/diagrams/{model,index,svg-writer,outline,geometry,vsdx}.ts` (liste plus bas) : `'whiteboard'` dans les sortes,
`schemaVersion: 2` pour lui seul, renvois explicites vers les écrivains de TB-2 ; `diagram-export.ts` : libellé « Tableau
blanc » et **refus nommé de `.vsdx`** pour un tableau blanc [décision de la coordination : SVG, PNG et PDF seulement, refus dit
au guide] ; `kinds.ts` : clé `whiteboard` de `DIAGRAM_KIND_LABELS` (exigée par le type). Ligne au journal § 8 de
`docs/CONTRACTS.md`. Essais : `tests/unit/tableau-blanc-3-format.test.ts` (carte d'idées et procédure écrites **à l'octet**
comme avant ; tableau blanc en v2 ; lecteur v1 figé → `newerFormat: 2` ; aucune branche « procédure » atteinte par un tableau
blanc) ; `tests/integration/tableau-blanc-3-rangement.test.ts` (créer, nouvelle version avec `baseVersion`, relire, refus nommés,
rien d'écrit après un refus, projet non modifiable refusé ; exports SVG et PDF par le service depuis la version rangée, PDF
commençant par `%PDF-` ; `.vsdx` refusé avec un message en français) ; `tests/integration/tableau-blanc-3-deux-postes.test.ts`
et `tableau-blanc-3-anonymise.test.ts` (sur le modèle des essais `schemas-t0-*` : réplication sans ligne nouvelle, note portant
le nom d'un autre compte remplacée dans l'export anonymisé) ; `tests/integration/tableau-blanc-3-reprise.test.ts` (appel repris,
section « Rangement »). Essais SCHEMAS : tous verts ; deux valeurs d'exemple et un titre changés (passage).

**TB-4 — canevas du tableau blanc (niveau 1).** Fichiers nouveaux `src/renderer/components/diagram/whiteboard-canvas.tsx`,
`whiteboard-ink.tsx` (calque des tracés dans la vue, par `ViewportPortal` et événements de pointeur, **notre code**),
`whiteboard-flow.ts` (modèle → brique à sens unique), `whiteboard.css`. Outils : sélection, rectangle, ellipse, losange,
note, texte, flèche entre deux éléments, crayon, gomme (retire un tracé entier) ; redimensionner par `NodeResizer` ; déplacer ;
déplacer la vue et zoomer (brique). Opérations pures nouvelles dans `src/renderer/features/diagrams/whiteboard-ops.ts`,
chacune revalidée par le noyau. Essais `tests/unit-web/tableau-blanc-4-operations.test.ts` et
`tableau-blanc-4-trace.test.ts` (suite de pointeurs → tracé simplifié, borné ; tracé au-delà de la borne coupé et dit).
**Mémoire** : l'annulation (50 états, comme l'éditeur des schémas) **partage** les tracés non modifiés entre états (aucune
copie des listes de points) ; à défaut, une borne de mémoire écrite au journal et prouvée par un essai
(`tableau-blanc-4-annulation` : 50 gestes sur un tableau de 100 000 points, mémoire retenue mesurée sous la borne).

**TB-5 — éditeur, création et parcours (niveau 1).** Fichier nouveau `src/renderer/features/diagrams/WhiteboardEditor.tsx`
(barre d'outils, panneau de l'élément choisi, plan textuel toujours présent, zone `aria-live`, enregistrement en nouvelle
version, lecture seule, garde de sortie — **réemploi** de `openLatestValid`, `permissionFor`, `useDirtyGuard`, du refus du
collage, de `ExportActions`) ; « Tableau blanc » proposé dans « Nouveau schéma » ; l'éditeur des schémas renvoie à celui du
tableau blanc après lecture. **Clavier** : ajouter une forme, une note, un texte (Alt + N, puis choix), renommer (F2), relier
(Alt + L), déplacer (Alt + flèches), supprimer (Suppr), annuler (Ctrl + Z), enregistrer (Ctrl + S) ; le **crayon n'a pas
d'équivalent clavier** et l'écran le dit (étude `docs/conception/SCHEMAS_2026-11-18.md` l. 315-316). Thèmes clair et
sombre : **réemploi des jetons `--diagram-…`** de préférence ; si un jeton propre manque, `--whiteboard-…` dans les deux blocs,
et essai `tests/unit-web/tableau-blanc-5-jetons.test.ts` (chaque jeton nouveau présent une fois dans chaque bloc, chaque
`var(--…)` des feuilles du tableau blanc défini). e2e `tests/e2e/tableau-blanc-5-parcours.spec.ts` sur le **produit assemblé** : ouvrir l'onglet par
`ongletProjet(page, 'Schémas')`, créer un tableau blanc, poser une note au clavier, dessiner un tracé à la souris, enregistrer,
rouvrir (même contenu), version 2 après une modification ; collage d'image refusé ; zéro requête hors du poste ; aucune
violation de la politique de contenu ni erreur dans la console. Guide : sous-section « Le tableau blanc » dans « Les schémas ».

**TB-6 — exports sur le produit assemblé (niveau 1).** Aucun code de rendu nouveau : SVG, PNG et PDF par les chemins de
SCHEMAS. e2e `tests/e2e/tableau-blanc-6-exports.spec.ts` : PDF réel relu (`pdfjs-dist`, textes des notes présents dans la
figure puis dans le plan) ; PNG relu (signature, dimensions) ; grand tableau blanc → PNG réduit, phrase affichée ; `.vsdx`
non proposé à l'écran, refus nommé du service, limite dite au guide.

**TB-7 — images PNG et JPEG bornées (niveau 3 ; après TB-6, vérifiable seule)** [Décision D-263 : « Oui, PNG et JPEG
bornés »]. Étape à part, livrée et vérifiée seule ; **retirable sans reprise** (fichiers à part, comme T2b de SCHEMAS) ; sans
elle, le tableau blanc complet de TB-1 à TB-6 reste livrable. Elle touche la figure imprimable (`print-html.ts`), contrat de
CH-131 : elle part **au tour du contrat** (TB-D6).

*Bornes [P, réversibles, écrites au journal] :*
- **Types** : PNG et JPEG seulement, reconnus par les **octets réels** (signature PNG `89 50 4E 47 0D 0A 1A 0A` puis structure
  complète ; JPEG `FF D8 FF`, suite de segments bien formée jusqu'à `FF D9`, aucun octet après), **jamais par l'extension ni
  par le type annoncé** par le presse-papiers ou le fichier ; SVG, GIF, WebP, ICO, BMP, PDF refusés. PNG animé (`acTL`) refusé ;
  JPEG progressif admis ou refusé selon l'essai de TB-7 (écrit au journal).
- **Taille et dimensions** : 1 Mio par image, **2 Mio pour toutes les images** d'un tableau blanc (le fichier reste sous ses
  4 Mio, base64 compris), **20 images** au plus, **4 096 points de côté** et **16 millions de points** par image au plus ;
  dimensions lues dans l'en-tête (`IHDR`, segment `SOFn`) **avant** tout décodage (garde contre les bombes de décompression).
- **Ré-encodage à l'entrée** : l'écran décode l'image dans la fenêtre (`createImageBitmap`), la redessine sur un `canvas` et
  range **ce** PNG ou JPEG redessiné : métadonnées retirées (Exif, position GPS, auteur, profil, commentaires). Le noyau le
  vérifie quand même : PNG avec les seuls morceaux `IHDR`, `PLTE`, `tRNS`, `IDAT`, `IEND` ; JPEG sans segment `APP1` à `APP15`
  ni `COM`. Un fichier venu d'un autre poste est revalidé à chaque lecture comme le reste du modèle.
- **Rangement** : champ `images` du modèle v2 : `{ id, mime: 'image/png' | 'image/jpeg', data (base64, alphabet contrôlé),
  width, height, x, y, w, h, label? }` ; `label` = description lue par le lecteur d'écran (borne des libellés). Aucune table,
  aucun fichier à part : l'image voyage dans la version du document, comme le reste.
- **Aucune image distante** : refus de tout collage ou dépôt qui n'apporte pas d'octets (adresse, `text/uri-list`, HTML avec
  `<img src>`) ; aucun champ d'adresse dans le modèle ; l'écran ne charge une image qu'en `data:` construite par le code depuis
  les octets validés (`img-src 'self' data:` de la fenêtre, `src/renderer/index.html` l. 7, **inchangée**).
- **SVG** : `<image>` dont l'unique attribut de lien porte `data:image/png;base64,` ou `data:image/jpeg;base64,` suivi de
  base64 validé, écrit par le code ; c'est la **seule** exception à « aucun `href` », gardée par la grammaire stricte de l'essai
  (toute autre forme de lien refusée).
- **Impression** : `PRINT_CSP` (`print-html.ts` l. 58, `img-src 'none'`) ne laisse passer aucune image. Proposé : une
  politique **propre au document qui porte une figure à image**, identique à `PRINT_CSP` sauf `img-src data:` ; tout autre
  document sort **à l'octet près** comme avant (essai d'empreinte existant `schemas-t0-print-figures`). Les seules images du
  HTML imprimé sont celles que l'écrivain du noyau écrit depuis un modèle revalidé (aucune balise ni adresse venue du fichier) ;
  `script-src`, `connect-src`, `font-src`, `default-src` restent à `'none'`.
- **PNG exporté** : chaîne existante (SVG → `<img>` en `data:` → `canvas`, `png-export.ts` l. 32-55) ; une image `data:`
  incrustée dans un SVG chargé comme image s'affiche-t-elle sous la politique de la fenêtre ? **[H, à éprouver en TB-7]**.
- **Plan textuel et recherche** : « Image : <description> » ou « Image sans description » ; jamais les octets.
- **Export anonymisé** : une image peut montrer des noms (capture d'écran) que le remplacement des textes ne voit pas **[O]** :
  demande TB-D7 à SAV (retirer les images d'un tableau blanc dans l'export anonymisé, ou le dire) ; limite écrite au guide.

*Fichiers* : nouveaux `src/core/diagrams/whiteboard-image.ts` (contrôle des octets PNG et JPEG, dimensions, morceaux et
segments admis ; réemploi de `checkPngBytes` de `png.ts` l. 40 pour la structure PNG, sans recopie),
`src/renderer/features/diagrams/whiteboard-image-input.ts` (collage, dépôt, ré-encodage), essais ci-dessous. Passages : voir
« Passages bornés », TB-7.

*Essais, rouges d'abord :*
- `tests/unit/tableau-blanc-7-image-octets.test.ts` : PNG et JPEG valides acceptés ; PNG renommé `.jpg` et JPEG annoncé
  `image/png` jugés par leurs octets ; SVG, GIF, WebP, HTML commençant comme un PNG, PNG tronqué, somme de contrôle fausse,
  octets après `IEND` / `FF D9`, PNG animé, morceau `tEXt` ou `eXIf`, JPEG avec `APP1` (Exif) ou `COM` refusés ; 4 096 × 4 096
  accepté, 4 097 refusé ; en-tête annonçant 100 000 × 100 000 refusé **sans** décodage ; 1 Mio + 1 octet refusé ; 21e image
  refusée ; total au-delà de 2 Mio refusé ; base64 hors alphabet refusé.
- `tests/unit/tableau-blanc-7-image-svg.test.ts` : grammaire stricte, `<image>` seul porteur d'un lien, préfixe `data:` exact,
  aucune adresse `http`, `file:`, `blob:`, `javascript:`.
- `tests/unit/tableau-blanc-7-impression.test.ts` : document sans image identique à l'octet (empreintes de
  `schemas-t0-print-figures`) ; document avec image : politique `img-src data:` seule changée ; aucune `<img>` hors de la figure.
- `tests/unit-web/tableau-blanc-7-entree.test.ts` : collage d'une adresse, d'un HTML `<img src="http…">`, d'un fichier SVG
  refusés ; image collée ré-encodée (métadonnées absentes du résultat).
- `tests/integration/tableau-blanc-7-rangement.test.ts` : version avec image rangée, relue sur un second poste, exportée en
  SVG et PDF ; anonymisation selon la réponse de SAV.
- e2e `tests/e2e/tableau-blanc-7-images.spec.ts` sur le produit assemblé : coller une image PNG et une JPEG (portant des
  données Exif), enregistrer, rouvrir ; PDF réel relu (image présente : opération de dessin d'image dans `pdfjs-dist`) ; PNG
  exporté ; aucune requête hors du poste ; aucune violation de politique dans la console ; Exif absent du fichier rangé.

**Dans toutes les étapes** : `npm run licenses` passe ; `node scripts/build.mjs` passe (contrôle après regroupement) ; e2e
seulement par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` ; la garde `schemas-t2-garde-paquets` reste
verte (aucun paquet Excalidraw ni tldraw) ; journal tenu.

## Fichiers attribués (seuls modifiables ; tous nouveaux)

- `src/core/diagrams/whiteboard-*.ts`
- `src/renderer/components/diagram/whiteboard-*.ts`, `whiteboard-*.tsx`, `whiteboard.css` (ce dossier est le seul où
  `@xyflow/react` peut être importé : `scripts/dependency-scopes.mjs` l. 39-40)
- `src/renderer/features/diagrams/whiteboard-*.ts`, `src/renderer/features/diagrams/Whiteboard*.tsx`, `whiteboard.css`
- `tests/unit/tableau-blanc-*.test.ts`, `tests/unit-web/tableau-blanc-*.test.ts`, `tests/unit-web/tableau-blanc-*.test.tsx`,
  `tests/integration/tableau-blanc-*.test.ts`, `tests/e2e/tableau-blanc-*.spec.ts`, `tests/fixtures/tableau-blanc/**`
- `docs/chantiers/TABLEAU-BLANC.md`

Ces fichiers sont **nouveaux dans les dossiers de SCHEMAS** (actif, sans session) : attribution double à inscrire par la
coordination (demande TB-D1), même schéma que CH-131 pour les `diagram-*.ts` dans la zone SD.

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/renderer/styles.css` : seulement si les jetons `--diagram-…` ne suffisent pas (TB-5) : jetons `--whiteboard-…` ajoutés
  **dans les deux blocs**, à la suite des jetons `--diagram-…` (l. 104 et suivantes ; l. 200 et suivantes), rien d'autre.
- `docs/guide/04-projets-vues.md` : une sous-section « Le tableau blanc » dans « ## Les schémas » (l. 1302), avant
  « ## Rappels et notifications » (l. 1440) : outils, clavier, limite du crayon au clavier, exports, limites.
- `docs/CONTRACTS.md` : une ligne au journal § 8 (TB-3).

## Passages bornés (fichiers d'autres zones ; ce qui change ; rien d'autre)

Tous en **TB-3**, sauf mention ; zone SCHEMAS (actif, sans session) sauf mention ; accord de la coordination requis (TB-D1).
La liste de TB-3 est **provisoire** : la coordination l'amende d'après le relevé `npm run typecheck` de TB-1 avant de lancer
TB-3.

- **TB-2** — `src/core/diagrams/svg-writer.ts` — le mot `export` devant `PALETTE` (l. 19), `num` (l. 37), `attrs` (l. 40),
  `el` (l. 46) et `textBlock` (l. 94, s'il sert). Rien d'autre ; pas un changement de contrat.

- `src/core/diagrams/model.ts` — l. 4 (commentaire) ; l. 20 (version la plus récente lue : 2, la carte et la procédure
  restent écrites en 1) ; l. 47 (`'whiteboard'` ajouté à `DIAGRAM_KINDS`) ; `DIAGRAM_SHAPES` (l. 50) **inchangé** (formes du tableau blanc :
  `WHITEBOARD_SHAPES` de `whiteboard-model.ts`) ; l. 118-127 (le schéma de forme devient une union par `kind` : forme v1
  inchangée pour la carte et la procédure, forme v2 de `whiteboard-model.ts`) ; l. 121 (message : il **garde l'expression
  « Sorte de schéma inconnue »** avec l'union par sorte — essais `schemas-t1-modele` l. 62 et `schemas-t0-print-figures` l. 53 —
  et cite les trois sortes) ; l. 152 et l. 172 (renvoi explicite du tableau blanc vers sa propre structure, jamais la branche
  procédure) ; l. 185-191 (`countProblem` : tracés et points) ; l. 223-227 (`newerFormatIn` : comparé à la version la plus
  récente lue) ; l. 282-289 (`emptyDiagram` : tableau blanc vide). Rien d'autre.
- `src/core/diagrams/index.ts` — une ligne `export * from './whiteboard-…'` par fichier de TB-1 et TB-2. Rien d'autre.
- `src/core/diagrams/svg-writer.ts` — l. 167 : une ligne de renvoi en tête de `diagramSvg` (`kind === 'whiteboard'` →
  écrivain de TB-2). Rien d'autre (les `export` sont posés en TB-2).
- `src/core/diagrams/outline.ts` — l. 110-120 : une ligne de renvoi dans `outlineEntries` et dans `diagramOutline`. Rien d'autre.
- `src/core/diagrams/geometry.ts` — l. 17-18 et l. 66 : renvoi du tableau blanc vers son cadre (formes et tracés). Rien d'autre.
- `src/core/diagrams/vsdx.ts` — l. 15 : refus nommé pour un tableau blanc (si le refus n'est pas dans `diagram-export.ts`). Rien
  d'autre ; `src/core/formats/vsdx-writer.ts` **non touché**.
- `src/backend/modules/documents/diagram-export.ts` (zone SD, fichier SCHEMAS) — l. 39 : clé `whiteboard: 'Tableau blanc'`
  dans `KIND_LABEL` ; l. 84 : refus `.vsdx` d'un tableau blanc avant toute écriture (si le refus n'est pas dans `vsdx.ts`).
  Rien d'autre.
- `src/renderer/features/diagrams/kinds.ts` — **TB-3** : l. 17, clé `whiteboard: 'Tableau blanc'` dans `DIAGRAM_KIND_LABELS`
  (le type `Record<DiagramKind, string>` l'exige). **TB-5** : l. 12-15, une entrée « Tableau blanc » dans
  `DIAGRAM_KIND_CHOICES` (choix dans « Nouveau schéma »). Rien d'autre.
- `src/renderer/features/diagrams/NewDiagramDialog.tsx` — l. 35 : contenu vide propre au tableau blanc (`emptyDiagram`). Rien
  d'autre (TB-5).
- `src/renderer/features/diagrams/DiagramEditor.tsx` — après le traitement de `loadError` (l. 340), avant le rendu de l'éditeur
  (≈ l. 362-365) : **TB-3**, si elle s'intègre avant TB-5, une garde de lecture seule pour un tableau blanc (état
  intermédiaire) ; **TB-5**, une ligne de renvoi vers `WhiteboardEditor` quand le contenu lu est un tableau blanc (remplace la
  garde), et son import. Rien d'autre.
- `src/renderer/features/diagrams/model-ops.ts`, `components/diagram/layout.ts`, `components/diagram/flow.ts` — seulement si
  TB-3 montre qu'un tableau blanc peut les atteindre : une garde de tête qui le refuse (« opération réservée à la carte et à la
  procédure »). Rien d'autre.
- `tests/unit/schemas-t1-modele.test.ts` l. 62 et `tests/unit/schemas-t0-print-figures.test.ts` l. 53 — `'whiteboard'`
  remplacé par `'bpmn'` comme exemple de sorte inconnue (le message attendu « Sorte de schéma inconnue » reste). Rien d'autre.
- `tests/unit/schemas-r2-format-png.test.ts` l. 26 — titre de l'essai seulement (« schemaVersion 2 » devient « version plus
  récente que celle lue »). Rien d'autre.
- `src/core/contracts/api/documents.ts` l. 832-836 — **commentaire seul** de `documents.createDiagram` (« carte d'idées ou
  procédure », « `schemaVersion: 1` » : trois sortes, deux versions). Aucune ligne de code.
- `tests/unit/schemas-t2-garde-paquets.test.ts` — **non touché** attendu (l'écran du tableau blanc n'appelle que des méthodes
  déjà dans sa liste fermée) ; s'il faut une méthode de plus : demande.
- **TB-7** — `src/core/documents/print-html.ts` (zone COORD, contrat de la figure imprimable, CH-131) : **ajout seul** d'une
  politique `PRINT_CSP_IMAGES` (copie de `PRINT_CSP`, l. 58, avec `img-src data:`), choisie l. 111 **seulement** si une figure
  porte une image. `PRINT_CSP` inchangée. Rien d'autre. Ligne au journal § 8.
- **TB-7** — `src/core/diagrams/png.ts` : le mot `export` devant l'aide de lecture des morceaux si `checkPngBytes` (l. 40) ne
  suffit pas pour lister les morceaux ; sinon non touché. Rien d'autre.
- **TB-7** — `tests/unit/schemas-t2-garde-paquets.test.ts` : si sa garde « aucun HTML injecté » refuse `createImageBitmap` ou
  `<image>` dans `features/diagrams/`, une exception nommée pour `whiteboard-image-input.ts` seul. Rien d'autre.
- **Non touchés** (vérifié par la forme proposée) : le code de `src/core/contracts/api/documents.ts`, `src/core/documents/print-html.ts` (sauf TB-7),
  `src/backend/modules/documents/service.ts`, `documents/index.ts`, `diagram-store.ts`, `src/core/access/catalog.ts`,
  `src/backend/modules/sync/recovery-fields.ts`, `src/renderer/features/diagrams/index.tsx` (aucun passage, comme ONGLETS-PLUS,
  D-262 décision 1), `src/renderer/features/registry.ts`, `src/renderer/index.html`, `package.json`, verrou,
  `scripts/licences-lib.mjs`, `scripts/dependency-scopes.mjs`.

**Contrats touchés et titulaire.** Contrat des documents (`documents.ts`) : **aucune ligne de code** (commentaire l. 832-836
seul) ; contenu admis élargi par le modèle
du noyau (TB-3) → titulaire **TABLEAU-BLANC à son tour**, après BAO-16, BAO-13 étape 2, BAO-14 étape 4 (D-262, CH-131).
Figure imprimable (`print-html.ts`) : aucune ligne de TB-1 à TB-6 (elle imprime ce que `checkDiagram` admet) ; **TB-7** ajoute
une politique d'impression propre aux figures à image (ajout seul) → même titulaire, même tour (CH-131). Aucun autre contrat.

## Licences

- **Aucune bibliothèque nouvelle** [Décision D-263 : « Trait net (Recommandé) »] : formes, notes, textes, flèches et vue par
  React Flow, déjà livré ; tracés à main levée, simplification et gomme par **notre code** (noyau et `components/diagram/`) ;
  images (TB-7) contrôlées par **notre code** et décodées par le moteur de la fenêtre (Chromium d'Electron, déjà livré), aucun
  décodeur ajouté.
- **Réemployé, vérifié dans le paquet installé** [V] : `@xyflow/react` **12.12.1** et `@xyflow/system` 0.0.84, « MIT License »,
  « Copyright (c) 2019-2025 webkid GmbH », `LICENSE` SHA-256 `023119ac20fb1c8c9930abe0bcd196989a1960388529a96fc43cebf96f07c9ff` ;
  `@dagrejs/dagre` **3.1.3**, MIT, `LICENSE` `6a349742a6cb219d5a2fc8d0844f6d89a6efc62e20c664450d884fc7ff2d6015` (empreintes
  identiques à celles de la revue SCHEMAS, `docs/DEPENDENCIES.md` l. 253-286) ; versions exactes en `devDependencies`
  (`package.json` l. 36, l. 46) ; dans `SHIPPED` (`scripts/licences-lib.mjs` l. 13) ; portée limitée à
  `renderer/components/diagram/` (`scripts/dependency-scopes.mjs` l. 39-40) ; fermeture (MIT 13, ISC 8, BSD-3-Clause 1) décrite
  par SCHEMAS. dagre ne sert pas au tableau blanc (disposition libre).
- **Écartés** : `@excalidraw/excalidraw` (réponse D-256 ; garde l. 30-37 de `schemas-t2-garde-paquets`) — et **aucune recopie de
  son code** : son paquet 0.18.1 n'a aucun fichier de licence (étude `docs/conception/SCHEMAS_2026-11-18.md` l. 65, A-3), et la réponse demande « son propre »
  tableau blanc ; seules les idées d'ergonomie se reprennent. `tldraw` 5.6.1 : licence non lue, conditions inconnues (étude l. 66).
- `roughjs` (style « fait main ») : **écarté, réponse du propriétaire** (D-263, « Trait net (Recommandé) »).
- **Candidat seulement si un essai de TB-4 le rend nécessaire, non évalué ici** (champs du registre npm lus le 2026-11-20,
  **pas** le texte de licence dans le paquet) : `perfect-freehand` 1.2.3, champ « MIT », sans dépendance (lissage d'un trait
  net). Avant toute adoption : version exacte, texte de licence **lu dans le paquet
  installé** et empreinte, licences de toute la fermeture par `isPermissive` (`scripts/licences-lib.mjs` l. 76), recherche
  d'`eval`, `new Function`, WebAssembly, `fetch`, `Worker`, polices et adresses ; aucune GPL ni AGPL (R-09, R-25) ; commit de
  paquets isolé (forme SCHEMAS) ; un champ « MIT » du registre **ne prouve pas** la redistribution.

## Risques de chevauchement (registre, chantiers actifs au 2026-11-20)

- **BAO-16** (actif, D-262) : titulaire actuel des ajouts au contrat des documents et de `documents-exports.ts` (CH-131) ; ne
  touche pas `print-html.ts` (fiche BAO-16 l. 248-249). Sa demande BAO-16-D4 (figure « graphique » dans `PrintDocument`, l. 319)
  viendrait sur le même contrat : jamais en même temps que TB-3.
- **BAO-13 étape 2, BAO-14 étape 4** : titulaires suivants du contrat des documents (D-262) ; TB-3 passe après eux.
- **ONGLETS-PLUS étape 2** (session en cours) : passage sur `projectNavAdapter.ts` ; **aucun** sur `features/diagrams/index.tsx`
  (D-262, décision 1 ; fiche ONGLETS-PLUS l. 150-156) — TABLEAU-BLANC n'y touche pas non plus. Ses e2e passent par
  `ongletProjet` (règle ci-dessous).
- **SCHEMAS** (actif, sans session) : propriétaire de tous les dossiers où ce chantier ajoute des fichiers et des passages ;
  questions ouvertes n° 33 à 36 et demandes DS-1 à DS-7. Si le propriétaire répond à la n° 33 (mention « React Flow ») ou que la
  coordination reprend DS-2 (`task-labels.ts`), un seul chantier à la fois sur `components/diagram/` et `features/diagrams/`.
- **BAO-22** (Ishikawa) : prévoit peut-être plus tard un dessin « sur le modèle de SCHEMAS » (fiche l. 221-224) : une seconde
  sorte concurrente sur `DIAGRAM_KINDS` ; jamais deux chantiers à la fois sur `model.ts`.
- Fichiers partagés à ajouts concurrents : `styles.css` (EDITEUR, SONDAGES, SCHEMAS…), `docs/guide/04-projets-vues.md`, journal
  § 8 de `docs/CONTRACTS.md` : blocs commentés « TABLEAU-BLANC », fusion par l'orchestrateur.
- SAV (`anonymize.ts`) : aucune table nouvelle ; la note est couverte par le remplacement générique du plan (à prouver en TB-3) ;
  les **images** de TB-7 ne le sont pas (demande TB-D7).
- BAO-16 (fusion en cours sur `integ-g54`, `a47cfa29`) : elle n'a pas touché `print-html.ts` [V : `git diff 6b5ed486 HEAD`] ;
  TB-7 et la demande BAO-16-D4 (figure « graphique ») touchent toutes deux la politique et les figures de `print-html.ts` :
  jamais en même temps.

## Demandes au coordinateur

- **TB-D1** — inscrire au registre l'attribution des fichiers nouveaux `whiteboard-*` / `Whiteboard*` dans les dossiers de
  SCHEMAS (`src/core/diagrams/`, `src/renderer/components/diagram/`, `src/renderer/features/diagrams/`) et accorder les passages
  bornés ci-dessus (entrée de chevauchement nouvelle, sur le modèle de CH-131).
- **TB-D2** — confirmer la lecture du tour du contrat : TB-1 et TB-2 (fichiers nouveaux non exportés) avant le tour ; TB-3 au
  tour de TABLEAU-BLANC (après BAO-14 étape 4), avec sa ligne au journal § 8.
- **TB-D3** — rattachement aux UC (aucun UC ne décrit un tableau blanc) : proposé UC-27 et UC-16 (note reliée, D-263).
- **TB-D5** — amender la liste des passages de TB-3 d'après le relevé `npm run typecheck` de TB-1, avant le lancement de TB-3.
- **TB-D4** — compatibilité entre postes : valider `schemaVersion: 2` pour le seul tableau blanc (section « Rangement »).
- **TB-D6** — TB-7 : accorder l'ajout d'une politique d'impression propre aux figures à image dans `print-html.ts` (CH-131,
  au tour du contrat ; ordre avec BAO-16-D4).
- **TB-D7** — à SAV : export anonymisé d'un tableau blanc qui porte des images (les retirer, ou le dire à l'écran de
  sauvegarde et au guide) ; en attendant, limite écrite au guide.
- **TB-D8** (session, 2026-11-26 ; texte corrigé à la relance 1, m5) — à l'étape TB-3 : partager les aides privées de
  `src/core/diagrams/model.ts` que `whiteboard-model.ts` a réécrites à l'identique, faute de passage : `strict`, `id`, `coord`,
  `size`, `refusal`, `newerFormatIn`, `tooBig` et les motifs `ITEM_ID_PATTERN` et `CONTROL`. **`label` n'en fait pas partie** :
  `whiteboard-model.ts` ne l'a pas recopiée mais réécrite en `labelProblem` (l. 81-85 : mêmes deux messages, rendus en texte
  parce que la règle d'un élément dépend de sa forme — une note suit `noteTextProblem`) ; à TB-3, soit `label` est bâtie sur une
  aide commune qui rend le message, soit les deux écritures restent et l'essai de parité `tableau-blanc-r1-parite` les garde.
  Lieu (réponse de la coordination, point 10 de la relance 1) : un fichier interne non réexporté de la zone SCHEMAS, pas un
  export de `model.ts`. Sans effet sur le contenu admis.
- **TB-D9** (session, 2026-11-26) — zone SCHEMAS, `src/core/diagrams/svg-writer.ts` : exporter aussi les mesures `LINE_HEIGHT`
  (l. 32), `CHAR_W` (l. 34) et `MARGIN` (l. 35), que `whiteboard-svg.ts` a dû réécrire en constantes locales (le passage de
  TB-2 ne porte que sur cinq aides) ; le mot `export` seul, à poser en TB-3 avec le renvoi de `diagramSvg`.
- **TB-D5, complément** (session, 2026-11-26) — relevé fait (journal TB-1) : l'union casse 107 lignes de types, dont
  `ProcedureControls.tsx` et six fichiers d'essais `schemas-*` absents de la liste des passages ; proposition d'un type
  d'union à part, `DiagramModel` restant étroit (journal TB-1).
- **TB-D5, second complément** (session, relance 1, 2026-11-26) — voie « union à part » essayée sur copie locale (journal de la
  relance 1) : 5 erreurs de types si les quatre points d'entrée qui renvoient sont élargis, 18 s'ils ne le sont pas, contre 107
  pour l'union directe ; les lignes attendues par la relecture sont corrigées au journal. Reste à écrire dans les passages de
  TB-3 : `diagram-store.ts` l. 58 et le type de sortie du contrat, `model-ops.ts` l. 36, `emptyDiagram` (`model.ts` l. 283),
  `tests/unit/schemas-t1-ecrivains.test.ts` l. 229.
- **TB-D10** (session, relance 1, 2026-11-26) — **temps de dessin restant après B1.** La borne de la relance tient son cas
  (1 900 notes de largeur 20 : 21,95 s → 2,38 s, mesuré), mais le pire cas de taille trouvé (2 000 notes de 123 lignes de 12 ou
  13 signes) demande encore **4,2 à 5,7 s** de calcul synchrone à `whiteboardSvg` : pour une note haute, la borne
  `(L + 1) × (maxLines + 1)` dépasse les 2 000 signes de la note, donc rien n'est tronqué, et `wrapLabel` (`svg-writer.ts`
  l. 68-85) recopie le reste du mot à chaque coupe (`signs(candidate)`, `splitSigns`). Proposition, non tranchée : rendre
  `wrapLabel` linéaire (travail sur la liste des signes, sortie identique, gardée par l'empreinte de l'essai TB-2) dans un
  passage de la zone SCHEMAS à TB-3 ; ou, sans passage, couper les mots longs dans `noteLines` avant `wrapLabel`. Sans effet
  tant que rien n'est branché.
  **Réponse de la coordination (2026-11-26, moment C)** : accordée comme **condition d'entrée de TB-3** (avant tout branchement de
  `whiteboardSvg`), par la voie sans passage (mots de plus de `L` signes découpés en tronçons de `L` dans `noteLines`, gardée par
  le différentiel existant et une sonde « aucun mot reçu par `wrapLabel` ne dépasse `L` signes ») ; la relecture de niveau 3 a
  trouvé un pire cas en temps plus lourd que celui du journal (largeur donnant `L = 15`, environ 7 s pour 1 900 notes, par
  extrapolation) : à nommer dans le moment A de TB-3, avec la durée de l'essai de taille (5,6 à 6,4 s) et le chiffre du
  commentaire de `whiteboard-svg.ts` l. 45 (33,18 Mio). *(Orchestrateur, moment C, D-272.)*
- **TB-D11** (session, relance 1, 2026-11-26) — **côté du dessin.** Le pire cas de taille mesure 200 159 × 202 048 points (un
  tracé à un coin, des notes à l'autre : positions à ±100 000) ; `DIAGRAM_PNG_LIMITS.maxSide` vaut 16 384. À traiter avec la
  taille de 34 Mio à TB-3 et TB-6 (PNG, impression) : la relance 1 ne fait que le mesurer.
  **Réponse de la coordination (2026-11-26, moment C)** : ouverte, à trancher aux moments A de TB-3 et de TB-6 (réemploi de
  `DIAGRAM_PNG_LIMITS` plutôt qu'un mécanisme nouveau). *(Orchestrateur, moment C, D-272.)*
- **TB-D12** (session TB-3, 2026-11-27) — **ligne au journal § 8 de `docs/CONTRACTS.md`.** La section de lancement de TB-3
  demande à la session d'écrire cette ligne ; la consigne commune de la vague D-274 lui interdit de toucher
  `docs/CONTRACTS.md`. Choix le plus prudent : fichier non touché. Le texte proposé est au journal de TB-3 (« Ligne
  proposée… ») ; à recopier ou à amender par la coordination à l'intégration.
- **TB-D13** (session TB-3, 2026-11-27) — **essai d'écran sans navigateur.** La suite ne prend que `*.test.ts`
  (`tests/helpers/config-essais.mts` l. 10) et n'a aucun environnement de navigateur : `tableau-blanc-3-lecture-seule` est
  un `.test.ts` qui joue le composant réel `DiagramEditor` par un moteur de crochets (précédent :
  `cal-l-integration-ecrans`). Si la coordination veut un rendu par React dans un navigateur, c'est soit une dépendance
  d'essai nouvelle (licence à relire), soit l'e2e de TB-5 ; à dire au moment A de TB-5.
- **TB-D14** (session TB-3, 2026-11-27) — **annonces P-6.** Recopier aux journaux de `SCHEMAS-CONSTRUCTION.md` et de
  `BAO-16-EXPORTS-IMPRESSION.md` la liste « Passages » du journal de TB-3 (pour BAO-16 : seuls l'import, un commentaire et
  le type `PrintDiagramFigure.model` de `print-html.ts` changent ; figure « graphique » non touchée).
- **TB-D15** (session TB-3, 2026-11-27) — **exports à l'écran d'un tableau blanc en lecture seule.** L'état intermédiaire
  n'offre aucun bouton d'export (rien n'a été ajouté aux passages) : jusqu'à TB-5, un tableau blanc arrivé d'un autre poste
  se lit (plan) mais ne s'exporte pas depuis l'écran. À trancher au moment A de TB-5 (réemploi d'`ExportActions`, `.vsdx`
  non proposé).
- **TB-D16** (session TB-3, 2026-11-27) — **mutation T8 de la fiche.** `-3-anonymise` ne tue pas « renvoi de
  `outlineEntries` retiré » seul : le texte rangé vient de `diagramOutline`, qui a son propre renvoi (exigé par le point 2
  de l'attendu). `-3-format` et `-3-rangement` la tuent ; `-3-anonymise` tue le retrait des deux renvois. Si la
  coordination préfère un seul renvoi (dans `outlineEntries`, `diagramOutline` passant par lui), c'est une ligne à retirer.

- **TB-D17** (session TB-4, 2026-11-27) — **identifiant libre d'un élément ou d'un tracé.** `freeId` (`model-ops.ts` l. 45 sur cette base ; l. 47 dans la consigne) est
  privé ; la correction 4 du moment A interdit de le recopier. Demandé : le mot `export` devant `freeId` (passage d'un mot,
  zone SCHEMAS, comme TB-2), pour une aide `newWhiteboardId(model)` de `whiteboard-ops.ts` qui lui passe les identifiants des
  éléments **et** des tracés (le noyau refuse un tracé qui porte l'identifiant d'un élément). En attendant, sans recopie :
  `addElement` et `addStroke` reçoivent l'identifiant de l'appelant, et le noyau refuse un identifiant en double ou déjà porté
  (essai `tableau-blanc-4-operations`). À trancher avant TB-5 (l'éditeur doit produire ces identifiants).
- **TB-D18** (session TB-4, 2026-11-27) — **libellés et thème de la brique.** `ARIA_FR`, `ATTRIBUTION_LABEL` et `useColorMode`
  (`components/diagram/DiagramCanvas.tsx` l. 21, 34 et 37) sont privés. Sans recopie, le canevas du tableau blanc : (1) n'affiche
  **pas** les boutons de zoom de la brique (`Controls`), dont les libellés français sont dans `ARIA_FR` (zoom à la molette,
  vue déplacée en glissant le fond) ; (2) écrit ses propres descriptions de nœud et de flèche (textes propres au tableau blanc)
  et son propre nom de la mention (« Tableau blanc dessiné avec la bibliothèque React Flow ») ; (3) ne passe pas `colorMode` :
  ses couleurs suivent le thème par les jetons (classe `diagram-canvas`, `diagram.css`), seuls les réglages par défaut de la
  brique non repris par `diagram.css` restent clairs. Demandé : le mot `export` devant ces trois noms (zone SCHEMAS), pour que
  TB-5 ajoute `Controls` et `colorMode` par réemploi.

- **TB-D19** (session TB-5, 2026-11-30) — **noms des couleurs.** `COLOR_LABELS` (`DiagramEditor.tsx` l. 31) est privé. Sans
  recopie, le renvoi de `DiagramEditor` les passe à `WhiteboardEditor` (propriété `colorLabels`). Proposé : le mot `export`
  devant `COLOR_LABELS` (ou son déplacement dans `kinds.ts`), pour que l'éditeur du tableau blanc l'importe ; la propriété
  serait alors retirée. Sans effet sur l'écran.
- **TB-D20** (session TB-5, 2026-11-30) — **boucle d'import par le chargement à la demande.** `WhiteboardEditor.tsx` importe
  `ExportActions` (TB-D15), qui importe `exportFileName` de `DiagramEditor.tsx` ; `DiagramEditor` ne charge `WhiteboardEditor`
  que par `lazy(() => import('./WhiteboardEditor'))` et un `import type`. **Aucune boucle d'import statique** (le seul arc
  retour est un `import()` dynamique, évalué après le chargement de `DiagramEditor`) ; une boucle existe dans le graphe si l'on
  compte les imports dynamiques. Si la coordination n'en veut aucune : déplacer `exportFileName` dans un fichier à part
  (passage de la zone SCHEMAS, `ExportActions.tsx` et `DiagramEditor.tsx`) ; non fait ici (décision : « si `exportFileName`
  doit bouger, demande au coordinateur »).

## Questions au propriétaire

**Répondues le 2026-11-20 (D-263)** — par boutons, mot pour mot. Aucune question ouverte.

Déjà tranché avant, donc non posé : les **outils** (formes, notes, texte, flèches et crayon, livrés par étapes : lecture de
D-256 par la coordination) ; l'**export Visio** (choix de la coordination : SVG, PNG et PDF ; `.vsdx` refusé avec un message
nommé et dit au guide).

1. **Aspect du trait.** « Ce qui fonctionne » ailleurs comprend le trait « fait main » d'Excalidraw. Le veut-on ?
   → « **Trait net (Recommandé)** ». Effet : aucun composant de plus ; `roughjs` écarté (section « Licences »).
2. **Images sur le tableau blanc.** Peut-on coller ou déposer une image ?
   → « **Oui, PNG et JPEG bornés** ». Effet : TB-7 entre dans la mission, étape à part au niveau 3, après TB-6 (bornes, passages
   et essais en TB-7 ; demandes TB-D6 et TB-D7).
3. **Note reliée à une tâche.** Une note du tableau blanc peut-elle désigner une tâche du projet, comme une branche de la carte
   d'idées ? → « **Au choix : libre ou reliée (Recommandé)** ». Effet : réemploi du lien de la carte d'idées (`itemId`,
   `task-labels.ts`, CH-12) ; UC-16 servi.
4. **Note sur plusieurs lignes.** Le texte d'une note peut-il contenir des retours à la ligne ?
   → « **Oui, retours à la ligne (Recommandé)** ». Effet : borne propre aux notes en TB-1 (2 000 signes, 30 lignes, `\n` seul) ;
   règle des libellés inchangée ailleurs (`model.ts` l. 62) ; essai `tableau-blanc-1-note-lignes`.

## Règles de la session (communes aux chantiers de D-259)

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
- **Barre du projet dans les e2e** (`docs/DEVELOPMENT.md`, Conventions, l. 68-76 ; ONGLETS-PLUS, D-260, D-261) : un e2e
  n'ouvre, n'attend ni ne liste un onglet de la barre « Rubriques du projet » que par `ongletProjet(page, nom, { exact })` ou
  `ongletsProjet(page)` (`tests/e2e/helpers/onglets-projet.ts`, l. 77 et l. 126) ; jamais par `getByRole('tab', …)`,
  `getByRole('tablist', …)`, `[role="tab"]`, `[data-tab…]` ou `.tab-group-label`. Les autres barres (Studio, portefeuille,
  sous-onglets d'un module, étapes d'une réunion) gardent leur clic direct, par le nom écrit de l'onglet. La garde
  `tests/unit/onglets-projet-garde.test.ts` (comprise dans `npm test`) le vérifie ; une exception s'y écrit avec son fichier,
  son motif, son nombre exact et sa raison. Pourquoi : quand la place manquera, les onglets du projet passeront dans un menu
  « Plus » ; seule l'aide saura les y trouver.
- Propre à ce chantier : `Expression_Besoin` ne revient pas ; aucune règle Exempleville dans le noyau ; aucun paquet Excalidraw
  ni tldraw ; la garde `schemas-t2-garde-paquets` reste verte.

## Lancement (D-272, ORCH)

- Lancé le 2026-11-26 pour les étapes **TB-1 et TB-2 seulement** (niveau 3, Fable 5.2), comme D-263 le prévoit : TB-1 et TB-2
  avant le tour du contrat des documents ; TB-3 et TB-7 à son tour (après BAO-16, BAO-13 étape 2, BAO-14 étape 4 et CH-131) ;
  les étapes suivantes ne sont pas dans cette session. Contrôle des chevauchements refait le 2026-11-26 (`check-overlaps
  --statique --chantier TABLEAU-BLANC` : aucun chevauchement) ; la session relit les numéros de ligne de cette fiche sur sa base. *(Orchestrateur, D-272.)*

## Relance 1 de TB-1 et TB-2 (relecture de niveau 3, moment A, ORCH)

Relecture indépendante de la livraison (`ea2e1e0e5` et `9219ad284`, base `98ec9185f`), moment C, niveau 3 (Fable 5.2), le
2026-11-26 : **« conforme avec réserves »**, un bloquant (B1) sans effet tant que rien n'est branché, six mineurs ; aucune
injection trouvée dans l'écriture SVG ; passage de `svg-writer.ts` exactement celui de TB-2 ; 8 mutations de la fiche rejouées,
toutes tuées. La livraison est intégrée telle quelle (rien n'est branché) ; cette relance lève B1 et les mineurs **avant TB-3**.
Arbre lu : `integ-d272` (tête `63daf2b5f`) ; numéros de ligne vérifiés sur cette tête. *(Orchestrateur, moment A, D-272.)*
Recalée le 2026-11-26 après la relecture indépendante de cette consigne (moment A, niveau 3, « prête avec corrections ») :
B-TB1 (point 1 : largeur effective de `wrapLabel`, suites d'espaces, sonde obligatoire), B-TB2 (point 2 : aucune coupe de
lignes par note), R-TB1 à R-TB5 (points 5, 7, 9 et essai de durée existant) ; constats de la consigne reproduits (mesures de la
relecture : 190 notes du cas cité en 2,54 s ; pire cas aux bornes d'environ 20 Mio). *(Orchestrateur, moment A, D-272.)*

- **Niveau 3, Fable 5.2** (borne de calcul contre un fichier venu d'un autre poste : sécurité, cas d). **UC** : aucun UC clos
  (rien n'est branché) ; prépare UC-27 et UC-16 (TB-D3). Pars de la tête de `claude/orch-sauvegarde` qui contient cette section ;
  branche `claude/tableau-blanc`. *(Orchestrateur, moment A, D-272.)*
- **Fichiers** : seulement `src/core/diagrams/whiteboard-svg.ts`, `whiteboard-model.ts`, `whiteboard-simplify.ts`,
  `tests/unit/tableau-blanc-*.test.ts`, `tests/fixtures/tableau-blanc/**` et cette fiche (journal, demandes de la session). **Aucun
  passage** : ni `model.ts`, ni `svg-writer.ts`, ni `index.ts` (TB-D8 et TB-D9 restent pour TB-3). Rien n'est branché ni exporté
  par `index.ts`. *(Orchestrateur, moment A, D-272.)*

1. **B1 (bloquant) — temps et taille bornés pour les notes.** Constat de la relecture (mesuré) : `noteLines`
   (`whiteboard-svg.ts` l. 161-173) passe chaque ligne entière du texte à `wrapLabel` (`svg-writer.ts` l. 63-92), qui la coupe
   toute avant d'appliquer la limite de lignes et recopie le reste du mot à chaque coupe ; un fichier de 3,94 Mo (1 900 notes de
   2 000 « x » sans espace, `w: 20`, `h: 2000`), admis par `encodeWhiteboard` en 61 ms, demande 25,7 s de calcul synchrone à
   `whiteboardSvg`. **Attendu** (recalé, B-TB1) : dans `noteLines`, avant `wrapLabel`, (i) les suites d'espaces de la ligne sont réduites à une
   espace (`wrapLabel` ignore déjà les mots vides : la sortie ne change pas), puis (ii) la ligne est tronquée à
   `(L + 1) × (maxLines + 1)` signes au plus (comptés par `Array.from`, comme l. 171), où `L = max(4, ⌊maxChars⌋)` est la largeur
   **effective** de `wrapLabel` (une note de `w: 20` a `maxChars` nul mais des lignes de 4 signes) ; la boucle s'arrête dès que
   `maxLines` est dépassé (déjà le cas) ; le « … » final reste garanti. Le texte rangé n'est pas touché (seul le dessin est borné).
   **Essais** (déterministes, sans mesure de durée) : (a) **sonde obligatoire** du nombre de signes reçus par `wrapLabel` à chaque
   appel, par `vi.mock` de `./svg-writer` (la mesure par le SVG rendu seul n'est pas admise : le SVG est le même avec ou sans
   troncature), sur le cas cité réduit à ce qu'un essai supporte : jamais au-delà de la borne ; (b) **sortie identique** à celle
   d'une copie de l'ancienne `noteLines` gardée dans l'essai, sur un jeu qui comprend une note de largeur 20, des suites
   d'espaces (dont `ab` + 1 500 espaces + `cd ef`, et `ab` + 20 espaces + `cd` sur une ligne permise) et des mots longs. Une
   mesure de durée du cas complet, avant et après, va **au journal** seulement (ni tolérance ni retentative). *(Orchestrateur, moment A, D-272.)*
2. **m1 — taille du SVG (recalé, B-TB2 ; choix de la coordination, technique et réversible).** Mesure de la relecture : le pire
   cas aux bornes (2 000 notes de 2 000 « & » en `w: 2000`, fichier admis de 4 140 963 octets) donne environ 20 Mio de SVG ;
   tenir une borne de 8 Mio couperait toute note à 2 lignes, contre la réponse D-263 « Oui, retours à la ligne ». **Aucune
   ligne n'est coupée** au-delà de ce que fait déjà la hauteur de la note. La session mesure le pire cas qu'elle trouve aux bornes
   du modèle (notes, textes, rectangles, tracés, flèches), déclare la borne mesurée, arrondie au Mio supérieur, en constante
   commentée de `whiteboard-svg.ts`, et la garde par un essai déterministe de taille sur ce pire cas ; l'effet d'un SVG de cette
   taille sur le PNG et l'impression est renvoyé à TB-3 et TB-6 (écrit au journal). *(Orchestrateur, moment A, D-272.)*
3. **m2 — décodage UTF-8 strict gardé par un essai.** Retirer `{ fatal: true }` (`whiteboard-model.ts` l. 296) laisse aujourd'hui
   tous les essais verts. Ajouter un cas : JSON par ailleurs valide dont un libellé porte l'octet `0xFF` (`"A\xffB"` en octets),
   refus attendu. *(Orchestrateur, moment A, D-272.)*
4. **m3 — version plus récente non entière.** Retirer `Number.isInteger` (l. 271) reste vert. Ajouter un essai
   `schemaVersion: 2.5` : refus, **sans** l'avis « format plus récent ». *(Orchestrateur, moment A, D-272.)*
5. **m4 — `simplifyPoints` borné à l'entrée.** `simplifyPoints([0,0,1e308,1e308,5,5])` rend `Infinity` (calcul de distance,
   `whiteboard-simplify.ts` l. 16-19 et l. 49-52), et `[0,0,1e6,1e6]` passe alors que le modèle le refusera. Attendu : la boucle
   l. 49-52 refuse aussi toute valeur dont la valeur absolue dépasse `DIAGRAM_LIMITS.coord` (100 000, la borne qu'emploie
   `whiteboard-model.ts` l. 74), contrôlée **sur l'entrée, avant l'arrondi**, par le `refusal` existant ; essai et mutation (R-TB3).
   *(Orchestrateur, moment A, D-272.)*
6. **m5 — exactitude des textes.** (a) En-tête de `whiteboard-svg.ts` l. 14-15 : restreindre « même depuis un modèle non
   validé » aux seuls points (un modèle non validé à positions en chaînes lève une erreur, sans injection) ; (b) demande TB-D8 :
   retirer `label` (réécrit en `labelProblem`, `whiteboard-model.ts` l. 81-85) ou le préciser, ajouter `newerFormatIn` et
   `tooBig` cités au journal. *(Orchestrateur, moment A, D-272.)*
7. **Règle CH-12 — essai de parité.** Avis de la relecture : les aides privées réécrites de `model.ts` et les mesures de
   `svg-writer.ts` sont une **dette acceptable jusqu'à TB-3** (aucun passage accordé, rien de branché ; TB-D8 et TB-D9 sont le
   premier geste de TB-3). Pour qu'elles ne dérivent pas d'ici là : un essai de parité qui présente le même défaut à
   `checkDiagram` (`model.ts`) et à `checkWhiteboard` (identifiant hostile, position non finie ou hors borne, taille hors borne,
   caractère de contrôle dans un libellé, identifiant de tâche hostile) et exige **le même message une fois le préfixe d'objet retiré** (« Nœud : » / « Élément : »), sur une forme autre qu'une
   note ; l'écart de la note (« Note : caractère de contrôle refusé. ») est nommé dans l'essai (R-TB1) ; tout autre écart voulu est
   écrit au journal avec sa raison et l'essai le nomme. Et un essai qui exige l'égalité de **chacune** des trois mesures locales de `whiteboard-svg.ts`
   (`LINE_HEIGHT`, `CHAR_W`, `MARGIN`) avec celles de `svg-writer.ts`, par un cas rendu des deux côtés : `LINE_HEIGHT` par le
   nombre de lignes dessinées d'une note de hauteur donnée ou la hauteur du fond d'un libellé de flèche (il ne sert pas au pas des
   lignes, qui vient de `textBlock`), `CHAR_W` par la coupe d'un libellé, `MARGIN` par la position du premier élément (R-TB2) ;
   si un cas rendu ne permet pas de lire une mesure, la session le dit au journal. *(Orchestrateur, moment A, D-272.)*
8. **m6** — « sortie gardée » des rouges de TB-1 et TB-2 : acceptée telle quelle (le journal dit la nature du rouge) ; pour
   cette relance, garde la sortie réelle (les lignes de vitest) de chaque rouge. *(Orchestrateur, moment A, D-272.)*
9. **TB-D5, second relevé (préparation de TB-3, rien de poussé hors fichiers attribués).** Sur une copie locale **non poussée**,
   essaie la voie proposée par la session (type d'union à part, `DiagramModel` restant étroit) et relève les erreurs par fichier par les **deux `tsc` séparés**, comme en TB-1
   (`npm run typecheck` s'arrête au premier projet en erreur, R-TB5), avec les lignes (la relecture attend `service.ts` l. 3237 et 3682, `diagram-store.ts` l. 49,
   `print-html.ts` l. 174, `model-ops.ts` l. 36, `documents.ts` l. 844 et 855 : à confirmer ou corriger) ; écris le relevé au
   journal ; ta copie locale est remise à l'état poussé avant la fin. *(Orchestrateur, moment A, D-272.)*
10. **TB-D8 et TB-D9 (réponse de la coordination, pour TB-3)** : premier geste de TB-3, avant l'union ; les aides ne sont **pas**
   exportées par `model.ts` sous leurs noms génériques (`index.ts` fait `export * from './model'`) : elles iront dans un fichier
   interne non réexporté de la zone SCHEMAS, à fixer par le moment A de TB-3. Rien à faire dans cette relance. *(Orchestrateur, moment A, D-272.)*
11. **Essai de durée existant (R-TB4).** `tests/unit/tableau-blanc-1-simplifier.test.ts` l. 87 borne une durée
   (`toBeLessThan(5000)`) : remplacée par un compte d'opérations (par exemple le nombre de distances calculées, borné en
   fonction du nombre de points), ou retirée si le reste de l'essai suffit à prouver la fin sans épuiser la pile ; dit au journal. *(Orchestrateur, moment A, D-272.)*

- **Mutations** (lettre R, chacune tuée, sortie au journal) : (R1) troncature de B1 retirée (tuée par la sonde) ; (R1b) largeur prise
  à `⌊maxChars⌋` au lieu de `L` (tuée par la comparaison à l'ancienne sortie) ; (R2) chaque ligne d'une note écrite deux fois
  (tuée par l'essai de taille) ; (R3) `{ fatal: true }` retiré ; (R4) `Number.isInteger` retiré ; (R5) garde de m4 retirée ; (R6) un message
  de `checkWhiteboard` changé (parité) ; (R7) chacune des trois mesures locales de `whiteboard-svg.ts` changée, une à une. *(Orchestrateur, moment A, D-272.)*
- **Règles** : celles de la section « Règles de la session » ci-dessus ; un seul vitest à la fois ; ni tolérance ni retentative ;
  aucune dépendance nouvelle ; ni `docs/DECISIONS.md`, ni `docs/STATUS.md`, ni le registre, ni `docs/CONTRACTS.md`.
  **Dépendances** : aucune ; aucun fichier commun avec les sessions BAO-8 en cours (4b, 4c-1, portefeuille). *(Orchestrateur, moment A, D-272.)*

## Relance 2 de TB-1 et TB-2 (relecture de niveau 3 de la relance 1, TB-D10, moment A, ORCH)

Préparée par la coordination (CTRL-5, moment A). Arbre lu : `integ-d272`, tête après `d1116af0` (relance 1 intégrée, vérifiée et
envoyée) ; numéros de ligne vérifiés sur cette tête. Relecture de la relance 1 (niveau 3) : « conforme avec réserves », aucun bloquant ;
TB-D10 accordée comme condition d'entrée de TB-3. Cette relance la remplit ; **TB-3 n'est pas dans cette session**. *(Orchestrateur, moment A, D-273.)*

- **Niveau 3, Fable 5.2** (borne de calcul contre un fichier venu d'un autre poste : sécurité, cas d). **UC** : aucun UC clos (rien
  n'est branché). Branche `claude/tableau-blanc`, depuis la tête de `claude/orch-sauvegarde` qui contient cette section. *(Orchestrateur, moment A, D-273.)*

1. **TB-D10 — temps de dessin d'une note linéaire, sans passage.** Constat (relecture de niveau 3, mesuré) : pour une largeur qui donne
   `L = 15` (note de `w: 125`, `h: 2000`, 2 000 « x »), la borne de la relance 1 ne tronque presque rien et `wrapLabel` reste
   quadratique : 475 notes en 1,73 s, environ 7 s pour 1 900 notes (extrapolé). **Attendu** : dans `noteLines`
   (`src/core/diagrams/whiteboard-svg.ts` l. 187-206), avant `wrapLabel`, tout mot de plus de `L` signes est découpé en tronçons de `L`
   signes séparés par une espace (le dernier tronçon garde le reste) ; aucune ligne de `svg-writer.ts` n'est touchée. **Sortie identique**
   à aujourd'hui pour toute note admise, prouvée par le différentiel existant de `tableau-blanc-r1-notes` étendu au cas `L = 15` et aux
   largeurs de 4 à 60 ; si une seule sortie diffère, la session **s'arrête**, garde le code d'aujourd'hui et écrit une demande. **Sonde**
   déterministe : aucun mot reçu par `wrapLabel` ne dépasse `L` signes. Mesures avant et après (cas cité de la relance 1 et cas `L = 15`,
   1 900 notes) **au journal** seulement. *(Orchestrateur, moment A, D-273.)*
2. **m-2 — durée de l'essai de taille** (`tests/unit/tableau-blanc-r1-taille.test.ts` l. 35-42) : après le point 1, mesurer sa durée
   (au journal) ; s'il dépasse encore 10 s sur la machine, réduire le cas sans perdre la borne prouvée (par exemple mesurer une note du
   pire cas et la multiplier, en le disant dans l'essai). *(Orchestrateur, moment A, D-273.)*
3. **m-3** : commentaire de `whiteboard-svg.ts` l. 45, « 33,19 Mio » → « 33,18 Mio ». *(Orchestrateur, moment A, D-273.)*
4. **TB-D11** reste ouverte (moments A de TB-3 et de TB-6) ; rien ici. *(Orchestrateur, moment A, D-273.)*

- **Fichiers** : `src/core/diagrams/whiteboard-svg.ts`, `tests/unit/tableau-blanc-*.test.ts`, `tests/fixtures/tableau-blanc/**`, cette
  fiche. Aucun passage (ni `model.ts`, ni `svg-writer.ts`, ni `index.ts`). *(Orchestrateur, moment A, D-273.)*
- **Mutations** (lettre R, suite) : (R8) découpage retiré (tué par la sonde) ; (R9) tronçons de `L + 1` signes (tué par le différentiel) ;
  (R10) dernier tronçon perdu (tué par le différentiel). Chacune tuée, sortie au journal. *(Orchestrateur, moment A, D-273.)*
- **Règles** : celles de « Règles de la session » ; un seul vitest à la fois ; ni tolérance ni retentative ; aucune mesure de durée dans
  un essai. **Dépendances** : aucune ; aucun fichier commun avec les autres sessions de D-273. *(Orchestrateur, moment A, D-273.)*
- **Recalage après la relecture indépendante de cette consigne (moment A, niveau 3, « prête avec corrections », 2026-11-27)** :
  `noteLines` est aux l. 186-205 ; la relecture a comparé 244 000 cas engendrés sans aucune différence de sortie (le découpage est
  faisable sans toucher `svg-writer.ts`). (R4.1) la sonde vaut pour un dessin fait de notes seulement ; les autres formes restent
  bornées par `labelChars` (300). (R4.2) « signes » au sens de `Array.from`, comme `splitSigns` de `svg-writer.ts` l. 57 ; un cas hors
  du plan de base dans le différentiel étendu. (R4.3) point 2 : si la durée de l'essai de taille dépasse encore 10 s après le point 1,
  la session **ne réduit pas** l'essai et écrit une demande. (R4.4) au moins un cas écrit à la main pour R9 et R10 (mot de `2L + 1`
  signes). m-3 : commentaire l. 44-45. *(Orchestrateur, moment A, D-273.)*

## TB-3, lancement (moment A, ORCH)

> **Recalage à faire au lancement (coordination)** : section écrite sur `b379be875` avec la relance 2 lue par `git show` ; la relance 2 est intégrée depuis (vague D-273) et `src/core/diagrams/whiteboard-svg.ts` a reçu 30 lignes : les numéros de ce fichier sont à recaler au lancement, après l'intégration de BAO-14 étape 4 (rang de TB-3 au contrat des documents). **Au lancement (2026-11-27)** : BAO-14 étape 4 est intégrée dans `integ-d274a` (`49a000aa5`) ; la session recale elle-même, au début, chaque numéro de ligne cité sur sa tête de départ et écrit au journal ceux qui ont bougé ; TB-3 tient le contrat des documents jusqu'à son moment C (BAO-14 garde ses fichiers de `src/core/quality/**`, sans toucher au contrat). *(Orchestrateur, moment A, D-274.)*

Préparée par la coordination (CTRL-5, moment A), relue de façon indépendante au niveau 3 (« prête avec corrections »,
corrigée). Arbre lu : `b379be875`, et `9f394e6b7` pour la relance 2 ; numéros de ligne **à relire sur la base de la session**.
La voie a été essayée sur une copie jetable hors dépôt (deux `tsc`, frontières, vitest) : elle est faisable ; la session la
refait sur sa base et garde ses preuves. *(Orchestrateur, moment A, D-274.)*

- **Lancement** : la relance 2 est intégrée (`9f394e6b7`, relue « conforme ») et c'est le tour de TABLEAU-BLANC sur le
  contrat des documents. **Rang décidé par la coordination** : après BAO-14 étape 4, **avant** BAO-13 étape 2. Branche
  `claude/tableau-blanc`, depuis la tête de `claude/orch-sauvegarde` qui contient cette section. *(Orchestrateur, moment A, D-274.)*
- **Niveau 3, Fable 5.2** : lecture d'un fichier hostile branchée sur le contrat, le service, l'impression et le PNG
  (sécurité, cas d). **UC** : prépare UC-27 et UC-16 (TB-D3 ouverte) ; aucun UC clos avant le parcours de TB-5 sur le
  produit assemblé. *(Orchestrateur, moment A, D-274.)*

**Constat vérifié** *(Orchestrateur, moment A, D-274.)*

- **Import circulaire.** `model.ts` qui importe `whiteboard-model.ts` donne au chargement `TypeError: Cannot convert
  undefined or null to object` (`whiteboard-model.ts` l. 114). De même, `svg-writer.ts` qui importe `whiteboard-svg.ts`
  plante à `whiteboard-svg.ts` l. 59. `tsc` ne le voit pas. TB-D8 et TB-D9 sont la condition du branchement.
  *(Orchestrateur, moment A, D-274.)*
- **Contrat changé dans ses types** : `documents.ts` l. 1199 et `print-html.ts` l. 52. Les lignes 452-453 et 469-470 de cette
  fiche (« aucune ligne de code ») sont remplacées par la liste ci-dessous. *(Orchestrateur, moment A, D-274.)*
- **Messages du contrat** : `diagramModelSchema` en `z.union` les dégrade (5 rouges dans `schemas-t0-contrat`) ; un
  aiguillage par `kind` les garde. *(Orchestrateur, moment A, D-274.)*
- **Libellés** : la carte et le tableau blanc comptent en unités UTF-16 (`model.ts` l. 73-77 ; `whiteboard-model.ts`
  l. 81-85), la note et l'écrivain en signes. *(Orchestrateur, moment A, D-274.)*

**Réponses de la coordination** *(Orchestrateur, moment A, D-274.)*

- **TB-D2 — confirmée, avec correction.** TB-3 part au tour de TABLEAU-BLANC (rang ci-dessus) et écrit sa ligne au journal § 8
  de `docs/CONTRACTS.md`. Cette ligne nomme le contenu admis élargi, le type de résultat de `documents.readDiagram` (l. 1199),
  le type de figure de `print-html.ts` (l. 52) et le comptage des libellés en signes (R9). Ni méthode, ni droit, ni ligne de
  `recovery-fields.ts`. *(Orchestrateur, moment A, D-274.)*
- **TB-D4 — `schemaVersion: 2` validé pour le seul tableau blanc ; mécanique remplacée.**
  - `DIAGRAM_SCHEMA_VERSION` **reste 1** ; aucune constante `DIAGRAM_V1` ; `WHITEBOARD_SCHEMA_VERSION = 2`.
  - « Plus récent » se juge **par sorte** : carte, procédure ou sorte inconnue au-delà de 1, tableau blanc au-delà de 2.
  - Raison : la règle d'origine rougissait `schemas-t1-modele` l. 59 (vérifié), `schemas-r2-ouverture` l. 26 et 32 et l'e2e
    `schemas-t2-carte-reliee` l. 330 et 340 (relevés par lecture), absents des passages.
  - Effets : une carte en v2 reste « plus récente » (comme aujourd'hui) ; un tableau blanc en v1 est refusé « un tableau blanc
    s'écrit en version 2 » ; un tableau blanc en v3 est refusé « plus récent » avec `newerFormat: 3`.
  - `newerDiagramFormat` est inchangé, et `schemas-r2-format-png` n'est pas touché.
  *(Orchestrateur, moment A, D-274.)*
- **TB-D5 — union à part ; liste amendée d'après un relevé réel.**
  - `DiagramModel` reste étroit. Types ajoutés : `AnyDiagramModel = DiagramModel | WhiteboardModel` et `AnyDiagramKind`.
  - Rendent ou acceptent l'union : `checkDiagram`, `parseDiagramBytes`, `encodeDiagram`, `diagramModelSchema`, `diagramSvg`,
    `outlineEntries` et `diagramOutline`.
  - Restent étroits, protégés par le compilateur : `diagramBounds`, `nodeBox`, `shapeOf`, `laneBands`,
    `diagramToVsdxGraph`, `emptyDiagram`, `layout.ts`, `flow.ts` et `model-ops.ts`.
  - `DIAGRAM_KINDS` et `DiagramKind` sont inchangés.
  - Relevé sur copie, voie appliquée : `tsc` node 2 erreurs, toutes deux dans des essais (`schemas-t1-ecrivains` l. 104 et
    229) ; `tsc` web **1 erreur** (phrase d'esquisse de la garde, à écrire par TB-3) ; 435 et 59 essais verts.
  *(Orchestrateur, moment A, D-274.)*
- **TB-D8 — `src/core/diagrams/model-rules.ts`, interne, non réexporté par `index.ts`.**
  - Il porte `strict`, `id`, `coord`, `size`, `refusal`, `tooBig`, `newerFormatIn(value, latest)`, `ITEM_ID_PATTERN` et
    `CONTROL`.
  - Il porte aussi, déplacées pour briser le cycle, `DIAGRAM_LIMITS`, `DIAGRAM_COLORS` (et `DiagramColor`) et
    `DIAGRAM_ID_PATTERN`, réexportées par `model.ts` **sous les mêmes noms**.
  - Il porte **une seule règle de libellé, `labelProblem`**, comptée **en signes** (`Array.from`, comme `splitSigns`). La
    carte, la procédure et le tableau blanc s'en servent : `label` de `model.ts` et `labelProblem` de `whiteboard-model.ts`
    disparaissent. Les messages actuels sont gardés, au mot près (« libellé de plus de 300 caractères »).
  - Effet nommé : un libellé de 300 signes hors du plan de base (600 unités), refusé aujourd'hui, devient admis. C'est un
    élargissement du contenu admis, écrit au journal § 8. `cleanLabel` (écran, 300 unités) reste plus strict, donc sans
    risque (R9).
  *(Orchestrateur, moment A, D-274.)*
- **TB-D9 — `src/core/diagrams/svg-parts.ts`, interne, non réexporté par `index.ts`.**
  - Il porte `PALETTE`, `INK`, `LINE`, `FONT`, `FONT_SIZE`, `LINE_HEIGHT`, `CHAR_W`, `MARGIN`, `num`, `attrs`, `el`,
    `signs`, `splitSigns`, `displayLabel`, `wrapLabel` et `textBlock`.
  - `svg-writer.ts` ne réexporte que `displayLabel` et `wrapLabel` (importés par `chart-svg.ts` l. 28 et par des essais).
    Les cinq `export` de TB-2 sortent de l'index.
  *(Orchestrateur, moment A, D-274.)*
- **Imports des fichiers du tableau blanc (B1).** Tous les `whiteboard-*.ts` importent leurs **valeurs** du noyau des schémas
  de `model-rules.ts` et `svg-parts.ts` **seulement** ; les autres `whiteboard-*.ts` restent admis entre eux. Aucune valeur
  n'est importée de `./model`, `./svg-writer`, `./outline` ni `./geometry`.
  - `borderPoint` (`whiteboard-svg.ts` l. 25) et `displayLabel` (`whiteboard-outline.ts` l. 11) passent par `svg-parts.ts`
    (`borderPoint` y est déplacé et `geometry.ts` le réexporte par son nom), ou sinon par un passage nommé dans la liste.
  - `whiteboard-simplify.ts` importe `DIAGRAM_LIMITS` de `model-rules.ts`.
  - Les imports **de types seuls** (`import type`) restent admis partout.
  *(Orchestrateur, moment A, D-274.)*
- **TB-D10 — remplie** par la relance 2 (`bf3c1a83a`, journal `9f394e6b7`, relue « conforme »), intégrée avant ce lancement.
  Sa sonde `tableau-blanc-r2-notes` (l. 19) et celle de `tableau-blanc-r1-notes` visent `svg-parts` après le déplacement de
  `wrapLabel` (R3). *(Orchestrateur, moment A, D-274.)*
- **TB-D11 — réemploi, aucun mécanisme nouveau.**
  - Impression : la borne de 20 Mio de `printHtml` refuse en le disant ; prouvé sur le pire cas de taille, dit au guide en
    TB-5.
  - PNG : `pngScaleFor` et `DIAGRAM_PNG_LIMITS` ; un essai du noyau prouve que `pngScaleFor` n'est jamais `null` sur le pire
    cas de côté.
  - La lisibilité et la mémoire de la fenêtre relèvent de TB-6.
  *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*

1. Premier geste, sans changement de comportement hors R9 : `model-rules.ts`, `svg-parts.ts` et les imports de B1. Les dessins
   des schémas restent identiques à l'octet (empreinte TB-2 `c7e2f05f…1b74b8`), les octets de la carte et de la procédure
   écrits par `encodeDiagram` aussi. *(Orchestrateur, moment A, D-274.)*
2. Aiguillage sur `kind === 'whiteboard'`, jamais par défaut, dans `checkDiagram`, `diagramModelSchema`
   (`z.unknown().transform` qui reporte les messages de la sorte, **pas** `z.union`), `diagramSvg`, `outlineEntries` et
   `diagramOutline`. « Sorte de schéma inconnue » cite les trois sortes. *(Orchestrateur, moment A, D-274.)*
3. Service : libellé « Tableau blanc » ; `.vsdx` refusé avant toute écriture, en renvoyant au SVG, au PNG ou au PDF ; SVG et
   PDF depuis la version rangée ; plan rangé comme texte de recherche. *(Orchestrateur, moment A, D-274.)*
4. État intermédiaire : un tableau blanc s'ouvre en lecture seule, avec la phrase « ce poste ne modifie pas encore les tableaux
   blancs » et son plan (`outline` de `documents.readDiagram`). La garde est posée au chargement, avant `setModel`
   (`DiagramEditor.tsx` l. 107-109). Elle remplit un état propre de lecture seule (titre et plan), pas `loadError`. *(Orchestrateur, moment A, D-274.)*
5. Index : `export * from` `./whiteboard-model`, `./whiteboard-simplify`, `./whiteboard-svg` et `./whiteboard-outline` ;
   ni `model-rules` ni `svg-parts`. *(Orchestrateur, moment A, D-274.)*

**Fichiers et passages bornés** (remplacent la liste provisoire de « Passages bornés »)

Titulaires : SCHEMAS (actif, sans session) pour `src/core/diagrams/**`, `features/diagrams/**` et `diagram-*.ts` ; COORD
(CH-131) pour `documents.ts` et `print-html.ts`.

**Annonces P-6** : la session écrit chaque passage au journal de cette fiche. La coordination recopie l'annonce au journal de
`SCHEMAS-CONSTRUCTION.md` et à celui de **BAO-16** (`BAO-16-EXPORTS-IMPRESSION.md`), titulaire de la figure « graphique » de
`print-html.ts` et des exports par `documents-exports.ts` (R13). *(Orchestrateur, moment A, D-274.)*

- **Nouveaux** : `src/core/diagrams/model-rules.ts` et `src/core/diagrams/svg-parts.ts` sont des **fichiers de SCHEMAS,
  créés par passage**. Ils n'entrent pas dans les fichiers attribués de TABLEAU-BLANC (entrée CH-256). *(Orchestrateur, moment A, D-274.)*
- **Action de la coordination avant le lancement (R7).**
  - Constat : le contrôle du moment C compare les fichiers changés aux « Fichiers attribués » de la fiche
    (`scripts/controle/overlaps-lib.mjs` l. 688-690). Chaque passage ci-dessous sortirait donc en `HORS_ATTRIBUTION`.
  - Or CH-141 ne couvre ni `diagram-store.ts`, ni `diagram-export.ts`, ni `documents.ts`, ni `print-html.ts`, ni les essais
    `schemas-*`, et CH-131 ne nomme pas TABLEAU-BLANC.
  - Il faut donc élargir CH-141 à tous les chemins de cette liste, `model-rules.ts` et `svg-parts.ts` compris, et inscrire à
    CH-131 le rang de TABLEAU-BLANC (après BAO-14 étape 4, avant BAO-13 étape 2).
  *(Orchestrateur, moment A, D-274.)*
- `src/core/diagrams/model.ts` : rien d'autre que les lignes ci-dessous ; `DIAGRAM_SCHEMA_VERSION`, `DIAGRAM_KINDS` et
  `DIAGRAM_SHAPES` sont inchangés.
  - l. 4 (commentaire) ;
  - l. 16-17 (imports de `model-rules` et de `whiteboard-model`) ;
  - l. 28-39, 54-55, 58, 60, 62, 64-85 (déplacés, réexport par nom ; `label` remplacée par `labelProblem`, R9) ;
  - l. 87-116 (libellés par la règle commune) ;
  - l. 121 (message : « Sorte de schéma inconnue », trois sortes citées) ;
  - l. 198-208 (aiguillage) ;
  - l. 210-213 (types) ;
  - l. 215, 223-227 et 247 (aides internes) ;
  - l. 236-245 (aiguillage de `checkDiagram`) ;
  - l. 253 et 269 (types rendus) ;
  - l. 283 (contrôle étroit dans `emptyDiagram`).
  *(Orchestrateur, moment A, D-274.)*
- `src/core/diagrams/svg-writer.ts` : l. 14-16 (imports) ; l. 18-98 (déplacés vers `svg-parts.ts`, réexport de `displayLabel`
  et `wrapLabel`) ; l. 167 (type et renvoi). *(Orchestrateur, moment A, D-274.)*
- `src/core/diagrams/geometry.ts` (titulaire : SCHEMAS) : **seulement** le déplacement de `borderPoint` vers `svg-parts.ts`
  (B1), puis sa **réexportation par son nom** (`export { borderPoint } from './svg-parts'`). Ses appelants (`svg-writer.ts`,
  essais) ne changent pas. Rien d'autre. Annonce P-6 au journal de cette fiche et à celui de `SCHEMAS-CONSTRUCTION.md`. *(Orchestrateur, moment A, D-274.)*
- `src/core/diagrams/outline.ts` : l. 9-11 (imports) ; l. 110 et l. 115 (type et renvoi). *(Orchestrateur, moment A, D-274.)*
- `src/core/diagrams/index.ts` : quatre lignes `export * from './whiteboard-…'`. *(Orchestrateur, moment A, D-274.)*
- `src/core/diagrams/whiteboard-*.ts` (attribués) : imports selon B1, copies retirées, `labelProblem` commun.
  *(Orchestrateur, moment A, D-274.)*
- **Non touchés** (vérifié inutile) : `vsdx.ts`, `kinds.ts`, `components/diagram/layout.ts` et `flow.ts`.
  *(Orchestrateur, moment A, D-274.)*
- `src/core/contracts/api/documents.ts` (COORD, CH-131) : l. 25, où `type AnyDiagramModel` **remplace** `type DiagramModel`
  (plus aucun autre usage dans le fichier) ; l. 1199 (`content: AnyDiagramModel`) ;
  l. 832-836 (commentaire). Ligne au journal § 8. *(Orchestrateur, moment A, D-274.)*
- `src/core/documents/print-html.ts` (COORD, CH-131) : l. 16 (import), l. 36 (commentaire), l. 52 (type). Aucune ligne de
  rendu ; `PRINT_CSP` inchangée. *(Orchestrateur, moment A, D-274.)*
- `src/backend/modules/documents/diagram-store.ts` : l. 16 et l. 28 (types). `diagram-export.ts` : l. 39 (libellé) et l. 84
  (refus `.vsdx`). *(Orchestrateur, moment A, D-274.)*
- Écran :
  - `DiagramEditor.tsx` : un état de lecture seule (près des l. 71-76 : titre et plan ; `setLoadError` n'accepte qu'un
    `ApiError`), la garde l. 107-109, son rendu près de la l. 340. Rien d'autre ;
  - `model-ops.ts` l. 36 : refus « Opération réservée à la carte et à la procédure » ;
  - `png-export.ts` l. 7 et l. 32 : type du paramètre.
  *(Orchestrateur, moment A, D-274.)*
- Essais d'autres responsables :
  - `schemas-t1-modele` l. 62 et `schemas-t0-print-figures` l. 53 : `'whiteboard'` devient `'bpmn'` ;
  - `schemas-t1-ecrivains` l. 104 et l. 229 : rétrécir le modèle relu ;
  - `schemas-r2-format-png` : non touché.
  *(Orchestrateur, moment A, D-274.)*
- Essais du chantier :
  - réécrire les deux essais « non branché », `tableau-blanc-1-modele` l. 63 et `tableau-blanc-2-ecrivains` l. 272-274
    (R2), en « branché par l'index ; formes et sortes des schémas inchangées » ;
  - `tableau-blanc-2-ecrivains` l. 9 importe de `svg-parts` ;
  - les sondes de `r1-notes` et `r2-notes` visent `svg-parts` ;
  - `tableau-blanc-r1-parite` reste en place, et ses messages ne changent pas.
  *(Orchestrateur, moment A, D-274.)*
- Partagé : `docs/CONTRACTS.md`, une ligne au journal § 8. *(Orchestrateur, moment A, D-274.)*
- **Non touchés** (vérifié) : `service.ts`, `recovery-fields.ts`, `catalog.ts`, `index.html`, `ExportActions.tsx`,
  `NewDiagramDialog.tsx`, `chart-svg.ts`, `documents-exports.ts`, `package.json` et `schemas-t2-garde-paquets`.
  *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** (sortie réelle de vitest au journal) *(Orchestrateur, moment A, D-274.)*

- `tests/unit/tableau-blanc-3-chargement.test.ts` :
  - chaque module de `src/core/diagrams` (dont `index`) est importé en premier après `vi.resetModules()` ;
  - garde statique : aucune valeur importée par un `whiteboard-*.ts` hors de `model-rules`, `svg-parts`, des autres
    `whiteboard-*` et des modules hors du dossier (B1) ;
  - garde calculée sur les clés des modules (`Object.keys` de `model-rules`, de `svg-parts` et de l'index) : aucun nom exporté
    par `model-rules` ou `svg-parts` n'est exporté par l'index, sauf `DIAGRAM_LIMITS`, `DIAGRAM_COLORS`, `DIAGRAM_ID_PATTERN`,
    `displayLabel`, `wrapLabel` et `borderPoint` (réexporté par `geometry.ts`, B1). Sont ainsi couverts, sans liste écrite à
    la main, `INK`, `LINE`, `FONT`, `FONT_SIZE`, `LINE_HEIGHT`, `CHAR_W`, `MARGIN`, `signs`, `splitSigns`, `num`, `el`,
    `attrs`, `PALETTE`, `textBlock` et les aides du modèle (R10).
  *(Orchestrateur, moment A, D-274.)*
- `tests/unit/tableau-blanc-3-format.test.ts` :
  - carte et procédure à l'octet ; SVG des schémas à l'octet ;
  - tableau blanc relu, écrit, dessiné et mis en plan par les portes communes ;
  - v1 refusé ; v3 refusé avec `newerFormat: 3` ; carte v2 « plus récente » ;
  - lecteur v1 figé (`git show 961c5dc1:src/core/diagrams/model.ts`) refusant un tableau blanc avec `newerFormat: 2` ;
  - messages du contrat identiques par l'aiguillage ;
  - `pngScaleFor` jamais `null` sur le pire cas de côté.
  *(Orchestrateur, moment A, D-274.)*
- `tests/unit/tableau-blanc-3-libelles.test.ts` (R9) : une seule règle pour la carte, la procédure et les formes du tableau
  blanc.
  - 300 signes hors du plan de base (`'😀'.repeat(300)`) admis partout ; 301 refusés avec « libellé de plus de 300
    caractères » ;
  - un caractère hors du plan de base en 300e position est compté pour un ;
  - contrôle et saut de ligne refusés comme avant.
  *(Orchestrateur, moment A, D-274.)*
- `tests/integration/tableau-blanc-3-rangement.test.ts` :
  - créer, version avec `baseVersion`, relire ; refus nommés sans écriture ; projet non modifiable refusé ;
  - SVG et PDF par le service (`%PDF-`) ; `.vsdx` refusé en français, aucun fichier ;
  - PDF au SVG de plus de 20 Mio refusé « Impression impossible : le document dépasse 20 Mio », aucun fichier.
  *(Orchestrateur, moment A, D-274.)*
- `tableau-blanc-3-deux-postes`, `-3-anonymise` et `-3-reprise` (intégration), comme dans « Résultats attendus » de TB-3 ;
  `tests/unit-web/tableau-blanc-3-lecture-seule.test.tsx` : phrase et plan montrés, `documents.saveDiagramVersion` jamais
  appelé. *(Orchestrateur, moment A, D-274.)*
- Gardés verts : les 21 fichiers `schemas-*` et tous les `tableau-blanc-*`. e2e sur le produit assemblé :
  `schemas-t2-carte-reliee`, `schemas-t3-procedure` et `schemas-t4-exports`. Ils prouvent la non-régression des schémas, pas
  le tableau blanc. *(Orchestrateur, moment A, D-274.)*

**Mutations** (lettre T, chacune tuée, sortie au journal) *(Orchestrateur, moment A, D-274.)*

- (T1) renvoi de `diagramSvg` retiré : `-3-format`.
- (T2) `z.union` : `schemas-t0-contrat`.
- (T3) seuil commun 2 : `schemas-t1-modele` l. 59.
- (T4) refus `.vsdx` retiré : `-3-rangement`.
- (T5) `whiteboard-model.ts` importe de nouveau `./model` : `-3-chargement`.
- (T6) `num` réexporté par l'index : `-3-chargement`.
- (T7) garde de lecture seule retirée : `-3-lecture-seule`.
- (T8) renvoi de `outlineEntries` retiré : `-3-format` et `-3-anonymise`.
- (T9) `labelProblem` compté en unités UTF-16 : `-3-libelles`, cas hors du plan de base.
- (T10) sonde de `r2-notes` laissée sur `svg-writer` : `r2-notes`, aucun appel relevé.
- (T11) `whiteboard-outline.ts` importe `displayLabel` de `./svg-writer` : garde statique de `-3-chargement`.

**Règles et dépendances** *(Orchestrateur, moment A, D-274.)*

- Règles : celles de « Règles de la session » ; un seul vitest à la fois ; aucune mesure de durée dans un essai ; aucune
  dépendance nouvelle ; ni `DECISIONS.md`, ni `STATUS.md`, ni le registre. Tout changement hors des chemins de CH-141 élargi
  (R7) passe par une demande. *(Orchestrateur, moment A, D-274.)*
- Dépendances : relance 2 intégrée ; BAO-14 étape 4 intégrée ; aucune session ouverte en même temps sur `documents.ts`,
  `print-html.ts`, `src/core/diagrams/**` ou `features/diagrams/**` ; BAO-13 étape 2 attend l'intégration de TB-3.
  ANALYSES-DESSIN n'en touche aucun et peut tourner en même temps. *(Orchestrateur, moment A, D-274.)*

**Limites** (au journal et au guide en TB-5) (R14) *(Orchestrateur, moment A, D-274.)*

- Impression : un tableau blanc dont le SVG dépasse 20 Mio ne s'imprime pas (refus nommé) ; le SVG et le PNG restent possibles.
- PNG : réduit jusqu'à 1/25 pour un dessin aux bornes ; lisibilité non prouvée avant TB-6.
- `.vsdx` : jamais pour un tableau blanc.
- En équipe : tous les postes doivent être à jour. Un poste ancien lit un tableau blanc comme « plus récent » (lecture
  seule) et refuse un appel repris qui en porte un.
- Libellés : 300 signes ; l'écran en coupe à 300 unités, ce qui est plus strict.
- Rien n'est modifiable avant TB-5 : lecture seule.

**TB-4 à TB-6** : niveau 1, après l'intégration de TB-3, chacun avec son moment A, hors du contrat des documents. TB-5 élargit
`kinds.ts` (`AnyDiagramKind`) et `NewDiagramDialog.tsx` (`emptyWhiteboard`) et remplace la garde par le renvoi vers
`WhiteboardEditor`. TB-6 tranche TB-D11 côté fenêtre (PNG réduit, SVG de 34 Mio en `data:`), par e2e.
*(Orchestrateur, moment A, D-274.)*
```

## TB-4, lancement (moment A, ORCH)

- **Niveau 1 : Opus 5.5, effort moyen.** Raison : écran ; aucun droit, aucune donnée personnelle, aucune méthode nouvelle ; consomme le
  modèle (TB-1) et l'écrivain (TB-2) déjà durcis et branchés (TB-3). Branche `claude/tableau-blanc-4`, partie de `3147df9d7` (branche
  `claude/orch-sauvegarde`). *(Orchestrateur, moment A, D-274.)*
- **UC (TB-D3 tranchée par la coordination, simple traçabilité)** : le tableau blanc sert UC-27 (versions, recherche, archivage par le
  rangement des schémas) et UC-16 (note reliée à une tâche). TB-4 n'en clôt aucun. *(Orchestrateur, moment A, D-274.)*

**Attendu** : le texte de « **TB-4 — canevas du tableau blanc (niveau 1)** » (section « Résultats attendus » de cette fiche), tel quel :
fichiers nouveaux, outils, opérations pures revalidées par le noyau, essais, mémoire de l'annulation. En plus : *(Orchestrateur, moment A, D-274.)*
1. **Rien n'est branché à l'écran** : la garde de lecture seule de TB-3 dans `src/renderer/features/diagrams/DiagramEditor.tsx`
   (l. 111-113 et 365-367) reste ; l'éditeur et la création viennent avec TB-5. Le canevas est essayé seul (unit-web).
2. **Réemploi (CH-12)** : la brique et ses aides de `src/renderer/components/diagram/` (`DiagramCanvas.tsx`, `flow.ts`, `layout.ts`),
   les jetons `--diagram-…` ; la validation du noyau (`src/core/diagrams/whiteboard-model.ts`, bornes et structure) appelée par chaque
   opération, jamais recopiée. **Aucun paquet nouveau** ; s'il en manque un : demande à la coordination, pas d'ajout.
3. Les bornes des tracés sont celles du modèle (TB-1) ; un tracé coupé le dit (texte sous le canevas, pas de console).

**Fichiers** : ceux de « Fichiers attribués » de cette fiche qui sont nommés par TB-4 (`src/renderer/components/diagram/whiteboard-*`,
`whiteboard.css`, `src/renderer/features/diagrams/whiteboard-ops.ts`), essais `tests/unit-web/tableau-blanc-4-*.test.ts(x)`, cette fiche
(journal). Ni `src/core/diagrams/**` (demande s'il faut), ni `DiagramEditor.tsx`, ni e2e (TB-5). *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** : ceux de TB-4 (`tableau-blanc-4-operations`, `tableau-blanc-4-trace`, `tableau-blanc-4-annulation`) ;
`npm run typecheck`, `npm run lint:boundaries` (dont `scripts/dependency-scopes.mjs` : `@xyflow/react` seulement sous
`src/renderer/components/diagram/`). **Mutations** : opération qui ne revalide pas par le noyau ; tracé non borné ; annulation qui copie
les listes de points (mesure de la mémoire). Chacune tuée. Rejouer `tableau-blanc-*`, `schemas-*` (unit-web). *(Orchestrateur, moment A, D-274.)*

**Corrections de la relecture du moment A (niveau 2, « prête avec corrections ») — elles priment sur le texte ci-dessus** *(Orchestrateur, moment A, D-274.)*
1. **Essais en `.ts` seulement** : `tests/helpers/config-essais.mts` l. 10 ne prend aucun `*.test.tsx`, et il n'y a ni jsdom ni happy-dom
   (TB-D13). La logique pure (`whiteboard-ops.ts`, `whiteboard-flow.ts`, et la logique du crayon dans un fichier `.ts`, par exemple
   `src/renderer/components/diagram/whiteboard-ink-points.ts`) est essayée par `.test.ts` ; le composant, au mieux par
   `renderToStaticMarkup` (modèle : `tableau-blanc-3-lecture-seule.test.ts`). Le geste réel à la souris reste à l'e2e de TB-5 (dit au journal).
2. **Partage des tracés** : `checkWhiteboard` rend une copie neuve (`whiteboard-model.ts` l. 238-246). Chaque opération l'appelle **pour
   valider seulement**, convertit le refus (message du noyau sans le préfixe « Schéma refusé : », comme `finish` de `model-ops.ts`) et
   **rend `next`** (copie superficielle, tracés non touchés gardés par référence) ; jamais `parsed.data` dans la pile d'annulation. Preuve
   principale de `tableau-blanc-4-annulation` : identité (`===`) des tracés non touchés sur les 50 états ; la mesure de mémoire n'est
   qu'une borne large.
3. **Annulation** : fonction pure dans `whiteboard-ops.ts` (`WHITEBOARD_UNDO_MAX = 50`, `pushUndo(stack, base)`), commentaire qui renvoie
   à `UNDO_MAX` de `DiagramEditor.tsx` l. 32 (même valeur voulue) ; TB-5 l'appellera. `DiagramEditor.tsx` n'est pas touché.
4. **Réemploi nommé (CH-12)** : `whiteboardNodeBox`, `WHITEBOARD_DEFAULT_SIZE`, `WHITEBOARD_STROKE_PX` (`whiteboard-svg.ts`),
   `WHITEBOARD_LIMITS`, `noteTextProblem`, `roundCoord`, `simplifyPoints`, `WHITEBOARD_SIMPLIFY_TOLERANCE`, `cleanLabel` (`model-ops.ts`
   l. 20) : aucune taille, épaisseur ni règle de note recopiée. **Identifiants** : `freeId` (`model-ops.ts` l. 47) est privé ; s'il faut un
   identifiant libre commun aux éléments et aux tracés, **ne pas le recopier** : demander le mot `export` devant `freeId` (passage d'un
   mot, comme TB-2) et attendre la réponse. Type de résultat propre au `WhiteboardModel`, de même forme qu'`OpResult` (`ok`, `model`,
   `selected`, `message`). **`whiteboard.css`** (essai `tests/unit/schemas-t2-garde-paquets.test.ts`) : ni `#rrggbb`, ni `rgb(`, ni `url(`,
   ni `@import` ; seulement des `var(--diagram-…)` existants ; aucun jeton nouveau dans `styles.css` (18 jetons exigés) ; importations
   externes limitées à `@dagrejs/dagre`, `@xyflow/react`, `@xyflow/react/dist/style.css` ; ni `innerHTML`, ni `fetch(`, ni adresse, ni
   appel de méthode dans ce dossier.
5. **Bornes** (`WHITEBOARD_LIMITS`) : points bruts ≤ `rawPoints` (couper **avant** de simplifier) ; après simplification ≤
   `pointsPerStroke` (couper aussi **après**) ; ≤ `strokes` tracés ; ≤ `totalPoints` en tout. Un tracé qui ferait dépasser le total est
   coupé ou refusé par le message du noyau, jamais rangé ; la phrase est rendue à l'appelant (texte sous le canevas, rien en console).
   Mutation « tracé non borné » : un essai par borne ; essai : suite de pointeurs → tracé arrondi au dixième.
6. Essai de plus : `tableau-blanc-4-flux.test.ts` (un élément donne un nœud de la bonne taille ; une flèche relie deux éléments ; aucun
   format de la brique n'est rangé). Garde de TB-3 : `DiagramEditor.tsx` l. 111-116 et à partir de l. 365.

## TB-5, lancement (moment A, ORCH)

- **Niveau 1 : Opus 5.5, effort moyen.** Raison : écran et parcours ; aucun droit, aucune méthode nouvelle. Branche `claude/tableau-blanc-5`,
  partie de la tête de `claude/orch-sauvegarde` (`e4c38735c` ou plus récente : TB-4 intégrée). **UC** : UC-27, UC-16 (TB-D3). *(Orchestrateur, moment A, D-274.)*
- **Attendu** : le texte de « **TB-5 — éditeur, création et parcours (niveau 1)** » (section « Résultats attendus »), tel quel. En plus : *(Orchestrateur, moment A, D-274.)*
  1. **TB-D17 accordée** : le mot `export` devant `freeId` (`src/renderer/features/diagrams/model-ops.ts` l. 45, passage d'un mot) ;
     l'identifiant libre d'un élément ou d'un tracé du tableau blanc prend en compte les identifiants des éléments **et** des tracés.
  2. **TB-D18 accordée** : le mot `export` devant `ARIA_FR` (l. 21) et `useColorMode` (l. 37) de
     `src/renderer/components/diagram/DiagramCanvas.tsx` (passage de deux mots) ; boutons de zoom (`Controls`) et thème par réemploi.
     Le libellé d'attribution du tableau blanc (`whiteboard-canvas.tsx` l. 43) reste le sien.
  3. **Écran comme l'export** (relecture de TB-4, R1) : `src/core/diagrams/whiteboard-svg.ts` exporte la règle de couleur par défaut
     d'une note (aujourd'hui l. 234 : note → jaune, sinon neutre) sous une fonction nommée, et `NOTE_PADDING` (l. 54) ;
     `whiteboard-flow.ts` et `whiteboard.css` les emploient : note jaune par défaut, texte d'une note centré en hauteur, élément « texte »
     aligné à gauche. Essai : un même modèle donne les mêmes couleurs et le même alignement à l'écran (rendu statique) et à l'export.
  4. **Garde de lecture seule de TB-3** (`src/renderer/features/diagrams/DiagramEditor.tsx` l. 111-116 et le bloc à partir de l. 365) :
     remplacée par le renvoi vers `WhiteboardEditor` (passage). « Tableau blanc » est proposé dans « Nouveau schéma »
     (`src/renderer/features/diagrams/NewDiagramDialog.tsx`, passage).
  5. Relecture de TB-4 : R3 — l'éditeur remet `notice` à `null` après un tracé réussi ; R2 — le guide dit que les lignes vides aux deux
     bouts d'une note sont retirées.
  6. Thèmes : jetons `--diagram-…` réemployés ; `tests/unit/schemas-t2-garde-paquets.test.ts` reste vert sans changement (s'il faut un
     jeton nouveau : demande au coordinateur, pas d'ajout).
- **Fichiers** : `src/renderer/features/diagrams/WhiteboardEditor.tsx` (nouveau), `src/renderer/features/diagrams/whiteboard-*.ts`,
  `src/renderer/components/diagram/whiteboard-*`, `whiteboard.css`, `src/core/diagrams/whiteboard-svg.ts` (exports du point 3) ;
  passages (CH-276) : `model-ops.ts` (un mot), `DiagramCanvas.tsx` (deux mots), `DiagramEditor.tsx` (garde → renvoi),
  `NewDiagramDialog.tsx` (la sorte « Tableau blanc ») ; guide (sous-section « Le tableau blanc » dans « Les schémas », ajouts seuls) ;
  essais `tests/unit-web/tableau-blanc-5-*.test.ts` (`.ts` seulement), `tests/e2e/tableau-blanc-5-parcours.spec.ts`, cette fiche. *(Orchestrateur, moment A, D-274.)*
- **Essais, rouges d'abord** : ceux de TB-5 ; e2e sur le produit construit (`node scripts/build.mjs`, puis
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/tableau-blanc-5-parcours.spec.ts`) ; rejouer `tableau-blanc-*`,
  `schemas-*` (unité, intégration, unit-web, e2e). **Mutations** : renvoi vers l'ancien éditeur remis ; couleur par défaut recopiée au lieu
  de la fonction exportée ; collage d'image accepté. Chacune tuée. *(Orchestrateur, moment A, D-274.)*

**Corrections de la relecture du moment A (niveau 2, Sonnet 5.5, « prête avec corrections ») — elles priment sur le texte ci-dessus ; les décisions de la coordination qui suivent priment sur elles** *(Orchestrateur, moment A, D-274.)*

**1. Essais existants qui deviennent rouges sans être listés (bloquant).**
- `tests/unit-web/tableau-blanc-3-lecture-seule.test.ts` rougit. Il attend `data-testid="diagram-whiteboard-readonly"` et le plan en lecture seule (l. 131-165), donc rouge dès que la garde devient un renvoi. Il n'est pas dans « Fichiers » (seuls `tableau-blanc-5-*` le sont).
- `tests/e2e/schemas-t2-carte.spec.ts` rougit sur le produit construit, l. 327-336. Il exige que les morceaux portant React Flow soient exactement `['DiagramCanvas','layout']` et qu'il y ait une seule feuille `DiagramCanvas*.css`. Un `WhiteboardEditor` qui charge `whiteboard-canvas.tsx` fait apparaître un troisième morceau ou une autre feuille.
- Les essais de SCHEMAS qui figent `DiagramEditor` ou `NewDiagramDialog` ne rougissent pas. Aucun essai unit ni unit-web ne les importe en dehors de TB-3. `schemas-t2-garde-paquets` reste vert, à trois conditions : l'éditeur n'importe la brique que depuis `components/diagram/`, les sources n'ont ni `fetch` ni URL ni couleur en dur, et la liste fermée `EXPECTED_CALLS` n'est pas élargie (le point 6 de la consigne tient donc). Les e2e `schemas-t2-carte`, `schemas-t3-procedure` et `schemas-t2-carte-reliee` cherchent les radios par nom et n'en comptent aucune. Le radio « Tableau blanc » ajouté ne les gêne pas s'il est placé après « Procédure ». `schemas-t2-carte` l. 77 attend « Carte d'idées » cochée par défaut.
  - Texte à ajouter dans « Fichiers » : « passages (CH-276) élargis : `tests/unit-web/tableau-blanc-3-lecture-seule.test.ts` (les deux essais sur la garde remplacés par le renvoi, l'essai « une carte d'idées garde son éditeur » inchangé) ; `tests/e2e/schemas-t2-carte.spec.ts` l. 327-336 (liste des morceaux et feuille attendues, mise à jour avec le morceau du tableau blanc, sans rien relâcher de la vérification « aucun code évalué, aucune requête ») ». Cela suppose d'élargir CH-276 à ces deux fichiers, ou une ligne CH-141 (tests `tableau-blanc-*` et `schemas-*`).
  - Ajouter à « Essais » : « rejouer `schemas-t2-carte.spec.ts` en entier après le changement ».

**2. `kinds.ts` oublié (bloquant).**
- `NewDiagramDialog.tsx` ne peut pas proposer « Tableau blanc » sans toucher `src/renderer/features/diagrams/kinds.ts`. `DiagramKindChoice.kind` et `DIAGRAM_KIND_LABELS` sont typés `DiagramKind`, qui n'inclut pas `whiteboard`. Le dialogue appelle `emptyDiagram(kind: DiagramKind, …)` (l. 36) et doit appeler `emptyWhiteboard()` pour la nouvelle sorte.
- La fiche prévoit déjà ce passage (l. 438-439 : « TB-5 : l. 12-15, une entrée »), mais ni « Fichiers » ni CH-276 ne le nomment.
  - Remplacer `NewDiagramDialog.tsx` (la sorte « Tableau blanc »)` par `NewDiagramDialog.tsx` (la sorte « Tableau blanc » : contenu vide par `emptyWhiteboard`) et `kinds.ts` (une entrée dans `DIAGRAM_KIND_CHOICES`, type de `kind` élargi à `AnyDiagramKind`, clé `whiteboard` dans `DIAGRAM_KIND_LABELS`)`, et ajouter `kinds.ts` à CH-276 (colonne des fichiers).

**3. `NOTE_PADDING` et `whiteboard.css` (point 3, flou).**
- Une feuille CSS ne peut pas « employer » une constante TypeScript. `whiteboard.css` l. 71 écrit aujourd'hui `padding: 8px 10px` en dur, soit une copie, ce que CH-12 interdit.
  - Remplacer `whiteboard-flow.ts et whiteboard.css les emploient` par `whiteboard-flow.ts les emploie (le remplissage d'une note passe au nœud en style en ligne, tiré de NOTE_PADDING ; whiteboard.css n'écrit plus de valeur de remplissage ni de couleur par défaut propre à la note)`.
  - Ajouter un essai : le remplissage et la couleur de l'écran viennent des exports du noyau, avec la mutation « valeur recopiée » déjà prévue.

**4. Guide : « ajouts seuls » contredit le contenu.**
- `docs/guide/04-projets-vues.md` l. 1358-1361 liste deux sortes de schémas, et l. 1371-1372 dit « Carte d'idées ou Procédure ».
  - Remplacer `(ajouts seuls)` par `(sous-section nouvelle ; plus les deux phrases l. 1358-1361 et l. 1371-1372, qui nomment les sortes, et la liste « Limites à connaître » l. 1463)`.

**5. Jetons (point 6 contre le texte « tel quel »).**
- Le texte de TB-5 demande `tableau-blanc-5-jetons.test.ts`, mais le point 6 interdit tout nouveau jeton et `styles.css` n'est pas dans « Fichiers ». L'essai garde son sens, car `schemas-t2-garde-paquets` compte exactement 18 jetons `--diagram-` définis deux fois.
  - Ajouter au point 6 : « l'essai `tableau-blanc-5-jetons` ne vérifie alors que ceci : chaque `var(--…)` des feuilles du tableau blanc est défini dans `styles.css` ; aucun jeton `--whiteboard-` créé ».

**6. Précisions de TB-D17, TB-D18, TB-D15, du renvoi et du chargement.**
- TB-D17 : l'`export` seul ne fait pas « prendre en compte les éléments et les tracés ». Cette règle vient de `newWhiteboardId(model)`, une aide de `whiteboard-ops.ts` décrite par TB-D17.
  - Remplacer `l'identifiant libre … prend en compte les identifiants des éléments **et** des tracés.` par `… ; `whiteboard-ops.ts` ajoute `newWhiteboardId(model)` (freeId sur l'union des identifiants des éléments et des tracés) et son commentaire d'en-tête (l. 13) est corrigé.`
- TB-D18 demandait trois exports, dont `ATTRIBUTION_LABEL`. La consigne n'en accorde que deux (ARIA_FR et useColorMode) et dit que l'attribution « reste le sien ». C'est cohérent, mais à écrire comme tel dans le journal (« TB-D18 : accordée pour deux noms sur trois »).
- TB-D15 (exports à l'écran) renvoie « au moment A de TB-5 ». La consigne dit « réemploi d'`ExportActions` » sans trancher `.vsdx`.
  - Ajouter au point 4 : « exports : `ExportActions` avec `formats` sans `.vsdx` (TB-D15, `.vsdx` non proposé, comme l'attend la fiche l. 587-588) ».
- Renvoi dans `DiagramEditor` : préciser s'il passe la lecture déjà faite ou s'il relit. Je propose « passe `documentId` et la lecture déjà obtenue à `WhiteboardEditor`, sans seconde lecture ». Charger `WhiteboardEditor` ou `whiteboard-canvas` en `lazy`, comme `DiagramCanvas` (`DiagramEditor.tsx` l. 29).
- `ExportActions.tsx` importe `exportFileName` depuis `DiagramEditor.tsx`. Si `DiagramEditor` importe `WhiteboardEditor`, qui importe `ExportActions`, on obtient un cycle. Demander que `WhiteboardEditor` n'importe pas `ExportActions` d'une manière qui ferme le cycle, ou que `exportFileName` soit déplacé dans un fichier permis. Si le cycle est accepté, l'écrire au journal.

**7. E2E faisable ?**
- Oui. `ongletProjet` et le modèle de `schemas-t2-carte.spec.ts` (création, `api()`, `seen.requests` / `violations` / `errors`, Alt + N, Ctrl + S) suffisent. Le tracé à la souris passe par `page.mouse` sur le calque `whiteboard-ink`. Pour le collage refusé, reprendre `onPasteCapture` (`DiagramEditor.tsx` l. 327 et 403).
- Proposé : écrire `ongletProjet(page, 'Schémas', { exact: true })`, comme les autres e2e.
- Ajouter qu'après la création le test lit `documents.readDiagram` avec `kind === 'whiteboard'` et `schemaVersion === 2`, et qu'il vérifie le contenu rouvert par le plan.

**Décisions de la coordination** *(Orchestrateur, moment A, D-274.)*
- CH-276 élargi : `src/renderer/features/diagrams/kinds.ts` (une entrée, type élargi, clé `whiteboard`),
  `tests/unit-web/tableau-blanc-3-lecture-seule.test.ts` (essais de la garde remplacés par le renvoi),
  `tests/e2e/schemas-t2-carte.spec.ts` l. 327-336 (liste des morceaux et feuille attendues, sans rien relâcher d'autre) ; guide 04 selon la
  correction 4.
- Renvoi : `DiagramEditor` passe `documentId` et la lecture déjà faite à `WhiteboardEditor`, chargé en `lazy` ; pas de cycle d'import :
  si `exportFileName` doit bouger, demande au coordinateur.
- Exports : `ExportActions` sans `.vsdx` (TB-D15). TB-D18 accordée pour deux noms sur trois (l'attribution du tableau blanc reste la
  sienne). Mutations de plus : « note ouverte sans renvoi », « remplissage recopié ».

## TB-6, lancement (moment A, ORCH)

- **Niveau 1 : Opus 5.5, effort moyen.** Raison : aucun code de rendu nouveau ; e2e sur le produit assemblé. Branche
  `claude/tableau-blanc-6`, partie de la tête de `claude/orch-sauvegarde` donnée au lancement (TB-5 intégrée). *(Orchestrateur, moment A, D-274.)*
- **Attendu** : le texte de « **TB-6 — exports sur le produit assemblé (niveau 1)** », tel quel. **TB-D11 tranchée** (au plus prudent,
  réemploi) : un tableau blanc dont le côté dépasse `DIAGRAM_PNG_LIMITS.maxSide` est réduit par le mécanisme existant des schémas, jamais
  par un mécanisme nouveau ; la phrase de réduction est celle des schémas ; le SVG très grand (34 Mio) est servi par le chemin existant, et
  sa limite est dite au guide. *(Orchestrateur, moment A, D-274.)*
- **Fichiers** : `tests/e2e/tableau-blanc-6-exports.spec.ts`, `tests/fixtures/tableau-blanc/**`, guide (« Le tableau blanc », limites de
  l'export), cette fiche. Aucun fichier de `src/` ; si un défaut d'export apparaît, demande au coordinateur avec l'essai rouge, pas de
  correction hors liste. *(Orchestrateur, moment A, D-274.)*
- **Essais** : l'e2e sur le produit construit (`node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
  tests/e2e/tableau-blanc-6-exports.spec.ts`), rejoué deux fois de suite ; rejouer `tableau-blanc-5-parcours`, `schemas-t4-exports`. *(Orchestrateur, moment A, D-274.)*

**Corrections de la relecture du moment A (niveau 2, Sonnet 5.5, « prête avec corrections ») — elles priment sur le texte ci-dessus ; les décisions de la coordination qui suivent priment sur elles** *(Orchestrateur, moment A, D-274.)*

1. **Fichier du guide non nommé** (point 2). Dans « Fichiers » :
   - Remplacer : `guide (« Le tableau blanc », limites de l'export)`
   - Par : `docs/guide/04-projets-vues.md (sous-section « Le tableau blanc » > « Limites » seulement, l. 1480-1495 ; ni la section « Exporter », ni la liste des sortes)`
   - Raison : sans chemin, la session peut toucher ailleurs. Le guide est lu par les essais de texte (liste de 25 fichiers au journal TB-5) : demander de les rejouer après modification, ou de dire lesquels.

2. **Le cas 34 Mio est ambigu et risqué** (point 3 de l'orchestrateur et point 6).
   - Phrase actuelle : « le SVG très grand (34 Mio) est servi par le chemin existant, et sa limite est dite au guide ».
   - Deux mécanismes différents sont mélangés. Le SVG exporté par le service ne passe pas par la fenêtre. En revanche, le PNG charge ce SVG de 34 Mio dans `new Image()` via `data:...encodeURIComponent` (`png-export.ts:41`), ce qui peut dépasser 100 Mo de chaîne, avec une réduction au 1/25 sur 200 159 × 202 048. Le journal TB-3 (l. 1940-1942) dit que lisibilité et mémoire « relèvent de TB-6 ».
   - Remplacer par : « Deux cas à l'e2e. (i) Tableau blanc de quelques éléments dont le dessin dépasse 16 384 points de côté (deux notes éloignées d'environ 17 000 points) : PNG réduit, dimensions relues = `pngSize(drawing, 1/d)` et phrase `PNG_REDUCED` affichée. (ii) Pire cas de `tests/unit/tableau-blanc-r1-taille.test.ts` (34 Mio ; reprendre sa construction dans la fixture) : exporter en SVG (octets écrits relus) puis en PNG. Les deux issues sont acceptées si elles sont dites : un PNG réduit relu, ou la phrase `PNG_TOO_LARGE` / le message du service, sans plantage de la fenêtre ni erreur de console. Le résultat observé est écrit au journal et au guide. Une fenêtre qui plante ou se fige est un défaut à remonter avec l'essai rouge, non corrigé. »
   - Sans cette précision, un échec du cas (ii) laisse la session sans règle, et rien de `src/` ne pourrait le corriger.

3. **Limite d'impression de 20 Mio non demandée à l'e2e** (point 2).
   - TB-3 (l. 1938-1939) et TB-D11 (l. 890-891) disent « dit au guide en TB-5 ». Or le guide actuel (l. 1480-1495) ne contient pas la limite de 20 Mio à l'impression ni la réduction du PNG propre au tableau blanc.
   - Ajouter dans « Attendu » : « le guide dit : (1) un tableau blanc très grand ne s'imprime pas en PDF au-delà de 20 Mio (phrase : « Impression impossible : le document dépasse 20 Mio. Réduisez le contenu, puis recommencez. »), le SVG reste exporté ; (2) le PNG est réduit, comme celui des schémas ».
   - L'e2e de refus d'impression sur le pire cas est facultatif (il coûte cher). Si la session l'écarte, le dire au journal.

4. **Précision du PDF « figure puis plan »**. Reprendre en toutes lettres : « chaque texte de note paraît au moins deux fois (figure, plan) ; `paths > 10` ; au moins un tracé au crayon ». Un tableau blanc sans tracé n'aurait pas assez de chemins, et `pdf.paths` ne distingue pas les notes des tracés. La fixture doit donc contenir des notes, un tracé, au moins deux lignes dans une note et une flèche. Un modèle comme celui de `tests/fixtures/tableau-blanc/models.ts` convient : le dire.

5. **Rejeu** (point 4). Ajouter à « Essais » les essais qui rougiraient si le guide change : `npx vitest run tests/unit-web/tableau-blanc-5- ` plus les essais qui lisent `docs/guide/04-projets-vues.md` (`grep -l 04-projets-vues tests`). Aucun essai existant ne rougit à cause d'un nouvel e2e ou d'une nouvelle fixture : le registre n'impose rien de plus.

6. **Mutations** (point 6). La consigne n'en demande aucune, alors qu'une preuve par mutation est la règle des tranches précédentes. Ajouter : « Prouver que l'e2e mord par deux mutations locales, remises ensuite et vérifiées par `cmp` : (M1) `pngScaleFor` forcé à 1 dans `png-export.ts`, qui doit rendre rouge le cas de réduction ; (M2) `FORMATS` du `WhiteboardEditor` sans filtre `.vsdx`, qui doit rendre rouge l'absence du bouton. Ces fichiers de `src/` sont modifiés pour l'essai seulement, remis avant tout commit. »
   - C'est la seule exception au « aucun fichier de `src/` », à écrire expressément pour éviter qu'elle soit lue comme une violation.

7. **Mineur** : « rejoué deux fois de suite » se lit comme deux lancements. Dire « deux lancements consécutifs, sans modification entre eux, chacun avec `1 passed` ».

## Journal

### 2026-11-26 — session TB-1 et TB-2 (D-272) : mise en route

- **Base** [résultat vérifié] : `git rev-parse HEAD origin/claude/scr-integration` → `98ec9185f` deux fois ; branche
  `claude/tableau-blanc`.
- **Machine** [résultat vérifié] : `node_modules` présent (Node 22.23.5, `zod` 4.6.7) ; `node scripts/ensure-electron.mjs` →
  « Binaire d'Electron déjà prêt » ; `build/one/linux-x64` et `build/access` (deux `.jar`) présents ; `bwrap --version` →
  « bubblewrap 0.9.0 ».
- **Contrôle** [résultat vérifié] : `node scripts/controle/check-overlaps.mjs --statique --chantier TABLEAU-BLANC` →
  « Verdict : aucun chevauchement trouvé » ; `git log --all --oneline -S"whiteboard" -- src` → aucune ligne.
- **Numéros de ligne de la fiche relus sur la base** [résultat vérifié] : `model.ts` (l. 20, 28-39, 47, 50, 54, 58, 60, 62,
  73-77, 101-102, 118-127, 121, 132, 152, 172, 185-191, 198-208, 223-233, 239, 253-263, 269-274, 282-289), `svg-writer.ts`
  (l. 19, 37, 40, 46, 49, 63, 94, 167, 177-179), `geometry.ts` (l. 17-18, 30, 66), `src/core/documents/xml.ts` l. 176 : **aucun
  n'a bougé** ; `outline.ts` l. 110, 111 et 115 de même. Les autres fichiers cités (écran, service, contrat) ne sont pas
  touchés par TB-1 et TB-2 : non relus ici.

### 2026-11-26 — TB-1 : modèle pur du tableau blanc, non branché

**UC** : aucun UC clos (modèle non branché, aucun écran, aucun rangement) ; prépare UC-27 et UC-16 (TB-D3, toujours ouvert).

**Fichiers (tous nouveaux, tous attribués).** `src/core/diagrams/whiteboard-model.ts`, `src/core/diagrams/whiteboard-simplify.ts`,
`tests/unit/tableau-blanc-1-modele.test.ts`, `tests/unit/tableau-blanc-1-note-lignes.test.ts`,
`tests/unit/tableau-blanc-1-simplifier.test.ts`, `tests/fixtures/tableau-blanc/models.ts`. Aucun fichier existant modifié ;
`src/core/diagrams/index.ts` non touché (un essai garde que l'index n'exporte rien du tableau blanc et que
`DIAGRAM_SHAPES` et `DIAGRAM_KINDS` n'ont pas changé).

**Forme arrêtée [proposition de la fiche appliquée ; chaque choix est réversible].**
- Racine stricte : `{ schemaVersion: 2, kind: 'whiteboard', nodes, edges, strokes }`, les trois listes **obligatoires** (octets
  écrits toujours dans le même ordre). Aucun `lanes`, aucun `images` (TB-7) : clé inconnue refusée.
- Élément (`nodes`) : `{ id, label, shape, color?, x, y, w?, h?, itemId? }` ; `shape` **obligatoire**, dans
  `WHITEBOARD_SHAPES = ['rect', 'ellipse', 'diamond', 'note', 'text']` ; ni `parent` ni `lane`. Identifiants, couleurs,
  positions (±100 000), tailles (20 à 2 000), libellé (300 caractères, aucun caractère de contrôle) : bornes et listes de
  `model.ts` réemployées (`DIAGRAM_LIMITS`, `DIAGRAM_COLORS`, `DIAGRAM_ID_PATTERN`).
- Flèche (`edges`) : `{ from, to, label? }` entre deux **éléments** présents et distincts ; pas de doublon dans le même sens
  (deux sens opposés admis) ; une flèche ne vise jamais un tracé.
- Tracé (`strokes`) : `{ id, color, width, points, arrow? }` ; `color` **obligatoire** ; `width` dans
  `['thin', 'medium', 'thick']` ; `points` = suite plate `[x0, y0, x1, y1, …]`, deux points au moins, nombre pair, chaque
  nombre fini, dans ±100 000 et **arrondi au dixième** (refus nommé sinon : le noyau n'arrondit rien en silence ; c'est la
  simplification qui arrondit). Un identifiant de tracé ne peut pas être celui d'un élément (un seul espace de noms : la
  sélection et la gomme de TB-4 désignent un objet par son seul identifiant).
- Bornes (`WHITEBOARD_LIMITS`) : 2 000 tracés, 5 000 points par tracé, 100 000 points en tout, contrôlés **sur la longueur des
  listes, avant l'analyse des éléments** ; note : 2 000 signes (sauts de ligne compris, un caractère hors du plan de base
  compte pour un) et 30 lignes ; 10 000 points bruts au plus à l'entrée de la simplification (son pire cas est quadratique :
  borne ajoutée par la session, non écrite dans la fiche). Mesuré : 100 000 points aux valeurs les plus longues
  (« -99999.9 ») pèsent moins de 2 Mio.
- Note : `\n` seul ; `\r`, `U+2028`, `U+2029`, tabulation et tout autre caractère de contrôle refusés, chacun avec son message ;
  ligne vide en tête ou en fin **refusée** (jamais retirée par le noyau) ; note vide et ligne vide **au milieu** admises ; une
  ligne faite d'espaces n'est pas « vide » (rien n'est rogné). La règle est exportée (`noteTextProblem`) pour que l'écran de
  TB-5 la réemploie.
- Tâche reliée : `itemId` admis **sur une note seulement** (refus de structure « seule une note peut désigner une tâche ») ;
  même motif d'identifiant que `model.ts`.
- Format plus récent : `schemaVersion` entier supérieur à 2 → refus `VALIDATION` avec `details.newerFormat`, avant la forme
  stricte (même règle et même message que `model.ts` l. 239) ; lu par `newerDiagramFormat` (essai).
- Lecture et écriture : `parseWhiteboardBytes` (4 Mio contrôlés avant tout décodage, UTF-8 strict, JSON), `encodeWhiteboard`,
  `emptyWhiteboard` (aucun élément : un tableau blanc vide n'a pas de « nœud de départ »), `checkWhiteboard`,
  `whiteboardModelSchema`. Refus préfixés « Schéma refusé : », comme `checkDiagram` (l'écran et les essais de SCHEMAS s'y
  attendent).
- Simplification (`whiteboard-simplify.ts`) : `simplifyPoints(points, tolérance = 1)`, Ramer-Douglas-Peucker itératif (pile
  explicite), distance au **segment**, point à la tolérance exacte retiré, puis arrondi au dixième (`roundCoord`), points
  consécutifs identiques retirés, deux points au moins ; entrée non modifiée ; refus nommés (impair, moins de deux points,
  nombre non fini, tolérance invalide, plus de 10 000 points).

**Essais rouges d'abord** [résultat vérifié] — `npx vitest run tests/unit/tableau-blanc-1-*.test.ts` avant d'écrire le
modèle : « Test Files 3 failed (3) », chacun par « Error: Cannot find module '../../src/core/diagrams/whiteboard-model' ».
Le rouge est celui d'un module absent, pas d'un comportement faux : la preuve que les essais mordent est dans les mutations.

**Verts** [résultat vérifié] — même commande : « Test Files 3 passed (3) · Tests 135 passed (135) » (136 après l'essai d'écriture au-delà de 4 Mio, ajouté pendant TB-2). Cas de la fiche couverts
un à un : modèles valides et aller-retour par les octets ; ordre des clés à l'octet ; 5 000 points acceptés, 5 001 refusés ;
100 000 acceptés, 100 001 refusés ; total au-delà de la borne refusé **sans lire un seul point** (listes espionnées par
`Proxy` : zéro lecture d'indice) ; `NaN`, `Infinity`, nombre en chaîne, point impair, clé inconnue, `__proto__` (élément,
tracé, racine), couleur ou épaisseur hors liste, libellé avec contrôle, `<script>` gardé en texte, 2 000 000 de crochets (à la
racine et dans `points`) ; note : 30 et 31 lignes, 2 000 et 2 001 signes, `\r`, `\r\n`, `U+2028`, `U+2029`, tabulation nommés, saut de
ligne refusé dans rectangle, ellipse, losange, texte, flèche, carte d'idées et procédure, `<script>` sur deux lignes gardé en
texte ; simplification aux valeurs écrites à la main.

**Mutations** [résultat vérifié] — une à la fois, source rétablie après chacune, **15 sur 15 tuées** : M1 total des points non
contrôlé (2 essais rouges) ; M2 points par tracé non contrôlés avant l'analyse (2) ; M3 arrondi non exigé (1) ; M4 flèche vers
soi-même (1) ; M5 31 lignes admises (1) ; M6 retour chariot non nommé (2) ; M7 saut de ligne admis dans une forme (4) ; M8
tâche reliée à une forme (2) ; M9 nombre non fini admis (2) ; M10 taille non contrôlée avant décodage (1) ; M11 format plus
récent non marqué (1) ; M12 point à la tolérance gardé (2) ; M13 distance à la droite et non au segment (1) ; M14 entrée de la
simplification non bornée (1) ; M15 doublons après arrondi gardés (1).

**Autres vérifications** [résultat vérifié] — `npm run typecheck` : code 0 ; `npm run lint:boundaries` : « Frontières
d'architecture : conformes. » ; `npm run licenses` : code 0 ; `npx vitest run tests/unit/schemas- tests/unit/tableau-blanc-1
tests/unit/onglets-projet-garde` : « Test Files 12 passed (12) · Tests 290 passed (290) » (les 8 fichiers `schemas-*` de
`tests/unit/`, garde des paquets comprise).

**Relevé pour TB-3 (demande TB-D5)** [résultat vérifié] — sur une copie locale **non poussée** de `model.ts` (deux lignes :
`DIAGRAM_KINDS` avec `'whiteboard'` ; `DiagramModel = Shape | WhiteboardModel`), `npx tsc -p tsconfig.node.json` puis
`npx tsc -p tsconfig.web.json` (lancés séparément : `npm run typecheck` s'arrête au premier projet en erreur), puis
`git checkout -- src/core/diagrams/model.ts` (`git diff --quiet` : arbre suivi inchangé). Projet « node » : 31 erreurs ;
projet « web » : 76 erreurs. Fichiers et lignes :
- `src/core/diagrams/model.ts` l. 213 (`DiagramLane`) ; `geometry.ts` l. 19, 50, 54 ; `outline.ts` l. 28, 29, 31, 93, 102 ;
  `svg-writer.ts` l. 195 ; `vsdx.ts` l. 16, 18, 24 ;
- `src/backend/modules/documents/diagram-export.ts` l. 90 (`KIND_LABEL` indexé par la sorte) ;
- `src/renderer/features/diagrams/kinds.ts` l. 17 ; `model-ops.ts` l. 52, 84, 92, 94, 109, 137, 139, 204-206, 226, 229, 234,
  236, 237 ; **`ProcedureControls.tsx` l. 26** ; `src/renderer/components/diagram/flow.ts` l. 78-79 ; `layout.ts` l. 40, 48, 68 ;
- essais : `tests/unit/schemas-r1-impression-signes.test.ts` l. 50 ; `tests/unit/schemas-t1-ecrivains.test.ts` l. 68, 126,
  168 ; `tests/unit-web/schemas-r2-ouverture.test.ts` l. 80 ; `schemas-t2-disposition.test.ts` l. 23, 71, 75, 76 ;
  `schemas-t2-operations.test.ts` l. 64, 78, 164, 165, 168, 169, 171, 172 ; `schemas-t2b-suite.test.ts` l. 78.
- **Hors de la liste des passages de TB-3** : `ProcedureControls.tsx` et les six fichiers d'essais `schemas-*` ci-dessus ;
  `model-ops.ts`, `flow.ts` et `layout.ts` y sont « seulement si », or l'union les casse d'office (28 erreurs dans
  `model-ops.ts`). Ce relevé ne compte que les erreurs de types ; il ne dit rien des branches « procédure par défaut » qui
  compilent (le piège de la section « Rangement » reste entier).
- **Proposition de la session** [proposition, à trancher par la coordination, TB-D5] : ne pas élargir `DiagramModel`. Garder
  `DiagramModel` = carte et procédure (type inchangé, aucun des fichiers ci-dessus ne casse) et ajouter un type d'union à
  part (par exemple `AnyDiagramModel = DiagramModel | WhiteboardModel`) rendu par `checkDiagram` et accepté seulement par les
  points d'entrée qui renvoient (`diagramSvg`, `outlineEntries`, `diagramOutline`, `diagramBounds`, l'export) ; les
  opérations de la carte et de la procédure gardent leur type étroit, et le compilateur interdit alors qu'un tableau blanc
  atteigne une branche « procédure ». Non essayé ici (hors TB-1).

**Limites.**
- Rien n'est branché : aucun écran, aucun rangement, aucun export ne connaît ce modèle ; `checkDiagram` refuse toujours un
  tableau blanc (« version plus récente », essai). Aucune preuve sur le produit assemblé à ce stade, et aucun e2e (aucun
  parcours n'existe).
- Aides privées de `model.ts` **réécrites à l'identique** dans `whiteboard-model.ts`, faute d'export et faute de passage
  accordé sur `model.ts` en TB-1 : `strict`, `id`, `coord`, `size`, les motifs `ITEM_ID_PATTERN` et `CONTROL`, `refusal`,
  `newerFormatIn`, `tooBig` (demande TB-D8 ci-dessous). Ce ne sont pas des aides partagées au sens de CH-12 (aucune n'est
  exportée), mais ce sont deux écritures d'une même règle.
- Un tableau blanc dont chaque borne est tenue peut dépasser 4 Mio une fois écrit (600 notes de 2 000 signes sur quatre
  octets) : `encodeWhiteboard` le refuse alors (« le fichier dépasse 4 Mio », essai ajouté avec TB-2) ; l'écran de TB-5 devra
  dire ce refus.
- L'essai « pire cas » de la simplification porte une borne de temps (5 s pour 10 000 points en zigzag) : large, mais c'est
  une mesure de durée.

### 2026-11-26 — TB-2 : écrivains purs du tableau blanc, non branchés

**UC** : aucun UC clos (écrivains non branchés) ; prépare UC-27 (plan = texte de recherche, exports).

**Fichiers.** Nouveaux, attribués : `src/core/diagrams/whiteboard-svg.ts`, `src/core/diagrams/whiteboard-outline.ts`,
`tests/unit/tableau-blanc-2-ecrivains.test.ts`. **Passage borné** (zone SCHEMAS, accordé par la fiche) :
`src/core/diagrams/svg-writer.ts`, le mot `export` devant `PALETTE` (l. 19), `num` (l. 37), `attrs` (l. 40), `el` (l. 46) et
`textBlock` (l. 94) — cinq lignes, rien d'autre (`git diff --stat` : « 5 insertions(+), 5 deletions(-) »). Modifié aussi :
`tests/unit/tableau-blanc-1-modele.test.ts` (un essai ajouté, voir limites de TB-1). `index.ts` non touché.
**Effet du passage à connaître** [résultat vérifié] : `index.ts` fait `export * from './svg-writer'` ; les cinq aides
deviennent donc visibles depuis `src/core/diagrams` (`npm run typecheck` : code 0, aucun conflit de nom). Aucune forme admise
ne change ; l'écrivain des schémas écrit comme avant, **à l'octet** : empreinte SHA-256 de trois dessins (carte d'exemple
titrée, procédure d'exemple, carte hostile ; 9 686 caractères) relevée **avant** le passage sur `98ec9185f`
(`c7e2f05f…1b74b8`) et gardée par un essai.

**Ce qui est écrit [proposition de la fiche appliquée ; choix de dessin réversibles].**
- `whiteboardSvg(model, { title? })` → `{ svg, width, height }` (mêmes types que `diagramSvg`). Balises : `svg`, `title`,
  `desc`, `rect`, `ellipse`, `polygon`, `polyline`, `line`, `circle`, `g`, `text`, `tspan` — aucune autre. Ordre : flèches,
  éléments dans l'ordre du modèle, **tracés par-dessus**.
- Rectangle (`rect`), ellipse (`ellipse`), losange (`polygon`), note (`rect`, jaune si aucune couleur n'est choisie, texte
  aligné à gauche, pastille si elle désigne une tâche), texte libre (aucun cadre, couleur choisie = couleur du texte).
  Un élément sans texte n'écrit **aucun** `<text>` (un rectangle vide est un dessin légitime ; le plan, lui, dit « (sans
  titre) »).
- Note : chaque ligne du texte donne une ou plusieurs lignes `<tspan>` (coupe par `wrapLabel`, ligne par ligne) ; ligne vide
  au milieu gardée ; au-delà de la hauteur de la note, la suite devient « … ».
- Flèche entre deux éléments : `line` du bord au bord (`borderPoint` réemployé pour rectangle et losange ; bord d'ellipse
  écrit ici) et pointe en `polygon` ; libellé sur fond blanc.
- Tracé : `<polyline>` dont `points` n'est fait que de nombres passés par `num` ; une valeur qui n'est pas un nombre fini
  n'est **jamais écrite**, même depuis un modèle non validé (essai avec une chaîne `"/><script>…` rangée parmi les points) ;
  épaisseur d'une table du code (1,5 ; 3 ; 6), couleur de la palette ; tracé fléché : pointe dans la couleur du tracé, tournée
  selon le dernier segment qui a une longueur.
- Cadre (`whiteboardBounds`, `whiteboardNodeBox`, tailles par défaut `WHITEBOARD_DEFAULT_SIZE`) : éléments, points des tracés
  **et libellés des flèches** (sans quoi un libellé plus large que deux éléments étroits serait coupé) ; tableau vide : cadre
  minimal de 200 × 80, comme un schéma vide.
- Plan (`whiteboardOutlineEntries`, `whiteboardOutline`, `whiteboardReadingOrder`) : « Rectangle : … », « Ellipse : … »,
  « Losange : … », « Note : … » (lignes suivantes en retrait, lignes vides passées), « Texte : … », triés par ordonnée puis
  abscisse du coin haut gauche (à égalité, ordre du modèle) ; « Flèches : » puis « « A » → « B » (libellé) », une note y est
  citée par sa première ligne suivie de « … » ; puis « N tracés à main levée, sans équivalent textuel » ; tableau vide :
  « Tableau blanc vide ». Ni titre ni identifiant de tâche, ni identifiant d'élément dans le texte.
- **Écart à la lettre de la fiche** : elle écrit « N tracé(s) à main levée » ; le noyau accorde les nombres par `plural()`
  (`src/core/domain/text.ts` l. 42, « jamais de pluriel entre parenthèses ») : « 1 tracé », « 3 tracés ». L'écrivain des
  schémas, lui, écrit encore « nœud(s) » dans son `<desc>` (non touché).

**Réemploi (CH-12)** : `escapeXml` (`src/core/documents/xml.ts`), `displayLabel`, `wrapLabel`, `PALETTE`, `num`, `attrs`,
`el`, `textBlock` (`svg-writer.ts`), `borderPoint` et le type `Box` (`geometry.ts`), le type `OutlineEntry` (`outline.ts`),
`plural` (`src/core/domain/text.ts`). **Non réemployé, faute d'export** (demande TB-D9) : les mesures `LINE_HEIGHT` (16),
`CHAR_W` (7) et `MARGIN` (24), réécrites en constantes locales (un essai garde que le pas des lignes d'une note est celui de
`textBlock`) ; `arrowHead` et `linkSvg`, non repris tels quels parce que la pointe d'un tracé prend la couleur et la taille du
tracé et que le bord d'une ellipse n'existe pas dans `geometry.ts` — une pointe paramétrée est écrite dans `whiteboard-svg.ts`.

**Essais rouges d'abord** [résultat vérifié] — `npx vitest run tests/unit/tableau-blanc-2` avant d'écrire les écrivains :
« Test Files 1 failed (1) », import de `whiteboard-outline` introuvable (rouge de module absent, comme TB-1). Premier passage
après écriture : 25 passés, 1 rouge — **défaut de l'essai**, pas du code : la grammaire cherchait `onload=` dans tout le
document et le trouvait dans un libellé hostile correctement échappé ; l'essai ne regarde plus que les balises.

**Verts** [résultat vérifié] — même commande : « Test Files 1 passed (1) · Tests 26 passed (26) ». Grammaire stricte : chaque
balise contre une liste fermée, chaque attribut contre une liste fermée **et** la forme exacte de sa valeur (nombres à deux
décimales au plus, paires de nombres pour `points`, couleurs de la palette, `viewBox`, `xmlns`) ; aucun `<script>`,
`foreignObject`, `image`, `use`, `style`, `href`, `src`, `on…=`, `url(`, `data:`, apostrophe d'attribut, `NaN` ; libellés
hostiles (neuf textes, sur les cinq formes, les notes sur deux lignes, les flèches et le titre) rendus en texte ; un document
entier comparé à l'octet à des valeurs posées à la main ; bornes (100 000 points, 2 000 éléments, 1 999 flèches : SVG de moins
de 4 Mio).

**Mutations** [résultat vérifié] — une à la fois, source rétablie après chacune ; **19 sur 19 tuées**, dont deux **après
renforcement des essais** (dit ici parce que le premier passage les laissait vivre) : W6 « bord d'ellipse pris pour un
rectangle » survivait (les deux éléments étaient presque alignés : l'écart restait sous la tolérance de l'essai) — l'essai
place maintenant l'ellipse en diagonale ; W12 « tracés dessinés sous les éléments » survivait (aucun essai ne lisait
l'ordre) — l'essai lit l'ordre des balises. Les autres : W1 point non numérique écrit, W2 titre non échappé, W3 identifiant
de tâche écrit, W4 cadre sans les tracés, W5 cadre sans les libellés, W7 pointe hors de la couleur du tracé, W8 note trop
longue sans « … », W9 épaisseur changée, W10 note sans couleur en gris, W11 texte écrit pour un élément vide, W13 pointe de
flèche absente ; plan : P1 ordre de lecture inversé, P2 identifiant de tâche écrit, P3 pluriel entre parenthèses, P4 lignes
vides gardées, P5 tracés oubliés, P6 sens de la flèche inversé.

**Autres vérifications** [résultat vérifié]
- `npm run typecheck` : code 0 ; `npm run lint:boundaries` : « Frontières d'architecture : conformes. » ; `npm run licenses` :
  code 0.
- `npx vitest run tests/unit/schemas- tests/unit-web/schemas- tests/integration/schemas- tests/unit/tableau-blanc-
  tests/unit/onglets-projet-garde` : « Test Files 26 passed (26) · Tests 429 passed (429) » — les 21 fichiers `schemas-*`
  (garde `schemas-t2-garde-paquets` comprise), les 4 fichiers `tableau-blanc-*` (162 essais), la garde des onglets.
- `node scripts/build.mjs` : code 0 (« Build terminé : dist/ (78 paquets regroupés…) »).
- Produit assemblé, parce que `svg-writer.ts` y est livré : `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
  tests/e2e/schemas-t4-exports.spec.ts tests/e2e/schemas-t2-carte.spec.ts tests/e2e/schemas-t3-procedure.spec.ts --trace off`
  → « 4 passed (31.9s) » (carte et export SVG, procédure et exports SVG et `.vsdx`, exports PNG et PDF). Cela prouve que le
  passage n'a rien cassé des schémas ; cela **ne prouve rien du tableau blanc**, que le produit assemblé ne contient pas :
  `grep -rlE 'whiteboardSvg|checkWhiteboard|Tableau blanc vide' dist` → aucun fichier.
- Non lancés : `npm test` en entier, les e2e `schemas-t2-carte-reliee` et `schemas-t2b-tache` (ils ne passent pas par
  l'écrivain SVG), tout e2e du tableau blanc (aucun parcours n'existe avant TB-5).

**Limites.**
- Rien n'est branché : ni `diagramSvg`, ni `outlineEntries`, ni `diagramBounds`, ni l'impression, ni l'écran ne renvoient
  vers ces écrivains (TB-3). **TB-1 et TB-2 ne closent aucun cas d'usage** : aucune preuve d'intégration sur le produit
  assemblé n'est possible à ce stade.
- La largeur du texte est estimée (7 points par signe, comme `svg-writer.ts`) : aucun moteur de rendu dans le noyau ; un
  texte en capitales larges peut dépasser un peu de sa forme, comme dans les schémas. Rendu réel à regarder en TB-6 (PDF, PNG).
- Le texte d'une note est centré en hauteur et aligné à gauche ; l'écran de TB-4 devra dessiner de même (« l'export dessine
  ce que l'écran montre ») : tailles par défaut et cadre sont exportés de `whiteboard-svg.ts` pour cela.
- Aucun ordre d'empilement choisi par la personne (pas de champ pour cela dans le modèle) : l'ordre est celui des listes,
  tracés au-dessus. À revoir en TB-4 si le besoin apparaît (ce serait un changement de la forme arrêtée en TB-1).
- Le plan trie par le coin haut gauche, sans regrouper par rangées : deux éléments posés à peu près à la même hauteur se
  lisent du plus haut au plus bas, pas de gauche à droite.
- Le PDF et le PNG d'un tableau blanc ne sont pas éprouvés (ils passent par l'impression et la fenêtre, TB-3 et TB-6).

**Points ouverts** (aucune question nouvelle au propriétaire) : TB-D2, TB-D3, TB-D4, TB-D5 (relevé fait), TB-D8, TB-D9.

### 2026-11-26 — relance 1 de TB-1 et TB-2 (D-272) : B1, m1 à m6, parité CH-12, second relevé TB-D5

**UC** : aucun UC clos (rien n'est branché, rien n'est exporté par `index.ts`) ; prépare UC-27 et UC-16 (TB-D3). Pas de TB-3.

**Base et machine** [résultat vérifié] — `git log -1` au départ : `dd59752` (tête de `claude/orch-sauvegarde`), branche
`claude/tableau-blanc`, arbre propre. Script de l'environnement : `node_modules` présent (320 entrées, Node 22.23.5) ;
`node scripts/ensure-electron.mjs` → « Binaire d'Electron déjà prêt » ; `build/one/linux-x64` et `build/access` (deux `.jar`)
présents ; `bwrap --version` → « bubblewrap 0.9.0 ».

**Fichiers** (tous attribués par la relance) — modifiés : `src/core/diagrams/whiteboard-svg.ts`,
`src/core/diagrams/whiteboard-simplify.ts`, `tests/unit/tableau-blanc-1-modele.test.ts`,
`tests/unit/tableau-blanc-1-simplifier.test.ts`, `tests/fixtures/tableau-blanc/models.ts`, cette fiche (journal, demandes TB-D8
corrigée, TB-D5 second complément, TB-D10, TB-D11) ; nouveaux : `tests/unit/tableau-blanc-r1-notes.test.ts`,
`tests/unit/tableau-blanc-r1-parite.test.ts`, `tests/unit/tableau-blanc-r1-taille.test.ts`. `whiteboard-model.ts` : non modifié
(m2 et m3 n'ajoutent que des essais). `git diff dd59752 --quiet -- model.ts svg-writer.ts index.ts` : inchangés ; aucun fichier
de `src` hors `whiteboard-*` ne contient « whiteboard ». Poussé en trois fois (B1 ; essais m2 à m4 et parité ; taille), puis ce journal.

**Point 1 — B1, dessin d'une note borné** [résultat vérifié]
- Fait dans `noteLines` (`whiteboard-svg.ts`) : chaque ligne du texte a ses suites d'espaces réduites à une espace, puis est
  tronquée à `(L + 1) × (maxLines + 1)` signes (`Array.from`), `L = max(4, ⌊maxChars⌋)` ; la suite de la fonction et le « … »
  final sont inchangés ; le texte rangé n'est pas touché. Raison écrite en tête de la fonction : `maxLines` lignes portent au
  plus `maxLines × (L + 1) + 1` signes (une espace de tête comprise), moins que la borne dès que `L ≥ 4` ; le mot tronqué tombe
  donc toujours après la dernière ligne gardée.
- Rouge d'abord, `npx vitest run tests/unit/tableau-blanc-r1-notes` avant la correction : « Test Files 1 failed (1) · Tests
  7 failed | 20 passed (27) » ; les sept rouges sont ceux de la sonde, par exemple « AssertionError: expected 2000 to be 620 »
  (cas de la relecture réduit à 20 notes), « expected 2000 to be less than or equal to 566 », « expected 1802 to be less than
  or equal to 136 », « expected [ 1507 ] to deeply equal [ 8 ] ». Les vingt verts d'avant sont les comparaisons au dessin
  d'avant (l'ancien code est égal à lui-même). Après : « Tests 27 passed (27) ».
- (a) Sonde : `vi.mock` de `svg-writer` qui garde `wrapLabel` tel quel et relève le nombre de signes reçus à chaque appel ; cas
  de la relecture (2 000 « x », `w: 20`, `h: 2000`) réduit à 20 notes : 20 appels de 620 signes exactement ; cinq autres formes
  de note sous leur borne ; `ab` + 1 500 espaces + `cd ef` : un appel de 8 signes.
- (b) Dessin identique à celui d'une copie de l'ancienne `noteLines` (gardée dans l'essai) : 17 cas nommés (largeur 20, les
  deux suites d'espaces de la relance, espaces en tête et en fin, mots longs, signes hors du plan de base, texte à la borne),
  quatre dessins écrits à la main, et un balayage sans hasard de 1 120 dessins (14 textes engendrés par une suite écrite dans
  l'essai × 10 largeurs × 8 hauteurs), dont plus de 200 passent par la troncature (compté par l'essai).
- Durée, mesurée hors essai (script jetable, non rangé) sur le cas complet de la relecture — 1 900 notes, fichier de
  3 937 290 octets : `whiteboardSvg` **21 952 ms avant, 2 380 ms après**, SVG de 9 201 825 octets des deux côtés
  (`encodeWhiteboard` : 55 et 64 ms). La relecture avait mesuré 25,7 s sur sa machine.
- **Limite** : la borne ne lève pas tout le coût. Voir la demande TB-D10 (4,2 à 5,7 s sur le pire cas de taille).

**Point 2 — m1, taille du SVG** [résultat vérifié ; borne mesurée, non démontrée]
- Aucune ligne de note n'est coupée. Constante commentée `WHITEBOARD_SVG_MAX_BYTES = 34 × 1024 × 1024` dans
  `whiteboard-svg.ts` (exportée par ce fichier seulement) ; rien ne refuse un SVG plus grand.
- Pire cas trouvé (`worstCaseSvgWhiteboard`, `tests/fixtures/tableau-blanc/models.ts`), fichier admis de 4 194 292 octets
  (12 de moins que 4 Mio) : 2 000 notes hautes de 2 000, remplies de « & », 1 468 à lignes de 13 signes et 532 à lignes de
  12 (toutes dessinent 123 lignes) ; 10 000 flèches à libellé de 56 « & » ; un tracé au coin opposé, pour des coordonnées
  longues partout. **SVG : 34 795 616 octets = 33,18 Mio**, arrondi à 34.
- Mesures qui y ont mené (script jetable, octets UTF-8 du SVG) : cas de la relecture (2 000 notes de 2 000 « & » en
  `w: 2000`) 21 048 102 octets = 20,07 Mio ; 2 000 notes de 123 lignes de 16 signes 30 783 858 (29,36 Mio) ; avec 10 000
  flèches à libellé, lignes de 12 signes 33 478 863 (31,93 Mio), de 13 signes 34 297 071 (32,71 Mio), de 14 signes 33 433 999 ;
  coordonnées longues aux deux bouts des flèches et mélange 12/13 : 34 795 616. Les tracés et les pastilles de tâche rendent
  moins d'octets écrits par octet rangé que le texte d'une note (2 000 tracés à la place de texte : 32 348 867 à 32 938 763
  selon le cas) : ils n'entrent pas dans le pire cas.
- Ce que la borne ne couvre pas : le titre donné par l'appelant (`options.title`, non borné par le modèle) ; un modèle validé
  mais non écrit (un modèle de plus de 4 Mio passe `checkWhiteboard` et n'est refusé qu'à l'écriture) ; un arrangement
  meilleur que je n'aurais pas trouvé (marge restante : 855 968 octets).
- Rouge d'abord, `npx vitest run tests/unit/tableau-blanc-r1-taille` avant la constante : « Tests 2 failed | 1 passed (3) »
  (« expected undefined to be 35651584 », « TypeError: expected value must be number or bigint, received "undefined" ») — rouge
  de constante absente ; la preuve que l'essai mord est la mutation R2. Après : « Tests 3 passed (3) », environ 4,8 s (délai
  d'essai du dépôt : 20 s ; aucun délai propre, aucune durée mesurée par l'essai).
- **Renvoi à TB-3 et TB-6** : effet d'un SVG de 34 Mio, et d'un dessin de 200 159 × 202 048 points, sur le PNG
  (`DIAGRAM_PNG_LIMITS.maxSide` : 16 384) et sur l'impression — demande TB-D11.

**Point 3 — m2** [résultat vérifié] — essai ajouté (`tableau-blanc-1-modele`) : JSON bien formé d'un tableau blanc dont le
libellé vaut `"A\xffB"` en octets (les octets autour sont contrôlés par l'essai), refus « le fichier n'est pas un schéma
lisible » ; le même fichier avec une lettre à la place de l'octet est lu. Vert avec le code livré (c'est un trou d'essai, pas
un défaut) : le rouge est celui de la mutation R3.

**Point 4 — m3** [résultat vérifié] — essai ajouté : `schemaVersion: 2.5` → « Schéma refusé : Version de format inconnue : un
tableau blanc s'écrit en version 2. », sans « plus récente », sans `details.newerFormat`. Vert avec le code livré ; rouge par R4.

**Point 5 — m4** [résultat vérifié] — `simplifyPoints` refuse toute valeur dont la valeur absolue dépasse
`DIAGRAM_LIMITS.coord`, sur l'entrée et avant l'arrondi, par le `refusal` existant (« Tracé refusé : point N : position hors
des bornes (entre -100000 et 100000). »). Rouge d'abord, `npx vitest run tests/unit/tableau-blanc-1-modele
tests/unit/tableau-blanc-1-simplifier` : « Test Files 1 failed | 1 passed (2) · Tests 1 failed | 112 passed (113) »,
« AssertionError: expected [Function] to throw an error » ; après : « Tests 113 passed (113) ». Cas : ±100 000 admis ;
`[0,0,1e6,1e6]`, `[0,0,1e308,1e308,5,5]`, `-1e308`, 100 000,04 et −100 000,04 refusés.

**Point 6 — m5** [résultat vérifié pour (a)]
- (a) En-tête de `whiteboard-svg.ts` restreint aux seuls points. **Écart avec le constat de la relecture**, observé en appelant
  l'écrivain sur des modèles non validés (les cinq formes) : une taille en chaîne, un libellé qui n'est pas un texte et une
  couleur hors liste lèvent bien une erreur (« Invalid array length », « node.label.trim is not a function », « Cannot read
  properties of undefined »), mais une **position** en chaîne ne lève rien : elle donne un document absurde (`width="NaN"`, la
  chaîne échappée dans `x="&quot;/&gt;&lt;script&gt;…"`), sans balise ni attribut ajouté. L'en-tête dit ce qui est observé.
- (b) Demande TB-D8 réécrite : `label` retirée de la liste et expliquée (`labelProblem`), `newerFormatIn` et `tooBig` ajoutées.

**Point 7 — parité CH-12** [résultat vérifié] — `tests/unit/tableau-blanc-r1-parite.test.ts`, vert dès l'écriture (les deux
côtés sont égaux aujourd'hui ; le rouge est celui de R6 et R7) : « Tests 34 passed (34) ».
- Messages : 22 défauts présentés à `checkDiagram` (nœud d'une carte d'idées) et à `checkWhiteboard` (rectangle) —
  identifiant hostile, trop long ou non textuel ; position `NaN`, infinie, en chaîne, hors borne ; taille hors borne ou non
  finie ; caractère de contrôle, saut de ligne, séparateur Unicode, 301 caractères, libellé non textuel ; identifiant de tâche
  hostile, avec espace, de 65 signes, non textuel ; couleur hors liste ; champ inconnu — même message une fois « Schéma
  refusé : Nœud » / « Schéma refusé : Élément » retiré, **et** égal au texte écrit à la main dans l'essai. Cinq défauts de
  flèche de même (« Lien » / « Flèche »).
- Écarts voulus, nommés par l'essai : (1) note — « Note : caractère de contrôle refusé. », saut de ligne admis, borne de
  2 000 signes au lieu de 300 caractères (D-263) ; (2) refus de structure — « Élément « a » en double. » contre « Nœud « a » en
  double. » (le tableau blanc parle d'éléments et de flèches). Non comparés, parce que sans équivalent : messages de version
  (« un tableau blanc s'écrit en version 2 »), de sorte, de forme (« rectangle, ellipse, losange, note ou texte attendu »), des
  tracés et de « seule une note peut désigner une tâche ».
- Mesures : `MARGIN` par le cadre et le coin du premier élément ; `CHAR_W` et `LINE_HEIGHT` par le fond du libellé d'une
  flèche (206 × 36 pour deux lignes dont la plus longue a 28 signes), le trait, la pointe et les trois `<text>` écrits à
  l'identique des deux côtés ; `CHAR_W` par la coupe d'un libellé de 300 signes pour chaque largeur de 20 à 2 000 ;
  `LINE_HEIGHT` par le nombre de lignes dessinées pour chaque hauteur de 20 à 2 000. **Écart à la lettre de la fiche** :
  `LINE_HEIGHT` est lu sur un **rectangle**, pas sur une note — la note retire `NOTE_PADDING`, qui n'a pas d'équivalent dans
  `svg-writer.ts` ; les trois mesures sont toutes lisibles par un cas rendu.

**Point 8 — m6** : sorties réelles de vitest gardées ci-dessus pour chaque rouge de cette relance.

**Point 9 — TB-D5, second relevé** [résultat vérifié] — copie locale **non poussée**, remise à l'état poussé ensuite
(`git checkout --` des quatre fichiers ; `git status --short` : rien ; `git diff --quiet` : code 0). Les deux `tsc` lancés
séparément (`npx tsc -p tsconfig.node.json`, puis `-p tsconfig.web.json`).
- Essai : dans `model.ts`, `AnyDiagramModel = DiagramModel | WhiteboardModel` ; `checkDiagram`, `parseDiagramBytes`,
  `encodeDiagram` et le type de `diagramModelSchema` rendent l'union ; `DiagramModel` et `DIAGRAM_KINDS` inchangés.
- **Variante A** — les quatre points d'entrée qui renvoient acceptent l'union et renvoient sur `kind === 'whiteboard'`
  (`diagramSvg`, `outlineEntries`, `diagramOutline`, `diagramBounds`) : projet « node » **3 erreurs**, projet « web »
  **2 erreurs** — `src/backend/modules/documents/diagram-store.ts` l. 58 (le champ `model` du résultat, typé par le contrat) ;
  `src/core/diagrams/model.ts` l. 283 (`emptyDiagram` rend le résultat de `checkDiagram` ; l. 287 de la copie d'essai, vue par
  les deux projets) ; `tests/unit/schemas-t1-ecrivains.test.ts` l. 229 (`diagramToVsdxGraph` reçoit l'union) ;
  `src/renderer/features/diagrams/model-ops.ts` l. 36.
- **Variante B** — les points d'entrée gardés étroits : « node » **14 erreurs**, « web » **4** — les mêmes, plus
  `service.ts` l. 3239 et 3684 (`diagramOutline(encoded.model)`), `src/core/documents/print-html.ts` l. 176 et 178 (vues par
  les deux projets), `tests/unit/schemas-t1-ecrivains.test.ts` l. 76, 96, 104, 106, 175, 190, et
  `tests/unit/tableau-blanc-r1-parite.test.ts` l. 115 (l'essai de cette relance).
- **Lignes attendues par la relecture, corrigées** : `service.ts` l. 3237 et 3682, `diagram-store.ts` l. 49 et `print-html.ts`
  l. 174 sont les lignes d'**appel** ; l'erreur tombe là où l'union est consommée (l. 3239, 3684, 58, 176 et 178), et
  seulement en variante B pour `service.ts` et `print-html.ts`. `model-ops.ts` l. 36 : confirmée. `documents.ts` l. 844 et
  855 (`content: diagramModelSchema`) : **aucune erreur** dans les deux variantes — le type du contenu s'élargit sans bruit,
  le service recevant `content: unknown`.
- Ce que le relevé ne dit pas : il ne compte que les erreurs de types. En variante A, `print-html.ts` l. 174-178 et
  `service.ts` l. 3237-3239 et 3682-3684 compilent **sans qu'une ligne y soit relue** ; les branches qui lisent `kind` sur un
  `DiagramModel` étroit restent protégées par le compilateur (c'est l'intérêt de la voie), mais toute branche écrite sur
  l'union devra nommer le tableau blanc. Essai de types seulement : rien n'a été exécuté sur cette copie.

**Point 10** — rien à faire (réponse de la coordination pour TB-3) ; repris dans le texte de TB-D8.

**Point 11 — R-TB4** [résultat vérifié] — `tests/unit/tableau-blanc-1-simplifier.test.ts` : la borne de durée
(`toBeLessThan(5000)`) et l'horloge sont **retirées** ; l'essai du zigzag exige maintenant que les 10 000 points soient rendus
tels quels (`toEqual(zigzag)`), ce qui prouve la fin et la pile explicite. Pas de compte d'opérations : il aurait fallu une
sonde dans le produit. Plus aucune mesure de durée dans les essais `tableau-blanc-*` (`grep -n "Date.now\|performance.now"
tests/unit/tableau-blanc-*.test.ts` : aucune ligne).

**Mutations** [résultat vérifié] — une à la fois, par script, source rétablie après chacune (`git status --short` vide à la
fin), un seul vitest à la fois. Toutes tuées :
- R1 troncature retirée → `tableau-blanc-r1-notes` : « Tests 6 failed | 21 passed (27) », « expected 2000 to be 620 » (sonde).
- R1b largeur `⌊maxChars⌋` au lieu de `L` → « 8 failed | 19 passed (27) », dont « le dessin est celui d'avant la borne >
  largeur 20, mot de 2 000 signes, haute » (comparaison à l'ancienne sortie) et la sonde (« expected 124 to be 620 »).
- R1c (ajoutée) suites d'espaces non réduites → « 7 failed | 20 passed (27) », « expected [ 208 ] to deeply equal [ 8 ] ».
- R2 chaque ligne d'une note écrite deux fois → `tableau-blanc-r1-taille` : « 1 failed | 2 passed (3) », « expected 61036436
  to be less than or equal to 35651584 ».
- R2b (ajoutée) le même doublement sur le seul chemin d'une note coupée par sa hauteur : **survit à l'essai de taille** (le
  pire cas remplit ses 123 lignes sans être coupé) ; tuée par `tableau-blanc-r1-notes` : « 13 failed | 14 passed (27) ».
- R3 `{ fatal: true }` retiré → `tableau-blanc-1-modele` : « 1 failed | 94 passed (95) », essai de l'octet 0xFF.
- R4 `Number.isInteger` retiré → « 1 failed | 94 passed (95) », essai de la version 2,5.
- R5 garde de m4 retirée → `tableau-blanc-1-simplifier` : « 1 failed | 17 passed (18) ».
- R6 un message de `checkWhiteboard` changé, cinq fois (identifiant, position, taille, libellé, identifiant de tâche) →
  `tableau-blanc-r1-parite` : 3, 2, 2, 4 et 3 essais rouges sur 34 ; R6f (ajoutée) motif de l'identifiant de tâche élargi à
  65 signes (la règle, pas le message) : 1 rouge.
- R7 chacune des trois mesures, une à une → `tableau-blanc-r1-parite` : `LINE_HEIGHT` 17 : 3 rouges ; `CHAR_W` 8 : 2 ;
  `MARGIN` 25 : 4 (« expected [ 230, 110 ] to deeply equal [ 228, 108 ] ») ; et deux écarts fins ajoutés : `LINE_HEIGHT`
  16,001 : 1 rouge (« hauteur 40 ») ; `CHAR_W` 7,001 : 2.

**Vérifications finales** [résultat vérifié]
- `npm run typecheck` : code 0. `npm run lint:boundaries` : « Frontières d'architecture : conformes. », code 0.
- `npx vitest run tests/unit/tableau-blanc-` : « Test Files 7 passed (7) · Tests 229 passed (229) ».
- `npx vitest run tests/unit/schemas- tests/unit-web/schemas- tests/integration/schemas- tests/unit/tableau-blanc-
  tests/unit/onglets-projet-garde` : « Test Files 29 passed (29) · Tests 496 passed (496) ».
- Non lancés : `npm test` en entier, `node scripts/build.mjs`, tout e2e, `npm run licenses` (aucun fichier livré dans le produit
  assemblé n'a changé de comportement branché ; aucune dépendance ajoutée). **Aucune preuve sur le produit assemblé** : rien
  n'est branché.

**Limites.**
- Temps de dessin : borné pour le cas de B1, pas pour toute entrée admise (TB-D10).
- Taille : 34 Mio est une mesure sur le pire cas trouvé, pas un maximum démontré ; l'essai de taille dure près de 5 s.
- L'essai de parité compare une carte d'idées et un rectangle ; la procédure (`shape`, couloirs) n'y est pas présentée : ses
  messages viennent des mêmes aides de `model.ts`, mais ce n'est pas éprouvé ici.
- La sonde de B1 passe par `vi.mock` du module `svg-writer` : si `noteLines` cessait d'appeler `wrapLabel` par cet import
  (TB-3 déplace les aides), l'essai « cas de la relecture » deviendrait rouge (20 appels attendus), ce qui est voulu.

**Points ouverts** (aucune question nouvelle au propriétaire) : TB-D2, TB-D3, TB-D4, TB-D5 (deux relevés faits), TB-D8, TB-D9,
TB-D10, TB-D11.

### 2026-11-27 — relance 2 de TB-1 et TB-2 (D-273) : TB-D10, m-2, m-3

**UC** : aucun UC clos (rien n'est branché, rien n'est exporté par `index.ts`). Pas de TB-3.

**Base et machine** [résultat vérifié] — `git rev-parse HEAD origin/claude/orch-sauvegarde` au départ : `2d750b532` deux fois,
branche `claude/tableau-blanc`, arbre propre ; la tête distante de la branche (`116cb98`) en est un ancêtre (`git merge-base
--is-ancestor` : code 0), le push est une avance rapide. Script de l'environnement : `node_modules` présent (320 entrées, Node
22.23.5) ; `node scripts/ensure-electron.mjs` → « Binaire d'Electron déjà prêt » ; `build/one` (`linux-x64`, `win32-x64`) et
`build/access` (deux `.jar`) présents ; `bwrap --version` → « bubblewrap 0.9.0 ».

**Fichiers** (tous attribués par la relance) — modifiés : `src/core/diagrams/whiteboard-svg.ts`,
`tests/unit/tableau-blanc-r1-notes.test.ts`, cette fiche (journal) ; nouveau : `tests/unit/tableau-blanc-r2-notes.test.ts`.
`git diff 2d750b5 --stat -- model.ts svg-writer.ts index.ts` : rien. Poussé en deux fois (code et essais : `bf3c1a8` ; ce journal).

**Point 1 — TB-D10, dessin d'une note linéaire** [résultat vérifié]
- Fait dans `whiteboard-svg.ts` : aide privée `chunkLongWords(line, L)`, appelée par `noteLines` avant `wrapLabel` — tout mot de
  plus de `L` signes (`Array.from`, R4.2) devient des tronçons de `L` signes séparés par une espace, le dernier gardant le reste
  (jamais de tronçon vide pour un mot de `kL` signes) ; une ligne sans mot long est rendue telle quelle. `L = max(4, ⌊maxChars⌋)`,
  la largeur déjà calculée pour la borne de la relance 1. Aucune ligne de `svg-writer.ts` touchée.
- **Choix de la session** [proposition appliquée, réversible] : le découpage est fait **avant** la troncature de la relance 1
  (réduction des espaces, découpage, troncature à `(L + 1) × (maxLines + 1)` signes). Raison : la borne de la relance 1 reste
  vraie telle qu'écrite (sa sonde exige toujours 620 signes exactement pour le cas `w: 20`) ; dans l'autre ordre, les espaces
  ajoutées feraient dépasser la borne (774 signes). Le raisonnement de la relance 1 vaut pour tout texte passé à `wrapLabel`, donc
  aussi pour le texte découpé ; le différentiel le garde.
- Rouge d'abord, `npx vitest run tests/unit/tableau-blanc-r1-notes tests/unit/tableau-blanc-r2-notes` avant la correction :
  « Test Files 1 failed | 1 passed (2) · Tests 10 failed | 43 passed (53) » ; les dix rouges sont ceux de la sonde, par exemple
  « AssertionError: expected 1984 to be 15 » (cas de la relecture réduit à 20 notes), « expected 620 to be less than or equal to
  4 », « expected 16 to be less than or equal to 15 », « expected [ 'abcdefghi' ] to deeply equal [ 'abcd efgh i' ] ». Les 43
  verts d'avant sont le différentiel (l'ancien code est égal à lui-même) et les dessins écrits à la main (le dessin ne change
  pas). Après : « Test Files 2 passed (2) · Tests 53 passed (53) ».
- **Sonde** (`tableau-blanc-r2-notes`, `vi.mock` de `svg-writer` qui garde `wrapLabel` et relève texte et largeur de chaque
  appel) : cas de la relecture réduit (20 notes de 2 000 « x », `w: 125`, `h: 2000`) : 20 appels, mot le plus long de 15 signes
  exactement ; huit autres notes (cas `w: 20` de la relance 1, note basse, taille par défaut, plusieurs lignes, mots longs entre
  mots courts, 2 000 signes hors du plan de base, mot de `L + 1`, `maxChars` non entier) : aucun mot au-delà de `L` ; texte reçu
  écrit à la main (`abcdefghi` en `L = 4` → `abcd efgh i` ; mot de `2L` sans tronçon vide ; neuf « 😀 ») ; un mot de `L` signes
  exactement n'est pas touché. La sonde ne vaut que pour un dessin fait de notes (R4.1, dit en tête de l'essai).
- **Différentiel étendu** (`tableau-blanc-r1-notes`, même copie de l'ancienne `noteLines`) : dix cas nommés (cas `L = 15` de la
  relecture, haute et basse ; mots de `L + 1`, `2L`, `2L + 1` ; deux cas hors du plan de base en `L = 15`, un en `L = 4` ;
  `maxChars` non entier ; mots longs sur plusieurs lignes du texte) et un balayage sans hasard de **11 040 dessins** : chaque
  largeur effective de 4 à 60 (vérifié par l'essai : les 57 valeurs sont atteintes), deux largeurs de note par `L` (trois pour
  `L = 4`, dont 20), six hauteurs, seize textes bâtis sur `L` (mots de `L`, `L + 1`, `2L − 1`, `2L`, `2L + 1`, `3L`, `3L + 1`,
  `5L + 3`, `40L + 7`, signes hors du plan de base) ; plus de 10 000 passent par le découpage (compté par l'essai). **Aucune
  sortie ne diffère** : pas d'arrêt.
- Dessins **écrits à la main** (R4.4, `tableau-blanc-r2-notes`) : mot de `2L + 1` signes en `L = 4` (`abcd`, `efgh`, `i`), en
  `L = 15` (15, 15 et 1 signes), hors du plan de base, avec mot suivant ou précédent, et note trop basse (`abcd`, `efg…`).
- Contrôle hors essai (script jetable dans le dossier de travail de la session, non rangé) : `whiteboardSvg` de la tête
  `2d750b5` comparé à celui d'aujourd'hui sur 60 000 notes engendrées (dont 59 702 avec un mot de plus de `L` signes ; largeurs
  et hauteurs de 20 à 2 000 ; `&`, `<`, signes hors du plan de base) : « différences 0 ». Et empreinte SHA-256 du SVG entier
  identique avant et après pour les trois cas mesurés ci-dessous.
- **Durées** (même script jetable, une passe, `whiteboardSvg` seul, sur cette machine) :

  | cas | fichier | avant | après | SVG (inchangé) |
  |---|---|---|---|---|
  | relance 1 : 1 900 notes de 2 000 « x », `w: 20`, `h: 2000` | 3 937 290 octets | 2 776 ms | 539 ms | 9 201 825 octets |
  | `L = 15` : 1 900 notes de 2 000 « x », `w: 125`, `h: 2000` | 3 939 190 octets | 6 438 ms | 535 ms | 11 778 225 octets |
  | pire cas de taille (`worstCaseSvgWhiteboard`) | 4 194 292 octets | 5 545 ms | 725 ms | 34 795 616 octets |

**Point 2 — m-2, durée de l'essai de taille** [résultat vérifié] — `npx vitest run tests/unit/tableau-blanc-r1-taille` :
« Duration 5.91s » avec le `whiteboard-svg.ts` de `2d750b5` (remis par `git show`, puis `git checkout --`), **« Duration 1.50s »
après le point 1** (« Tests 3 passed (3) » les deux fois). Sous 10 s : l'essai n'est ni réduit ni touché ; aucune demande (R4.3).

**Point 3 — m-3** : commentaire de `WHITEBOARD_SVG_MAX_BYTES` (`whiteboard-svg.ts` l. 44-45), « 33,19 Mio » → « 33,18 Mio »
(34 795 616 / 1 048 576 = 33,184).

**Point 4 — TB-D11** : rien fait ici (reste ouverte, moments A de TB-3 et TB-6).

**Mutations** [résultat vérifié] — une à la fois, par script, source rétablie après chacune (`git status --short` vide à la
fin), commande `npx vitest run tests/unit/tableau-blanc-r1-notes tests/unit/tableau-blanc-r2-notes`. Toutes tuées :
- R8 découpage retiré → « Test Files 1 failed | 1 passed (2) · Tests 10 failed | 43 passed (53) » : les dix essais de la sonde,
  « expected 1984 to be 15 » ; le différentiel reste vert (voulu : le dessin est le même).
- R9 tronçons de `L + 1` signes → « Test Files 2 failed (2) · Tests 29 failed | 24 passed (53) » : différentiel (« expected
  [ 'xxxxxxxxxxxxxxx', 'x', …(121) ] to deeply equal [ 'xxxxxxxxxxxxxxx', …(122) ] », balayages des relances 1 et 2) et les
  quatre dessins écrits à la main (mot de `2L + 1` signes).
- R10 dernier tronçon perdu → « Test Files 2 failed (2) · Tests 15 failed | 38 passed (53) » : différentiel (« expected
  [ '🧩🧩🧩🧩', '🧩🧩🧩🧩' ] to deeply equal [ '🧩🧩🧩🧩', '🧩🧩🧩🧩', '🧩' ] », « expected [ 'ab', 'ccccccccccccccc', 'de' ]
  to deeply equal [ 'ab', 'ccccccccccccccc', 'c de' ] ») et les quatre dessins écrits à la main.

**Vérifications finales** [résultat vérifié]
- `npm run typecheck` : code 0. `npm run lint:boundaries` : « Frontières d'architecture : conformes. ».
- `npx vitest run tests/unit/tableau-blanc-` : « Test Files 8 passed (8) · Tests 255 passed (255) » (3,2 s).
- `npx vitest run tests/unit/schemas- tests/unit-web/schemas- tests/integration/schemas- tests/unit/tableau-blanc-
  tests/unit/onglets-projet-garde` : « Test Files 30 passed (30) · Tests 522 passed (522) ».
- `grep -n "Date.now\|performance.now" tests/unit/tableau-blanc-*.test.ts` : aucune ligne.
- Non lancés : `npm test` en entier, `node scripts/build.mjs`, tout e2e, `npm run licenses` (aucune dépendance ajoutée, rien de
  branché). **Aucune preuve sur le produit assemblé** : rien n'est branché.

**Limites.**
- « Sortie identique pour toute note admise » est **éprouvé, non démontré** : 11 040 dessins du balayage, les cas nommés, 60 000
  notes hors essai et les 244 000 cas de la relecture, sans différence ; aucune preuve formelle n'est écrite.
- Le temps est linéaire pour les notes seulement ; les autres formes passent leur libellé entier à `wrapLabel` (300 caractères
  au plus). Les durées ci-dessus sont une passe sur une machine, sans répétition.
- La sonde passe par `vi.mock` du module `svg-writer` : si TB-3 déplace `wrapLabel`, elle devient rouge (20 appels attendus), ce
  qui est voulu.
- Les essais comparent à une **copie** de l'ancienne `noteLines` (celle de TB-2) : elle ne suit pas `wrapLabel`, qu'elle appelle
  tel quel.

**Demandes** : aucune nouvelle. **Points ouverts** (aucune question nouvelle au propriétaire) : TB-D2, TB-D3, TB-D4, TB-D5,
TB-D8, TB-D9, TB-D11 ; TB-D10 : remplie par cette relance, à constater par la coordination.

### 2026-11-27 — TB-3 (D-274) : le tableau blanc branché

**UC** : aucun UC clos. TB-3 prépare UC-27 et UC-16 (TB-D3 reste ouverte) : le tableau blanc est rangé, relu, versionné et
exporté par le service, mais l'écran ne fait que le montrer en lecture seule ; le parcours sur le produit assemblé est celui
de TB-5.

**Base et machine** [résultat vérifié] — `git rev-parse HEAD origin/claude/orch-sauvegarde` au départ : `01b5dab13` deux fois,
branche `claude/tableau-blanc`, arbre propre ; la tête distante de la branche (`9f394e6b7`, relance 2) en est un ancêtre
(`git merge-base --is-ancestor` : code 0) : le push est une avance rapide, aucune fusion. Script de l'environnement :
`node_modules` présent (320 entrées, Node 22.23.5) ; `node scripts/ensure-electron.mjs` → « Binaire d'Electron déjà prêt » ;
`build/one` (`linux-x64`, `win32-x64`) et `build/access` (deux `.jar`) présents ; `bwrap --version` → « bubblewrap 0.9.0 ».
Clone superficiel au départ (`git cat-file -t 990da057` → « Not a valid object name ») : `git fetch --deepen=2000 origin
claude/orch-sauvegarde`, puis `990da057` lisible (« commit »), comme `961c5dc1` (lecteur v1 figé).
`node scripts/controle/check-overlaps.mjs --statique --chantier TABLEAU-BLANC` au début : « Verdict : aucun chevauchement
trouvé » (attributions doubles CH-141 listées, attendues).

**Recalage des numéros de ligne de la section « TB-3, lancement » sur `01b5dab13`** [résultat vérifié, `sed -n` et `git show`]
- **Ont bougé** :
  - `src/core/contracts/api/documents.ts` (BAO-14 étape 4 intégrée) : type de résultat de `documents.readDiagram` l. 1199 →
    **l. 1221** ; commentaire de `documents.createDiagram` l. 832-836 → **l. 838-843** ; `content: diagramModelSchema`
    l. 844 et 855 → **l. 850 et 861** ; l'import l. 25 n'a pas bougé.
  - `src/renderer/features/diagrams/DiagramEditor.tsx` : états près des l. 71-76 → **l. 70-78** (`loadError` l. 72) ; garde
    l. 107-109 → **l. 107-109 exact pour `setLoaded` (l. 108) et `setModel` (l. 109)**, `if (!current) return` l. 107 ; rendu
    l. 340 (`if (loadError)`) inchangé.
  - `src/core/diagrams/whiteboard-svg.ts` (relance 2, 30 lignes de plus) : `noteLines` l. 186-205 → **l. 214-234** ; l'import
    de `borderPoint` (l. 25) et la ligne qui plantait dans le cycle (l. 59, `const LINK = PALETTE.neutral.stroke`) n'ont pas
    bougé (ajouts faits plus bas).
- **N'ont pas bougé** (relus un à un) : `model.ts` (toutes les lignes citées ; fichier identique à `961c5dc1`, vérifié par
  `diff`), `svg-writer.ts` l. 14-16, 18-98, 167, `geometry.ts` l. 88, `outline.ts` l. 9-11, 110, 115, `whiteboard-model.ts`
  l. 81-85 et 114, `whiteboard-outline.ts` l. 11, `print-html.ts` l. 16, 36, 52, `diagram-store.ts` l. 16 et 28,
  `diagram-export.ts` l. 39 et 84, `model-ops.ts` l. 36, `png-export.ts` l. 7 et 32, `chart-svg.ts` l. 28
  (`src/core/documents/chart-svg.ts`, qui n'importe que `wrapLabel`), `schemas-t1-modele` l. 59 et 62,
  `schemas-t0-print-figures` l. 53, `schemas-t1-ecrivains` l. 104 et 229, `tableau-blanc-1-modele` l. 63,
  `tableau-blanc-2-ecrivains` l. 9 et 272-274, `tableau-blanc-r2-notes` l. 19, `scripts/controle/overlaps-lib.mjs`
  l. 688-690, e2e `schemas-t2-carte-reliee` l. 330 et 340.
- **Écart de texte, sans effet** : `schemas-r2-ouverture` est dans `tests/unit-web/` (la fiche le cite sans dossier).

**Fait, point par point** (« Attendu » de la section de lancement)

1. **Premier geste : `model-rules.ts`, `svg-parts.ts`, imports B1** [résultat vérifié]
   - `src/core/diagrams/model-rules.ts` (nouveau, interne) : `DIAGRAM_LIMITS`, `DIAGRAM_COLORS` (et `DiagramColor`),
     `DIAGRAM_ID_PATTERN`, `ITEM_ID_PATTERN`, `CONTROL`, `strict`, `id`, `coord`, `size`, `labelProblem`, `refusal`, `tooBig`,
     `newerFormatIn(value, latest)`. Il n'importe que `zod` et `PosError`. `model.ts` réexporte par leur nom les trois
     constantes et le type ; `label` de `model.ts` et `labelProblem`, `strict`, `id`, `coord`, `size`, `refusal`, `tooBig`,
     `newerFormatIn`, `ITEM_ID_PATTERN` et `CONTROL` de `whiteboard-model.ts` (copies de TB-1) ont disparu.
   - `src/core/diagrams/svg-parts.ts` (nouveau, interne) : `PALETTE`, `INK`, `LINE`, `FONT`, `FONT_SIZE`, `LINE_HEIGHT`,
     `CHAR_W`, `MARGIN`, `num`, `attrs`, `el`, `signs`, `splitSigns`, `displayLabel`, `wrapLabel`, `textBlock` et
     `borderPoint` (déplacé de `geometry.ts`, qui le réexporte par son nom). `svg-writer.ts` ne réexporte que `displayLabel` et
     `wrapLabel` ; les trois mesures locales de `whiteboard-svg.ts` (TB-D9) ont disparu.
   - Imports des `whiteboard-*.ts` : valeurs de `model-rules`, `svg-parts`, des autres `whiteboard-*` et de modules hors du
     dossier seulement ; `./geometry` (`Box`), `./svg-writer` (`DiagramSvg`, `DiagramSvgOptions`) et `./outline`
     (`OutlineEntry`) en `import type` séparés.
   - Sans changement de comportement hors R9 : empreinte TB-2 des dessins `c7e2f05f…1b74b8` (9 686 signes) inchangée ;
     octets de quatre schémas écrits par `encodeDiagram` (4 901 octets, SHA-256 `1b7f4719…4bf976`) et plans (790 signes,
     `71e460c3…c62752`) relevés sur `01b5dab13` **avant** tout changement (script jetable hors dépôt), retrouvés après,
     et gardés par `tableau-blanc-3-format`.
2. **Aiguillage sur `kind === 'whiteboard'`** [résultat vérifié] — une seule aide privée de `model.ts`, `presentsWhiteboard`
   (objet dont `kind` vaut exactement `whiteboard`), décide dans `checkDiagram` et `diagramModelSchema` ; `diagramSvg`,
   `outlineEntries` et `diagramOutline` portent chacun un renvoi explicite en tête. `diagramModelSchema` est
   `z.unknown().transform(...)` : il fait lire la valeur par le schéma de la sorte et reporte chaque défaut tel quel (message,
   chemin, code) ; pas de `z.union`. `checkDiagram`, `parseDiagramBytes` et `encodeDiagram` rendent `AnyDiagramModel` ;
   `emptyDiagram` passe par le contrôle étroit (`checkNarrow`, privé). « Sorte de schéma inconnue (carte d’idées, procédure ou
   tableau blanc attendu). » `DIAGRAM_SCHEMA_VERSION` (1), `DIAGRAM_KINDS`, `DIAGRAM_SHAPES`, `DiagramModel` et
   `newerDiagramFormat` inchangés ; types ajoutés `AnyDiagramModel` et `AnyDiagramKind`.
   **TB-D4 appliquée** : carte, procédure ou sorte inconnue en version 2 → « plus récent », `newerFormat: 2` (comme avant) ;
   tableau blanc en version 1 → « Version de format inconnue : un tableau blanc s’écrit en version 2. », sans marque ;
   tableau blanc en version 3 → « plus récent (format 3 ; ce poste lit le format 2) », `newerFormat: 3`.
3. **Service** [résultat vérifié] — `diagram-store.ts` : deux types. `diagram-export.ts` : libellé « Tableau blanc »
   (sous-titre du PDF) ; `.vsdx` refusé après la relecture validée et avant toute écriture : « Un tableau blanc ne s’exporte
   pas en .vsdx : exportez-le en SVG, en PNG ou en PDF. Rien n’a été écrit. » (`VALIDATION`). SVG, PDF et PNG par le chemin
   commun, depuis la version rangée ; le plan du tableau blanc est le texte de recherche (`content_text`). `service.ts` non
   touché.
4. **État intermédiaire de l'écran** [résultat vérifié] — `DiagramEditor.tsx` : un état `whiteboard` (titre, version, plan),
   la garde au chargement avant `setLoaded` et `setModel`, et son rendu avant celui de l'éditeur : titre, « Tableau blanc ·
   version N · lecture seule », la phrase « Ce schéma est un tableau blanc : ce poste ne modifie pas encore les tableaux
   blancs. Il est ouvert en lecture seule ; rien ne sera enregistré ici. Son plan est ci-dessous. », le plan (`outline` de
   `documents.readDiagram`, ligne à ligne, en texte) et « Retour aux schémas ». Ce n'est pas `loadError`. `model-ops.ts` :
   refus « Opération réservée à la carte et à la procédure. » ; `png-export.ts` : type du paramètre.
5. **Index** [résultat vérifié] — quatre lignes `export * from './whiteboard-…'` ; ni `model-rules` ni `svg-parts`.

**Fichiers** — `git diff --stat 01b5dab13` : 34 fichiers avant ce journal (code et essais : commit `2bdf2bc9d`).
- Attribués, modifiés : `src/core/diagrams/whiteboard-model.ts`, `whiteboard-svg.ts`, `whiteboard-outline.ts`,
  `whiteboard-simplify.ts` ; `tests/unit/tableau-blanc-1-modele.test.ts`, `-2-ecrivains`, `-r1-notes`, `-r2-notes` ; cette fiche.
- Attribués, nouveaux : `tests/unit/tableau-blanc-3-chargement.test.ts`, `-3-format`, `-3-libelles` ;
  `tests/unit-web/tableau-blanc-3-lecture-seule.test.ts` ; `tests/integration/tableau-blanc-3-rangement.test.ts`,
  `-3-deux-postes`, `-3-anonymise`, `-3-reprise` ; `tests/fixtures/tableau-blanc/lecteur-v1.ts` (copie de
  `git show 961c5dc1:src/core/diagrams/model.ts`, chemin d'un import et trois lignes d'en-tête exceptés).
- **Passages (annonces P-6, à recopier par la coordination aux journaux de `SCHEMAS-CONSTRUCTION.md` et de
  `BAO-16-EXPORTS-IMPRESSION.md`)** — rien d'autre que ce qui suit :
  - SCHEMAS, nouveaux par passage (CH-256) : `src/core/diagrams/model-rules.ts`, `src/core/diagrams/svg-parts.ts`.
  - SCHEMAS, `src/core/diagrams/model.ts` : commentaire de tête ; imports ; `DIAGRAM_LIMITS`, `DIAGRAM_COLORS`,
    `DiagramColor`, `DIAGRAM_ID_PATTERN` réexportés par leur nom depuis `model-rules.ts` ; aides privées retirées ; libellés
    par la règle commune (aide privée `labelText`) ; message « Sorte de schéma inconnue » ; schéma étroit rendu privé
    (`narrowModelSchema`) et `diagramModelSchema` par aiguillage ; types `AnyDiagramModel`, `AnyDiagramKind` ;
    `checkNarrow` privé, `checkDiagram` par aiguillage ; types rendus de `parseDiagramBytes` et `encodeDiagram` ;
    `emptyDiagram` par le contrôle étroit.
  - SCHEMAS, `src/core/diagrams/svg-writer.ts` : imports ; pièces déplacées vers `svg-parts.ts`, réexport de `displayLabel`
    et `wrapLabel` ; type et renvoi de `diagramSvg`. `geometry.ts` : `borderPoint` déplacé, réexporté par son nom.
    `outline.ts` : imports ; type et renvoi de `outlineEntries` et de `diagramOutline`. `index.ts` : quatre lignes (et un
    commentaire).
  - SCHEMAS, service : `src/backend/modules/documents/diagram-store.ts` (deux types) ; `diagram-export.ts` (libellé, refus
    `.vsdx`).
  - SCHEMAS, écran : `src/renderer/features/diagrams/DiagramEditor.tsx` (état, garde, rendu), `model-ops.ts` (refus dans
    `finish`), `png-export.ts` (import et type du paramètre).
  - COORD (CH-131) : `src/core/contracts/api/documents.ts` — import l. 25 (`type AnyDiagramModel` remplace
    `type DiagramModel`), type du résultat de `documents.readDiagram` l. 1221, commentaire de `documents.createDiagram`
    l. 838-843 ; `src/core/documents/print-html.ts` — import l. 16, commentaire l. 36, type l. 52 ; aucune ligne de rendu,
    `PRINT_CSP` inchangée (pour BAO-16 : la figure « graphique » et `chartSvg` ne sont pas touchés).
  - Essais d'autres responsables : `tests/unit/schemas-t1-modele.test.ts` l. 62 et `schemas-t0-print-figures.test.ts`
    l. 53 (`'whiteboard'` → `'bpmn'`) ; `schemas-t1-ecrivains.test.ts` l. 104 et 229 (modèle relu rétréci par une garde de
    sorte, deux lignes et un commentaire chacune).
- **Non touchés** (`git diff --stat 01b5dab13` ne les cite pas) : `service.ts`, `recovery-fields.ts`, `catalog.ts`,
  `index.html`, `ExportActions.tsx`, `NewDiagramDialog.tsx`, `kinds.ts`, `chart-svg.ts`, `documents-exports.ts`,
  `vsdx.ts`, `layout.ts`, `flow.ts`, `package.json`, `schemas-t2-garde-paquets`, `schemas-r2-format-png`,
  `docs/CONTRACTS.md` (voir TB-D12), `docs/DECISIONS.md`, `docs/STATUS.md`, le registre, `.github/`.

**Essais rouges d'abord** [résultat vérifié] — les huit fichiers `tableau-blanc-3-*` écrits avant tout code, puis
`npx vitest run tests/unit/tableau-blanc-3- tests/unit-web/tableau-blanc-3- tests/integration/tableau-blanc-3-` sur
`01b5dab13` : « Test Files 8 failed (8) · Tests 121 failed | 99 passed (220) ». Lignes réelles :
- `-3-chargement` (18 rouges sur 20) : « Error: Cannot find module '/src/core/diagrams/model-rules' imported from
  …/tableau-blanc-3-chargement.test.ts » ; « expected [ 'geometry', 'index', 'model', …(8) ] to deeply equal [ 'geometry',
  'index', 'model', …(10) ] » ; garde statique : « expected [ Array(1) ] to deeply equal [] » (trois fichiers), « expected
  [ …(2) ] to deeply equal [] » (`whiteboard-svg`) ; « whiteboard-model : WHITEBOARD_SCHEMA_VERSION: expected undefined to
  be 2 ».
- `-3-format` (22 rouges sur 53) : « PosError: Schéma refusé : écrit par une version plus récente de l’application (format 2 ;
  ce poste lit le format 1). » (portes communes) ; « expected [ { path: 'kind', …(2) }, …(7) ] to deeply equal [ { path:
  'schemaVersion', …(2) } ] » (messages du contrat) ; « expected [ 'DIAGRAM_SCHEMA_VERSION', …(43) ] to include
  'checkWhiteboard' ».
- `-3-libelles` (66 rouges sur 127) : « expected 'Schéma refusé : Nœud : libellé de plus de 300 caractères.' to be '' »
  (300 signes hors du plan de base, carte et procédure) ; tous les cas du tableau blanc : « expected 'Schéma refusé : écrit
  par une version…' to be 'Schéma refusé : Élément : libellé de …' ».
- `-3-lecture-seule` (2 rouges sur 3) : « expected '<div class="diagrams-root" data-testi…' to contain
  'data-testid="diagram-whiteboard-reado…' » (l'éditeur de la carte recevait le tableau blanc).
- `-3-rangement` (10 rouges sur 10), `-3-deux-postes` (1 sur 1), `-3-anonymise` (1 sur 1) : « PosError: Paramètres
  invalides. » (le contrat refusait le tableau blanc).
- `-3-reprise` : **vert dès avant** pour quatre cas sur cinq, et c'est attendu — cet essai joue un poste d'avant le tableau
  blanc, que le code de `01b5dab13` était encore ; le cinquième cas était rouge par une faute de l'essai (la copie de
  travail remplacée n'était pas relevée : `documents.syncExternal` manquait), corrigée avant tout code : « Test Files 1
  passed (1) · Tests 5 passed (5) » sur `01b5dab13`. Il reste vert après, le poste ancien étant joué par le lecteur figé.

**Essais verts** [résultat vérifié] — après le code, `npx vitest run tests/unit/schemas- tests/unit-web/schemas-
tests/integration/schemas- tests/unit/tableau-blanc- tests/unit-web/tableau-blanc- tests/integration/tableau-blanc-` :
d'abord « Test Files 2 failed | 35 passed (37) · Tests 2 failed | 733 passed (735) » — deux fautes d'essai, corrigées :
(a) `-3-format` exigeait le même **code** `zod` pour « libellé de 301 caractères » : il passe de `too_big` à `custom`
(règle commune), le message et le chemin sont les mêmes — cas sorti du tableau et écrit à part, les deux codes nommés ;
(b) `-3-rangement` cherchait « href= » et « url( » dans tout le SVG, alors que les libellés hostiles les portent **en
texte** : la recherche porte maintenant sur les balises. Puis : voir « Vérifications finales ».
- `-3-chargement` : 13 modules importés chacun en premier après `vi.resetModules()` ; garde statique des quatre
  `whiteboard-*.ts` (et un contrôle de la garde elle-même) ; garde calculée sur `Object.keys` de `model-rules`, de
  `svg-parts` et de l'index — seuls sortent `DIAGRAM_COLORS`, `DIAGRAM_ID_PATTERN`, `DIAGRAM_LIMITS`, `borderPoint`,
  `displayLabel`, `wrapLabel`, et ce sont les mêmes valeurs ; les quatre fichiers du tableau blanc sortent en entier.
- `-3-format` : octets, dessins et plans à l'octet ; portes communes ; aiguillage tenu à la seule valeur `whiteboard`
  (`'Whiteboard'`, tableau, objet, `undefined`… suivent la règle des schémas) ; TB-D4 ; lecteur v1 figé (`newerFormat: 2`
  par `checkDiagram`, `parseDiagramBytes`, `encodeDiagram` ; carte écrite aujourd'hui relue par lui) ; messages du contrat :
  22 défauts de carte ou de procédure comparés au schéma v1 figé (message, chemin, code), 10 défauts de tableau blanc
  comparés à `whiteboardModelSchema`, chemin préfixé dans un objet du contrat ; PNG.
- `-3-libelles` : 9 porteurs de libellé (nœud, lien, étape, couloir ; rectangle, ellipse, losange, texte, flèche).
- `-3-rangement` : 10 cas (créer, relire, version avec `baseVersion`, version ancienne, dix refus nommés par les deux
  méthodes sans écriture, `CONFLICT`, projet clos puis archivé, SVG, SVG d'une version ancienne aux libellés hostiles, PDF,
  `.vsdx`, PNG, PDF au-delà de 20 Mio).
- `-3-deux-postes`, `-3-anonymise` (note, texte et libellé de flèche), `-3-reprise`, `-3-lecture-seule`.

**Mutations** [résultat vérifié] — une à la fois, par script, fichier rétabli par `git checkout --` après chacune
(`git status --short` vide à la fin). Toutes tuées :
- T1 renvoi de `diagramSvg` retiré → `-3-format` : « Tests 1 failed | 52 passed (53) » (« dessiné par `diagramSvg` »).
- T2 `z.union([…])` → `schemas-t0-contrat` et `-3-format` : « Test Files 2 failed (2) · Tests 22 failed | 57 passed (79) ».
- T3 seuil commun 2 → `schemas-t1-modele` (« version 2 (format plus récent, relance 2) », l. 59) et `-3-format` :
  « Test Files 2 failed (2) · Tests 3 failed | 119 passed (122) ».
- T4 refus `.vsdx` retiré → `-3-rangement` : « Tests 1 failed | 9 passed (10) ».
- T5 `whiteboard-model.ts` importe de nouveau `./model` → `-3-chargement` : « Tests 14 failed | 8 passed (22) » (les
  modules ne se chargent plus, et la garde statique).
- T6 `num` réexporté par l'index → `-3-chargement` : « Tests 1 failed | 21 passed (22) » (garde calculée).
- T7 garde de lecture seule retirée → `-3-lecture-seule` : « Tests 2 failed | 1 passed (3) ».
- T8 renvoi de `outlineEntries` retiré → `-3-format` et `-3-rangement` (plan du PDF) : « Test Files 2 failed | 1 passed (3)
  · Tests 2 failed | 62 passed (64) ». **`-3-anonymise` ne la tue pas** (écart avec la fiche, dit ici) : le texte rangé vient
  de `diagramOutline`, qui porte son propre renvoi. Les **deux** renvois du plan retirés (T8c) : « Test Files 3 failed (3) ·
  Tests 5 failed | 59 passed (64) », dont `-3-anonymise`. Le renvoi de `diagramOutline` retiré **seul** (T8b, de mon fait) :
  « Tests 54 passed (54) » — mutant équivalent : sans lui, `diagramOutline` passe par `outlineEntries` (qui renvoie) et écrit
  les mêmes lignes ; le renvoi est gardé parce que la fiche exige un renvoi explicite dans chaque porte, jamais une branche
  par défaut.
- T9 `labelProblem` compté en unités UTF-16 → `-3-libelles` : « Tests 18 failed | 109 passed (127) ».
- T10 sonde de `r2-notes` laissée sur `svg-writer` → `r2-notes` : « Tests 11 failed | 4 passed (15) » (« expected [] to have
  a length of 20 but got +0 » : aucun appel relevé) ; les deux sondes laissées : « Tests 19 failed | 34 passed (53) ».
- T11 `whiteboard-outline.ts` importe `displayLabel` de `./svg-writer` → garde statique de `-3-chargement` : « Tests 1
  failed | 21 passed (22) ».

**Ligne proposée pour le journal § 8 de `docs/CONTRACTS.md`** (non écrite par la session : demande TB-D12)

> | 2026-11-27 | `src/core/contracts/api/documents.ts` (type du résultat de `documents.readDiagram` : `content:
> AnyDiagramModel` ; commentaire de `documents.createDiagram` ; aucune méthode, aucun droit, aucune ligne de
> `recovery-fields.ts`), `src/core/documents/print-html.ts` (`PrintDiagramFigure.model: AnyDiagramModel` ; aucune ligne de
> rendu, `PRINT_CSP` inchangée), `src/core/diagrams/{model,model-rules,whiteboard-model}.ts` (chantier TABLEAU-BLANC, étape
> TB-3 ; prépare UC-27 et UC-16 ; D-262, D-272, D-274 ; CH-131, CH-141, CH-256) | **Contenu admis élargi : le tableau blanc,
> troisième sorte de schéma.** `diagramModelSchema` (contenu de `documents.createDiagram` et de
> `documents.saveDiagramVersion`) admet, par aiguillage sur `kind === 'whiteboard'`, un tableau blanc en `schemaVersion: 2`
> (formes, notes sur plusieurs lignes, textes, flèches, tracés bornés) ; la carte et la procédure restent en
> `schemaVersion: 1`, écrites à l'octet comme avant. « Plus récent » se juge par sorte (carte, procédure ou sorte inconnue
> au-delà de 1 ; tableau blanc au-delà de 2). `documents.readDiagram` rend `content: AnyDiagramModel` (`DiagramModel |
> WhiteboardModel`, à distinguer par `kind`). La figure imprimée admet un tableau blanc. **Libellés comptés en signes**
> (R9) : la borne de 300 vaut en signes (`Array.from`) pour la carte, la procédure et le tableau blanc ; un libellé de 300
> caractères hors du plan de base (600 unités UTF-16), refusé avant, est admis. `documents.exportDiagram` refuse `vsdx` pour
> un tableau blanc (« Un tableau blanc ne s’exporte pas en .vsdx… ») ; SVG, PDF et PNG par les chemins existants.
> Compatibilité : un poste d'avant lit un tableau blanc comme « écrit par une version plus récente » (`newerFormat: 2`) et
> refuse un appel rejoué qui en porte un (« Version de format inconnue ») : en équipe, tous les postes doivent être à jour. |

**Limites** (R14 ; à reprendre au guide en TB-5)
- **Aucune preuve sur le produit assemblé pour le tableau blanc** : les e2e lancés prouvent la non-régression des schémas.
  L'écran de lecture seule est prouvé par un rendu du composant réel hors navigateur (voir « Propositions »), pas par un e2e.
- **Rien n'est modifiable avant TB-5**, et l'écran de lecture seule **n'offre aucun export** (`ExportActions` n'y est pas
  rendu, pour ne rien ajouter aux passages) : les exports d'un tableau blanc existent par le service (prouvés par l'API),
  pas encore à l'écran. Aucun tableau blanc ne peut être créé depuis l'écran (`NewDiagramDialog`, `kinds.ts` : TB-5).
- **Impression** : un tableau blanc dont le SVG dépasse 20 Mio ne s'imprime pas (« Impression impossible : le document
  dépasse 20 Mio. Réduisez le contenu, puis recommencez. », prouvé sur le pire cas de taille, 34 795 616 octets) ; le SVG
  reste exporté. L'impression réelle d'un tableau blanc (imprimeur d'Electron) n'est pas essayée : imprimeur de substitution.
- **PNG** : pour le plus grand cadre possible (202 048 × 202 048), `pngScaleFor` rend 1/25 ; lisibilité et mémoire de la
  fenêtre non prouvées avant TB-6. Mesuré par la porte commune : pire cas de taille dessiné en 1 259 ms (une passe, suite
  d'essais en cours sur la machine).
- **`.vsdx`** : jamais pour un tableau blanc.
- **En équipe** : tous les postes doivent être à jour. Un poste ancien lit un tableau blanc comme « plus récent » (lecture
  seule) et refuse un appel repris qui en porte un. `-3-reprise` joue ce poste avec le lecteur v1 figé monté à la place de
  `model.ts` dans le produit ; **la mécanique de reprise elle-même n'y est pas rejouée** (elle appelle les mêmes méthodes
  par le même contrat). `-3-deux-postes` ne met en jeu que deux postes à jour.
- **Libellés** : 300 signes au noyau ; l'écran (`cleanLabel`) coupe à 300 unités, plus strict. Vérifié hors essai : une carte
  au libellé de 300 signes hors du plan de base s'exporte en `.vsdx` sans demi-caractère (constaté : aucun substitut isolé dans l'archive, « … » présent ;
  la cause n'a pas été cherchée plus loin).
- **Détail de refus changé** (non exposé : le répartiteur ne rend que le chemin et le message) : le code `zod` du défaut
  « libellé de plus de 300 caractères » passe de `too_big` à `custom` ; un libellé à la fois trop long et porteur d'un
  caractère de contrôle rend un seul défaut (le premier) au lieu de deux. Gardé par `-3-format`.
- Un document peut changer de sorte d'une version à l'autre (carte, puis tableau blanc) : comme entre carte et procédure
  avant TB-3 ; constaté par `-3-rangement`, non décidé ici.

**Propositions de la session** (choix prudents sur des cas non écrits ; réversibles)
- **Essai d'écran en `.test.ts`, par un moteur de crochets** [proposition appliquée] : la fiche nomme
  `tests/unit-web/tableau-blanc-3-lecture-seule.test.tsx`, mais la suite ne prend que `*.test.ts`
  (`tests/helpers/config-essais.mts` l. 10) et aucun environnement de navigateur n'est installé (ni `jsdom`, ni
  `happy-dom`, ni `@testing-library`). Écrit en `.test.ts` : le composant réel `DiagramEditor` est appelé avec un petit
  moteur de crochets (précédent : `cal-l-integration-ecrans`), son chargement réel tourne sur un client simulé, puis son
  résultat est rendu par `renderToStaticMarkup`. Voir TB-D13.
- **`docs/CONTRACTS.md` non touché** [proposition appliquée] : la fiche l'attribue (une ligne), la consigne commune de la
  vague l'interdit ; choix le plus prudent, la ligne est proposée ci-dessus (TB-D12).
- **Aide privée `labelText` dans `model.ts`** [proposition appliquée] : `model-rules.ts` porte la seule règle
  (`labelProblem`) ; `model.ts` et `whiteboard-model.ts` l'appellent chacun depuis un `superRefine` de cinq lignes (la liste
  des exports de `model-rules.ts` écrite par la fiche n'a pas été élargie d'une aide `zod`).
- **Refus `.vsdx` placé après la relecture validée** [proposition appliquée] : la sorte n'est connue qu'une fois le fichier
  relu ; la destination est contrôlée avant, comme pour les autres formats, et rien n'est écrit.

**Vérifications finales** [résultat vérifié]
- `npm run typecheck` : code 0 (les deux `tsc`). Relevé en cours de route, voie appliquée : `tsc -p tsconfig.node.json` →
  2 erreurs de fond, toutes deux dans `schemas-t1-ecrivains` (l. 104 et 229), comme l'annonçait la coordination (plus les
  imports attendus de `tableau-blanc-2-ecrivains`) ; `tsc -p tsconfig.web.json` → aucune erreur dans `src` (la garde de
  l'écran était déjà écrite ; une seule erreur, dans mon essai : `setImmediate` inconnu du projet web, remplacé).
- `npm run lint:boundaries` : « Frontières d’architecture : conformes. » (code 0).
- `node scripts/controle/check-overlaps.mjs --statique --chantier TABLEAU-BLANC`, à la fin : « Verdict : aucun chevauchement
  trouvé ».
- `npx vitest run tests/unit/schemas- tests/unit-web/schemas- tests/integration/schemas- tests/unit/tableau-blanc-
  tests/unit-web/tableau-blanc- tests/integration/tableau-blanc- tests/unit-web/ui-sombre-clair-identique
  tests/unit/onglets-projet-garde` : « Test Files 39 passed (39) · Tests 832 passed (832) » (19,8 s) — les 21 fichiers
  `schemas-*`, les 16 `tableau-blanc-*` (8 d'avant, 8 de TB-3), et les deux gardes.
- `npm test` (suite entière, sur le commit `2bdf2bc9d`) : « Test Files 2022 passed | 5 skipped (2027) · Tests 23299 passed |
  2 expected fail | 129 skipped (23430) », code 0, 2 362 s.
- `node scripts/build.mjs` : « Build terminé : dist/ (78 paquets regroupés…) », code 0. Puis, sur ce produit assemblé,
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/schemas-t2-carte-reliee.spec.ts
  tests/e2e/schemas-t3-procedure.spec.ts tests/e2e/schemas-t4-exports.spec.ts` : « 6 passed (35.0s) », code 0 — dont
  « format plus récent : la version écrite par une application plus récente n’est jamais masquée » (carte en version 2,
  l. 330 et 340). **Ces e2e prouvent la non-régression des schémas, pas le tableau blanc.**
- `npm run licenses` : code 0 (aucune dépendance ajoutée). `grep -n "Date.now\|performance.now"` sur les essais
  `tableau-blanc-3-*` : aucune ligne (aucune mesure de durée dans un essai).
- Un seul vitest à la fois ; ni tolérance ni retentative ; aucun `git stash` ; aucune exécution GitHub.
- Incident d'écriture, corrigé avant tout essai vert : dans `model-rules.ts` et `tableau-blanc-3-libelles`, les échappements
  ` ` et ` ` avaient été écrits en caractères réels (l'expression régulière `CONTROL` ne se lisait plus) ; rétablis
  en échappements, puis recherche de tout caractère de contrôle en clair dans les fichiers touchés : aucun autre.

**Poussé** — code et essais : `2bdf2bc9d` (avance rapide depuis `9f394e6b7`, sans fusion) ; ce journal : commit suivant.
Les numéros de ligne internes de cette fiche cités par la section de lancement (l. 452-453, 469-470) sont décalés d'une
ligne (en-tête « État de la fiche » allongé).

**Demandes** : TB-D12 (ligne § 8), TB-D13 (essai d'écran sans navigateur), TB-D14 (annonces P-6), TB-D15 (exports à l'écran
en lecture seule), TB-D16 (mutation T8). **Questions au propriétaire** : aucune nouvelle (aucune règle métier nouvelle).
**Points ouverts** : TB-D3 (rattachement aux UC) ; TB-D11 côté fenêtre (PNG réduit, SVG de 34 Mio : TB-6) ; TB-D2, TB-D4,
TB-D5, TB-D8, TB-D9 : appliquées par cette étape, à constater par la coordination au moment C.

### 2026-11-27 — TB-4 (D-274) : canevas du tableau blanc, non branché

**Base et branche.** `claude/tableau-blanc-4`, partie de `f32f49f3f` (tête de `claude/orch-sauvegarde`, corrections du moment A
comprises). Consigne suivie : « TB-4, lancement » **et ses corrections du moment A** (elles priment), paragraphe « TB-4 » des
« Résultats attendus ».

**Contrôle, au début et à la fin.** `node scripts/controle/check-overlaps.mjs --statique --chantier TABLEAU-BLANC` : code 0,
« Bloquants nouveaux (0) », « Bloquants déjà connus (registre) (0) », quatre `UC_PARTAGE` à examiner (UC-16, UC-21, UC-23,
UC-27, déjà connus des fiches) et quatre informations `ATTRIBUTION_DOUBLE · CH-141` (les attributions `whiteboard-*` dans les
dossiers de SCHEMAS, accordées) ; « Verdict : aucun chevauchement trouvé ». Même résultat à la fin.

**UC.** Aucun clos par cette étape (TB-D3 tranchée : UC-27 et UC-16, simple traçabilité). Le canevas n'est **pas branché** :
la garde de lecture seule de TB-3 dans `DiagramEditor.tsx` reste (fichier non touché) ; l'éditeur et la création viennent avec TB-5.

**Fichiers (tous nouveaux ; aucun fichier existant modifié hors de cette fiche).**
- `src/renderer/features/diagrams/whiteboard-ops.ts` — opérations pures : `addElement`, `renameElement`, `removeElement`,
  `placeElement`, `moveElement`, `resizeElement`, `setElementColor`, `setNoteItem`, `linkElements`, `unlinkElements`,
  `setArrowLabel`, `addStroke`, `eraseStroke` ; `cleanNoteText` (lignes vides des deux bouts retirées par l'écran, rien
  d'autre) ; annulation `pushUndo` et `WHITEBOARD_UNDO_MAX = 50` (commentaire qui renvoie à `UNDO_MAX` de `DiagramEditor.tsx`).
  Type `WhiteboardOpResult` de même forme qu'`OpResult`. Chaque opération appelle `checkWhiteboard` **pour valider seulement**,
  rend le message du noyau sans « Schéma refusé : » et rend `next` (copie superficielle ; jamais la copie neuve du noyau).
- `src/renderer/components/diagram/whiteboard-ink-points.ts` — logique pure du crayon : `startInk`, `addInkPoint` (valeurs non
  finies et positions répétées ignorées ; au-delà de `rawPoints`, la suite est coupée **avant** la simplification),
  `finishInk` (`simplifyPoints` du noyau, puis coupe **après** à `pointsPerStroke` ; un simple clic laisse un point posé ;
  phrase « Tracé coupé : … » rendue à l'appelant ; refus du noyau rendu en texte).
- `src/renderer/components/diagram/whiteboard-flow.ts` — modèle → brique, sens unique : `toWhiteboardFlowNodes` (position et
  taille par `whiteboardNodeBox`, nom accessible tiré de `whiteboardOutlineEntries`, libellé de tâche par le `taskLabelOf` de
  l'appelant), `toWhiteboardFlowEdges` (flèche entre deux éléments, pointe et libellé), `strokePointsAttr` (nombres seulement),
  outils `WHITEBOARD_TOOLS` et `toolShape`.
- `src/renderer/components/diagram/whiteboard-ink.tsx` — calque des tracés dans la vue (`ViewportPortal`), capture du pointeur
  (`screenToFlowPosition`, `setPointerCapture`), gomme au clic sur un tracé, pointe d'une flèche libre par un repère SVG défini
  dans le calque (`markerEnd="url(#…)"` : référence interne au document, aucune adresse ; à regarder par la relecture).
- `src/renderer/components/diagram/whiteboard-canvas.tsx` — canevas : outils sélection, rectangle, ellipse, losange, note,
  texte (clic dans le dessin), flèche (clic sur un élément puis sur un autre, ou poignées), crayon, gomme ; `NodeResizer`
  borné par `DIAGRAM_LIMITS.minSize` et `maxSize` ; déplacer ; vue et zoom par la brique ; phrase (refus, tracé coupé) en
  `<p role="status">` **sous** le canevas.
- `src/renderer/components/diagram/whiteboard.css` — seulement des `var(--diagram-…)` existants et des jetons communs du produit
  (`--border`, `--surface`, `--text`, `--focus`, `--radius`) ; ni couleur en dur, ni `url(`, ni `@import` ; **aucun jeton
  ajouté à `styles.css`** (18 jetons, garde verte).
- Essais : `tests/unit-web/tableau-blanc-4-operations.test.ts` (15), `-4-trace.test.ts` (8), `-4-annulation.test.ts` (2),
  `-4-flux.test.ts` (10 ; dont trois rendus du composant par `renderToStaticMarkup`). Tous en `.ts` (correction 1).

**Réemploi (CH-12), sans recopie.** Noyau : `checkWhiteboard`, `simplifyPoints`, `WHITEBOARD_LIMITS`, `whiteboardNodeBox`,
`WHITEBOARD_DEFAULT_SIZE` (par `whiteboardNodeBox`), `WHITEBOARD_STROKE_PX`, `whiteboardOutlineEntries`, `displayLabel`,
`DIAGRAM_LIMITS`, `DIAGRAM_COLORS` ; écran : `cleanLabel` (`model-ops.ts`), la feuille `diagram.css` (classe `diagram-canvas`,
`diagram-color--…`, `diagram-edge`, `diagram-node__task`). `noteTextProblem` et `roundCoord` ne sont pas appelés directement :
la règle des notes est jugée par `checkWhiteboard` (qui l'appelle), l'arrondi est fait par `simplifyPoints`. **Écrits ici,
faute d'aide exportée** (petits, propres au tableau blanc) : la phrase « « X » … » d'une opération (première ligne du texte),
`without` (retrait d'une clé, une ligne, comme dans `model-ops.ts`, privé) — à réunir si la coordination le veut. **Non
recopiés, demandés** : `freeId` (TB-D17), `ARIA_FR`, `ATTRIBUTION_LABEL`, `useColorMode` (TB-D18). Aucun paquet nouveau.

**Essais rouges d'abord** (avant tout code, `npx vitest run tests/unit-web/tableau-blanc-4-*.test.ts`) :
« FAIL tests/unit-web/tableau-blanc-4-operations.test.ts · Error: Cannot find module
'../../src/renderer/features/diagrams/whiteboard-ops' » ; « FAIL tests/unit-web/tableau-blanc-4-trace.test.ts · Error: Cannot
find module '../../src/renderer/components/diagram/whiteboard-ink-points' » ; « Test Files 4 failed (4) · Tests no tests ».

**Puis verts.** Même commande : « Test Files 4 passed (4) · Tests 35 passed (35) ». Deux corrections d'essai en route, dites :
dans `-4-flux`, la recherche de balises hostiles prenait le lien de la mention « React Flow » (écrit par la brique, voulu :
il est maintenant compté, un seul, puis écarté) et des textes **échappés** (`&quot; onload=&quot;`) pour des attributs ; elle
cherche maintenant les vrais attributs (`\s(on…|href|src)="`). Dans `-4-annulation`, les modules `node:v8` et `node:vm` sont
chargés par leur nom (la configuration de types de l'écran ne connaît pas Node), comme `bao8-export-ecran`.

**Mutations** (une à la fois, fichier remis après chacune ; même commande) — toutes tuées :
- M1 « opération qui ne revalide pas par le noyau » (`checkWhiteboard(next)` retiré de `finish`) : 9 essais rouges sur 35
  (dont « chaque opération revalide : un modèle reçu déjà invalide reste refusé »).
- M2a « tracé non borné, points bruts » (borne `rawPoints` de `addInkPoint` retirée) : 1 rouge (« points bruts : au-delà de
  rawPoints… »).
- M2b « tracé non borné, points rangés » (coupe après simplification retirée) : 2 rouges (dont « un zigzag … est coupé à
  pointsPerStroke après la simplification »). Les bornes du nombre de tracés et du total des points sont celles du noyau :
  couvertes par M1 (essai « un tracé … au-delà d'une borne est refusé avec la phrase du noyau »).
- M3a « annulation qui copie l'état » (`structuredClone(base)` dans `pushUndo`) : 2 rouges.
- M3b « opération qui rend la copie neuve du noyau » (`next = checkWhiteboard(next)`) : 4 rouges (identité des tracés).
- **Mesure de la mémoire** (`-4-annulation`, 50 gestes sur 20 tracés de 5 000 points, ramasse-miettes appelé avant chaque
  mesure) : vert **362 040 octets** retenus ; mutant « copie des seules listes de points » dans `pushUndo` : **80 480 536
  octets** ; borne de l'essai : 16 Mio (l'identité `===` échoue d'abord, la mesure n'est qu'une borne large).

**Autres vérifications.**
- `npm run typecheck` : code 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. » (`@xyflow/react` importé
  seulement sous `src/renderer/components/diagram/`).
- `npx vitest run tests/unit-web/tableau-blanc- tests/unit-web/schemas- tests/unit/tableau-blanc- tests/unit/schemas-
  tests/integration/tableau-blanc- tests/integration/schemas-` : « Test Files 41 passed (41) · Tests 770 passed (770) » — dont
  la garde `schemas-t2-garde-paquets` (importations du dossier : `@dagrejs/dagre`, `@xyflow/react`, sa feuille ; ni HTML
  injecté, ni requête, ni adresse ; liste fermée des méthodes inchangée : le canevas n'en appelle aucune).
- `node scripts/build.mjs` : « Build terminé : dist/ (78 paquets regroupés…) », code 0 (le canevas n'est importé par aucun écran :
  il n'entre pas encore dans le paquet). `npm run licenses` : code 0 (aucune dépendance ajoutée).
- Non lancés : la suite entière (`npm test`, environ 40 minutes à TB-3) et les e2e (aucun e2e à TB-4 ; rien n'est branché).
- Un seul vitest à la fois ; aucune exécution GitHub ; `.github/` non touché.

**Limites.**
- Le **geste réel** (souris, pointeur, `NodeResizer`, clic dans le dessin, outil flèche, gomme) n'est éprouvé par aucun essai :
  la suite n'a pas de navigateur ; il reste à l'e2e de TB-5. Le rendu par `renderToStaticMarkup` ne montre ni le calque des
  tracés (`ViewportPortal` ne rend rien sans la vue montée) ni les libellés français de la brique (posés par un effet).
- À l'écran, une flèche part de la poignée droite et arrive à la poignée gauche (comme les schémas) ; le SVG exporté la trace de
  bord à bord (`whiteboard-svg.ts`) : même lien, dessin différent.
- Sans TB-D18 : pas de boutons de zoom ; thème par les jetons seulement (voir la demande).
- Sans TB-D17 : l'appelant (TB-5) fournit les identifiants.
- Le geste en cours est redessiné en entier à chaque position gardée (au plus 10 000 positions par geste : coût borné, non
  mesuré à l'écran).

**Demandes** : TB-D17 (export de `freeId`), TB-D18 (export de `ARIA_FR`, `ATTRIBUTION_LABEL`, `useColorMode`). **Questions au
propriétaire** : aucune (aucune règle métier nouvelle ; cas rares tranchés au plus prudent : point hors des bornes refusé et
dit, jamais ramené en silence ; tracé qui ferait dépasser le total refusé par le noyau, jamais coupé en silence).

### 2026-11-30 — TB-5 (D-274) : éditeur du tableau blanc, création et parcours

**Base et branche.** `claude/tableau-blanc-5`, partie de `f4f8608` (tête de `claude/orch-sauvegarde`). Consigne suivie :
« TB-5, lancement » **avec ses corrections de la relecture du moment A et les décisions de la coordination** (ordre de
priorité : décisions, corrections, texte), paragraphe « TB-5 » des « Résultats attendus ». Historique approfondi
(`git fetch --deepen=2000`) pour l'essai `ui-sombre-clair-identique` (base `990da057` absente du clone superficiel).

**Contrôle, au début et à la fin.** `node scripts/controle/check-overlaps.mjs --statique --chantier TABLEAU-BLANC` : code 0,
« Bloquants nouveaux (0) », « Bloquants déjà connus (registre) (0) », quatre `UC_PARTAGE` déjà connus (UC-16, UC-21, UC-23,
UC-27), quatre `ATTRIBUTION_DOUBLE · CH-141` ; « **Verdict : aucun chevauchement trouvé** ». Même résultat à la fin.

**UC.** UC-27 (le tableau blanc se crée, s'enregistre en versions, se rouvre, se range comme document du projet) et UC-16 (note
reliée à une tâche : seul l'identifiant est rangé, libellé par `task-labels.ts`) — **servis à l'écran, non clos** : le
parcours est vérifié sur le produit construit de la branche, pas sur le produit assemblé (orchestrateur).

**Fichiers.**
- Nouveaux : `src/renderer/features/diagrams/WhiteboardEditor.tsx` (éditeur, chargé à la demande ; canevas chargé à la demande
  par lui), `src/renderer/features/diagrams/whiteboard.css` (barre d'outils ; jetons existants seulement),
  `tests/unit-web/tableau-blanc-5-{ecran-export,regle-commune,identifiants,jetons,creation,editeur}.test.ts`,
  `tests/e2e/tableau-blanc-5-parcours.spec.ts`, `tests/fixtures/tableau-blanc/crochets.ts` (moteur de crochets repris du
  montage de TB-3, sans type de React : la fixture est compilée avec le projet « node », où les types de React tiraient ceux
  du DOM et cassaient 74 lignes d'e2e — constaté, corrigé avant tout commit).
- Du chantier : `src/core/diagrams/whiteboard-svg.ts` (point 3 : `whiteboardNodeColor` exportée, employée par `nodeSvg` ;
  `NOTE_PADDING` exporté — rien d'autre), `components/diagram/whiteboard-flow.ts` (couleur par `whiteboardNodeColor`,
  `colored`, `align` par `textAlign`, `padding` = `NOTE_PADDING` pour une note), `components/diagram/whiteboard-canvas.tsx`
  (`data-align`, remplissage en ligne, `Controls`, `colorMode`, `ARIA_FR` réemployé sous les descriptions propres ; en-tête),
  `components/diagram/whiteboard.css` (règles de la note : plus de `padding` ni d'alignement propre ; alignement par
  `data-align` ; texte coloré), `features/diagrams/whiteboard-ops.ts` (`newWhiteboardId` ; en-tête corrigé),
  `tests/unit-web/tableau-blanc-4-flux.test.ts` (racine simulée pour `useColorMode` ; une attente changée, ci-dessous).
- **Passages (CH-276), annoncés ici (P-6, zone SCHEMAS)** :
  - `src/renderer/features/diagrams/model-ops.ts` : le mot `export` devant `freeId` (TB-D17). Rien d'autre.
  - `src/renderer/components/diagram/DiagramCanvas.tsx` : le mot `export` devant `ARIA_FR` et `useColorMode` (TB-D18 accordée
    pour **deux noms sur trois** ; `ATTRIBUTION_LABEL` non exporté, l'attribution du tableau blanc reste la sienne). Rien d'autre.
  - `src/renderer/features/diagrams/DiagramEditor.tsx` : garde de lecture seule de TB-3 (état et bloc de rendu) **remplacée**
    par le renvoi : `lazy(() => import('./WhiteboardEditor'))`, `import type { WhiteboardOpened }`, état `whiteboard` qui
    garde **la lecture déjà faite** (`read`, `skipped`, `newerFormat`, droit lu), rendu `<Suspense><WhiteboardEditor …/>` dans
    une enveloppe qui porte les refus existants du collage et du dépôt (`onPaste`, `refuseDrop`) ; la phrase (`message`,
    `setMessage`) et `COLOR_LABELS` sont passés à l'éditeur du tableau blanc (TB-D19). Aucune seconde lecture.
  - `src/renderer/features/diagrams/kinds.ts` : entrée « Tableau blanc » après « Procédure », type de `kind` élargi à
    `AnyDiagramKind`, clé `whiteboard` de `DIAGRAM_KIND_LABELS`.
  - `src/renderer/features/diagrams/NewDiagramDialog.tsx` : contenu vide par `emptyWhiteboard()` pour la sorte « Tableau
    blanc » ; type de l'état élargi à `AnyDiagramKind` (import).
  - `tests/unit-web/tableau-blanc-3-lecture-seule.test.ts` : en-tête ; les deux essais de la garde remplacés par le renvoi
    (attentes anciennes citées dans le fichier : « phrase et plan montrés ; ni éditeur, ni bouton Enregistrer » et « un plan
    hostile reste du texte ») ; « une carte d'idées garde son éditeur » inchangé.
  - `tests/e2e/schemas-t2-carte.spec.ts` (l. 327-343) : morceaux portant React Flow `['DiagramCanvas', 'layout']` →
    `['DiagramCanvas', 'layout', 'whiteboard-canvas']` ; une feuille `whiteboard-canvas*.css` de plus, sous la même règle (ni
    `url(`, ni `@font-face`, ni `@import`, ni adresse). Rien de relâché (code évalué, requêtes : même vérification sur les trois).
- Partagé, ajouts : `docs/guide/04-projets-vues.md` — sous-section « Le tableau blanc » dans « Les schémas » (outils, notes,
  clavier, crayon sans clavier, exports sans `.vsdx`, limites dont lignes vides retirées — R2 — et postes à jour en équipe) ;
  et, selon la correction 4, la liste des sortes (l. 1358-1361), le choix à la création (l. 1371-1374) et la ligne des
  libellés de « Limites à connaître ».
- Non touchés : `styles.css` (aucun jeton nouveau), `ExportActions.tsx`, `index.tsx`, `extras.tsx`, `documents.ts`,
  `schemas-t2-garde-paquets.test.ts` (vert sans changement : aucune méthode appelée de plus, `EXPECTED_CALLS` inchangée).

**Décisions appliquées.** Renvoi avec la lecture déjà faite, éditeur en `lazy` ; exports par `ExportActions` avec
`SERVICE_FORMATS` sans `.vsdx` (TB-D15) ; `newWhiteboardId(model, 'n' | 's')` = `freeId` sur l'union des identifiants des
éléments et des tracés ; R3 : toute opération réussie (dont un tracé) remet la phrase du canevas à `null` ; écran comme
l'export : note jaune par défaut, texte de note à gauche et au milieu en hauteur, élément « texte » à gauche, remplissage
`NOTE_PADDING` posé en ligne. Clavier : Alt + N met le focus sur « Ajouter » (Note, Texte, Rectangle, Ellipse, Losange ;
flèches gauche et droite, Entrée), F2, Alt + L, Alt + flèches (`MOVE_STEP`, `MOVE_BIG_STEP` réemployés), Suppr, Ctrl + Z
(`pushUndo`, 50 états), Ctrl + S ; note en `<textarea>` (Entrée = retour à la ligne, Ctrl + Entrée valide, Échap abandonne).
Version ancienne ouverte : mêmes règles et phrases que l'éditeur des schémas (`olderOpenSentence`, `RESTART_LABEL`).

**Essais rouges d'abord** (`npx vitest run tests/unit-web/tableau-blanc-5- tests/unit-web/tableau-blanc-3-lecture-seule`,
avant tout code) : « FAIL tests/unit-web/tableau-blanc-5-editeur.test.ts · Error: Cannot find module
'/src/renderer/features/diagrams/WhiteboardEditor' » ; « expected 'diagram-whiteboard-readonly' to be 'diagram-whiteboard' » ;
« TypeError: props.onPasteCapture is not a function » ; « expected [ 'mindmap', 'procedure' ] to deeply equal [ Array(3) ] » ;
« TypeError: whiteboardNodeColor is not a function » ; « rect: expected undefined to be 'middle' » ; « expected '\n  padding:
8px 10px;…' not to match /padding/ » ; « TypeError: freeId is not a function » ; « TypeError: newWhiteboardId is not a
function » ; « e1: expected 'neutral' to be 'purple' » ; « expected '<div class="whiteboard-canvas…' to contain
'padding:37px' » ; « Test Files 6 failed | 1 passed (7) · Tests 15 failed | 6 passed (21) » (l'essai des jetons, garde,
était vert d'emblée). L'e2e a été écrit après le code : son rouge est montré par deux mutations ci-dessous.

**Puis verts.**
- `npx vitest run tests/unit-web/tableau-blanc-5- tests/unit-web/tableau-blanc-3-lecture-seule tests/unit-web/tableau-blanc-4-` :
  « Test Files 11 passed (11) » (un essai réécrit en route : les libellés français de `Controls` sont posés par un effet,
  absent d'un rendu statique ; l'essai vérifie la présence des boutons, l'e2e leur texte).
- `npx vitest run tests/unit-web/tableau-blanc- tests/unit-web/schemas- tests/unit/tableau-blanc- tests/unit/schemas-
  tests/integration/tableau-blanc- tests/integration/schemas-` : « Test Files 47 passed (47) · Tests 802 passed (802) ».
- `npx vitest run tests/unit-web` : « Test Files 443 passed (443) · Tests 4473 passed (4473) ».
- Essais qui lisent les sources de l'écran ou le guide (25 fichiers, liste tirée par `grep`) : 25 passés après
  approfondissement de l'historique (seul rouge avant : « la base est lisible (historique git présent) », clone superficiel).
- `npm run typecheck` : code 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. ». `npm run licenses` :
  code 0 (aucune dépendance ajoutée). `node scripts/build.mjs` : « Build terminé : dist/ (78 paquets regroupés…) ».
- e2e (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs …`, après `node scripts/build.mjs`) :
  `tableau-blanc-5-parcours.spec.ts` « 1 passed » (onglet par `ongletProjet(page, 'Schémas', { exact: true })` ; création ;
  `documents.readDiagram` : `{ schemaVersion: 2, kind: 'whiteboard', nodes: [], edges: [], strokes: [] }`, version 1 ; boutons
  « Agrandir », « Tout afficher » ; mention ; phrase du crayon ; ni `.vsdx` ; note au clavier sur deux lignes, jaune ; tracé
  à la souris sur le calque ; collage d'une image et dépôt d'un fichier refusés ; Ctrl + S → version 2, contenu relu ;
  fermer, rouvrir : même plan, même tracé ; Alt + flèche droite, Ctrl + S → version 3 ; thème sombre ; **aucune requête hors
  du poste, aucune violation de la politique de contenu, aucune erreur de console**). Les cinq e2e `schemas-*` : « 9 passed ».
  Rejoués ensemble à la fin : `tableau-blanc-5-parcours` et `schemas-t2-carte` « 3 passed ».
- Morceaux du produit construit portant React Flow (relevé de `dist/renderer/assets`) : `DiagramCanvas`, `layout`,
  `whiteboard-canvas` — l'ancienne attente de `schemas-t2-carte` (deux morceaux) ne tenait plus (relevé, non rejoué avec
  l'ancienne attente).

**Attentes changées (ancienne → nouvelle).**
- `tableau-blanc-4-flux` : couleur d'une note sans couleur dans les données du nœud `'neutral'` → `'yellow'` (écran comme
  l'export, point 3).
- `tableau-blanc-3-lecture-seule` : garde de lecture seule (phrase, plan rendu, aucun « Enregistrer ») → renvoi vers
  `WhiteboardEditor` avec la lecture déjà faite, sans seconde lecture ; « un plan hostile reste du texte » → refus du collage
  et du dépôt par l'enveloppe (le plan hostile est couvert par `tableau-blanc-4-flux` et l'éditeur, qui rend tout en texte).
- `schemas-t2-carte` (e2e) : morceaux et feuilles, voir « Passages ».

**Mutations** (une à la fois, fichier remis après chacune et vérifié par `cmp`) — toutes tuées :
- M1 « renvoi vers l'ancien éditeur remis » (garde de lecture seule rétablie dans `DiagramEditor`) : 2 rouges
  (`-3-lecture-seule`) ; **et l'e2e** : « expect(locator).toBeVisible() failed … element(s) not found » (l. 76).
- M2 « note ouverte sans renvoi » (le tableau blanc tombe dans l'éditeur de la carte) : 2 rouges (`-3-lecture-seule`).
- M3 « couleur par défaut recopiée » (`n.color ?? (n.shape === 'note' ? 'yellow' : 'neutral')` dans `whiteboard-flow.ts`) :
  2 rouges (`-5-regle-commune`).
- M4 « remplissage recopié » (`10` au lieu de `NOTE_PADDING`) : 1 rouge (`-5-regle-commune`).
- M5 « collage d'image accepté » (enveloppe sans `onPasteCapture`, `onDropCapture`, `onDragOverCapture`) : 1 rouge
  (`-3-lecture-seule`) ; **et l'e2e** : « expect(pasted).toBe(true) … Received: false » (l. 146).
- M6 « identifiant libre qui oublie les tracés » : 2 rouges (`-5-identifiants`).
- M7 « phrase d'un refus gardée après un tracé réussi » (R3) : 1 rouge (`-5-editeur`).
- M8 « `.vsdx` proposé » : 1 rouge (`-5-editeur`).
- M9 « `baseVersion` qui n'est pas celle de la version ouverte » : 1 rouge (`-5-editeur`).
- M10 « lignes vides d'une note jugées comme un changement » (`cleanNoteText` retiré du jugement de l'éditeur) : **survivante
  au premier passage** (l'opération nettoie déjà le texte) ; essai ajouté (« des lignes vides ajoutées aux deux bouts
  seulement ne changent rien ») ; rejouée : 1 rouge.

**Limites.**
- Le geste réel est éprouvé par l'e2e pour : clavier, crayon à la souris, collage, dépôt. **Non éprouvés par un geste réel** :
  glisser un élément, `NodeResizer`, clic d'un outil de forme dans le dessin, outil flèche, gomme au clic (couverts par les
  essais du moteur de crochets, qui appellent les rappels du canevas, et par ceux de TB-4).
- Le collage d'un contenu **mis en forme** dans le texte d'une note passe par le refus des schémas, qui ne garde que le texte
  simple **sur une ligne** (`cleanLabel`) ; un collage de texte simple garde ses retours à la ligne.
- Un élément ajouté au clavier est posé sous tous les autres, au bord gauche ; un élément posé au clic l'est par son coin haut
  gauche au point cliqué.
- Les libellés de la brique (`Controls`) sont ceux du canevas des schémas : « Affichage du schéma » pour le groupe des
  boutons de zoom (texte d'`ARIA_FR`, non recopié).
- TB-D13 : la suite reste sans navigateur ; l'éditeur est joué par le moteur de crochets (fixture) et rendu par
  `renderToStaticMarkup` ; le canevas chargé à la demande n'y paraît que par ses propriétés.
- Non lancés : `npm test` en entier (environ 40 minutes à TB-3 ; ici : unit-web en entier, `tableau-blanc-*`, `schemas-*`
  unité et intégration, essais qui lisent les sources de l'écran et le guide) ; aucune exécution GitHub, aucune recette
  Windows ; `.github/` non touché ; un seul vitest à la fois.

**Demandes** : TB-D19 (export de `COLOR_LABELS`), TB-D20 (boucle d'import par `import()` dynamique ; déplacement de
`exportFileName` si la coordination n'en veut aucune). **Questions au propriétaire** : aucune (aucune règle métier nouvelle ;
choix d'écran tranchés au plus simple : place d'un élément ajouté au clavier (sous les autres), outil remis sur
« Sélection » après une pose (dit au guide), note jaune par défaut comme l'export (dit au guide)).

### 2026-11-30 — TB-4 et TB-5, relectures et intégration (moment C, ORCH, D-274)

- **TB-4** : relecture « conforme avec réserves » ; R1 (écran comme l'export) traitée par TB-5 ; R2 et R3 traitées par TB-5. Intégrée.
- **TB-5** : relecture « à corriger », un bloquant corrigé par la coordination à l'intégration : le libellé « Par défaut (…) » du choix de
  couleur recopiait la règle du noyau (`WhiteboardEditor.tsx`) ; il passe par `defaultColorLabel` (`whiteboard-ops.ts`), qui appelle
  `whiteboardNodeColor` ; essai dans `tableau-blanc-5-regle-commune` (règle remplacée par « violet » : le libellé suit), rouge avec la
  recopie, vert avec l'appel. 84 essais `tableau-blanc-*` et la garde des paquets verts.
- Régularisés au registre (CH-276) : `tests/fixtures/tableau-blanc/crochets.ts` (nouveau) et l'attente de `tableau-blanc-4-flux` (note
  jaune par défaut). TB-D19 et TB-D20 : techniques ; état actuel accepté (aucune boucle statique) ; `COLOR_LABELS` et `exportFileName`
  déplacés à la prochaine occasion sur la zone SCHEMAS. Intégrées dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*

### 2026-11-30 — TB-6 (D-274) : exports du tableau blanc sur le produit construit

**Base et branche.** `claude/tableau-blanc-6`, partie de `6e86112` (tête de `claude/orch-sauvegarde`). Consigne suivie :
« TB-6, lancement » **avec ses corrections de la relecture du moment A** (qui priment), paragraphe « TB-6 » des « Résultats
attendus ». Niveau 1.

**Contrôle, au début et à la fin.** `node scripts/controle/check-overlaps.mjs --statique --chantier TABLEAU-BLANC` : « Bloquants
nouveaux (0) », « Bloquants déjà connus (registre) (0) », quatre `UC_PARTAGE` déjà connus (UC-16, UC-21, UC-23, UC-27), quatre
`ATTRIBUTION_DOUBLE · CH-141` ; « **Verdict : aucun chevauchement trouvé** ». Même résultat à la fin.

**UC.** UC-27 (exports du tableau blanc : SVG, PNG, PDF ; `.vsdx` refusé) — **servi, non clos** : vérifié sur le produit
construit de la branche, pas sur le produit assemblé (orchestrateur).

**Fichiers.**
- Nouveaux : `tests/e2e/tableau-blanc-6-exports.spec.ts` ; `tests/fixtures/tableau-blanc/exports.ts` (`exportWhiteboard` : deux
  notes de deux lignes, une forme, un texte, une flèche à libellé, deux tracés au crayon dont un fléché ; `farApartWhiteboard` :
  deux notes éloignées de 17 000 points et une flèche). Le pire cas de 34 Mio n'est pas recopié : `worstCaseSvgWhiteboard` de
  `models.ts`, la construction de `tableau-blanc-r1-taille`, est importée telle quelle.
- Partagé, ajouts : `docs/guide/04-projets-vues.md`, sous-section « Le tableau blanc » > « Limites » seulement (deux puces :
  PNG réduit comme celui des schémas, illisible au 1/25, temps d'ouverture et d'image du pire cas ; impression refusée
  au-delà de 20 Mio avec sa phrase, SVG toujours possible). Ni « Exporter », ni la liste des sortes.
- **Aucun fichier de `src/`** dans le commit (les deux mutations ci-dessous ont été remises et vérifiées par `cmp`).

**Ce que l'e2e prouve** (un seul essai, produit construit par `node scripts/build.mjs`) :
- Tableau blanc ordinaire ouvert par l'écran (`ongletProjet(page, 'Schémas', { exact: true })`, ligne du document) : boutons
  SVG, PDF, PNG présents, **aucun bouton `.vsdx`** ; `documents.exportDiagram` en `vsdx` → « VALIDATION Un tableau blanc ne
  s’exporte pas en .vsdx : exportez-le en SVG, en PNG ou en PDF. Rien n’a été écrit. », aucun fichier.
- **SVG** : octets écrits égaux à `diagramSvg` du contenu relu ; chaque ligne de note présente.
- **PNG** : signature, `IHDR`, `IEND`, dimensions = 2 × le dessin (`pngScaleFor` = 2), pixels décompressés non uniformes.
- **PDF** (impression réelle, relu par `pdfjs-dist`) : titre, « réf · Tableau blanc · version 1 » ; **chaque ligne de note au
  moins deux fois** (figure, puis plan), de même le texte de la forme et le libellé de la flèche ; **`paths > 10`** ; le plan
  dit « 2 tracés à main levée, sans équivalent textuel » (les tracés sont dans les chemins de la figure : `pdf.paths` ne
  distingue pas notes et tracés, d'où la fixture qui en porte) ; la figure précède le plan.
- **(i) Deux notes à 17 000 points** : dessin de 17 248 × 188 ; `pngScaleFor` = 1/2 ; PNG relu de 8 624 × 94 =
  `pngSize(drawing, 1/2)` ; phrase `PNG_REDUCED` affichée.
- **(ii) Pire cas de taille** (2 000 notes, 10 000 flèches ; fichier de 4 194 292 octets ; dessin de 200 159 × 202 048) :
  ouvert à l'écran (2 000 éléments dessinés), **SVG de 34 795 624 octets écrit et relu à l'octet** ; **PNG réduit au 1/25,
  relu : 8 006 × 8 082**, 1 282 086 octets, phrase de réduction affichée ; **impression refusée** (« Impression impossible : le
  document dépasse 20 Mio. Réduisez le contenu, puis recommencez. », aucun PDF écrit). Après chaque geste, la fenêtre répond
  (aller-retour en moins de 10 s) ; aucun plantage (`crash` relevé), aucune erreur de console.
- Pas de fenêtre de plus après l'impression ; seule adresse hors `file:`/`data:` : `pos-print://document/<id>` (imprimeur en
  mémoire, une seule) ; **aucune requête hors du poste, aucune violation de la politique de contenu, aucune erreur de console**.

**Comportement observé pour le pire cas de 34 Mio** (machine d'essai Linux, conteneur ; trois passages) : ouverture de
l'éditeur 28 882 / 27 966 / 29 231 ms ; SVG écrit en 2 266 / 2 105 / 2 247 ms ; PNG (SVG en `data:` de plus de 80 millions de
signes, dessiné puis contrôlé par le service) en 18 945 / 20 110 / 19 428 ms, **toujours réduit et relu**, jamais refusé ;
refus d'impression en 2 492 / 2 463 / 2 663 ms. La fenêtre ne s'est ni plantée ni figée. Le refus `PNG_TOO_LARGE` n'a donc
pas été vu ici ; l'e2e l'admet s'il est dit (autre poste, moins de mémoire).

**Commandes et sorties réelles.**
- `node scripts/build.mjs` : « Build terminé : dist/ (78 paquets regroupés, avis dans dist/THIRD_PARTY_NOTICES.txt) ».
- **Deux lancements consécutifs, sans modification entre eux** : `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
  tests/e2e/tableau-blanc-6-exports.spec.ts` → « 1 passed (1.3m) », puis « 1 passed (1.2m) ».
- Après les mutations et l'ajout au guide, produit reconstruit : `… run-e2e.mjs tests/e2e/tableau-blanc-6-exports.spec.ts
  tests/e2e/tableau-blanc-5-parcours.spec.ts tests/e2e/schemas-t4-exports.spec.ts` → « 3 passed (1.3m) ».
- `npx vitest run tests/unit-web/tableau-blanc-5- <les 9 fichiers de grep -l 04-projets-vues tests>` → « Test Files 15 passed
  (15) · Tests 118 passed (118) ». Essais qui lisent le guide en général (23 fichiers hors e2e, `grep -rlE "docs/guide|'guide'"
  tests`) → « Test Files 23 passed (23) · Tests 286 passed (286) ». Un seul vitest à la fois.
- `npm run typecheck` : code 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. ».

**Mutations** (une à la fois, produit reconstruit, fichier remis puis vérifié par `cmp`) — toutes deux tuées :
- **M1** — réduction neutralisée dans `png-export.ts` : `const scale = Math.max(1, pngScaleFor(drawing) ?? 1)` (facteur forcé à
  1 dès qu'il serait inférieur ; forcé à 1 partout, l'essai rougissait déjà sur le PNG ordinaire, avant le cas de réduction) →
  « 1 failed », rouge **au cas de réduction** : `expect.poll(() => existsSync(farPath))` « Expected: true · Received: false »
  (l. 213 : le service refuse l'image de 17 248 points de côté, rien n'est écrit). `cmp` : identique.
- **M2** — `FORMATS` du `WhiteboardEditor` sans filtre `.vsdx` → « 1 failed » : `toHaveCount(0)` « Expected: 0 · Received:
  1 » (l. 147). `cmp` : identique.

**Limites.**
- Vérifié sur le produit construit de la branche (Linux, imprimeur réel d'Electron en PDF), pas sur le produit assemblé ni
  sous Windows. Les temps du pire cas sont ceux d'une machine d'essai ; un poste moins doté peut refuser le PNG (issue
  admise et dite) ou être plus lent.
- La lisibilité du PNG au 1/25 n'est pas regardée à l'œil : elle est déduite (texte de 12 points réduit sous un point) et
  dite au guide comme « ne se lisent plus ». Au 1/2 (cas i), l'image n'est pas non plus regardée ; seules ses dimensions et
  la non-uniformité des pixels sont relues.
- La mémoire de la fenêtre n'est pas mesurée (aucun relevé de tas) : seule l'absence de plantage et de gel est prouvée.
- L'e2e de refus d'impression sur le pire cas est **fait** (correction 3 : facultatif) ; il coûte environ 2,5 s.
- Non lancés : `npm test` en entier, `npm run verify` ; aucune exécution GitHub, aucune recette Windows ; `.github/` non touché.

**Demandes** : aucune (aucun défaut d'export trouvé : ni plantage, ni gel). **Questions au propriétaire** : aucune.

### 2026-11-30 — TB-6 : relecture et intégration (moment C, ORCH, D-274)

- Relecture (niveau 1) : « conforme avec réserves », aucun bloquant ; aucun fichier de `src/` ; PDF, PNG, SVG relus ; réduction par le
  mécanisme des schémas ; pire cas de 34 Mio : refus dit à l'impression au-delà de 20 Mio, fenêtre qui répond. e2e et mutations M1, M2
  rejoués par la vérification complète suivante de l'orchestrateur. Intégrée dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*

## TB-7 (images PNG et JPEG bornées), avec TB-D19 et TB-D20, lancement (moment A, ORCH)

- Relecture indépendante du moment A (niveau 1, Opus 5.5) : « à corriger » ; corrections reprises ci-dessous. *(Orchestrateur, moment A, D-274.)*
- Relecture indépendante du moment A (niveau 3, Fable 5.2) : « à corriger » ; corrections reprises. *(Orchestrateur, moment A, D-274.)*

> **Constat de départ (tête `0f935acbb`, branche `claude/orch-sauvegarde`, lecture seule)** [Constat vérifié] :
> - TB-7 est **définie et décidée**. Réponse du propriétaire de D-263 : « Oui, PNG et JPEG bornés ». Texte de l'étape dans cette fiche,
>   « TB-7 — images PNG et JPEG bornées » (l. 325-383) ; passages l. 457-463 ; demandes TB-D6 et TB-D7 (l. 532-535). Le registre
>   (ligne TABLEAU-BLANC, l. 457 ; CH-141, l. 1461) la range au **niveau 3** et « au tour du contrat des documents ».
> - TB-1 à TB-6 sont intégrées (`04ceee9e0`, `9c239043c`). Rien de TB-7 n'existe : `git log --all -S"whiteboard-image"` ne rend que
>   le commit de la fiche ; aucune branche non intégrée `tableau-blanc-7` ni `whiteboard`.
> - Aucune bibliothèque nouvelle : décodage par le moteur de la fenêtre (`createImageBitmap`, Chromium d'Electron, déjà livré),
>   contrôle des octets par notre code.
> - File du contrat des documents (D-274) : BAO-14 étape 4, TB-3, BAO-13 étape 2 sont intégrées ; le jeton CH-131 a été rendu
>   (BAO-14 M5, CH-279, intégré dans `3c2e1e87b`). Aucune session en cours ne touche les fichiers ci-dessous (EQUIPE-DROITS 1b,
>   relance 1 : fichiers disjoints, CH-277 et CH-283). *(Orchestrateur, moment A, D-274.)*

- **Niveau 3 : Fable 5.2.** Raison : fichier image hostile (décodeur du poste exposé), métadonnées personnelles possibles (Exif, GPS,
  auteur), changement de la politique de contenu de l'impression ; c'est le niveau écrit par la fiche (l. 78-80) et par le registre ; relectures des moments A et C au même niveau (Fable 5.2).
  Branche `claude/tableau-blanc-7`, partie de `dfe237deb` ou plus récente (branche `claude/orch-sauvegarde`). **UC** : aucun UC ne décrit un tableau
  blanc ; sert UC-27 (version rangée, relue, exportée) ; aucun UC clos. Passages : CH-141 (TB-7) et CH-287 (ci-dessous). **La session
  tient le jeton du contrat des documents (CH-131) pendant la tranche** : le contenu admis par `documents.createDiagram` s'élargit (champ
  `images`), sans aucune ligne de code de `src/core/contracts/api/documents.ts`. *(Orchestrateur, moment A, D-274.)*
- **Au début** : `node scripts/controle/check-overlaps.mjs --statique --chantier TABLEAU-BLANC` ; relever sur la tête chaque ligne
  citée ci-dessous et écrire au journal celles qui ont bougé. Ordre : TB-7 ne touche pas `diagram-export.ts` : aucun ordre imposé avec CH-286. Lire la section « TB-7 » de la fiche en entier : elle vaut, sauf ce que
  cette section change. *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **Contrôle des octets, dans le noyau** (`src/core/diagrams/whiteboard-image.ts`, nouveau). Bornes de la fiche, inchangées :
   PNG et JPEG seulement, jugés par les **octets**, jamais par l'extension ni par le type annoncé ; 1 Mio par image, 2 Mio pour toutes
   les images d'un tableau blanc, 20 images, 4 096 points de côté, 16 millions de points par image et **32 millions de points pour toutes les images** d'un tableau blanc [décision de la coordination, réversible, signalée au propriétaire], somme lue dans les en-têtes avant l'analyse des éléments ; dimensions lues dans l'en-tête (`IHDR`,
   `SOFn`) **avant** tout décodage. Deux contrôles :
   - **à l'entrée** (octets collés ou déposés, avant décodage) : PNG bien formé, non animé (`acTL` refusé) ; JPEG `FF D8 FF`, suite
     de segments bien formée jusqu'à `FF D9`, rien après ; trames `SOF0`, `SOF1`, `SOF2` admises, toute autre refusée ;
   - **au rangement et à chaque lecture** (modèle venu d'un autre poste) : seulement ce que le ré-encodage produit. PNG : morceaux
     `IHDR`, `PLTE`, `tRNS`, `IDAT`, `IEND`. JPEG : `SOF0` ou `SOF1`, un seul `APP0` (`JFIF` de 16 octets, vignette 0 × 0), une seule trame, dimensions d'au moins 1, aucun `APP1` à `APP15`, aucun `COM`. Si l'e2e
     montre que Chromium écrit un autre morceau PNG, seuls `sRGB`, `gAMA`, `cHRM` ou `pHYs` peuvent s'ajouter (taille fixe, aucun
     texte), chacun mesuré et écrit au journal ; tout autre : demande, essai rouge gardé. Après `SOS`, octets lus jusqu'au marqueur suivant (`FF00` et `RST0` à `RST7` admis), sans décodage. Segment JPEG inattendu au ré-encodage : demande, essai rouge gardé, rien n'est admis. *(Orchestrateur, moment A, D-274.)*
2. **Lecture des morceaux PNG sans recopie (CH-12).** `checkPngBytes` (`png.ts` l. 40-71) parcourt les morceaux sans les rendre.
   Passage : la signature (l. 42), la boucle (l. 43-65) et le contrôle de fin (l. 66) passent dans une aide exportée `readPngChunks(bytes)` (types des morceaux,
   largeur, hauteur ; mêmes refus, mêmes phrases, même ordre), que `checkPngBytes` appelle après sa borne de taille (l. 41) ; ses
   contrôles de dimensions (l. 67-69) restent. `whiteboard-image.ts` l'appelle **après** sa propre borne de 1 Mio. Aucune seconde
   somme de contrôle. `sniffImage` et `imageDimensions` (`src/backend/modules/documents/view.ts` l. 30-71, zone SD, couche
   `backend`) ne sont ni recopiés ni modifiés : voir question 3. *(Orchestrateur, moment A, D-274.)*
3. **Modèle** (`whiteboard-model.ts`). Champ `images` facultatif : `{ id, mime: 'image/png' | 'image/jpeg', data, width, height, x, y,
   w, h, label? }`. `data` : base64 canonique (longueur multiple de 4, bourrage en fin seulement, alphabet contrôlé par une classe
   simple, sans groupe répété) ; octets revalidés par le contrôle « au rangement » ; `width` et `height` égaux à ceux de l'en-tête ; `mime` égal au type jugé par les octets ;
   `id` par le motif commun et unique parmi éléments, tracés et images ; `x`, `y`, `w`, `h` par `coord` et `size` de `model-rules.ts` ;
   `label` par `labelProblem`. Nombre d'images et taille totale contrôlés **avant** l'analyse des éléments (comme `countProblem`).
   **Version** (question 1, au plus prudent) : un tableau blanc **avec au moins une image** s'écrit `schemaVersion: 3` ; sans image, il
   reste en 2, octet pour octet (essais TB-3 inchangés). `checkWhiteboard` juge « plus récent » au-delà de 3 (l. 241). Un poste sans
   TB-7 dit alors « écrit par une version plus récente » au lieu de « champ inconnu ». Tout reste dans `whiteboard-model.ts` ;
   `model.ts` n'est pas touché. *(Orchestrateur, moment A, D-274.)*
4. **Écrivain SVG et plan** (`whiteboard-svg.ts`, `whiteboard-outline.ts`). Les images sont dessinées **en premier** (sous les
   tracés, les formes et les flèches). Une balise `<image>` par image : `x`, `y`, `width`, `height`, `preserveAspectRatio="none"` et
   un seul attribut de lien, `href="data:image/png;base64,…"` ou `data:image/jpeg;base64,…`, base64 validé, écrit par le code. C'est
   la **seule** exception à « aucun `href` » ; un tableau blanc sans image donne le même SVG qu'avant, octet pour octet. Le cadre
   (`whiteboardBounds`, l. 139) compte les images. Plan : « Image : <description> » ou « Image sans description », après les
   éléments, avant les flèches ; jamais les octets. *(Orchestrateur, moment A, D-274.)*
5. **Impression** (`print-html.ts`, passage TB-D6, accordé). Ajout après l. 72 : `PRINT_CSP_IMAGES`, copie de `PRINT_CSP` où
   seul `img-src 'none'` devient `img-src data:`. l. 125 : l'index du morceau de la politique est gardé. Après `checkDiagram`
   (l. 175) : une ligne qui note si le modèle validé porte une image. Avant le pied (l. 184) : si oui, ce morceau est remplacé par la
   politique à images. Un document sans image sort **octet pour octet** comme avant. `PRINT_CSP` ne change pas ; `script-src`,
   `connect-src`, `font-src`, `default-src` restent à `'none'`. `src/main/print-host.ts` (l. 29, `img-src data:`) n'est pas touché. *(Orchestrateur, moment A, D-274.)*
6. **Entrée à l'écran** (`whiteboard-image-input.ts`, nouveau). Collage ou dépôt d'**un seul** fichier : octets lus, contrôle
   « à l'entrée », puis `createImageBitmap`, dessin sur un `canvas` aux dimensions de l'image décodée (orientation appliquée), bornes rejouées, image décodée libérée (`close()`), ré-encodage (PNG reste PNG ; JPEG reste
   JPEG, qualité fixe écrite au journal), puis contrôle « au rangement » du résultat. Refusés, avec une phrase : adresse,
   `text/uri-list`, HTML avec `<img src>`, plusieurs fichiers, fichier non image, image hors bornes, lecture seule. Les phrases commencent par « Collage refusé : » ou « Dépôt refusé : ». Décodage base64 par l'aide du noyau de `whiteboard-image.ts` ou par `bytesFromBase64` (`src/renderer/components/viewer/viewer-text.ts` l. 22), jamais une troisième. L'écran n'affiche une image qu'en `data:` construite par le code depuis
   les octets validés ; `src/renderer/index.html` n'est pas touché. *(Orchestrateur, moment A, D-274.)*
7. **Passage dans l'éditeur des schémas** (`DiagramEditor.tsx`). Le refus du collage et du dépôt (l. 328-349) se fait en capture,
   **avant** l'éditeur du tableau blanc (l. 368-370). Une ligne en tête de `onPaste` et de `refuseDrop` : si l'écran est un tableau blanc et que le transfert porte un seul fichier (`isWhiteboardImageTransfer`, de `whiteboard-image-input.ts`), le refus n'a pas lieu ; `WhiteboardEditor` refuse alors lui-même en lecture seule (son `readOnly`, l. 132, seul juge), phrase « Collage refusé : » ou « Dépôt refusé : ». Au survol (`dragover`), le prédicat juge `items.length` et `types` (les fichiers ne sont pas lisibles). L'éditeur du tableau blanc juge les octets. Partout ailleurs (carte, procédure, lecture seule, HTML,
   adresse), le refus et ses phrases (l. 36-38) restent. *(Orchestrateur, moment A, D-274.)*
8. **Éditeur et canevas** (`WhiteboardEditor.tsx`, `whiteboard-ops.ts`, `whiteboard-flow.ts`, `whiteboard-canvas.tsx`). Image posée
   au centre de la vue (collage) ou au point de dépôt, à sa taille, réduite pour tenir dans les bornes des tailles. Gestes :
   choisir (souris et plan), décrire (F2), déplacer (Alt + flèches et souris), changer `w` et `h` dans le panneau, supprimer (Suppr),
   annuler (Ctrl + Z). Aucune flèche vers une image. Annulation : les images non modifiées sont **partagées** entre états, jamais
   copiées. `<img>` avec `alt` = description ou « Image sans description ». *(Orchestrateur, moment A, D-274.)*
9. **TB-D19 et TB-D20** (choix de la coordination déjà pris : « déplacés à la prochaine occasion sur la zone SCHEMAS », journal du
   2026-11-30 ; c'est cette occasion). TB-D19 : `COLOR_LABELS` (`DiagramEditor.tsx` l. 34) devient `DIAGRAM_COLOR_LABELS`, exporté
   par `kinds.ts` (ajout après l. 17) ; `DiagramEditor` (l. 34, l. 532) et `WhiteboardEditor` l'importent ; la propriété
   `colorLabels` est retirée (`WhiteboardEditor.tsx` l. 62, 105 ; `DiagramEditor.tsx` l. 372 ; essai
   `tableau-blanc-5-editeur` l. 52 et 305). TB-D20 : `exportFileName` (`DiagramEditor.tsx` l. 657-660), seul utilisateur
   `ExportActions.tsx`, y passe mot pour mot (avec l'import de `portableFileName`) ; l'import l. 14 de `ExportActions.tsx` disparaît.
   Plus aucun import, même dynamique, de `ExportActions` vers `DiagramEditor`. Sans effet à l'écran. *(Orchestrateur, moment A, D-274.)*
10. **Export anonymisé (TB-D7).** Les octets d'une image vivent dans le fichier `.posschema` de la version. L'export (`.json` ou
    `.posexport`) ne donne des fichiers que l'inventaire (chemin, taille, empreinte : `src/backend/modules/backup/export.ts` l. 42).
    Le texte rangé (`content_text`) ne porte que la description, couverte par le remplacement générique. Donc **aucun passage** sur
    `anonymize.ts` (tenu par la session EQUIPE-DROITS en cours). Un essai le prouve (point « Essais »). Le guide dit qu'une image peut
    montrer des noms et qu'elle voyage avec le document (sauvegarde complète, fichier de projet). *(Orchestrateur, moment A, D-274.)*
11. **PNG exporté** [H de la fiche, à éprouver] : chaîne existante (`png-export.ts` l. 37-54), non modifiée. L'e2e prouve que l'image
    paraît dans le PNG (pixels de la zone de l'image égaux à ceux de la source, à une tolérance écrite). Si elle n'y paraît pas : le PNG d'un tableau blanc qui porte une image est refusé avant tout dessin, dans `exportPng` (`ExportActions.tsx`, après l. 60), phrase « Export PNG refusé : ce tableau blanc porte des images. Exportez-le en SVG ou en PDF. Rien n'a été écrit. » ; essai `unit-web` ; refus d'écran seulement, dit au journal (le service ne juge que les dimensions). `png-export.ts` et `diagram-export.ts` ne sont pas touchés. *(Orchestrateur, moment A, D-274.)*
12. **Guide** (`docs/guide/04-projets-vues.md`, « Le tableau blanc ») : l. 1485 remplacée par les bornes (types, tailles, nombre,
    métadonnées retirées, aucune image distante) ; l. 1530-1531 : « Une image ou un fichier ne se colle pas dans un schéma » devient
    « … dans une carte d'idées ni une procédure (le tableau blanc reçoit des images PNG et JPEG) ». Une ligne sur l'image qui peut
    montrer des noms. Rien d'autre. *(Orchestrateur, moment A, D-274.)*
13. **Journal § 8 de `docs/CONTRACTS.md`** : non touché (comme TB-D12) ; la ligne proposée est écrite au journal de la fiche ; commentaire de `documents.ts` l. 848 périmé : ligne proposée au journal, non modifiée. *(Orchestrateur, moment A, D-274.)*

**Fichiers** (seuls modifiables) : nouveaux `src/core/diagrams/whiteboard-image.ts`, `src/renderer/features/diagrams/whiteboard-image-input.ts` ;
`src/core/diagrams/whiteboard-model.ts`, `whiteboard-svg.ts`, `whiteboard-outline.ts` ; `src/renderer/features/diagrams/WhiteboardEditor.tsx`,
`whiteboard-ops.ts`, `whiteboard.css` ; `src/renderer/components/diagram/whiteboard-flow.ts`, `whiteboard-canvas.tsx`, `whiteboard.css` ;
`tests/unit/tableau-blanc-7-*.test.ts`, `tests/unit-web/tableau-blanc-7-*.test.ts`, `tests/integration/tableau-blanc-7-*.test.ts`,
`tests/e2e/tableau-blanc-7-images.spec.ts`, `tests/fixtures/tableau-blanc/**` ; attentes changées des essais `tableau-blanc-*` (liste
ci-dessous) ; cette fiche (journal). **Par passages** (CH-141 et CH-287) : `src/core/documents/print-html.ts` (l. 72, 125, 175-176,
184) ; `src/core/diagrams/png.ts` (l. 40-71) ; `src/core/diagrams/index.ts` (une ligne après l. 12) ;
`src/renderer/features/diagrams/DiagramEditor.tsx` (l. 15, 23, 34, 328-349, 368-372, 532, 657-660) ; `ExportActions.tsx` (l. 14 et l'aide
déplacée) ; `kinds.ts` (ajout après l. 17) ; `docs/guide/04-projets-vues.md` (l. 1485, 1530-1531 et ajouts dans « Le tableau blanc »).
Jamais : `.github/`, `src/core/contracts/api/documents.ts`, `model.ts`, `svg-writer.ts`, `anonymize.ts`, `view.ts`, `print-host.ts`, `diagram-export.ts`, `png-export.ts`,
`src/renderer/index.html`, `package.json`, verrou, `scripts/**`, le registre, `docs/STATUS.md`, `docs/DECISIONS.md`, `docs/CONTRACTS.md`,
`tests/unit/schemas-*` (doivent rester verts sans changement). *(Orchestrateur, moment A, D-274.)*

**Attentes changées volontairement** (ancienne et nouvelle au journal) : `tableau-blanc-3-rangement` l. 106-108 ; `tableau-blanc-1-modele` l. 53, 232-241, 252 ; `tableau-blanc-3-format` l. 63, 130, 136-150 (« plus récent » rejoué avec 4 au lieu de 3). Au plus prudent : version 3 **sans** image refusée (« un tableau blanc sans image s'écrit en version 2 ») ; version 2 avec `images` refusée ; le noyau ne choisit jamais la version à la place de l'appelant ; `tests/unit/tableau-blanc-2-ecrivains.test.ts` l. 58-62
(la garde reste entière pour un modèle **sans** image ; un essai à part pour la grammaire avec image) ;
`tests/e2e/tableau-blanc-5-parcours.spec.ts` l. 135-158 (octets PNG tronqués : toujours refusés, phrase « Collage refusé : … » ;
dépôt : phrase nouvelle) ; `tests/unit-web/tableau-blanc-5-editeur.test.ts` l. 52, 305 (TB-D19). Toute autre attente changée :
demande. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** (contre la tête, sortie gardée) *(Orchestrateur, moment A, D-274.)*
- `tests/unit/tableau-blanc-7-image-octets.test.ts` : la liste de la fiche (l. 368-372), plus : Marc colle un PNG renommé `.jpg` (jugé
  PNG) ; Paul, un JPEG progressif (`SOF2`) : admis à l'entrée, refusé au rangement ; Claire, un JPEG `SOF3` : refusé ; Hugo, un PNG
  avec `iTXt` : refusé au rangement ; Nadia, un en-tête 100 000 × 100 000 : refusé sans décodage (sonde : aucun appel au décodeur) ;
  base64 de 8 Mio : refusé en temps linéaire (borne de taille avant la regex) ; Éva, un JPEG dont `APP0` porte une vignette : refusé au rangement ; segment JPEG inattendu : refusé, rien admis.
- `tests/unit/tableau-blanc-7-modele.test.ts` : version 3 si au moins une image, 2 sinon (octets d'un tableau blanc sans image
  identiques à ceux de la tête) ; `schemaVersion: 4` : « plus récent » ; 21e image, 2 Mio + 1 octet, `id` en double avec une note,
  `width` différent de l'en-tête, `mime` différent du type jugé par les octets : refusés ; 3 images de 4 096 × 3 906 : refusé, sonde : aucun décodage ; `readPngChunks` rend les mêmes refus que l'ancien `checkPngBytes` sur les essais PNG de
  SCHEMAS (différentiel).
- `tests/unit/tableau-blanc-7-image-svg.test.ts` et `tests/unit/tableau-blanc-7-impression.test.ts` : ceux de la fiche (l. 373-376).
- `tests/unit-web/tableau-blanc-7-entree.test.ts` : prédicat `isWhiteboardImageTransfer` (un fichier : oui ; deux fichiers, HTML,
  adresse : non) ; carte d'idées et lecture seule : refus inchangé ; décodeur et `canvas` **injectés** (la suite n'a pas de
  navigateur, TB-D13) : le résultat rangé est celui du ré-encodage, jamais les octets reçus.
- `tests/unit-web/tableau-blanc-7-export-png.test.ts` : `exportPng` refuse le PNG d'un tableau blanc qui porte une image (phrase du point 11, rien écrit) ; sans image, comportement inchangé.
- `tests/integration/tableau-blanc-7-rangement.test.ts` : version avec image rangée, relue sur un second poste, exportée en SVG et
  PDF ; un lecteur seul appelle `documents.saveDiagramVersion` et `createDiagram` avec une image : refus du service, aucune écriture ; export anonymisé : la description « Capture de Bernard » est remplacée, et aucun morceau du base64 de l'image n'est dans
  l'export (point 10).
- `tests/e2e/tableau-blanc-7-images.spec.ts` (produit construit) : coller un PNG et un JPEG portant Exif (GPS, auteur), enregistrer,
  rouvrir ; Exif absent du fichier rangé (octets relus) ; PDF réel relu par `pdfjs-dist` (opération de dessin d'image présente) ;
  PNG exporté (point 11) ; une adresse et un HTML `<img src="http…">` collés : refusés ; aucune requête hors du poste ; aucune violation de politique ni erreur dans la console. Aucun délai fixe : attentes par `expect.poll` ou par l'état de l'écran. Tableau blanc aux bornes (20 images, 2 Mio) : lu, rangé, imprimé, annulé 50 fois ; temps et mémoire écrits au journal, sans seuil fixe dans l'essai. *(Orchestrateur, moment A, D-274.)*

**Mutations** (une à la fois, fichier remis après chacune, `cmp` identique ; chacune tuée) *(Orchestrateur, moment A, D-274.)*
- M1 : type jugé par le type annoncé au lieu des octets (essai « PNG renommé » rouge).
- M2 : dimensions lues après le décodage (sonde « aucun appel au décodeur » rouge).
- M3 : `APP1` admis au rangement (essai Exif, unité et e2e, rouge).
- M4 : `PRINT_CSP_IMAGES` choisie pour tout document (empreinte « sans image » rouge).
- M5 : octets reçus rangés sans ré-encodage (essai d'entrée rouge).
- M6 : version 2 écrite pour un tableau blanc avec image (essai de version rouge).
- M7 : `WhiteboardEditor` ne teste plus `readOnly` avant de poser une image (lecture seule : essai rouge).
- M8 : `PRINT_CSP_IMAGES` élargie (`img-src *`), égalité exacte rouge.
- M9 : borne du total des points retirée.
- M10 : `mime` non comparé aux octets.
- La sortie rouge de l'essai de version contre la tête vaut preuve du comportement d'un poste ancien. *(Orchestrateur, moment A, D-274.)*

**Rejeu** (un seul vitest à la fois) *(Orchestrateur, moment A, D-274.)*
- Unité, intégration, `unit-web` : `tableau-blanc-*`, `schemas-*`, `bao-16-graphique`, `bao-16-tableau-de-bord`, `b1-visionneuse-*`,
  les essais de `print-html` (`grep -rl "print-html" tests`), la garde `schemas-t2-garde-paquets`, les essais qui lisent le guide
  (`grep -rlE "docs/guide|'guide'" tests`).
- `npm run typecheck` ; `npm run lint:boundaries` ; `npm run lint:overlaps` ; `npm run licenses`.
- e2e : `node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/tableau-blanc-7-images.spec.ts
  tests/e2e/tableau-blanc-5-parcours.spec.ts tests/e2e/tableau-blanc-6-exports.spec.ts tests/e2e/schemas-t2-carte-reliee.spec.ts
  tests/e2e/schemas-t4-exports.spec.ts --trace off`, rejoué deux fois de suite. *(Orchestrateur, moment A, D-274.)*

---

### Passages à inscrire (inscrits au registre par la coordination)

- **CH-141 (TB-7, déjà nommé, à confirmer tel que borné ici)** — titulaire TABLEAU-BLANC pendant la tranche, jeton CH-131 :
  `src/core/documents/print-html.ts` : ajout de `PRINT_CSP_IMAGES` après l. 72 ; l. 125 (index du morceau de la politique) ; une ligne
  après l. 175 ; le remplacement avant l. 184. `PRINT_CSP` inchangée. Contenu admis par `documents.createDiagram` élargi par
  `whiteboardModelSchema` (aucune ligne de `documents.ts`), ligne au journal § 8 proposée dans la fiche.
- **CH-287 (à numéroter) — TABLEAU-BLANC TB-7 : passages de la zone SCHEMAS hors fiche, et TB-D19, TB-D20** — titulaire
  TABLEAU-BLANC pendant la tranche (SCHEMAS actif, sans session) :
  - `src/core/diagrams/png.ts` l. 40-71 : signature (l. 42), boucle (l. 43-65) et contrôle de fin (l. 66) extraits en `readPngChunks` exportée ; comportement de
    `checkPngBytes` identique (la fiche prévoyait « le mot `export` » ; l'aide n'existe pas séparément à la tête).
  - `src/core/diagrams/index.ts` : une ligne `export * from './whiteboard-image';` après l. 12.
  - `src/renderer/features/diagrams/DiagramEditor.tsx` : l. 23 (import), l. 34 (constante retirée), une ligne en tête de `onPaste`
    (l. 329) et de `refuseDrop` (l. 342), l. 368-372 (commentaire, propriété `colorLabels` retirée), l. 532 (nom importé),
    l. 657-660 (aide déplacée), l. 15 (import de `portableFileName` retiré s'il ne sert plus).
  - `src/renderer/features/diagrams/ExportActions.tsx` : l. 14 retirée ; une condition après l. 60 (refus du PNG, point 11) ; `exportFileName` ajoutée mot pour mot, avec son import.
  - `src/renderer/features/diagrams/kinds.ts` : `DIAGRAM_COLOR_LABELS` ajouté après l. 17.
  - `docs/guide/04-projets-vues.md` : l. 1485 et l. 1530-1531 remplacées (fichier partagé : ligne existante modifiée).

### Décisions de la coordination et du propriétaire (D-274)

- Passages : **CH-141** (TB-7, confirmé tel que borné) et **CH-287** (zone SCHEMAS hors fiche, TB-D19, TB-D20).
- Les réponses 27 et 28 du propriétaire (historique des liens personne-compte, liste des personnes en lecture) ne touchent pas TB-7.
1. Version 3 seulement si le tableau blanc porte une image ; sans image, version 2 octet pour octet ; version 3 sans image refusée, version 2 avec `images` refusée.
2. Au plus 32 millions de points pour toutes les images d'un tableau blanc (mémoire) : choix de la coordination, réversible, signalé au propriétaire.
3. Si l'image n'apparaît pas dans le PNG exporté, le PNG d'un tableau blanc à image est refusé avec une phrase, dans `exportPng` ; `png-export.ts` et `diagram-export.ts` ne sont pas touchés.
4. Niveau 3 : Fable 5.2 ; relectures des moments A et C au même niveau.
5. Contrôle d'en-tête d'image dans le noyau accepté pour cette tranche ; demande à SD pour plus tard (`view.ts` réemploiera l'aide du noyau).
6. TB-D7 close sans passage sur `anonymize.ts`, prouvée par l'essai d'intégration, limite dite au guide ; à confirmer par SAV au moment C.
- Aucun ordre imposé avec CH-286.
- Non tranché par D-274 (reste ouvert) : jeton CH-131, vérification par la coordination avant lancement.

---

## Journal de TB-7 (session, 2026-12-01)

### 2026-12-01 — TB-7 : images PNG et JPEG bornées, avec TB-D19 et TB-D20 (session, niveau 3)

Branche `claude/tableau-blanc-7`, partie de `49b297d88` (`claude/orch-sauvegarde`). Jeton CH-131 tenu pendant la tranche ;
passages CH-141 et CH-287. *(Session TB-7.)*

**UC.** Aucun UC ne décrit un tableau blanc. Sert UC-27 (version rangée, relue, exportée) : **servi, non clos** — vérifié sur le
produit construit de la branche (Linux), pas sur le produit assemblé.

**Au début.** `node scripts/controle/check-overlaps.mjs --statique --chantier TABLEAU-BLANC` : « aucun chevauchement trouvé ».
Lignes citées par la consigne relevées sur la tête : toutes en place, sauf `kinds.ts` (18 lignes : `DIAGRAM_KIND_LABELS` est à
la l. 18, l'ajout vient après elle, pas après la l. 17).

**Résultats vérifiés.**
- **Contrôle des octets** (`whiteboard-image.ts`, nouveau) : type jugé par les octets seuls ; 1 Mio par image jugé avant toute
  lecture ; dimensions lues dans `IHDR` ou dans la trame `SOFn`, la trame JPEG étant jugée dès qu'elle est lue. À l'entrée :
  PNG bien formé non animé, JPEG `SOF0`, `SOF1`, `SOF2`. Au rangement : PNG `IHDR`, `PLTE`, `tRNS`, `IDAT`, `IEND` ; JPEG `SOF0`
  ou `SOF1`, une trame, au plus un `APP0` (JFIF de 16 octets, sans vignette, en tête), `DQT`, `DHT`, `DRI`, rien d'autre. Base64
  canonique, borne de longueur avant toute expression régulière.
- **JPEG progressif** (choix laissé à l'essai par la fiche) : admis à l'entrée, refusé au rangement ; Chromium le ré-encode en
  ligne de base (`FFC0` mesuré).
- **Modèle** : champ `images` ; version 3 avec image, version 2 sans (octets identiques à la tête : trois empreintes) ; version 3
  sans image et version 2 avec `images` refusées ; « plus récent » au-delà de 3. Nombre, poids (lu sur la longueur du base64) et
  total des points (lu dans les en-têtes seuls) jugés avant l'analyse des éléments.
- **SVG, plan, impression** : `<image>` en premier, un seul lien `data:` écrit par le code ; plan « Image : … » ; `PRINT_CSP_IMAGES`
  pour le seul document à image ; tout autre document identique à l'octet (empreintes de `schemas-t0-print-figures` et de la tête).
- **Écran** : collage et dépôt d'un seul fichier, ré-encodage par la fenêtre, image posée au centre de la vue ou au point de
  dépôt ; choisir, décrire (F2), déplacer, changer la taille, supprimer, annuler ; lecture seule refusée par l'éditeur du
  tableau blanc. **Qualité JPEG : 0,9** (`WHITEBOARD_JPEG_QUALITY`).
- **TB-D19, TB-D20** : faits, sans effet à l'écran. Plus aucun import de `ExportActions` vers `DiagramEditor`.
- **Point 11 (PNG exporté) : l'image y paraît.** Pixels relus dans le PNG exporté : PNG source 220,30,30 et 30,30,220 → lus
  220,30,30 et 30,30,220 ; JPEG → 220,30,30 et 31,30,220 (tolérance de l'essai : 40 par composante). Donc **aucun refus ajouté**
  dans `exportPng`, aucune condition après la l. 60 d'`ExportActions.tsx`, et `tests/unit-web/tableau-blanc-7-export-png.test.ts`
  n'est pas créé (il n'était dû que si l'image ne paraissait pas).
- **TB-D7** : l'export des données, anonymisé ou non, ne porte aucun morceau du base64 d'une image ; la description « Capture de
  Bernard » y devient « Capture de Personne N ». Aucun passage sur `anonymize.ts`.
- **Décodage base64** : par l'aide du noyau (`whiteboardImageBytes`) ; `bytesFromBase64` n'est pas employé, aucune troisième.

**Ce que le ré-encodage de Chromium écrit** (mesuré par l'e2e, Electron 44.10.2) :
- PNG : `IHDR`, `IDAT`, `IEND`. Aucun `sRGB`, `gAMA`, `cHRM` ni `pHYs` : rien à ajouter à la liste admise.
- JPEG : `APP0` (JFIF), deux `DQT`, `SOF0`, quatre `DHT`, `SOS` — **plus un segment `APP2` « ICC_PROFILE »** (profil de couleur),
  que le contrôle au rangement refuse. Voir la demande TB-7-D3.

**Fichiers.**
- Nouveaux : `src/core/diagrams/whiteboard-image.ts` ; `src/renderer/features/diagrams/whiteboard-image-input.ts` ;
  `tests/unit/tableau-blanc-7-image-octets.test.ts`, `-modele`, `-image-svg`, `-impression` ;
  `tests/unit-web/tableau-blanc-7-entree.test.ts`, `-passage` ; `tests/integration/tableau-blanc-7-rangement.test.ts` ;
  `tests/e2e/tableau-blanc-7-images.spec.ts` ; `tests/fixtures/tableau-blanc/images.ts`.
- Modifiés (attribués) : `whiteboard-model.ts`, `whiteboard-svg.ts`, `whiteboard-outline.ts`, `WhiteboardEditor.tsx`,
  `whiteboard-ops.ts`, `whiteboard-flow.ts`, `whiteboard-canvas.tsx`, `components/diagram/whiteboard.css`.
  `features/diagrams/whiteboard.css` : non touché.
- Par passages : `print-html.ts` (CH-141) ; `png.ts`, `index.ts`, `DiagramEditor.tsx`, `ExportActions.tsx`, `kinds.ts`,
  `docs/guide/04-projets-vues.md` (CH-287).
- Jamais touchés : `.github/`, `documents.ts`, `model.ts`, `svg-writer.ts`, `anonymize.ts`, `view.ts`, `print-host.ts`,
  `diagram-export.ts`, `png-export.ts`, `index.html`, `package.json`, verrou, `scripts/**`, registre, `STATUS.md`,
  `DECISIONS.md`, `CONTRACTS.md`, `tests/unit/schemas-*`. Aucune bibliothèque nouvelle.

**Attentes changées** (ancienne → nouvelle).
- `tableau-blanc-1-modele` l. 232-241 : version 3 « plus récent (format 3 ; ce poste lit le format 2) » → version 4 « (format 4 ;
  ce poste lit le format 3) ». l. 53 et l. 252 : **non changées** (`WHITEBOARD_SCHEMA_VERSION` reste 2 ; la version 3 a sa
  constante `WHITEBOARD_IMAGE_SCHEMA_VERSION` ; la phrase « un tableau blanc s’écrit en version 2 » reste pour 0, 1, 2,5, '2').
- `tableau-blanc-3-format` l. 144-150 : rejoué avec 4 au lieu de 3. l. 63 et l. 130 : non changées.
- `tableau-blanc-3-rangement` l. 106-108 : `schemaVersion: 3` « s’écrit en version 2|version plus récente » → « un tableau blanc
  sans image s’écrit en version 2 » ; ligne ajoutée pour la version 4 ; `images: []` « champ inconnu « images » » → « liste
  d’images vide ».
- `tableau-blanc-2-ecrivains` l. 58-62 : **non changé** (garde entière sans image) ; grammaire avec image dans
  `tableau-blanc-7-image-svg`.
- `tableau-blanc-5-editeur` l. 52, 305 : propriété `colorLabels` retirée (et la constante `COLORS`, devenue inutile).
- `tableau-blanc-5-parcours` (e2e) l. 135-158 : octets PNG tronqués toujours refusés ; collage « Collage refusé » → « Collage
  refusé : seules les images PNG et JPEG sont reçues (type jugé par les octets du fichier). » ; dépôt « Dépôt refusé : un schéma
  ne reçoit ni image, ni fichier, ni contenu mis en forme. » → « Dépôt refusé : seules les images PNG et JPEG sont reçues… ».
- **Hors de la liste de la consigne** (demande TB-7-D2) : `tableau-blanc-3-chargement` (deux listes de modules : ajout de
  `whiteboard-image`) ; `tableau-blanc-1-modele` l. 149 (`images: []` en version 2 : « champ inconnu « images » » → « liste
  d’images vide ») ; `tableau-blanc-3-lecture-seule` (un seul fichier collé ou déposé était refusé par l'éditeur des schémas ;
  il passe maintenant à l'éditeur du tableau blanc ; deux fichiers et HTML restent refusés).

**Rouge d'abord.** Écart dit : les quatre essais du noyau ont été écrits et joués rouges avant le code (« 4 failed · 10 failed |
6 passed »). Les essais d'écran et d'intégration ont été écrits après leur code. Pour la preuve, **tous** les essais nouveaux ont
été rejoués contre la tête `49b297d88` dans un arbre temporaire (retiré ensuite) : « Test Files 7 failed (7) · Tests 15 failed |
9 passed (24) » ; les 9 verts sont les invariants « sans image, rien ne change ». Trois fichiers ne se chargent pas (modules
absents). Sortie d'un poste ancien devant un tableau blanc à image : « Schéma refusé : écrit par une version plus récente de
l’application (format 3 ; ce poste lit le format 2). Mettez l’application à jour pour le modifier. »

**Commandes et sorties réelles.**
- `npx vitest run` sur la liste du rejeu (tableau blanc, schémas, `bao-16-graphique`, `bao-16-tableau-de-bord`,
  `b1-visionneuse-*`, essais de `print-html`, essais qui lisent le guide) : « Test Files 98 passed (98) · Tests 1484 passed
  (1484) ». Un seul vitest à la fois.
- `npm run typecheck` : code 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. ».
  `npm run lint:overlaps` : « aucun chevauchement trouvé » (code 0). `npm run licenses` : code 0.
- Suite entière `npx vitest run` (44 minutes) : « Test Files 1 failed | 2105 passed | 5 skipped (2111) · Tests 1 failed | 24377
  passed | 2 expected fail | 129 skipped (24509) ». Le seul échec est `tests/unit-web/ui-sombre-clair-identique.test.ts`, « la
  base est lisible (historique git présent) » : `fatal: invalid object name '990da057'`. Ce commit n'est pas dans le clone
  partiel de la session (`git rev-parse --is-shallow-repository` : `true`) ; l'essai et les fichiers qu'il lit ne sont pas
  touchés par TB-7. Non rejoué sur un clone complet : à rejouer par la coordination au moment C.
- `node scripts/build.mjs` : « Build terminé : dist/ (78 paquets regroupés…) ». Puis, **deux fois de suite sans changement** :
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/tableau-blanc-7-images.spec.ts
  tests/e2e/tableau-blanc-5-parcours.spec.ts tests/e2e/tableau-blanc-6-exports.spec.ts
  tests/e2e/schemas-t2-carte-reliee.spec.ts tests/e2e/schemas-t4-exports.spec.ts --trace off` → « 8 passed (1.8m) », puis
  « 8 passed (1.7m) ».

**Ce que l'e2e prouve** (produit construit) : PNG nommé `.jpg` et annoncé JPEG, portant `tEXt`, `eXIf`, `tIME` : collé, jugé PNG ;
JPEG portant Exif (auteur, GPS) et un commentaire : collé ; fichier rangé relu octet par octet : format 3, ni « Bernard Lemoine »,
ni la position, ni « Exif » ; rouvert, les deux images affichées (`naturalWidth` lu, adresse `data:`) ; adresse collée, HTML
`<img src="http…">` collé, adresse déposée, SVG annoncé PNG déposé : refusés ; le service refuse un JPEG réel à Exif présenté
par l'interface de programmation ; SVG égal à celui du noyau (deux `<image>`) ; PDF réel : au moins deux opérations de dessin
d'image, plan présent ; PNG exporté : voir point 11 ; aucune requête hors du poste, aucune violation de politique, aucune
erreur de console.

**Tableau blanc aux bornes** (20 PNG de 174 × 174 au contenu incompressible, 2 076 653 octets ; quatre passages) : création par
le service 503 à 557 ms ; ouverture et affichage 363 à 407 ms ; 50 déplacements au clavier 2 357 à 2 517 ms (chaque geste
revalide tout le modèle, images comprises : environ 50 ms par geste, tours de l'outil d'essai compris) ; 50 annulations 639 à
715 ms ; enregistrement 157 à 192 ms ; PDF 549 à 609 ms (1,86 Mio). Tas JavaScript de la fenêtre : 32 ou 33 Mio avant, après
50 gestes et après annulation — relevé grossier (`performance.memory`), qui ne compte pas les images décodées. Aucun seuil dans
l'essai.

**Mutations** (une à la fois, fichier remis, identique à la version validée : `git diff --quiet`) — toutes tuées :
- M1 type annoncé au lieu des octets → `-entree` rouge (« Marc colle un PNG renommé »).
- M2 décodage avant la lecture des dimensions → `-entree` rouge (sonde « aucun appel au décodeur » : 3 échecs).
- M3 `APP1` admis au rangement → `-image-octets` rouge (2 échecs) ; **et e2e rouge sur le produit reconstruit** : le service
  répond « créé » au lieu de « VALIDATION … segment APP1 ». Produit reconstruit propre ensuite.
- M4 `PRINT_CSP_IMAGES` pour tout document → `-impression` rouge (4 échecs, empreintes).
- M5 octets reçus rangés sans ré-encodage → `-entree` rouge (6 échecs).
- M6 version 2 écrite avec image → `-entree` rouge (6 échecs : le noyau refuse, rien n'est posé).
- M7 `readOnly` non testé avant de poser une image → `-entree` rouge (phrase de lecture seule absente).
- M8 `img-src *` → `-impression` rouge (égalité exacte).
- M9 borne du total des points retirée → `-modele` rouge (le refus devient « PNG altéré »).
- M10 `mime` non comparé aux octets → `-modele` rouge.

**Limites.**
- Vérifié sur le produit construit (Linux), pas sur le produit assemblé ni sous Windows. Aucune exécution GitHub.
- Collage et dépôt joués par des évènements fabriqués dans la fenêtre, pas par le presse-papiers du système.
- L'orientation d'une photo n'est éprouvée qu'avec le décodeur injecté (pas avec un vrai JPEG tourné).
- Une image copiée depuis une page web (fichier et HTML ensemble) est refusée ; le guide le dit.
- Aucun bouton « choisir un fichier » : une image n'entre que par collage ou dépôt (consigne).
- Plusieurs fichiers **déposés** gardent la phrase de l'éditeur des schémas (« un schéma ne reçoit ni image… »), inexacte pour
  un tableau blanc ; collés, la phrase est celle du tableau blanc.
- Dans un SVG exporté, le lien est `href` (pas `xlink:href`) : un logiciel ancien peut ne pas montrer l'image ; dit au guide.
- Ré-encoder un JPEG le recompresse (qualité 0,9) : légère perte à chaque nouveau collage du même fichier.
- `WHITEBOARD_SVG_MAX_BYTES` n'est pas changée (commentaire seul).

**Lignes proposées, non écrites** (fichiers interdits à la session).
- Journal § 8 de `docs/CONTRACTS.md` : « TABLEAU-BLANC TB-7 — `documents.createDiagram` et `documents.saveDiagramVersion` : le
  contenu admis d'un tableau blanc reçoit le champ facultatif `images` (PNG et JPEG bornés, base64) ; avec image,
  `schemaVersion: 3` ; sans image, version 2 inchangée. Aucune méthode, aucun paramètre nouveau. »
- Commentaire de `src/core/contracts/api/documents.ts` l. 848, périmé : « tableau blanc en `schemaVersion: 2`, ou 3 s'il porte
  une image (`whiteboard-model.ts`) ».

**Demandes au coordinateur.**
- **TB-7-D1 — `readPngChunks` vit dans `whiteboard-image.ts`, pas dans `png.ts`.** La consigne la posait dans `png.ts`. Essayé :
  plantage au chargement (« TypeError: Cannot convert undefined or null to object », `whiteboard-model.ts`), parce que `png.ts`
  importe `model.ts`, qui importe `whiteboard-model.ts`, qui importe `whiteboard-image.ts` : un cycle, que la garde B1 de
  `tableau-blanc-3-chargement` interdit justement. Fait : l'aide (signature, boucle, somme de contrôle, contrôle de fin,
  déplacés mot pour mot) est dans `whiteboard-image.ts`, qui n'importe rien du dossier ; `checkPngBytes` l'appelle. Une seule
  lecture, une seule somme de contrôle (CH-12 tenu). Conséquences : `png.ts` est touché hors des l. 40-71 (l. 13-35 : import
  ajouté, `SIGNATURE`, table et `crc32`, `refuse` retirés) ; TB-7 n'est plus « retirable sans reprise » à la lettre (la retirer
  demande de remettre l'aide dans `png.ts`). À confirmer, ou autre choix (sortir `DIAGRAM_PNG_LIMITS` de `model.ts`).
- **TB-7-D2 — attentes changées hors de la liste** : les trois citées plus haut. À confirmer.
- **TB-7-D3 — profil de couleur du JPEG ré-encodé.** Chromium écrit un `APP2` « ICC_PROFILE ». Rien n'est admis au rangement
  (essai rouge gardé : tout `APP2` y est refusé). Fait, dans le chemin d'entrée seulement : `stripJpegColorProfile` (noyau)
  retire ce segment et lui seul avant le contrôle au rangement ; la fiche range « profil » parmi les métadonnées à retirer.
  Sans cela, aucun JPEG ne peut être rangé. À confirmer, ou autre choix (refuser tout JPEG).
- **TB-7-D4 — lecture des bornes** : « 16 millions » = 16 × 1 024 × 1 024 (la fiche exige 4 096 × 4 096 accepté) ; « 32 millions »
  = 32 × 1 024 × 1 024 = 33 554 432 points. À confirmer.
- **TB-7-D5 — SAV, moment C** : TB-D7 close sans passage (essai d'intégration) ; à confirmer par SAV.
- **TB-7-D6 — SD, plus tard** (décision 5) : `view.ts` pourra réemployer `inspectWhiteboardImage` et `readPngChunks`.

**Questions au propriétaire** : aucune nouvelle. Le choix « 32 millions de points » reste à lui signaler (coordination).

---

## TB-7, relance 1 (relecture du moment C, moment A, ORCH)

- Relecture indépendante du moment A (niveau 3, Fable 5.2) : « prête avec corrections » ; A1 (phrases précises gardées, essais qui
  tuent M11 et M12) et mineurs a1 à a6 repris ci-dessous. *(Orchestrateur, moment A, D-274.)*

- Relecture indépendante du moment C de TB-7 (niveau 3, Fable 5.2, tête `a00bcc5bd`) : « **à corriger** », un bloquant (B1) et des
  mineurs ; tout le reste est conforme (attendus 1 à 13, fuites D-267, CH-12, impression, mutations M3, M4, M7 à M10 tuées). *(Orchestrateur, moment A, D-274.)*

- **⚠️ Niveau 3 : Fable 5.2.** Raison : fichier hostile et mémoire (garde de la décision 2). Branche `claude/tableau-blanc-7` (la même),
  partie de sa tête `a00bcc5bd` ; fusionner d'abord `claude/orch-sauvegarde` (tête du lancement) et le dire au journal. **UC** : UC-27,
  UC-16. Passages CH-141 et CH-287 (inchangés, plus l'ajout de D1 ci-dessous). *(Orchestrateur, moment A, D-274.)*

**Attendu**, un commit par point, dans cet ordre *(Orchestrateur, moment A, D-274.)*
1. **B1, borne du total des points contournée** :
   - `src/core/diagrams/whiteboard-image.ts` (l. 397) : garde `for (let guard = 0; guard < 4096; guard++)` de `whiteboardImageHeader`
     retirée ; la boucle reste bornée par la longueur du texte (`byte()` rend -1 en fin) ; le dire en commentaire d'une ligne.
   - `src/core/diagrams/whiteboard-model.ts` (l. 282, `imagesProblem`) : un en-tête illisible (`null`, `data` étant un texte)
     **refuse** le tableau blanc, au lieu d'être sauté ; aucune image n'échappe à la somme des points. La phrase nomme l'image et garde
     la raison précise : `${imageName(id)} : ${whiteboardImageRecordProblem(image) ?? 'en-tête illisible.'}` (une seule image est lue,
     puis le refus est rendu). Les phrases d'aujourd'hui (« JPEG incomplet. », « seules les images PNG et JPEG sont reçues… »,
     « contenu qui n'est pas du base64 canonique. ») restent mot pour mot ; aucune attente existante ne change. Une `data` qui n'est pas
     un texte reste jugée par la forme.
   - Au rangement : refus d'un `DQT` de plus de 4 × 65 + 2 octets, d'un `DHT` de plus de 4 × (1 + 16 + 256) + 2 octets (1 094), d'un `DRI` d'une
     longueur autre que 4.
   - Essais, rouges d'abord, chacun attend la **phrase entière** : (a) 3 JPEG de 4 096 × 3 906 précédés de 4 100 `DQT` vides → la
     phrase du total des points, jamais « en-tête illisible » ; sonde « aucun décodage » comme `tableau-blanc-7-modele` l. 101-107
     (contenu altéré après la trame : le refus dit le total, pas le défaut du contenu) ; (b) 20 JPEG de 4 096 × 4 096 ainsi remplis →
     même phrase ; (c) 3 JPEG de 4 096 × 3 906 précédés de 500 Ko d'octets `FF` → même phrase (la boucle va au bout du texte) ; (d) fichier
     d'essai à part, `whiteboardImageHeader` remplacée par `vi.mock` partiel pour rendre `null` sur une image valide → « Image « i1 » :
     en-tête illisible. » ; (e) JPEG tronqué avant la trame, SVG annoncé PNG, base64 non canonique : phrases d'aujourd'hui inchangées.
     Mutations : (M11) garde de 4 096 remise, tuée par (a) ; (M12) en-tête `null` sauté, tuée par (d) ; le journal dit quel essai tue
     laquelle.
2. **m1, morceaux fabriqués** (fichier écrit à la main ; une image collée est déjà ré-encodée) : au rangement, `tRNS` ≤ 256 octets,
   `PLTE` ≤ 768 octets et multiple de 3, un seul `IHDR`, `DQT` et `DRI` bornés comme au point 1. Essais : `tRNS` portant un texte de
   300 octets, deux `IHDR`, `PLTE` de 769 octets → refusés. Nombre aussi : au plus 4 `DQT`, 8 `DHT`, 1 `DRI`, 1 `PLTE`, 1 `tRNS` ;
   `PLTE` et `tRNS` avant le premier `IDAT`. Essais : 5 `DQT`, deux `tRNS` de 150 octets, `tRNS` après `IDAT` → refusés. Essais aux
   bornes : `tRNS` de 256 octets, `PLTE` de 768, `DQT` de 262, `DHT` de 1 094 admis ; un octet de plus refusé. Le second `IHDR` se juge
   dans `pngVerdict`, pas dans `readPngChunks` (refus et phrases de `checkPngBytes` inchangés, CH-287). Mutations (M13a à M13e) :
   chaque borne retirée à son tour (`tRNS`, `PLTE`, second `IHDR`, `DQT`, `DRI`), chacune tuée. Limite à écrire au journal : un morceau
   admis peut toujours porter quelques octets libres (une table de 64 octets) ; le guide ne promet rien de plus.
3. **m2 et D4, mots de la borne** : la phrase de refus et le guide (`docs/guide/04-projets-vues.md`, lignes déjà bornées par CH-287)
   disent « environ 33 millions de points en tout (deux images de 4 096 × 4 096) » ; aucun nombre brut « 33554432 » montré. Valeurs
   gardées : 16 × 1 024² par image, 32 × 1 024² en tout (D-274, choix de la coordination, signalé au propriétaire). Même commit : la
   ligne de D3 dans « Métadonnées retirées » du guide (l. 1494-1496 sur `a00bcc5bd` ; les bornes sont l. 1490-1491).
4. **m3, phrase juste** : une largeur ou une hauteur annoncée au-delà de 4 096 nomme la borne (« Image : 4 096 points de côté au plus. »)
   au lieu de « dimensions de l'en-tête attendues (nombres entiers) ». Essai : 4 097 de large.
5. **m4, export PNG** : le journal dit que l'image paraît dans le PNG exporté (pixels relus par l'e2e) ; aucun refus n'est ajouté dans
   `exportPng` (point 11, branche « elle y paraît »). Écrire au journal le nom de l'essai e2e et la ligne qui relit les pixels ; le
   fichier `tests/unit-web/tableau-blanc-7-export-png.test.ts` n'est pas créé (le dire). La coordination rejoue l'e2e à l'intégration.
6. **m6, phrase inexacte** : plusieurs fichiers déposés sur un tableau blanc ne disent plus « un schéma ne reçoit ni image… » ; phrase
   propre au tableau blanc. Lieu : `DiagramEditor.tsx`, `refuseDrop` (l. 350 sur `a00bcc5bd`), pour un tableau blanc et plusieurs
   fichiers seulement ; phrase entière « Dépôt refusé : un seul fichier à la fois. » ; un schéma, une adresse ou un HTML déposés gardent
   leur phrase (e2e l. 279 inchangé). Attentes changées : `tests/unit-web/tableau-blanc-3-lecture-seule.test.ts` l. 199 et
   `tests/unit-web/tableau-blanc-7-passage.test.ts` l. 122 (cas `twoFiles`) ; essai unit-web.

> **Choix de la coordination (D-274, au plus prudent, réversibles)** : D1 (`readPngChunks` dans `whiteboard-image.ts`) **accordée** ; le
> passage CH-287 inscrit en plus `src/core/diagrams/png.ts` l. 13-35, et TB-7 n'est plus retirable sans remettre l'aide. D2 (trois
> attentes hors liste : `tableau-blanc-3-chargement`, `tableau-blanc-3-lecture-seule`, `tableau-blanc-1-modele` l. 149) **accordée**.
> D3 (profil de couleur `APP2` retiré du JPEG ré-encodé, chemin d'entrée seulement) **accordée**, une ligne au guide (les couleurs d'une
> photo à profil large peuvent changer très légèrement). D5 (TB-D7 close sans passage sur `anonymize.ts`) : confirmée par l'essai
> d'intégration ; SAV la confirme au moment C. D6 : demande à SD à inscrire par la coordination (réemploi futur de
> `whiteboardImageHeader` par `view.ts`, après B1). *(Orchestrateur, moment A, D-274.)*

**Fichiers** : ceux de TB-7 (fiche, CH-141, CH-287 avec l'ajout de D1 et la ligne de `refuseDrop`), essais `tableau-blanc-7-*`, plus
`tests/unit-web/tableau-blanc-3-lecture-seule.test.ts` l. 199 (m6). Jamais `diagram-export.ts`,
`png-export.ts`, `.github/`, ni un contrat. *(Orchestrateur, moment A, D-274.)*

**Rejeu** : `tableau-blanc-*`, `schemas-*`, essais de `print-html` ; `npm run typecheck`, `npm run lint:boundaries` ; e2e
`tableau-blanc-*` relancés **après la fusion**, par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` après `node scripts/build.mjs` ;
un seul vitest à la fois. *(Orchestrateur, moment A, D-274.)*

**Rapport final** : UC, fichiers, commandes, résultats, mutations, limites, demandes. *(Orchestrateur, moment A, D-274.)*

---

## Journal de TB-7, relance 1 (session, 2026-12-01)

### 2026-12-01 — TB-7, relance 1 : B1, m1 à m4, m6 (session, niveau 3)

Branche `claude/tableau-blanc-7`, reprise à sa tête `a00bcc5bd`. **Fusion faite d'abord** : `origin/claude/orch-sauvegarde`
(tête `eb198fa54`) fusionnée dans la branche (commit `1ad7d8b74`). Un seul conflit, dans cette fiche : le journal de TB-7 et la
consigne de la relance 1 étaient ajoutés au même endroit ; les deux sont gardés, journal d'abord, consigne ensuite. Aucun
conflit de code. *(Session TB-7, relance 1.)*

**Point 5 (m4) — PNG exporté.** [Résultat vérifié, e2e de la tranche d'origine, rejoué ci-dessous] L'image **paraît** dans le PNG
exporté : l'essai e2e `tests/e2e/tableau-blanc-7-images.spec.ts`, « images d’un tableau blanc : PNG et JPEG collés avec leurs
métadonnées, rangés sans elles, relus, exportés ; adresses refusées ; bornes ; aucun réseau » (l. 147), relit les pixels du
fichier PNG écrit par le produit : lecture l. 370-371 (`exported.at(…)`, quart gauche et quart droit de chaque image), attentes
l. 373-374 (`near(red, [220, 30, 30])`, `near(blue, [30, 30, 220])`, tolérance de 40 par composante, l. 27). Point 11 de la
consigne d'origine, branche « elle y paraît » : **aucun refus n'est ajouté** dans `exportPng`, aucune condition dans
`ExportActions.tsx`, et le fichier `tests/unit-web/tableau-blanc-7-export-png.test.ts` **n'est pas créé** (il n'était dû que
si l'image ne paraissait pas). La coordination rejoue l'e2e à l'intégration.

**UC.** UC-27 (version rangée, relue, exportée) et UC-16 (schémas) : **servis, non clos**. Vérifié sur le produit construit de
la branche (Linux), pas sur le produit assemblé.

**Au début.** `node scripts/controle/check-overlaps.mjs --statique --chantier TABLEAU-BLANC` : « aucun chevauchement trouvé ».
Lignes citées par la consigne, relevées sur `a00bcc5bd` : `whiteboard-image.ts` l. 397 (garde), `whiteboard-model.ts` l. 282,
`DiagramEditor.tsx` l. 350, `tableau-blanc-3-lecture-seule` l. 199, `tableau-blanc-7-passage` l. 122, guide l. 1490-1496 :
toutes en place.

**Résultats vérifiés** (un commit par point, dans l'ordre).
1. **B1** (`285b7d6`). `whiteboardImageHeader` : garde de 4 096 segments retirée ; la boucle est bornée par la longueur du
   texte (chaque tour avance d'un octet au moins, `byte()` rend -1 en fin). `imagesProblem` : une image dont l'en-tête n'est
   pas lu **refuse** le tableau blanc ; cette image seule est lue pour dire la raison précise, sinon « en-tête illisible. ».
   Une `data` qui n'est pas un texte reste jugée par la forme. Au rangement : `DQT` de plus de 262 octets, `DHT` de plus de
   1 094 octets, `DRI` d'une longueur autre que 4 refusés. Aucune attente existante n'a changé (`tableau-blanc-*` d'unité et
   d'intégration : « Test Files 22 passed (22) · Tests 551 passed (551) », les deux fichiers nouveaux compris).
2. **m1** (`c3cb8e7`). PNG rangé : un seul `IHDR`, un seul `PLTE` (768 octets au plus, par groupes de 3), un seul `tRNS`
   (256 octets au plus), tous deux avant le premier `IDAT`. JPEG rangé : 4 `DQT`, 8 `DHT`, 1 `DRI` au plus. Le second `IHDR`
   est jugé dans `pngVerdict` (aide `pngStoredProblem`) ; `readPngChunks` et `checkPngBytes` rendent ce qu'ils rendaient
   (essai : deux `IHDR` → mêmes types, mêmes dimensions). À l'entrée rien ne change (l'image y est redessinée).
3. **m2, D4, D3** (`07e9915`). Phrase : « Tableau blanc : les images dépassent environ 33 millions de points en tout (deux
   images de 4 096 × 4 096). » ; plus aucun « 33554432 » dans `src`, `tests` ni le guide. Valeurs inchangées (16 × 1 024² par
   image, 32 × 1 024² en tout). Guide : bornes redites avec les mêmes mots ; ligne ajoutée dans « Métadonnées retirées »
   (couleurs d'une photo à profil large).
4. **m3** (`5c618ac`). `width` ou `height` annoncé au-delà de 4 096 : « Image : 4 096 points de côté au plus. ». Nombre non
   entier, nul, négatif ou qui n'est pas un nombre : phrase d'avant.
5. **m4** (`dfa9356`) : voir plus haut.
6. **m6** (`19fce88` ; typage de l'essai corrigé dans `0356743`). `refuseDrop` : plusieurs fichiers, et rien d'autre, déposés sur
   un tableau blanc → « Dépôt refusé : un seul fichier à la fois. ». Carte d'idées, procédure, adresse, HTML, fichiers avec
   HTML ou adresse : phrase d'avant. Deux lignes ajoutées dans `refuseDrop` (l. 350-352), rien d'autre dans le fichier.

**Fichiers.**
- Code : `src/core/diagrams/whiteboard-image.ts`, `src/core/diagrams/whiteboard-model.ts` (attribués) ;
  `src/renderer/features/diagrams/DiagramEditor.tsx` (CH-287, `refuseDrop`) ; `docs/guide/04-projets-vues.md` (CH-287, lignes
  des bornes et des métadonnées).
- Essais nouveaux : `tests/unit/tableau-blanc-7-total-points.test.ts`, `tests/unit/tableau-blanc-7-entete-illisible.test.ts`,
  `tests/unit/tableau-blanc-7-morceaux-fabriques.test.ts`.
- Essais modifiés : `tests/unit/tableau-blanc-7-modele.test.ts`, `tests/unit-web/tableau-blanc-7-passage.test.ts`,
  `tests/unit-web/tableau-blanc-3-lecture-seule.test.ts` (l. 199).
- Jamais touchés : `diagram-export.ts`, `png-export.ts`, `png.ts`, `.github/`, tout contrat, le registre, `STATUS.md`,
  `DECISIONS.md`, `CONTRACTS.md`. Aucune bibliothèque nouvelle.

**Attentes changées** (ancienne → nouvelle).
- `tableau-blanc-7-modele` (trois lignes) : « Tableau blanc : les images portent plus de 33554432 points en tout. » → phrase du
  point 3.
- `tableau-blanc-3-lecture-seule` l. 199 et `tableau-blanc-7-passage` (cas `twoFiles`, dépôt) : « Dépôt refusé : un schéma ne
  reçoit ni image, ni fichier, ni contenu mis en forme. » → « Dépôt refusé : un seul fichier à la fois. ».
- Aucune autre.

**Rouge d'abord** (sorties réelles, avant le code de chaque point).
- Point 1 : « Tests 7 failed | 1 passed (8) ». Le cas (b) montrait le contournement : 20 JPEG de 4 096 × 4 096 précédés de
  4 100 tables vides étaient **acceptés** (« expected undefined to be an instance of PosError »). Le seul vert est (e), les
  phrases d'aujourd'hui, qui ne devaient pas changer.
- Point 2 : « Tests 9 failed (9) ». Point 3 : « Tests 4 failed | 24 passed (28) ». Point 4 : 1 échec (« Received: … dimensions
  de l’en-tête attendues (nombres entiers). »). Point 6 : « Tests 2 failed | 6 passed (8) ».
- Chaque essai attend la phrase entière (`toBe`, `toEqual` ou expression ancrée du début à la fin).

**Commandes et sorties réelles** (après la fusion ; un seul vitest à la fois).
- `npx vitest run` sur `tableau-blanc-*` et `schemas-*` (unité, `unit-web`, intégration) et les essais de `print-html` :
  « Test Files 71 passed (71) · Tests 1055 passed (1055) ».
- Essais qui lisent le guide (`grep -rlE "docs/guide|'guide'" tests`) : « Test Files 24 passed (24) · Tests 320 passed (320) ».
- `npm run typecheck` : code 0, aucune erreur (un premier passage a montré deux erreurs de typage dans mon essai du point 6,
  corrigées dans un commit à part, essai rejoué vert). `npm run lint:boundaries` : « Frontières d’architecture : conformes. ».
  `npm run lint:overlaps` : « aucun chevauchement trouvé ».
- `node scripts/build.mjs` : « Build terminé : dist/ (78 paquets regroupés…) ». Puis `PROJECT_OS_REQUIRE_ACCESS=1 node
  scripts/run-e2e.mjs tests/e2e/tableau-blanc-7-images.spec.ts tests/e2e/tableau-blanc-5-parcours.spec.ts
  tests/e2e/tableau-blanc-6-exports.spec.ts --trace off` : « 3 passed (1.5m) ». Mesures relues : JPEG ré-encodé `FFE0, FFDB,
  FFDB, FFC0, FFC4 × 4, FFDA` (2 `DQT`, 4 `DHT` : sous les bornes du point 2) ; PNG ré-encodé `IHDR, IDAT, IEND` ; PNG
  exporté : 220,30,30 et 30,30,220 (PNG), 220,30,30 et 31,30,220 (JPEG).

**Mutations** (une à la fois, fichier remis, `cmp` identique à la version validée) — toutes tuées.
- **M11** garde de 4 096 remise → tuée par **(a)**, et aussi (b) et (c) (`tableau-blanc-7-total-points`, 3 échecs).
- **M12** en-tête `null` sauté → tuée par **(d)** (`tableau-blanc-7-entete-illisible`, 1 échec).
- **M13a** borne de `tRNS` retirée → `-morceaux-fabriques` rouge (2 échecs). **M13b** borne de `PLTE` → 1 échec. **M13c**
  second `IHDR` admis → 2 échecs. **M13d** taille de `DQT` → `-total-points` rouge (1 échec). **M13e** longueur de `DRI` →
  1 échec.
- En plus de la consigne : taille de `DHT`, nombre de `DQT`, de `DHT`, de `DRI`, second `PLTE` ou `tRNS`, place après `IDAT` :
  chacune retirée à son tour, chacune tuée (1 ou 2 échecs).
- Point 6 : phrase propre dite pour tout dépôt refusé d'un tableau blanc → `-passage` rouge (2 échecs) ; dite hors d'un tableau
  blanc → 3 échecs.
- Écart dit : un premier essai de M13c touchait la mauvaise ligne (il retirait le contrôle de place, pas celui du second
  `IHDR`) ; refait sur la bonne ligne, résultat ci-dessus.

**Limites.**
- Un morceau admis peut toujours porter quelques octets libres : une table de 64 octets, une palette de 768 octets sur une
  image qui n'en a pas l'usage, 256 octets de `tRNS`. Le guide ne promet rien de plus.
- Les bornes de taille, de nombre et de place valent **au rangement** ; à l'entrée l'image est redessinée, rien n'y change.
- Non borné par cette relance (hors consigne, voir R1-D3) : l'en-tête d'un `SOS`, le nombre de composantes d'une trame, le
  nombre de `IDAT` et de balayages. Les données d'image elles-mêmes sont par nature des octets libres.
- Suite entière `npx vitest run` non rejouée (hors du rejeu demandé) ; e2e `schemas-*` non rejoués ; e2e joués une fois.
- Vérifié sur le produit construit (Linux), pas sur le produit assemblé ni sous Windows. Aucune exécution GitHub.
- L'essai (d) remplace `whiteboardImageHeader` : aucune image réelle ne donne aujourd'hui un en-tête illisible et un contenu
  admis.

**Demandes au coordinateur.**
- **TB-7-R1-D1 — longueurs des morceaux PNG.** `readPngChunks` ne rend que les types. Pour juger `PLTE` et `tRNS`,
  `pngStoredProblem` relit la longueur à la place de chaque morceau, dans l'ordre déjà validé (aucun contrôle de forme, aucune
  somme de contrôle refaits). Autre choix possible : `readPngChunks` rend aussi les longueurs, ce qui change une attente
  existante (`tableau-blanc-7-modele`, égalité exacte de son résultat). Proposition au plus prudent : garder tel quel.
- **TB-7-R1-D2 — phrases écrites par la session** (la consigne ne les donnait pas) : « segment DQT de plus de 262 octets, non
  admis au rangement. », « segment DHT de plus de 1 094 octets, non admis au rangement. », « segment DRI d’une longueur autre
  que 4, non admis au rangement. », « plus de 4 segments DQT, non admis au rangement. », « plus de 8 segments DHT… », « plus
  d’un segment DRI… », « morceau « tRNS » de plus de 256 octets, non admis au rangement. », « morceau « PLTE » non admis au
  rangement (768 octets au plus, par groupes de 3). », « plus d’un morceau « IHDR » (ou « PLTE », « tRNS »), non admis au
  rangement. », « morceau « tRNS » (ou « PLTE ») après les données d’image, non admis au rangement. ». À confirmer.
- **TB-7-R1-D3 — autres cachettes possibles, non traitées** (hors consigne) : au rangement, l'en-tête d'un `SOS` n'a pas de
  borne de longueur (jusqu'à 65 535 octets) et une trame admet jusqu'à 255 composantes (773 octets). Proposition au plus
  prudent : une relance bornée — `SOS` de 6 + 2 × n octets, n ≤ 4, et trame de 4 composantes au plus — avec essais rouges
  d'abord et mesure de ce que Chromium écrit. Rien n'est fait ici.
- **TB-7-R1-D4 — phrase du point 3** : « les images dépassent environ 33 millions de points en tout (deux images de
  4 096 × 4 096) » (la consigne donnait les mots de la borne, pas le verbe). À confirmer.

**Questions au propriétaire** : aucune nouvelle.

### 2026-12-01 — TB-7 et sa relance 1 : moment C et intégration (coordination)

- **Relecture indépendante du moment C de la relance 1** (niveau 3, Fable 5.2, `1ad7d8b74..fc4764bf7`) : « **conforme avec
  réserves** », aucun bloquant ; aucun contournement du total des points trouvé (segments vides, en-tête loin, `SOF` multiples,
  base64 abîmé, `IHDR` tardif ou double, JPEG progressif, `APP0` à vignette, EXIF) ; boucle d'en-tête linéaire (poids borné à
  1 Mio par image avant la lecture). Mineurs : commit de fusion `1ad7d8b74` (corrigé ci-dessus) ; lignes du guide et essai du
  passage au registre (CH-287, rafraîchi) ; mutations à rejouer (fait ci-dessous) ; option `abort` de WM l. 179 sans essai ;
  `PLTE` vide admis (aucun octet libre). *(Orchestrateur, moment C, D-274.)*
- **Intégrée** dans `integ-d274c` (fusion `3bda0dbb7`, aucun conflit). Rejeu sur le produit assemblé (Linux) : `npm run
  typecheck` code 0 ; `npx vitest run` des essais `tableau-blanc-*`, `schemas-*` et `print-html` (unité, `unit-web`,
  intégration) : « Test Files 57 passed (57) · Tests 912 passed (912) » ; mutations rejouées : **M11** (garde de 4 096 remise) :
  « Tests 3 failed | 5 passed (8) », tuée ; **M12** (en-tête `null` sauté) : « Tests 1 failed | 7 passed (8) », tuée ; `node
  scripts/build.mjs` code 0 ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `tableau-blanc-*` et `schemas*` :
  « 12 passed », dont la relecture des pixels de l'image dans le PNG exporté (m4). Vérification complète du produit assemblé :
  à suivre (g86). *(Orchestrateur, D-274.)*
- **Demandes de la relance 1** (au plus prudent, réversibles) : **R1-D1 accordée** (garder la relecture des longueurs dans
  `pngStoredProblem`, `readPngChunks` inchangée) ; **R1-D2 accordée** (phrases de la session, sans valeur libre du fichier) ;
  **R1-D4 accordée** (« dépassent environ 33 millions de points en tout ») ; **R1-D3 accordée pour plus tard** : une relance
  bornée, non bloquante (en-tête de `SOS` de 6 + 2 × n octets, n ≤ 4 ; trame de 4 composantes au plus ; plus, point ouvert du
  moment C, **profondeur et type de couleur de l'`IHDR` d'un PNG rangé** : n'admettre que 8 bits, types 2 et 6, sans
  entrelacement, ce que le ré-encodage écrit, après mesure), essais rouges d'abord ; non lancée. *(Orchestrateur, D-274.)*
- **Demande à SD, inscrite par la coordination (TB-7-D6)** : quand SD reprendra `view.ts` (aperçu des documents), réemployer
  l'aide du noyau (`whiteboardImageHeader`, `inspectWhiteboardImage`, `readPngChunks`) au lieu d'un second contrôle d'en-tête
  d'image (CH-12). Aucune action de SD n'est attendue tant que `view.ts` n'est pas touché. *(Orchestrateur, D-274.)*
- **UC** : UC-27 et UC-16 servis par cette tranche, **non clos** ; Windows non vérifié.

## TB-7, relance 2 : dernières cachettes d'un fichier rangé (R1-D3 et point ouvert du moment C ; moment A, ORCH)

- Relecture indépendante de cette consigne (moment A, niveau 3, Fable 5.2) : « prête avec corrections » ; dix corrections
  reprises ci-dessous (fixture PNG de type 0, `PLTE` et `tRNS`, compression et filtre, composantes, `n` du `SOS`, `abort`, lieux
  où le refus s'applique, collage transparent, essais d'intégration) ; point ouvert `SOF1` et précision 8 tranché au plus prudent.
  Limites à écrire : octets libres dans les données compressées, nombre d'`IDAT` et de `SOS`, 7 octets du JFIF, quelques octets des
  tables ; mesure sur Linux seulement. *(Orchestrateur, moment A, D-274.)*

- Origine : demande **TB-7-R1-D3**, accordée pour plus tard à l'intégration de la relance 1 (au plus prudent, non bloquante), et
  **point ouvert** de la relecture du moment C de la relance 1 (niveau 3) : profondeur et type de couleur de l'`IHDR` d'un PNG
  rangé non bornés (un PNG de 16 bits par canal écrit à la main est admis ; s'il est décodé en haute profondeur, 8 octets par
  point au lieu de 4). Mineurs du même moment C repris : `PLTE` vide admis (m5) ; option `abort` de `whiteboard-model.ts` l. 179
  sans essai (m4). *(Orchestrateur, moment A, D-274.)*
- **⚠️ Niveau 3 : Fable 5.2, effort moyen.** Raison : fichier hostile (octets libres, mémoire au décodage). Branche
  `claude/tableau-blanc-7` (la même), partie de `claude/orch-sauvegarde` (tête du lancement, qui contient TB-7 et sa relance 1
  intégrées) : `git fetch origin claude/orch-sauvegarde && git checkout -B claude/tableau-blanc-7 FETCH_HEAD`. **UC** : UC-27,
  UC-16. Passages CH-141 et CH-287 inchangés (aucun fichier hors `whiteboard-*` du noyau, essais et fiche). *(Orchestrateur, moment A, D-274.)*

**Attendu**, un commit par point, dans cet ordre *(Orchestrateur, moment A, D-274.)*
0. **Mesure d'abord** [V], sur le produit construit (`node scripts/build.mjs`, puis l'e2e `tests/e2e/tableau-blanc-7-images.spec.ts`
   par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`) : relever, pour chaque image **rangée** par le produit (PNG et JPEG collés ; ajouter à l'e2e le collage d'un PNG à points transparents, dessiné par la fenêtre comme `twoBands`), les octets 24 à 28 **du fichier** (les cinq derniers de l'`IHDR`) (profondeur, type de couleur,
   compression, filtre, entrelacement), la présence de `PLTE` et de `tRNS`, et pour un JPEG le marqueur de la trame et son octet de précision, le nombre de composantes de la trame
   et la longueur et le nombre de composantes de chaque `SOS`. Écrire le relevé au journal. Moyen : une ligne de journal dans
   l'essai e2e (comme `[e2e]` ailleurs), ou une lecture des octets rangés par l'API ; jamais une variable d'environnement lue par
   le produit.
1. **PNG rangé** (`src/core/diagrams/whiteboard-image.ts`, `pngStoredProblem` ou à côté, stage `stored` seulement) : n'admettre
   que ce que le relevé du point 0 montre, **au plus** : profondeur 8 ; types de couleur 2 et 6 (et 3 seulement si le relevé le
   montre) ; compression 0 ; filtre 0 ; entrelacement 0. Si le relevé ne montre ni type 3 ni `PLTE` ni `tRNS` : `PLTE` **et** `tRNS` retirés des morceaux admis (phrase existante de la l. 163, « morceau « PLTE » non admis au rangement. ») ; m5 est alors sans objet, la phrase « PLTE vide » tombe et M17 devient « `PLTE` ou `tRNS` admis ». Sinon : `PLTE` vide refusé, phrase et M17 gardées. Phrases : « PNG de profondeur N non admis au rangement (8 bits par canal seulement). », « PNG de type de couleur
   N non admis au rangement. », « PNG entrelacé non admis au rangement. », « PNG de compression ou de filtre inconnu, non admis au rangement. », « morceau « PLTE » vide, non admis au rangement. ».
   À l'entrée (`input`) : rien ne change (l'image est redessinée).
2. **JPEG rangé** (même fichier, `jpegVerdict`, `stored` seulement) : trame du nombre de composantes que le relevé montre (attendu : 3), jamais plus ; **choix de la coordination (au plus prudent, réversible)** : trame `FFC0` seule et précision 8 si le relevé le montre (pendant du PNG 16 bits) ; chaque `SOS` de longueur exactement 6 + 2 × n, n de 1 au nombre de composantes de la trame. Phrases : « nombre de composantes de la trame JPEG non admis au rangement (N). », « trame JPEG non admise au rangement (ligne de base de 8 bits seulement). », « segment SOS d'une longueur inattendue, non admis au rangement. ».
3. **m4** : un essai de `whiteboard-model.ts` l. 179 (côté annoncé non entier au-delà de 4 096, par exemple 5000.5) : phrase attendue en entier **et** un seul défaut pour ce champ dans `details.issues` ; mutation **M22** : `abort` retiré, tuée par ce compte.
4. Guide (`docs/guide/04-projets-vues.md`, lignes des bornes, l. 1490-1497 sur la tête du lancement) : une phrase seulement si une borne vue
   par la personne change ; sinon rien.

**Essais, rouges d'abord** (`tests/unit/tableau-blanc-7-morceaux-fabriques.test.ts` ou un fichier `tableau-blanc-7-*` nouveau ;
phrase entière attendue, `toBe` ou expression ancrée) : PNG de 16 bits, PNG de type 0 et 4, PNG entrelacé, `PLTE` vide, PNG à
compression ou filtre non nul → refusés au rangement, **admis à l'entrée** ; JPEG à trame de 1, 2, 4 et 5 composantes (si 3 seul est relevé), trame `FFC1`, précision 12, `SOS` de
longueur 6 + 2 × n + 10, `SOS` de n = 0 et de n > composantes → refusés au rangement ; les images **réelles** du relevé (point 0)
→ admises (essai qui les reconstruit octet pour octet, ou fixtures de `tests/fixtures/tableau-blanc/images.ts`). **Mutations**,
chacune tuée et dite au journal avec la sortie réelle : (M14) profondeur non contrôlée ; (M15) type de couleur non contrôlé ;
(M16) entrelacement non contrôlé ; (M17) `PLTE` vide admis ; (M18) longueur de `SOS` non contrôlée ; (M21) n du `SOS` non borné (n = 0 ; n = 4 pour une trame de 3, de longueur 6 + 2 × 4 exacte) ; (M20) compression et filtre PNG non contrôlés ; (M23) précision JPEG non contrôlée ; (M19) composantes de trame
non contrôlées. Attentes qui changent, admises d'avance, ancienne et nouvelle au journal : la fixture `png()`/`pngImage` passe du type 0 au type relevé (poids changés) ; faux moteur de `unit-web/tableau-blanc-7-entree` l. 47 et 112 ; `image-octets` l. 96 et 191 ; `morceaux-fabriques` l. 32-45, 59-68, 105 (deviennent des refus si `PLTE` et `tRNS` sortent). Toute autre attente changée : demande à la coordination.

**Fichiers** : `src/core/diagrams/whiteboard-image.ts`, `src/core/diagrams/whiteboard-model.ts` (aucun changement attendu hors
essai de m4 ; si un changement est nécessaire : demande), essais `tests/unit/tableau-blanc-7-*`, `tests/unit-web/tableau-blanc-7-*`, `tests/integration/tableau-blanc-7-*`,
`tests/e2e/tableau-blanc-7-images.spec.ts` (relevé du point 0 et ce collage seulement), `tests/fixtures/tableau-blanc/**`, guide (point 4
seulement), cette fiche. **Jamais** : `png.ts`, `png-export.ts`, `diagram-export.ts`, `DiagramEditor.tsx`, `ExportActions.tsx`,
un contrat, le registre, `.github/`. *(Orchestrateur, moment A, D-274.)*

**Rejeu** : `npx vitest run` sur `tableau-blanc-*`, `schemas-*` et `print-html` (unité, `unit-web`, intégration), un vitest à la
fois ; `npm run typecheck` ; `npm run lint:boundaries` ; `node scripts/controle/check-overlaps.mjs --statique --chantier
TABLEAU-BLANC` au début et à la fin ; `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur
`tests/e2e/tableau-blanc-*.spec.ts` et `tests/e2e/schemas*.spec.ts`. *(Orchestrateur, moment A, D-274.)*

**Limites à écrire** : une version rangée avant cette relance qui ne respecte pas les nouvelles bornes (seulement un fichier écrit à
la main : le produit n'en range pas) est refusée là où le stage `stored` s'applique ; écrire que le refus vaut au rangement, à la lecture de toute version (donc d'une version reçue ou relevée), aux exports, à l'impression et à chaque geste de l'éditeur ; c'est voulu (fichier hostile) ; aucune règle « rangement seulement ». **Rapport final** : UC, fichiers, relevé du point 0, commandes et sorties
réelles, mutations, limites, demandes. Pousser la branche. *(Orchestrateur, moment A, D-274.)*

## Journal de TB-7, relance 2 (session, 2026-12-01)

### 2026-12-01 — TB-7, relance 2 : points 0 à 4 (session, niveau 3)

Branche `claude/tableau-blanc-7`, repartie de `origin/claude/orch-sauvegarde` (tête `73e3b00a1`). Marques : **[V]** vérifié,
**[H]** hypothèse, **[P]** proposition, **[O]** ouvert. *(Session TB-7, relance 2.)*

**UC.** UC-27 et UC-16 : **servis, non clos**. Vérifié sur le produit construit de la branche (Linux), pas sur le produit
assemblé ni sous Windows.

**Au début.** [V] `node scripts/controle/check-overlaps.mjs --statique --chantier TABLEAU-BLANC` : « Verdict : aucun
chevauchement trouvé ».

**Point 0 — relevé** (`caf2e50`). [V] `node scripts/build.mjs` (« Build terminé : dist/ (78 paquets regroupés…) »), puis
`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/tableau-blanc-7-images.spec.ts --trace off` : « 1 passed
(24.7s) ». Lignes réelles de la sortie (`[TB-7 mesure]`) :

| Image | Relevé |
| --- | --- |
| PNG collé (64 × 48, deux bandes opaques, collé avec `tEXt`, `eXIf`, `tIME`), **rangé** | `IHDR`, octets 24 à 28 : profondeur **8**, type de couleur **6**, compression **0**, filtre **0**, entrelacement **0** ; `PLTE` 0, `tRNS` 0, `IDAT` 2 ; morceaux `IHDR, IDAT, IDAT, IEND` ; 237 octets |
| PNG à points transparents (64 × 48 : bande rouge opaque, bande bleue à demi transparente, reste vide), collé, **rangé** | profondeur **8**, type **6**, compression **0**, filtre **0**, entrelacement **0** ; `PLTE` 0, `tRNS` 0, `IDAT` 2 ; `IHDR, IDAT, IDAT, IEND` ; 256 octets (les mêmes faits que sa source, encodée par la fenêtre avant le collage) |
| JPEG collé (80 × 60, collé avec `APP1` Exif et `COM`), **rangé** | trame **`FFC0`**, précision **8**, **3** composantes (longueur 17) ; **1** `SOS`, de longueur **12**, **3** composantes ; fin `FFD9`, rien après ; segments `FFE0, FFDB, FFDB, FFC0, FFC4, FFC4, FFC4, FFC4, FFDA` ; 394 octets |
| Encodeur de la fenêtre seul (`canvas.toBlob`, l'appel de l'entrée des images), gris uni opaque, PNG | profondeur 8, type **6**, 0, 0, 0 ; `PLTE` 0, `tRNS` 0, `IDAT` 2 ; 227 octets |
| Encodeur de la fenêtre seul, gris uni, JPEG (non passé par l'entrée : le profil `FFE2` y est encore) | trame `FFC0`, précision 8, **3** composantes ; 1 `SOS` de longueur 12, 3 composantes ; 773 octets |

- [V] Le relevé ne montre **ni type 2, ni type 3, ni `PLTE`, ni `tRNS`** ; un contenu gris ne change ni le type de couleur
  du PNG ni le nombre de composantes du JPEG.
- [V] Moyen : lignes de journal de l'essai e2e ; les octets rangés sont lus dans le fichier de la version. Aucune variable
  d'environnement lue par le produit. Les octets des trois images rangées sont écrits dans la sortie (« [TB-7 octets rangés] »)
  et recopiés tels quels dans `tests/fixtures/tableau-blanc/images-rangees.ts`.
- **Écart dit** : la consigne limitait l'e2e au relevé et au collage transparent. J'y ai ajouté deux lignes de relevé de
  l'encodeur seul (gris uni, PNG et JPEG), sans collage ni attente nouvelle, pour savoir si un contenu gris change la forme
  écrite. L'attente de la liste des schémas (l. 234 d'origine) compte le second tableau blanc créé pour le collage transparent.

**Point 1 — PNG rangé** (`cb1147a`). [V] Au stage `stored` seulement, dans `pngVerdict` (aide `pngStoredHeaderProblem`) :
profondeur 8 ; types de couleur 6 et 2 ; compression 0 ; filtre 0 ; entrelacement 0. `PLTE` **et** `tRNS` retirés des morceaux
admis (le relevé ne montre ni type 3, ni `PLTE`, ni `tRNS`) : phrase existante « morceau « PLTE » non admis au rangement. » ;
m5 est sans objet, la phrase « PLTE vide » n'est pas écrite. Le code de la relance 1 qui bornait la taille, le nombre et la
place de `PLTE` et de `tRNS` n'a plus d'objet et est retiré ; le second `IHDR` reste refusé, par la même phrase. À l'entrée
rien ne change. Phrases de la consigne, mot pour mot.

**Point 2 — JPEG rangé** (`8f177d5`). [V] Au stage `stored` seulement, dans `jpegVerdict` : trame `FFC0` et précision 8,
sinon « trame JPEG non admise au rangement (ligne de base de 8 bits seulement). » (le JPEG progressif garde sa phrase
d'avant) ; 3 composantes, sinon « nombre de composantes de la trame JPEG non admis au rangement (N). » ; chaque `SOS` de n
composantes, n de 1 à 3, et de longueur exactement 6 + 2 × n, sinon « segment SOS d’une longueur inattendue, non admis au
rangement. ».

**Point 3 — m4** (`257dafe`). [V] Essai dans `tableau-blanc-7-modele` : côté annoncé `5000.5` → « Schéma refusé : Image :
dimensions de l’en-tête attendues (nombres entiers). », **un seul** défaut pour `images.0.width` dans `details.issues`, aucun
« 4 096 points de côté au plus ». Aucun changement de `whiteboard-model.ts`.

**Point 4 — guide.** [V] Aucune borne vue par la personne ne change (une image collée ou déposée est redessinée par la
fenêtre, qui écrit la forme admise) : **rien n'est écrit** dans le guide, aucun commit.

**Essai d'intégration** (`60e7828`, `tests/integration/tableau-blanc-7-en-tetes-ranges.test.ts`). [V] Le service range et
relit les trois images réelles du relevé ; il refuse sept fichiers écrits à la main à `documents.createDiagram` et à
`documents.saveDiagramVersion` (« Paramètres invalides. », phrase entière du noyau au champ `content.images.0.data`), sans
rien écrire (comptes des tables inchangés). [V] Le lecteur du noyau (`parseDiagramBytes`, employé par `diagram-store.ts` pour
toute version lue) refuse les mêmes octets. [V] Un fichier de version réécrit sur le disque est arrêté avant le noyau :
« Le fichier de la version 1 a été altéré sur le disque : il ne correspond plus à son empreinte. », et l'empreinte d'une
version ne se réécrit pas (« IMMUTABLE: version de document »).

**Rouge d'abord** (sorties réelles, avant le code).
- Points 1 et 2, essais écrits ensemble : « Tests 11 failed | 2 passed (13) » ; les deux verts sont les images réelles du
  relevé et la forme des fabriques, qui ne devaient pas être refusées. Toutes les images hostiles étaient **admises**
  (« expected { ok: true, mime: 'image/png', … } to deeply equal { ok: false, … } »). Puis les essais du JPEG, mis dans leur
  fichier pour le commit du point 2 : « Tests 5 failed (5) » avant le code.
- Point 3 : l'essai décrit un comportement en place (vert dès l'écriture) ; sa preuve est la mutation M22.

**Fichiers.**
- Code : `src/core/diagrams/whiteboard-image.ts` (seul fichier de code touché).
- Essais nouveaux : `tests/unit/tableau-blanc-7-en-tetes-ranges.test.ts`, `tests/unit/tableau-blanc-7-trame-balayages.test.ts`,
  `tests/integration/tableau-blanc-7-en-tetes-ranges.test.ts`, `tests/fixtures/tableau-blanc/images-rangees.ts`.
- Essais modifiés : `tests/e2e/tableau-blanc-7-images.spec.ts`, `tests/fixtures/tableau-blanc/images.ts`,
  `tests/unit/tableau-blanc-7-image-octets.test.ts`, `tests/unit/tableau-blanc-7-morceaux-fabriques.test.ts`,
  `tests/unit/tableau-blanc-7-modele.test.ts`, `tests/unit-web/tableau-blanc-7-entree.test.ts`. Cette fiche.
- Jamais touchés : `whiteboard-model.ts`, `png.ts`, `png-export.ts`, `diagram-export.ts`, `DiagramEditor.tsx`,
  `ExportActions.tsx`, le guide, tout contrat, le registre, `.github/`. Aucune bibliothèque nouvelle.

**Attentes changées, admises d'avance** (ancienne → nouvelle).
- Fixture `png()` / `pngImage` : `pngImage` écrivait un gris (type 0), elle écrit un RVBA (type 6, le type relevé) ; le poids
  des images d'essai change (aucune attente ne portait sur ce poids). `png()` reçoit une option `ihdr` (en-tête qui ment) ;
  `jpeg()` reçoit `components`, `precision`, `sos` ; aide `sosHeader`.
- `unit-web/tableau-blanc-7-entree` : faux moteur (l. 47) et attente de la l. 112, `png(…, { gray: true })` →
  `png(…, { fill: 0x40 })` (type 6, teinte autre que la source) ; l. 291, `gray` retiré.
- `image-octets` l. 96 : « `PLTE` et `tRNS` admis au rangement » (`ok` vrai) → admis à l'entrée, refusés au rangement
  (« morceau « PLTE » non admis au rangement. », « morceau « tRNS » non admis au rangement. ») ; l. 191 et 271 : `gray` retiré.
- `morceaux-fabriques` : `tRNS` de 256 octets et `PLTE` de 768 octets admis → refusés ; « morceau « tRNS » de plus de 256
  octets, non admis au rangement. », « morceau « PLTE » non admis au rangement (768 octets au plus, par groupes de 3). »,
  « plus d’un morceau « tRNS » (ou « PLTE »), non admis au rangement. » → « morceau « tRNS » (ou « PLTE ») non admis au
  rangement. » ; dernier cas du modèle (palette de 768 et transparence de 256 admises) → refus.

**Attentes changées hors de la liste admise d'avance** (conséquences directes des points 1 et 2 ; voir R2-D4).
- `morceaux-fabriques`, « `tRNS` ou `PLTE` après les données d’image » : « morceau « tRNS » (ou « PLTE ») après les données
  d’image, non admis au rangement. » → « morceau « tRNS » (ou « PLTE ») non admis au rangement. ».
- `image-octets` l. 113 : `stored(jpeg(40, 30, { sof: 0xc1 })).ok` vrai → refus « trame JPEG non admise au rangement (ligne de
  base de 8 bits seulement). » (admis à l'entrée).
- `image-octets` l. 140 et 141 (lignes de la tête du lancement) : **entrée** de l'essai changée, attente gardée. Les deux trames écrites à la main avaient 1
  composante ; elles en ont 3, pour que le refus attendu (« JPEG sans données d’image », « JPEG à plusieurs trames ») reste
  celui que l'essai vise, aux deux contrôles.

**Commandes et sorties réelles** (un seul vitest à la fois).
- `npx vitest run tableau-blanc- schemas- print-html` (unité, `unit-web`, intégration) : « Test Files 61 passed (61) · Tests
  933 passed (933) ».
- `npm run typecheck` : code 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. ».
- À la fin : `node scripts/controle/check-overlaps.mjs --statique --chantier TABLEAU-BLANC` : « Verdict : aucun chevauchement
  trouvé ».
- `node scripts/build.mjs` : code 0, « Build terminé : dist/ (78 paquets regroupés…) ». Puis `PROJECT_OS_REQUIRE_ACCESS=1 node
  scripts/run-e2e.mjs tests/e2e/tableau-blanc-*.spec.ts tests/e2e/schemas*.spec.ts --trace off` (8 fichiers) : code 0,
  « 12 passed (1.6m) ». Le relevé rejoué après le code est le même que celui du point 0.

**Mutations** (une à la fois sur `whiteboard-image.ts`, `npx vitest run tests/unit/tableau-blanc-7`, fichier remis, `cmp`
identique, arbre propre) — **toutes tuées**. Sorties réelles :
- **M14** profondeur non contrôlée : « Tests 2 failed | 91 passed (93) » (`-en-tetes-ranges`).
- **M15** type de couleur non contrôlé : « 2 failed | 91 passed » ; en plus, type 3 admis : « 1 failed | 92 passed ».
- **M16** entrelacement non contrôlé : « 2 failed | 91 passed ».
- **M17** `PLTE` admis : « Test Files 3 failed | 6 passed (9) · Tests 7 failed | 86 passed (93) » ; `tRNS` admis : « 6 failed |
  87 passed » (`-en-tetes-ranges`, `-image-octets`, `-morceaux-fabriques`).
- **M20** compression et filtre non contrôlés : « 1 failed | 92 passed » ; compression seule, filtre seul : « 1 failed | 92
  passed » chacune.
- **M18** longueur de `SOS` non contrôlée : « 2 failed | 91 passed » (`-trame-balayages`).
- **M21** n du `SOS` non borné : « 1 failed | 92 passed » ; n = 0 seul admis : « 1 failed » ; n > composantes seul admis :
  « 1 failed ».
- **M23** précision JPEG non contrôlée : « 1 failed | 92 passed » ; en plus, trame `FFC1` admise : « Test Files 2 failed ·
  Tests 3 failed | 90 passed ».
- **M19** composantes de trame non contrôlées : « 2 failed | 91 passed ».
- **M22** (`whiteboard-model.ts`, `abort` retiré, `npx vitest run tests/unit/tableau-blanc-7-modele.test.ts`) : « Tests 1
  failed | 20 passed (21) », tuée par le compte des défauts ; fichier remis.
- Relance 1, rejouée : second `IHDR` admis : « 2 failed | 91 passed » (`-morceaux-fabriques`). M13a et M13b (bornes de taille
  de `tRNS` et de `PLTE`) n'ont plus d'objet : ces morceaux ne sont plus admis.

**Limites.**
- **Où le refus s'applique.** Une version rangée avant cette relance qui ne respecte pas les nouvelles bornes (seulement un
  fichier écrit à la main : le produit n'en range pas) est refusée partout où le stage `stored` s'applique : au rangement, à
  la lecture de toute version (donc d'une version reçue ou relevée), aux exports, à l'impression et à chaque geste de
  l'éditeur. C'est voulu (fichier hostile) ; il n'y a aucune règle « rangement seulement ».
- [O] La lecture d'une version **reçue d'un autre poste** qui porterait un tel fichier n'est pas jouée de bout en bout ici :
  seul le lecteur du noyau qu'elle emploie est éprouvé.
- Octets libres qui restent : les données compressées (`IDAT`, données après `SOS`), par nature ; le nombre de `IDAT` (le
  relevé en montre 2) et de `SOS` n'est pas borné ; 7 octets du JFIF (version, unité, densités) ; quelques octets des tables
  (`DQT`, `DHT`) ; les descripteurs de composantes de la trame (9 octets) et d'un `SOS` (2 × n + 3 octets) ne sont pas lus.
- [H] Types de couleur : le relevé ne montre que le type 6. Le type 2 est admis parce que la consigne le donne comme plafond
  et qu'il n'ouvre aucune place (ni palette, ni morceau en plus, 3 octets par point au lieu de 4). Voir R2-D1.
- Mesure faite sous **Linux seulement**, sur une version d'Electron, pour des images de 64 × 48 et 80 × 60 points. [H] Une
  grande image, ou un autre système, écrit la même forme ; non vérifié. Si la fenêtre écrivait un jour une autre forme, le
  collage serait refusé par le contrôle de sortie de l'entrée des images (la personne le verrait, rien ne serait rangé).
- Suite entière `npx vitest run` non rejouée (hors du rejeu demandé). e2e joués une fois. Aucune exécution GitHub.

**Demandes au coordinateur** (choix à confirmer par la coordination).
- **TB-7-R2-D1 — type de couleur 2.** La consigne dit « n'admettre que ce que le relevé montre, au plus : types 2 et 6 » ;
  le relevé ne montre que 6. J'ai admis **2 et 6**. [P] Au plus strict : 6 seul (une ligne, un essai à retourner). Je n'ai
  pas tranché au plus strict parce que la mesure ne vaut que pour Linux, et qu'un refus à tort casserait le collage.
- **TB-7-R2-D2 — phrase du n d'un `SOS` hors bornes** (n = 0, n > composantes) : la consigne ne donne que « segment SOS d’une
  longueur inattendue, non admis au rangement. » ; je l'emploie aussi pour ce cas (aucune phrase inventée). À confirmer.
- **TB-7-R2-D3 — ordre des refus** (non donné) : pour un PNG, en-tête d'abord (profondeur, type, compression ou filtre,
  entrelacement), puis morceaux ; tout octet d'entrelacement non nul dit « PNG entrelacé ». Pour un JPEG, dimensions d'abord
  (phrase d'avant), puis trame, puis composantes. Pour un `SOS` de trame à 3 composantes, n = 1 et n = 2 sont admis (la
  consigne dit « n de 1 au nombre de composantes ») alors que le relevé ne montre que n = 3. À confirmer.
- **TB-7-R2-D4 — attentes changées hors liste** : les trois lignes dites plus haut (`morceaux-fabriques` « après les
  données », `image-octets` l. 113, l. 140 et 141), l'attente de l'e2e l. 234 et les deux lignes de relevé de l'encodeur seul.
  À confirmer.
- **TB-7-R2-D5 — phrases de la relance 1 qui disparaissent** (R1-D2) : tailles, nombre et place de `PLTE` et de `tRNS`. À
  confirmer.

**Questions au propriétaire** : aucune.

### 2026-12-01 — TB-7, relance 2 : moment C et intégration (coordination)

- **Relecture indépendante du moment C** (niveau 3, Fable 5.2, `73e3b00a1..5008fa79b`) : « **conforme avec réserves** », aucun
  bloquant. Les trois images du relevé (PNG opaque, PNG transparent, JPEG), décodées à part, passent toutes les nouvelles bornes ;
  l'entrée n'a qu'un chemin (canevas puis `toBlob`) : la forme de la source ne peut pas atteindre le rangement ; bornes au stage
  `stored` seulement ; mutations M14 à M23 tuées à la lecture des essais ; périmètre conforme (seul code : `whiteboard-image.ts`).
  Mineurs : deux entrées d'essai changées sans nécessité (`gray` retiré, dit au journal) ; phrase « segment SOS d'une longueur
  inattendue » inexacte quand seul n est hors bornes (fichier écrit à la main seulement) ; mutations jouées sur les essais
  d'unité seulement. *(Orchestrateur, moment C, D-274.)*
- **Demandes, au plus prudent, réversibles** : **R2-D1 accordée** (types de couleur 2 **et** 6 gardés : le type 2 n'ouvre aucune
  place, et le refuser risquerait de refuser un collage si une fenêtre écrit du RVB) ; **R2-D2, R2-D3, R2-D4 (avec le mineur m1),
  R2-D5 accordées**. *(Orchestrateur, D-274.)*
- **Limites gardées** : relevé fait sous Linux, une version d'Electron, petites images ; à rejouer sous Windows avec une grande
  image avant de clore UC-27 et UC-16. Non mesuré de bout en bout : coller une source en gris, à palette, de 16 bits, un JPEG CMJN
  (le raisonnement sur le canevas le couvre). Octets libres inhérents restants : nombre d'`IDAT` et de `SOS`, 7 octets du JFIF,
  tables, descripteurs de composantes. *(Orchestrateur, D-274.)*
