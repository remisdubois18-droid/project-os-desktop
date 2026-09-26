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

Aucune demande bloquante : le périmètre a été réalisé avec le format de méthode actuel. Propositions pour la suite
(contexte → proposition → compatibilité) :

1. **Mise en page des formulaires (UC-08).** Le format n'a ni sections, ni groupes, ni visibilité conditionnelle de
   champs, ni tableaux de bord : l'ordre des champs est le seul levier de « composition ». Proposition : bloc
   facultatif `ObjectTypeDef.form = { sections: [{ key, label, fields: string[] }] }` (additif ; absent = ordre des
   champs). La « visibilité, lecture et modification autorisées » dépend des droits (UC-36, arbitrage A5).
2. **Phases exécutables (UC-09).** `PhaseDef` n'a que clé, libellé, description : pas de livrables, jalons,
   activités, rôles ni prérequis de sortie. Le Studio les édite donc comme liste ordonnée déclarative (bandeau
   explicite). Proposition à arbitrer avec UC-20 : `PhaseDef.exitConditions?: Condition[]`, `deliverableTypes?: string[]`.
3. **Statut `deprecated`.** Il existe dans le contrat mais aucune méthode d'API ne permet de déprécier une version ;
   le Studio l'affiche seulement. Proposition : `methods.deprecate({ key, version })` (additif).
4. **Édition des formules (UC-11).** Le Studio conserve et affiche les formules en lecture seule ; un éditeur
   d'expressions reste à concevoir (hors périmètre B v1). Les contrôles de cohérence, comparaisons entre champs,
   dérogations et blocages sont en revanche éditables.
5. **Observation sur la validation croisée.** Une condition de transition portant sur un champ présent dans un seul
   des types qui partagent un workflow est acceptée par `validateMethodDefinition` (union des champs) ; la simulation
   la signale comme impossible pour l'autre type (`impossible_condition`). À garder tel quel ou à durcir : à trancher.
6. **Observation sur le Kanban (hors périmètre B).** Dans les tests e2e, glisser une carte vers une colonne hors de la
   zone visible (défilement horizontal) n'aboutit pas ; l'e2e du Studio place donc « En validation » juste après
   « En cours ». Une alternative clavier existe par la fiche de l'objet.

## Journal

