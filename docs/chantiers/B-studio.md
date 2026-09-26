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

Toutes les demandes ci-dessous sont des **propositions** du chantier B, en attente de décision de la coordination.
Aucun contrat partagé n'a été modifié par B.

### D-B1 — Sections ordonnées de formulaire (UC-08) — *proposition, bloquante pour l'éditeur de sections*

- **Contexte.** Le format de méthode n'offre que l'ordre des champs pour composer un formulaire.
- **Proposition (additive, même `formatVersion`).**
  ```ts
  // method.ts — ObjectTypeSchema, et MethodDefinitionSchema pour la fiche projet
  form?: { sections: { key: string; label: string; description?: string; fields: string[]; collapsed?: boolean }[] }
  projectForm?: { sections: … }   // même forme, champs de projectFields
  ```
  Validation croisée : clés de section uniques, libellé obligatoire, champ connu, champ placé au plus une fois
  (logique prête : `checkFormLayout`, `src/core/studio/form-layout.ts`, testée).
- **Comportement.** Bloc absent ou vide → affichage actuel inchangé (une section implicite, ordre des champs). Un
  champ non placé n'est jamais masqué : il apparaît dans une section finale « Autres informations »
  (`resolveFormLayout`, testé). `collapsed` ne fait que replier la section à l'ouverture.
- **Visibilité ≠ sécurité.** Une section est de la présentation : un champ reste lu, validé, historisé, exporté,
  affiché dans les vues et dans l'API quelle que soit sa section. Le bloc ne porte volontairement **aucune**
  propriété `visible`, `readonly` ou de rôle ; les droits de lecture et de modification relèvent de UC-36. Si une
  visibilité conditionnelle est souhaitée plus tard, elle devra être documentée comme ergonomique uniquement.
- **Affichage dans les fiches.** `ItemEditor`, `NewProjectWizard` et `ProjectSheet` appartiennent à la
  coordination et `features/projects` ne peut pas importer `features/studio` : proposition de déplacer
  `resolveFormLayout` dans `src/core/domain/` (ou de l'importer depuis `src/core/studio/`) et de l'appeler dans ces
  trois écrans. B réalisera alors, dans ses fichiers, l'éditeur de sections du Studio (création, ordre, placement
  des champs au clavier, aperçu) et son affichage dans la consultation d'une version.
- **Compatibilité.** Additif ; les versions publiées sans bloc ne changent pas ; UC-14 : un changement de sections
  n'affecte aucune donnée (à classer « présentation » dans le plan de migration).

### D-B2 — Déprécier une version (UC-13) — *recommandation*

- `methods.deprecate({ key, version, reason? })` et `methods.reactivate({ key, version })` (additifs) : seuls le
  statut, la date, l'auteur et le motif changent, jamais la définition ni son empreinte ; événement d'historique.
