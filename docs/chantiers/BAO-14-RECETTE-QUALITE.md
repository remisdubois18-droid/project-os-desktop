# BAO-14 — Recette et qualité : campagnes, procès-verbal généré, réserves suivies jusqu'à leur levée, matrice de traçabilité

- **Préalables** : étapes 1 à 3 : aucun, elles peuvent partir tout de suite.
  **Jeton CH-131 (relance D-264/D-265)** : la relance de BAO-16 reprend le jeton du contrat des documents pour ses étapes E1 à E5
  (`documents-exports.ts`, et `print-html.ts` pour la figure « graphique ») ; l'étape 4 de BAO-14 (après BAO-13 étape 2) passe après elle. *(Orchestrateur, moment A, D-265, contre-relecture.)*
  Étape 4 (procès-verbal) : **BAO-13 étape 1 intégré**
  (liste des emplacements écrite à son journal) **et** SCHEMAS T0 intégré **et** BAO-14 titulaire unique de l'ajout `listItems` à
  `documents.generate` et à `sources.ts`, rang écrit après SCHEMAS et BAO-16 (CH-131, CH-134 ; décision de la coordination).
  BAO-13 étape 2 viendra ensuite, sur ce même ajout. Sans cet ordre écrit, livre les étapes 1 à 3 seules.
- **Branche** : `claude/bao-14-recette`
- **UC** : UC-16 (suivi des tests, anomalies et réserves dans le projet), UC-20 en partie (une réserve enregistrée avec son auteur
  reste suivie jusqu'à sa levée), UC-11 en partie (résultats et matrice calculés, reproductibles), UC-25 (étape 4 : procès-verbal
  prérempli depuis les données réelles, une valeur absente est signalée)