- 2026-09-26 — fiche créée par la coordination.
- 2026-09-26 — B : base vérifiée (`npm run verify` vert après installation d'Electron). Noyau pur `src/core/studio/`
  (simulation, analyse de conditions, constructeur de conditions, pack, aides d'édition, simulateur interactif) et
  tests unitaires de chaque règle : `npx vitest run tests/unit/studio*` vert.
- 2026-09-26 — B : API `studio.exportPack` / `readPack` / `importPack` et tests d'intégration (`tests/integration/studio.test.ts`) verts.
- 2026-09-26 — B : section « Méthodes » (catalogue, consultation, création, éditeur, simulation, publication, packs) ;
  e2e `tests/e2e/studio.spec.ts` (parcours 2 et parcours packs) verts ; `npm run verify` vert.
- 2026-09-26 — B : fusion de la coordination (UC-11, UC-15 : formules, contrôles, dérogations, `blocked`,
  `builtin.simple` 1.2.0). Studio adapté (conservation et édition de ces propriétés, règle `impossible_rule`) ;
  `npm run verify` vert (13 fichiers, 112 tests unitaires/intégration, 7 e2e), `npm run licenses` vert.
- 2026-09-26 — B : fusion de la coordination (UC-14 migration de méthode, intégration des chantiers A et C), sans
  conflit. `npm ci` puis `npm run verify` vert (19 fichiers, 165 tests unitaires/intégration, 10 e2e) ;
  `npm run licenses` vert. Fin de chantier : compte rendu ci-dessous.

## Compte rendu final (2026-09-26)

Statut honnête : **intégré sur la branche `claude/chantier-b-studio`** (coordination fusionnée, tests verts sur cette
branche). Pas encore « intégré » au sens de `CONTRACTS.md` (fusion dans la branche de coordination) ni « vérifié »
(e2e sur l'assemblage de coordination, et Windows).

### UC couverts

| UC | Réalisé | Preuve |
|---|---|---|
| UC-07 | Types d'objets (libellés, préfixe, traits, rôles, workflow), champs (10 types, obligatoire, options ordonnées, défaut, bornes, type référencé, aide), champs projet ; création, copie, nouvelle version | e2e parcours 2 (champ « Charge (j) » ≥ 0 utilisé dans un projet) ; `studio.test.ts` |
| UC-08 (vues) | Vues : genre, types, colonnes ordonnées, ordre des vues ; pas de mise en page de formulaire (demande 1) | e2e packs (vue Kanban créée puis utilisée) ; validation noyau |
| UC-09 (déclaratif) | Phases ordonnées (libellé, description), affichées ; pilotage non exécuté (bandeau explicite) | e2e parcours 2 (phase « Recette » ajoutée au clavier, publiée, affichée) |
| UC-10 (définition) | États et catégories, blocage, état initial, mode libre ou transitions déclarées, constructeur de conditions (champ / opérateur / valeur ou autre champ, « et / ou », message), commentaire obligatoire, dérogation | e2e parcours 2 (transition conditionnée, blocage expliqué dans le Kanban) ; `studio-pack-editing.test.ts` |
| UC-12 | `simulateMethod` : états inaccessibles, impasses, conditions impossibles, cycles sans issue, workflow sans état final ou inutilisé, types sans vue, vues inexploitables, contrôles jamais satisfaits ; simulateur interactif (moteur du noyau) | `studio-simulation.test.ts` (chaque règle positif/négatif) ; e2e parcours 2 (onglet Simulation) |
| UC-13 | Publication confirmée (irréversible, version affichée, erreurs bloquantes, alertes à confirmer), versions, pack `project-os/method-pack` v1, export, aperçu, import sans remplacement silencieux (import sous une autre clé proposé) | `studio.test.ts` (aller-retour entre espaces, conflit, brouillon, pack altéré, fichier changé après aperçu, persistance) ; `studio-pack-editing.test.ts` ; e2e packs (export, import, réimport identique, redémarrage) |

### Fichiers

- Créés : `src/core/studio/{index,condition-analysis,condition-builder,editing,pack,sandbox,simulation}.ts` ;
  `src/backend/modules/studio/packs.ts` ; `src/renderer/features/studio/{StudioPage,DraftEditor,MethodViewer,
  FieldsEditor,TypesEditor,WorkflowsEditor,ConditionsEditor,ViewsPhasesEditor,SimulationPanel,CreateDialogs,
  PackDialogs,labels,paths,focus}.ts(x)`, `studio.css` ; `tests/unit/studio-{simulation,pack-editing,paths}.test.ts` ;
  `tests/integration/studio.test.ts` ; `tests/e2e/studio.spec.ts`.
- Modifiés (fichiers attribués) : `src/core/contracts/api/studio.ts`, `src/backend/modules/studio/index.ts`,
  `src/renderer/features/studio/index.tsx`, cette fiche.
- Aucun contrat partagé, registre, `styles.css`, méthode fournie ni `docs/STATUS.md` modifié. Aucune dépendance ajoutée.

### Commandes exécutées et résultats

- `npm run verify` (après fusion de la dernière branche de coordination, commit b1b3361) : vert — types, frontières
  conformes, 19 fichiers / 165 tests Vitest, 10 parcours e2e Electron (dont les 2 du Studio) sous xvfb.
- `npm run licenses` : vert (aucune nouvelle dépendance).

### Limites

- Clés techniques (méthode, type, champ, état, vue) fixées à la création : pas de renommage de clé (le libellé reste
  modifiable) ; retirer puis recréer si besoin.
- Formules en lecture seule dans l'éditeur (conservées) ; conditions imbriquées au-delà d'un « et / ou » à plat
  affichées en lecture seule avec possibilité de les remplacer.
- Export et import par chemin de fichier : bouton « Parcourir… » (dialogue natif) non couvert par l'e2e (dialogue
  système), la saisie du chemin l'est.
- Simulation prudente : elle ne signale que les impossibilités certaines ; une condition non signalée peut échouer à
  l'exécution. Pas de détection des cycles « non souhaités » au sens métier (seulement sans issue).
- La migration d'un projet vers une nouvelle version (UC-14) est livrée par la coordination ; le Studio n'y ajoute
  pas d'écran (hors périmètre B).

### Questions ouvertes

- Voir « Demandes au coordinateur » (mise en page de formulaires, phases exécutables, dépréciation, éditeur de formules).
- Extension de fichier des packs : `.json` retenue (lisible, comparable) ; une extension dédiée (`.posmethod`) est
  possible si vous souhaitez l'association de fichiers sous Windows.
