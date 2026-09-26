# Chantier B — Studio de méthodes v1

- **Branche** : `claude/chantier-b-studio` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-07, UC-10 (définition), UC-12, UC-13 (interface), UC-08 (édition des vues), UC-09 (phases déclaratives) ;
  parcours transversal 2 « Méthode personnalisée »
- **Dépend de** (lecture seule) : contrat de méthode `src/core/contracts/method.ts`, `validateMethodDefinition`,
  moteur de workflow et conditions, API `methods.*` (brouillons, publication, import), `shell.*`

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/studio.ts` (méthodes `studio.*`)
- `src/core/studio/**` (logique pure : simulation, format de pack, aides d'édition de définitions)
- `src/backend/modules/studio/**` (lecture/écriture des fichiers de pack choisis par l'utilisateur)
- `src/renderer/features/studio/**`
- `tests/unit/studio*.test.ts`, `tests/integration/studio*.test.ts`, `tests/e2e/studio.spec.ts`
- `docs/chantiers/B-studio.md`

Le contrat de méthode reste la propriété de la coordination : **aucune modification de `method.ts`**. Le périmètre
ci-dessous est réalisable avec le format actuel ; un besoin de format (ex. mise en page de formulaires) va dans
« Demandes au coordinateur ».

## Résultats attendus

1. **Section « Méthodes »** (menu latéral) : catalogue (fournies, de l'espace, importées), versions, statut, nombre de
   projets ; consultation lisible d'une version (types, champs, workflows, vues, phases).
2. **Créer** : méthode vierge, copie d'une méthode (une méthode fournie donne une nouvelle clé `user.*`), nouvelle
   version d'une méthode de l'espace (`methods.createDraft`).
3. **Éditeur de brouillon** (`methods.updateDraft`) : informations générales ; champs projet ; types d'objets (libellés,
   préfixe, traits, rôles, champs : type, obligatoire, options ordonnées, valeur par défaut, bornes, type référencé) ;
   workflows (états et catégories, état initial, mode libre ou transitions déclarées, **constructeur de conditions**
   champ/opérateur/valeur avec « et/ou », commentaire obligatoire) ; vues (genre, types, colonnes) ; phases (liste
   ordonnée). Validation en continu (`methods.validate`) avec erreurs cliquables.
4. **Simulation** (UC-12), fonction pure `simulateMethod(definition)` : états inaccessibles depuis l'état initial,
   impasses (états sans sortie hors catégories `done`/`cancelled`), conditions impossibles (champ absent du type,
   valeur hors options, contradictions évidentes), cycles sans issue, types sans vue, vues inexploitables.
   Plus un **simulateur interactif** : objet d'exemple dont on renseigne les champs pour voir les transitions
   autorisées ou bloquées et pourquoi (moteur du noyau).
5. **Publier** (`methods.publish`) après confirmation explicite (irréversible, version affichée) ; erreurs de
   validation bloquantes, alertes de simulation à confirmer.
6. **Packs de méthode** (UC-13) : enveloppe `project-os/method-pack` v1 (définition, auteur, date, version du logiciel,
   empreinte, `dependencies` réservé aux futurs modèles documentaires) ; export vers un fichier choisi ; import avec
   aperçu et conflits, puis `methods.importDefinition` (jamais de remplacement silencieux).

## Critères de validation

- Unitaires : chaque règle de simulation (cas positif et négatif) ; pack aller-retour ; pack altéré détecté.
- Intégration : export → import dans un autre espace → définition identique ; conflit refusé.
- e2e `studio.spec.ts` (parcours 2) : copier « Méthode simple » → ajouter à Action le champ « Charge (j) » (nombre ≥ 0)
  → ajouter l'état « En validation » (catégorie active) et la transition « En cours → En validation » conditionnée à
  « Responsable renseigné » → simulation sans erreur bloquante → publier → créer un projet avec cette méthode →
  créer une action avec une charge → le Kanban affiche « En validation » → le passage sans responsable est bloqué avec
  explication → publier une version 1.1.0 modifiée → le projet existant reste en 1.0.0.
- `npm run verify` vert.

## Demandes au coordinateur

(vide)

## Journal

- 2026-09-26 — fiche créée par la coordination.
