# COORD-FUITES-D268 — Quatre fuites corrigées par la coordination, sans changer aucun rôle ni aucun droit (vague D-268)

- **Branche** : `claude/coord-fuites-d268`
- **UC** : UC-08 (visibilité selon les droits : onglets d'un projet, messages de refus sur un projet et sur un élément), UC-18 (onglet « Charge » d'un projet) ;
  aucun UC clos. *(Orchestrateur, moment A, D-268.)*
- **État** : prévu — fiche écrite le 2026-11-23 par la coordination (moment A de la vague D-268, procédure CTRL-5). Rien n'est
  construit. *(Orchestrateur, moment A, D-268.)*
- **Niveau du modèle** : **niveau 3**. Raison : quatre corrections du contrôle d'accès (`src/backend/modules/access/service.ts`) et
  d'une lecture de données personnelles (noms et parts d'affectation). *(Orchestrateur, moment A, D-268.)*
- **Titulaire** : la coordination (COORD). Zones touchées : `access/service.ts` (zone UC08/SEC, sans session active), module
  `finance` (chantier E clos, repris par la coordination). *(Orchestrateur, moment A, D-268.)*

## Règle appliquée (D-267, mot pour mot)

- Décision du propriétaire (2026-11-22), à « Comment voulez-vous faire ? » : « Corriger les fuites maintenant (Recommandé) » ;
  confirmée le 2026-11-23 : « Corriger tout maintenant ». *(Orchestrateur, moment A, D-268.)*
