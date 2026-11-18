# IMP-MPP — Import des fichiers .mpp de MS Project

- **Branche** : `claude/imp-mpp`
- **UC** : UC-06
- **État** : actif — session du 2026-11-18 (moment A, D-253) ; travail poussé sur `claude/imp-mpp`, à intégrer par l'orchestrateur
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen
- **Mission** : Lire les fichiers `.mpp` de MS Project. **Étape 1, avant tout code** : évaluer la licence de MPXJ (LGPL 2.1 annoncée) et de ses dépendances, l'écrire dans `docs/formats/MPP.md` ; adoption seulement comme composant **séparé, non modifié, facultatif**, lancé dans un processus à part, préparé sur le poste comme le lecteur Access (`npm run prepare:access`, JDK 21) — si un doute juridique reste, arrête-toi à l'étape 1 et écris la question au propriétaire. Étape 2 : lecture des tâches, dates, durées, jalons, dépendances (avec leur type et décalage, gardés dans des champs) et ressources vers l'assistant d'import existant ; refus clairs (fichier protégé, version inconnue, composant absent) ; aucun envoi réseau.

## Résultats attendus

`.mpp` lu par l'assistant d'import comme `.xml` et `.mpx` ; matrice des formats à jour ; composant préparable et absent sans gêne ; guide ch. 10.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/imports/mpp*.ts`
- `src/core/imports/mpp*.ts`
- `src/core/imports/formats-extra.ts`
- `scripts/prepare-mpp.mjs`
- `tests/unit/imp-mpp-*.test.ts`
- `tests/integration/imp-mpp-*.test.ts`
- `tests/e2e/imp-mpp-*.spec.ts`
- `tests/fixtures/imports/mpp/**`
- `docs/formats/MPP.md`
- `docs/chantiers/IMP-MPP-PROJECT.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- package.json (une ligne de script `prepare:mpp`)
- src/backend/modules/imports/service.ts (branche `.mpp` seulement, zone SEC)
- docs/guide/10-import.md (paragraphe `.mpp`)

## Règles de la session (communes aux chantiers de D-253)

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

## Précisions du moment A pour IMP-MPP

- L'évaluation de MPXJ est à toi seul (retirée de BAO-0) ; pars de `DEPENDENCIES.md` (vers les l. 185-197) et de
  `docs/analyse-2026-10-05-inventaire-bibliotheques.md` (vers la l. 95).
- Le refus actuel des `.mpp` est dans `src/backend/modules/imports/service.ts` (vers les l. 344-346, zone de la session SEC) :
  passage **borné à la branche `.mpp`**, annoncé. La déclaration du format est dans `src/core/imports/formats-extra.ts`
  (attribué) ; `src/core/imports/formats.ts` n'est **pas** attribué. Si `inventory.ts` ou `pieces.ts` doivent changer, demande.

## Précisions communes du moment A (revue indépendante du 2026-11-18)

- **Inventaires des écritures** (`tests/integration/recovery-fields-inventory.test.ts`, `tests/integration/f3b-garde-inventaire.test.ts`) :
  toute méthode nouvelle doit y être classée. Tu peux ajouter **les seules entrées de tes méthodes nouvelles** dans
  `src/backend/modules/sync/recovery-fields.ts` (passage borné, annoncé au journal) ; rien d'autre dans `sync/**`.
- **Catalogue des droits** `src/core/access/catalog.ts` : tes entrées dans un bloc commenté à ton nom de chantier, aucune
  ligne existante modifiée, **aucun groupe nouveau** dans `ACCESS_GROUPS` (la grille des droits est en pause).
- **Contrats** : par dérogation au § 7 de `docs/CONTRACTS.md` (D-253), seul le chantier à qui un contrat est attribué le
  modifie ; il écrit dans sa fiche le texte de sa ligne de journal, que l'orchestrateur verse au § 8 à l'intégration.
- `docs/formats/MATRICE.md` est **généré** : ne le modifie pas ; l'orchestrateur le régénère à l'intégration.
- **Feuilles de style** : aucune couleur codée en dur nouvelle ; seulement les variables de `src/renderer/styles.css`
  (le thème sombre, UI-SOMBRE, est intégré en dernier).
- Réutilise l'existant avant d'écrire : cherche la fonction voisine (aide unique, CH-12) et dis dans ton rapport ce que tu as repris.

## Demandes au coordinateur

- **IMP-MPP-1 (contrat `ImportSource.format`, `src/core/contracts/api/imports.ts`)** : ajouter la valeur `'mpp'`. En
  attendant, `loadMppTable` (`imports/service.ts`) déclare `format: 'mspdi'` (le nom du fichier garde `.mpp`) ; une fois
  la valeur ajoutée, remplacer ce seul `'mspdi' as const` par `'mpp' as const`. Ligne de journal proposée pour le § 8 de
  `docs/CONTRACTS.md` : « 2026-11-18 — IMP-MPP : `ImportSource.format` reçoit `'mpp'` (planning Microsoft Project
  binaire lu par le lecteur facultatif) ; ajout seul, aucune valeur retirée. »
- **IMP-MPP-2 (`src/renderer/features/imports/ImportWizard.tsx`)** : ajouter `mpp` aux extensions du filtre
  « planification » (l. 58) et traiter `format === 'mpp'` comme `mpx`/`mspdi` (l. 320 et 353, libellé « planning MS
  Project (.mpp) » dans `FORMAT_LABELS`). Aujourd'hui le `.mpp` n'est choisi qu'en tapant son nom ou par « Tous les
  fichiers » si le dialogue le propose, et s'affiche « XML de projet ».
- **IMP-MPP-3 (`tests/unit/formats-matrix.test.ts`, l. 360)** : le libellé épinglé de la case `mpp`/`imports`/`import`
  devient « partiel F2 — MPX et XML de projet ; MPP binaire seulement avec le lecteur facultatif préparé sur le poste
  (MPXJ 16.11.0, Java 21) » (libellé corrigé à la relance 1, constat I3) ;
  puis régénérer `docs/formats/MATRICE.md`. Proposition : une entrée « non éprouvée sur ce poste » pour le lecteur `.mpp`
  dans `OPTIONAL_COMPONENT_PROOFS` (même règle qu'Access, `PROJECT_OS_REQUIRE_MPP=1`) avant d'ajouter
  `tests/integration/imp-mpp-import.test.ts` aux `proofs` de la déclaration (non ajouté : la case serait « manquante »
  sur un poste sans composant).
- **IMP-MPP-4 (`src/core/formats/inventory.ts`, l. 104)** : la note « MPP binaire non pris en charge » devient « MPP
  binaire par le lecteur facultatif (MPXJ, Java 21) ».
- **IMP-MPP-5 (documents, `src/backend/modules/documents/service.ts` l. 2942)** : l'aperçu d'une **pièce** `.mpp` dit
  toujours « non pris en charge » ; il pourrait reprendre `readMpp` (hors mission de la fiche, à décider).
- **IMP-MPP-6 (aide unique, CH-12)** : `javaExecutable` et `javaEnvironment` sont recopiés de `imports/access.ts`
  (non exportés) ; proposition : les sortir dans `src/backend/util/` pour les deux lecteurs.
- **IMP-MPP-7 (recette)** : préparer le lecteur `.mpp` dans les recettes qui préparent Access
  (`NODE_USE_ENV_PROXY=1 npm run prepare:mpp -- --echantillons`, puis `PROJECT_OS_REQUIRE_MPP=1`) ; e2e FIN-D et W3-6
  (« faux `.mpp` refusé ») restent justes avec ou sans composant (constaté), mais leur commentaire « non pris en charge »
  décrit désormais un faux fichier ou un poste sans lecteur.
- **IMP-MPP-8 (`docs/DEPENDENCIES.md`, règle d'adoption 4)** : consigner la revue de MPXJ comme celle du lecteur
  Access (section « Lecteur .mpp — revue du 2026-11-18 ») : MPXJ 16.11.0, LGPL-2.1-or-later ; dépendances retenues
  Apache-2.0 (POI 5.5.1, commons-io 2.21.0, commons-collections4 4.5.0, commons-math3 3.6.1, SparseBitSet 1.3,
  log4j-api 2.24.3, commons-codec 1.20.0, rtfparserkit 1.16.0) ; composant **facultatif, non distribué** (préparé sur le
  poste, `npm run prepare:mpp`), donc hors liste `SHIPPED` de `scripts/check-licenses.mjs` ; alternatives : XML de
  projet et MPX déjà lus sans dépendance ; écarter MPXJ (Q1, option c). Détail : `docs/formats/MPP.md`, § 1.
- **Fichiers partagés, ajouts annoncés** : `package.json` (ligne `prepare:mpp` ; la virgule ajoutée en fin de la ligne
  `prepare:access` est la seule retouche d'une ligne existante, imposée par JSON) ; `src/backend/modules/imports/service.ts`
  (zone SEC : imports de `mpp`, champs `mppReads`/`currentMpp`, méthodes `prepareMpp`/`loadMppTable`, une ligne dans
  `prepareDatabase`, `loadTable` et `analyse` ; seule la branche `.mpp` de `readSource` est remplacée) ;
  `docs/guide/10-import.md` (section « Importer un planning Microsoft Project `.mpp` »).

## Questions au propriétaire

- **IMP-MPP-Q1 (licence, diffusion)** : le lecteur n'est préparé que sur le poste (comme Access) et n'entre pas dans
  l'installateur. Faut-il le livrer dans l'installateur (`resources/mpp`) ? Cela ferait de Project OS un distributeur de
  MPXJ (LGPL-2.1) : texte, source et remplaçabilité sont déjà prêts dans le composant, mais la LGPL § 6 demande aussi de
  permettre l'ingénierie inverse de l'« œuvre qui utilise la bibliothèque » (la passerelle seule, ou le produit ?) ; avis
  juridique à prendre avant toute diffusion (`docs/formats/MPP.md`, § 1.3). **Point ajouté (relance 1, I1)** : la
  remplaçabilité n'est **pas** prête : le lecteur fige les empreintes des neuf JAR (`MPP_LIBRARY_HASHES`,
  `src/backend/modules/imports/mpp.ts`) et refuse un MPXJ modifié, ce qui empêche la remplaçabilité exigée par la LGPL
  § 6 en cas de livraison ; il faudrait alors un moyen documenté d'employer un MPXJ modifié, à arbitrer avec la sécurité
  du composant. Options : (a) rester « préparé sur le
  poste » ; (b) livrer après avis juridique ; (c) écarter MPXJ.
- **IMP-MPP-Q2 (fichiers d'essai, R-44)** : les cinq fichiers `.mpp` d'essai du projet MPXJ portent des noms réels dans
  leurs propriétés (auteurs « Wade Golden », « Jon Iles », « Davis Langdon », société « Steelray Software ») ; ils sont
  téléchargés à empreinte épinglée dans `build/mpp-echantillons`, **pas versionnés**. Les versionner sous
  `tests/fixtures/imports/mpp/` (comme R-45 pour libvisio) ? Options : (a) les versionner tels quels ; (b) garder le
  téléchargement épinglé.

## Journal

- 2026-11-18 : fiche écrite et chantier lancé par l’orchestrateur (D-253).
- 2026-11-18 (session IMP-MPP) :
  - **UC couverts** : UC-06 (lecture des `.mpp` par l'assistant d'import, lecteur facultatif). Non clos : produit
    assemblé non vérifié (intégration à faire), demandes IMP-MPP-1 à 7 et questions Q1, Q2 ouvertes.
  - **Étape 1 (licence)** : MPXJ 16.11.0 LGPL-2.1-or-later (POM, `LICENSE` du tag, en-têtes lus) ; dépendances retenues
    toutes Apache-2.0 ; aucune GPL/AGPL dans l'arbre (`mvn dependency:tree`). Doute restant limité à la **diffusion** dans
    l'installateur → Q1 ; étape 2 conduite dans le seul mode « préparé sur le poste » (`docs/formats/MPP.md`).
  - **Fichiers créés** : `scripts/prepare-mpp.mjs`, `src/core/imports/mpp.ts`, `src/backend/modules/imports/mpp.ts`,
    `docs/formats/MPP.md`, `tests/unit/imp-mpp-table.test.ts`, `tests/integration/imp-mpp-lecteur.test.ts`,
    `tests/integration/imp-mpp-import.test.ts`, `tests/e2e/imp-mpp-import.spec.ts`,
    `tests/fixtures/imports/mpp/resultat-synthetique.json`. **Modifiés** : `src/core/imports/formats-extra.ts` (case `mpp`),
    cette fiche ; partagés (ajouts annoncés ci-dessus) : `package.json`, `src/backend/modules/imports/service.ts`,
    `docs/guide/10-import.md`.
  - **Repris (CH-12)** : `mspdiTaskTable`/`mspdiResourceTable` (table du XML de projet), `joinBounded` et
    `PLANNING_LIMITS` (`mpx.ts`), `runExternal`, `runInWorkDirectory`, `readBoundedFile`, `sha256`, `appIsPackaged`, et la
    conduite de `prepare-access.mjs`/`imports/access.ts` (préparation épinglée, témoin, copies privées) ; détection de Java
    recopiée (IMP-MPP-6).
  - **Rouge d'abord** (code d'avant, nouveaux essais) : `3 failed (3)`, `6 failed (6)` — modules `mpp` introuvables pour
    l'unitaire et le lecteur ; l'import : `PosError { code: "UNSUPPORTED" }` (refus FIN-D) au lieu de la lecture.
  - **Vert** : `npx vitest run tests/unit/imp-mpp-table.test.ts tests/integration/imp-mpp-lecteur.test.ts
    tests/integration/imp-mpp-import.test.ts` → 3 fichiers, **25 réussis**, 0 échec, 0 ignoré (composant et
    échantillons préparés). `npx vitest run tests/integration/imports tests/unit/imports` → 23 fichiers réussis,
    1 ignoré ; 253 réussis, 75 ignorés (Access, ODB non préparés ici), 0 échec. `recovery-fields-inventory`,
    `f3b-garde-inventaire`, `imports-formats-extra`, `fin-d-mpp-piece` → 44 réussis. `npm run typecheck` et
    `npm run lint:boundaries` → conformes. `node scripts/build.mjs` → réussi ; `PROJECT_OS_REQUIRE_ACCESS=1 node
    scripts/run-e2e.mjs` : `imp-mpp-import.spec.ts` (avec `PROJECT_OS_REQUIRE_MPP=1`) **réussi**,
    `fin-d-mpp-non-pris-en-charge.spec.ts` et `w3-6-imports.spec.ts` **réussis** composant présent, FIN-D **réussi**
    composant retiré.
  - **Échecs connus** : `tests/unit/formats-matrix.test.ts` → 3 échecs : (1) ONE et ODB non préparés dans ce conteneur
    (échoue aussi sans mes changements, constaté), hors de ce chantier ; (2) libellé épinglé l. 360 et (3) `MATRICE.md`
    périmé : **causés par cette branche** (case `mpp` changée), corrigés par la demande IMP-MPP-3 que l'orchestrateur
    applique à l'intégration (reclassé à la relance 1). `tests/unit/formats-pieces.test.ts` : un échec ONE (lecteur OneNote non
    construit ici), sans lien.
  - **Mutations tuées (4)** : M1 décalages vidés dans `mppTaskTable` → 2 échecs unitaires ; M2 passerelle construite
    avec `setRespectPasswordProtection(false)` → l'essai « fichier protégé » échoue ; M3 ligne `currentMpp` retirée
    d'`analyse` → 5 échecs d'intégration ; M4 contrôle des empreintes retiré → l'essai « composant altéré » échoue.
    Code rétabli après chaque mutation (diff vérifié, composant repréparé).
  - **Aucun envoi réseau** : `strace -f -e trace=connect,sendto,sendmsg,bind` sur trois lectures → aucune connexion hors
    `nscd` local ; lecture réussie sous `unshare -rn`.
  - **Contrôle des chevauchements** : `node scripts/controle/check-overlaps.mjs --statique --chantier IMP-MPP` avant le
    premier changement et à la fin → « aucun chevauchement trouvé », 4 points « à examiner » connus (attribution double
    SEC/IMP-MPP sur `imports/**`, `formats.ts` non attribué, UC-06 partagé).
  - **Limites** : installateur sans lecteur (Q1) ; Windows et Microsoft Project non qualifiés ; calendriers, coûts,
    champs personnalisés, sous-projets non importés ; liens importés comme texte ; format déclaré `mspdi` (IMP-MPP-1) ;
    dossier de travail resté signalé au journal du poste seulement ; filtre du dialogue sans `.mpp` (IMP-MPP-2).

- 2026-11-18 (**Relance 1**, suites de la relecture adverse « à corriger ») — branche `claude/imp-mpp`. UC-06 toujours
  non clos : produit assemblé non vérifié (intégration à faire), demandes IMP-MPP-1 à 8 et questions Q1, Q2 ouvertes.
  Réponse de l'orchestrateur : Q1 et Q2 restent au propriétaire ; lecteur « préparé sur le poste », fichiers d'essai
  téléchargés et épinglés.
  - **I1 (fait)** : phrase « le JAR de MPXJ peut être remplacé par une version modifiée compatible » retirée de l'avis
    de tiers, remplacée par « ses empreintes sont figées par Project OS (voir docs/formats/MPP.md, § 1.3) »
    (`scripts/prepare-mpp.mjs:161` ; avis régénéré dans `build/mpp`, « remplacé » absent, constaté) ; § 1.3 de
    `docs/formats/MPP.md:56,60-68` : « remplaçable » retiré des précautions, point « Remplaçabilité non assurée »
    (empreintes figées → refus d'un MPXJ modifié → remplaçabilité de la LGPL § 6 non assurée en cas de livraison) ;
    point ajouté à IMP-MPP-Q1 (section « Questions au propriétaire »).
  - **I3 (fait)** : libellé `partial` « MPX et XML de projet ; MPP binaire seulement avec le lecteur facultatif préparé
    sur le poste (MPXJ 16.11.0, Java 21) » (`src/core/imports/formats-extra.ts:42,47`) ; libellé épinglé de la demande
    IMP-MPP-3 mis à jour en conséquence.
  - **I5 (fait, rouge d'abord)** : application empaquetée sans `resources/mpp` → refus `MPP_NOT_SHIPPED` « Le lecteur des
    fichiers .mpp (Microsoft Project binaire) n’est pas fourni avec cette installation de Project OS : enregistrez le
    planning en XML de projet depuis Microsoft Project (Fichier > Enregistrer sous > XML), puis importez ce fichier. »,
    sans « préparé », `prepare:mpp` ni « Java 21 », et **avant** la recherche de Java (`src/backend/modules/imports/mpp.ts:67-71`
    `notShipped`, `:83` dans `loadComponent`, `:157` dans `inspect`). Essai `tests/integration/imp-mpp-installe.test.ts`
    (`appIsPackaged` simulé, `resourcesPath` vide ; Java présent et Java absent). Rouge sur le code d'avant :
    `Tests 2 failed | 2 passed (4)` (« Received: … n’est pas préparé … » et « … aucun runtime Java utilisable … ») ;
    vert après. Guide (`docs/guide/10-import.md`, mon paragraphe `.mpp`) et `docs/formats/MPP.md` (§ 2) mis à jour.
  - **I4 (limite écrite, non corrigé)** : le dossier de travail resté n'est signalé que par `console.error`
    (`src/backend/modules/imports/service.ts:323`, `prepareMpp`), pas à l'écran ; la remontée demande un champ
    d'avertissement dans le résultat de l'aperçu, donc le contrat des imports : liée à IMP-MPP-1. Écrit dans
    `docs/formats/MPP.md` § 5 (l. 128-131) et ci-dessus aux limites.
  - **Mineur, borne du résultat (fait)** : la passerelle borne désormais en **octets UTF-8** à 64 Mio, la même borne que
    `MPP_MAX_OUTPUT_BYTES` côté Node (`scripts/prepare-mpp.mjs:186-187` ; contrôle exact `bounded`, `:351` ; arrêt tôt
    dans les boucles, un caractère valant au moins un octet) ; message `TOO_LARGE` « résultat de plus de 64 Mio »
    (`src/core/imports/mpp.ts:47`) ; côté Node, le message « mémoire insuffisante » est remplacé par deux messages exacts :
    résultat au-delà de 64 Mio, ou résultat illisible (`src/backend/modules/imports/mpp.ts:133-134`). Non éprouvé par un
    essai (il faudrait un planning produisant plus de 64 Mio) : limite.
  - **Mineur, refus au-delà de 5 000 lignes (fait)** : `tests/integration/imp-mpp-limite.test.ts` (lecteur remplacé par un
    résultat synthétique : le service est éprouvé, pas la passerelle) : lecteur appelé avec 5 001 lignes ; 5 001 tâches
    refusées au message commun ; 5 000 tâches avec `more` refusées ; 5 000 sans suite acceptées. Vert d'emblée
    (comportement existant) : prouvé par mutations (ci-dessous).
  - **Mineur, double hachage (fait, rouge d'abord)** : `readMpp` reprend le composant lu par le témoin (`inspect`,
    `src/backend/modules/imports/mpp.ts:156`, `:191`) au lieu de relire et rehacher les JAR. Essai
    `tests/integration/imp-mpp-empreintes.test.ts` (compte les appels à `sha256`) : rouge sur le code d'avant
    « Expected 13, Received 23 » ; vert après.
  - **formats-matrix (2) et (3)** : reclassés au journal de la session (« causés par cette branche », demande IMP-MPP-3).
  - **Demande nouvelle** : IMP-MPP-8 (entrée MPXJ dans `docs/DEPENDENCIES.md`, règle 4).
  - **Hors constat, annoncé** : `scripts/prepare-mpp.mjs:20` télécharge depuis `https://repo1.maven.org/maven2` au lieu
    de `https://repo.maven.apache.org/maven2` (ce dernier répondait 404 dans ce conteneur pour MPXJ et POI, constaté par
    `curl`) ; même Maven Central, empreintes SHA-256 inchangées et contrôlées.
  - **Mutations tuées (4 nouvelles)**, sur `imp-mpp-limite` + `imp-mpp-installe` : M5 `|| more` retiré du refus du service
    → `1 failed | 3 passed (4)` ; M6 borne `> IMPORT_MAX_ROWS + 1` → `1 failed | 3 passed (4)` ; M7 `notShipped`
    neutralisé → `1 failed | 3 passed (4)` (cas Java absent) ; M8 les deux branches « installation » retirées →
    `2 failed | 2 passed (4)`. Code rétabli après chaque mutation (`git diff --stat` vérifié).
  - **Commandes exécutées et décomptes (recopiés de la sortie)** :
    - `node scripts/controle/check-overlaps.mjs --statique --chantier IMP-MPP` au début et à la fin : bloquants 0,
      « à examiner » 4 (les mêmes qu'à la session : attribution double SEC/IMP-MPP, `TECH.capture-operations`,
      `formats.ts` non attribué, UC-06 partagé) ; « Verdict : aucun chevauchement trouvé ».
    - `npm ci` (dépendances absentes du conteneur) ; `NODE_USE_ENV_PROXY=1 node scripts/prepare-mpp.mjs --echantillons`
      → « Lecteur .mpp préparé et testé : build/mpp … » et « … build/mpp-echantillons (5 fichiers, jamais livrés) »
      (passerelle recompilée après la borne en octets).
    - `npx vitest run` des six fichiers `imp-mpp-*` (unitaire `table`, intégration `lecteur`, `import`, `installe`,
      `limite`, `empreintes`) → `Test Files 6 passed (6)`, `Tests 30 passed (30)` (0 échec, 0 ignoré).
    - `npx vitest run tests/integration/imports tests/unit/imports` → `Test Files 23 passed | 1 skipped (24)`,
      `Tests 253 passed | 75 skipped (328)` (Access, ODB non préparés ici), 0 échec.
    - `npx vitest run tests/integration/recovery-fields-inventory.test.ts tests/integration/f3b-garde-inventaire.test.ts
      tests/unit/imports-formats-extra.test.ts tests/integration/fin-d-mpp-piece.test.ts` → `Test Files 4 passed (4)`,
      `Tests 51 passed (51)`.
    - `npx vitest run tests/unit/formats-matrix.test.ts` → `Tests 3 failed | 13 passed | 1 skipped (17)` : (1) ONE et
      ODB non préparés (hors chantier) ; (2) libellé épinglé (reçu : « partiel F2 — MPX et XML de projet ; MPP binaire
      seulement avec le lecteur facultatif préparé sur le poste (MPXJ 16.11.0, Java 21) ») et (3) `MATRICE.md` : cette
      branche, IMP-MPP-3.
    - `npm run typecheck` → code 0 ; `npm run lint:boundaries` → « Frontières d’architecture : conformes. »
    - `node scripts/build.mjs` → « Build terminé » ; `PROJECT_OS_REQUIRE_ACCESS=1 PROJECT_OS_REQUIRE_MPP=1 node
      scripts/run-e2e.mjs tests/e2e/imp-mpp-import.spec.ts tests/e2e/fin-d-mpp-non-pris-en-charge.spec.ts
      tests/e2e/w3-6-imports.spec.ts` → `3 passed` ; composant retiré, `PROJECT_OS_REQUIRE_ACCESS=1 node
      scripts/run-e2e.mjs tests/e2e/fin-d-mpp-non-pris-en-charge.spec.ts` → `1 passed` (composant remis ensuite).
  - **Fichiers modifiés** : `src/backend/modules/imports/mpp.ts`, `src/core/imports/mpp.ts`,
    `src/core/imports/formats-extra.ts`, `scripts/prepare-mpp.mjs`, `docs/formats/MPP.md`, cette fiche ; créés :
    `tests/integration/imp-mpp-installe.test.ts`, `tests/integration/imp-mpp-limite.test.ts`,
    `tests/integration/imp-mpp-empreintes.test.ts` ; partagé : `docs/guide/10-import.md` (mon paragraphe `.mpp` seul).
    `service.ts` non modifié à cette relance.
  - **Limites** : message « installation » éprouvé avec `appIsPackaged` simulé, pas dans un installateur réel ; borne de
    64 Mio en octets non éprouvée par un essai ; dossier de travail resté toujours non affiché à l'écran (I4,
    IMP-MPP-1) ; autres limites de la session inchangées.