- **État** : actif — session lancée le 2026-11-19 (branche `claude/bao-14-recette`) ; étapes 1 à 3 (bloc `modules.quality`, onglet « Recette », matrice de traçabilité) intégrées par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relues ; reste : étape 4 (procès-verbal généré ; préalables BAO-13 étape 1 et SCHEMAS T0 intégrés dans l'assemblage D-260 ; rang de BAO-14 sur `documents.generate` à écrire)
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen (confirmé par la coordination). Raison : plusieurs calculs purs, un
  écran et un raccord à la génération des documents ; aucune sécurité, aucun droit nouveau, aucune donnée personnelle nouvelle
  (pas de niveau 3) ; trop de choix de forme pour le niveau 2.
- **Mission** : Réponse du propriétaire (2026-11-19, D-259) : il a coché « Duplication, agile, alertes », option qui annonçait
  « (+ BAO-14 recette) » : **la recette est choisie** (libellé de l'option écrit par la coordination dans
  `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md`). Ligne BAO-14 du relevé `docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md`
  (l. 43) : « Recette et qualité : campagnes, procès-verbal généré, réserves suivies jusqu'à leur levée, matrice de traçabilité
  exigences × tests × actions » ; ce qui manque : « cas de test et anomalies seulement dans « Cycle en V » » ; taille « moyen ».

  Vérifié dans le code (tête `4963815d`) :
  - Les cas de test et les anomalies existent **seulement** comme types de la méthode de bibliothèque « Cycle en V »
    (`src/core/methods/library/cycle-v-1.0.0.ts` l. 74-125 et `cycle-v-2.0.0.ts` l. 73-124) : `cas_test` relié à une `exigence`
    (champ `reference`, l. 81), résultat porté par l'état (workflow l. 330-341 : à exécuter, en échec, réussi, abandonné) ;
    `anomalie` reliée à un `cas_test` (l. 110), avec une gravité. Aucune campagne, aucune exécution répétée, aucun calcul,
    aucune matrice (`git grep -i "campagne\|traçabilité"` sur `src/` : rien d'utile). `agilepm-1.0.0.ts` a aussi un type `exigence`.
  - Réserves, deux formes existantes :
    1. **Réserve suivie** : type « Réserve » du pack facultatif SCR-P (`docs/packs/reunions-projet-brouillon.pack.json`, clé
       `pack.reunions_projet_brouillon` 0.1.0, **brouillon à valider par le propriétaire**, `docs/packs/LISEZ-MOI.md`) : états
       ouverte, bloquante, levée (catégorie `done`). En séance, une réserve se saisit vite (SCR-S1) et garde un lien
       `produced_by` vers la réunion (`PRODUCED_BY_LINK_KIND`, `backend/modules/core/proposals.ts` l. 108) ; une réunion ne se
       clôt pas s'il reste une réserve bloquante (condition `linked`, SCR-A1, SCR-A1c ; essai `tests/integration/scr-p-pack.test.ts`).
    2. **Réserves d'une décision de jalon** (UC-20) : texte libre `reserves` d'une décision « validé avec réserves »
       (`backend/modules/core/phases.ts` l. 524-561, `PhasesTab.tsx` l. 98). Ce texte n'est pas suivi jusqu'à une levée.
  - Modèles de documents : seulement trois modèles génériques (`src/core/documents/library.ts` l. 30-66). Le modèle du
    procès-verbal vient de BAO-13 (préparé par un autre agent) ; BAO-14 **le remplit**.
  - Aucune branche non intégrée ne porte ce travail (`sm-30-studio-recette` et `*-qualite-*` traitent de la recette du Studio et
    de la qualité du code, pas de cet outil).

  **Principes imposés** : aucune règle d'une méthode n'est codée dans le noyau. Une méthode **déclare**, dans un bloc
  `modules.quality`, quels types jouent les rôles (exigence, cas de test, campagne, exécution, anomalie, réserve) et quels états
  valent « réussi » ou « en échec ». Aucun nom de type (`cas_test`, `reserve`…) n'apparaît dans le code. **La levée d'une réserve,
  le verdict de recette et la signature d'un procès-verbal restent des gestes humains** : le logiciel ne fait jamais passer une
  réserve à « levée », n'écrit jamais un verdict et ne marque jamais un document « signé » (CLAUDE.md).

  À construire en **quatre étapes, chacune livrable seule**, dans cet ordre :
  1. **Bloc `modules.quality`** : lecture et contrôle purs dans le noyau ; contrôle à la publication (module backend sans
     méthode d'API) ; insertion guidée dans le brouillon du Studio, qui ajoute au besoin des types d'exemple « Campagne »,
     « Exécution » et « Réserve », marqués « exemple, à valider ».
  2. **Onglet « Recette » du projet** : campagnes et leurs résultats (réussis, en échec, à exécuter), anomalies ouvertes par
     gravité, réserves ouvertes, bloquantes et levées, avec leur origine (réunion, campagne). « Préparer une campagne » crée une
     exécution par cas de test choisi, par la méthode existante `items.create`, avec « Annuler ».
  3. **Matrice de traçabilité** exigences × cas de test × dernier résultat × anomalies × actions et réserves reliées ; exigences
     sans test et tests sans exigence signalés.
  4. **Procès-verbal de recette rempli** : depuis une campagne, génération du document par le modèle de BAO-13, listes restreintes
     à la campagne ; les emplacements `decision`, `signataires` et `date_decision` sont saisis par la personne dans le formulaire
     de génération.

## Résultats attendus

- **Étape 1.** `src/core/quality/config.ts` lit et contrôle le bloc : chaque type désigné existe ; chaque champ de lien est un
  champ `reference` vers le bon type ; chaque état cité existe dans le workflow du type. Essai : `tests/unit/bao14-config.test.ts`
  (bloc absent, valide, chaque erreur avec son chemin `modules.quality.…`), rouge d'abord.
- **Étape 1.** Une méthode dont le bloc est faux ne se publie pas ; une méthode sans bloc se publie comme avant. Essai :
  `tests/integration/bao14-publication.test.ts` (`methods.validate`, `methods.publish`, `methods.importDefinition`).
- **Étape 1.** L'emplacement « Recette et qualité » du Studio rend un brouillon valide (`validateMethodDefinition`) : types choisis
  par la personne, types d'exemple ajoutés seulement s'ils manquent, clés uniques, autres blocs conservés. Une méthode de la
  bibliothèque reste intacte. Essai : `tests/unit/bao14-insertion.test.ts`.
- **Étape 2.** `src/core/quality/campaigns.ts` (pur) rend, par campagne : nombre d'exécutions réussies, en échec, à exécuter,
  abandonnées ; anomalies ouvertes par gravité ; réserves par catégorie d'état. Essai : `tests/unit/bao14-campagnes.test.ts`, au
  moins trois mutations tuées (ex. compter une exécution annulée, prendre une réserve levée pour ouverte, confondre deux campagnes).
- **Étape 2.** L'onglet « Recette » s'affiche seulement si le bloc est valide. « Préparer une campagne » crée les exécutions
  choisies ; « Annuler » les retire (corbeille, jamais une suppression définitive). Une réserve s'ouvre dans sa fiche ; **aucun
  bouton « Lever »** dans l'onglet. Essai : `tests/e2e/bao14-recette.spec.ts` sur le produit construit (méthode avec bloc,
  campagne préparée puis annulée, réserve saisie, levée par la personne dans sa fiche, compteurs relus ; thème sombre ; aucune
  requête hors du poste) ; `tests/unit-web/bao14-*.test.tsx` : sans droit `items.create`, le bouton est absent et aucun appel ne part.
- **Étape 3.** `src/core/quality/traceability.ts` (pur) rend une ligne par exigence : cas de test, dernier résultat (exécution la
  plus récente, sinon état du cas de test), anomalies ouvertes, actions et réserves reliées ; plus les tests sans exigence. Essai :
  `tests/unit/bao14-matrice.test.ts` (trois mutations tuées) et e2e (matrice lue à l'écran, tableau accessible).
- **Étape 4.** Depuis une campagne, « Procès-verbal » ouvre la génération du modèle de BAO-13 ; les listes du document ne portent
  que sur la campagne ; une valeur absente est signalée, jamais inventée ; `decision`, `signataires` et `date_decision` sont des
  champs du formulaire, laissés vides par le produit ; `reserves` porte les réserves de la campagne (des faits). Le procès-verbal
  d'une campagne est un **nouveau document** (pas de `documentId`). Essai : `tests/integration/bao14-proces-verbal.test.ts`
  (contenu du fichier généré : seules les lignes de la campagne ; aucune décision écrite par le produit ; `decision`,
  `signataires` et `date_decision` vides dans le formulaire même s'il existe un procès-verbal précédent ; mutations tuées, dont :
  ligne hors campagne gardée, décision préremplie) et e2e.
- **Toutes étapes.** `npm run typecheck`, `npm run lint:boundaries` et `tests/integration/scr-p-pack.test.ts` verts. Guide : une
  section « La recette » au chapitre 5.

## Fichiers attribués (seuls modifiables)

- `src/core/quality/**`
- `src/backend/modules/quality/**`
- `src/renderer/features/quality/**`
- `tests/unit/bao14-*.test.ts`
- `tests/integration/bao14-*.test.ts`
- `tests/unit-web/bao14-*.test.ts`
- `tests/unit-web/bao14-*.test.tsx`
- `tests/e2e/bao14-*.spec.ts`
- `tests/fixtures/bao14/**`
- `docs/chantiers/BAO-14-RECETTE-QUALITE.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/backend/modules/registry.ts` (coordination) : une ligne d'import `import { qualityModule } from './quality';` et une ligne
  `qualityModule,` dans `BACKEND_MODULES`, toutes deux **après** celles de `peopleModule` (l. 37 et l. 74) et des modules ajoutés
  par les chantiers déjà intégrés, avant `techLogModule`. Rien d'autre. Plusieurs chantiers de D-259 ajoutent ici une ligne :
  l'orchestrateur fixe l'ordre à l'intégration.
- `src/renderer/features/registry.ts` (coordination) : une ligne d'import de `qualityFeature` et `qualityFeature,` dans `FEATURES`,
  après `peopleFeature` (l. 26 et l. 55) et les ajouts déjà intégrés. Rien d'autre.
- `docs/guide/05-phases-jalons.md` : une section nouvelle « ## La recette » placée **après** la sous-section « ### Impacts, report
  et dates réelles » de BAO-15 (fin de « Changements majeurs et références ») et avant « ## Clôturer, archiver, rouvrir » (l. 198).
  Aucune phrase existante modifiée ; l'orchestrateur fusionne dans cet ordre.

## Passages bornés

- **Étape 4 seulement, après les préalables ci-dessus** (contrat partagé : un seul responsable à la fois ; SCHEMAS tient
  `documents.ts` et `service.ts` pendant D-258, CH-131 ; BAO-16 passe ensuite, CH-134 ; BAO-14 après eux). Besoin : restreindre
  une liste du document aux éléments d'une campagne. Proposition, sur le modèle de `itemIds` de `documents.exportView` (TL3B,
  `src/core/contracts/api/documents.ts` l. 731-757) :
  - `src/core/contracts/api/documents.ts` (contrat, coordination) : un paramètre **facultatif** de `documents.generate`
    (l. 1003-1023), ex. `listItems: { slot, itemIds[] }[]` borné ; absent : génération identique, octet pour octet ;
  - `src/core/documents/sources.ts` (`UC24.correspondances`, FORMATS clos) : dans `listItems` (l. 345-352), ne garder que les
    identifiants reçus, parmi ceux que le compte lit ; rien d'autre ;
  - `src/backend/modules/documents/service.ts` (zone SD, actif) : transmettre ce paramètre jusqu'à `listItems`, sans autre ligne ;
  - `src/backend/modules/sync/recovery-fields.ts` (zone SD) : **aucune** ligne si le paramètre n'est pas une saisie à verser
    (identifiants seulement) ; à confirmer par `tests/integration/recovery-fields-inventory.test.ts`.
  BAO-14 est le **seul titulaire** de cet ajout ; BAO-13 étape 2 (bilan généré) s'appuiera dessus ensuite. Sans l'ordre écrit,
  l'étape 4 ne commence pas : écris une demande, livre les étapes 1 à 3.
- `src/renderer/components/icons.tsx` (coordination), seulement si une icône manque : des lignes d'export nommées nouvelles.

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

## Précisions du moment A pour BAO-14

**Forme du bloc `modules.quality` (proposition, à fixer à l'étape 1)**

- Suis le modèle des blocs `modules.risks` et `modules.finance` : lecture ouverte, contrôle strict, problèmes rendus comme des
  données avec un chemin (`src/core/risks/config.ts` l. 39, `src/core/finance/config.ts` l. 56 et l. 104-139). Importe les aides
  communes, ne les recopie pas (règle CH-12).
- Rôles proposés, **tous déclarés par la méthode** : `requirements` (type) ; `tests` (type, champ de lien vers l'exigence, états
  « réussi » et « en échec ») ; `campaigns` (type ; dates par les rôles `start`/`due`) ; `executions` (type, champ vers le cas de
  test, champ vers la campagne, états « réussi » et « en échec ») ; `anomalies` (type, champ vers le cas de test ou l'exécution,
  champ de gravité) ; `reserves` (type, champ facultatif vers la campagne). Chaque partie est facultative : avec seulement
  `requirements` et `tests`, la matrice marche déjà sur « Cycle en V » (résultat lu dans l'état du cas de test).
- « Ouvert », « levé », « annulé » : lis la **catégorie** d'état par `stateCategory` (`core/domain/method-model.ts` l. 21) ;
  « réussi » / « en échec » : seulement les clés d'état **listées dans le bloc**. Aucune clé d'état écrite dans le code.
- Types du bloc **sans contrat d'API** : ils vivent dans `src/core/quality/config.ts`.

**Module backend sans méthode d'API (étape 1)**

- `src/backend/modules/quality/index.ts` : `{ id: 'quality', migrations: [], validateMethodBlock }`, sans `createHandlers`
  (`src/backend/modules/types.ts` l. 741-764 ; modèle `risks/index.ts` l. 27-35). Le contrôle est appelé par `methods.validate`,
  `methods.publish` et `methods.importDefinition` (`src/backend/modules/core/methods.ts` l. 303-316).
- Conséquences, à vérifier et à écrire au journal : aucune table, aucune migration, aucune méthode d'écriture nouvelle (les
  écritures passent par `items.create`, `items.delete`, `links.create` existants). Donc **ne touche pas**
  `src/backend/modules/sync/recovery-fields.ts`, `tests/integration/recovery-fields-inventory.test.ts`,
  `tests/integration/f3b-garde-inventaire.test.ts`, `tests/unit/migrations-frozen.test.ts`,
  `tests/integration/connectors-portees.test.ts`, `tests/unit/presets-sans-assistant.test.ts`, le catalogue des droits
  `src/core/access/catalog.ts`, ni l'export anonymisé `src/backend/modules/backup/anonymize.ts` (aucune table nouvelle qui
  garde un nom ou un texte libre ; les réserves et exécutions sont des éléments, déjà couverts). Si l'étape 4 ou un besoin
  imprévu change cela, applique la règle de chacun de ces fichiers (bloc commenté au nom du chantier ; aucun groupe nouveau
  dans le catalogue) et annonce-le au journal. `anonymize.ts` a un seul titulaire en ce moment (SAV-ANON-COURRIELS) : passe
  par une demande.

**Insertion dans le Studio (étape 1)**

- Emplacement `studioInserts` (cible `types`), contrat `StudioDraftContext` (`src/renderer/features/types.ts` l. 65-86) ; modèles
  `features/packs/StudioInsert.tsx` et `features/providers/index.tsx` l. 32. La personne choisit les types existants ; pour un
  rôle sans type, l'insertion propose d'ajouter un type d'exemple. Aides du Studio en lecture : `newObjectType`, `newWorkflow`,
  `uniqueKey`, `uniqueRefPrefix` (`core/studio/editing.ts` l. 32-47, 192, 206), `setModuleBlock` (`core/studio/module-blocks.ts`
  l. 39). Ne modifie pas `module-blocks.ts` (coordination ; `EDITABLE_MODULES` reste à trois : limite écrite). Aucun chantier ne
  modifie `module-blocks.ts` ni `ModulesEditor.tsx` : les blocs passent par `studioInserts` (décision de la coordination).
- Emplacement : `studioInserts` `{ key: 'quality', target: 'types', order: 50 }`.
- Type d'exemple « Réserve » : reprends **la forme du pack SCR-P** (mêmes clés et catégories d'états : ouverte, bloquante
  `blocked: true`, levée de catégorie `done`), pour qu'une réserve saisie en séance avec ce pack soit la même chose ; libellé
  « Réserve (exemple, à valider) », sans reprendre « (à valider par le propriétaire) » du pack (voir la question 2). Ne modifie ni le pack ni `LISEZ-MOI.md`.
- Méthodes de la bibliothèque **figées** (`tests/unit/stu-bibliotheque.test.ts`) : aucune modification, aucune version nouvelle.

**Onglet « Recette » (étape 2)**

- Onglet par `projectTabs` (modèle `features/risks/index.tsx` l. 12-24), groupe `pilotage`, order 37. **Pas d'encart de tableau de
  bord** : il exigerait `MODULE_DASHBOARD_CARDS` (`core/domain/dashboard.ts`, coordination ; essai `tests/unit/dashboard.test.ts`
  l. 189).
- Lectures : entrée = `ctx.items` (`features/types.ts` l. 19-23, déjà lus par `ProjectPage.baseRead`, y compris sur une copie
  invitée) ; aucun nouvel appel à `items.list`. Seuls `links.list` (liens `produced_by` vers une réunion, `relates` vers une
  action) et `phases.overview` sont lus par `callIfAllowed` (`src/renderer/components/permissions.ts` l. 80) ; droit d'écrire lu sans trace par `decisionFor` (l. 59). **Jamais** un appel
  « pour voir » qui inscrirait un refus au Journal en équipe (défaut trouvé à D-257). Copie partielle (`isCopy`,
  `features/projects/copy-text.ts` l. 11) ou projet en lecture (`projectWritable`, `core/domain/project-writable.ts` l. 13) :
  onglet en lecture, une phrase le dit ; les compteurs ne portent que sur les éléments visibles et le disent.
- « Préparer une campagne » : un `items.create` par cas de test choisi, champs de lien remplis ; l'historique du projet inscrit
  déjà chaque création. « Annuler » : `items.delete` de chaque élément créé, après relecture par `items.get` (modèle :
  `undoChange` de `features/projects/gantt/gantt-write.ts` l. 88). Si un élément a changé depuis, il n'est pas retiré et une
  phrase dit pourquoi. Un échec en cours de route dit ce qui a été créé.
- Réserves : l'onglet montre l'état, l'auteur (`createdBy`), l'origine (réunion par le lien `produced_by`, campagne par le champ)
  et ouvre la fiche. **Aucune transition n'est lancée par l'onglet** : la levée se fait dans la fiche, par la personne, avec les
  règles du workflow de la méthode.
- Les réserves texte d'une décision de jalon (UC-20) restent où elles sont : l'onglet peut les **citer en lecture** (lecture de
  `phases.overview` par `callIfAllowed`), sans les transformer (question 1).

**Matrice de traçabilité (étape 3)**

- Fonction pure, sans base, sans horloge, sans exception ; liens lus par le champ `reference` déclaré et par les liens
  `relates` / `produced_by`. « Dernier résultat » : exécution de la campagne la plus récente (date de fin de la campagne, puis
  référence), sinon l'état du cas de test.
- Tableau HTML accessible (en-têtes de ligne et de colonne, résumé lu par un lecteur d'écran) ; thème clair et sombre par les
  jetons existants ; impression de l'onglet. Export Excel ou PDF de la matrice : hors mission (BAO-16, exports).

**Procès-verbal (étape 4)**

- Lis la fiche et le modèle de BAO-13 avant de commencer : les **noms des emplacements** du procès-verbal sont le contrat entre les
  deux chantiers ; BAO-13 en est le responsable et les a fixés : `decision`, `reserves`, `signataires`, `date_decision`. Toute
  différence va en demande, jamais en modification du modèle.
- La génération passe par `documents.generate` et l'écran existant `features/documents/GenerateDialog.tsx` (ne le recopie pas ;
  s'il faut l'ouvrir avec des valeurs, demande un point d'entrée). Champs saisis par la personne : `decision`, `signataires`,
  `date_decision`. Le produit propose des **faits** (compteurs, `reserves`), jamais une décision. Nouveau document à chaque
  procès-verbal (pas de `documentId`) : la reprise B3 (`carryOver`) ne repropose donc pas une ancienne décision.
- Données personnelles : les noms des signataires et l'auteur d'une réserve (`createdBy`) en sont ; `anonymize.ts` ne
  pseudonymise que les champs de type `person` (l. 216-225). Signataires : champ `person` demandé à BAO-13 (demande) ; sinon,
  limite écrite au journal et demande à SAV-ANON-COURRIELS (seul titulaire de `anonymize.ts`).
- La signature : statut du document par son workflow, posé par une personne. Le circuit de visa est l'affaire de BAO-21 : n'en
  construis rien ici.

**Essais d'autres chantiers qui figent une liste** (ne les modifie pas ; s'ils deviennent rouges, mets-les en Demande,
l'orchestrateur les adapte) : `tests/integration/scr-p-pack.test.ts` (pack SCR-P), `tests/unit/stu-bibliotheque.test.ts`
(empreintes des méthodes fournies), les essais de génération des documents (`tests/unit/documents.test.ts` et e2e
`documents.*`) pour l'étape 4.


## Relance 1 de l'étape 4 : bouton « Procès-verbal », lancement (moment A, ORCH)

Consigne relue au niveau 2 (« prête avec corrections », corrections faites). *(Orchestrateur, moment A, D-274.)*

Préalables tenus : EQUIPE-DROITS 3a et TB-3 intégrés et poussés (`d919109d0`). Contrat d'interface écrit par la coordination :
`ProjectContext.generateDocument?(p: GenerateDocumentRequest)`, `FeatureModule.documentGenerator?` et `documentGenerator()` du registre
(`src/renderer/features/types.ts`, `registry.ts`). *(Orchestrateur, moment A, D-274.)*

- **Niveau 1, Opus 5.5, effort moyen** : écran et branchement ; la restriction des listes est déjà faite et relue au niveau 3 côté serveur ;
  aucun droit, aucune méthode, aucun contrat nouveau ; relecture de niveau 3 au moment C. Branche `claude/bao-14-recette`. **UC** : UC-25. *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **Fournisseur** : le module des documents (`src/renderer/features/documents/index.tsx`) déclare `documentGenerator`, qui rend
   `GenerateDialog` avec `templateId`, `restrictLists` et `restrictNotes` de la demande (props déjà prévues par l'étape 4, CH-251).
2. **Page projet** (`src/renderer/features/projects/ProjectPage.tsx`, passage CH-270, **hors** des l. 288-296 de 3a, déjà intégrée) :
   quand `documentGenerator()` existe, le contexte reçoit `generateDocument` ; l'état de la demande vit **hors** du `useMemo` qui construit
   `ctx` (l. 128-157 ; un `setState` est stable) et la page rend `render(ctx, demande, fermer)` ; sinon `generateDocument` reste absent.
   Aucun import de `features/documents`.
3. **Bouton « Procès-verbal »** par campagne dans `RecetteTab.tsx` : montré seulement si `ctx.generateDocument` existe, si
   `decisionFor('documents.generate')` rend « oui » et si le projet s'écrit ; il appelle `generateDocument(pvDialogProps(...))`
   (`src/core/quality/proces-verbal.ts` l. 84) ; modèles lus par `callIfAllowed` (`documents.listTemplates`, `documents.getTemplate`).
4. **M1 (CH-12)** : `campaigns.ts` exporte la règle d'appartenance à une campagne (exécutions, cibles des anomalies selon `AnomalyScope`,
   réserves) ; `campaignRestriction` (`proces-verbal.ts` l. 38-55) et `qualityOverview` l'appellent ; aucune seconde copie. Les tris
   diffèrent aujourd'hui (`localeCompare` numérique contre `byRef`) : l'essai d'égalité couvre aussi l'ordre des identifiants ; `ref` n'est
   écrit qu'une fois.
5. **Guide 05** : le texte de la demande 6 (juste après la l. 226, point « Procès-verbal »), plus M2 : « après la version 2 du modèle,
   générez un nouveau procès-verbal ».
6. **Hors relance** : M5 (`ListRestriction` dérivé du schéma du contrat) attend la fin de BAO-13 étape 2, titulaire du contrat des documents.

**Fichiers** : `src/renderer/features/quality/**`, `src/core/quality/**`, `src/renderer/features/documents/index.tsx` (déclaration du
fournisseur seulement), `src/renderer/features/projects/ProjectPage.tsx` (CH-270), guide 05 (point « Procès-verbal »), essais `bao14-*`,
`tests/e2e/bao14-*.spec.ts`, cette fiche. Jamais les contrats, `documents/service.ts`, `GenerateDialog.tsx` (sauf une demande). *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** : unit-web du bouton (absent sans `generateDocument`, sans le droit, projet clos) ; branchement de la page (un
fournisseur → `generateDocument` présent ; aucun → absent) ; essai d'égalité de la règle de campagne (M1) ; **e2e du troisième parcours** :
campagne avec une exécution, une anomalie et une réserve → « Procès-verbal » → document généré, listes limitées à la campagne. Mutations : (p1)
bouton sans le droit ; (p2) liste non restreinte ; (p3) règle de campagne recopiée ; (p4) `generateDocument` présent sans fournisseur.
Chacune tuée. *(Orchestrateur, moment A, D-274.)*

## Demandes au coordinateur

1. **Étape 4 (procès-verbal) non commencée** : l'ordre écrit des préalables manque (BAO-13 étape 1 intégré avec sa liste
   d'emplacements, SCHEMAS T0 intégré, rang de BAO-14 sur `documents.generate` et `sources.ts` écrit après SCHEMAS et BAO-16,
   CH-131, CH-134). BAO-14 reste prêt à tenir l'ajout `listItems` dès que cet ordre est écrit.
2. **Signataires, donnée personnelle (étape 4)** : demander à BAO-13 que l'emplacement `signataires` soit un champ de type
   `person` (sinon `anonymize.ts`, l. 216-225, ne le pseudonymise pas ; titulaire SAV-ANON-COURRIELS). À trancher avant l'étape 4.
3. **Guide** : la sous-section « ### Impacts, report et dates réelles » de BAO-15 n'existe pas sur la base de la branche ; la
   section « ## La recette » est placée juste avant « ## Clôturer, archiver, rouvrir ». À l'intégration, la mettre après la
   sous-section de BAO-15.
4. **Fichiers partagés** : ajouts seulement, à fusionner dans l'ordre fixé par l'orchestrateur — `src/backend/modules/registry.ts`
   (2 lignes : import de `qualityModule`, `qualityModule,`) et `src/renderer/features/registry.ts` (2 lignes : import de
   `qualityFeature`, `qualityFeature,`), toutes après celles de `people`.

5. **[Tranchée le 2026-11-27 par la coordination : option (a), contrat `DocumentGenerator` écrit ; relance 1, CH-270]** **Étape 4, point d'entrée de la fenêtre de génération (bloquant pour le bouton « Procès-verbal »)** : la règle de frontières
   (`scripts/check-boundaries.mjs` l. 122-127) interdit à `features/quality` d'importer `features/documents/GenerateDialog.tsx`,
   et la fiche dit « s'il faut l'ouvrir avec des valeurs, demande un point d'entrée ». Le bouton n'est donc **pas** dans l'onglet.
   Proposition (au choix de la coordination) : (a) un point du contrat d'interface `ProjectContext` (`src/renderer/features/types.ts`),
   ex. `generateDocument?(p: { templateId?: string | null; restrictLists: { typeKey: string; itemIds: string[] }[]; restrictNotes: string[] }): void`,
   rendu par `ProjectPage` avec `GenerateDialog` ; ou (b) une exception de frontière nommée pour le renderer
   (`features/quality/RecetteTab.tsx` → `features/documents/GenerateDialog.tsx`, nom `GenerateDialog`), sur le modèle de
   `MODULE_IMPORT_EXCEPTIONS` (aujourd'hui réservé au backend). Le raccord côté BAO-14 est prêt : `pvDialogProps`
   (`src/core/quality/proces-verbal.ts`) rend `templateId`, `restrictLists` et `restrictNotes` ; il reste un bouton par campagne,
   montré seulement si `decisionFor('documents.generate')` rend « oui » et si le projet s'écrit, plus la lecture des modèles
   (`documents.listTemplates`, `documents.getTemplate`) par `callIfAllowed`. L'e2e du troisième parcours viendra avec lui.
6. **Guide 05, point « Procès-verbal » (non écrit)** : le bouton n'existant pas encore (demande 5), le guide ne décrit pas un
   geste impossible. Texte proposé, à poser juste après la l. 226 quand le bouton existera :
   « - **Procès-verbal** : depuis une campagne, **Procès-verbal** ouvre la génération d'un document avec le modèle issu du
   procès-verbal générique (s'il y en a un seul ; sinon choisissez-le). Les listes du document ne portent que sur la campagne :
   ses exécutions, ses cas de test, ses anomalies et ses réserves ; une valeur absente est signalée, jamais inventée. La
   décision, la date de la décision et les signataires se saisissent dans la fenêtre : le logiciel n'en propose aucune, même
   s'il existe un procès-verbal précédent. Chaque procès-verbal est un nouveau document ; « Régénérer » garde les éléments
   retenus la première fois. Reliez « signataires » à un champ de type « personne » du document, sinon les noms ne sont pas
   remplacés dans un export anonymisé (la fenêtre le rappelle). Limites : la liste des réserves de la campagne attend la
   version 2 du modèle (BAO-13) ; un poste d'une version plus ancienne qui régénère ou compare ce document élargit la liste ;
   un compte qui ne lit pas toutes les exécutions du projet ne génère pas le procès-verbal. »
7. **Contrat des documents, borne `itemIds` par type (écart à la consigne, proposition)** : la consigne disait « au moins un
   identifiant par type ». Une campagne sans réserve (ou sans anomalie) ne pourrait alors pas restreindre ce type : la liste
   montrerait **toutes** les réserves du projet dans le procès-verbal de cette campagne. Choix appliqué, le plus prudent : une
   liste d'identifiants **vide** est admise et rend une liste vide (dite par `restricted` et une phrase). Les autres bornes sont
   tenues (au moins un type, 20 au plus, aucun en double, `EXPORT_IDS_MAX` en tout). À confirmer au moment C.

## Questions au propriétaire

1. **Réserves d'une décision de jalon.** Une décision « validé avec réserves » garde ses réserves en texte libre (UC-20). Faut-il
   pouvoir en faire des réserves suivies (une par ligne, avec levée) ? **Proposition appliquée en attendant : non** ; l'onglet
   « Recette » les cite en lecture, et la personne crée elle-même une réserve suivie si elle le veut.
2. **Forme de la réserve** (rattachée au point 15 ouvert, pack SCR-P, `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` l. 34 : pas une
   question nouvelle). Le type « Réserve » du pack SCR-P (ouverte, bloquante, levée) est toujours un brouillon à valider.
   **Proposition appliquée en attendant** : l'exemple de l'insertion reprend exactement cette forme, marquée « exemple, à valider »,
   pour qu'une réserve saisie en réunion et une réserve de recette soient la même chose.

## Journal

2026-11-19 — fiche écrite au moment A (D-259).
2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
2026-11-19 — **Étape 1 livrée sur la branche** (bloc `modules.quality`). Fichiers : `src/core/quality/{config,insert,index}.ts`,
`src/backend/modules/quality/index.ts` (module `{ id: 'quality', migrations: [], validateMethodBlock }`, sans méthode d'API),
`src/renderer/features/quality/{index.tsx,QualityInsert.tsx}` (emplacement `studioInserts` `{ key: 'quality', target: 'types',
order: 50 }`), `tests/fixtures/bao14/methode.ts`, essais `tests/unit/bao14-config.test.ts`, `tests/unit/bao14-insertion.test.ts`,
`tests/integration/bao14-publication.test.ts`. **Ajouts aux fichiers partagés** : `src/backend/modules/registry.ts` (import de
`qualityModule` et `qualityModule,` après `peopleModule`) ; `src/renderer/features/registry.ts` (import de `qualityFeature` et
`qualityFeature,` après `peopleFeature`). Forme du bloc fixée : rôles `requirements`, `tests` (`requirementField`,
`passedStates`, `failedStates`), `campaigns`, `executions` (`testField`, `campaignField`, `passedStates`, `failedStates`),
`anomalies` (`linkField` vers le cas de test ou l'exécution, `severityField` facultatif, liste d'options), `reserves`
(`campaignField` facultatif) ; chacun facultatif, au moins un ; un type ne joue qu'un rôle ; anomalies et réserves exigent des
statuts. Preuves : rouge d'abord (sans `src/core/quality` : deux fichiers d'essai en échec à l'import ; sans la ligne du
registre : 4 essais d'intégration sur 4 en échec), puis 27/27 verts ; mutations tuées (4/4) : contrôle du type cible d'un champ
de lien neutralisé, contrôle « un type, un rôle » neutralisé, état cité deux fois accepté, insertion qui prend n'importe quel
champ `reference`. `npm run typecheck` et `npm run lint:boundaries` verts ; `scr-p-pack`, `stu-bibliotheque`,
`migrations-frozen`, `recovery-fields-inventory`, `f3b-garde-inventaire`, `methods`, `sync-fichiers-objets`, `t4-migration`,
`studio*` verts. Vérifié : aucune table, aucune migration, aucune méthode d'API, aucun droit nouveau. Limite : l'écran
d'insertion n'a pas encore d'essai à l'écran (couvert par l'e2e de l'étape 2 si possible).
2026-11-19 — **Étape 2 livrée sur la branche** (onglet « Recette »). Fichiers : `src/core/quality/campaigns.ts` (pur :
compteurs par campagne, anomalies ouvertes par gravité, réserves par catégorie d'état et `blocked`, origine campagne et réunion,
ordre stable quel que soit l'ordre reçu), `src/renderer/features/quality/{RecetteTab.tsx,prepare.ts,quality.css}`, onglet ajouté
dans `src/renderer/features/quality/index.tsx` (`projectTabs` `{ key: 'quality', label: 'Recette', order: 37, group: 'pilotage' }`,
seulement si le bloc est valide ; pas d'encart de tableau de bord), `tests/fixtures/bao14/items.ts`, essais
`tests/unit/bao14-campagnes.test.ts`, `tests/unit-web/bao14-onglet.test.ts`, `tests/e2e/bao14-recette.spec.ts`. Lectures :
`ctx.items` ; `links.list` (`produced_by`) et `phases.overview` par `callIfAllowed` ; droit `items.create` par `decisionFor`
(seul « oui » montre le panneau ; « partiel » ne le montre pas, pour ne jamais inscrire de refus). Écritures : `items.create`
(une exécution par cas de test choisi, champs de lien déclarés remplis) ; « Annuler » = `items.get` puis `items.delete` (corbeille)
de chaque exécution non modifiée depuis ; une exécution modifiée reste et la phrase le dit ; un échec en route dit ce qui a été
créé. Aucune transition lancée par l'onglet ; aucun bouton « Lever ». Réserves texte des décisions de jalon citées en lecture.
Preuves : `bao14-campagnes` rouge d'abord (module absent), puis 7/7 vert ; mutations tuées (5/5) : exécution abandonnée comptée
« à exécuter », réserve levée prise pour ouverte, deux campagnes confondues, anomalie close comptée ouverte, anomalie reliée à une
exécution comptée hors de sa campagne (ce dernier mutant survivait : essai ajouté). `bao14-onglet` 8/8 ; mutations tuées (4/4) :
garde du droit retirée de l'écran, garde du droit retirée de l'écriture, relecture avant annulation neutralisée, panneau montré sur
un projet en lecture. e2e `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao14-recette.spec.ts` après
`node scripts/build.mjs` : 1/1 vert (campagne préparée puis annulée, exécutions à la corbeille, réserve bloquante levée par la
personne dans sa fiche, compteurs relus, thème sombre, aucune requête hors du poste). `npm run typecheck`, `npm run lint:boundaries`,
`scr-p-pack`, `dashboard` verts. Limites : la copie partielle et le projet en lecture sont prouvés à l'écran rendu
(`unit-web`), pas en e2e ; « partiel » sur `items.create` cache le panneau (choix prudent).
2026-11-19 — **Étape 3 livrée sur la branche** (matrice de traçabilité). Fichiers : `src/core/quality/traceability.ts` (pur :
une ligne par exigence, cas de test, dernier résultat = exécution de la campagne la plus récente — date de fin, puis référence ;
exécution abandonnée passée — sinon état du cas de test ; anomalies ouvertes reliées au cas de test ou à ses exécutions ; actions
(types de trait « action ») et réserves reliées par `relates` / `produced_by` dans les deux sens ; tests sans exigence),
`src/renderer/features/quality/TraceabilityMatrix.tsx` (tableau : légende résumée lue par un lecteur d'écran, en-têtes de
colonne, de groupe `rowgroup` et de ligne ; jetons du thème ; impression), branchée dans `RecetteTab.tsx` (lecture de tous les
liens du projet par `callIfAllowed('links.list')`, une seule lecture), `quality.css` complété ; essais `tests/unit/bao14-matrice.test.ts`,
`tests/unit-web/bao14-matrice.test.ts`, second essai de `tests/e2e/bao14-recette.spec.ts`. Guide : section « ## La recette »
ajoutée à `docs/guide/05-phases-jalons.md` (aucune phrase existante modifiée). Preuves : `bao14-matrice` rouge d'abord (module
absent) puis 6/6 vert ; mutations tuées (6/6) : exécution abandonnée retenue comme dernier résultat, campagne la plus récente
ignorée, anomalie close comptée, lien d'une autre nature (`depends_on`) accepté, lien dans un seul sens, exigence sans test non
signalée. e2e : rouge sur l'ancienne construction (matrice absente), puis, après `node scripts/build.mjs`,
`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao14-recette.spec.ts` : 2/2 verts (matrice lue à l'écran par
son nom accessible, en-têtes de colonne, dernier résultat de la campagne la plus récente, anomalie et action reliées, exigence
sans test et test sans exigence signalés, fiche ouverte depuis la cellule, thème sombre).

**Bilan de la session (étapes 1 à 3 ; étape 4 en attente)**
- UC couverts : UC-16 (suivi des tests, anomalies et réserves dans le projet), UC-20 en partie (réserve suivie avec son auteur
  jusqu'à sa levée, faite par une personne dans sa fiche), UC-11 en partie (compteurs et matrice calculés, reproductibles).
  UC-25 (procès-verbal) : non couvert, étape 4 en attente (Demande 1).
- Vérifications exécutées : `npm run typecheck` vert ; `npm run lint:boundaries` vert ; vitest (un à la fois) : essais BAO-14
  (unit, unit-web, intégration) + `scr-p-pack`, `stu-bibliotheque`, essais du guide : 14 fichiers, 207 essais verts ;
  `tests/unit-web` entier : 324 fichiers, 3 369 essais verts ; `migrations-frozen`, `recovery-fields-inventory`,
  `f3b-garde-inventaire`, `methods`, `sync-fichiers-objets`, `t4-migration`, `studio*`, `dashboard` verts ; e2e
  `bao14-recette.spec.ts` 2/2 verts sur le produit construit. Aucun essai ignoré parmi ceux de BAO-14. Mutations : 19 tuées
  sur 19 retenues (un survivant intermédiaire, tué après ajout d'un essai). `check-overlaps --statique --chantier BAO-14` au
  début et à la fin : aucun chevauchement (deux signes UC_PARTAGE déjà connus, UC-16 et UC-20, à découper au registre).
- Vérifié : aucune table, aucune migration, aucune méthode d'API, aucun droit nouveau, aucune dépendance nouvelle ; les fichiers
  gardés de la fiche (`recovery-fields.ts`, `catalog.ts`, `anonymize.ts`, essais d'inventaire) ne sont pas touchés ; méthodes de la
  bibliothèque intactes.
- Limites : l'écran d'insertion du Studio n'a pas d'essai à l'écran (sa logique `insertQuality` est couverte par
  `bao14-insertion`) ; copie partielle et projet en lecture prouvés sur l'écran rendu (`unit-web`), pas en e2e ; un droit
  « partiel » sur `items.create` cache « Préparer une campagne » (choix prudent, aucun refus inscrit) ; `EDITABLE_MODULES`
  reste à trois (le bloc passe par `studioInserts`) ; export Excel ou PDF de la matrice hors mission (BAO-16).
- Décisions ouvertes : questions 1 et 2 ci-dessus (propositions appliquées en attendant) ; Demandes 1 à 4.

### Relance 1 (2026-11-19) — corrections après la relecture adverse indépendante

Partie de `claude/bao-14-recette` (tête `0d9dc27`). Étape 4 (procès-verbal) toujours non commencée ; aucun verdict prononcé
par le logiciel. Hors de cette relance (orchestrateur) : D1 à D4, registre, STATUS, DECISIONS, § 8 de `docs/CONTRACTS.md`.
Chaque point : essai rouge d'abord (sortie gardée : 15 essais en échec sur 34, 5 fichiers sur 5), puis vert.

1. **Anomalie comptée dans plusieurs campagnes** — fait. La portée est lue dans la méthode (type visé par `anomalies.linkField`),
   plus devinée d'après l'élément visé : `AnomalyScope` et `anomalyScopeOf` (`src/core/quality/campaigns.ts` l. 74 et l. 199),
   comptage l. 177. Lien vers une exécution : comptée dans la campagne de cette exécution seulement. Lien vers le cas de test :
   la colonne s'intitule « Anomalies ouvertes sur ses cas de test (toutes campagnes) » (`RecetteTab.tsx` l. 34 et l. 78) et une
   phrase l'explique sous le tableau (l. 103, `data-quality="portee-anomalies"`) ; le total du projet compte chaque anomalie une
   fois. Guide : `docs/guide/05-phases-jalons.md` l. 208-212. Essais : `bao14-campagnes.test.ts` l. 59 (adapté : portée dite,
   double compte assumé et écrit), l. 108 (lien vers l'exécution : jamais compté par le cas de test) ; `bao14-onglet.test.ts`
   l. 155 et l. 162 ; e2e : colonne et phrase lues à l'écran.
2. **« Annuler » et le droit `items.delete`** — fait. `undoPreparation` prend la décision et ne fait aucun appel sans « oui »
   (`prepare.ts` l. 98, phrase `NO_DELETE_RIGHT` l. 38) ; droit lu par `decisionFor('items.delete')` (`RecetteTab.tsx` l. 349) ;
   bouton masqué sans ce droit (`PrepareOutcome`, l. 180 et l. 189). Essai : `bao14-onglet.test.ts` l. 140.
3. **Matrice : « exigence non visible » ≠ « cas de test sans exigence »** — fait. `hiddenRequirementTests` (champ rempli,
   exigence absente des éléments reçus) séparé de `orphanTests` (champ vide) (`traceability.ts` l. 55 et l. 126-129) ; liste à
   part avec sa phrase (`TraceabilityMatrix.tsx` l. 19-20 et l. 152) ; le résumé lu par le lecteur d'écran le compte. Essais :
   `bao14-matrice.test.ts` (unit) l. 72, (unit-web) l. 49.
4. **Campagne sans date de fin** — fait (repli, pas seulement une limite écrite). `campaignDate` = fin, sinon début
   (`campaigns.ts` l. 213, `compareCampaigns` l. 219) ; la matrice passe la date de début (`traceability.ts` l. 77). Une campagne
   sans aucune date passe après les autres. Guide l. 221-223. Essais : `bao14-campagnes.test.ts` l. 119, `bao14-matrice.test.ts`
   l. 79.
5. **« Préparer » et un cas déjà préparé** — fait. Un cas de test qui a déjà une exécution non supprimée dans la campagne n'en
   reçoit pas une seconde : `preparedTestIds` (`prepare.ts` l. 51), passé et rendu dans `skipped` (l. 76) ; à l'écran, sa case
   est désactivée avec « déjà dans la campagne, non ajouté » (`RecetteTab.tsx` l. 257) et le compte rendu le dit. Une exécution
   à la corbeille ou dans une autre campagne n'empêche rien. Essai : `bao14-onglet.test.ts` l. 121.
6. **Mineurs** — faits. Un `<tbody>` par exigence, titré par l'en-tête `scope="rowgroup"` (`TraceabilityMatrix.tsx` l. 107 ;
   essai unit-web l. 44). Dépendances des lectures de droit : `[projectId, writable, execType]` (`RecetteTab.tsx` l. 347-349).
   Essai que l'onglet lit par `callIfAllowed` et `decisionFor`, sans appel direct, et ne demande aucun droit sur un projet en
   lecture : `tests/unit-web/bao14-lectures.test.ts` (nouveau, 2 essais). Limite écrite ci-dessous (réserve de l'e2e).

**Mutations tuées (10/10)**, chacune sur les 5 fichiers d'essai touchés : portée toujours « cas de test » (2 en échec) ; date
de début ignorée (2) ; garde du droit de supprimer retirée (1) ; exécution à la corbeille comptée comme préparée (1) ; seconde
exécution ajoutée (1) ; exigence non visible prise pour « sans exigence » (2) ; « Annuler » montré sans droit (1) ; droit de
supprimer non lu (1) ; liens lus par un appel direct (2) ; un seul groupe de lignes sans `<tbody>` par exigence (1).

**Commandes exécutées** (décomptes recopiés de la sortie) :
- début : `npm ci` (dépendances absentes du conteneur), puis `npm run typecheck` : sortie 0 ;
  `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-14` : « Verdict : aucun chevauchement trouvé ».
- rouge : `npx vitest run tests/unit/bao14-campagnes.test.ts tests/unit/bao14-matrice.test.ts tests/unit-web/bao14-onglet.test.ts
  tests/unit-web/bao14-matrice.test.ts tests/unit-web/bao14-lectures.test.ts` : « Test Files 5 failed (5) ; Tests 15 failed |
  19 passed (34) ».
- vert, même commande : « Test Files 5 passed (5) ; Tests 34 passed (34) ».
- `npx vitest run tests/unit/bao14-*.test.ts tests/unit-web/bao14-*.test.ts tests/integration/bao14-*.test.ts
  tests/integration/scr-p-pack.test.ts tests/unit/stu-bibliotheque.test.ts tests/unit/guide-*.test.ts
  tests/unit/w3-2-guide-studio.test.ts tests/unit/dashboard.test.ts` : « Test Files 16 passed (16) ; Tests 227 passed (227) ».
- `npm run typecheck` : sortie 0 ; `npm run lint:boundaries` : « Frontières d'architecture : conformes. ».
- `node scripts/build.mjs` : sortie 0 ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao14-recette.spec.ts` :
  « 2 passed » (avant et après l'ajout de la vérification de la colonne « toutes campagnes »).
- fin : `npm run typecheck` : sortie 0 ; `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-14` : « Verdict : aucun
  chevauchement trouvé » (deux signes UC_PARTAGE déjà connus, UC-16 et UC-20, à découper au registre par l'orchestrateur).

**Limites**
- La réserve de l'e2e est **saisie par l'API** (`items.create` puis `items.transition` vers « bloquante »), pas par l'écran de
  saisie ; seule sa **levée** est faite à l'écran, dans sa fiche, par la personne.
- Un cas de test déjà préparé dans une campagne n'y est pas rejoué par « Préparer » : pour une seconde exécution dans la même
  campagne, la personne la crée elle-même (dit à l'écran et au guide).
- Sans droit `items.delete` acquis, les exécutions créées restent en place ; la personne les retire depuis leur fiche si elle
  en a le droit ailleurs.
- `tests/unit-web` entier n'a pas été relancé (seuls les fichiers BAO-14 y sont modifiés) ; les échecs connus du lecteur OneNote
  (composant `build/one` absent du conteneur) ne sont pas touchés.

### 2026-11-27 — moment C de l'étape 4 (coordination, D-274)

Relecture indépendante de niveau 3 : « conforme avec réserves », aucun bloquant ; cinq mutations rejouées et tuées ; sonde de non-fuite
(« Lou », qui ne lit que le type document) sans fuite. La partie serveur est intégrée ; **la tranche reste incomplète, comme le dit le
journal** : pas de bouton « Procès-verbal », pas d'e2e, pas de guide (UC-25 non prouvé sur le produit assemblé). *(Orchestrateur, moment C, D-274.)*
- **Pour la relance** : (M1, CH-12) `campaignRestriction` (`proces-verbal.ts` l. 38-55) réécrit la règle d'appartenance à une campagne
  de `qualityOverview` (`campaigns.ts` l. 150-185) : une seule fonction exportée par `campaigns.ts`, appelée par les deux ; (M2) au guide :
  après la version 2 du modèle (BAO-13), générer un nouveau procès-verbal ; (M5) `ListRestriction` déclaré trois fois, à dériver du
  schéma du contrat. *(Orchestrateur, moment C, D-274.)*
- **Demandes 5, 6, 7** : réponses de la coordination à écrire avec la relance (point d'entrée du bouton, guide 05, liste vide par
  type). *(Orchestrateur, moment C, D-274.)*
- **Annonces P-6** (M7) : écrites par la coordination aux journaux de BAO-13 et de BAO-15 et à la fiche SD au moment de la relance. *(Orchestrateur, moment C, D-274.)*

### 2026-11-27 — réponses de la coordination aux demandes 5, 6 et 7 (moment A, D-274)

- **Demande 7** : **acceptée** (choix le plus prudent) : une liste d'identifiants vide par type est admise et rend une liste vide, dite par
  `restricted` et une phrase. Inscrite au journal des contrats (§ 8). *(Orchestrateur, moment A, D-274.)*
- **Demande 5** : **option (a)** : un point du contrat d'interface `ProjectContext` (`src/renderer/features/types.ts`),
  `generateDocument?(p: { templateId?: string | null; restrictLists: { typeKey: string; itemIds: string[] }[]; restrictNotes: string[] }): void`,
  rendu par `ProjectPage` avec `GenerateDialog` ; aucune exception de frontière. Le point de contrat est écrit par la coordination ; le
  rendu dans `ProjectPage` attend l'intégration de EQUIPE-DROITS étape 3a (CH-267, même fichier). *(Orchestrateur, moment A, D-274.)*
- **Demande 6** : le texte proposé est accepté ; il entre au guide 05 avec le bouton. *(Orchestrateur, moment A, D-274.)*
- **Relance 1 de l'étape 4** (bouton par campagne, e2e du troisième parcours, guide 05, et les mineurs M1, M2, M5 du moment C) : lancée
  après l'intégration de EQUIPE-DROITS 3a et de TB-3 (M5 touche `documents/service.ts`, tenu par TB-3). *(Orchestrateur, moment A, D-274.)*

## Étape 4, lancement (moment A, ORCH)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Arbre lu : `b379be875`. Demande du propriétaire du 2026-11-27
(lancer BAO-14 étape 4, BAO-7 étape 2 b, BAO-13 étape 2, puis le tableau blanc), écrite mot pour mot en D-274. Corrigée après la
relecture indépendante de niveau 3 (R1 à R5, R8). *(Orchestrateur, moment A, D-274.)*

**UC** : UC-25 (procès-verbal prérempli depuis les données réelles de la campagne, valeur absente signalée, jamais inventée).
Aucun UC clos. *(Orchestrateur, moment A, D-274.)*

**Constat vérifié (tête `b379be875`)**

- `documents.generate` est l. 1070-1095 de `src/core/contracts/api/documents.ts` (l. 1003-1023 cités plus haut ont bougé) ; aucun
  paramètre ne restreint une liste. Modèle d'un paramètre d'identifiants croisés : `itemIds` de `documents.exportView`
  (l. 734-760). *(Orchestrateur, moment A, D-274.)*
- `src/core/documents/sources.ts` : `listItems` l. 344-354 rend tous les éléments vivants du type, selon le filtre ; `DataContext`
  l. 239-249 ; `buildRenderModel` l. 374-411 l'appelle pour chaque liste. *(Orchestrateur, moment A, D-274.)*
- `src/backend/modules/documents/service.ts` : `generate` l. 2967 (synchrone, `inOneInstant` l. 2993) ; contexte l. 3043 par
  `dataContext` (l. 2302-2312, tous les éléments du projet) ; compte rendu l. 3061, rangé avec la version (colonne `report`, rendue
  par la lecture du document). `assertReadsEveryUsedItem` (l. 2363-2485) refuse la génération si **un** élément vivant d'un type
  listé n'est pas lu (l. 2477) ; `regenerationSources` (l. 2320-2361) prépare ce contrôle **par type** avant une régénération.
  *(Orchestrateur, moment A, D-274.)*
- **Piège vérifié, les écarts** : `divergenceReport` (l. 4738-4776) recalcule les valeurs actuelles **sans** restriction (l. 4775) et
  les compare aux lignes générées : tout élément du type hors de la campagne deviendrait une ligne « ajoutée » (`row_added`).
  **Piège vérifié, la régénération** : « Régénérer » (`DocumentView.tsx` l. 495) rappelle `documents.generate` avec `documentId` :
  sans restriction rangée, la liste s'élargirait en silence. *(Orchestrateur, moment A, D-274.)*
- Écran : `GenerateDialog.tsx` (zone SD) a `templateId` en prop (l. 17) et appelle `documents.generate` l. 148-154 ; aucune prop pour
  une restriction. Le procès-verbal fourni `generique.pv_recette` v1 a une seule liste, `verifications` (colonnes `ref`, `titre`,
  `statut`) ; `reserves` y est un emplacement **simple** « saisi par une personne » (journal de BAO-13, l. 268-282).
  *(Orchestrateur, moment A, D-274.)*
- `anonymize.ts` : un champ de type `person` d'un élément est relevé (l. 775-791, `personKeysOf` l. 777-784), puis chaque occurrence
  du nom est remplacée dans tout l'export ; les l. 216-225 citées plus haut ne portent plus cette règle. *(Orchestrateur, moment A, D-274.)*
- Guide 05 : section « ## La recette » l. 198 ; la liste se termine l. 226 (« Matrice de traçabilité ») ; BAO-15 écrit en même temps
  sa sous-section « ### Impacts, report et dates réelles » (l. 230). *(Orchestrateur, moment A, D-274.)*

**Ce que la coordination fait avant le lancement**

- **Jeton du contrat des documents (R5)** : BAO-14 est **le premier** titulaire après BAO-16 (règle unique de CH-131 : BAO-14
  étape 4, puis TB-3, puis BAO-13 étape 2). **La session tient le jeton pendant sa tranche et écrit elle-même** son changement de
  `documents.ts`, borné ci-dessous ; elle le rend à l'intégration. Les l. 4-9 et l. 131 de cette fiche sont recalées (BAO-13 étape 2
  ne dépend pas de cet ajout). *(Orchestrateur, moment A, D-274.)*
- **Demande 2 (signataires) tranchée avec BAO-13 — choix de la coordination** : un emplacement de modèle n'a pas de type ; le type
  est celui du **champ du type Document de la méthode** auquel la personne le relie. Le modèle v1 de BAO-13 ne change pas.
  `signataires` se relie à un champ de type **`person`** du type Document (alors relevé et pseudonymisé par l'export anonymisé,
  `anonymize.ts` l. 775-791). BAO-14 ne crée aucun champ dans une méthode ; relié à un champ d'un autre type, la génération depuis la
  campagne montre un **avertissement** (jamais un refus), et le guide le dit. Aucune demande à SAV-ANON-COURRIELS.
  *(Orchestrateur, moment A, D-274.)*
- **Réserves de la campagne — choix de la coordination** : `reserves` reste l'emplacement simple saisi de la v1. La liste des réserves
  de la campagne viendra par une **version 2** de `generique.pv_recette` (liste `reserves_campagne`, colonnes `ref`, `titre`,
  `statut`), publiée par BAO-13 à son étape 2 (demande recopiée dans sa fiche, P-9). La restriction ci-dessous porte sur le
  **type** : elle couvrira cette liste sans autre changement. Limite écrite au guide en attendant. *(Orchestrateur, moment A, D-274.)*

**Ce qui est demandé**

1. **Contrat** : paramètre facultatif de `documents.generate` `restrictLists?: { typeKey: string; itemIds: string[] }[]` (au plus
   20 types, aucun type en double, au moins un identifiant par type, `EXPORT_IDS_MAX` identifiants en tout). Chaque liste du modèle
   qui porte ce type ne garde que ces identifiants, parmi les éléments vivants de ce type du projet, dans l'ordre des références ; un
   identifiant inconnu, d'un autre type, d'un autre projet ou supprimé est ignoré sans le dire ; zéro ligne restante : liste vide,
   dite au compte rendu. Absent : génération identique. Avec `documentId` : refus `VALIDATION` (« Une génération restreinte crée
   toujours un nouveau document. »). La forme `{ slot, itemIds[] }` proposée plus haut (l. 125) est remplacée : l'onglet connaît les
   types par `modules.quality`, pas les emplacements du modèle choisi dans la fenêtre. *(Orchestrateur, moment A, D-274.)*
2. **Restriction rangée, jamais rendue (R1)** : la version range, dans son JSON `report`, sous une clé interne, les identifiants
   retenus ; **aucune** réponse ne les rend (lecture du document, de ses versions, compte rendu de génération, écarts). Le type public
   `GenerationReport` ne reçoit qu'un champ additif facultatif réduit à un nombre par type : `restricted?: { typeKey: string; label:
   string; rows: number }[]`. **Borne basse (R2)** : seuls les identifiants **des lignes écrites** sont rangés (jamais la liste
   reçue), donc au plus le nombre de lignes du document. Une régénération (`documentId`) réapplique la restriction de la dernière
   version générée et le dit (`notices`) ; `divergenceReport` recalcule les valeurs actuelles avec la même restriction. Le rejeu n'est
   pas touché (`recordedVersionSchema.report` est déjà un `z.record(…, z.unknown())`, l. 646). *(Orchestrateur, moment A, D-274.)*
3. **Écran** : depuis une campagne, « Procès-verbal » ouvre `GenerateDialog` (pas de recopie), avec `restrictLists` calculé par une
   fonction pure de `src/core/quality/` (exécutions de la campagne par `executions.campaignField`, anomalies de la campagne selon
   `AnomalyScope`, réserves par `reserves.campaignField`) et une phrase « Listes limitées à la campagne « … » ». Modèle proposé :
   celui dont `originRef` est `generique.pv_recette` s'il y en a un seul, sinon la personne choisit. Reprise (B3) : « aucune » par
   défaut ; `decision`, `signataires`, `date_decision` vides. Aucun verdict, aucune signature écrits par le produit.
   *(Orchestrateur, moment A, D-274.)*
4. Droits : **aucun changement** de `assertReadsEveryUsedItem` ni de `regenerationSources` ; un compte qui ne lit pas tous les
   éléments d'un type listé reste refusé, comme aujourd'hui. Aucun refus inscrit « pour voir » : l'onglet ne montre le bouton que si
   `decisionFor('documents.generate')` rend « oui ». *(Orchestrateur, moment A, D-274.)*
5. Guide 05 : un point « Procès-verbal » dans « ## La recette », **au plus tard à la suite de la l. 226** ; rien après la l. 226 (la
   phrase l. 228-229 et la sous-section de BAO-15, écrite en même temps, ne sont pas touchées). *(Orchestrateur, moment A, D-274.)*

**Limites à écrire au journal et au guide**

- **R3, postes de versions mêlées** : un poste d'une version plus ancienne du produit ignore la clé interne ; s'il régénère ou
  compare le procès-verbal, la liste s'élargit. Dit au guide ; aucune garde dans cette étape. *(Orchestrateur, moment A, D-274.)*
- **R4, contrôle par type** : `regenerationSources` (l. 2320-2361) et `assertReadsEveryUsedItem` décident la lecture **par type** :
  la restriction ne réduit pas ce contrôle ; un compte qui ne lit qu'une partie des exécutions ne génère pas le procès-verbal.
  *(Orchestrateur, moment A, D-274.)*

**Fichiers attribués et passages bornés**

- Fichiers du chantier : ceux de cette fiche (`src/core/quality/**`, `src/renderer/features/quality/**`, essais `bao14-*`,
  `tests/fixtures/bao14/**`, cette fiche) ; guide `docs/guide/05-phases-jalons.md`, point 5 ci-dessus seulement. *(Orchestrateur, moment A, D-274.)*
- Passages bornés (CH-250, CH-251), **la session tient le jeton du contrat des documents pendant la tranche** : *(Orchestrateur, moment A, D-274.)*
  - `src/core/contracts/api/documents.ts` : `documents.generate` (l. 1070-1095) et `GenerationReport` (l. 322-351), ajouts
    facultatifs et leurs commentaires ; rien d'autre ;
  - `src/core/documents/sources.ts` (zone COORD, `UC24.correspondances`) : un champ facultatif de `DataContext` (l. 239-249) et le
    filtre de `listItems` (l. 344-354) ; rien d'autre ;
  - `src/backend/modules/documents/service.ts` (zone SD, active sans session) : signature et contrôles de `generate` (l. 2967 et
    suivantes), `dataContext` (l. 2302-2312) et son appel l. 3043, compte rendu l. 3061, relecture de la restriction de la dernière
    version (régénération), retrait de la clé interne dans les réponses, `divergenceReport` l. 4775 ; rien d'autre ;
    `regenerationSources` et `assertReadsEveryUsedItem` non modifiés ;
  - `src/renderer/features/documents/GenerateDialog.tsx` (zone SD) : prop facultative `restrictLists` et sa phrase, transmises à
    l'appel l. 148-154 ; rien d'autre ;
  - `src/backend/modules/sync/recovery-fields.ts` : **aucune ligne** (l. 175 : `create('title', 'fields.*')` ; identifiants seuls),
    à confirmer par `tests/integration/recovery-fields-inventory.test.ts`.
- Annonces P-6 : fin de la fiche SD (`docs/conception/propositions-2026-10-17/sync-documents.md`) pour `service.ts` et
  `GenerateDialog.tsx` ; journal de BAO-13 (choix « signataires », version 2 demandée) ; journal de BAO-15 (guide 05).
  *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord (sortie gardée)**

- Rouges : `documents.generate` avec `restrictLists` refusé par le schéma (`VALIDATION`) ; procès-verbal d'une campagne qui contient
  les exécutions d'une autre campagne ; écarts d'un procès-verbal restreint qui montrent des lignes « ajoutées ». *(Orchestrateur, moment A, D-274.)*
- Verts : `tests/unit/bao14-restriction.test.ts` (pur : `listItems` et `buildRenderModel` avec et sans restriction ; sans elle, modèle
  de rendu **égal** à celui d'avant) ; `tests/integration/bao14-proces-verbal.test.ts` (seules les lignes de la campagne dans le
  fichier ; `decision`, `signataires`, `date_decision` vides même après un procès-verbal précédent ; refus avec `documentId` ;
  régénération qui garde la restriction ; écarts sans ligne hors campagne ; rangés = identifiants des lignes écrites seulement ;
  **sous un compte qui ne lit pas les exécutions** : la lecture du document, de ses versions et de ses écarts ne rend aucun
  identifiant rangé, seulement `restricted` par type ; export anonymisé : nom d'un signataire relié à un champ `person` remplacé) ;
  `tests/e2e/bao14-recette.spec.ts` (troisième parcours : « Procès-verbal », génération, compte rendu des valeurs absentes ; thème
  sombre). Rejouer `tests/unit/documents.test.ts`, `tests/integration/documents.test.ts`, `b2-generation-champs`, `b3-reprise-plan`,
  `recovery-fields-inventory`, e2e `documents.*`. *(Orchestrateur, moment A, D-274.)*
- **Mutations (au moins trois)** : (1) restriction ignorée ; (2) identifiant d'un autre type gardé ; (3) régénération qui élargit la
  liste ; (4) écarts calculés sans la restriction ; (5) `decision` préremplie depuis le procès-verbal précédent ; (6) restriction
  appliquée sans `restrictLists` ; (7) clé interne rendue par la lecture du document ; (8) liste reçue rangée au lieu des lignes
  écrites. *(Orchestrateur, moment A, D-274.)*

**Niveau** : niveau 1, Opus 5.5, effort moyen (écrit l. 15-17, confirmé). La partie « restriction rangée, jamais rendue » (R1) et
l'essai sous un compte qui ne lit pas les exécutions sont **relus au niveau 3** au moment C. Branche proposée :
`claude/bao-14-proces-verbal`, depuis la tête de `claude/orch-sauvegarde`. *(Orchestrateur, moment A, D-274.)*

**Dépendances et chevauchements** : en même temps que BAO-7 (2 b puis 3 ; aucun fichier commun) ; TB-3 puis BAO-13 étape 2
**après** le moment C de cette étape ; BAO-15 : guide 05, endroits distincts (point 5) ; BAO-8 (`src/core/finance/**`,
`src/core/portfolio/**`, `portfolio-print.ts`), BAO-26 (`src/core/leveling/**`), sondages (`src/core/surveys/**`), tableau blanc
(`src/core/diagrams/whiteboard-*`) : aucun fichier commun. `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-14`
au début et à la fin. *(Orchestrateur, moment A, D-274.)*
```

### Étape 4 (2026-11-27) — journal de la session (procès-verbal généré, jeton du contrat des documents)

Partie de la tête de `claude/orch-sauvegarde` (`791f7ec09`). La branche distante `claude/bao-14-recette` portait les anciens
commits des étapes 1 à 3 (`7e8b448f2`), déjà ancêtres de cette tête : le premier push a été refusé parce que la copie était
superficielle (« unrelated histories ») ; après `git fetch --deepen`, `7e8b448f2` est ancêtre de `HEAD`, le push est une avance
simple, sans fusion ni réécriture. Machine vérifiée : `node_modules` (320 paquets), Electron (`node_modules/electron/dist`),
`build/one`, `build/access`, Bubblewrap (`/usr/bin/bwrap`) présents ; aucune installation faite.

**UC** : UC-25 en partie (procès-verbal prérempli depuis les données réelles d'une campagne, valeur absente signalée) — **côté
serveur et fenêtre seulement** ; le bouton de l'onglet attend un point d'entrée (Demande 5). Aucun UC clos.

**Fait, point par point (consigne « Ce qui est demandé »)**
1. **Contrat** — fait. `documents.generate` reçoit `restrictLists?: { typeKey; itemIds[] }[]` (1 à 20 types, sans doublon,
   `EXPORT_IDS_MAX` identifiants en tout ; liste vide d'un type admise : Demande 7) ; `GenerationReport.restricted?: { typeKey;
   label; rows }[]` (un nombre par type) (`src/core/contracts/api/documents.ts`, `GenerationReport` et `documents.generate`,
   avec leurs commentaires). Avec `documentId` : refus `VALIDATION` « Une génération restreinte crée toujours un nouveau
   document. » (`service.ts`, début de `generate`).
2. **Restriction rangée, jamais rendue** — fait. `sources.ts` : champ facultatif `restrict` de `DataContext` et filtre de
   `listItems` (seul changement). `service.ts` : `dataContext` reçoit la restriction ; les identifiants **des lignes écrites**
   (`writtenIds`, jamais la liste reçue) sont rangés sous la clé interne `RESTRICTION_REPORT_KEY` du JSON `report` de la version ;
   `publicReport` la retire à la lecture d'une version (`documents.get`, `documents.list`, réponse de `documents.generate` :
   l'objet rendu n'a jamais la clé) ; régénération (`documentId`) : restriction de la dernière version générée réappliquée et
   dite (`notices` : « Listes limitées comme à la version N… ») ; `divergenceReport` recalcule avec la même restriction ; liste
   restreinte sans ligne : phrase au compte rendu. `assertReadsEveryUsedItem` et `regenerationSources` **non modifiés** (ils
   lisent `ctx.items`, jamais `listItems` : le contrôle reste par type). Rejeu non touché : la clé voyage dans
   `recordedVersions` (`report` déjà `z.record(…, z.unknown())`) et est retirée à la lecture sur l'autre poste par le même
   `publicReport` ; une opération refusée ne garde rien du compte rendu (`recovery-fields.ts` l. 187-188 : `recordCreation`
   garde titre et champs, `recordVersion` rien) — lu, non essayé à deux postes.
3. **Écran** — fait en partie. `GenerateDialog.tsx` : props facultatives `restrictLists` et `restrictNotes`, transmises à l'appel
   pour un nouveau document seulement, phrases dites sous le modèle ; rien d'autre (reprise « aucune » par défaut, aucune valeur
   préremplie par la restriction). `src/core/quality/proces-verbal.ts` (pur) : `campaignRestriction` (exécutions par
   `executions.campaignField`, **cas de test de ces exécutions** — ajout proposé, plus prudent : une liste du procès-verbal
   reliée aux cas de test ne montre que ceux de la campagne —, anomalies selon `AnomalyScope`, réserves par
   `reserves.campaignField` ; un rôle vide rend une liste vide), `pvTemplateChoice` (modèle dont `originRef` est
   `generique.pv_recette`, ou commence par `generique.pv_recette ` comme « generique.pv_recette v1 », s'il y en a un seul),
   `signatairesWarning` (avertissement, jamais un refus), `restrictionSentence`, `pvDialogProps`. **Non fait** : le bouton
   « Procès-verbal » de l'onglet (frontière `features/quality` → `features/documents` interdite ; Demande 5).
4. **Droits** — aucun changement ; aucun appel « pour voir » ajouté (l'onglet n'a pas changé).
5. **Guide 05** — non écrit (Demande 6, texte proposé) : le guide ne décrit pas un bouton absent.

**Fichiers modifiés** : `src/core/contracts/api/documents.ts`, `src/core/documents/sources.ts`,
`src/backend/modules/documents/service.ts`, `src/renderer/features/documents/GenerateDialog.tsx` (passages bornés, jeton tenu) ;
`src/core/quality/proces-verbal.ts` (nouveau) ; `tests/fixtures/bao14/methode.ts` (`methodePV`, `PV_BINDINGS`) ; essais
`tests/unit/bao14-restriction.test.ts`, `tests/integration/bao14-proces-verbal.test.ts`, `tests/unit-web/bao14-proces-verbal.test.ts`
(nouveaux) ; cette fiche. `recovery-fields.ts` : aucune ligne (confirmé par `recovery-fields-inventory`, vert). Aucune table,
aucune migration, aucun droit, aucune dépendance.

**Commandes et résultats (recopiés de la sortie)**
- début : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-14` : « Verdict : aucun chevauchement trouvé ».
- rouge : `npx vitest run tests/unit/bao14-restriction.test.ts tests/integration/bao14-proces-verbal.test.ts` : unit en échec à
  l'import (« Cannot find module '../../src/core/quality/proces-verbal' ») ; intégration « Tests 8 failed | 2 passed (10) »,
  chaque échec « PosError: Paramètres invalides. » (`restrictLists` refusé par le schéma strict). Les deux essais verts d'avant
  (« sans restrictLists », « bornes ») étaient attendus verts.
- vert, même commande : « Tests 18 passed (18) » (après correction d'un essai : `documents.list` refusé au lecteur des seuls
  documents est un refus attendu, rangé avec les réponses vérifiées).
- unit-web : `npx vitest run tests/unit-web/bao14-proces-verbal.test.ts` : « Tests 4 passed (4) ».
- ensemble : `npx vitest run tests/unit/bao14-*.test.ts tests/unit-web/bao14-*.test.ts tests/integration/bao14-*.test.ts
  tests/integration/scr-p-pack.test.ts tests/unit/stu-bibliotheque.test.ts tests/unit/documents.test.ts
  tests/integration/documents.test.ts tests/integration/b2-generation-champs.test.ts tests/integration/b3-reprise-api.test.ts
  tests/integration/recovery-fields-inventory.test.ts tests/integration/acces-regeneration.test.ts tests/unit/guide-*.test.ts` :
  « Test Files 23 passed (23) ; Tests 475 passed (475) ». Avant : `b3-reprise-deux-postes`, `bao13-bibliotheque`,
  `documents-replication-deux-postes` et les mêmes : « Test Files 9 passed (9) ; Tests 180 passed (180) » ; unit-web
  `b2-mots-modeles`, `b3-reprise-ecrans`, `b4-reprise-ecrans`, `sm19-ecrans-modele`, `b2-generer-formulaire` : « Tests 52 passed (52) ».
- `npm run typecheck` : sortie 0 ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. ».
- `node scripts/build.mjs` : sortie 0 ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao14-recette.spec.ts
  tests/e2e/documents.spec.ts tests/e2e/b2-modeles-champs.spec.ts tests/e2e/b3-reprise.spec.ts tests/e2e/documents-exemple.spec.ts` :
  « 12 passed » ; les dix autres `tests/e2e/documents-*.spec.ts` : « 13 passed ».
- fin : `check-overlaps --statique --chantier BAO-14` : « Verdict : aucun chevauchement trouvé » (signes UC_PARTAGE connus).

**Mutations (15 tuées sur 15)**, chacune appliquée seule puis retirée (`git checkout`), essais `bao14-restriction` +
`bao14-proces-verbal` (serveur) ou `bao14-proces-verbal` unit-web (fenêtre) :
(1) restriction ignorée dans `listItems` (7 en échec) ; (2) identifiant d'un autre type gardé (2) ; (3) régénération qui élargit
(1) ; (4) écarts calculés sans la restriction (1) ; (6) clé rangée sans `restrictLists` (1) ; (7) clé interne rendue par la
lecture du document (2) ; (8) liste reçue rangée au lieu des lignes écrites (4) ; refus avec `documentId` retiré (1) ; réserve
d'une autre campagne (2) ; portée des anomalies ignorée (1) ; rôle vide omis (1) ; plusieurs modèles : le premier proposé (1) ;
avertissement sur tout champ (1) ; restriction envoyée avec `documentId` par la fenêtre (2) ; phrase non dite (1).
Mutation (5) « `decision` préremplie depuis le procès-verbal précédent » : le serveur ne préremplit rien (essai « un
procès-verbal précédent… » vert) et la fenêtre garde la reprise « aucune » par défaut (garde de source) ; sans écran
interactif (pas d'environnement DOM dans `tests/unit-web`), la mutation de la fenêtre n'est pas jouée : à faire à l'e2e avec
le bouton (Demande 5).

**Essai sous un compte qui ne lit pas les exécutions (pour la relecture de niveau 3)** : compte « Lou » (`projects.get` et
lecture du seul type `document`) : `items.get` d'une exécution refusé ; `documents.get` rend `restricted` (nombres) ; réponses
ou refus de `documents.get`, `documents.list`, `documents.divergences` : aucune clé interne, aucun identifiant d'exécution ni
de réserve. Export anonymisé (`backup.exportData`, `anonymizeOthers`) : le nom saisi dans `signataires` (champ `person`)
n'apparaît plus dans le fichier.

**Limites**
- Bouton « Procès-verbal » absent de l'onglet ; e2e du troisième parcours non écrit (Demande 5). Le chemin est prouvé par
  l'API réelle et par le rendu de la fenêtre, pas sur le produit assemblé par un clic.
- R3 : un poste d'une version plus ancienne ignore la clé interne ; s'il régénère ou compare le procès-verbal, la liste
  s'élargit (aucune garde). R4 : contrôle de lecture par type inchangé : un compte qui ne lit qu'une partie des exécutions ne
  génère pas le procès-verbal.
- Régénération : seuls les éléments retenus à la première génération sont repris ; une exécution ajoutée ensuite à la campagne
  n'entre pas (dit par la phrase du compte rendu) : générer un nouveau procès-verbal.
- Réserves de la campagne en liste : attendent `generique.pv_recette` v2 (`reserves_campagne`, BAO-13 étape 2) ; la
  restriction par type les couvrira sans autre changement.
- La clé interne voyage dans l'opération répliquée et dans les sauvegardes (identifiants opaques, jamais rendus par une réponse).
- `ref` (lecture d'un champ de lien) est recopié en quatre lignes dans `proces-verbal.ts` (non exporté par `campaigns.ts`).

**Texte proposé pour le § 8 de `docs/CONTRACTS.md`**
> 2026-11-27 — BAO-14 étape 4 (jeton CH-131/CH-250/CH-251, D-274) : `documents.generate` reçoit `restrictLists?: { typeKey:
> string; itemIds: string[] }[]` (facultatif, additif ; 1 à 20 types, sans doublon, `EXPORT_IDS_MAX` identifiants en tout ;
> liste vide d'un type admise) : chaque liste du modèle de ce type ne garde que ces identifiants parmi les éléments vivants du
> type, dans l'ordre des références ; un identifiant inconnu, d'un autre type, d'un autre projet ou supprimé est ignoré sans le
> dire. Absent : génération identique. Avec `documentId` : `VALIDATION`. `GenerationReport.restricted?: { typeKey; label; rows
> }[]` (additif, un nombre par type). Les identifiants des lignes écrites sont rangés sous une clé interne du compte rendu de la
> version, réappliqués par la régénération et les écarts, retirés de toute réponse. `DataContext.restrict?` (noyau, additif).
> Contrôle de lecture inchangé (par type). Jeton rendu à l'intégration (suivant : TB-3, puis BAO-13 étape 2).


### Relance 1 de l'étape 4 (2026-11-27) — journal de la session (bouton « Procès-verbal », M1, guide 05)

Partie de la tête de `claude/orch-sauvegarde` (`3abf5fd9b`). Machine vérifiée, aucune installation faite par la session :
`node_modules` (320 paquets), Electron (`node_modules/electron/dist`), `build/one`, `build/access`, Bubblewrap (`/usr/bin/bwrap`).
Clone superficiel : `git fetch --deepen=2000 origin claude/orch-sauvegarde` fait, base `990da057` lisible (`git cat-file -t` : `commit`).
La branche distante `claude/bao-14-recette` (`50797ace9`) est ancêtre de `HEAD` (`git merge-base --is-ancestor` vrai) : push en avance
simple, sans fusion. Hors projet : un `npx tsx` lancé une fois pour lire la méthode a mis `tsx` dans le cache de `npx` (aucune
dépendance du dépôt, `package.json` non touché).

**UC** : UC-25 — procès-verbal d'une campagne généré depuis l'onglet « Recette » sur le produit assemblé (troisième parcours e2e).
UC-16 et UC-11 : compteurs inchangés, désormais calculés par la règle commune.

**Fait, point par point (section « Relance 1 de l'étape 4 »)**
1. **Fournisseur** — fait. `src/renderer/features/documents/index.tsx` déclare `documentGenerator.render(ctx, demande, fermer)`, qui
   rend `GenerateDialog` avec `templateId` (`null` si absent : la fenêtre laisse choisir), `restrictLists`, `restrictNotes` ;
   `onClose` et `onDone` ferment. `GenerateDialog.tsx`, `documents/service.ts`, `types.ts`, `registry.ts` : non touchés.
2. **Page projet (CH-270)** — fait, hors des l. 288-296. `ProjectPage.tsx` : `generateDocumentEntry(generator, copie, open)` (exporté,
   pur) ; `generateDocument` présent seulement si `documentGenerator()` rend un fournisseur **et hors copie partielle** (proposition, la
   plus prudente : aucune écriture en copie ; sans effet visible, les onglets de module n'y sont pas montrés). État de la demande
   (`useState<GenerateDocumentRequest | null>`) déclaré avant le `useMemo` de `ctx` ; `setState` passé tel quel ; demande effacée au
   changement de projet ; rendu `generator.render(ctx, docRequest, closeDocRequest)` en fin de page. Aucun import de `features/documents`.
3. **Bouton « Procès-verbal »** — fait. `RecetteTab.tsx` : colonne « Procès-verbal » du tableau des campagnes, un bouton par
   campagne (nom accessible « Procès-verbal de la campagne CP-n — titre »), montré seulement si `ctx.generateDocument` existe, si
   `decisionFor('documents.generate', projet)` rend « oui » (« partiel » le cache) et si le projet s'écrit ; le droit n'est lu que si
   les deux autres conditions tiennent. Au clic, `openProcesVerbal` : `documents.listTemplates` puis `documents.getTemplate` du modèle
   proposé, par `callIfAllowed` ; `generateDocument(pvDialogProps(…))` avec les listes calculées sur `ctx.items` (ce que le compte lit,
   D-267). Lecture refusée (droit de lire les modèles non acquis) : la fenêtre s'ouvre sans modèle imposé, avec les listes restreintes ; lecture en échec : une phrase (`role="alert"`), la fenêtre ne s'ouvre pas *(rectifié par l'orchestrateur à l'intégration, relecture du moment C, mineur 1)*. Aucun rôle ni droit changé.
4. **M1 (CH-12)** — fait. `campaigns.ts` exporte `campaignMembership(def, config, items)` → `(campagneId) => { executions, tests,
   anomalies, reserves }` (tri fait une fois), `refField` et `byRef` ; `qualityOverview` et `campaignRestriction` l'appellent ;
   `traceability.ts` reprend `refField` et `byRef` (ses deux copies retirées) : `ref` et le tri ne sont écrits qu'une fois.
   Conséquence de l'unification (proposition, la plus prudente) : réserves déclarées **sans** `campaignField` → liste vide dans le
   procès-verbal, comme les compteurs (avant : type omis, donc toutes les réserves du projet dans la liste).
5. **Guide 05** — fait. Point « Procès-verbal » (texte de la demande 6) ajouté en fin de liste de « ## La recette », avec M2
   (« après la version 2 du modèle, générez un nouveau procès-verbal ») et une phrase sur la condition du bouton (droit de générer,
   projet ni clôturé ni archivé). Aucune phrase existante modifiée.
6. **M5** — non fait (hors relance) : `ListRestriction` reste déclaré dans `proces-verbal.ts`.

**Fichiers modifiés** : `src/core/quality/{campaigns,proces-verbal,traceability}.ts`, `src/renderer/features/quality/RecetteTab.tsx`,
`src/renderer/features/documents/index.tsx` (déclaration du fournisseur), `src/renderer/features/projects/ProjectPage.tsx` (CH-270),
`docs/guide/05-phases-jalons.md`, `tests/e2e/bao14-recette.spec.ts` (troisième essai) ; nouveaux : `tests/unit/bao14-regle-campagne.test.ts`,
`tests/unit-web/bao14-bouton-pv.test.ts` ; cette fiche.

**Commandes et résultats (recopiés de la sortie)**
- début : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-14` : « Verdict : aucun chevauchement trouvé ».
- rouge M1 (sources `src/core/quality/*` de `HEAD` remises le temps de l'essai) : `npx vitest run tests/unit/bao14-regle-campagne.test.ts` :
  « Tests 4 failed | 2 passed (6) » (égalité des deux portées, réserves sans champ de campagne, garde de source ; les deux verts :
  ordre et portée « exécution », déjà justes avant).
- rouge écran : `npx vitest run tests/unit-web/bao14-bouton-pv.test.ts` : « Tests 9 failed | 2 passed (11) » (les deux verts : « sans le
  droit » et « projet clos » — aucun bouton, vrai avant le bouton).
- rouge e2e (produit construit depuis les sources de `HEAD`) : `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node
  scripts/run-e2e.mjs tests/e2e/bao14-recette.spec.ts -g "Procès-verbal"` : « 1 failed », « Expected: 2 Received: 0 » sur
  `[data-quality="proces-verbal"]`.
- vert : `npx vitest run tests/unit-web/bao14-bouton-pv.test.ts tests/unit/bao14-regle-campagne.test.ts` : « Tests 17 passed (17) ».
- vert e2e : `node scripts/build.mjs` (sortie 0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao14-recette.spec.ts` :
  « 3 passed » (dont le troisième parcours : campagne avec une exécution, une anomalie et une réserve, deux boutons, clic sur CP-1,
  modèle proposé et verrouillé, phrase de restriction, document généré ; fichier avec l'exécution de CP-1 et sans celle de CP-2 ;
  `restricted` = exécution 1, cas de test 0, anomalie 0, réserve 0 ; décision, date et signataires absents, signalés ; aucune
  requête hors du poste). Voisins : `tests/e2e/documents.spec.ts tests/e2e/equipe-droits-3a-droits-ecran.spec.ts` : « 4 passed ».
- non-régression : essais qui citent la page projet, le registre, le module des documents, `core/quality`, l'onglet ou le guide
  (30 fichiers, dont les deux nouveaux) + `bao14-proces-verbal` (unit-web), `tests/integration/bao14-*`, `tests/unit/guide-*`, `ui-sombre-clair-identique`,
  `onglets-projet-garde`, `scr-p-pack` : « Test Files 40 passed (40) ; Tests 606 passed (606) ». `tests/unit-web` entier :
  « Test Files 430 passed (430) ; Tests 4380 passed (4380) ».
- `npm run typecheck` : sortie 0 ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. ».
- fin : `check-overlaps --statique --chantier BAO-14` : « Verdict : aucun chevauchement trouvé » (signe UC_PARTAGE connu, UC-16).

**Mutations (tuées, chacune appliquée seule puis retirée par recopie du fichier gardé)**
(p1) bouton sans le droit (`pvRight… === 'yes'` retiré) : 1 en échec (« sans le droit `documents.generate`… : aucun bouton ») ;
(p2) liste non restreinte (`restrictLists: []` dans `pvDialogProps`) : 3 en échec (`bao14-restriction` et deux essais du clic) ;
(p3a) règle recopiée à l'identique dans `campaignRestriction` : 1 en échec (garde de source) ; (p3b) règle recopiée avec un tri
non numérique : 5 en échec (égalité, ordre, portée, garde) ; (p4) `generateDocument` présent sans fournisseur : 1 en échec
(« un fournisseur → présent ; aucun → absent ; copie partielle → absent »).

**Limites**
- Le modèle v1 du procès-verbal n'a qu'une liste (exécutions) : l'e2e prouve dans le fichier la limite des exécutions ; pour les
  cas de test, anomalies et réserves, il prouve que chaque type est restreint (`restricted`, 0 ligne écrite), et l'unit-web prouve
  les identifiants envoyés. Réserves en liste : attendent la v2 (BAO-13 étape 2).
- Le troisième parcours se joue en espace local (un compte, tous les droits) ; le cas d'un compte d'équipe sans le droit
  `documents.generate` est prouvé à l'écran rendu (unit-web), pas en e2e.
- Mutation (5) de l'étape 4 (« décision préremplie ») : l'e2e vérifie qu'aucune décision n'est écrite et la capture montre les
  champs vides ; la mutation de la fenêtre elle-même n'a pas été rejouée.
- Le bouton reste « Procès-verbal » même si aucun modèle issu du procès-verbal générique n'existe : la fenêtre s'ouvre alors sans
  modèle imposé (la personne choisit), ou dit qu'aucun modèle n'est utilisable.

**Points ouverts** : M5 (après BAO-13 étape 2) ; les deux propositions ci-dessus (copie partielle sans `generateDocument` ; réserves
sans champ de campagne → liste vide) à confirmer au moment C ; demande 7 déjà acceptée.

## Relance 1 de l'étape 4 — relecture et intégration (moment C, ORCH, D-274)

- Relecture indépendante (niveau 1) : « conforme avec réserves », aucune fuite, aucun procès-verbal validé à la place d'un humain ;
  mutations p1 à p4 tuées ; 101 essais `bao14-*` rejoués verts.
- Mineur 1 : phrase du journal rectifiée (une lecture refusée ouvre la fenêtre sans modèle imposé). Mineur 2 (garde de source par
  chaînes) : limite connue, la relecture reste nécessaire.
- Cas rares confirmés au plus prudent : aucune génération depuis une copie partielle (`generateDocument` absent) ; réserves sans champ
  de campagne : liste vide dans le procès-verbal, jamais toutes les réserves du projet.
- M5 attend BAO-13 étape 2. Intégrée dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*

## BAO-14 M5 et procès-verbal version 2, lancement (moment A, ORCH)

- Relecture indépendante du moment A (niveau 1, Opus 5.5) : « conforme avec réserves » ; corrections reprises ci-dessous. *(Orchestrateur, moment A, D-274.)*
- **Constat de la coordination** : Arbre relevé sur `82b70b1ad` (même code que `196f18099` ; branche `claude/orch-sauvegarde`). Aucune des deux demandes n'est faite : `ListRestriction` est toujours déclaré dans `src/core/quality/proces-verbal.ts` l. 23-26 ; `generique.pv_recette` est en version 1 (`src/core/documents/library-deliverables.ts` l. 105) ; le libellé « Fin de l’étape « … » » est écrit en ligne à six endroits. Aucune branche non intégrée ne porte ce travail (`origin/claude/bao-14-recette`, `bao-13-*` : 0 commit en avance sur la tête). Aucun niveau 3 exigé : M5 ne change que des types ; la version 2 ajoute une liste sous la restriction et la lecture par type déjà relues au niveau 3 ; D8 ne change aucun texte rendu. *(Orchestrateur, moment A, D-274.)*

- **Niveau 1 : Opus 5.5, effort moyen.** Raison : un type à dériver du contrat et une version de modèle ; aucune règle, aucun droit,
  aucune donnée personnelle nouvelle (colonnes `ref`, `titre`, `statut` seulement) ; la restriction des listes et la lecture par type
  sont déjà faites et relues au niveau 3. Branche `claude/bao-14-pv-m5`, partie de `5be6bcb56` ou plus récente (branche `claude/orch-sauvegarde`). **UC** :
  UC-25 (procès-verbal prérempli, réserves de la campagne comprises), UC-16 en partie. Aucun UC clos. *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **M5 — un seul type, dérivé du schéma du contrat.** Dans `src/core/contracts/api/documents.ts`, juste après la fin de
   `documentsParams` (l. 1194), deux types exportés et rien d'autre :
   `export type GenerateParams = z.infer<(typeof documentsParams)['documents.generate']>;` et
   `export type ListRestriction = NonNullable<GenerateParams['restrictLists']>[number];` (même forme que `PackRecordParams`,
   `packs.ts` l. 168). Aucun schéma changé. Puis les copies sont retirées et remplacées par ce type :
   - `src/core/quality/proces-verbal.ts` l. 23-26 (interface retirée ; `import type` du contrat ; l. 34, 37, 80 inchangées sinon) ;
   - `src/backend/modules/documents/service.ts` l. 249-250 (alias local retiré ; l. 259, 262, 271, 3125, 3204 emploient le type
     importé) ;
   - `src/renderer/features/types.ts` l. 48 (`restrictLists: ListRestriction[]` dans `GenerateDocumentRequest`) ;
   - `src/renderer/features/documents/GenerateDialog.tsx` l. 35 (prop `restrictLists?: ListRestriction[]`).
   `ListRestriction` de `src/renderer/features/documents/export-scope.ts` l. 15 est **une autre chose** (recherche et masquage de la
   Liste) : ne pas y toucher ; un fichier qui importerait les deux renomme à l'import. *(Orchestrateur, moment A, D-274.)*
2. **Version 2 de `generique.pv_recette`** (`library-deliverables.ts`, passage ci-dessous) : `version: 2` (l. 105) ; une ligne
   `{ kind: 'table', list: 'reserves_campagne', columns: SHORT_COLUMNS }` juste après `{{reserves}}` (l. 117) ; commentaire d'en-tête : un paragraphe inséré après l. 9 : « Version 2 : liste `reserves_campagne` (`ref`, `titre`, `statut`) ; les autres emplacements gardent leur nom et
   leur sens. » C'est le texte de `c69f66c76` (`git show c69f66c76 -- src/core/documents/library-deliverables.ts`, partie du
   procès-verbal seulement). Aucun autre modèle touché. Les copies déjà ajoutées gardent leur version. *(Orchestrateur, moment A, D-274.)*
3. **Alignement de BAO-14** (D5 de la fiche BAO-13, l. 240-246) : `tests/fixtures/bao14/methode.ts` l. 124-140, `PV_BINDINGS` reçoit
   `{ slot: 'reserves_campagne', kind: 'list', typeKey: 'reserve', label: 'Réserves', filter: 'all', columns: ref→ref, titre→title,
   statut→state }` et le commentaire dit « v2 ». Effets voulus, écrits au journal (ancienne → nouvelle attente) :
   `tests/integration/bao14-proces-verbal.test.ts` l. 71 (`report.lists` a une seconde liste `reserves_campagne`, 1 ligne), l. 72-75,
   l. 102-105, l. 139-142, l. 146-147, l. 183-186 (réserve : 1 au lieu de 0, identifiant `r1` rangé, jamais rendu : l. 106-110
   inchangées) ; `tests/e2e/bao14-recette.spec.ts` l. 229 et suivantes : le fichier porte « Bulletin de décembre à revoir » (CP-1) et
   jamais « Report non repris » (CP-2). `proces-verbal.ts` n'a rien d'autre à changer : `campaignRestriction` envoie déjà les réserves
   (l. 42). *(Orchestrateur, moment A, D-274.)*
4. **Lecture** (décidé par la coordination, D-274) : une liste de réserves fait lire le type « Réserve » à la génération (`assertReadsEveryUsedItem`, règle existante,
   inchangée). Constat à écrire au journal, avec un essai : Nadia, qui lit les exécutions mais pas les réserves, génère le
   procès-verbal version 2 relié : refus d'aujourd'hui, même texte ; rien n'est écrit. Aucun droit nouveau. *(Orchestrateur, moment A, D-274.)*
5. **Guide 05** (`docs/guide/05-phases-jalons.md`, section « La recette », l. 233-236) : retirer « la liste des réserves de la campagne
   attend la version 2 du modèle (BAO-13) ; » ; garder « après la version 2 du modèle, générez un nouveau procès-verbal » et écrire à l. 235-236 la limite de lecture : « ni toutes les réserves » (décidé, D-274) ; dire ce
   qui est vrai sur le produit pour une copie déjà ajoutée en version 1 (vérifié par un essai, aucun geste inventé). **Guide 08**
   (passage CH-279) : une phrase après la l. 192 sur la version 2 (liste « Réserves » de la campagne), et la phrase des l. 190-192 « la préparation et le suivi de la recette sont l'objet du chantier recette (BAO-14), à venir » corrigée (BAO-14 est intégré). *(Orchestrateur, moment A, D-274.)*
6. **Catalogue de BAO-13** (passage) : `tests/integration/bao13-bibliotheque.test.ts` l. 25 (titre : « procès-verbal et bilan en
   version 2 »), l. 29 (`[1, 1, 1, 2]` → `[1, 1, 2, 2]`), l. 47-49 (`reserves_campagne` ajouté aux emplacements et
   `reserves_campagne: ['ref', 'statut', 'titre']` aux listes), l. 97 (version 2 pour le bilan **et** le procès-verbal). Anciennes et
   nouvelles attentes au journal. *(Orchestrateur, moment A, D-274.)*

**Fichiers** (seuls modifiables) : `src/core/quality/proces-verbal.ts`, `tests/fixtures/bao14/**`, essais `bao14-*`
(`tests/unit`, `tests/integration`, `tests/unit-web`, `tests/e2e`), guide 05 (l. 233-236 seulement ; l. 235-236 : « ni toutes les réserves »), cette fiche ; par le passage
CH-279 : `src/core/contracts/api/documents.ts` (deux types après l. 1194), `src/backend/modules/documents/service.ts`
(l. 249-250 et les emplois du type : l. 259, 262, 271, 3125, 3204 ; **rien d'autre**, en particulier jamais l. 2413), `src/renderer/features/types.ts`
(l. 48), `GenerateDialog.tsx` (l. 35), `library-deliverables.ts` (paragraphe après l. 9, l. 105, 117), `bao13-bibliotheque.test.ts` (l. 25, 29, 47-49, 97),
`docs/guide/08-documents-modeles.md` (une phrase après l. 192 et la correction des l. 190-192). Jamais `.github/`, `access/**`, `sources.ts`, aucun autre schéma. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** *(Orchestrateur, moment A, D-274.)*
- **Garde de source (M5)** : `tests/unit/bao14-type-restriction.test.ts` lit `src/` et n'admet aucune déclaration `type`/`interface` de forme `{ typeKey: string; itemIds: string[] }` hors du contrat (le schéma zod l. 1118 et le cast de `storedRestriction` l. 263 restent admis ; `export-scope.ts` exclu) (rouge sur la tête : trois copies). Plus un essai de type
  (`expectTypeOf`) : `ListRestriction` du contrat égale le type de `pvDialogProps(...).restrictLists[number]` et celui de
  `GenerateDocumentRequest['restrictLists'][number]`.
- **Version 2** : Marc génère le procès-verbal de CP-1 : la liste « Réserves » porte sa réserve, jamais celle de CP-2 ni « Réserve
  d’ailleurs » ; `restricted` dit 1 réserve. Paul génère sans `restrictLists` : toutes les réserves du projet, comme une liste
  ordinaire. Claire régénère : la réserve rangée est réappliquée, la liste ne s'élargit pas. Nadia (point 4) : refusée, rien écrit.
  Hugo garde une copie ajoutée en version 1 : elle reste en version 1 et se génère comme avant.
- **Catalogue** : `bao13-bibliotheque` rouge sur la tête avec les nouvelles attentes, vert après.
- **e2e** du troisième parcours de `tests/e2e/bao14-recette.spec.ts` : fichier avec la réserve de CP-1, sans celle de CP-2. *(Orchestrateur, moment A, D-274.)*

**Mutations** (chacune appliquée seule, puis retirée ; chacune tuée) : (m1) `ListRestriction` redéclaré dans `proces-verbal.ts` ;
(m2) champ `itemIds` renommé dans le schéma `documents.generate` du contrat (essai local, jamais poussé) (rouge par `npm run typecheck`) ; (m3) `reserves_campagne` sans restriction
(réserves de CP-2 écrites) ; (m4) procès-verbal laissé en version 1 ; (m5) réserve rangée non réappliquée à la régénération. *(Orchestrateur, moment A, D-274.)*

**Rejeu** : `tests/unit/bao14-*`, `tests/integration/bao14-*`, `tests/unit-web/bao14-*`, `tests/unit/bao13-*`, `tests/integration/bao13-*`,
`tests/unit/documents*`, `tests/integration/documents*`, `a2-`, `b2-`, `b3-`, `acces-regeneration`, `doc-modeles-deux-postes`, les
essais d'écran qui citent `GenerateDialog` ou `GenerateDocumentRequest`, `tests/integration/scr-p-pack.test.ts` ; `npm run typecheck` ;
`npm run lint:boundaries` ; `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao14-recette.spec.ts
tests/e2e/bao13-modeles-livrables.spec.ts tests/e2e/documents.spec.ts`. `check-overlaps --statique --chantier BAO-14` au début et à la fin. *(Orchestrateur, moment A, D-274.)*

---

### Ordre et parallélisme

- Les deux sessions peuvent tourner **en parallèle**. Un seul fichier commun : `src/backend/modules/documents/service.ts`, à des lignes
  distinctes (M5 : l. 249-271, 3125, 3204 ; D8 : l. 2413 et un import). Même schéma que CH-273 (`sharing.ts`, lignes distinctes). Les
  deux ajoutent un import en tête du fichier : conflit d'une ligne possible, réglé par l'orchestrateur.
- Ordre d'intégration proposé : BAO-14 M5 d'abord (contrat), puis BAO-13 D8 (fusion de la tête avant de pousser).
- Sessions en cours : aucun chevauchement. BAO-24 relance 2 (`earned-value.ts`, `bao24-*`, guide 06) et EQUIPE-DROITS 1b (CH-277 :
  `access/service.ts`, `masking.ts`, `portfolio/dependencies.ts`, `reports/service.ts`) ne touchent aucun de ces fichiers. TB-6 reste
  hors du contrat des documents.

### Passages à inscrire (inscrits au registre par la coordination)

- **CH-279 — BAO-14 M5 et procès-verbal v2** (titulaire pendant la tranche : BAO-14 ; FICHIER_ATTRIBUE_AILLEURS,
  ATTRIBUTION_DOUBLE) :
  - `src/core/contracts/api/documents.ts` : deux types exportés juste après l. 1194 (fin de `documentsParams`) ; aucun schéma changé.
    Jeton du contrat des documents (CH-131) : rendu à BAO-14 pour cette tranche (file vide après BAO-13 étape 2). Entrée au journal
    des contrats (§ 8) par l'orchestrateur.
  - `src/backend/modules/documents/service.ts` (zone SD) : l. 249-250 (alias retiré), emplois l. 259, 262, 271, 3125, 3204, un import.
    Annonce P-6 à SD.
  - `src/renderer/features/types.ts` (contrat d'interface, coordination) : l. 48.
  - `src/renderer/features/documents/GenerateDialog.tsx` (SD) : l. 35. Annonce P-6 à SD.
  - `src/core/documents/library-deliverables.ts` (BAO-13) : paragraphe de commentaire après l. 9, l. 105 (`version: 2`), une ligne après l. 117.
    Annonce P-6 à BAO-13.
  - `tests/integration/bao13-bibliotheque.test.ts` (BAO-13) : l. 25, 29, 47-49, 97 (attentes changées volontairement).
    - `docs/guide/08-documents-modeles.md` (BAO-13) : une phrase après l. 192 et correction des l. 190-192 (BAO-14 est intégré).
- **CH-280 — BAO-13 D8, libellé du jalon** (titulaire : coordination, responsable des étapes ;
  FICHIER_ATTRIBUE_AILLEURS) :
  - `src/backend/modules/portfolio/service.ts` (zone SEC) : l. 482 et un import.
  - `src/core/portfolio/roadmap.ts` (BAO-17) : l. 58 et un import. Annonce P-6 à BAO-17.
  - `src/renderer/features/projects/PhasesTab.tsx` (zones U, R, IDENTITE, non relancées, tenues par la coordination) : l. 258 et un import.
  - `src/backend/modules/documents/service.ts` (zone SD) : l. 2413 et un import. Annonce P-6 à SD. Même fichier que le passage
    précédent, lignes distinctes.
  - `src/core/domain/phases.ts` et `src/backend/modules/core/phases.ts` (lignes citées) sont des fichiers de la coordination : confiés par la coordination à la session `claude/bao-13-libelle-jalon` pour la tranche (passage CH-280, avec les autres fichiers de D8) ; journal dans la fiche BAO-13.

### Décisions de la coordination (D-274, au plus prudent, signalées au propriétaire)

1. **Qui tient D8** : la coordination confie `src/core/domain/phases.ts` et `src/backend/modules/core/phases.ts` (lignes citées) à la session `claude/bao-13-libelle-jalon` pour la tranche, journal dans la fiche BAO-13 : passage **CH-280** (avec les autres fichiers de D8).
2. **Qui écrit la version 2 du procès-verbal** : la session BAO-14, par le passage **CH-279** (avec les fichiers de M5) ; relecture du moment C au niveau 3 avec la sonde « Lou » rejouée ; annonce P-6 à BAO-13.
3. **Effet sur la lecture** : décidé. C'est la règle existante de lecture par type (`assertReadsEveryUsedItem`) : un compte qui lit les exécutions mais pas les réserves ne génère pas le procès-verbal version 2 ; jamais une réserve dans un document pour qui ne la lit pas. Écrit au guide 05 (l. 233-236). Le point 4 se fait donc sans attendre.
4. **Guide 08, l. 190-192** : la phrase est corrigée dans le passage CH-279 (BAO-14 est intégré).
5. **Parallélisme** : deux consignes, deux sessions en parallèle ; M5 intégrée avant D8 en cas de conflit d'import.

### Journal de la tranche M5 et procès-verbal version 2 (branche `claude/bao-14-pv-m5`, partie de `746da4ab9`)

*Session BAO-14, 2026-12-01. UC-25 (procès-verbal prérempli, réserves de la campagne comprises), UC-16 en partie. Aucun UC clos.*

**Annonces P-6** (passage CH-279) : modifiés hors des fichiers de BAO-14, aux seules lignes du passage —
`src/core/contracts/api/documents.ts` (deux types après `documentsParams`, aucun schéma changé ; jeton CH-131),
`src/backend/modules/documents/service.ts` (SD : alias l. 249-250 retiré, un import ajouté après l. 103 ; emplois l. 259, 262, 271,
3125, 3204 inchangés en texte, ils prennent le type importé ; **jamais l. 2413**), `src/renderer/features/types.ts` (l. 48 seule),
`src/renderer/features/documents/GenerateDialog.tsx` (SD, l. 35 seule), `src/core/documents/library-deliverables.ts` (BAO-13 :
paragraphe après le paragraphe du procès-verbal, `version: 2`, une ligne après `{{reserves}}`), `tests/integration/bao13-bibliotheque.test.ts`
(BAO-13, l. 25, 29, 47-48, 97), `docs/guide/08-documents-modeles.md` (BAO-13, l. 190-194).

**Fait (vérifié)**
1. M5 : `GenerateParams` et `ListRestriction` exportés par le contrat (forme de `PackRecordParams`). Copies retirées :
   interface de `proces-verbal.ts`, alias de `service.ts`, types en ligne de `types.ts` l. 48 et de `GenerateDialog.tsx` l. 35.
   Pour ne toucher que ces deux lignes, elles emploient un type importé en ligne (`import('…/contracts/api/documents').ListRestriction`)
   au lieu d'une ligne d'import en tête (voir demande 1). `export-scope.ts` non touché.
2. `generique.pv_recette` en version 2 : liste `reserves_campagne` (`SHORT_COLUMNS`) après `{{reserves}}` ; paragraphe d'en-tête
   au texte de la consigne. Aucun autre modèle touché.
3. `PV_BINDINGS` (fixture) : liste `reserves_campagne` → type `reserve`, colonnes ref→ref, titre→title, statut→state ; commentaire « v2 ».
4. Lecture (point 4, règle existante inchangée) : essai « Nadia » — lit projet, documents, exécutions, cas de test, campagnes,
   écrit sur l'espace, ne lit pas les réserves : procès-verbal v2 de CP-1 refusé, texte d'aujourd'hui (`generation_unread`) ; comptes
   de `document_details`, `document_versions`, `items`, `events` inchangés ; témoin : même compte, même restriction, copie v1 générée.
5. Guide 05 : « attend la version 2 » retiré ; « ni toutes les réserves » écrit ; copie v1 : reste en v1, sans liste des réserves, sa
   fiche signale la v2 (texte `catalogNotices` vérifié par l'essai « Hugo »), ajouter de nouveau depuis la bibliothèque (vérifié :
   nouveau modèle en v2, la copie reste en v1). Guide 08 : phrase « à venir » corrigée (onglet Recette, BAO-14) et une phrase sur la v2.

**Essais nouveaux** : `tests/unit/bao14-type-restriction.test.ts` (garde de source + `expectTypeOf`),
`tests/unit-web/bao14-type-restriction.test.ts` (`pvDialogProps`, `GenerateDocumentRequest`, prop de `GenerateDialog` = type du
contrat ; sous `npm run typecheck`), sept essais « procès-verbal version 2 » dans `tests/integration/bao14-proces-verbal.test.ts`
(bibliothèque v2, Marc, Paul, Claire, Nadia, Hugo).

**Rouge sur la tête `746da4ab9`** (essais et fixture posés, code inchangé)
- garde de source : 4 copies trouvées (`service.ts:250`, `proces-verbal.ts:24`, `GenerateDialog.tsx:35`, `types.ts:48` ; la consigne
  en annonçait trois : les deux types en ligne sont comptés) ; `npm run typecheck` : `GenerateParams`, `ListRestriction` absents (TS2305).
- `bao14-proces-verbal` : 7 rouges sur 16 (« rangés », bibliothèque v2, Marc, Paul, Claire, Nadia, Hugo). Note : « Nadia » était
  vert sur la tête avant l'ajout de la vérification « modèle en v2 » (voir constat ci-dessous).
- `bao13-bibliotheque` : 3 rouges sur 13 (catalogue, emplacements du procès-verbal, ajout et génération).
- e2e `bao14-recette.spec.ts` (troisième parcours), rejoué dans un arbre temporaire à `746da4ab9` avec le nouvel essai et la nouvelle
  fixture : 1 rouge (« Bulletin de décembre à revoir » absent du fichier). Arbre retiré.

**Vert** : `bao14-type-restriction` 3/3 ; `bao14-proces-verbal` 16/16 ; `bao13-bibliotheque` 13/13 ; `npm run typecheck` sans
erreur ; `npm run lint:boundaries` conforme ; rejeu (72 fichiers : `tests/unit/bao14-*`, `tests/integration/bao14-*`,
`tests/unit-web/bao14-*`, `bao13-*`, `documents*`, `a2-`, `b2-`, `b3-`, `acces-regeneration`, `doc-modeles-deux-postes`, `scr-p-pack`,
écrans `b2-mots-modeles`, `b3-reprise-ecrans`, `b4-reprise-ecrans`, `sm19-ecrans-modele`) : 852/852 ; `node scripts/build.mjs` puis
`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao14-recette.spec.ts tests/e2e/bao13-modeles-livrables.spec.ts
tests/e2e/documents.spec.ts` : 8/8. `check-overlaps --statique --chantier BAO-14` au début et à la fin : « aucun chevauchement trouvé ».

**Mutations** (chacune seule, puis retirée par remplacement inverse ; arbre propre vérifié après chacune) : (m1) `interface
ListRestriction` redéclarée dans `proces-verbal.ts` → garde de source rouge ; (m2) `itemIds` → `objectIds` dans le schéma
`documents.generate` (local, jamais poussé) → `npm run typecheck` rouge (service, `proces-verbal.ts`, essais) ; (m3) réserves retirées
de `campaignRestriction` (liste `reserves_campagne` non restreinte) → Marc et Claire rouges (réserve de CP-2 écrite) ; (m4)
procès-verbal en version 1 sans la ligne → 7 rouges `bao14-proces-verbal`, 3 rouges `bao13-bibliotheque` ; (m5) réserve rangée
retirée à la régénération → « régénération (documentId) » et Claire rouges. Toutes tuées.

**Attentes changées (ancienne → nouvelle)**
- `bao14-proces-verbal.test.ts` l. 75-78 (`report.lists`) : `[verifications 2]` → `[verifications 2, reserves_campagne « Réserves » 1]` ;
  l. 81, 148, 192 (`restricted`, réserve) : `rows: 0` → `rows: 1` ; l. 111, 153 (rangés, réserve) : `itemIds: []` → `itemIds: [ids.r1]`.
  L. 112-118 (« jamais rendus ») inchangées et vertes.
- `bao14-recette.spec.ts` l. 228-236 : ajout « Bulletin de décembre à revoir » présent, « Report non repris » absent ; réserve `rows: 0` → `1` ;
  commentaire « v1 n'a qu'une liste » → « v2 a deux listes ».
- `bao13-bibliotheque.test.ts` l. 25 : titre « seul le bilan en version 2 … procès-verbal en version 1 » → « procès-verbal et bilan en
  version 2 » ; l. 29 : `[1, 1, 1, 2]` → `[1, 1, 2, 2]` ; l. 48-49 : `reserves_campagne` ajouté aux emplacements et aux listes
  (`['ref', 'statut', 'titre']`) ; l. 97 : version 2 pour le bilan **et** le procès-verbal.

**Proposition de ligne pour le § 8 de `docs/CONTRACTS.md`** (la coordination l'écrit) : « 2026-12-01 — BAO-14 M5 (CH-279, jeton
CH-131) : `documents.ts` exporte `GenerateParams` (= `z.infer` de `documents.generate`) et `ListRestriction`
(= élément de `restrictLists`), seule déclaration du type ; aucun schéma changé ; additif. »

**Limites** : aucune intégration sur l'assemblage (moment C à faire par la coordination, relecture niveau 3 avec la sonde « Lou »).
Le refus de Nadia est la règle existante ; aucun droit nouveau. Les écrans ne sont pas changés (le type est le même en structure).

**Constat (non corrigé, hors consigne)** : sur la tête, `documents.setBindings` a accepté pour un modèle v1 une correspondance de liste
`reserves_campagne` absente du fichier ; elle a suffi à refuser Nadia, et l'essai « rangés » a vu l'identifiant de `r1` dans une réponse
(non recherché laquelle). Sur le modèle v2 (emplacement présent), tout est vert. Hypothèse : une correspondance sans emplacement est
gardée et lue par la génération et les écarts.

**Demandes au coordinateur**
1. `types.ts` l. 48 et `GenerateDialog.tsx` l. 35 emploient `import('…').ListRestriction` en ligne pour ne pas toucher l'en-tête de ces
   fichiers ; si une ligne d'import est préférée, l'accorder (une ligne par fichier).
2. Constat ci-dessus : à confier au responsable des documents (SD) pour examen (correspondance sans emplacement acceptée et lue).

- 2026-12-01 — **M5 et procès-verbal version 2, moment C et intégration** : relecture indépendante (niveau 3, Fable 5.2) « conforme avec réserves », aucune fuite (sondes « Lou » et Nadia rejouées : jamais une réserve d'une autre campagne, ni pour qui ne la lit pas ; rien écrit par une génération refusée). Intégrée dans `integ-d274c`, avant BAO-13 D8. Demandes : (1) import de type en ligne gardé (sans effet à l'exécution) ; (2) correspondance sans emplacement acceptée par `setBindings` sur une copie version 1 : limite écrite, demande à confier à SD (la génération et les écarts devront l'ignorer) ; (3) refus de Nadia gardé (décision de la coordination, signalée au propriétaire). Ligne du § 8 de `docs/CONTRACTS.md` écrite par la coordination. *(Orchestrateur, intégration, D-274.)*

- 2026-12-01 — Annonce P-6 : la demande 2 du moment C de M5 (correspondance sans emplacement) est confiée au chantier SD-LIAISONS-SANS-EMPLACEMENT (passage CH-285) ; la demande sur `campaignRestriction` (rôle « réserves » non déclaré) reste à BAO-14 pour plus tard (essai d'abord). *(Orchestrateur, D-274.)*

- 2026-12-01 — Annonce P-6 : demande D1 de SD-LIAISONS (`campaignRestriction` quand la méthode ne déclare pas le rôle « réserves ») confiée à BAO-14 pour plus tard : essai du comportement d'aujourd'hui d'abord, puis décision de la coordination. *(Orchestrateur, D-274.)*
