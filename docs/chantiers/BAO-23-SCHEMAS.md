# BAO-23 — Schémas au choix : carte d'idées, tableau blanc, procédure — étude

- **Branche** : `claude/bao-23-schemas`
- **UC** : UC-16, UC-21 (à préciser)
- **État** : actif — étude écrite le 2026-11-18, en attente de relecture par l'orchestrateur (aucune construction)
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen
- **Mission** : Le propriétaire a répondu le 2026-11-18 (D-255) pour les schémas : « si possible les 3 laisser le choix
  a l'utilisateur ». Les trois types sont : la carte d'idées (et le découpage du projet), le tableau blanc libre, le
  schéma de procédure. **Chantier d'ÉTUDE seulement : aucun code produit, aucune dépendance ajoutée.** Avant toute
  construction, étudier et écrire :
  - la brique retenue par type, ou une seule brique pour les trois ;
  - la licence exacte de chaque candidat, lue sur le paquet réel, et sa compatibilité avec un produit propriétaire ;
  - la sécurité : aucun accès réseau, aucun script venu d'un fichier ;
  - le stockage dans l'espace, la réplication entre postes ;
  - l'export (SVG, PNG, PDF), l'impression, l'accessibilité, le poids ;
  - le découpage en tranches de construction ;
  - les questions au propriétaire.

  Livrable : le document d'étude `docs/conception/SCHEMAS_2026-11-18.md`, relu par l'orchestrateur avant toute
  construction.

## Résultats attendus

- `docs/conception/SCHEMAS_2026-11-18.md` écrit, en phrases courtes. Chaque affirmation porte sa marque : [V] vérifié
  (avec la commande ou le fichier lu), [H] hypothèse, [P] proposition.
- Un tableau par type de schéma : candidats, version exacte, licence lue (fichier et empreinte), verdict, poids, réseau,
  accessibilité.
- Une comparaison « une brique par type » contre « une seule brique pour les trois ».
- Un découpage en tranches (fichiers probables, essais, e2e), sans attribution : l'orchestrateur attribue.
- Des questions au propriétaire limitées aux vrais choix.
- Aucun fichier du produit modifié ; `package.json` et `package-lock.json` intacts (preuve : `git diff --stat` de la branche).

## Fichiers attribués (seuls modifiables)

