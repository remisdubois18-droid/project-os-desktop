# Chantier G — Studio 2 : formulaires, formules, blocs de modules, impact documentaire

- **Branche** : `claude/chantier-g-studio-2` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : **mission 2 (lancée le 2026-09-29, intégrée au moment C par `66c9be8`, relances 1 à 5 intégrées (la dernière par `561a63e`), **close le 2026-09-30 (décision R-38 du propriétaire)** après intégration des suites de la relance 5 ; Windows non vérifié)** : UC-13 (packs autonomes de workflows, de formulaires et de modèles,
  EC-39, R-15), UC-10, UC-08 ; mission 1 (close le 2026-09-27) : UC-08 (édition de la mise en page des formulaires),
  UC-11 (saisie des formules), UC-13 (publication éclairée : impact documentaire), demandes E-3 et D-3, maintenance du
  Studio v1 (UC-07, UC-09, UC-10, UC-12), blocs de modules (UC-17, UC-18). Les fichiers du Studio sont repris par la
  coordination (réponse CTRL-10, registre des responsabilités)
- **Dépend de** (lecture seule) : contrat de méthode `src/core/contracts/method.ts` (dont `ObjectTypeDef.form`,
  `FieldDef.formula`, `Expression`, `Condition`, `modules`), `validateMethodDefinition`, `evaluateExpression` et
  `describeExpression`, API `methods.*`, `risks.validateConfig`, `finance.validateConfig`, `MeetingsConfigSchema`
  (`src/core/meetings/config.ts`), `documents.checkMethodVersion`, configurations recommandées
  (`src/core/risks/recommended.ts`, `src/core/finance/recommended.ts`)

## Principes (décidés par la coordination)

- **Le format de méthode reste la propriété de la coordination** : aucune modification de `method.ts`. Tout besoin de
  format va dans « Demandes au coordinateur ».
- **Tout ce que le format permet doit être saisissable sans écrire de JSON** : un administrateur compose ses
  formulaires, ses champs calculés et la configuration des modules par des écrans guidés, avec validation continue et
  erreurs cliquables (comme le Studio v1).
- **Déclaratif uniquement** : une formule est une expression du contrat (`add`, `sub`, `mul`, `div`, `min`, `max`,
  `concat`, `coalesce`, `round`, `days_between`, `add_days`, `if`, `lookup`, champs et constantes) ; aucune
  évaluation de code, aucun accès à l'heure courante.
