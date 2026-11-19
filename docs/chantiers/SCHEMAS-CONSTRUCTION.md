# SCHEMAS — Schémas au choix — carte d'idées (libre ou reliée aux tâches), procédure (tableau blanc maison : chantier TABLEAU-BLANC)

- **Branche** : `claude/schemas`
- **UC** : UC-16, UC-21 (demande D7 de l'étude : aucun UC ne décrit les schémas ; vérifié le 2026-11-19 dans `docs/USE_CASES.md` :
  aucun des mots « schéma », « carte d'idées », « carte mentale », « tableau blanc » ; « diagrammes » n'y figure qu'au sujet des
  formats Visio d'UC-23, R-20. **Rattachement décidé par la coordination (D-258) : UC-16 et UC-21**)
- **État** : prévu — moment A du 2026-11-19 (D-258) ; passe à « actif » au lancement de la session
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

## Questions au propriétaire

1. **Mention « React Flow » à l'écran** : la garder, la retirer (licence MIT : rien ne l'impose ; les auteurs demandent un
   abonnement à qui la retire, sans en faire une condition), ou s'abonner ? **Proposition prudente appliquée en attendant** :
   la mention reste, sans abonnement, avec un libellé français (`aria-label` traduit), et un clic n'ouvre rien ; `proOptions`
   n'est pas employé.

## Journal

2026-11-19 — fiche écrite au moment A (D-258).

2026-11-19 — fiche corrigée après la relecture indépendante du moment A (« à corriger avant lancement ») : tableau blanc
sorti vers TABLEAU-BLANC, niveau 3, UC décidés, T2b, B1, B2, I4 à I10, mineurs.
