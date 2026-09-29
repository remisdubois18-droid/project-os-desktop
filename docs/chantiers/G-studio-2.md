# Chantier G — Studio 2 : formulaires, formules, blocs de modules, impact documentaire

- **Branche** : `claude/chantier-g-studio-2` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : **mission 2 (prévue, non lancée)** : UC-13 (packs autonomes de workflows, de formulaires et de modèles,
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

- `src/core/contracts/api/packs.ts`, `src/core/packs/**`
- `src/backend/modules/packs/**` (migrations `packs.NNNN_nom`)
- `src/renderer/features/packs/**`
- `tests/unit/packs*.test.ts`, `tests/integration/packs*.test.ts`, `tests/e2e/packs*.spec.ts`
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

## Journal de la mission 2

- 2026-09-29 — coordination : mission 2 (EC-39) préparée au moment A (section « Mission 2 » ci-dessus, fichiers
  attribués de la mission 2 ; ancienne liste gardée comme « Fichiers de la mission 1 ») ; chantier à l'état `prévu` au
  registre ; non lancée.