- **Rien ne se perd** : l'éditeur conserve toutes les propriétés qu'il ne sait pas encore éditer (voir les tests
  d'aller-retour du chantier B).
- Les échelles, seuils et catégories proposés par défaut sont des **exemples** (validation métier par un humain).
- Aucune règle propre à une organisation, aucune IA ni réseau.

## Mission 3 (vague 7, R-39 ; LIV-20260930-1520-G) — pack d'éléments apporté par une extension, côté packs

Mêmes fichiers attribués que la mission 2. Contenu : (1) LG6-1 (tests des mutations MG29, MG30) ; (2) fonction d'import
de pack d'éléments réutilisable par l'installation des extensions (N fait le manifeste et l'installation, G la fonction).

### Contrat pour N — import d'un pack d'éléments par une extension (proposé ; choix réversible, à revoir)

Les modules ne s'importent pas entre eux : l'installation d'une extension appelle l'API par le dispatcher
(`this.app.call`), comme elle le fait déjà pour `studio.readPack` / `studio.importPack`. La fonction réutilisable est
donc le couple d'appels existant `packs.read` / `packs.import`, **étendu d'un paramètre facultatif `via`** :

1. **Inspection** : `packs.read({ path })` → `PackFilePreview` (lecture sans exécution, empreinte vérifiée, taille bornée ;
   `VALIDATION` si le fichier est altéré ou mal formé). `state` :
   - `absent` : la version sera ajoutée à la bibliothèque (à côté des autres versions de la même clé) ;
   - `identical` : déjà présente à l'identique, l'import ne change rien ;
   - `conflict` : même clé et même version avec un autre contenu → **refus à traiter comme bloquant par N** (jamais de
     remplacement ; pas de copie sous une autre clé depuis une extension).
2. **Installation** : `packs.import({ path, checksum, via: { extensionId, extensionVersion } })` avec `checksum` =
   `preview.pack.checksum` vu à l'inspection → `{ detail, created }` (`created: false` si identique). Erreurs :
   `CONFLICT` si le fichier a changé depuis l'inspection ou si la version existe avec un autre contenu ; `VALIDATION`
   si le pack est altéré. `targetKey` et `via` ne se combinent pas (`VALIDATION`).
3. **Trace** : la version importée par une extension porte sa provenance (`PackSummary.source` =
   `{ kind: 'extension', extensionId, extensionVersion }`, `null` sinon) et l'événement `element_pack` / `imported`
   la cite dans son résumé (« … importé par l'extension « id » version … »). Colonne `source` ajoutée par la migration
   `packs.0002_source` (nullable, rien de réécrit).
4. **Désinstallation** : aucune fonction de retrait côté packs (règle R-15 : rien n'est retiré automatiquement) ; une
   version de pack reste dans la bibliothèque après la désinstallation de l'extension, comme une méthode importée.
5. **Accès** : cible espace (`projectId: null`), comme les autres méthodes `packs.*` ; appel imbriqué soumis aux droits
   du compte courant.
6. **Modèles référencés** : le pack ne transporte aucun fichier de modèle ; si l'extension apporte aussi le modèle
   (contribution `template` de N), la référence se résout par empreinte après son import (`packs.resolveTemplates`).

## Mission 2 (UC-13, EC-39) — packs autonomes de workflows, de formulaires et de modèles — lancée le 2026-09-29 (LIV-20260929-0830-G)

Moment A du 2026-09-29 : `docs/chantiers/controle/revue-2026-09-29-moment-A-missions3.md` (§7 et D3-8 ; version 2.1 après la revue
indépendante et la vérification de levée). Attribution demandée par le propriétaire le 2026-09-29 (décision R-32). **Rien n'est
à faire avant la livraison du lancement** (accord du propriétaire, revue levée, pré-câblage P3-8 intégré).

- Décision confirmée : R-15 (packs créés, versionnés et partagés par les utilisateurs, sans appartenance
  obligatoire ; installation et évolution sans effacer ni imposer des éléments personnalisés).
- Contenu, critères et hors mission : document du moment A, §7.
- Module neuf `packs`, pré-câblé vide par la coordination (P3-8) ; aucun fichier du Studio transféré : les
  emplacements d'insertion du Studio sont pré-câblés par la coordination.
- **Modèles documentaires : références seulement** (option (a), revue A3-GP-1 ; A3L-1) : empreinte de la version du
  modèle lue par `documents.*` (lecture seule), nom et format indicatifs ; modèle absent signalé, modèles de même nom
  proposés au choix de l'utilisateur ; aucun fichier de modèle transporté ni créé ; le transport reste l'extension
  déclarative de N (demande au moment B). Réutilisations imposées et contrat du brouillon : D3-8.

## Fichiers attribués (mission 2 ; seuls modifiables)

- `src/core/contracts/api/packs.ts`, `src/core/packs/**` — uniquement hors des fonctions et fichiers cédés à SCR-A1b / SCR-A4 le 2026-10-25 (passage accordé par ORCH, P-6 ; chantier sans commit non intégré sur ces fichiers ; à prévenir à la reprise)
- `src/backend/modules/packs/**` (migrations `packs.NNNN_nom`)
- `src/renderer/features/packs/**`
- `tests/unit/packs*.test.ts`, `tests/integration/packs*.test.ts`, `tests/e2e/packs*.spec.ts` — uniquement hors des fichiers cédés à SCR-G / SCR-A1c le 2026-10-25 (passage accordé par ORCH, P-6 ; chantier à l'arrêt sans commit non intégré sur ces fichiers ; à prévenir à la reprise)
- `docs/chantiers/G-studio-2.md`

## Fichiers de la mission 1 (close ; repris par la coordination le 2026-09-27, CTRL-10)

- `src/core/contracts/api/studio.ts`, `src/core/studio/**`, `src/backend/modules/studio/**`
- `src/renderer/features/studio/**`
- `tests/unit/studio*.test.ts`, `tests/integration/studio*.test.ts`, `tests/e2e/studio*.spec.ts`
- `docs/chantiers/G-studio-2.md`

## Résultats attendus

1. **Formulaires (UC-08)** : dans l'éditeur d'un type, une partie « Formulaire » : sections (ajouter, renommer,
   décrire, réordonner, retirer, replier), placement des champs (champs non placés visibles), aperçu fidèle au rendu de
   la fiche (`formSections` du noyau), validation continue.
2. **Formules (UC-11)** : éditeur guidé d'un champ calculé (opérations du contrat, champs compatibles, constantes,
   `lookup` avec table de correspondance des options, `if` avec le constructeur de conditions existant), description en
   français, **aperçu du résultat sur des valeurs d'exemple saisies** (moteur du noyau), erreurs expliquées (champ
   inconnu, type incompatible, division par zéro possible signalée sans être bloquante).
3. **Blocs de modules (E-3)** : éditeurs guidés de `modules.risks` (types, champs probabilité / impact / criticité,
   propriétaire, traitement, niveaux et seuils croissants), `modules.finance` (budget : types et champs de montants,
   catégorie, devise, seuil d'alerte, enveloppe ; charge : types, champ de charge, ressource, dates, période, unité) et
   `modules.meetings` (selon `MeetingsConfigSchema`) ; validation par les méthodes `*.validateConfig` / le schéma, avec
   chemins cliquables ; absence de bloc = module non configuré, avec une action « Partir de l'exemple recommandé ».
4. **Impact documentaire avant publication (D-3)** : `documents.checkMethodVersion` affiché dans l'écran de publication
   (modèles dont une correspondance casse, suggestion de renommage) ; publication possible après confirmation explicite.
5. **Simulation (UC-12)** étendue aux nouveautés si utile (formule impossible à calculer, section incohérente).

## Critères de validation

- Unitaires : aides d'édition pures (sections, expressions, blocs), aller-retour sans perte de propriétés.
- e2e `tests/e2e/studio-2.spec.ts` (Electron réel) : copier une méthode fournie → sections de formulaire → champ
  calculé avec aperçu → bloc Risques depuis l'exemple → publier (impact documentaire affiché si un modèle casse) →
  projet sur la nouvelle version : formulaire en sections, valeur calculée, onglet « Risques » ; fermer/relancer.
- `npm run verify` et `npm run licenses` verts.

## Demandes au coordinateur

Aucune demande bloquante. Propositions (contexte → proposition → compatibilité) :

1. **Blocs de modules non contrôlés à la publication.** `methods.publish` ne valide pas `modules.*` (le noyau ne
   connaît pas les modules) : une version peut être publiée avec un bloc invalide, figé ensuite. Le Studio rend donc
   ces problèmes **bloquants** dans son écran de publication (décision du chantier G, réversible). Proposition : un
   crochet facultatif `BackendModule.validateMethodBlock` appelé par `methods.publish` (additif).
2. **Clé de section.** La clé d'une section est dérivée de son premier intitulé et fixée ensuite (comme les autres
   clés du Studio) : renommer « Informations générales » en « Essentiel » garde la clé `informations_generales`.
   Sans conséquence fonctionnelle ; à garder tel quel sauf avis contraire.
3. **Libellés des natures de section de compte rendu** (`MINUTES_SECTION_KINDS`) : le Studio a sa propre table
   française faute de table partagée (les modules d'interface ne s'importent pas entre eux). Proposition : déplacer
   ces libellés dans `src/core/meetings` (rangement, comme F-2).

Demandes de la mission 2 (packs d'éléments, 2026-09-29) :

4. **Libellés du journal (coordination)** : le module `packs` trace des événements `entityKind: 'element_pack'`
   (actions `created`, `imported`, `exported`, résumé français dans `data.summary`). Proposition : ajouter
   `element_pack: 'Pack d’éléments'` à la table des genres de `src/renderer/features/history/JournalPage.tsx`, et les
   actions `created` / `imported` / `exported` si elles n'y ont pas de libellé (additif).
5. **Précisions d'accès (K, via la coordination ; A3-G-1, RC-03)** : toutes les méthodes `packs.*` visent l'espace
   (`resolveAccessTarget` → `projectId: null`). Lecture : `packs.list`, `packs.get`, `packs.read` (lit un fichier
   choisi, sans écrire), `packs.resolveTemplates` (lit `documents.listTemplates` / `documents.getTemplate` par des
   appels imbriqués, soumis aux droits du compte courant). Écriture de l'espace : `packs.create`, `packs.import`
   (bibliothèque) ; `packs.export` écrit un fichier hors de l'espace et trace un événement (permission d'export
   proposée, comme `studio.exportPack`). En attendant : règle par défaut prudente de K.
6. **Contrôles croisés des formulaires** : **non demandés** — chaque élément est contrôlé par
   `validateMethodDefinition` sur une méthode d'essai qui ne contient que lui (ADR G-2), et chaque insertion valide le
   brouillon complet ; aucune seconde validation.
7. **Clé portable des modèles (L)** : **non demandée** — le test d'intégration `tests/integration/packs.test.ts`
   établit que l'empreinte `TemplateVersion.sha256` survit à l'aller-retour `documents.exportTemplateFile` →
   `documents.importTemplate` (réglages par défaut, métadonnées identifiantes retirées à l'import d'origine). Réserve :
   l'aller-retour **par une extension** de N n'est pas rejoué (hors mission : moment B) ; si une extension réécrit le
   fichier, l'empreinte changera et la référence sera signalée « modèle absent » (jamais d'association silencieuse).
8. **Aide réutilisable pour le Studio** : le remappage des clés (`src/core/packs/remap.ts` : `remapCondition`,
   `remapExpression`, `planFields`) est proposé à la coordination si le Studio en a l'usage (copie d'éléments entre
   types).
9. **Libellés des catégories d'état (coordination, M2-G-9)** : le noyau les tient en privé
   (`CATEGORY_LABELS` de `src/core/domain/conditions.ts`) ; le module `packs` en garde une copie locale alignée
   (`StudioInsert.tsx`). Suite : **faite** par la coordination (`CATEGORY_LABELS` exporté par `domain/conditions.ts`) ; la copie locale est retirée (relance 2).

## Changement de périmètre (coordination, 2026-09-26 23:47 UTC)

Message de la coordination reçu en cours de chantier : l'éditeur de formules retenu est celui de la reprise du
chantier B (`expression-editing.ts`, `ExpressionEditor.tsx`, intégré en `0f3b248`) ; `form-layout.ts` de la
coordination fait foi (`moveFieldToSection`, `forgetField`). Appliqué : mon éditeur de formules concurrent
(`expression-builder.ts`, `FormulaEditor.tsx`) a été **abandonné** à la fusion ; l'éditeur de sections est bâti sur
`moveFieldToSection` et sur `formSections` (aucune seconde logique de rendu ni de validation) ; ma règle de
simulation `impossible_formula` est retirée (doublon de `formula_problem`), seule `form_section` est conservée.

Écarts relevés dans les formules de B et corrigés dans ses fichiers (désormais attribués à G) :

| Écart | Correction | Test |
|---|---|---|
| Division par un champ (zéro possible) non signalée ; seule la constante 0 l'était | Alerte non bloquante « Division par zéro possible » (`expression-editing.ts`) | `studio-expressions.test.ts` « chantier G : une division par un champ… » |

## Journal

- 2026-09-26 — fiche créée par la coordination.
- 2026-09-26 23:30 — G : `npm ci` puis `npm run verify` vert sur la base (31 fichiers / 281 tests, 21 e2e).
- 2026-09-26 23:40 — G : logique pure (sections, blocs de modules, simulation) + `tests/unit/studio-2.test.ts` ;
  `npx vitest run tests/unit/` vert (178 tests). Poussé.
- 2026-09-26 23:47 — G : changement de périmètre de la coordination (ci-dessus). Travail en cours commité, fusion de
  `origin/claude/cool-curie-c6snmd` (conflits résolus en faveur de la coordination et de B), `npx vitest run` vert
  (34 fichiers / 311 tests), typecheck et frontières conformes.
- 2026-09-26 23:52 — G : interface (partie « Formulaire » de l'éditeur de type, onglet « Modules », impact documentaire
  dans la publication) ; e2e `tests/e2e/studio-2.spec.ts` (2 parcours) verts sur Electron réel ; écart de formule
  corrigé.
- 2026-09-26 23:58 — G : `npm run verify` vert sur `b1ef13b` (coordination `0f3b248` fusionnée, aucune avance
  depuis) : types, frontières, 34 fichiers / 312 tests Vitest, 25 parcours e2e Electron ; `npm run licenses` vert.
  Compte rendu final ci-dessous.

## Compte rendu final (2026-09-26)

Statut honnête : **intégré sur la branche `claude/chantier-g-studio-2`** (dernière coordination fusionnée, tests
verts sur cette branche). Pas encore « intégré » au sens de `CONTRACTS.md` (fusion dans la coordination) ni
« vérifié » (assemblage de coordination, Windows).

### UC et demandes couverts

| UC / demande | Réalisé | Preuve |
|---|---|---|
| UC-08 (formulaires) | Partie « Formulaire » de l'éditeur de type : organiser en sections, ajouter (au moins un champ), renommer, décrire, replier, réordonner, retirer ; placer et ordonner les champs ; champs non placés listés (« Autres informations ») ; aperçu rendu par `formSections` avec les classes de la fiche ; erreurs de sections cliquables (validation du noyau) | `studio-2.test.ts` (sections, aller-retour valide, propriétés conservées) ; e2e 1 (sections → fiche d'action en sections → relance) |
| UC-11 (formules) | Éditeur de B retenu (coordination). Écart corrigé : division par un champ signalée sans bloquer | `studio-expressions.test.ts` ; e2e « formules (UC-11) » de `studio.spec.ts` (B) ; e2e 1 : champ calculé « Durée » placé en section, valeur 5 conservée après relance |
| E-3 (blocs de modules) | Onglet « Modules » : Risques (types, probabilité, impact, criticité, propriétaire, traitements, niveaux et seuils), Budget et charge (types et montants, catégorie, devise, seuil d'alerte en %, enveloppe ; charge : type, champ, ressource, début, fin, période, unité, éléments terminés), Réunions (types, sections de compte rendu et natures, ordre du jour type) ; validation par `risks/finance/meetings.validateConfig` avec chemins cliquables ; « Partir de l'exemple recommandé » (éléments ajoutés annoncés, bandeau « valeurs d'exemple non validées » tant que l'exemple n'est pas modifié) ; retrait = module non configuré ; bloc de forme inattendue et blocs d'autres modules conservés | `studio-2.test.ts` (exemples valides, ajouts annoncés, autres blocs conservés, seuils) ; e2e 1 (Risques depuis l'exemple, niveau renommé « Majeur » visible au registre du projet, erreur de seuil cliquable) ; e2e 2 (Budget et Réunions saisis, relance) |
| D-3 / UC-13 (impact documentaire) | Écran de publication : brouillon enregistré puis `documents.checkMethodVersion` ; modèles cassés, emplacement, message et suggestion ; publication possible seulement après case de confirmation explicite (aussi si la vérification échoue) | e2e 1 (champ relié retiré → « Correspondance cassée », bouton désactivé puis publication confirmée) |
| UC-12 (simulation) | Règle `form_section` : intitulés en double (alerte), champ obligatoire en section repliée, tout replié (informations) | `studio-2.test.ts` (positif et négatif) |

### Fichiers

- Créés : `src/core/studio/module-blocks.ts`, `src/renderer/features/studio/{FormLayoutEditor,ModulesEditor}.tsx`,
  `tests/unit/studio-2.test.ts`, `tests/e2e/studio-2.spec.ts`.
- Modifiés (attribués) : `src/core/studio/{form-layout,simulation,expression-editing,index}.ts` ;
  `src/renderer/features/studio/{DraftEditor,TypesEditor,SimulationPanel,paths}.tsx|ts`, `studio.css` ;
  `tests/unit/{studio-paths,studio-expressions}.test.ts` ; cette fiche.
- Abandonnés à la fusion (consigne de la coordination) : `src/core/studio/expression-builder.ts`,
  `src/renderer/features/studio/FormulaEditor.tsx`.
- Aucun contrat partagé, registre, méthode fournie, `styles.css` ni `docs/STATUS.md` modifié. Aucune dépendance.

### Commandes exécutées et résultats

- `npm ci` puis `npm run verify` sur la base : vert (281 tests, 21 e2e).
- `npm run verify` final (`b1ef13b`) : vert — 34 fichiers / 312 tests Vitest, 25 parcours e2e Electron sous xvfb
  (dont les 2 de `studio-2.spec.ts` et les 3 de `studio.spec.ts`).
- `npm run licenses` : vert (code 0, aucune nouvelle dépendance).

### Limites

- Les problèmes de blocs de modules bloquent la publication dans le Studio seulement (voir demande 1) ; une
  définition importée par pack ou par l'API n'est pas contrôlée sur ce point.
- L'impact documentaire porte sur la version enregistrée : la publication enregistre d'abord le brouillon.
- Ajout d'une section : un premier champ est choisi à la création (le contrat interdit une section vide) ;
  déplacer le dernier champ d'une section la retire (indiqué dans l'interface).
- Couleur des niveaux de risque saisie en texte (`#rrggbb`), sans sélecteur graphique.
- Pas de glisser-déposer pour les sections et les champs : boutons ↑/↓ et listes (clavier).
- Les exemples recommandés (échelles, seuils, catégories, cycles) restent des exemples génériques : leur validation
  métier est à faire par un humain.

### Questions ouvertes

- Demandes 1 à 3 ci-dessus.

## ADR G-2 — format `project-os/element-pack` v1 (proposé, 2026-09-29)

- **Contexte** : EC-39, R-15, D3-8 (moment A des missions 3). Besoin : partager des workflows et des formulaires
  entre méthodes et entre espaces, sans appartenance obligatoire, sans remplacement, avec des modèles documentaires
  **référencés** seulement.
- **Décision (proposition réversible de G)** : fichier JSON `project-os/element-pack`, `formatVersion` 1 ; « pack
  d'éléments » à l'écran. Enveloppe : `key` (identité de la famille de versions, clé technique), `version`
  (MAJEUR.MINEUR.CORRECTIF), `name`, `description`, `author` (texte libre, peut être vide), `createdAt`, `software`,
  `checksum` (SHA-256 du JSON canonique de **toute l'enveloppe sauf `checksum`** — clé, version, nom, description,
  auteur, date, logiciel, contenu ; choix de la coordination, revue M2-G-6 ; fonction de `src/backend/util/hash.ts`,
  type `ChecksumFn` importé de `src/core/studio/pack.ts`), `content` :
  - `workflows[]` : `{ workflow, fields }` — un workflow du contrat (`WorkflowSchema`, `typeKeys` des transitions
    retirés à la création car propres à la méthode source) et les champs cités par ses conditions ;
  - `forms[]` : `{ key, label, fields, form }` — la mise en page d'un type (`FormLayoutSchema`) et les champs qu'elle
    suppose : champs des sections, plus les champs dont dépendent leurs formules (`formulaInputs`) ;
  - `templates[]` : `{ sha256, name, format }` — **références** de versions de modèles (empreinte
    `TemplateVersion.sha256`) ; nom et format indicatifs ; aucun fichier transporté.
- **Lecture sans exécution** : `JSON.parse` + schémas zod stricts ; taille bornée (1 Mio ; 50 workflows, 50
  formulaires, 100 références) ; empreinte recalculée et comparée (pack altéré refusé) ; chaque élément est contrôlé
  par `validateMethodDefinition` sur une méthode d'essai qui ne contient que lui (aucune seconde validation) ; une
  portée par types (`typeKeys`) dans un pack est refusée (M2-G-10) ; une imbrication excessive est refusée
  « pack trop imbriqué » (`PosError VALIDATION`, M2-G-7). Une copie importée sous une autre clé reçoit une empreinte
  recalculée (la clé fait partie de l'enveloppe).
- **Bibliothèque de l'espace** : table `packs_versions` (migration `packs.0001_versions`), une ligne par
  (`key`, `version`), jamais mise à jour ni supprimée par le logiciel ; import d'une version présente à l'identique =
  sans effet ; présente avec un autre contenu = refus, import proposé sous une autre clé (copie) ; nouvelle version
  installée à côté des autres.
- **Insertion au Studio** (`studioInserts`) : copie dans le brouillon, avec `workflowFromModel`, `uniqueKey`,
  `uniqueFieldKey`, `newField`, `enableForm`/`addSection`/`placeField`/`updateSection`, puis
  `validateMethodDefinition` avant `apply`. **Remappage des clés** (`src/core/packs/remap.ts`) : un champ du pack est
  réutilisé si le type cible a un champ de même clé et de même nature (même type, calculé ou saisi des deux côtés,
  options du pack incluses, même type référencé), ou une copie faite par une insertion précédente (même libellé, clé
  suffixée `clé_N`) ; **un même champ cible n'est repris qu'une fois par plan**, par ordre de préférence (clé et
  libellé identiques, puis copie suffixée de même libellé, puis clé identique non encore prise ; revue R1-G-1) ; sinon
  il est copié en **gardant la clé du pack telle quelle** si elle est libre, suffixée `_N` sinon, hors clés réservées
  (revues M2-G-1 et R1-G-3 ; `newField` / `uniqueFieldKey` ne servent plus aux copies car ils normalisent la clé).
  En complétant un workflow, l'accord des clés entre types est revérifié sur le **plan définitif**, jusqu'à stabilité
  (R1-G-2) ; une transition qui teste la catégorie de l'état est refusée si un type du workflow a un vrai champ
  `category` (note à l'insertion d'un nouveau workflow ; R1-G-4). `completeWorkflow` planifie une seule fois les champs de toutes
  les transitions choisies, par type utilisateur, et n'ajoute que les transitions dont les champs ont la même clé
  dans tous ces types. `category` n'est un pseudo-champ que s'il n'existe pas de vrai champ de cette clé (règle du
  noyau, M2-G-4). Les clés citées par les conditions (`field`, `otherField`) et les
  formules (`field`, `lookup.field`, conditions des `if`) sont réécrites par la table de correspondance ; les champs
  à apporter sont listés par `conditionFields` et `formulaInputs`. Un champ `reference` dont le type cible est absent
  n'est pas inséré (signalé). Rien d'existant n'est modifié, déplacé ni retiré : un champ réutilisé déjà placé dans
  une section y reste (signalé).
- **Évolution sans effacer ni imposer** : « Compléter un workflow existant » compare le workflow du pack à celui du
  brouillon (états et transitions absents, différences de libellé ou de catégorie signalées) ; seuls les ajouts
  cochés sont appliqués. La bibliothèque compare deux versions d'une même clé.
- **Références de modèles** : correspondance **exacte** par empreinte parmi les versions des modèles de l'espace
  (`documents.listTemplates` / `documents.getTemplate`, lecture seule) ; sinon « modèle absent » et modèles de même
  nom proposés ; aucune association automatique, aucun fichier créé.
- **Conséquences** : un pack est indépendant de toute méthode ; une insertion qui rendrait le brouillon invalide est
  refusée avec les erreurs de `validateMethodDefinition` (rien n'est appliqué).

## Journal de la mission 2

- 2026-09-29 — coordination : mission 2 (EC-39) préparée au moment A (section « Mission 2 » ci-dessus, fichiers
  attribués de la mission 2 ; ancienne liste gardée comme « Fichiers de la mission 1 ») ; chantier à l'état `prévu` au
  registre ; non lancée.
- 2026-09-29 08:30 — G : **LIV-20260929-0830-G reçu**. Branche avancée sur `origin/claude/cool-curie-c6snmd`
  (`a68f84d`, avance rapide), `npm ci` vert. ADR G-2 ci-dessus.
- 2026-09-29 — G : logique pure `src/core/packs/**` + `tests/unit/packs.test.ts` (11 tests) ; contrat `packs.*`,
  module backend (migration `packs.0001_versions`, service, `resolveAccessTarget`) + `tests/integration/packs.test.ts`
  (6 tests, dont l'aller-retour de l'empreinte d'un modèle) ; interface (section « Packs d'éléments », emplacements
  `studioInserts`) + e2e `tests/e2e/packs.spec.ts` vert.
- 2026-09-29 — G : fusion de `origin/claude/cool-curie-c6snmd` (`d8daedc`, sans conflit) ; `npm ci`, `npm run verify`
  vert sur `6d03f99` (129 fichiers / 1512 tests Vitest, 63 parcours e2e) ; `npm run licenses` vert. Compte rendu
  ci-dessous.
- 2026-09-29 10:30 — G : **LIV-20260929-1030-G reçu** (mission 2 intégrée au moment C ; relance 1). Fusion de
  `origin/claude/cool-curie-c6snmd` (`9e3aba1`, puis `7fae8b0`), revue
  `revues/2026-09-29-moment-C-mission2-G.md` lue.
- 2026-09-29 — G : relance 1 — M2-G-1 à M2-G-11 traités (détail au compte rendu de la relance) ; mutations rejouées
  par script (`tests/unit/packs.test.ts` + `tests/integration/packs.test.ts`) : M1, M2, M3, M4, M5, M8, M9, M11,
  M2-G-1 (clé gardée) et M2-G-5 (nature calculé/saisi) **détectées**.

- 2026-09-29 — G : `npm run verify` vert sur l'état de la relance 1 (base `7fae8b0` de la coordination, sans avance
  depuis) : 132 fichiers / 1548 tests Vitest, 64 parcours e2e ; `npm run licenses` vert.
- 2026-09-29 11:45 — G : **LIV-20260929-1145-G reçu** (relance 1 intégrée par `eef6c43` ; relance 2). Fusion de
  `origin/claude/cool-curie-c6snmd` (`fa9088a`), revue `revues/2026-09-29-moment-C-relance1-mission2-G.md` lue.
- 2026-09-29 — G : relance 2 — R1-G-1 à R1-G-6 et demande 9 traités ; `npm run verify` vert (base `fa9088a` de la
  coordination, sans avance depuis : 138 fichiers / 1662 tests Vitest, 66 parcours e2e) ; `npm run licenses` vert.
- 2026-09-29 13:05 — G : **LIV-20260929-1305-G reçu** (relance 2 intégrée ; relance 3). Fusion de
  `origin/claude/cool-curie-c6snmd` (`d1f6784`), revue `revues/2026-09-29-moment-C-relance2-mission2-G.md` lue.
- 2026-09-29 — G : relance 3 — R2-G-1 à R2-G-5 traités ; `npm run verify` vert sur la base `d1f6784` (146 fichiers /
  1724 tests Vitest, 68 parcours e2e), `npm run licenses` vert ; fusion ensuite de `c3fd00d` (documentation seule :
  `LIVRAISONS.md`, revue du moment A).
- 2026-09-29 16:15 — G : **LIV-20260929-1615-G reçu** (relance 3 intégrée ; relance 4). Fusion de
  `origin/claude/cool-curie-c6snmd` (`03da945`), revue `revues/2026-09-29-levee-relance3-mission2-G.md` lue.
- 2026-09-29 — G : relance 4 — LG3-1 à LG3-5 et LG3-7 traités ; `npm run verify` vert sur la base `03da945` (153
  fichiers / 1813 tests Vitest, 71 parcours e2e), `npm run licenses` vert.
- 2026-09-29 23:45 — G : **LIV-20260929-2345-G reçu** (relance 4 intégrée ; relance 5). Fusion de
  `origin/claude/cool-curie-c6snmd` (`95d065a`), revue `revues/2026-09-29-levee-relance4-mission2-G.md` lue.
- 2026-09-29 — G : relance 5 — LG4-1, LG4-2, LG4-4 traités ; `npm run verify` vert sur la base `95d065a` (155 fichiers /
  1842 tests Vitest, 72 parcours e2e), `npm run licenses` vert ; fusion ensuite de `c1e08b1` (documentation seule).
- 2026-09-30 10:42 (heure réelle, `date -u`) — G : **LIV-20260930-1040-G reçu** (relance 5 intégrée ; clôture de la mission 2
  proposée au propriétaire ; suites mineures LG5-1 à LG5-4). Fusion de `origin/claude/cool-curie-c6snmd` (`561a63e`).
- 2026-09-30 — G : suites LG5-1 à LG5-4 traitées ; `npm run verify` vert sur la base `561a63e` (155 fichiers / 1871 tests
  Vitest, 74 parcours e2e), `npm run licenses` vert ; fusion ensuite de `dec0a14` et `d551381` (documentation seule).
- 2026-09-30 12:59 (heure réelle, `date -u`) — G : **LIV-20260930-1300-G reçu** (information : réponse du propriétaire à R-38,
  `REP-20260930-1255-R-38.md` lue). Les suites LG5-1 à LG5-4 étaient déjà poussées (`5866338`, `39d8861`, `12eb961`, `a0df17f` ; précision LG6-3, vérifiées :
  `npm run verify` et `npm run licenses` verts) ; fusion `0745169` de `1675b8b`, enfant de `c35d348` (documentation seule ; précision LG6-3). Rien d'autre à faire côté G
  en attendant la vérification et l'intégration par la coordination.
- 2026-09-30 15:16 — G : **LIV-20260930-1520-G reçu** (mission 2 close ; mission 3). Fusion de
  `origin/claude/cool-curie-c6snmd` (`ae80dbc`). Contrat de l'import par extension écrit ci-dessus et poussé pour N.
- 2026-09-30 — G : mission 3 livrée (LG6-1 ; import par une extension, `via`, migration `packs.0002_source`) ; `npm run verify`
  vert sur l'assemblage après fusion de `7aa9666` (merge `6c1282f` : 156 fichiers / 1888 tests Vitest, 76 parcours e2e),
  `npm run licenses` vert.
- 2026-09-30 18:40 — G : LIV-20260930-1845-G reçu ; contrat pour N et LG6-1 déjà réalisés (`5a2e380`, voir le compte rendu
  de la mission 3) ; LG6-3 corrigé dans le journal ; fusion `1cb3ba4` de `09cba6d` (documentation seule).
- 2026-09-30 19:13 — G : LIV-20260930-1940-G reçu (moment C levé) ; coordination déjà fusionnée ; MC10-G-1/2/3 traités.
- 2026-09-30 21:40 — G : LIV-20260930-2130-G reçu ; fusion de l'assemblage `c893e7b` (avance rapide) ; MC11-G-1/2 traités.
- 2026-09-30 23:29 — G : LIV-20260930-2345-G reçu (MC12 levée, aucune relance) ; revue MC12 lue ; fusion de `7ecc59a` ; disponible. Vérifié à 23:37 UTC : `npm run verify` vert (193 fichiers / 2157 tests Vitest, 89 e2e), `check-overlaps --chantier G` sans chevauchement.
- 2026-10-01 00:20 — G : LIV-20261001-0045-G reçu (aucune relance ; pas de revue MC13 propre à G) ; fusion de `b44cce0` ; disponible. Vérifié à 00:28 UTC : `npm run verify` vert (193 fichiers / 2176 tests Vitest, 89 e2e), `check-overlaps --chantier G` sans chevauchement.
- 2026-10-01 01:28 — G : LIV-20261001-0125-G reçu (aucune relance ; pas de revue MC14 propre à G, aucun fichier de G modifié par l'assemblage) ; fusion de `cde9ca3` ; disponible. Vérifié à 01:36 UTC : `npm run verify` vert (194 fichiers / 2190 tests Vitest, 90 e2e), `check-overlaps --chantier G` sans chevauchement.
- 2026-10-01 07:30 — G : LIV-20261001-0230-G reçu (aucune relance ; pas de revue MC15 propre à G, aucun fichier de G modifié) ; fusion de `96e1642` (contient `45e3c65`) ; disponible. Vérifié à 07:39 UTC : `npm run verify` vert (194 fichiers / 2202 tests Vitest, 91 e2e), `check-overlaps --chantier G` sans chevauchement.
- 2026-10-01 09:59 — G : LIV-20261001-0910-G reçu (aucune relance ; pas de revue MC16 propre à G, aucun fichier de G modifié) ; fusion de `79f6d36` ; disponible. Vérifié à 10:08 UTC : `npm run verify` vert (197 fichiers / 2227 tests Vitest, 91 e2e), `check-overlaps --chantier G` sans chevauchement.
- 2026-10-01 11:50 — G : LIV-20261001-1200-G reçu (aucune relance ; pas de revue MC17 propre à G, aucun fichier de G modifié) ; fusion de `6221106` ; disponible. Vérifié à 11:59 UTC : `npm run verify` vert (201 fichiers / 2268 tests Vitest, 93 e2e), `check-overlaps --chantier G` sans chevauchement.
- 2026-10-01 13:28 — G : LIV-20261001-1330-G reçu (MC18 levée, aucune relance ; revue lue ; MC18-G-1 : les comptes de fichiers citent désormais les ignorés) ; fusion de `dc65187` ; disponible. Vérifié à 13:37 UTC (HOME et XDG_* redirigés vers un dossier temporaire, retiré ensuite) : `npm run verify` vert — Vitest 207 fichiers réussis et 1 ignoré sur 208, 2311 tests réussis et 30 ignorés ; e2e 94 réussis, 1 ignoré ; `check-overlaps --chantier G` sans chevauchement.
- 2026-10-01 15:04 — G : LIV-20261001-1500-G reçu (MC19 levée, aucun constat ; revue lue, suites comprises) ; fusion de `20825d9` ; disponible. Vérifié à 15:13 UTC (HOME, XDG_CONFIG/CACHE/DATA/STATE_HOME, XDG_RUNTIME_DIR en 700 et npm_config_cache redirigés vers un dossier temporaire, retiré ensuite) : `npm run verify` vert — Vitest 209 fichiers réussis et 1 ignoré sur 210, 2331 tests réussis et 30 ignorés ; e2e 95 réussis, 1 ignoré ; `check-overlaps --chantier G` sans chevauchement.
- 2026-10-01 16:51 — G : LIV-20261001-1650-G reçu (MC20 levée, aucun constat ; revue lue, suites comprises) ; fusion de `d0d6e65` ; disponible. Vérifié à 17:00 UTC (HOME, XDG_CONFIG/CACHE/DATA/STATE_HOME, XDG_RUNTIME_DIR en 700 et npm_config_cache redirigés vers un dossier temporaire, retiré ensuite) : `npm run verify` vert — Vitest 212 fichiers réussis et 1 ignoré sur 213, 2349 tests réussis et 30 ignorés ; e2e 95 réussis, 1 ignoré ; `check-overlaps --chantier G` sans chevauchement.
- 2026-10-01 18:36 — G : LIV-20261001-1835-G reçu (MC21 levée, aucun constat ; revue lue, suites comprises) ; fusion de `5a1d5a5` ; disponible. Vérifié à 18:46 UTC (HOME, XDG_CONFIG/CACHE/DATA/STATE_HOME, XDG_RUNTIME_DIR en 700 et npm_config_cache redirigés vers un dossier temporaire, retiré ensuite) : `npm run verify` vert — Vitest 213 fichiers réussis et 1 ignoré sur 214, 2358 tests réussis et 30 ignorés ; e2e 95 réussis, 1 ignoré ; `check-overlaps --chantier G` sans chevauchement.
- 2026-10-05 10:42 — G : LIV-20261005-1015-G reçu (chantier U, transfert CH-48) ; noté : imports de `components/**`, `shell/navigation.tsx` et `styles.css` inchangés, demandes par la coordination ; rubrique Packs non modifiée. Fusion de l’assemblage `6754655` ; vérifié à 10:52 UTC (HOME, XDG_* et npm_config_cache redirigés vers un dossier temporaire, retiré ensuite) : `npm run verify` vert — Vitest 255 fichiers réussis et 1 ignoré sur 256, 2762 tests réussis et 36 ignorés ; e2e 97 réussis, 1 ignoré ; `check-overlaps --chantier G` sans chevauchement.
- 2026-10-05 15:16 — G : LIV-20261005-1530-G reçu (guide du ton `docs/ergonomie/TON.md` et glossaire `GLOSSAIRE.md`, propositions) ; appliqués au prochain travail qui touche des textes de G ; écart connu noté (« Studio » dans deux textes de `LibraryPage.tsx`, suite attendue de la coordination) ; fusion de `75986dd`. Vérifié à 15:27 UTC (HOME, XDG_* et npm_config_cache redirigés vers un dossier temporaire, retiré ensuite) : `npm run verify` vert — Vitest 260 fichiers réussis et 1 ignoré sur 261, 2781 tests réussis et 36 ignorés ; e2e 101 réussis, 1 ignoré. `check-overlaps --chantier G` : « vérification incomplète » au premier passage (branche U non récupérée), puis, après `git fetch --all --prune`, aucun chevauchement (0 bloquant ; 9 points « à examiner » UC_PARTAGE sur UC-07 à UC-18, déjà connus, cités par les fiches G, Q, R, S).
- 2026-10-05 16:27 — G : LIV-20261005-1630-G reçu (MC73) ; MC73-G-1 fait : « dans le Studio » et « depuis le Studio » remplacés par « dans Méthodes » et « depuis Méthodes » dans les deux textes de `LibraryPage.tsx` (glossaire : « Studio » reste un nom interne) ; fusion de `0ab185e`. Vérifié à 16:37 UTC (HOME, XDG_* et npm_config_cache redirigés vers un dossier temporaire, retiré ensuite) : `npm run verify` vert — Vitest 266 fichiers réussis et 1 ignoré sur 267, 2827 tests réussis et 36 ignorés ; e2e 102 réussis, 1 ignoré ; `check-overlaps --chantier G` sans chevauchement.
- 2026-10-05 17:36 — G : LIV-20261005-1740-G reçu (MC74 levée) ; fusion de `f82e8ab`. MC74-G-1 fait (`8d3cd9f`) : `tests/e2e/packs.spec.ts` garde les deux textes « … dans Méthodes. » et « … depuis Méthodes. » et l'absence de « Studio » dans la bibliothèque ; un retour à « le Studio » dans l'un ou l'autre texte fait échouer le parcours (deux mutations détectées). R-52 noté : estimations en heures ou en cycles ; bibliothèque cherchée avant toute fonction nouvelle, sans adoption avant Q-23 (aucune fonction nouvelle dans ce tour). Vérifié à 17:36 UTC (HOME, XDG_* et npm_config_cache redirigés vers un dossier temporaire, retiré ensuite) : `npm run verify` vert — Vitest 268 fichiers réussis et 1 ignoré sur 269, 2844 tests réussis et 36 ignorés ; e2e 102 réussis, 1 ignoré ; `check-overlaps --chantier G` sans chevauchement.
- 2026-10-05 18:22 — G : LIV-20261005-1810-G reçu (MC75 levée) ; fusion de `aa52a57`. MC75-UA-4 fait (`a1a9515`) : `StudioInsert.tsx` dit « rubrique « Packs d’éléments » » (glossaire : « rubrique » pour une entrée du menu) ; aucun essai ne cite ce texte. Vérifié à 18:22 UTC (HOME, XDG_* et npm_config_cache redirigés vers un dossier temporaire, retiré ensuite) : `npm run verify` vert — Vitest 268 fichiers réussis et 1 ignoré sur 269, 2844 tests réussis et 36 ignorés ; e2e 102 réussis, 1 ignoré. Après la poussée de `2724090`, à 18:22 UTC : `check-overlaps --chantier G` sans chevauchement (0 bloquant ; 9 points UC_PARTAGE déjà connus).
- 2026-10-06 16:23 — G : LIV-20261006-1610-G reçu (R-48, portées) ; fusion de `4c6488e`, `npm install`. Fait (`41cb8a6`) : `src/backend/modules/packs/index.ts` déclare `tableScopes: { packs_versions: { kind: 'workspace' } }` (portée proposée par K, acceptée : la bibliothèque est celle de l'espace, sans lien à un projet) ; `packs_versions` est la seule table du module (aucune autre table `packs_*`) ; aucune capture activée (`replication` absent). Essai `tests/integration/packs.test.ts` « portée de la table des packs » : `checkTableScopes` sur le schéma réel sans problème ni table non couverte ; portée retirée ou mal nommée : détectée (deux mutations). Vérifié à 16:22 UTC sur `41cb8a6` (HOME, XDG_* et npm_config_cache redirigés vers un dossier temporaire, retiré ensuite) : `npm run verify` vert — Vitest 281 fichiers réussis et 1 ignoré sur 282, 2947 tests réussis et 36 ignorés ; e2e 103 réussis, 1 ignoré. Après la poussée de `41cb8a6`, à 16:23 UTC : `check-overlaps --chantier G` sans chevauchement (0 bloquant ; 9 points UC_PARTAGE déjà connus). Coût réel : moins d'un cycle.
- 2026-10-06 17:51 — G : LIV-20261006-1800-G reçu (MC88 : portée de `packs_versions` levée et intégrée, aucune relance) ; fusion de `8146830`, `npm install` ; disponible. Vérifié à 18:02 UTC sur `6617fd5` (HOME, XDG_* et npm_config_cache redirigés vers un dossier temporaire, retiré ensuite) : `npm run verify` vert — Vitest 285 fichiers réussis et 1 ignoré sur 286, 2963 tests réussis et 36 ignorés ; e2e 104 réussis, 1 ignoré. Après la poussée de `6617fd5`, à 18:03 UTC : `check-overlaps --chantier G` sans chevauchement.

## Compte rendu de la mission 2 (2026-09-29)

Statut au 2026-09-30 (mis à jour, revue LG5-4) : **intégré dans la coordination** (mission 2 par `66c9be8`, relances 1 à
5 ensuite, la dernière par `561a63e`), `npm run verify` vert sur l'assemblage selon la coordination ; **Windows non
vérifié**. Clôture de la mission 2 proposée au propriétaire par la coordination (R-38) : décision à lui.

### UC couverts

| UC / critère | Réalisé | Preuve |
|---|---|---|
| UC-13 (packs d'éléments, EC-39, R-15) | Format `project-os/element-pack` v1 (ADR G-2) : workflows avec champs supposés, formulaires avec champs supposés, références de modèles ; auteur libre, aucune appartenance ; empreinte ; taille et nombres bornés ; lecture sans exécution | `packs.test.ts` (aller-retour, altéré, mal formé, trop gros, pack de méthode, élément incohérent) |
| Bibliothèque de l'espace | Créer depuis une méthode (brouillon ou publiée), exporter, inspecter, importer **par copie** ; identique = sans effet ; même clé et version d'un autre contenu = refus, copie sous une autre clé ; nouvelle version à côté ; rien retiré | `tests/integration/packs.test.ts` ; e2e `packs.spec.ts` (créer, exporter, importer dans un autre espace, relance) |
| UC-10 / UC-08 (insertion au Studio) | `studioInserts` des onglets « Types d'objets » (formulaire) et « Workflows » (nouveau workflow ou compléter un existant) ; brouillon complet validé par `validateMethodDefinition` avant `apply` ; aides imposées réutilisées ; remappage des clés (conditions, formules) ; rien d'existant modifié, déplacé ni retiré ; comparaison proposée, ajouts choisis | `packs.test.ts` (insertion, remappage, compléter) ; intégration (brouillon inséré, enregistré, publié) ; e2e (insérer, renommer la section copiée, publier, fiche d'action en sections, blocage du workflow inséré) |
| UC-23 en lecture (références de modèles) | Correspondance exacte par `TemplateVersion.sha256`, sinon « modèle absent » et modèles de même nom proposés ; aucun fichier transporté ni créé ; aucune association automatique | intégration « références de modèles » (présent, absent, homonyme proposé, aucun modèle créé) |
| Empreinte après aller-retour | **Survit** à `documents.exportTemplateFile` → `documents.importTemplate` (réglages par défaut) : clé portable non demandée | intégration, assertion `survived: true` |
| Packs de méthode inchangés | Aucun fichier du Studio ni de `studio.*` modifié ; tests `studio*` et `extensions*` rejoués verts | `npm run verify` |

### Fichiers (mission 2)

- `src/core/contracts/api/packs.ts` ; `src/core/packs/{index,format,elements,remap,insert}.ts` ;
  `src/backend/modules/packs/{index,migrations,service,access}.ts` ;
  `src/renderer/features/packs/{index.tsx,LibraryPage.tsx,StudioInsert.tsx,packs.css}` ;
  `tests/unit/packs.test.ts`, `tests/integration/packs.test.ts`, `tests/e2e/packs.spec.ts` ; cette fiche.
- Aucun autre fichier modifié (Studio, noyau, registres, `types.ts` : lecture seule). Aucune dépendance ajoutée.

### Commandes et résultats

- `npm ci` : vert. `npm run verify` sur `6d03f99` : vert (types, frontières, 129 fichiers / 1512 tests, 63 e2e).
- `npm run licenses` : vert (code 0).

### Limites

- Les éléments d'un pack sont des workflows et des formulaires ; un type d'objet entier (traits, rôles, contrôles)
  n'est pas un élément (hors du périmètre demandé).
- Un champ « référence » dont le type cible est absent n'est pas inséré (signalé) ; une copie calculée qui en dépend
  n'est pas insérée et une transition qui le cite n'est pas ajoutée, chacune avec une note (R2-G-1) : l'insertion
  n'est pas refusée pour autant.
- Compléter un workflow : pas de transitions ajoutées à un workflow libre ; les différences de libellé ou de catégorie
  d'un état sont signalées, jamais appliquées.
- Aucun retrait de version par l'interface (la bibliothèque ne retire jamais rien ; suppression manuelle à décider).
- L'aller-retour de l'empreinte **par une extension** (N) n'est pas testé (hors mission, moment B).
- Libellé « Pack d'éléments » : traité par la coordination au moment C (demande 4).
- (M2-G-1, R1-G-1) Une copie précédente n'est retrouvée que si sa clé est celle du pack ou une clé suffixée `clé_N`
  de **même libellé** : un champ copié puis renommé (libellé modifié) est à nouveau copié (signalé). Un champ cible
  n'est jamais repris par deux champs du pack.
- (R1-G-2) En complétant un workflow partagé par plusieurs types, une transition est refusée dès que ses champs
  auraient des clés différentes selon les types (retrait d'une transition par ronde, puis nouveau plan ; le refus
  est expliqué). Il peut donc falloir ajouter les champs à la main pour garder ces transitions.
- (R2-G-1) Un champ du pack écarté (référence vers un type absent) n'est jamais cité : la transition d'un nouveau
  workflow qui le cite n'est pas ajoutée, une copie calculée qui en dépend (directement ou non) n'est pas insérée,
  et compléter un workflow refuse la transition ; chaque fois avec une note.
- (R2-G-2) Si deux champs d'un même élément du pack ont le même libellé, la reprise d'une insertion à l'autre peut les
  intervertir : une note le signale à chaque insertion ; le pack n'est pas refusé à la création.
- (R2-G-3) Un vrai champ `category` du pack est copié en `category_2` dans un type qui n'a pas de champ `category`
  (le sens des conditions existantes sur la catégorie de l'état ne change pas) ; les conditions du pack qui citaient
  ce champ sont remappées.
- Un champ réutilisé garde sa définition dans le brouillon (libellé, options en plus, formule) : rien n'est imposé.
- (LG3-2) En complétant un workflow, les transitions en désaccord sont retirées une par ronde, puis chaque transition
  retirée est réessayée une à une avec celles gardées ; le résultat est un ensemble où l'accord tient et auquel
  aucune transition retirée ne peut plus être ajoutée seule. Il n'est pas garanti maximal dans tous les cas (le
  réessai suit l'ordre du pack) ; chaque refus est expliqué et aucun champ sans rapport n'est testé.
- (LG3-3) Les champs copiés sont ceux encore placés dans une section (formulaire) ou encore cités par une transition
  gardée (workflow), avec les champs dont dépendent leurs formules : aucune copie orpheline.
  Un champ du pack ni placé ni nécessaire à une formule placée (pack modifié à la main) est ignoré, avec une note
  (LG4-4) ; une section non créée dit si ses champs sont déjà placés, non insérés, ou les deux (LG4-1).
- (LG5-2) Nouveau workflow : un champ du pack cité par aucune transition gardée (pack modifié à la main) est ignoré,
  avec une note, comme pour un formulaire ; un champ écarté n'a que la note de son écart.
- (LG4-3, information) Compléter un workflow : le réessai des transitions retirées double environ le coût (de l'ordre
  d'une seconde pour 120 transitions toutes en désaccord sur 10 types) ; le calcul est refait à chaque choix dans
  l'écran d'insertion.
- (M2-G-5) Deux champs calculés de même clé sont réutilisés même si leurs formules diffèrent (la formule du brouillon
  est gardée).
- (M2-G-6) L'empreinte couvre l'enveloppe mais n'authentifie personne : un tiers peut produire un pack cohérent sous
  n'importe quel nom d'auteur (auteur libre, R-15).
- (M2-G-12, information) `packs.read`, `packs.import` et `packs.export` prennent un chemin local : ils ne sont jamais
  captés ni rejoués par la synchronisation (P3-1, `COLLABORATION.md` §5.1). Un pack importé sur un poste n'arrive
  pas sur les autres postes tant que la question n'est pas tranchée avec K (capter le contenu importé plutôt que le
  chemin, ou synchroniser les fichiers) ; la table `packs_versions` elle-même est prévue répliquée (D3-8).
- Mutation M10 (déclencheur d'immutabilité de `packs_versions`) : non détectée par les tests (défense en profondeur,
  aucun chemin d'`UPDATE` dans le code).

### Questions ouvertes

- Demandes 4 à 8 ci-dessus (journal, précisions d'accès à K, aides réutilisables).
- Faut-il permettre de retirer une version de pack de la bibliothèque (action humaine explicite, tracée) ?

## Compte rendu de la relance 1 de la mission 2 (2026-09-29)

| Constat | Suite | Preuve |
|---|---|---|
| M2-G-1 (réserve) | **Levé** : clé du pack gardée si libre (`newField` sur la clé) ; copie précédente retrouvée (`clé` ou `clé_N` de même libellé) ; `completeWorkflow` planifie une seule fois | `packs.test.ts` « relance 1 : clés du pack gardées » (5 tests, clés ≠ libellés) |
| M2-G-2 (réserve) | **Levé** : M3, M4, M5, M9 désormais détectées (mutations rejouées par script, ainsi que M1, M2, M8, M11) | `packs.test.ts` (cible en conflit, `otherField`, enum incomplet, workflow partagé par deux types) |
| M2-G-3 (réserve) | **Levé** : export par `writeFileAtomic(path, text, { failure })` ; `CONFLICT` gardé sans `overwrite` | `packs.test.ts` intégration (export, refus du fichier existant) |
| M2-G-4 | Levé : `category` pseudo-champ seulement sans vrai champ de cette clé | test « `category` » |
| M2-G-5 | Levé : calculé ou saisi fait partie de la nature | test « calculé ou saisi » |
| M2-G-6 | Levé (choix de la coordination) : empreinte de toute l'enveloppe sauf `checksum` ; copie sous une autre clé ré-empreinte | test « l'empreinte couvre toute l'enveloppe » |
| M2-G-7 | Levé : `RangeError` → `VALIDATION` « pack trop imbriqué » | test « imbrication excessive » |
| M2-G-8 | Levé : références de modèles affichées aussi à l'insertion d'un workflow | `StudioInsert.tsx` |
| M2-G-9 | Levé avec table locale alignée sur le noyau ; export demandé (demande 9) | `StudioInsert.tsx` |
| M2-G-10 | Levé : `typeKeys` refusé à la lecture | test « portée par types forgée » |
| M2-G-11 | Levé : fiche (ligne 4, limites), `ChecksumFn` importé de `studio/pack.ts` | cette fiche, `format.ts` |
| M2-G-12 | Écrit dans les limites (pas de code) | limites de la mission 2 |

Mutation non détectée : **M10** (déclencheur d'immutabilité ; défense en profondeur sans chemin d'`UPDATE`).
Fichiers modifiés : `src/core/packs/{format,remap,insert,elements}.ts`, `src/backend/modules/packs/service.ts`,
`src/renderer/features/packs/StudioInsert.tsx`, `tests/unit/packs.test.ts`, cette fiche. Aucun fichier du Studio, du
noyau ni des registres modifié.

## Compte rendu de la relance 2 de la mission 2 (2026-09-29)

| Constat | Suite | Preuve |
|---|---|---|
| R1-G-1 (réserve) | **Levé** : un champ cible repris une seule fois par plan, par ordre de préférence (clé et libellé, copie suffixée de même libellé, clé seule), sur tous les champs du pack | `packs.test.ts` « relance 2 : un champ cible repris une seule fois » (deux insertions successives, `lte a, otherField a_2`, préférence) |
| R1-G-2 (réserve) | **Levé** : accord des clés revérifié sur le plan définitif, transitions retirées jusqu'à stabilité | scénario de la revue (TA/TB) : les deux transitions refusées, aucune copie inutile, aucun champ « Commentaire » testé |
| R1-G-3 | Levé : clé du pack gardée telle quelle, suffixe `_N` hors clés réservées | clés longues, `__`, `_` final, `state` → `state_2` |
| R1-G-4 | Levé : refus de la transition (compléter) ; note (nouveau workflow) | test « pseudo-champ category » |
| R1-G-5 | Levé : tous les champs de l'enveloppe, ancienne empreinte refusée, export d'une copie relu, fichier protégé (`CONFLICT`, contenu intact, aucun temporaire) | `packs.test.ts` ; `tests/integration/packs.test.ts` (2 tests) |
| R1-G-6 | Levé : journal sous « Journal de la mission 2 », demandes 8 et 9 dans l'ordre | cette fiche |
| Demande 9 | Copie locale retirée, `CATEGORY_LABELS` importé du noyau | `StudioInsert.tsx` |
| R1-G-7, R1-G-8 | Information, rien à faire | — |

Mutations rejouées par script (tests unitaires et d'intégration des packs ; compilation vérifiée pour les mutations du
service) : R1-G-1 (cible reprise une fois ; ordre de préférence), R1-G-2 (revérification), R1-G-3 (clé gardée ; clé
réservée), R1-G-4 (refus ; note), MD1b, MD5b, MD6b (empreinte sans version, description, logiciel), MD3 (ancienne
empreinte), MD4 (copie sans nouvelle empreinte), ME1 (écriture non atomique), M1, M3, M4, M5, M8, M9, M2-G-5 :
**toutes détectées**. Non détectée : M10 (déclencheur d'immutabilité, défense en profondeur).

Fichiers modifiés : `src/core/packs/{remap,insert}.ts`, `src/renderer/features/packs/StudioInsert.tsx`,
`tests/unit/packs.test.ts`, `tests/integration/packs.test.ts`, cette fiche.


## Compte rendu de la relance 3 de la mission 2 (2026-09-29)

| Constat | Suite | Preuve |
|---|---|---|
| R2-G-1 (réserve) | **Levé** : un champ écarté n'est jamais cité — nouveau workflow : transition non ajoutée (note) ; formulaire : copie calculée qui en dépend, directement ou non, non insérée (note) ; compléter : déjà refusé | `packs.test.ts` « relance 3 » : E9a, E9c |
| R2-G-2 | Levé : note à chaque insertion quand deux champs d'un élément ont le même libellé ; limite écrite | test « même libellé » |
| R2-G-3 | Levé : vrai champ `category` du pack copié en `category_2` dans un type sans champ `category` ; conditions du pack remappées | test « `category_2` » |
| R2-G-4 | Levé : tests MR4, MR5, MR6, MR9, MR14 ; l'essai MR9 a fait apparaître un retrait trop large (toutes les transitions en désaccord retirées d'un coup) : **une transition retirée par ronde**, puis nouveau plan | `packs.test.ts` « relance 3 : règles de reprise et plan appliqué » |
| R2-G-5 | Levé : journal sous « Journal de la mission 2 », ligne 4, ligne vide, en-têtes de `remap.ts`, `insert.ts`, `index.ts` | cette fiche, en-têtes |
| R2-G-6, R2-G-7, R2-G-9 | Information ou écart voulu de la coordination : rien à faire | — |

Mutations rejouées par script (tests unitaires et d'intégration des packs) : MR1, MR4, MR5, MR6, MR7, MR9, MR10,
MR14, R2-G-1 (transition ; copie calculée), R2-G-2 (note), R2-G-3 (`category` suffixé), retrait d'une transition
par ronde, M1, M3, M4, M5 : **toutes détectées** (MR7 : mutation qui compile mal sous `tsc` strict, comportement
d'exécution conforme à la mutation). Non détectée : M10 (déclencheur d'immutabilité).

Fichiers modifiés : `src/core/packs/{remap,insert,index}.ts`, `tests/unit/packs.test.ts`, cette fiche.

## Compte rendu de la relance 4 de la mission 2 (2026-09-29)

| Constat | Suite | Preuve |
|---|---|---|
| LG3-1 | Levé : tests d'un nouveau workflow dont une transition cite une copie calculée écartée (`calc`) et une autre une citation imbriquée (`non(une parmi(…))`) | `packs.test.ts` « relance 4 » ; MG4 et MG9 **détectées** |
| LG3-2 | Levé en partie : après le retrait par ronde, chaque transition retirée est réessayée une à une (nouveau passage tant qu'une revient) ; le scénario MR9 donne le même résultat dans les deux ordres ; limite écrite (résultat non garanti maximal dans tous les cas) | test « ne dépend plus de l'ordre » |
| LG3-3 | Levé : plan refait sur la fermeture des champs encore placés (formulaire) ou encore cités (workflow) : aucune copie orpheline | tests E11a, E11b |
| LG3-4 | Levé : « Section … non créée : ses champs ne sont pas insérés » | test E11b |
| LG3-5 | Levé : limite « formule qui en dépend … insertion invalide » corrigée ; « Un champ réutilisé garde sa définition » redevient une puce | cette fiche |
| LG3-7 | Levé : « Aucun ajout fait : le workflow est inchangé. » | test « Aucun ajout fait » |
| LG3-6 | Information (coût) : rien | — |

Mutations rejouées par script : MG4, MG9, réessai des retraits (LG3-2), plan refait (LG3-3, workflow et formulaire),
message de section (LG3-4), message « Aucun ajout fait » (LG3-7), R2-G-1, M9 : **détectées**. Non détectée, et c'est
attendu : retirer d'un coup toutes les transitions en désaccord (au lieu d'une par ronde) ne change plus le résultat,
puisque le réessai remet celles qui peuvent l'être ; le retrait par ronde n'est plus qu'une économie de calcul.

Fichiers modifiés : `src/core/packs/insert.ts`, `tests/unit/packs.test.ts`, cette fiche.

## Compte rendu de la relance 5 de la mission 2 (2026-09-29)

| Constat | Suite | Preuve |
|---|---|---|
| LG4-1 | Levé : section mixte → « ses champs sont déjà placés ou ne sont pas insérés » (comparaison avec `section.fields`) | test « section mixte » |
| LG4-2 | Levé : la note « Champ « Livrable lié » non inséré … » est attendue dans le test E11a ; MG20 **détectée** | test E11a |
| LG4-4 | Fait (facultatif) : « Champ « … » du pack non placé dans une section : ignoré. » | test « non placé » |
| LG4-3 | Information (coût) : écrite dans les limites | cette fiche |

Mutations rejouées par script : MG20, message de la section mixte (LG4-1), note du champ non placé (LG4-4) :
**détectées**.

Fichiers modifiés : `src/core/packs/insert.ts`, `tests/unit/packs.test.ts`, cette fiche.

## Compte rendu des suites de la relance 5 (2026-09-30)

| Constat | Suite | Preuve |
|---|---|---|
| LG5-1 | Levé : test LG4-4 complété (entrée non placée d'une formule placée ajoutée sans note « ignoré » ; champ écarté non placé avec la seule note de l'écart) ; MG25 et MG26 **détectées** | `packs.test.ts` « LG5-1 » |
| LG5-2 | Fait (facultatif) : nouveau workflow, note « Champ « … » du pack cité par aucune transition gardée : ignoré. » ; limite écrite | `packs.test.ts` « LG5-2 » ; mutation détectée |
| LG5-3 | Levé : accusé de réception noté à l'heure réelle (10:42 UTC) et poussé avant le travail | journal, commit d'accusé |
| LG5-4 | Levé : statut de la fiche (ligne 4 et compte rendu de la mission 2) : intégré dans la coordination, Windows non vérifié, clôture proposée | cette fiche |
| LG5-5 | Information (assemblage de la coordination) : rien pour G | — |

Fichiers modifiés : `src/core/packs/insert.ts`, `tests/unit/packs.test.ts`, cette fiche.
- 2026-09-30 (coordination, P-6) : clôture de la mission 2 consignée dans cette fiche par la coordination (R-38 ; revue `revues/2026-09-30-levee-suites-relance5-mission2-G.md`, LG6-2).

## Compte rendu de la mission 3 (2026-09-30)

| Point | Réalisé | Preuve |
|---|---|---|
| (1) LG6-1 | Test LG5-2 complété : entrée non citée d'une formule citée (ajoutée, jamais « ignorée ») ; champ cité seulement par une transition retirée (« ignoré ») ; MG29 et MG30 **détectées** | `packs.test.ts` « LG6-1 » |
| (2) Import par une extension | `packs.import` accepte `via: { extensionId, extensionVersion }` (contrat ci-dessus, section « Mission 3 ») : provenance enregistrée (`PackSummary.source`, colonne `source` de la migration `packs.0002_source`), résumé d'historique qui cite l'extension, identique = sans effet, conflit refusé avec un message propre, `targetKey` + `via` refusés ; provenance affichée dans la bibliothèque | `tests/integration/packs.test.ts` « mission 3 » (ajout, historique, réinstallation identique, réouverture, sans extension, conflit, copie refusée) ; mutations `via` détectées |

Choix réversibles, à revoir (règle R-42) : la fonction fournie à N est l'appel `packs.read` / `packs.import` (pas une
fonction importée : les modules ne s'importent pas) ; une extension ne peut pas importer de copie sous une autre clé ;
rien n'est retiré à la désinstallation.

Limites : l'appel depuis l'installation des extensions (manifeste, contribution « pack d'éléments ») reste à écrire par
N ; aucun parcours e2e d'extension n'apporte encore de pack d'éléments (il viendra avec la part de N). Windows non vérifié.

Limite de confiance (MC10-G-3) : `via` est **déclaré par l'appelant**, sans authentification ; `packs.import` ne vérifie
pas qu'une extension de cet identifiant est installée. La provenance est donc une trace déclarative, pas une preuve. Le
code d'une extension ne peut pas appeler `packs.*` : le courtier (`BROKER_CAPABILITIES`,
`src/core/extensions/permissions.ts`) ne l'offre pas ; seul le module d'installation des extensions (N) et l'interface
appellent `packs.import` (MC11-G-1).

Fichiers modifiés : `src/core/contracts/api/packs.ts`, `src/backend/modules/packs/{migrations,service}.ts`,
`src/renderer/features/packs/LibraryPage.tsx`, `tests/unit/packs.test.ts`, `tests/integration/packs.test.ts`, cette fiche.

## Compte rendu du tour LIV-20260930-1845-G (2026-09-30)

- Fait : contrat pour N réalisé côté packs (`via`, provenance, migration `packs.0002_source`, trace, tests) et LG6-1
  (MG29, MG30) — déjà livrés au tour précédent (`5a2e380`) ; LG6-3 : commits exacts dans le journal.
- Vérifié : `npm run verify` vert sur `1cb3ba4` (156 fichiers / 1888 tests Vitest, 76 parcours e2e).
- Reste : l'appel depuis l'installation des extensions (part de N) et un parcours e2e d'extension apportant un pack
  d'éléments ; Windows non vérifié.

## Compte rendu du tour LIV-20260930-1940-G (2026-09-30)

- Fait : MC10-G-1 — le résumé d'historique d'un import par une extension cite le pack et l'extension (id, version),
  plus aucun chemin (`service.ts`) ; le détail de la bibliothèque affiche « importé par l’extension « id » version X ».
  MC10-G-2 — parcours e2e `packs.spec.ts` : import par `via`, provenance vérifiée dans la liste (« Extension « id » ») et le
  détail, version sans extension inchangée ; les deux mutations d'affichage sont détectées. MC10-G-3 — limite écrite
  (compte rendu de la mission 3).
- Vérifié : `npm run verify` vert (156 fichiers / 1888 tests Vitest, 76 parcours e2e), `npm run licenses` vert ; test
  d'intégration « mission 3 » : résumé exact attendu.
- Reste : l'appel depuis l'installation des extensions (part de N) ; Windows non vérifié.

## Compte rendu du tour LIV-20260930-2130-G (2026-09-30)

- Fait : fusion de l'assemblage `c893e7b`. MC11-G-1 — limite corrigée : la protection est l'absence de `packs.*` dans
  `BROKER_CAPABILITIES`. MC11-G-2 — un import fait par la personne écrit « importé depuis le fichier « nom.json » » ;
  l'export écrit aussi le nom du fichier seul (résumé et donnée `file` au lieu de `path`) : plus aucun chemin local dans
  l'historique des packs. Choix réversible, à revoir : l'export suit la même règle que l'import.
- Vérifié (21:48 UTC) : `npm run verify` vert (191 fichiers / 2120 tests Vitest, 89 parcours e2e) ;
  `check-overlaps --chantier G` : aucun chevauchement ; `npm run licenses` vert ; test d'intégration « créer, exporter,
  importer » : données exactes des événements `exported` et `imported` ; mutations (chemin remis dans l'un ou l'autre
  résumé) détectées. Les tests des packs créent l'application par `env.makeApp()`.
- Reste : aucune e2e n'installe encore une extension qui apporte un pack (MC11-G-3, après intégration commune avec N) ;
  Windows non vérifié.