- Règle de la coordination qui en découle (ligne D-267 de `docs/DECISIONS.md`) : une fuite se corrige au fil de l'eau, avec le
  choix prudent (ne rien révéler), sans question au propriétaire et sans changer aucun rôle ni aucun droit. Le sujet « équipe et
  droits » (rôles, grille, règles d'équipe) reste à la fin (D-259). *(Orchestrateur, moment A, D-268.)*
- Les quatre fuites ne changent **aucune** décision d'accès : seul ce que la réponse **montre** change. En mode individuel, rien ne
  change (`filterResult` sort avant, `access/service.ts` l. 1224). *(Orchestrateur, moment A, D-268.)*

## Mission

Quatre fuites, chacune livrable seule, dans cet ordre : 1, 2, 4, 3 (toutes passent sur `access/service.ts` : un commit par fuite ;
la fuite 4 suit la fuite 2, dont elle reprend la zone). La fuite 4 est ajoutée le 2026-11-23 sur consigne de la coordination.
*(Orchestrateur, moment A, D-268.)*

### Fuite 1 — onglets d'un module non lu (D-267, réponse 3)

- **Décision citée (D-267, réponse 3, mot pour mot)**, à « Un compte qui ne lit pas les documents d'un projet voit quand même
  l'onglet « Documents » apparaître dès que le projet en contient (…). Faut-il le cacher ? » : « Oui, ne rien révéler
  (Recommandé) ». Lecture d'ORCH (3) : l'onglet d'un module n'apparaît, et `moduleData` n'est vrai, que si le compte lit la liste
  de ce module, sans refus inscrit. *(Orchestrateur, moment A, D-268.)*
- **Constat (vérifié sur `2e4d14ff`)** : `ProjectService.detail()` (`src/backend/modules/core/projects.ts` l. 168-171) remplit
  `moduleData` l. 170 en appelant chaque `hasProjectData`, sans tenir compte du compte. Sondes (lignes vérifiées) :
  `documents/index.ts` l. 390, `recordings/index.ts` l. 118, `connectors/index.ts` l. 26, `analyses/index.ts` l. 38,
  `stakeholders/index.ts` l. 18, `providers/index.ts` l. 68, `access/index.ts` l. 156 (toutes sous `src/backend/modules/`).
  *(Orchestrateur, moment A, D-268.)*
- **Constat (vérifié)** : `projects.get` passe dans `filterResult` par `METHOD_COUNT_VIEWS` (`access/service.ts` l. 249-268, entrée
  l. 260) et ressort l. 1228 par `withReadableProjectCounts` (l. 2350) : seul le nombre de projets des méthodes est recompté ;
  `moduleData` sort tel quel. *(Orchestrateur, moment A, D-268.)*
- **Correction (dans `access/service.ts` seulement)** : pour `projects.get`, après `withReadableProjectCounts`, `moduleData[m]` ne
  reste vrai que si le compte lit la liste de ce module, décidé à blanc par `decideFor(méthode, { projectId }, account)` (aucune
  trace de refus). Table module → méthode de lecture (proposition d'ORCH, vérifiée au catalogue `src/core/access/catalog.ts`) :
  *(Orchestrateur, moment A, D-268.)*

  | Module | Méthode de lecture | Catalogue |
  |---|---|---|
  | `documents` | `documents.list` | l. 412 |
  | `recordings` | `recordings.list` | l. 798 |
  | `connectors` | `connectors.list` | l. 646 |
  | `analyses` | `analysis.list` (préfixe `analysis`, pas `analyses`) | l. 986 |
  | `stakeholders` | `links.list` (le module n'a pas d'API : la matrice RACI est faite de liens du noyau) | l. 271 |
  | `providers` | `providers.runs` | l. 713 |
  | `access` | `access.projectShares` (lue par l'onglet « Partage », `SharingTab.tsx` l. 25 et 43) | l. 1199 |

  Un module absent de la table : `moduleData` faux (choix prudent ; un module futur s'y inscrit). *(Orchestrateur, moment A, D-268.)*
- **À l'écran** : rien n'est modifié. L'onglet n'apparaît plus quand il ne tient qu'à `moduleData` (`features/*/index.tsx`,
  `isAvailable`). Il reste montré quand la **méthode** propose le module (par exemple un type portant le trait `document`) : la
  méthode est lisible par le compte, ce n'est pas une fuite. `recordings` n'a pas d'onglet de projet : seul le booléen de la
  réponse change. La carte « Documents à examiner » du tableau de bord suit (`projectDefaultDashboard`, `src/core/domain/dashboard.ts`
  l. 84). *(Orchestrateur, moment A, D-268.)*
- Ni `src/backend/modules/core/**`, ni les modules sondés ne sont modifiés. *(Orchestrateur, moment A, D-268.)*

### Fuite 2 — message de refus qui révèle l'existence d'un projet (relecture de niveau 3 de BAO-8, m1)

- **Constat (vérifié sur `2e4d14ff`)** : un refus sur un projet **existant mais absent de la liste du compte** dit « … sur le projet
  « (projet non visible) » — … » (`shownName`, `access/service.ts` l. 1033 ; `MASKED_PROJECT` l. 187) ; sur un **identifiant
  inexistant**, la cible devient `{ projectId: null, unresolved }` (`src/core/access/targets.ts` l. 143 et 176) et le texte dit
  « … sur l'espace (élément introuvable : seule une permission sur tout l'espace s'applique) » (`targetText`,
  `src/core/access/decision.ts` l. 224-230). Écart vu sur `finance.exportBudget` et `finance.budget` ; il vaut pour toute règle de
  cible `project`, `optionalProject` ou `newItem`. *(Orchestrateur, moment A, D-268.)*
- **Correction (dans `access/service.ts` seulement, refus des l. 1028-1140)** : les deux cas deviennent **indiscernables**, avec le
  texte qui existe déjà pour le projet non visible (les aperçus des conséquences, l. 171, 3211 et 3213, restent vrais). Quand la
  cible est un projet absent de la liste du compte, ou un identifiant de projet introuvable venu d'une de ces trois règles, le
  message du refus est celui que `decide` rend pour une **cible de projet fantôme** (aucune permission de projet ne la couvre ;
  nom « (projet non visible) ») ; la décision elle-même reste la décision réelle. Détails de l'erreur identiques : `projectId: null`,
  pas d'`objectId`, mêmes clés. Même règle pour le refus « LIRE » d'une écriture (l. 1041-1056) si l'essai montre un écart.
  `decision.ts` et `targets.ts` ne sont pas modifiés. La trace du refus garde la cible réelle (inchangée). *(Orchestrateur, moment A, D-268.)*
- **Gardé** : un compte qui liste le projet garde le message actuel, nom réel compris. *(Orchestrateur, moment A, D-268.)*
- Le cas d'un **élément** (et non d'un projet) est la **fuite 4** ci-dessous. Pour une cible d'élément, la règle de la fuite 4
  prime sur celle-ci. *(Orchestrateur, moment A, D-268.)*
- Annonce P-6 faite à la fiche SEC (`docs/chantiers/SEC-fuites-modules.md`) par la coordination au moment A. *(Orchestrateur, moment A, D-268.)*

### Fuite 4 — message de refus qui révèle l'existence d'un élément (écart relevé au moment A de D-268)

- **Consigne de la coordination (2026-11-23)** : règle de D-267 « Corriger tout maintenant » ; même traitement que la fuite 2. *(Orchestrateur, moment A, D-268.)*
- **Constat (vérifié sur `2e4d14ff`)**. Cible d'élément (règles `item`, `entity`, `moduleEntity`, `proposal`) : un élément existant
  donne `{ projectId, typeKey, objectId, subject }` (`src/core/access/targets.ts` l. 153) ; un identifiant inexistant donne
  `{ projectId: null, objectId: id, unresolved: id }` (l. 159). Le texte n'est pas bâti par `targets.ts` (qui ne rend que la
  cible) mais par `targetText` (`src/core/access/decision.ts` l. 224-230) et par le refus « LIRE » (`readRequiredMessage`,
  `access/service.ts` l. 183-184). Trois signes distinguent aujourd'hui un élément existant non lu d'un identifiant inexistant :
  *(Orchestrateur, moment A, D-268.)*
  1. **lecture** : « … sur le projet « Alpha » (type « risque ») — … » (ou « (projet non visible) » si le projet n'est pas listé)
     contre « … sur l'espace (élément introuvable : seule une permission sur tout l'espace s'applique) — … » ;
  2. **écriture** : refus « LIRE » (« Modification refusée : le compte … ne peut pas lire cet élément … », détail `readRequired: true`,
     l. 1041-1056) contre refus ordinaire de la décision ;
  3. **détails** : pour l'identifiant inexistant, `objectId` est rendu (`shown` vrai quand `projectId` est `null`, l. 1132-1139) ;
     pour l'élément d'un projet listé, `projectId` réel. *(Orchestrateur, moment A, D-268.)*
- **Correction (dans `access/service.ts` seulement, refus des l. 1028-1140)**. Un élément « non lu » = un élément résolu par
  `elementOf` (l. 837) que `readsElement` (l. 865) refuse au compte ; un identifiant inexistant = cible `unresolved` venue d'une
  règle d'élément. Dans ces deux cas seulement : *(Orchestrateur, moment A, D-268.)*
  - **lecture refusée** : un seul texte neutre, le même pour les deux : « Opération refusée : « <libellé> » (<méthode>) — élément
    introuvable, ou que le compte « <nom> » ne lit pas. Demandez la lecture à une personne qui gère les droits de l'espace. » ;
  - **écriture refusée** : l'identifiant inexistant reçoit le refus « LIRE » actuel, mot pour mot, avec `readRequired: true` (le texte
    existant de l'élément non lu ne change pas : les essais `acces-lire-pour-modifier` et voisins restent vrais) ;
  - **détails** identiques dans les deux cas : `capability`, `label`, `account`, `projectId: null`, ni `objectId`, ni `typeKey`.
  La **décision réelle ne change pas** (invité, copie partielle, règles comprises) : seuls le message et les détails d'un refus
  changent. La trace du refus garde la cible réelle. *(Orchestrateur, moment A, D-268.)*
- **Gardé** : un élément que le compte lit garde le message actuel (projet et type nommés), par exemple un refus de `comments.add`
  sur un élément lu. *(Orchestrateur, moment A, D-268.)*
- **`targets.ts` et `decision.ts` : non modifiés.** La correction se fait entièrement dans `access/service.ts`, qui connaît la cible,
  l'élément (`elementOf`) et la lecture (`readsElement`) au moment du refus. Aucun passage n'est accordé sur `src/core/access/**`.
  Si la session prouve (essai rouge à l'appui) que c'est impossible sans eux : demande au coordinateur, rien n'y est touché.
  *(Orchestrateur, moment A, D-268.)*
- **Entités qui ne sont pas des éléments** (réunion, document, connexion : `projectOfEntity`, `targets.ts` l. 156-157) : hors de
  cette fuite si `elementOf` ne les résout pas ; la session en essaie une (essai d'observation) et l'écrit dans « Demandes au
  coordinateur ». *(Orchestrateur, moment A, D-268.)*
- **Aperçus des conséquences** (`access/service.ts` l. 171, 3211 et 3213) : ils disent que les refus d'un projet non listé disent
  « (projet non visible) ». Toujours vrai pour une cible de projet ; pour un élément, ajouter « (ou, pour un élément qu'il ne lit
  pas, un message neutre) » dans ces trois phrases seulement. *(Orchestrateur, moment A, D-268.)*

### Fuite 3 — onglet « Charge » d'un projet (relecture de niveau 3 de BAO-5 relance 1, m1)

- **Constat (vérifié sur `2e4d14ff`)** : un rôle réglé capacité par capacité qui a `finance.workload` sans `resources.project` voit
  les affectations (noms et parts) dans l'onglet « Charge ». Cause : `FinanceService.workload()`
  (`src/backend/modules/finance/service.ts` l. 63) lit `forProject(projectId)`, sans décision. *(Orchestrateur, moment A, D-268.)*
- **Écart trouvé en plus (vérifié)** : le recalcul en lecture partielle de `finance.workload` (`workloadOfReadItems`,
  `access/service.ts` l. 1925) lit lui aussi `forProject(projectId)` sans décision. Corriger seulement `finance/service.ts`
  laisserait la fuite pour un compte qui lit une partie du projet. *(Orchestrateur, moment A, D-268.)*
- **Correction (même règle que BAO-5 relance 1, D-267 question 6)** : `finance/service.ts` l. 63 emploie
  `forProjectIfReadable(projectId)` (`src/core/resources/index.ts` l. 63) au lieu de `forProject`. `access/service.ts` l. 1925 :
  affectations seulement si `decideFor('resources.project', { projectId }, account).allowed`, sinon aucune, comme
  `sharedWorkloadOfReadItems` l. 1983. Sans le droit, la charge se répartit sans affectations (champ « personne » de l'élément) ;
  ni nom ni part d'affectation n'apparaît. Restes à faire inchangés. *(Orchestrateur, moment A, D-268.)*
- **Titulaire de `finance/service.ts`** : COORD (module `finance` du chantier E, clos ; `UC18.charge-projet`, voir CH-143 ; fiche
  BAO-5 l. 127 « module finance repris par la coordination »). Aucun passage en cours sur `workload()` : BAO-4 et BAO-5 étape 2 sont
  intégrés à `2e4d14ff`. Passage borné accordé : CH-163. *(Orchestrateur, moment A, D-268.)*

## Résultats attendus

- En équipe, un compte qui ne lit pas la liste d'un module ne reçoit pas `moduleData[module] = true` et ne voit pas l'onglet qui
  n'en dépend que ; aucun refus inscrit à l'ouverture du projet. *(Orchestrateur, moment A, D-268.)*
- Un refus sur un projet non visible et sur un identifiant inexistant rend le même code, le même message et les mêmes détails.
  *(Orchestrateur, moment A, D-268.)*
- De même pour un élément existant que le compte ne lit pas et un identifiant d'élément inexistant. *(Orchestrateur, moment A, D-268.)*
- Sans `resources.project`, la réponse de `finance.workload` ne contient aucun nom ni aucune part venus des affectations, que le
  compte lise tout le projet ou une partie. *(Orchestrateur, moment A, D-268.)*

## Fichiers attribués (seuls modifiables)

- `docs/chantiers/COORD-FUITES-D268.md`
- `tests/integration/coord-d268-*.test.ts`
- `tests/e2e/coord-d268-*.spec.ts`

## Passages bornés

- `src/backend/modules/access/service.ts` (zone UC08/SEC, sans session active) : fuite 1, le cas `projects.get` de `filterResult`
  (l. 1228) et une aide privée nouvelle avec sa table ; rien d'autre (CH-161). *(Orchestrateur, moment A, D-268.)*
- `src/backend/modules/access/service.ts` : fuite 2, le message et les détails du refus (l. 1028-1140) seulement (CH-162).
  *(Orchestrateur, moment A, D-268.)*
- `src/backend/modules/access/service.ts` : fuite 4, le message et les détails du refus d'une cible d'élément (l. 1028-1140) et les
  trois phrases des aperçus (l. 171, 3211, 3213) seulement ; attentes du message dans les essais existants qui citent un refus sur
  un élément (liste écrite au journal **avant** de les modifier ; aucun autre changement d'essai) (CH-166).
  *(Orchestrateur, moment A, D-268.)*
- `src/backend/modules/finance/service.ts` (COORD) : l. 63 seulement ; `src/backend/modules/access/service.ts` : l. 1924-1925
  (`workloadOfReadItems`) seulement (CH-163). *(Orchestrateur, moment A, D-268.)*
- Essais d'autres chantiers : si un essai existant change d'attente, ligne citée au journal et demande d'abord ; aucun n'est attendu
  (aucun essai ne cite « élément introuvable : seule » pour un projet, vérifié par `git grep`). *(Orchestrateur, moment A, D-268.)*
- Rien d'autre : ni `src/core/access/**`, ni `src/backend/modules/core/**`, ni les modules sondés, ni `src/renderer/**`.

## Essais attendus (rouges d'abord, puis verts)

1. **Fuite 1** — `tests/integration/coord-d268-onglets.test.ts`, en équipe, **un cas par module** (sept) : projet qui a des données
   du module ; compte qui lit le projet sans la méthode de lecture du module : `moduleData[m]` faux ; compte qui la lit : vrai ;
   aucun `access.denied` inscrit ; mode individuel inchangé. e2e `tests/e2e/coord-d268-onglets.spec.ts` (l'écran change) : onglet
   « Documents » absent pour le premier compte, présent pour le second, sur une méthode qui ne propose pas de document ; onglets
   lus seulement par `ongletProjet` / `ongletsProjet`. Rejeu : e2e `documents`, `bao-16-tableau-de-bord`, `cockpit`.
   *(Orchestrateur, moment A, D-268.)*
2. **Fuite 2** — `tests/integration/coord-d268-refus-projet.test.ts` : pour `finance.budget`, `finance.exportBudget` et une écriture
   de cible projet (par exemple `finance.setCapacity`), l'erreur sur un projet non visible et sur un identifiant inexistant est
   égale (code, message, détails) ; cas d'un rôle à règle sur le projet non visible ; compte qui liste le projet : message actuel,
   nom réel. Rejeu : `access*.test.ts`, `acces-*.test.ts`, `sec2f-nom-projet-liste`, e2e `access-consequences`. *(Orchestrateur, moment A, D-268.)*
3. **Fuite 4** — `tests/integration/coord-d268-refus-element.test.ts`, en équipe : pour une lecture (`items.get` et une méthode de
   module de cible d'élément) et une écriture (`items.update`), l'erreur sur un élément existant non lu (projet listé, et projet non
   listé) et sur un identifiant inexistant est égale (code, message, détails) ; élément lu : message actuel. Rouge d'abord (les trois
   signes du constat). Rejeu : `acces-lire-pour-modifier`, `access-review-m2r1`, `access-review-r3`, `sec2f-nom-projet-liste`,
   `meetings-guests`, e2e `access-consequences`, `access-consequences-reach`. *(Orchestrateur, moment A, D-268.)*
4. **Fuite 3** — `tests/integration/coord-d268-charge.test.ts` : rôle réglé capacité par capacité avec `finance.workload` sans
   `resources.project` ; projet avec deux personnes affectées à un élément : aucun nom ni part d'affectation, lecteur complet et
   lecteur partiel ; avec `resources.project` : les affectations ; aucun `access.denied`. Rejeu : `bao5-*`, `bao4-*`,
   `acces-fuites-charge-colonnes`. Pas d'e2e : l'écran ne change pas, seules les données. *(Orchestrateur, moment A, D-268.)*

**Mutations (au moins deux par fuite, une à la fois, remises)** *(Orchestrateur, moment A, D-268.)*

- Fuite 1 : (1) une ligne de la table retirée ou toujours vraie ; (2) décision par `check` au lieu de `decideFor` (un refus
  s'inscrit) ; (3) `moduleData` laissé tel quel pour `access`.
- Fuite 2 : (1) texte « élément introuvable » remis pour un projet ; (2) message réel gardé pour un projet non visible couvert par
  une règle ; (3) message masqué aussi pour un projet listé.
- Fuite 4 : (1) texte « élément introuvable » remis pour l'identifiant inexistant (lecture) ; (2) `objectId` rendu dans les détails
  de l'identifiant inexistant ; (3) texte neutre appliqué aussi à un élément lu ; (4) écriture sur un identifiant inexistant sans
  `readRequired`.
- Fuite 3 : (1) `forProject` remis dans `finance/service.ts` ; (2) `forProject` remis dans `workloadOfReadItems` (le cas du lecteur
  partiel doit rougir seul) ; (3) décision inversée.

## Règles de la session

**Règles de la session (D-268)** *(Orchestrateur, moment A, D-268.)*

- Aucune dépendance nouvelle.
- Le produit ne lit jamais une variable d'environnement d'essai.
- Ni tolérance ni retentative dans les essais.
- Onglets d'un projet dans les e2e : seulement par `ongletProjet` / `ongletsProjet` (`docs/DEVELOPMENT.md`).
- Un seul titulaire par contrat.
- Pas de seconde implémentation d'une aide partagée (CH-12).
- `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md` et le registre jamais touchés.
- Pas de `git stash`.
- Un seul vitest à la fois.
- e2e seulement par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`, après `node scripts/build.mjs`.

- Aucun rôle, aucun préréglage, aucune entrée du catalogue des capacités n'est changé. *(Orchestrateur, moment A, D-268.)*
- Ne modifie que les fichiers attribués et les passages bornés ci-dessus ; toute autre ligne : demande dans « Demandes au
  coordinateur ».
- Commandes de fin : `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`, essais touchés, `node
  scripts/build.mjs` puis les e2e cités.
- Restitution (CLAUDE.md) : UC, fichiers, commandes et résultats, limites, décisions ouvertes. Jamais « terminé » sans preuve sur
  le produit assemblé.

## Chevauchements

- BAO-8 étape 3 (même vague) ne touche pas `access/service.ts` ni `finance/service.ts` : son passage est sur le gestionnaire
  `'finance.budget'` de `src/backend/modules/finance/index.ts` (CH-164). Aucun ordre imposé. *(Orchestrateur, moment A, D-268.)*
- UC08 (sans activité depuis le 2026-10-25) et SEC (actif, sans session) : aucune tranche en cours sur `access/service.ts` ;
  annonce P-6 à la fiche SEC. *(Orchestrateur, moment A, D-268.)*

## Demandes au coordinateur

(aucune)

## Questions au propriétaire

(aucune : règle des fuites de D-267 ; choix prudent « ne rien révéler ».)

## Journal

- 2026-11-23 — fiche écrite par la coordination au moment A de la vague D-268 (procédure CTRL-5) ; chantier inscrit au registre
  (état `prévu`, CH-161 à CH-163) ; annonce P-6 faite dans la fiche SEC. Rien n'est construit. *(Orchestrateur, moment A, D-268.)*
- 2026-11-23 — fuite 4 ajoutée sur consigne de la coordination (écart relevé au moment A : refus sur un élément) ; CH-166 ;
  annonce P-6 complétée dans la fiche SEC. Rien n'est construit. *(Orchestrateur, moment A, D-268.)*