- `docs/conception/SCHEMAS_2026-11-18.md`
- `docs/chantiers/BAO-23-SCHEMAS.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

(aucun) — l'étude ne touche aucun fichier partagé. `docs/conception/BRIQUES_LIBRES_2026-11-18.md` (BAO-0, clos) se lit
seulement ; un complément à y porter va en demande.

## Passages bornés

(aucun) — aucun fichier d'une autre zone n'est modifié. Les fichiers cités dans les précisions ci-dessous se lisent
seulement.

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

## Précisions du moment A pour BAO-23

**Nature du chantier.** Étude seulement. Les règles d'essai (rouges d'abord, mutations, e2e) ne s'appliquent pas : il
n'y a aucun code. Vérification de fin : `git diff --stat claude/scr-integration...HEAD` ne montre que les deux fichiers
attribués.

**Point de départ (à reprendre, pas à refaire).** `docs/conception/BRIQUES_LIBRES_2026-11-18.md` (BAO-0) :
- § 2.3, l. 123-137 : Excalidraw 0.18.1 (« à faire relire »), tldraw 5.6.1 (« écarté », licence non lue), React Flow
  `@xyflow/react` 13.0.2 + `@dagrejs/dagre` 3.1.3 (« adoptable »), Mind Elixir 6.0.3 (« adoptable »), bpmn-js 18.33.0
  (« à faire relire », clause du filigrane), elkjs (« écarté », EPL-2.0 ou GPL-3.0).
- § 2.0, l. 51-84 : cadence des versions (React Flow 13 publié le 2026-11-17 : version majeure toute neuve).
- § 4, l. 199-236 : points juridiques (bpmn-js point 1 ; Excalidraw point 2 : `pako`, `khroma`, `dompurify`, 17 alertes
  `npm audit` dont 15 « high » ; Apache-2.0 point 6 : `NOTICE` à livrer ; tldraw point 8).
- Annexe, l. 261-321 : commandes exécutées, empreintes des fichiers `LICENSE` lus (bpmn-js `5788cf8b…`,
  `@xyflow/react` `023119ac…`, tldraw `4575c729…`).

Ne recopie pas ces tableaux : cite-les et complète ce qui manque. Ce qui manque à BAO-0 : la licence tldraw jamais lue ;
la clause bpmn-js face à un produit propriétaire diffusé ; le stockage, la réplication, l'export, l'impression ; le
choix « une brique ou trois » ; la sécurité des fichiers ouverts (scènes, cartes, diagrammes reçus d'un autre poste).

**Paquets réels.** Télécharge-les par `npm pack <paquet>@<version exacte>` dans un dossier jetable **hors du dépôt**
(répertoire temporaire de la session), un dossier vide par paquet ; n'exécute aucun script du paquet (pas de
`npm install` dans le dépôt, `--ignore-scripts` partout ailleurs). Lis les fichiers `LICENSE`, `package.json` (champ
`license`), `NOTICE`, et note l'empreinte SHA-256 de chaque texte lu. Pour classer une expression SPDX, lis la règle du
produit `isPermissive` (`scripts/licences-lib.mjs`, l. 76) ; ne la réécris pas, ne la modifie pas (règle CH-12).
- **tldraw** : le texte de sa licence n'est pas dans le paquet (lien seul). Si le texte reste inaccessible, écris
  « licence non lue » ; n'affirme rien sur ses conditions.
- **bpmn-js** : clause du filigrane (texte en annexe de BAO-0). Écris ce qu'elle impose à l'écran, à l'export (SVG, PNG,
  PDF) et à l'impression. La compatibilité juridique avec un produit propriétaire reste **à faire relire** par un
  humain : tu ne la tranches pas.
- **Excalidraw** : redis les alertes `npm audit` sur la version du jour ; les polices et leurs licences (OFL-1.1
  probable, non lue) ; le réglage local `EXCALIDRAW_ASSET_PATH`.

**Sécurité (points d'appui).**
- Politique de contenu de la fenêtre : `src/renderer/index.html`, l. 5-8 (`script-src 'self'`, `img-src 'self' data:`,
  `font-src 'self' data:`, `connect-src 'self'`, `frame-src 'none'`). Pour chaque brique : dit-elle `blob:`, un
  travailleur (`worker-src`), `eval`, une police distante ? Toute ouverture de cette politique est une **demande**
  (fichier de COORD), jamais un choix de l'étude.
- Contrôle après regroupement : `scripts/bundle-net.mjs` (paquets regroupés sous licence permissive, portées
  `LAYER_EXTERNAL` et `SCOPED_EXTERNAL` de `scripts/dependency-scopes.mjs`). Indique la portée qu'il faudrait (couche
  `renderer`, fichiers précis).
- Fichiers ouverts : liste ce qu'un fichier de schéma peut porter et qu'il faut refuser ou neutraliser : HTML dans un
  nœud (Mind Elixir : champ HTML brut [H], à vérifier), liens, images incrustées, cadres intégrés (Excalidraw :
  `embeddable` [H]), XML externe (bpmn-js, lecture `moddle` [H]), texte Mermaid. Rien n'est affirmé sans lecture du
  code du paquet.

**Stockage et réplication (points d'appui).**
- Aucune hiérarchie d'éléments aujourd'hui : `Item` n'a pas de parent (`src/core/contracts/entities.ts`, l. 372-403) ;
  l'import MS Project aplatit. Le « découpage du projet » en carte d'idées dépend donc de BAO-2 (sous-tâches et WBS,
  relevé `docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md`, l. 31), chantier non lancé. Étudie les deux voies : carte
  libre (dessin seul) ou carte reliée aux éléments (création d'éléments depuis les branches) ; ne propose aucune
  modification du noyau.
- Voies de rangement à comparer : schéma rangé comme un document de l'espace (fiche, versions, fichier ; réplication
  `UC42.replication-documents`, registre l. 703) ou schéma propre au projet (table nouvelle, à inscrire aux inventaires
  ci-dessous). Le partage avec l'équipe est **en pause** (D-214, D-253) : la réplication s'étudie, elle ne se construit
  pas ; rien dans `src/backend/modules/sync/**` ni `src/core/sync/**`.
- Inventaires qu'une construction future devra tenir (à citer dans les tranches, pas à modifier ici) :
  `src/backend/modules/sync/recovery-fields.ts`, `tests/integration/recovery-fields-inventory.test.ts`,
  `tests/integration/f3b-garde-inventaire.test.ts`, `tests/unit/migrations-frozen.test.ts` (toute table nouvelle =
  migration nouvelle, jamais une migration figée modifiée), `tests/integration/connectors-portees.test.ts`, catalogue des
  droits `src/core/access/catalog.ts` (entrées dans un bloc commenté au nom du chantier, aucun groupe nouveau dans
  `ACCESS_GROUPS`).

**Export et impression (aides communes à réutiliser, règle CH-12).**
- PDF : chemin unique `webContents.printToPDF` (décision Q-23) : `src/core/documents/print-html.ts` (HTML autonome,
  `PRINT_CSP` l. 41 : `img-src 'none'`, donc une image `data:` est refusée ; un SVG en ligne passe [H], à vérifier),
  `src/backend/app/print-gate.ts`, `src/main/print-host.ts`. `PrintDocument` ne porte que des tables : une figure
  demanderait un ajout au contrat de ce fichier (demande, pas un choix de l'étude). Voir aussi l'export PDF du planning
  (PLAN-PDF, `UC16.planning-pdf`, registre l. 822) : même chemin, à ne pas dupliquer.
- SVG : échappement par `escapeXml` (`src/core/documents/xml.ts`, l. 176). Exemple d'écrivain pur de graphe :
  `src/core/formats/vsdx-writer.ts` (graphe des dépendances en Visio, `UC21.export-graphe`, registre l. 493). Dis si un
  schéma de procédure peut aussi sortir en `.vsdx` par cet écrivain.
- PNG : dis quelle brique le produit sans réseau ni fenêtre cachée nouvelle.

**Accessibilité.** Reprends les mesures de BAO-0 (axe : Excalidraw, bouton sans nom « critical » ; React Flow,
libellés en anglais ; Mind Elixir, bpmn-js : aucune alerte). Ajoute : parcours au clavier seul, lecture d'écran
(équivalent textuel du schéma : liste ou plan), contraste en thème clair et sombre (UI-SOMBRE intégré).

**Pièges.**
- React Flow : mention à l'écran retirable par `proOptions`, abonnement **demandé** sans être une condition (BAO-0) :
  écris les deux faits, ne tranche pas.
- React Flow 13 publié la veille de BAO-0 : dis s'il faut épingler une 12.x.
- Mind Elixir est impératif (hors React) : dis comment il se monte dans un composant React sans fuite.
- La méthodologie Exempleville n'est jamais une règle du noyau ; `Expression_Besoin` ne revient pas.
- N'écris pas « adopté » : l'adoption est une décision de l'orchestrateur et du propriétaire.

**Autres chantiers de la vague (D-256) à ne pas recouvrir.**
- BAO-20 (éditeur riche Lexical) : stockage d'un contenu riche dans l'espace. Si les deux études proposent un rangement
  commun, écris-le en demande ; ne lis pas sa branche comme une décision.
- BAO-3 (Gantt) et BAO-6 (graphiques) : export et impression de figures par le même chemin PDF ; aucune aide commune
  ne se crée dans l'étude.
- UI-FRISE (contraste des barres de frise) : rien à toucher.
- Aucun essai d'un autre chantier n'est concerné : l'étude ne change aucune liste figée.

## Demandes au coordinateur

Détail et contexte : `docs/conception/SCHEMAS_2026-11-18.md`, § 12. Aucune n'est exécutée par l'étude.

- **D1** — Politique de contenu (`src/renderer/index.html`) : Excalidraw contient `new Function` et WebAssembly (découpage
  des polices) ; si un essai prouve qu'il les exige, choisir entre ouverture (`wasm-unsafe-eval`) et export dégradé.
  Proposition de l'étude : ne pas ouvrir.
- **D2** — `SHIPPED` (`scripts/licences-lib.mjs`) et `SCOPED_EXTERNAL` (`scripts/dependency-scopes.mjs`) : portées par
  dossier (`renderer/components/diagram/`, `renderer/components/whiteboard/`) ; exceptions bornées `pako`, `khroma`,
  polices OFL-1.1 (Excalidraw, `bpmn-font`).
- **D3** — Contrat des documents : méthode d'enregistrement d'un contenu venu de la fenêtre (type « schéma »), bornée,
  validée, versionnée ; aujourd'hui les méthodes d'entrée ne prennent qu'un `sourcePath`.
- **D4** — Rangement commun avec BAO-20 (éditeur riche) si son étude range aussi un contenu de fenêtre en document.
- **D5** — `PrintDocument` (`src/core/documents/print-html.ts`) : figure SVG en ligne produite par le noyau ; à partager
  avec BAO-3 et BAO-6.
- **D6** — `src/core/formats/vsdx-writer.ts` : positions et formes facultatives (additif), si la procédure doit garder sa
  disposition en `.vsdx`.
- **D7** — UC : aucun UC ne décrit les schémas ; rattachement à UC-16 / UC-21 à découper au registre ou UC nouveau.

## Questions au propriétaire

Posées par l'étude (`docs/conception/SCHEMAS_2026-11-18.md`, § 11) ; rien n'est décidé :

1. Tableau blanc (Excalidraw : 2,6 Mio, 12 alertes `npm audit` à corriger, licences à relire) : le veut-on, ou
   seulement carte d'idées et procédure ?
2. Carte d'idées : composant commun avec la procédure (React Flow, proposé) ou carte « classique » toute faite
   (Mind Elixir) ?
3. Procédure : schéma simple (proposé) ou BPMN normé (bpmn-js, filigrane bpmn.io permanent, relecture juridique) ?
4. Carte reliée aux tâches : libre d'abord puis liaison après BAO-2, ou liaison « désigne l'élément » dès le début ?
5. Mention « React Flow » à l'écran : garder, retirer (MIT, abonnement seulement demandé), ou s'abonner ?

tldraw n'est pas posé : licence non lue, clé de production et appel réseau dans son code (étude § 3.1).

## Journal

2026-11-18 — fiche écrite au moment A (D-256).

2026-11-18 — étude écrite (session BAO-23).
- **UC visés** : UC-16, UC-21 (rattachement à préciser, demande D7).
- **Fichiers modifiés** : `docs/conception/SCHEMAS_2026-11-18.md` (nouveau), `docs/chantiers/BAO-23-SCHEMAS.md` (cette
  fiche). Aucun fichier du produit, aucun fichier partagé ; `package.json` et `package-lock.json` intacts. Preuve :
  `git fetch origin claude/scr-integration && git diff --stat FETCH_HEAD...HEAD` → ces deux fichiers seuls (557 lignes
  ajoutées, 4 retirées).
- **Contrôle** : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-23` avant le premier changement et à
  la fin → 0 bloquant ; 2 « À examiner » `UC_PARTAGE` (UC-16, UC-21), déjà connus de BAO-0.
- **Sources lues** : paquets `npm pack` hors du dépôt, `--ignore-scripts` : `bpmn-js` 18.33.0, `diagram-js` 15.30.1,
  `bpmn-moddle` 10.3.1, `saxen` 11.2.0, `bpmn-font` 0.13.0, `@xyflow/react` 13.0.2 et 12.12.1, `@xyflow/system`
  1.0.0, `@dagrejs/dagre` 3.1.3, `mind-elixir` 6.0.3, `@excalidraw/excalidraw` 0.18.1, `fuzzy` 0.1.3, `htm` 3.1.1,
  `tldraw` et `@tldraw/editor` 5.6.1 (fichiers `LICENSE`, `package.json`, code ; empreintes en annexe A-3 à A-11 de
  l'étude) ; `npm audit --omit=dev` sur fichiers de verrouillage (A-6) ; dans le dépôt, lecture seule : politique de
  contenu, `bundle-net.mjs`, `dependency-scopes.mjs`, `licences-lib.mjs`, `print-html.ts`, `timeline-print.ts`,
  `xml.ts`, `vsdx-writer.ts`, `entities.ts`, API des documents, `main.ts`, registre, BAO-0.
- **Résultats principaux** : aucune brique ne couvre bien les trois types ; proposition de deux briques (React Flow
  12.12.1 + dagre pour carte et procédure sur un modèle du produit ; Excalidraw pour le tableau blanc après relecture) ;
  Excalidraw : 12 alertes (9 « high ») ce jour, aucun fichier de licence, polices sans licence, `new Function` et
  WebAssembly, cadres intégrés par défaut ; bpmn-js : filigrane à l'écran seulement, absent de `saveSVG` ; tldraw :
  licence non lue (site refusé par le réseau de la session), clé de production et appel réseau dans son code ;
  Mind Elixir : champ HTML brut (`dangerouslySetInnerHTML`) à refuser à la lecture.
- **Limites** : aucun essai d'intégration ni de rendu (lecture de code seulement) ; poids repris de BAO-0 ; aucun avis
  juridique ; licences des polices non lues ; hypothèses à éprouver en tranche (export PNG par `canvas`, SVG en ligne
  sous `PRINT_CSP`, `validateEmbeddable`).
- **Décisions ouvertes** : questions 1 à 5 au propriétaire ; demandes D1 à D7 au coordinateur ; version épinglée de
  React Flow (12.12.1 proposée) et rangement (voie « document », proposé) à valider par l'orchestrateur ; clause
  bpmn.io et polices OFL-1.1 à faire relire par un humain.
- L'étude attend la relecture de l'orchestrateur ; aucune construction avant.
