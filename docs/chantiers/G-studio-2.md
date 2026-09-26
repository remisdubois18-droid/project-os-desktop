# Chantier G — Studio 2 : formulaires, formules, blocs de modules, impact documentaire

- **Branche** : `claude/chantier-g-studio-2` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-08 (édition de la mise en page des formulaires), UC-11 (saisie des formules), UC-13 (publication
  éclairée : impact documentaire), demandes E-3 (blocs de modules éditables) et D-3 (impact documentaire d'une nouvelle
  version de méthode) ; suite du chantier B (Studio v1, intégré)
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
- Aucune règle propre à une organisation (en particulier aucune règle Exempleville), aucune IA ni réseau.

## Fichiers attribués (seuls modifiables)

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

(vide)

## Journal

- 2026-09-26 — fiche créée par la coordination.