- Une version dépréciée n'est plus proposée pour un **nouveau** projet ni comme cible de migration (UC-14) ;
  `projects.create` doit la refuser explicitement (aujourd'hui seul le brouillon est refusé) ; l'assistant de projet
  filtre déjà sur `published`.
- Les projets existants restent sur leur version et restent pleinement utilisables (pas de lecture seule imposée) ;
  une bannière peut inviter à examiner une migration.
- `methods.publish` devrait comparer la nouvelle version au maximum des versions publiées **et dépréciées** (sinon
  une version inférieure à une version dépréciée pourrait être publiée).
- Méthodes fournies : dépréciables dans un espace donné (préférence locale), jamais supprimées.
- Studio (B, après contrat) : action « Déprécier / Réactiver » dans le catalogue avec confirmation et motif.

### D-B3 — Condition portant sur un champ absent d'un type concerné — *recommandation*

- Constat : `validateMethodDefinition` accepte une condition de transition sur un champ présent dans un seul des
  types qui partagent le workflow ; pour les autres types, la transition est impossible (seule la simulation
  l'indique : `impossible_condition`).
- Recommandation : **refuser à la publication** (erreur de validation) sauf portée explicitement limitée, via un
  ajout additif `TransitionDef.typeKeys?: string[]` (la transition ne s'applique qu'à ces types ; le moteur de
  workflow l'ignore pour les autres, et la validation ne contrôle les champs que pour ces types).
- Compatibilité : les versions déjà publiées ne sont pas revalidées. Pour l'import d'un pack ancien, même règle
  qu'à la publication (le pack est refusé avec explication) ; les méthodes fournies actuelles sont conformes.
- Studio (B, après contrat) : case « Limiter cette transition aux types… » dans l'éditeur de transitions.

### D-B4 — Extension des packs — *recommandation*

Conserver `.json` pour l'instant (lisible, comparable, joignable à un courriel, sans association de fichiers à
gérer par l'installateur). Une extension dédiée pourra être ajoutée plus tard sans changer le format
(`format: project-os/method-pack` fait foi, pas l'extension).

### D-B5 — Phases exécutables (UC-09 / UC-20) — *demande, propriété de la coordination*

`PhaseDef` ne porte que clé, libellé et description. Besoin pour un pilotage réel : prérequis de sortie
(`exitConditions?: Condition[]` évalués sur le projet et ses éléments), types d'éléments attendus par phase
(livrables, jalons), phase courante du projet et historique des passages. B éditera ces propriétés dans le Studio
dès qu'elles existeront (le constructeur de conditions est réutilisable).

### D-B6 — Kanban (propriété de la coordination) — *demande*

Glisser une carte vers une colonne hors de la zone visible (défilement horizontal) n'aboutit pas dans les tests
e2e ; demande : défilement automatique pendant le glisser, et déplacement au clavier depuis la carte.

### Points réglés

- Édition des formules (ancienne demande 4) : réalisée par B (éditeur guidé, voir journal).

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
- 2026-09-26 — Reprise B (demande utilisateur) : fusion de `origin/claude/cool-curie-c6snmd` (bb42ffb, chantier B
  intégré par la coordination, vague 4 pré-câblée), sans conflit.
- 2026-09-26 — B : éditeur guidé des formules (UC-11) : `src/core/studio/expression-editing.ts` (catalogue des
  opérations exécutables, squelettes, inférence de type, diagnostics, aperçu par `applyFormulas`),
  `ExpressionEditor.tsx`, case « Champ calculé » dans les fiches de champ, règle de simulation `formula_problem`.
  Vérifié : `tests/unit/studio-expressions.test.ts` (13 tests) et e2e `studio.spec.ts` « formules (UC-11) ».
- 2026-09-26 — B : UC-08 préparé sans contrat : `src/core/studio/form-layout.ts` (forme proposée, résolution avec
  comportement actuel si absent, contrôles, aides d'édition) + `tests/unit/studio-form-layout.test.ts`. Demandes
  D-B1 à D-B6 rédigées (propositions).
- 2026-09-26 — B : `npm ci` puis `npm run verify` vert (21 fichiers, 184 tests unitaires/intégration, 11 parcours
  e2e dont les 3 du Studio) ; `npm run licenses` vert.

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
- Reprise : `src/core/studio/{expression-editing,form-layout}.ts`, `src/renderer/features/studio/ExpressionEditor.tsx`,
  `tests/unit/studio-{expressions,form-layout}.test.ts` créés ; `simulation.ts`, `editing.ts`, `index.ts`,
  `FieldsEditor.tsx`, `SimulationPanel.tsx`, `studio.css`, `tests/e2e/studio.spec.ts` modifiés.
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

- Voir « Demandes au coordinateur » (D-B1 à D-B6) et le compte rendu de reprise ci-dessous.
- Extension de fichier des packs : `.json` retenue (lisible, comparable) ; une extension dédiée (`.posmethod`) est
  possible si vous souhaitez l'association de fichiers sous Windows.

## Compte rendu de reprise (2026-09-26) — UC-11 dans le Studio, préparation de UC-08

Statut : **intégré sur la branche `claude/chantier-b-studio`** (dernière coordination bb42ffb fusionnée, tests verts).
Pas encore intégré dans la branche de coordination.

### Parcours réellement vérifiés (e2e Electron, `tests/e2e/studio.spec.ts`)

- « formules (UC-11) » : copie de « Méthode simple » 1.3.0 → trois champs nombre sur Action → « Coût (€) » passé en
  champ calculé → opération « Multiplication » de « Charge (j) » et « Taux journalier » choisis dans des listes →
  erreur immédiate et compréhensible si l'on choisit « Titre » (« L’opérande 2 de « Multiplication » doit être un
  nombre : « Titre » est un texte. ») puis correction → aperçu : résultat vide expliqué, puis 2,5 × 450 = 1125 →
  colonne « Coût (€) » ajoutée à la vue Actions → publication (simulation sans alerte) → projet → action créée,
  coût 1125 calculé à l'enregistrement → **fermeture et réouverture de l'application** → 1125 toujours affiché
  (liste et fiche, champ en lecture seule) → charge portée à 3 → 1350 recalculé.
- Parcours 2 et parcours packs toujours verts.

### Fonctionnalités livrées

- Éditeur guidé des formules : toutes les opérations du contrat actuel (valeur fixe, champ, addition, soustraction,
  multiplication, division, minimum, maximum, arrondi, jours entre deux dates, date décalée, texte assemblé, première
  valeur renseignée, si/alors/sinon avec le constructeur de conditions, correspondance d'options). Aucun texte de
  formule saisi, aucune exécution de code : l'arbre produit directement l'expression déclarative du contrat.
- Diagnostics immédiats situés (type d'opérande, auto-référence, champ inconnu, division par zéro, résultat
  incompatible avec le type du champ, option inexistante, correspondance incomplète) ; la validation du noyau reste
  l'autorité à la publication ; les erreurs de formule remontent aussi en alerte de simulation (`formula_problem`).
- Aperçu sur valeurs d'exemple par `applyFormulas` (même moteur qu'à l'enregistrement), y compris à travers un
  champ calculé intermédiaire, avec explication d'un résultat vide.
- UC-08 préparé : logique pure des sections (`form-layout.ts`) testée, proposition D-B1.

### Encore partiel

- UC-08 : pas d'éditeur ni d'affichage de sections tant que le bloc n'existe pas dans le contrat (D-B1) ; l'affichage
  dans les fiches d'éléments et de projet relève des écrans de la coordination.
- Formules : l'aperçu ne couvre pas les conditions sur le statut (le statut n'est pas fourni au calcul par le noyau,
  ce que l'éditeur signale) ; pas de copier-coller de sous-expressions ; les champs calculés de la fiche projet sont
  éditables comme les autres mais le parcours e2e ne porte que sur un type d'élément.
- Dépréciation, portée des transitions, phases exécutables, Kanban : propositions D-B2 à D-B6, non réalisées.

### Questions ouvertes

- D-B1 : forme et emplacement du bloc de sections, et emplacement de `resolveFormLayout` (core/domain ou core/studio).
- D-B2 : faut-il rendre la dépréciation réversible (recommandé) et l'autoriser pour les méthodes fournies ?
- D-B3 : accord sur `TransitionDef.typeKeys` et sur le refus à l'import des packs non conformes.

## Intégration de la reprise (coordination, 2026-09-26)

- Fusion de `447cba7` (éditeur guidé des formules, préparation des formulaires) dans `claude/cool-curie-c6snmd`,
  vérifiée sur l'assemblage (`npm run verify` : 297 tests, 23 parcours e2e ; `npm run licenses` : OK).
- `src/core/studio/form-layout.ts` : la forme proposée étant devenue le contrat (`ObjectTypeDef.form`), le rendu
  (`formSections`) et la validation sont ceux du noyau ; le fichier ne garde que les aides d'édition
  (`moveFieldToSection`, `forgetField`) typées sur le contrat. Une seule implémentation.
- **Chantier B clos** : l'éditeur de sections, les blocs de modules, l'impact documentaire avant publication et les
  écarts éventuels des formules relèvent du chantier G (`G-studio-2.md`), qui reprend la propriété des fichiers du
  Studio.

