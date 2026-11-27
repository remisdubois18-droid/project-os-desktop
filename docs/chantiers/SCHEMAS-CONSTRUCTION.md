# SCHEMAS — Schémas au choix — carte d'idées (libre ou reliée aux tâches), procédure (tableau blanc maison : chantier TABLEAU-BLANC)

- **Branche** : `claude/schemas`
- **UC** : UC-16, UC-21 (demande D7 de l'étude : aucun UC ne décrit les schémas ; vérifié le 2026-11-19 dans `docs/USE_CASES.md` :
  aucun des mots « schéma », « carte d'idées », « carte mentale », « tableau blanc » ; « diagrammes » n'y figure qu'au sujet des
  formats Visio d'UC-23, R-20. **Rattachement décidé par la coordination (D-258) : UC-16 et UC-21**)
- **État** : actif — session lancée le 2026-11-19 (moment A, D-258) ; étapes T0 à T4 intégrées par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relues ; reste : chantier TABLEAU-BLANC (hors mission de la fiche, à lancer) et passage de l'onglet « Schémas » à ONGLETS-PLUS (étape 2)
- **Niveau du modèle** : niveau 3, Fable 5.2 (fichiers hostiles, SVG injecté dans l'impression : sécurité, cas d ; décision de
  la coordination à la relecture du moment A)
- **Mission** : construire les schémas, d'après l'étude `docs/conception/SCHEMAS_2026-11-18.md` (BAO-23, intégrée à D-257).
  Réponses du propriétaire, mot pour mot :
  - « si possible les 3 laisser le choix a l'utilisateur » (D-255) ;
  - tableau blanc : « Non il faut créer son propre tableau blanc du coup tu reprends ce qui fonctionne et on améliore »
    (2026-11-19) ;
  - carte d'idées : « React Flow (Recommandé) » ;
  - procédure : « Schéma simple (Recommandé) » ;
  - carte reliée aux tâches : « il faut les deux ou alors j'ai pas compris la question » (2026-11-19, D-258).

  Lecture de la coordination pour la carte reliée (le propriétaire peut la corriger) : une branche peut rester **libre** ou
  **désigner une tâche existante** dès la première tranche. « Créer une tâche depuis une branche » est un **ajout de la
  coordination** (le propriétaire a écrit « ou alors j'ai pas compris ») : il vient en dernier (T2b) et doit pouvoir être
  retiré sans reprise du reste. La hiérarchie de sous-tâches viendra avec BAO-2.

  Le chantier livre cinq tranches, **dans cet ordre**, une étape après l'autre, chacune vérifiée et poussée seule :
  - **T0 contrats** : document de type « schéma » ; méthode d'enregistrement bornée, validée par schéma, versionnée ; figure
    imprimable (modèle validé, dessiné en SVG par le noyau) ; droits dans un bloc commenté, sans groupe nouveau.
  - **T1 modèle et écrivains purs** dans le noyau : modèle de graphe propre au produit ; SVG ; plan textuel ; conversion vers
    l'écrivain `.vsdx` existant.
  - **T2 carte d'idées** (avec export SVG) : React Flow + dagre, clavier, plan, thèmes clair et sombre, rangement en
    document, nouvelle version. **T2a** : branches libres ou reliées à une tâche existante (lien de lecture qui suit le
    renommage, lecture facultative par `callIfAllowed`). **T2b, en dernier, retirable** : création d'une tâche depuis une
    branche.
  - **T3 procédure simple** : étape, décision, début, fin, couloirs par acteur ; export SVG et `.vsdx`.
  - **T4 export PNG et impression PDF** avec la figure.

  Mention « React Flow » à l'écran : gardée (proposition prudente ; question au propriétaire). **Hors mission** : tableau blanc
  maison → chantier **TABLEAU-BLANC**, lancé après l'intégration de SCHEMAS (le contrat de rangement doit être stable) ; BPMN
  (T7 de l'étude) ; hiérarchie de sous-tâches (BAO-2) ; modification de l'écrivain `.vsdx` ; ouverture de la politique de
  contenu.

## Résultats attendus

Chaque résultat porte l'essai qui le prouve. Noms des essais : `schemas-<tranche>-<sujet>`.

- **T0 — contrat des documents.** Méthodes nouvelles, additives, dans `documents.ts` (noms proposés, à confirmer en T0 et à
  écrire au journal § 8 de `docs/CONTRACTS.md`) : créer un schéma (nouveau document, version 1), enregistrer une version,
  lire la version d'un schéma, exporter (SVG, `.vsdx`, PDF, PNG). Le contenu est un objet `zod` strict, versionné
  (`schemaVersion: 1`), borné, validé **au service** à l'écriture **et** à la lecture. L'enregistrement d'une version **exige
  `baseVersion`** et est refusé si une version plus récente existe. Essais : `tests/integration/schemas-t0-*` — création,
  nouvelle version, relecture, refus nommés en français (champ inconnu, borne dépassée, version de format inconnue, octets
  au-delà de la borne avant toute analyse, `baseVersion` dépassée), aucun document ni version créé après un refus ; projet
  non modifiable refusé ; appel sans droit refusé (`PROJECT_OS_REQUIRE_ACCESS=1`) ; libellés du Journal « Schéma créé » et
  « Version N du schéma enregistrée ».
- **T0 — figure imprimable.** `PrintDocument.figures?` reçoit des **modèles de schéma validés** (`DiagramModel`), **jamais du
  SVG** : `printHtml` revalide le modèle et appelle lui-même l'écrivain SVG du noyau. Un document sans figure sort **à l'octet
  près** comme avant. `PRINT_CSP` ne change pas. Essais : `tests/unit/schemas-t0-print-*` (égalité à l'octet sans figure ;
  borne d'octets comptée avec la figure ; modèle non valide refusé ; un libellé portant `"`, `'`, `<`, `]]>` ne sort jamais
  d'un attribut ni d'un texte) ; mutations tuées.
- **T0 — droits.** Entrées des méthodes nouvelles dans un bloc commenté « SCHEMAS » de `catalog.ts`, groupe `documents`
  existant. Essai : la création exige le droit de créer un objet du type choisi (règle `newItem`, comme `documents.importFile`) ;
  la version, l'écriture sur le document visé ; les exports, la lecture du document.
- **T1 — modèle et écrivains purs** (`src/core/diagrams/**`). Modèle : carte (`mindmap`) et procédure (`procedure`), nœuds,
  liens, positions, couloirs, lien facultatif `itemId`. Écrivain SVG (textes par `escapeXml`), plan textuel (liste imbriquée
  pour la carte, étapes numérotées avec « si… alors… » pour la procédure), conversion vers `VsdxGraph` pour `vsdxParts`
  inchangé. Essais : `tests/unit/schemas-t1-*` — bornes, `<script>` et `]]>` dans un libellé (rendus en texte), arbre profond,
  cycle, identifiants en double, lien vers un nœud absent ; SVG sans `<script>`, `foreignObject`, `href`, `xlink:href`, ni
  ressource externe ; au moins trois mutations tuées.
- **T2a — carte d'idées.** Onglet « Schémas » du projet ; React Flow 12.12.1 et dagre 3.1.3 épinglés. Créer, renommer, relier,
  déplacer, supprimer un nœud **au clavier seul** ; plan lisible au lecteur d'écran ; thème clair et sombre ; enregistrer fait
  une version ; rouvrir rend le même schéma ; export SVG. Branche **libre** ou **reliée** : elle désigne une tâche existante et
  son libellé de tâche suit le renommage. Essais : e2e `tests/e2e/schemas-t2-*` (parcours complet, clavier seul, tâche
  renommée → libellé suivi, compte sans droit de lecture de la tâche → aucun refus inscrit au Journal, une seule décision de
  droit par projet et aucune lecture par nœud, collage d'image ou de HTML refusé, zéro requête hors du poste, aucune violation
  de la politique de contenu dans la console) ; `tests/unit-web/schemas-t2-*`.
- **T2b — créer une tâche depuis une branche** (ajout de la coordination, en dernier, dans des fichiers à part pour être
  retiré sans reprise). Essais : e2e (tâche créée, branche reliée ; échec de la seconde opération dit à la personne) ;
  unitaire de la suite d'opérations.
- **T3 — procédure simple.** Formes « début », « étape », « décision », « fin » ; couloirs par acteur ; disposition dagre de
  gauche à droite. Export SVG relu et validé ; export `.vsdx` ouvert par le lecteur d'essai existant. Essais : e2e d'une
  procédure de 10 étapes ; intégration de l'export.
- **T4 — PNG et PDF.** PNG dessiné dans la fenêtre depuis le SVG du noyau (aucune fenêtre cachée nouvelle), contrôlé par le
  service (signature PNG, taille) avant écriture ; PDF par le port d'impression existant, figure présente. Essais : PNG décodé
  (dimensions, signature) ; PDF produit, figure présente, aucun réseau.
- **Dans toutes les tranches** : `npm run typecheck`, `npm run lint:boundaries`, `npm run licenses` et les essais touchés
  passent ; `node scripts/build.mjs` passe (contrôle après regroupement) ; guide mis à jour ; journal de la fiche tenu.

## Fichiers attribués (seuls modifiables)

- `src/core/diagrams/**`
- `src/backend/modules/documents/diagram-*.ts` (fichiers **nouveaux** dans la zone `documents` de SD ; précédent CH-125 de
  FMT-PPTX2)
- `src/renderer/features/diagrams/**`
- `src/renderer/components/diagram/**`
- `tests/unit/schemas-*.test.ts`
- `tests/unit-web/schemas-*.test.ts`
- `tests/unit-web/schemas-*.test.tsx`
- `tests/integration/schemas-*.test.ts`
- `tests/e2e/schemas-*.spec.ts`
- `tests/fixtures/schemas/**`
- `docs/chantiers/SCHEMAS-CONSTRUCTION.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/core/access/catalog.ts` : un bloc commenté « SCHEMAS — début du bloc du chantier » … « SCHEMAS — fin du bloc du
  chantier » (forme du bloc RES-PERS, l. 1059-1084), placé **juste après `documents.divergences` (l. 427)**, avec les entrées
  des méthodes nouvelles seulement, groupe `documents` existant. Aucun groupe nouveau dans `ACCESS_GROUPS` (l. 68), aucune entrée existante modifiée.
- `docs/CONTRACTS.md` : une ligne au journal § 8 (tableau, l. 164 et suivantes) par changement de contrat (`documents.ts`,
  `print-html.ts`).
- `docs/DEPENDENCIES.md` : une ligne par paquet au tableau « Autres composants » (après la ligne de SVAR, l. 124) et un
  paragraphe de revue par paquet (version exacte, licence lue dans le paquet installé, empreinte SHA-256, licences de la
  fermeture, requêtes réseau, polices). Aucune ligne existante modifiée.
- `src/renderer/styles.css` : jetons `--diagram-…` ajoutés **dans les deux blocs** (clair `:root` et sombre), rien d'autre.
- `docs/guide/04-projets-vues.md` : une section nouvelle « Les schémas » (carte d'idées, procédure, raccourcis clavier,
  exports, limites du `.vsdx`), placée juste avant « ## Rappels et notifications » (l. 1142).
- `tests/integration/f3b-garde-inventaire.test.ts` : un bloc commenté « SCHEMAS (ajout seul) » avec
  `BY_SERVICE.documents!.push(<méthodes d'écriture nouvelles>)` (forme de l. 89), placé **après** les blocs SONDAGES puis
  GANTT-LIENS. Aucune ligne existante modifiée.

## Passages bornés

- `src/core/contracts/api/documents.ts` (zone COORD ; derniers titulaires FORMATS et PLAN-PDF, clos) → **ajout seul** : les
  entrées des méthodes nouvelles dans `documentsParams` (après `documents.exportTimelinePdf`, l. 802-827) et dans
  `DocumentsResults` (après l. 1122), avec leurs commentaires. Le contenu d'un schéma est le schéma `zod` exporté par
  `src/core/diagrams/**` (le contrat l'importe ; il ne le recopie pas). Aucune ligne existante modifiée. SCHEMAS est le **seul
  titulaire** de ces ajouts pendant la vague D-258.
- `src/core/documents/print-html.ts` (zone COORD ; `UC23.export-pdf`, FORMATS clos) → **ajout seul** : un champ facultatif
  `figures?` dans `PrintDocument` (l. 24-31) qui reçoit des **modèles de schéma validés** (`DiagramModel`), **jamais du SVG** ;
  `printHtml` revalide chaque modèle et appelle lui-même l'écrivain SVG du noyau, après la boucle des tables (l. 97-114), et
  compte le résultat dans la borne d'octets (`push`). Une marque de type disparaît à l'exécution : elle ne protège rien.
  `PRINT_CSP` (l. 41), `STYLE` et le rendu des tables ne changent pas. SCHEMAS est le **seul titulaire** de ce
  contrat pendant la vague.
- `src/backend/modules/documents/service.ts` (zone SD, actif, en pause) → **ajout seul** : deux méthodes publiques à côté
  d'`importFile` (l. 3186-3225) et d'`importVersion` (l. 3603-3640), qui enregistrent des **octets en mémoire** comme version.
  - **Création** : même enchaînement qu'`importFile` : `inOneInstant`, `projects.get`, **`projects.assertWritable`** (l. 3207),
    `methodOf`, `documentType`, `createDocumentItem`, `planFileVersion`, `declareCreation`, `writeVersion`, `record`.
  - **Version** : même enchaînement qu'`importVersion` : `prepareReleve(…, 'refuse')`, `docContext`, `assertDocWritable`,
    contrôle d'extension, `nextVersion`, `planFileVersion`, `declareVersions`, `writeVersion`, `record`. **`baseVersion`
    exigée** : refus si une version plus récente existe.
  - Source de version `'imported'`. Libellés du Journal propres : « Schéma créé », « Version N du schéma enregistrée » ;
    jamais `basename(sourcePath)` (il n'y a pas de chemin).
  Aucune ligne existante modifiée. Elles se journalisent sous `documents.recordCreation` / `documents.recordVersion` comme un
  import.
- `src/backend/modules/documents/index.ts` (zone SD) → les lignes d'inscription des gestionnaires nouveaux dans la table des
  gestionnaires (près de l. 187-188), leur import, et les méthodes de lecture et d'export ajoutées à `uncapturedMethods`
  (l. 429-455). Rien d'autre.
- `src/backend/modules/sync/recovery-fields.ts` (zone SD) → une entrée par méthode d'écriture nouvelle, près de
  `documents.importFile` (l. 173-174), sur le même modèle (`create(...)`). Rien d'autre dans `sync/**`.
- `src/renderer/features/documents/DocumentView.tsx` (zone SD), **facultatif** → un bouton « Ouvrir dans Schémas »
  (`ctx.showTab(...)`) à côté de « Fiche et statut » (l. 260-262), montré seulement pour un fichier de schéma. Rien d'autre.
- `src/renderer/features/registry.ts` (zone COORD) → un import et `diagramsFeature,` **juste après `documentsFeature,`**
  (l. 32).
- `package.json` (zone COORD) → des lignes nouvelles dans `devDependencies`, version exacte sans `^` ni `~` :
  `"@xyflow/react": "12.12.1"` et `"@dagrejs/dagre": "3.1.3"`. Rien dans `dependencies` (D-226, essai `paquet-sans-dependance-execution`).
- `package-lock.json` (zone COORD) → seulement ce que `npm install --save-dev --save-exact <paquet>@<version>` écrit.
- **Commit de paquets isolé** : `package.json` + verrou + `SHIPPED` + `SCOPED_EXTERNAL` + `docs/DEPENDENCIES.md` dans un seul
  commit, sans autre fichier. À l'intégration, EDITEUR passe d'abord, puis la coordination régénère le verrou fusionné.
- `scripts/licences-lib.mjs` (zone COORD) → ajouter les paquets retenus à la fin du tableau `SHIPPED` (l. 13), rien d'autre.
  Garde `tests/unit/licences-lib.test.ts` l. 100-104 : toute portée de `SCOPED_EXTERNAL` doit y figurer.
- `scripts/dependency-scopes.mjs` (zone COORD) → une entrée par paquet dans `SCOPED_EXTERNAL`, avant le `];` de l. 32, plus une
  ligne dans le commentaire d'en-tête (l. 11-22). Portée : `@xyflow/react` (et sa feuille `@xyflow/react/dist/style.css`
  si elle est importée) et `@dagrejs/dagre` dans `renderer/components/diagram/` seulement. Aucune entrée dans
  `LAYER_EXTERNAL`.
- `src/renderer/components/icons.tsx` (zone COORD), seulement si une icône manque → des lignes d'export nommées nouvelles.
- Chevauchement à inscrire par la coordination (ligne CH-131 du registre) : fichiers nouveaux `documents/diagram-*.ts` en
  zone SD, et passages sur `service.ts`, `documents/index.ts`, `recovery-fields.ts`, `features/registry.ts`,
  `scripts/licences-lib.mjs`, `scripts/dependency-scopes.mjs`. La coordination met le registre à jour.

## Règles de la session (communes aux chantiers de D-258)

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

## Précisions du moment A pour SCHEMAS

**Base à lire en entier (ne pas refaire l'étude).** `docs/conception/SCHEMAS_2026-11-18.md` : licences § 3, versions § 4,
sécurité § 5 (politique de contenu, contrôle après regroupement, fichiers ouverts), rangement § 6 (voie A, format § 6.2, carte
reliée § 6.3, réplication § 6.4), export § 7, accessibilité § 8, tranches § 10, demandes D1 à D7 § 12. Fiche
`docs/chantiers/BAO-23-SCHEMAS.md`. Ce qui change depuis l'étude : Excalidraw, tldraw, Mind Elixir et bpmn-js sont **hors**
(réponses du propriétaire ; le tableau blanc maison part au chantier TABLEAU-BLANC) ; D1 (ouverture de la politique de contenu) tombe ; D3 et D5 sont tenues par ce chantier
(passages ci-dessus) ; D4 est sans objet pour la vague (EDITEUR range son texte dans un champ de carte, pas en document) ;
D6 reste ouverte (voir « `.vsdx` » plus bas).

**Paquets (avant tout code d'écran).**
- `@xyflow/react` **12.12.1** (pas la 13 : § 4 de l'étude) et `@dagrejs/dagre` **3.1.3**. **Déjà lus par la relecture du
  moment A** (MIT, `npm pack`) : `@xyflow/react` 12.12.1, `@xyflow/system` 0.0.84, `@dagrejs/dagre` 3.1.3, `graphlib` 4.0.6,
  `zustand` 4.5.7, `classcat` 5.0.5 ; aucun `eval`, `new Function`, WebAssembly, `fetch`, `XMLHttpRequest` ni `Worker` ;
  `style.css` sans `url()` ; la mention est un `<a target="_blank">` à `aria-label` anglais (`main.ts:153` refuse
  l'ouverture). **Reconfirme sur le paquet réellement installé** (texte, empreinte).
- Fermeture à décrire dans `docs/DEPENDENCIES.md` : famille d3 (ISC : `d3-drag`, `d3-selection`, `d3-zoom`,
  `d3-interpolate`, `d3-dispatch`, `d3-transition`, `d3-timer`, `d3-ease`, `d3-color`) et les `@types/*` tirés en dépendances
  d'exécution. **Licence de la famille d3 à lire à la version exacte installée.**
- Aucun paquet `tldraw`, `@tldraw/*` ni `@excalidraw/*` : écris une garde dans `tests/unit/schemas-*` (verrou et sources), sur
  le modèle de `tests/unit/bao3-garde-licence.test.ts`.
- Pour classer une licence, emploie `isPermissive` (`scripts/licences-lib.mjs`, l. 76) ; ne la réécris pas.
- Politique de contenu de la fenêtre (`src/renderer/index.html`, l. 7) **inchangée** : aucun `eval`, aucun `new Function`,
  aucun WebAssembly, aucun travailleur venu de `blob:`. Preuve : recherche dans les morceaux construits de `dist/` qui portent
  ces paquets, et e2e qui relève toute violation de politique dans la console.

**Rangement (voie A de l'étude, § 6.1).** Un schéma est un document du projet ; chaque enregistrement fait une version.
- Piège : `typeKey` d'un document est un **type de la méthode** avec l'usage `document` (`service.ts` l. 1091-1094,
  `documentType`). Le « type schéma » n'est donc pas un type de méthode : c'est la **sorte du fichier** (format du produit, une
  extension propre, proposée `.posschema`, contenu JSON). La personne choisit le type de document de la méthode à la
  création, comme dans « Ajouter un document » (`features/documents/AddDocumentDialog.tsx`). Aucun type de méthode n'est codé
  en dur ; la méthodologie Exempleville n'entre pas dans le noyau. L'onglet « Schémas » est disponible si la méthode a un type
  d'usage `document` (même règle que l'onglet Documents, `features/documents/index.tsx`).
- Enregistrement : les deux méthodes ajoutées à `service.ts` passent les octets en mémoire à `planFileVersion` (l. 3240), qui
  accepte déjà un `Buffer`. Le texte de recherche (`content_text`, migration `documents` l. 82) est le **plan textuel** du
  schéma. N'appelle pas `importFile` avec un fichier temporaire.
- Validation : le service valide le contenu par le schéma du noyau **avant toute écriture**, et la lecture le revalide. Une
  version venue d'un autre poste, ou une copie de travail modifiée hors de l'application (`documents.syncExternal`), peut
  être hostile : la lecture la refuse avec un message clair, sans planter l'écran.
- Réplication : aucune ligne dans `src/backend/modules/sync/**` ni `src/core/sync/**` hors de l'entrée de `recovery-fields.ts`.
  Le partage avec l'équipe est en pause (D-214, D-253) ; prouve seulement, par un essai à deux postes sur le modèle de
  `tests/integration/a2-methodes-deux-postes.test.ts`, qu'un schéma créé sur A se relit sur B [H de l'étude § 6.4].
- Migration : **aucune table attendue**. Si une table devient nécessaire, arrête-toi et écris une demande (migration nouvelle,
  jamais une migration figée : `tests/unit/migrations-frozen.test.ts`).

**Contrat et bornes (T0, T1).**
- Modèle versionné `schemaVersion: 1`, indépendant de React Flow (§ 6.2 de l'étude) : `{ kind: 'mindmap' | 'procedure',
  nodes, edges, lanes? }` ; nœud `{ id, label, shape?, color?, x, y, w?, h?, parent?, lane?, itemId? }`. Le format de la
  brique n'est jamais rangé. Le champ `kind` laisse la place au modèle du tableau blanc (TABLEAU-BLANC), sans le définir ici.
- **Bornes avant analyse** : taille en octets contrôlée **avant `JSON.parse`**, pour toutes les sortes. Puis `zod` strict
  partout (clé inconnue refusée), nombres finis, **x, y, l, h dans [-1e5 ; 1e5]**, identifiants par motif, **couleur dans une
  liste fermée de jetons** (jamais une chaîne libre). Bornes de nombre alignées sur `VSDX_LIMITS`
  (`src/core/formats/vsdx-writer.ts` l. 38 : 2 000 nœuds, 10 000 liens, 300 caractères par libellé) ; taille du fichier
  choisie en T0 et écrite au journal.
- Aucun HTML dans un libellé : rendu par des composants React (texte), jamais `innerHTML` ni `dangerouslySetInnerHTML`.
  **Collage et dépôt d'image ou de HTML refusés** dans l'écran.
- `itemId` seul est rangé, **jamais le titre de la tâche** : un lecteur du schéma peut ne pas avoir le droit de lire la tâche.
- **Le plan textuel ne contient ni titre de tâche ni `itemId`** : il est rangé dans `content_text` et lu par
  `documents.search` (`service.ts` l. 3983-4004).

**Carte reliée aux tâches (T2).**
- Lecture des titres : `callIfAllowed` (`src/renderer/components/permissions.ts` l. 80), comme
  `features/projects/ChecklistPanel.tsx` l. 92. **Décision de droit mise en cache par projet** ; lecture des seules tâches
  visibles (une lecture groupée, par exemple `items.list` du projet), **jamais un appel par nœud**. Jamais un appel « pour
  voir » : il inscrirait un refus au Journal en équipe (défaut trouvé à D-257). Tâche illisible, supprimée ou absente : libellé neutre (« Tâche non accessible »), sans rien dire
  de plus.
- **T2b, en dernier** — créer une tâche depuis une branche (ajout de la coordination, fichiers à part, retirable sans
  reprise) : un seul chemin de création, `items.create` (droit lu par `permissionFor`), puis une
  nouvelle version du schéma avec l'`itemId`. Deux opérations **non atomiques**, dites à la personne. Modèle exact :
  `features/projects/views/case-convert-run.ts` (T7b : `call` injecté, ne lève jamais, échecs dans `failures`). Le type de la
  tâche est choisi par la personne parmi les types de la méthode qu'elle peut créer ; aucun type codé en dur.
- Pas de hiérarchie : une branche « fille » ne crée **pas** de sous-tâche (BAO-2).

**Écrivains et exports (T1, T3, T4) — aides communes à réutiliser (règle CH-12).**
- Échappement : `escapeXml` (`src/core/documents/xml.ts` l. 175-181). Ne le réécris pas. Il n'échappe **pas** `'` : tout
  attribut SVG s'écrit **entre guillemets doubles**, toujours ; un essai le garde.
- `.vsdx` : conversion du modèle vers `VsdxGraph`, puis `vsdxParts` **inchangé** (`vsdx-writer.ts` l. 104) ; écriture par
  `writeEntries` comme `backend/modules/documents/vsdx.ts`. L'écrivain recalcule la disposition et ne dessine que des
  rectangles : losanges, positions et couloirs sont perdus. Dis-le à l'écran et au guide. Garder la disposition demanderait
  de modifier `vsdx-writer.ts` (D6 de l'étude, `UC21.export-graphe`, COORD) : **hors passage** ; si tu le juges nécessaire,
  écris une demande.
- PDF : la figure passe à `printHtml` sous forme de **modèle validé**, jamais de SVG (passage ci-dessus). Modèle exact `backend/modules/documents/timeline-pdf.ts` (PLAN-PDF) : `checkFileName`, `prepareExportTarget` et
  `writeExportFile` (aide R-41, `src/backend/util/export-target.ts`), `printHtml`, `printedBy`, port `ctx.print.htmlToPdf`,
  contrôle `%PDF-` avant écriture. Le plan textuel suit la figure dans le PDF (impression accessible). Éprouve qu'un SVG
  **en ligne** passe `PRINT_CSP` (`img-src 'none'`) [H de l'étude].
- SVG, `.vsdx` et PDF sont produits **par le service depuis la version rangée** (le noyau la relit et la valide), jamais depuis
  ce que l'écran envoie. PNG : seule exception, dessiné dans la fenêtre (SVG du noyau → `<img>` en `data:` → `canvas`) ; le
  service contrôle la signature PNG et la taille avant d'écrire. Méthodes d'export : non rejouées, non captées
  (`uncapturedMethods`).
- Destination : `shell.chooseSaveTarget` et `overwrite`, comme les autres exports.

**Écran, accessibilité, thème.**
- React Flow : `ariaLabelConfig` en français, `colorMode` suivant `data-theme` (`shell/theme.ts`), couleurs tirées des jetons
  de `styles.css` (ajoutés dans les deux blocs). Ne passe pas `proOptions` : la mention reste (question 1). La mention est un
  lien : un clic n'ouvre rien (le produit refuse les fenêtres nouvelles) — vérifie qu'aucune erreur n'en sort.
- Clavier : raccourcis du même genre qu'Alt + flèches du Kanban et du Gantt ; chaque changement annoncé dans une zone
  `aria-live` ; le plan textuel est toujours atteignable.
- Le dépôt n'a pas axe-core : ne l'ajoute pas. Prouve les attributs par e2e ou `tests/unit-web/schemas-*`.

**Inventaires à tenir.**
- `src/backend/modules/sync/recovery-fields.ts` et `tests/integration/recovery-fields-inventory.test.ts` : une entrée par
  méthode d'écriture nouvelle (passage ci-dessus) ; l'essai doit passer.
- `tests/integration/f3b-garde-inventaire.test.ts` : la liste des écritures `documents` (l. 72) est figée ; tes méthodes
  d'écriture s'ajoutent par le bloc « SCHEMAS (ajout seul) » des fichiers partagés (`BY_SERVICE.documents!.push(…)`, après
  SONDAGES puis GANTT-LIENS). Les deux méthodes passent par `assertWritable` / `assertDocWritable` : l'essai doit passer.
- `tests/unit/migrations-frozen.test.ts` : aucune migration attendue.
- `tests/integration/connectors-portees.test.ts`, `tests/unit/presets-sans-assistant.test.ts` : non concernés (aucune table,
  aucune méthode d'assistant) ; lance-les une fois à la fin.
- `src/core/access/catalog.ts` : bloc commenté, aucun groupe nouveau.
- `src/backend/modules/backup/anonymize.ts` : **aucune** table nouvelle, donc rien à y ajouter. Le plan textuel rangé dans
  `content_text` est couvert par le remplacement générique des textes libres [H] : prouve-le par un essai d'export anonymisé
  qui contient un schéma portant le nom d'un autre compte ; s'il échoue, écris une demande (zone SAV).
- `tests/unit/licences-lib.test.ts` l. 100-104 et `tests/unit/paquet-sans-dependance-execution.test.ts` : paquets dans
  `SHIPPED` et dans `devDependencies`.

**Pièges.**
- Ne modifie aucune ligne de `documents.ts`, `print-html.ts`, `service.ts` ou `index.ts` existante : ajouts seulement.
- dagre est déterministe : range les positions calculées dans le modèle, pour que l'export dessine ce que l'écran montre.
- Un document de schéma apparaît aussi dans l'onglet « Documents » ; « Ouvrir » y lancerait un programme du poste qui ne connaît
  pas `.posschema`. D'où le bouton facultatif « Ouvrir dans Schémas ». Vérifie que `.posschema` n'est pas dans
  `PROGRAM_EXTENSIONS` (`src/core/documents/program-files.ts` l. 17).
- `Expression_Besoin` ne revient pas ; aucune règle Exempleville dans le noyau.

**Autres chantiers de la vague D-258 (chevauchements).**
- SONDAGES (module `surveys` nouveau) : peut ajouter des entrées à `catalog.ts`, à `package.json` ou à `docs/DEPENDENCIES.md` :
  blocs distincts, fusion par l'orchestrateur. Il ne touche ni `documents.ts` ni `print-html.ts` (contrats tenus par SCHEMAS) ;
  s'il imprime, c'est en tables, sans changer le contrat.
- EDITEUR (Lexical dans les cartes) : ajoute un paquet → conflit **certain** sur `SHIPPED` (l. 13), la fin de
  `SCOPED_EXTERNAL` (l. 32), `package.json` et le verrou ; fais ton ajout normalement, l'orchestrateur fusionne à la main et
  régénère le verrou. Il ne touche pas `print-html.ts`.
- GANTT-LIENS (contrat des liens) : aucun fichier commun prévu. N'emploie pas les liens entre éléments pour la carte reliée
  (le lien est dans le schéma, par `itemId`).
- SAV-ANON-COURRIELS (`anonymize.ts`) : aucun fichier commun (aucune table nouvelle ici).
- IA-REF (zone `providers`) : aucun fichier commun.
- Ajouts concurrents attendus (lignes nouvelles de plusieurs chantiers, fusionnées par l'orchestrateur ; garde ton ajout
  groupé et commenté « SCHEMAS ») : `recovery-fields.ts` (tous les chantiers de la vague), `features/registry.ts` (SONDAGES),
  `styles.css` (EDITEUR, SONDAGES), `docs/guide/04-projets-vues.md` (EDITEUR, GANTT-LIENS), journal § 8 de
  `docs/CONTRACTS.md` (tous), `f3b-garde-inventaire.test.ts` (SONDAGES, GANTT-LIENS, puis SCHEMAS).

## Demandes au coordinateur

- **DS-1 (moment A, relecture I6)** — `src/core/access/catalog.ts` l. 421-426 : ajouter les méthodes d'écriture nouvelles
  (création et version d'un schéma) aux `equivalentTo` de `documents.recordCreation` et `documents.recordVersion`. Ce sont des
  lignes existantes : la coordination les modifie. Sinon, la limite est écrite au guide (le rejeu d'un schéma exige le droit
  d'importer ou de générer un document).

- **DS-2 (session, T2a) — lecture des titres des tâches reliées.** L'écran n'appelle rien : il prend les éléments déjà lus par
  la page du projet (`ProjectContext.items`) au lieu d'un `callIfAllowed` avec décision en cache (fiche). Effet : aucune lecture
  par nœud, aucun refus possible au Journal. À valider, ou à faire reprendre (`features/diagrams/task-labels.ts`).
- **DS-3 (session, constat hors de mes fichiers) — page du projet.** `features/projects/ProjectPage.tsx` n'affiche aucun onglet
  si le compte ne lit pas `items.list` du projet sans condition. Un compte qui ne lit que les documents (ou un type) ne peut donc
  pas ouvrir l'onglet « Schémas », ni « Documents ». Constat existant avant le chantier ; rien n'a été changé.
- **DS-4 (session, T0) — texte de recherche d'un schéma reçu sans son texte.** Une version dont le plan dépasse 1 Mio voyage
  sans texte ; à la réception, `textOfReceived` (`documents/service.ts`, hors passage) n'a pas de lecteur pour `.posschema` : le
  texte de recherche reste vide sur l'autre poste. Borne jamais atteinte par un schéma ordinaire. Un lecteur de trois lignes
  (`parseDiagramBytes` puis `diagramOutline`) le réglerait, dans la zone SD.
- **DS-5 (session, T3) — `.vsdx` fidèle (D6 de l'étude).** Non demandé : l'export garde la topologie et les libellés, pas le
  dessin, et le dit avant l'export. À rouvrir seulement si le propriétaire veut un `.vsdx` fidèle (ajout à `vsdx-writer.ts`).
- **DS-6 (session) — registre et UC.** Le contrôle des chevauchements signale UC-16 et UC-21 partagés sans découpage au registre
  (« à examiner », non bloquant) : lignes proposées — `UC16.schemas` et `UC21.schemas` (schémas rangés comme documents : carte
  d'idées, procédure, exports), responsable SCHEMAS. Aucun UC ne décrit encore les schémas dans `docs/USE_CASES.md` (D7).
- **DS-7 (session) — fusion.** Conflits attendus avec EDITEUR sur `package.json`, le verrou, `SHIPPED` et la fin de
  `SCOPED_EXTERNAL` ; le verrou est à régénérer après fusion. Le bloc « SCHEMAS (ajout seul) » de `f3b-garde-inventaire` est
  placé après CONN-M365 (les blocs SONDAGES et GANTT-LIENS ne sont pas sur cette branche) : à replacer après eux à la fusion.

## Questions au propriétaire

1. **Mention « React Flow » à l'écran** : la garder, la retirer (licence MIT : rien ne l'impose ; les auteurs demandent un
   abonnement à qui la retire, sans en faire une condition), ou s'abonner ? **Proposition prudente appliquée en attendant** :
   la mention reste, sans abonnement, avec un libellé français (`aria-label` traduit), et un clic n'ouvre rien ; `proOptions`
   n'est pas employé.
2. **Carte reliée aux tâches — lecture de votre réponse (« il faut les deux »).** Construit : une branche peut rester libre,
   désigner une tâche existante, ou créer une tâche (ajout retirable). Est-ce bien « les deux » que vous vouliez ? Si
   « créer une tâche depuis une branche » n'était pas demandé, il se retire sans toucher au reste.
3. **Export pour Visio.** Le fichier `.vsdx` garde les nœuds, les liens et les libellés, mais pas le dessin (colonnes,
   rectangles seulement). Cela suffit-il, ou faut-il un export Visio fidèle au dessin (travail en plus, dans une autre zone) ?
4. **Type de document d'un schéma.** Un schéma est rangé sous un type de document de la méthode, choisi à la création (un seul
   type : il est pris sans question). Faut-il un type « Schéma » dans les méthodes fournies ? C'est un choix de méthode : rien
   n'a été ajouté.

## Journal

2026-11-19 — fiche écrite au moment A (D-258).

2026-11-19 — fiche corrigée après la relecture indépendante du moment A (« à corriger avant lancement ») : tableau blanc
sorti vers TABLEAU-BLANC, niveau 3, UC décidés, T2b, B1, B2, I4 à I10, mineurs.

2026-11-19 — session lancée. `node scripts/controle/check-overlaps.mjs --statique --chantier SCHEMAS` avant tout changement :
0 bloquant nouveau, 0 bloquant connu, 2 « à examiner » (UC-16 et UC-21 partagés sans découpage au registre), 1 information
(CH-131, attribution double attendue de `documents/diagram-*.ts`).

### 2026-11-19 — T0 contrats (UC-16, UC-21)

**Décisions confirmées par la fiche, appliquées.** Voie A (schéma = document) ; extension `.posschema` ; `schemaVersion: 1` ;
source de version `imported` ; aucune table, aucune migration, aucune ligne dans `sync/**` hors `recovery-fields.ts`.

**Noms des méthodes (proposés par la fiche, confirmés ici, écrits au journal § 8 de `docs/CONTRACTS.md`).**
`documents.createDiagram`, `documents.saveDiagramVersion`, `documents.readDiagram`, `documents.exportDiagram`
(`format` : `svg`, `vsdx`, `pdf`), `documents.exportDiagramPng`.

**Choix techniques de T0 (réversibles).**
- Taille d'un fichier de schéma : **4 Mio** (`DIAGRAM_LIMITS.maxBytes`). Autres bornes : 2 000 nœuds, 10 000 liens (alignées sur
  `VSDX_LIMITS`), 50 couloirs, 300 caractères par libellé, positions dans [-100 000 ; 100 000], largeur et hauteur d'un nœud dans
  [20 ; 2 000] (plus strict que la fiche, qui borne à [-1e5 ; 1e5]), 20 figures par impression, PNG de 16 Mio et 16 384 px de côté.
- Bornes avant analyse : à la lecture, taille du fichier contrôlée avant `JSON.parse` (au service, puis encore dans
  `parseDiagramBytes`) ; à l'écriture, nombre de nœuds, de liens et de couloirs contrôlé avant l'analyse des éléments
  (`countProblem`), puis octets écrits par le noyau et bornés avant toute écriture.
- Structure refusée : identifiants en double, lien vers un nœud absent, lien d'un nœud vers lui-même, lien en double, cycle de
  parents, couloir absent ; une carte d'idées n'a ni couloir ni forme de procédure ; une procédure n'a pas de parent.
- Libellé : aucun caractère de contrôle ni saut de ligne (le dessin coupe les lignes lui-même).
- Journal : actions existantes `documents.imported` et `documents.version_imported` avec les libellés propres « Schéma créé » et
  « Version N du schéma enregistrée ». Une action nouvelle aurait demandé de modifier les inventaires d'`access/service.ts` et de
  `backup/audit.ts` (hors de mes fichiers) ; la fiche dit « comme un import ».
- Une copie de travail modifiée hors de l'application est d'abord conservée comme version (`external`), puis la nouvelle version
  est écrite : même enchaînement qu'`importVersion`.
- Exports : le contrat est posé en entier à T0 ; les gestionnaires répondent `UNSUPPORTED` jusqu'à la tranche de chaque format
  (SVG : T2 ; `.vsdx` : T3 ; PNG et PDF : T4).
- **Ordre T0 / T1.** Le contrat importe le schéma `zod` du noyau et l'impression appelle l'écrivain SVG : `src/core/diagrams/`
  (modèle, géométrie, écrivain SVG, plan, conversion `.vsdx`) est donc livré dès T0. T1 apporte les essais propres aux écrivains
  (`schemas-t1-*`), leurs mutations et les corrections qu'ils demandent. Ces fichiers du noyau n'ont pas eu d'essai rouge à eux
  avant d'être écrits ; les essais de T0, eux, ont été lancés rouges d'abord (ci-dessous).

**Fichiers.**
- Nouveaux : `src/core/diagrams/{model,geometry,svg-writer,outline,vsdx,index}.ts` ;
  `src/backend/modules/documents/diagram-store.ts`, `diagram-export.ts` ; `tests/fixtures/schemas/models.ts` ;
  `tests/unit/schemas-t0-print-figures.test.ts` ; `tests/integration/schemas-t0-contrat.test.ts`,
  `schemas-t0-deux-postes.test.ts`, `schemas-t0-anonymise.test.ts`.
- Passages bornés et fichiers partagés, **ajouts seuls** (`git diff --numstat` : 0 ligne retirée dans chacun) :
  `src/core/contracts/api/documents.ts` (+73 : un import, cinq entrées de `documentsParams` après `documents.exportTimelinePdf`,
  cinq de `DocumentsResults`) ; `src/core/documents/print-html.ts` (+35 : un import, `figures?`, `PrintFigure`,
  `PRINT_MAX_FIGURES`, le rendu après la boucle des tables) ; `src/backend/modules/documents/service.ts` (+82 : un import,
  `createDiagram` après `importFile`, `saveDiagramVersion` après `importVersion`) ; `src/backend/modules/documents/index.ts`
  (+13 : imports, cinq gestionnaires, trois lignes d'`uncapturedMethods`) ; `src/backend/modules/sync/recovery-fields.ts` (+3) ;
  `src/core/access/catalog.ts` (+11 : bloc « SCHEMAS », après `documents.divergences`) ;
  `tests/integration/f3b-garde-inventaire.test.ts` (+4 : bloc « SCHEMAS (ajout seul) », placé après CONN-M365 — les blocs
  SONDAGES et GANTT-LIENS ne sont pas sur cette branche) ; `docs/CONTRACTS.md` (+2 lignes au journal § 8).

**Essais rouges d'abord.** `tests/unit/schemas-t0-print-figures.test.ts` avant l'ajout à `print-html.ts` : 7 échecs sur 8 (les
deux empreintes « sans figure » relevées à ce moment-là sur le fichier non modifié, puis figées dans l'essai).
`tests/integration/schemas-t0-contrat.test.ts` avant le contrat et le service : 22 échecs sur 23.

**Vérifications exécutées (résultats).**
- `npx vitest run tests/unit/schemas-t0-print-figures.test.ts tests/integration/schemas-t0-contrat.test.ts` : 33 réussis, 0 échoué,
  0 ignoré.
- `npx vitest run tests/integration/schemas-t0-anonymise.test.ts tests/integration/schemas-t0-deux-postes.test.ts` : 2 réussis.
  Hypothèses [H] de l'étude **vérifiées** : un schéma créé sur A se relit sur B, et sa version suivante sur A, sans ligne nouvelle
  dans la réplication ; le plan textuel rangé dans `content_text` est couvert par l'anonymisation générique (« Relance par
  Bernard » devient « Relance par Personne N »).
- Inventaires : les 61 fichiers d'essai qui parcourent les méthodes d'API ou les règles d'accès (dont
  `f3b-garde-inventaire`, `recovery-fields-inventory`) : 960 réussis, 0 échoué.
- `npm run typecheck`, `npm run lint:boundaries`, `npm run licenses` : passent. `node scripts/build.mjs` : « Build terminé »
  (51 paquets regroupés, comme avant : aucun paquet ajouté à T0).
- Mutations (une à la fois, fichier rétabli après chacune) : **11 tuées sur 12**. Tuées : modèle non revalidé par l'impression ;
  figure non comptée dans la borne d'octets ; champ inconnu d'une figure accepté ; texte du SVG non échappé ; `baseVersion` non
  contrôlée ; taille en octets non contrôlée à l'écriture ; clé inconnue d'un nœud acceptée ; extension du document non
  contrôlée ; identifiant de tâche écrit dans le plan ; `assertDocWritable` retiré de la version ; validation du fichier retirée
  à la lecture. **Survivante, équivalente** : `assertWritable` retiré de `createDiagram` — `items.create` du noyau refuse déjà un
  projet clos avec le même message ; l'appel reste (même enchaînement qu'`importFile`, exigé par la fiche et par
  `f3b-garde-inventaire`). Deux mutations avaient d'abord survécu (borne d'octets de la figure : le plan seul faisait dépasser ;
  `assertDocWritable`) : les essais ont été durcis, puis relancés.

**Limites de T0.**
- L'essai « projet clos » par l'API reçoit `FORBIDDEN` du garde des droits avant le service ; le refus du service lui-même est
  éprouvé par un appel direct au service.
- Un plan textuel de plus de 1 Mio ne voyage pas avec l'opération (règle existante des documents) et, sur l'autre poste, le texte
  de recherche d'un `.posschema` reste alors vide (aucun lecteur de texte pour cette extension dans `textOfReceived`, hors de mes
  fichiers). Borne jamais atteinte par un schéma ordinaire.
- `PROJECT_OS_REQUIRE_ACCESS=1` désigne le lecteur de fichiers Access (essais du composant), pas le contrôle des droits : les
  droits sont éprouvés en équipe (comptes « Lecteur » et « Tiers »).

### 2026-11-19 — T1 modèle et écrivains purs (UC-16, UC-21)

**Livré.** Essais propres au noyau `src/core/diagrams/**` (livré à T0, voir plus haut) et une correction :
- `tests/unit/schemas-t1-modele.test.ts` (64 essais) : modèles valides, bornes exactes, 32 refus de forme, 16 refus de structure,
  octets (taille avant décodage, non UTF-8, JSON coupé, imbrication de 2 000 000 de crochets), arbre de 2 000 niveaux, cycle au
  bout d'une chaîne de 1 999 nœuds, clé `__proto__`, copie rendue.
- `tests/unit/schemas-t1-ecrivains.test.ts` (26 essais) : SVG (balises et attributs relevés un à un contre une grammaire stricte,
  aucun `<script>`, `foreignObject`, `href`, `xlink:href`, `style`, `url(`, ressource ; libellés hostiles rendus en texte ;
  apostrophe ; caractères interdits en XML ; cadre et nombres finis), géométrie, plan textuel (carte, procédure, ordre de
  lecture, boucle, 2 000 niveaux, ni identifiant ni titre de tâche), conversion `.vsdx` passée à `vsdxParts` **inchangé**.
- `src/core/diagrams/outline.ts` : garde `seen` du plan d'une carte retirée (code mort, trouvé par mutation : un nœud n'a qu'un
  parent, il n'est atteint qu'une fois ; les nœuds d'un cycle n'ont pas de racine).

**Vérifications exécutées.** `npx vitest run tests/unit/schemas-t1-modele.test.ts tests/unit/schemas-t1-ecrivains.test.ts
tests/unit/schemas-t0-print-figures.test.ts` : 98 réussis, 0 échoué, 0 ignoré. `tsc -p tsconfig.node.json` et
`npm run lint:boundaries` : passent.

**Mutations (une à la fois, sur une base verte).** 14 lancées, **10 tuées** : taille non contrôlée avant le décodage ; cycle de
parents non cherché ; identifiants en double acceptés ; lien vers un nœud absent accepté ; position non bornée ; caractères de
contrôle admis ; titre du SVG non échappé ; attribut entre apostrophes ; libellé du lien de décision oublié dans le plan ;
identifiant de tâche écrit dans le `.vsdx`. **4 survivantes, expliquées** :
- nombre de liens non contrôlé avant l'analyse (`countProblem`) : `zod` 4.6.7 refuse déjà une liste trop longue sans lire ses
  éléments (essai « aucun élément n'est lu avant le refus » : 0 lecture, avec et sans le contrôle). Le contrôle reste, pour ne
  pas dépendre d'un comportement interne de la bibliothèque ;
- valeur d'attribut du SVG non échappée, et `<desc>` non échappé : **aucune valeur d'attribut ni le `<desc>` ne portent de
  donnée du fichier** (nombres et constantes du code seulement ; les libellés ne sont écrits qu'en texte). L'échappement reste,
  en garde ;
- garde `seen` du plan : code mort, **retiré**.
Une première passe de mutations avait été lancée alors qu'un essai était encore rouge (résultats faussés) : elle a été refaite
en entier sur une base verte ; ce sont ces résultats-ci.

**Limites de T1.** La largeur des caractères est estimée (7 px à 13 px de corps) : l'écrivain n'a pas de moteur de rendu ; un
libellé long est coupé et fini par « … » dans le dessin (le plan textuel le porte en entier). Les liens sont des segments droits
de bord à bord.

### 2026-11-19 — Paquets (commit isolé `d72446b`)

`npm install --save-dev --save-exact --ignore-scripts @xyflow/react@12.12.1 @dagrejs/dagre@3.1.3` : 22 paquets ajoutés au verrou.
Licences **lues dans les paquets installés** et écrites dans `docs/DEPENDENCIES.md` (deux lignes au tableau, un paragraphe de
revue) : MIT 13, ISC 8, BSD-3-Clause 1. **Écart avec la fiche** : `d3-ease` 3.0.2 est sous BSD-3-Clause, pas sous ISC ; et
`use-sync-external-store` 1.7.0 (MIT, dépendance de `zustand`) n'était pas dans la liste du moment A. Empreintes des licences
identiques à celles de l'étude pour React Flow (`023119ac…`) et dagre (`6a349742…`). Aucun `eval`, `new Function`, WebAssembly,
`fetch`, `XMLHttpRequest`, `Worker` dans les seize paquets de code ; `style.css` sans `url(`, `@font-face` ni adresse.
`npm audit` : 6 alertes « moderate » avant comme après, toutes dans la chaîne d'`electron-builder`. Le commit ne contient que
`package.json`, `package-lock.json`, `scripts/licences-lib.mjs` (`SHIPPED`), `scripts/dependency-scopes.mjs`
(`SCOPED_EXTERNAL` et une ligne d'en-tête), `docs/DEPENDENCIES.md`. Seule ligne existante modifiée : le tableau `SHIPPED`
(passage accordé). `tests/unit/licences-lib.test.ts` et `paquet-sans-dependance-execution.test.ts` : 24 réussis.

### 2026-11-19 — T2a carte d'idées, libre ou reliée à une tâche (UC-16, UC-21)

**Livré.**
- Onglet « Schémas » du projet (`features/diagrams/`), disponible si la méthode a un type d'usage « document » : liste, « Nouveau
  schéma » (titre, sorte, type de document de la méthode — aucun type codé en dur), éditeur.
- Éditeur : dessin (React Flow, `components/diagram/`), **plan du schéma** toujours présent (liste `listbox`, équivalent pour un
  lecteur d'écran), panneau du nœud choisi (libellé, couleur parmi les jetons, tâche reliée, liens). **Clavier seul** : flèches
  dans le plan, Alt + N (ajouter), F2 (renommer), Alt + L (relier), Alt + flèches (déplacer, Maj : grand pas), Suppr, Ctrl + Z,
  Ctrl + S ; chaque changement annoncé (`aria-live`). Les raccourcis de la brique sont coupés (`disableKeyboardA11y`) : une touche
  n'a jamais deux effets.
- Opérations d'édition pures (`model-ops.ts`), chacune revalidée par le noyau ; disposition automatique par dagre
  (`layout.ts`), positions **rangées dans le modèle** ; passage à sens unique du modèle vers la brique (`flow.ts`) : le format de
  la brique n'est jamais rangé.
- Enregistrer fait une version (`baseVersion` = version ouverte) ; refus affiché tel quel ; garde de sortie sans enregistrer.
- Thème clair et sombre : `colorMode` suit `data-theme` ; 18 jetons `--diagram-…` ajoutés dans les deux blocs de `styles.css`.
- Libellés de la brique en français (`ariaLabelConfig`) ; mention « React Flow » gardée, nom accessible français, `proOptions`
  non employé ; un clic n'ouvre rien.
- Collage et dépôt d'image, de fichier ou de HTML refusés ; d'un contenu mis en forme collé dans un champ, seul le texte simple
  est gardé (le HTML n'entre jamais). Libellés rendus par React, en texte.
- **Carte reliée** : une branche désigne une tâche existante (`itemId` seul rangé). Son libellé de tâche suit le renommage.
- Export SVG par le service, depuis la version rangée (`diagram-export.ts`).
- Bouton facultatif « Ouvrir dans Schémas » dans `DocumentView.tsx` (passage accordé), pour un fichier `.posschema`.
- Guide : section « Les schémas » dans `docs/guide/04-projets-vues.md`, avant « Rappels et notifications ».

**Écart avec la fiche, à valider par la coordination — lecture des titres des tâches.** La fiche demande une lecture facultative
par `callIfAllowed` avec une décision de droit en cache par projet. L'écran fait **mieux avec moins** : il ne fait **aucun appel**
pour les titres ; il prend les éléments que la page du projet a déjà lus pour le compte courant (`ProjectContext.items`, une
lecture groupée sous contrôle d'accès, rechargée après chaque écriture, d'où le suivi du renommage). Donc : aucune lecture par
nœud, aucun appel « pour voir », aucun refus possible au Journal. Garde : `schemas-t2-garde-paquets` tient la liste fermée des
méthodes appelées par l'écran et refuse `items.get` / `items.list` dans ses sources. Si la coordination préfère
`callIfAllowed('items.list')`, le changement tient dans `features/diagrams/task-labels.ts` et l'appelant.

**Constat (hors de mes fichiers).** La page du projet ne s'affiche que si le compte lit `items.list` du projet sans condition
(`ProjectPage.tsx` : `ctx` exige `items.data`). Un compte qui lit les documents mais pas les éléments, ou seulement un type, ne
voit donc aucun onglet — « Schémas » compris. Le cas « lit le schéma, pas la tâche » n'existe à l'écran que pour une tâche
supprimée, ou d'un autre projet (fichier venu d'ailleurs) : c'est ce que l'e2e éprouve.

**Contrat ajouté à T2** : `documents.listDiagrams` (lecture, journal § 8 de `docs/CONTRACTS.md`) — `DocumentSummary` ne porte pas
le nom du fichier ; la méthode passe par `documents.list` au travers du répartiteur (mêmes droits, même filtrage du résultat).

**Fichiers.**
- Nouveaux : `src/renderer/components/diagram/{DiagramCanvas.tsx,flow.ts,layout.ts,open-request.ts,diagram.css}` ;
  `src/renderer/features/diagrams/{index.tsx,DiagramsTab.tsx,DiagramEditor.tsx,NewDiagramDialog.tsx,ExportActions.tsx,extras.tsx,
  model-ops.ts,task-labels.ts,kinds.ts,diagrams.css}` ; `tests/unit/schemas-t2-garde-paquets.test.ts` ;
  `tests/unit-web/schemas-t2-{operations,disposition,taches}.test.ts` ; `tests/integration/schemas-t2-export-svg.test.ts` ;
  `tests/e2e/schemas-t2-carte.spec.ts`, `tests/e2e/schemas-t2-carte-reliee.spec.ts`.
- Modifiés (mes fichiers) : `src/backend/modules/documents/diagram-store.ts` (`listDiagrams`), `diagram-export.ts` (SVG).
- Passages et fichiers partagés, **ajouts seuls** : `src/core/contracts/api/documents.ts` (+6) ;
  `src/backend/modules/documents/index.ts` (+2 et un import complété sur ma ligne) ; `src/core/access/catalog.ts` (+1, dans le
  bloc SCHEMAS) ; `src/renderer/features/registry.ts` (+2) ; `src/renderer/styles.css` (+38, jetons dans les deux blocs) ;
  `src/renderer/features/documents/DocumentView.tsx` (+15) ; `docs/guide/04-projets-vues.md` (+76) ; `docs/CONTRACTS.md` (+1) ;
  `docs/DEPENDENCIES.md` (+7 dans mon paragraphe de revue : avis construit, `graphlib` inclus dans le fichier de dagre).

**Essais rouges d'abord.** `schemas-t2-operations` : rouge (module absent), puis 17 verts. `schemas-t2-export-svg` : 5 rouges
sur 6, puis 6 verts. Premier passage de l'e2e : rouge sur un **vrai défaut** (première lettre perdue en tapant le libellé juste
après Alt + N : le champ recevait le focus trop tard) — corrigé (focus posé au rendu, `useLayoutEffect`). Autre défaut trouvé
par l'e2e : « Ouvrir dans Schémas » n'ouvrait rien (la demande d'ouverture était relue puis effacée) — corrigé.
`schemas-t2-disposition` et `schemas-t2-taches` ont été écrits avec leur code (pas de passage rouge) ; ils sont couverts par
les mutations ci-dessous.

**Vérifications exécutées (résultats).**
- `npm run typecheck`, `npm run lint:boundaries`, `npm run licenses` : passent.
- `npx vitest run` sur 85 fichiers (tous les `schemas-*`, les inventaires d'API, de droits, d'onglets et de styles, licences,
  paquet, migrations figées) : **1 719 réussis, 0 échoué, 1 ignoré** (ignoré existant, hors chantier).
- `node scripts/build.mjs` : « Build terminé », 66 paquets regroupés (51 avant), contrôle après regroupement passé.
- `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/schemas-t2-carte.spec.ts
  tests/e2e/schemas-t2-carte-reliee.spec.ts tests/e2e/bao3-gantt.spec.ts --trace off` : **8 réussis, 0 échoué**. Les e2e
  relèvent toute requête de la fenêtre (aucune hors du poste), toute violation de la politique de contenu (aucune) et toute
  erreur de console (aucune).
- Mutations : 15 au niveau unitaire et intégration, **15 tuées** (une avait d'abord survécu : contrôle de l'extension à la
  lecture — essai durci avec un fichier `.json` au contenu de schéma) ; 1 au niveau e2e (collage non refusé, produit
  reconstruit) : tuée.

**Limites de T2a.**
- Pas de repli de branche, pas de sélection multiple, pas de coupe automatique du libellé à l'écran au-delà de trois lignes.
- Les liens sont des segments droits ; un lien tiré à la souris part du bord droit d'un nœud vers le bord gauche d'un autre.
- La liste des schémas ne dit pas la sorte (carte, procédure) : elle n'est connue qu'à l'ouverture (aucune lecture de fichier).
- Annuler (Ctrl + Z) garde 50 états, le temps de l'ouverture du schéma ; il n'y a pas de « Rétablir ».
- Contrastes des jetons sombres choisis à la main (encre claire sur fonds foncés), non mesurés par un outil (le dépôt n'a pas
  axe-core) ; les attributs d'accessibilité sont prouvés par l'e2e.
- Poids : deux morceaux chargés à la demande, `DiagramCanvas` 188 Kio et `layout` 48 Kio (non compressés).

### 2026-11-19 — T2b créer une tâche depuis une branche (ajout de la coordination, retirable)

**Livré, dans des fichiers à part.** `features/diagrams/task-from-branch-run.ts` (suite pure, `call` injecté, ne lève jamais,
échecs dans `failures` ; modèle `case-convert-run.ts`) et `features/diagrams/TaskFromBranch.tsx` (bouton du panneau du nœud,
pour une branche libre). Un seul chemin de création : `items.create` (droit lu sans trace par `permissionFor`) ; type choisi par
la personne parmi les types de la méthode qui ne sont ni des documents ni des réunions (aucun type codé en dur) ; titre = libellé
de la branche. Puis `documents.saveDiagramVersion` avec l'`itemId`. **Non atomiques, dit avant et après le geste.** Si la
seconde opération échoue : la tâche existe, la branche est reliée à l'écran seulement, le schéma est marqué « non enregistré ».
Aucune hiérarchie : une branche fille ne crée pas de sous-tâche.

**Pour retirer T2b sans reprise** : supprimer ces deux fichiers, `tests/unit-web/schemas-t2b-suite.test.ts`,
`tests/e2e/schemas-t2b-tache.spec.ts`, les deux lignes de `features/diagrams/extras.tsx` (import et `nodeActions`),
`items.create` dans la liste fermée de `tests/unit/schemas-t2-garde-paquets.test.ts`, et le paragraphe « Créer une tâche
depuis une branche » du guide. L'éditeur ne connaît pas T2b (emplacement `nodeActions`).

**Essais rouges d'abord.** `schemas-t2b-suite` : rouge (module absent), puis 6 verts.

**Vérifications exécutées.** `npm run typecheck`, `npm run lint:boundaries` : passent. `npx vitest run tests/unit/schemas-*
tests/unit-web/schemas-*` : 147 réussis. `node scripts/build.mjs` : passe. e2e `schemas-t2-carte`, `schemas-t2-carte-reliee`,
`schemas-t2b-tache` : **6 réussis, 0 échoué**. Mutations : 5 lancées, **5 tuées** (enregistrement tenté après une création
refusée ; branche déjà reliée acceptée ; échec de l'enregistrement tu ; `baseVersion` faussée ; documents proposés comme tâches).

**Limites de T2b.** Le droit de créer est lu pour le projet : s'il dépend du type (permission « selon l'élément »), l'action est
proposée et un refus du noyau est alors affiché tel quel (c'est un vrai essai de la personne). La tâche créée n'a que son titre
et son type ; ses autres champs se remplissent dans sa fiche. L'action n'est pas annulable d'un geste (la tâche se supprime
depuis sa fiche).

### 2026-11-19 — T3 procédure simple (UC-16, UC-21)

**Livré.**
- « Nouveau schéma » propose **Procédure** (premier nœud « Début »). Formes début, étape, décision (losange), fin (trait
  épais : jamais la seule couleur) ; couloirs par acteur (ajout, renommage, retrait ; une étape se range dans un couloir) ;
  liens libellés (« Oui », « Non ») et retour vers une étape précédente ; « Ajouter une étape » relie l'étape suivante et garde
  le couloir. `features/diagrams/ProcedureControls.tsx` (champs du nœud et panneau « Couloirs », rien pour une carte d'idées).
- Disposition dagre de gauche à droite, couloirs en bandes horizontales dans l'ordre des couloirs (`layout.ts`, livré à T2).
- Plan numéroté dans l'ordre de lecture, avec couloir et « si… alors… ».
- Export SVG (losange, couloirs nommés, flèches) et **export `.vsdx`** par le service : `diagramToVsdxGraph` puis `vsdxParts`
  **inchangé**, archive composée par `packageBytes` et écrite par l'aide R-41. Les pertes sont **dites à l'écran avant
  l'export** (fenêtre « Exporter pour Visio ? », « Annuler » n'écrit rien) et au guide.

**Demande D6 de l'étude (garder la disposition en `.vsdx`) : non jugée nécessaire pour cette tranche**, donc aucune demande
nouvelle. L'export `.vsdx` est un brouillon honnête (topologie et libellés) ; le SVG et le PDF portent le dessin fidèle. Si le
propriétaire veut un `.vsdx` fidèle, il faudra un ajout à `vsdx-writer.ts` (positions et formes facultatives), zone COORD.

**Fichiers.** Nouveaux : `src/renderer/features/diagrams/ProcedureControls.tsx` ; `tests/integration/schemas-t3-export.test.ts` ;
`tests/e2e/schemas-t3-procedure.spec.ts`. Modifiés (mes fichiers) : `features/diagrams/{kinds.ts,extras.tsx,ExportActions.tsx}`,
`backend/modules/documents/diagram-export.ts`. Partagés, ajouts seuls : `docs/guide/04-projets-vues.md` (procédure, export
Visio ; trois de mes paragraphes de T2 réécrits), `docs/CONTRACTS.md` (+1 ligne). `vsdx-writer.ts` : **non touché**.

**Essais rouges d'abord.** `tests/integration/schemas-t3-export.test.ts` : 5 rouges sur 5 avant l'export `.vsdx`, puis 5 verts
(une attente de l'essai SVG corrigée : un libellé plus large que son nœud est coupé en lignes).

**Vérifications exécutées.** `npm run typecheck`, `npm run lint:boundaries` : passent. `npx vitest run` sur les 13 fichiers
`schemas-*` et les 16 fichiers qui lisent le guide : 394 réussis, 0 échoué. `node scripts/build.mjs` : passe. e2e
`schemas-t2-carte`, `schemas-t2-carte-reliee`, `schemas-t2b-tache`, `schemas-t3-procedure` : **7 réussis, 0 échoué** (la
procédure de dix étapes est construite à l'écran, étapes saisies au clavier ; le `.vsdx` écrit est rouvert et relu).
Le `.vsdx` est ouvert par le lecteur vsdx du produit (`readerFor`) dans l'essai d'intégration. Mutations : 8 lancées,
**7 tuées** ; 1 survivante équivalente (contrôle explicite « forme réservée à la procédure » dans `setNodeShape` : sans lui,
la revalidation du noyau refuse de même, avec une phrase voisine).

**Limites de T3.** Pas de BPMN (hors mission). Les liens sont droits : un retour traverse le dessin. Un couloir sans étape
n'est pas dessiné (il reste listé dans le panneau). Une procédure large est affichée réduite pour tenir dans le cadre (boutons
de zoom). Aucun logiciel Visio n'a ouvert le fichier ici : seul le lecteur du produit l'a relu.

### 2026-11-19 — T4 export PNG et impression PDF (UC-16, UC-21)

**Livré.**
- **PDF** par le port d'impression existant (`diagram-export.ts`) : `printHtml({ figures: [{ model }] })` — le modèle relu par
  le service, jamais du SVG ; `printHtml` le revalide et le dessine ; le plan textuel suit la figure ; A4 paysage ; `%PDF-`
  contrôlé avant écriture ; sous-titre « référence · sorte · version » (aucun nom de projet lu, aucun appel de plus).
- **PNG** : dessiné dans la fenêtre (`features/diagrams/png-export.ts` : SVG du noyau → image en `data:` → `canvas`), pour la
  version **relue au service** juste avant ; aucune fenêtre cachée nouvelle. Le service (`documents.exportDiagramPng`) relit le
  schéma, contrôle que les octets sont un PNG et rien d'autre (`src/core/diagrams/png.ts` : taille, signature, `IHDR` en tête,
  morceaux bien formés jusqu'au dernier octet, sommes de contrôle, aucun octet après `IEND`, côté borné) et que ses dimensions
  sont celles du dessin du noyau pour cette version, à un facteur entier (1 à 4) près ; puis il écrit par l'aide R-41.
- Boutons « Exporter en PDF… » et « Exporter en PNG… » ; guide complété.

**Hypothèses de l'étude éprouvées.** Un SVG **en ligne** passe `PRINT_CSP` (`img-src 'none'`) : le PDF réel porte la figure
(captures relues à l'œil : couloirs, losange, couleurs, flèches, puis le plan). La chaîne SVG → `<img>` en `data:` → `canvas`
fonctionne sous la politique de contenu inchangée de la fenêtre : aucune violation relevée.

**Fichiers.** Nouveaux : `src/core/diagrams/png.ts` ; `src/renderer/features/diagrams/png-export.ts` ;
`tests/unit/schemas-t4-png.test.ts` ; `tests/integration/schemas-t4-export.test.ts` ; `tests/e2e/schemas-t4-exports.spec.ts`.
Modifiés (mes fichiers) : `src/core/diagrams/index.ts`, `backend/modules/documents/diagram-export.ts`,
`features/diagrams/ExportActions.tsx`, `tests/unit/schemas-t2-garde-paquets.test.ts` (liste fermée des méthodes appelées).
Partagés, ajouts seuls : `docs/guide/04-projets-vues.md`, `docs/CONTRACTS.md` (+1 ligne).

**Essais rouges d'abord.** `tests/integration/schemas-t4-export.test.ts` : 15 rouges sur 20, puis 20 verts (deux attentes
d'essai corrigées). `schemas-t4-png` a été écrit avec son code ; il est couvert par les mutations.

**Vérifications exécutées.** `npm run typecheck`, `npm run lint:boundaries`, `npm run licenses` : passent.
`node scripts/build.mjs` : « Build terminé », 66 paquets regroupés. e2e `schemas-t4-exports` : 1 réussi — **impression réelle**
(`printToPDF`), PDF relu par `pdfjs-dist` (libellés présents deux fois : dans la figure puis dans le plan ; tracés de la figure ;
plan numéroté), PNG relu (signature, dimensions doubles de celles du dessin, pixels décompressés non uniformes). Mutations : 9
lancées, **9 tuées**.

**Limites de T4.**
- Le PDF tient la figure sur la largeur d'une page A4 paysage : un très grand schéma y devient petit (pas de découpe en pages).
- Le PNG n'est pas décodé par le service (pixels non relus) : il contrôle la forme du fichier et ses dimensions.
- Deux liens de sens opposés entre les mêmes nœuds se superposent dans le dessin (traits droits) ; libellés et plan les
  distinguent. Dit au guide.
- Lecture du texte d'un PDF par pdfjs sur ce poste d'essai : « : », « - » et l'apostrophe ne ressortent pas tels quels (polices
  du poste) ; l'e2e compare sur lettres et chiffres. Le rendu, lui, est correct à l'œil.

### 2026-11-19 — Fin de session : synthèse

**UC couverts** : UC-16 et UC-21 (rattachement décidé par D-258 ; aucun UC ne décrit encore les schémas).

**Étapes livrées, chacune vérifiée et poussée seule sur `claude/schemas`** : T0 contrats ; T1 modèle et écrivains purs ;
paquets (commit isolé) ; T2a carte d'idées, libre ou reliée ; T2b tâche depuis une branche (retirable) ; T3 procédure et
`.vsdx` ; T4 PNG et PDF. Le tableau blanc n'est pas dans la mission.

**Décisions confirmées, appliquées** : voie A (schéma = document versionné) ; React Flow 12.12.1 et dagre 3.1.3 épinglés ;
mention « React Flow » gardée ; écrivain `.vsdx` inchangé ; politique de contenu inchangée ; aucune table, aucune migration.
**Hypothèses vérifiées** : réplication sans ligne nouvelle (deux postes) ; anonymisation du plan ; SVG en ligne sous `PRINT_CSP` ;
PNG par `canvas`. **Propositions à valider** : DS-2 (titres des tâches), questions 1 à 4. **Points ouverts** : DS-1 (rejeu,
`equivalentTo`), DS-3 à DS-7.

**Vérification d'ensemble finale (dernier état de la branche).**
- `npm run typecheck` : passe. `npm run lint:boundaries` : « conformes ». `npm run licenses` : passe.
- `npx vitest run` sur 128 fichiers — tous les `schemas-*` (17 fichiers), les inventaires d'API, de droits, d'onglets, de styles,
  du guide, d'impression et de `.vsdx`, licences, paquet, migrations figées, `recovery-fields-inventory`,
  `f3b-garde-inventaire`, `connectors-portees`, `presets-sans-assistant` : **2 293 réussis, 2 échoués, 2 ignorés**. Les deux
  échecs sont dans `formats-pieces` (unitaire et intégration), sur le **lecteur OneNote facultatif, absent de ce conteneur**
  (« Le lecteur OneNote facultatif est absent ») : ils ne touchent aucun fichier du chantier. La suite complète
  (`npm test`, 814 fichiers d'intégration) n'a **pas** été lancée en entier.
- `node scripts/build.mjs` : passe (contrôle après regroupement, 66 paquets).
- `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur les cinq fichiers `schemas-*` et cinq fichiers voisins existants
  (`print-port`, `plan-pdf-frise`, `t9-imprimer-colonnes`, `documents-pdf`, `bao3-gantt`) : **18 réussis, 0 échoué**. La suite
  e2e complète n'a pas été lancée.
- Mutations sur l'ensemble du chantier : 74 lancées, 69 tuées, 5 survivantes expliquées (équivalentes ou gardes redondantes
  avec la revalidation du noyau), 1 code mort retiré.
- `node scripts/controle/check-overlaps.mjs --statique --chantier SCHEMAS` à la fin : 0 bloquant nouveau, 0 connu, 2 « à
  examiner » (UC-16, UC-21 partagés), 1 information (CH-131). Fichiers partagés : ajouts seuls (0 ligne retirée), sauf le
  tableau `SHIPPED` (passage accordé).

**Limites d'ensemble.** Rien n'a été essayé sous Windows ni sur l'application empaquetée. Aucun outil d'accessibilité n'a mesuré
les contrastes. Aucun logiciel Visio n'a ouvert un `.vsdx` exporté. L'intégration sur le produit assemblé (avec EDITEUR,
SONDAGES, GANTT-LIENS) reste à faire par l'orchestrateur.

### 2026-11-19 — Relance 1 (relecture adverse indépendante : « à corriger »)

Partie de `claude/schemas`. Licences, SVG et impression jugés conformes : non changés hors des points ci-dessous. Hors de cette
relance (orchestrateur) : DS-1 (`equivalentTo`), DS-6, DS-7, registre, STATUS, DECISIONS, § 8 de `docs/CONTRACTS.md` — non
touchés. Aucun contrat changé (`documents.ts` non touché ; `print-html.ts` : seulement mon bloc SCHEMAS de T0).

**1. Libellé en cours de saisie perdu — fait.** `DiagramEditor.tsx:142` `flushLabel()` fond dans le modèle le libellé du nœud
**et** celui d'un lien en cours de saisie, et rend le modèle à jour (`null` si le libellé est refusé : le geste ne se fait
pas). Appelée au début de `add` (l. 205), de `save` (l. 167, le contenu envoyé est le modèle fondu ; plus de `useCallback`), et
passée à T2b comme `current` (l. 494) : `TaskFromBranch.tsx:53` part du modèle fondu (titre de la tâche = libellé tapé).
`apply` reçoit la base de l'opération (pile d'annulation juste). Un libellé saisi non validé compte comme changement non
enregistré pour la garde de sortie (l. 192). e2e `schemas-t2-carte.spec.ts` : « Alt + N, saisir, Alt + N, saisir, Ctrl + S »
sans Entrée. **Rouge** (produit d'avant) : `n5` et `n6` enregistrés « Nouvelle idée » au lieu de « Budget » et « Devis » ;
**vert** ensuite. Limite : pour T2b, aucun essai rouge n'est constructible à l'écran (cliquer ou tabuler vers le bouton fait
perdre le focus au champ, ce qui validait déjà) ; le fond reste en garde.

**2. PNG d'un grand schéma — fait (réduction).** `src/core/diagrams/png.ts` : `PNG_MAX_REDUCTION = 64` (l. 75), `PNG_MAX_PIXELS`
(l. 80, surface visée par l'écran, pas une borne du service), `pngSize` (l. 83), `pngMatchesDrawing` admet les agrandissements
1 à 4 **et** les réductions 1/2 à 1/64 arrondies au point, rien d'autre (l. 90) ; `pngScaleFor` (l. 103) : commentaire corrigé
(2 si l'image agrandie garde au plus 8 192 points de côté, sinon 1 si le dessin tient, sinon la plus petite réduction qui
suffit, `null` si aucune). `png-export.ts:26,44` : refus à l'écran avec une phrase qui renvoie au SVG ou au PDF (aucun facteur,
ou canevas que le poste ne tient pas) ; `ExportActions.tsx:63,67` : réduction dite à la personne, refus du service complété par
le renvoi au SVG ou au PDF. `diagram-export.ts:112` : message de refus des dimensions mis à jour. Guide : export PNG.
Essais : `tests/unit/schemas-r1-png.test.ts` **rouge** (5 échecs sur 5) puis vert ; e2e `schemas-t4-exports` (procédure de
**64** étapes : à 260 points d'écart, 63 étapes font 16 308 points, sous la borne) **rouge** (aucun fichier écrit en 60 s) puis
vert (image de la moitié du dessin, phrase affichée). `schemas-t4-png` : la moitié (150 × 60) n'est plus un rapport refusé —
remplacée par 2/3 (200 × 80) ; changement voulu.

**3. Mineurs.**
- Phrase « pas un schéma valide » réservée à `VALIDATION` — **fait** : `DiagramEditor.tsx:319`. Un autre refus (fichier
  altéré, droit) ne montre que le message du service.
- Dernière version invalide — **fait (écran)** : nouveau `features/diagrams/open-latest-valid.ts` : après un refus
  `VALIDATION` de la dernière version, `documents.get` (liste des versions, même droit que la lecture) puis relecture des
  versions précédentes, **au plus 20** ; tout autre refus (droit, fichier altéré, introuvable) est rendu tel quel, jamais
  contourné. L'éditeur (l. 91, l. 372) ouvre la dernière version valide, le dit, se marque « modifié » (les exports attendent ;
  Enregistrer fait la version suivante à partir d'elle, `baseVersion` = dernière version rangée). `diagram-store.ts` **non
  changé** : le service refuse toujours la dernière version non valide (contrat inchangé ; les exports ne lisent jamais « au
  mieux »). `documents.get` ajouté à la liste fermée de `schemas-t2-garde-paquets`. Essais : `tests/unit-web/schemas-r1-derniere-valide.test.ts`
  **rouge** (module absent) puis 6 verts ; e2e `schemas-t2-carte-reliee` (version 3 hostile → version 2 ouverte, phrase,
  version 4 enregistrée ; fichier altéré → message du service sans la phrase) **rouge** puis vert.
- Libellé d'un lien en champ contrôlé — **fait** : `DiagramEditor.tsx:72, 513` (brouillon tenu à côté du modèle, fondu par
  `flushLabel` à la perte du focus, à Entrée, à Ctrl + S ; Échap l'abandonne). e2e : Ctrl + Z ramène le champ à vide, Ctrl + S
  pendant la saisie enregistre le libellé. **Rouge** (« Hébergeur » restait après Ctrl + Z) puis vert.
- « Disposer automatiquement » sur le modèle à jour — **fait** : `DiagramEditor.tsx:111` (`latest`), l. 357 (`onLayout` lit le
  modèle et la sélection au moment où le module arrive). e2e : clic puis Alt + N dans la même tâche du navigateur. **Rouge**
  (6 nœuds au lieu de 7 : l'ajout était écrasé) puis vert.
- `print-html.ts:134` : un `figures` qui n'est pas un tableau est **refusé** (« les figures sont une liste de modèles de
  schéma »), avant le contrôle du nombre. Ligne modifiée : celle de mon bloc SCHEMAS de T0 (aucune ligne d'avant le chantier).
- Coupe par signe — **fait** : `svg-writer.ts:57` (`splitSigns`) : largeur comptée et coupe faite en signes dans `wrapLabel`,
  « … » compris ; largeur d'un libellé de lien en signes (l. 146). `model-ops.ts:20` `cleanLabel` : la borne du modèle reste
  300 unités, mais un caractère à cheval sur la borne est retiré entier. Essais `tests/unit/schemas-r1-impression-signes.test.ts`
  et `tests/unit-web/schemas-r1-signes.test.ts` : **rouges** 9 sur 12 (l'essai « SVG sans moitié de caractère » passait déjà
  avec ce libellé ; gardé en garde), puis 12 verts.
- Limite DS-1 écrite au guide — **fait** : « Limites à connaître » (`04-projets-vues.md` ≈ l. 1263) : en équipe, la reprise
  d'un schéma sur les autres postes suit le droit d'importer (ou de générer) un document, pas « Créer un schéma » seul. Aussi
  écrits : dernière version invalide, libellé en cours de saisie, PNG réduit.

**Mutations (une à la fois, fichier rétabli après chacune) : 8 lancées, 8 tuées** — réductions non admises par le service ;
surface non bornée ; aucune réduction choisie ; `figures` non tableau ignoré ; `cleanLabel` coupant un signe ; « … » posé par
unité UTF-16 ; refus d'une autre nature contourné sur une version ancienne ; recherche non bornée. Les corrections de l'éditeur
sont tuées par les e2e rouges ci-dessus (produit reconstruit sans puis avec chaque correctif).

**Commandes exécutées (décomptes recopiés de la sortie).**
- Conteneur sans `node_modules` au départ : `npm ci --ignore-scripts`, puis `node install.js` d'Electron et `npm rebuild`.
- Début : `npm run typecheck` : passe. `node scripts/controle/check-overlaps.mjs --statique --chantier SCHEMAS` : Bloquants
  nouveaux (0), Bloquants déjà connus (0), À examiner (2 : UC-21, UC-16 partagés), Informations (1 : CH-131) ; « Verdict : aucun
  chevauchement trouvé ».
- `npm run typecheck` : passe. `npm run lint:boundaries` : « Frontières d’architecture : conformes. » `npm run licenses` :
  passe. `node scripts/build.mjs` : « Build terminé : dist/ (66 paquets regroupés…) ».
- `npx vitest run` sur 41 fichiers (tous les `schemas-*`, et les essais qui lisent le guide ou l'impression) : « Test Files
  41 passed (41) », « Tests 494 passed (494) ».
- `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `schemas-t2-carte`, `schemas-t2-carte-reliee`, `schemas-t2b-tache`,
  `schemas-t3-procedure`, `schemas-t4-exports` (`--trace off`) : « 8 passed ».
- Fin : `npm run typecheck` : passe ; `check-overlaps --statique --chantier SCHEMAS` : 0 bloquant nouveau, 0 connu, 2 « à
  examiner » (UC-16, UC-21), 1 information (CH-131) ; « Verdict : aucun chevauchement trouvé ».
- Non lancés : la suite complète (`npm test`), la suite e2e complète ; aucun essai sous Windows ni sur l'application empaquetée.

**Fichiers.** Nouveaux : `src/renderer/features/diagrams/open-latest-valid.ts` ; `tests/unit/schemas-r1-png.test.ts`,
`tests/unit/schemas-r1-impression-signes.test.ts`, `tests/unit-web/schemas-r1-derniere-valide.test.ts`,
`tests/unit-web/schemas-r1-signes.test.ts`. Modifiés (mes fichiers) : `features/diagrams/{DiagramEditor.tsx,TaskFromBranch.tsx,
ExportActions.tsx,png-export.ts,model-ops.ts}`, `src/core/diagrams/{png.ts,svg-writer.ts}`, `backend/modules/documents/diagram-export.ts`,
`tests/e2e/schemas-t2-carte.spec.ts`, `schemas-t2-carte-reliee.spec.ts`, `schemas-t4-exports.spec.ts`,
`tests/unit/schemas-t2-garde-paquets.test.ts`, `schemas-t4-png.test.ts`. Passage borné : `src/core/documents/print-html.ts`
(+5 −1, dans mon bloc). Partagé : `docs/guide/04-projets-vues.md` (+16 −3, dans ma section « Les schémas »).

**Limites et points ouverts.** Un PNG réduit peut avoir des libellés petits (dit à l'écran et au guide). La recherche de la
dernière version valide s'arrête à vingt versions plus anciennes. La reprise d'une version ancienne exige le droit d'écrire ;
en lecture seule, la version valide est montrée, sans enregistrement possible. DS-1 reste ouverte (orchestrateur).

### 2026-11-19 — Relance 2 (relecture de suivi : « à corriger »)

Partie de `claude/schemas` (relance 1 `30a568a` récupérée d'abord : la copie locale ne l'avait pas). Hors de cette relance
(orchestrateur) : DS-1, DS-2, DS-6, registre, STATUS, DECISIONS, § 8 de `docs/CONTRACTS.md` — non touchés. Aucun contrat changé
(`documents.ts` et `print-html.ts` non touchés). Lecteur OneNote : non touché.

**1. Version ancienne ouverte qui écrasait le travail d'un autre poste — fait.**
- Noyau : `src/core/diagrams/model.ts:223` `newerFormatIn` et `:238` : un `schemaVersion` entier plus grand que celui du poste
  est refusé **avant** la forme stricte (un format futur a des champs inconnus) par « Schéma refusé : écrit par une version plus
  récente de l’application (format N ; ce poste lit le format 1)… », marqué `details.newerFormat` ; `:230` `newerDiagramFormat`
  lit cette marque. Le service (`diagram-store.ts`) n'a pas changé : il relaie le refus du noyau.
- `open-latest-valid.ts:32` rend aussi `newerFormat` (le plus récent parmi les versions écartées) ; `:66` `olderOpenSentence`
  remplace `skippedSentence` : format plus récent → « Ce schéma a été écrit par une version plus récente de l’application (la
  version N) : ce poste ne sait pas le lire. La version N-1… est ouverte en lecture seule ; rien ne sera enregistré ici… » ;
  sinon → « … est ouverte en lecture seule. « Repartir de cette version » permet de l’enregistrer comme version N+1… ».
- `DiagramEditor.tsx` : `:48` état `OlderOpen` ; `:116` plus aucun état « modifié » à l'ouverture (`setDirty(false)`) ; `:129`
  lecture seule tant qu'une version ancienne est ouverte et que le geste n'a pas été fait ; `:144` `apply` ne fait rien en
  lecture seule ; `:216` `restart` et `:399` bouton « Repartir de cette version » (absent pour un format plus récent, sans
  droit, ou projet non actif) : lui seul rend l'enregistrement possible (`dirty` après ce geste) ; `:403` exports retirés tant
  qu'une version ancienne est montrée (ils partent de la dernière version rangée, refusée) ; `:195`, `:541` la phrase disparaît
  après un enregistrement ; `:348` échec total sur un format plus récent : phrase propre, pas « aucune version… valide ».
  Version affichée : « version N-1 (la dernière est la N) ».
- e2e `schemas-t2-carte-reliee.spec.ts` : nouvel essai « format plus récent » (version 2 écrite au format 2 avec des champs
  inconnus, relevée par `documents.syncExternal`) : phrase dite, `data-dirty` faux, ni Enregistrer, ni Repartir, ni export ;
  Alt + N et Ctrl + S sans effet ; changer d'onglet et Fermer n'ouvrent aucune fenêtre ; versions toujours `[1, 2]`, fichier de
  la version 2 identique octet pour octet au JSON écrit. Essai « contenus hostiles » adapté : lecture seule, puis « Repartir de
  cette version », puis version 4. **Rouge** (produit d'avant, `src/` mis de côté puis reconstruit) : 2 échoués, 2 réussis —
  le premier constat qui échoue est la phrase : l'ancien produit disait « La version 2 n’est pas un schéma valide : la version
  1… Enregistrer fera la version 3… » pour la version au format 2. **Vert** ensuite : 4 réussis.

**2. Mineurs.**
- Garde de sortie en lecture seule — **fait** : `DiagramEditor.tsx:213` `useDirtyGuard(…, readOnly ? undefined : save)` ;
  `draftPending` est faux en lecture seule. La fermeture de la fenêtre (`WorkspaceLayout.tsx:409`) ne propose « Enregistrer »
  que si chaque garde a `save`. Pas d'essai rouge propre à ce point : le seul chemin vers « modifié + lecture seule » était
  l'ouverture d'une version ancienne, couverte par l'e2e ci-dessus.
- « Enregistrer » actif pendant la saisie d'un libellé — **fait** : `DiagramEditor.tsx:376`
  `disabled={!(dirty || draftPending) || busy}`. e2e `schemas-t2-carte.spec.ts` : après la version 2, saisir un libellé sans
  Entrée → bouton actif ; Échap → inactif, libellé inchangé. **Rouge** (seule la ligne d'avant remise, produit reconstruit) :
  l. 180 « Expected: enabled, Received: disabled ». En le passant au vert, l'essai a montré un **défaut de plus** : Échap
  déplaçait le focus et la perte du focus **validait** le libellé qu'Échap devait abandonner (l. 182 « Expected: disabled,
  Received: enabled »). Corrigé : `labelAbandoned` (`DiagramEditor.tsx:91`, `:499`), la perte du focus causée par Échap ne
  valide rien. Vert ensuite.
- Réduction du PNG seulement si le facteur 1 ne tient pas — **fait** : `src/core/diagrams/png.ts:100` (bornes de côté **et**
  de surface, les mêmes que l'écran) ; commentaire de `PNG_MAX_PIXELS` corrigé ; message de refus du service
  (`diagram-export.ts:112`) : « ou, pour un dessin plus grand que les bornes, une réduction de 1/2 à 1/64 ».
- Phrase « trop grand… SVG ou PDF » seulement pour un refus de taille ou de dimensions — **fait** : `png.ts:37` `tooLarge`
  marque ces deux refus `details.reason = 'png_too_large'` ; `png-export.ts:27` `pngRefusalSentence` n'ajoute la phrase qu'à
  eux (pas à « PNG altéré », ni au désaccord avec le dessin) ; `ExportActions.tsx:66`. Plus aucune lecture du texte du message.
- `PNG_REDUCED` cite la borne de surface — **fait** : `png-export.ts:19` (« … 16 384 points de côté et 67 108 864 points de
  surface »). e2e `schemas-t4-exports` mis à jour.
- T2b, `apply` avec sa base — **fait** : `task-from-branch-run.ts:107` `unsavedLink(result, base, nodeId)` rend l'opération
  **et** sa base (le modèle fondu) ; `TaskFromBranch.tsx:62` `apply(link.op, link.base)` ; type `apply(op, base?)` dans
  `EditorExtras.nodeActions`. Rouge par l'essai unitaire (fonction absente) ; à l'écran, toujours pas d'essai rouge
  constructible (voir relance 1 : le clic fait perdre le focus au champ, qui valide d'abord).
- `schemas-t1-modele.test.ts` : « version 2 » et « version 7 » attendent désormais « écrit par une version plus récente » ;
  « version 0 » ajoutée (toujours « Version de format inconnue »). Changement voulu.
- Guide (`docs/guide/04-projets-vues.md`, ma section « Les schémas », +15 −7) : version ancienne en lecture seule et geste
  « Repartir de cette version », format plus récent, Échap, Enregistrer pendant la saisie, bornes du PNG réduit.

**Essais nouveaux.** `tests/unit/schemas-r2-format-png.test.ts` (6) et `tests/unit-web/schemas-r2-ouverture.test.ts` (7).
**Rouge** : « Tests 12 failed | 1 passed (13) » (l'essai « dessin plus grand que les bornes : réduction admise » passait déjà ;
gardé en garde). **Vert** : « Tests 13 passed (13) » (après correction d'un essai qui attendait une espace ordinaire là où
`fr-FR` écrit une espace insécable).

**Mutations (une à la fois, fichier rétabli après chacune) : 9 lancées, 9 tuées** (une survivante d'abord — format non entier
admis par `newerDiagramFormat` — tuée après ajout de l'assertion `newerFormat: 2.5`) : pas de refus « plus récent » ; refus de
taille non marqué ; réduction admise pour un dessin qui tient ; renvoi SVG/PDF ajouté à tout refus ; format plus récent de la
dernière version oublié ; phrase « plus récente » jamais dite ; lien rejoué alors qu'il est enregistré. Les correctifs de
l'éditeur (pas d'état modifié, geste Repartir, Enregistrer pendant la saisie, Échap) sont tués par les e2e rouges ci-dessus.

**Commandes exécutées (décomptes recopiés de la sortie).**
- Conteneur sans `node_modules` : `npm ci --ignore-scripts`, puis `node install.js` d'Electron et `npm rebuild` (« rebuilt
  dependencies successfully »).
- Début : `npm run typecheck` : passe. `node scripts/controle/check-overlaps.mjs --statique --chantier SCHEMAS` : Bloquants
  nouveaux (0), Bloquants déjà connus (registre) (0), À examiner par la revue (2), Informations (1) ; « Verdict : aucun
  chevauchement trouvé ».
- `npx vitest run` sur 47 fichiers (tous les `schemas-*`, les essais qui lisent le guide, l'impression ou la garde
  d'inventaire) : « Test Files 47 passed (47) », « Tests 562 passed (562) ».
- `node scripts/build.mjs` : « Build terminé : dist/ (66 paquets regroupés… ».
- `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur les cinq `schemas-*` (`--trace off`) : « 9 passed ».
- Fin : `npm run typecheck` : passe ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ;
  `npm run licenses` : passe ; `check-overlaps --statique --chantier SCHEMAS` : 0 bloquant nouveau, 0 connu, 2 « à examiner »
  (UC-21, UC-16 partagés), 1 information (CH-131) ; « Verdict : aucun chevauchement trouvé ».
- Non lancés : la suite complète (`npm test`), la suite e2e complète ; aucun essai sous Windows ni sur l'application empaquetée.

**Fichiers.** Nouveaux : `tests/unit/schemas-r2-format-png.test.ts`, `tests/unit-web/schemas-r2-ouverture.test.ts`. Modifiés
(mes fichiers) : `src/core/diagrams/{model.ts,png.ts}`, `backend/modules/documents/diagram-export.ts`,
`features/diagrams/{DiagramEditor.tsx,ExportActions.tsx,TaskFromBranch.tsx,open-latest-valid.ts,png-export.ts,task-from-branch-run.ts}`,
`tests/e2e/schemas-t2-carte.spec.ts`, `schemas-t2-carte-reliee.spec.ts`, `schemas-t4-exports.spec.ts`,
`tests/unit/schemas-t1-modele.test.ts`. Partagé : `docs/guide/04-projets-vues.md` (dans ma section).

**Limites et points ouverts.** Un format plus récent ne se lit pas ici : la personne doit mettre l'application à jour (rien
n'est converti). Un schéma dont **toutes** les versions récentes sont d'un format plus récent ne s'ouvre pas (phrase dite). Le
geste « Repartir de cette version » masque, par choix explicite de la personne, une dernière version simplement non valide
(elle reste dans l'onglet « Documents »). Pas d'essai rouge à l'écran pour la base de `apply` en T2b ni pour la garde en
lecture seule seule. L'intégration sur le produit assemblé reste à faire par l'orchestrateur.

### 2026-11-27 — annonce de la coordination (P-6, D-274, TB-3 du tableau blanc)

- TABLEAU-BLANC, étape TB-3, intégrée dans `integ-d274b` (demande TB-D14) : passages recopiés du journal de TB-3. *(Orchestrateur, moment C, D-274.)*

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
