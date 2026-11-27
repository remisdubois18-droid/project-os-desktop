# COORD-FUITES-D268 — Quatre fuites (et une cinquième à confirmer) corrigées par la coordination, sans changer aucun rôle ni aucun droit (vague D-268)

- **Branche** : `claude/coord-fuites-d268`
- **UC** : UC-08 (visibilité selon les droits : onglets d'un projet, refus et aperçu des permissions sur un projet ou une cible
  d'élément, historique du projet), UC-18 (onglet « Charge » d'un projet) ; aucun UC clos. *(Orchestrateur, moment A, D-268.)*
- **État** : prévu — fiche écrite le 2026-11-23 par la coordination (moment A de la vague D-268, procédure CTRL-5) ; corrigée le
  même jour après la relecture indépendante de niveau 3 (« non conforme », bloquants B1 à B5, mineurs m1 à m6), puis après la
  contre-relecture (« conforme avec réserves », R1 à R5). Rien n'est construit. *(Orchestrateur, moment A, D-268.)*
  **Depuis (2026-11-23)** : les cinq fuites sont construites et poussées sur `claude/coord-fuites-d268`, un commit par fuite ;
  **rien n'est intégré** à `claude/scr-integration` (voir la restitution en fin de journal). *(Session COORD-FUITES-D268.)*
  **Relance 1 (2026-11-23)** : les points B1, D4 (a), D4 (b), Q1, m1 à m3 et m5 à m10 de la relecture de niveau 3 sont traités et
  poussés sur la même branche (voir « Relance 1 » et la fin du journal) ; **rien n'est intégré**. *(Session COORD-FUITES-D268, relance 1.)*
  **Relance 2 (2026-11-23)** : les points D12 (budget d'un lecteur partiel), D14 (sortie d'erreur), D7 (fichier source), D5 (fichier
  commun du port) et D8 (limite L4) sont traités et poussés sur la même branche, un commit par point ; la branche
  `claude/bao-8-budget-complet` (`7202bcd`) y a été fusionnée pour D12 ; **rien n'est intégré** à `claude/scr-integration`.
  *(Session COORD-FUITES-D268, relance 2.)*
  **Relance 3 (2026-11-23)** : les points B1, B2 (essai seul, rien à corriger), D9, m1, m3, m4, m5, m6, « Migration » et D11 (a)
  sont traités et poussés sur la même branche (voir « Relance 3 » et la fin du journal) ; **rien n'est intégré** à
  `claude/scr-integration`. *(Session COORD-FUITES-D268, relance 3.)*
  **Relance 4 (2026-11-23)** : voir « Relance 4 » et le journal. **Relance 5 (2026-11-23)** : les points Bq1, Bq2, m1, m4 et m5 de la
  relecture de la relance 4, le retrait de D16 (b) et les restes m2, m3, m4 de la relecture de la relance 3 sont traités et poussés
  sur la même branche (voir « Relance 5 » et la fin du journal) ; **rien n'est intégré** à `claude/scr-integration`.
  *(Session COORD-FUITES-D268, relance 5.)*
- **Niveau du modèle** : **niveau 3**. Raison : corrections du contrôle d'accès (`src/backend/modules/access/service.ts`) et d'une
  lecture de données personnelles (noms et parts d'affectation). *(Orchestrateur, moment A, D-268.)*
- **Titulaire** : la coordination (COORD). Zones touchées : `access/service.ts` (zone UC08/SEC, sans session active), module
  `finance` (chantier E clos, repris par la coordination). *(Orchestrateur, moment A, D-268.)*

Sauf mention contraire, les lignes citées sont celles de `src/backend/modules/access/service.ts` sur `2e4d14ff`.

## Règle appliquée (D-267, mot pour mot)

- Décision du propriétaire (2026-11-22), à « Comment voulez-vous faire ? » : « Corriger les fuites maintenant (Recommandé) » ;
  confirmée le 2026-11-23 : « Corriger tout maintenant ». *(Orchestrateur, moment A, D-268.)*
- Règle de la coordination qui en découle (ligne D-267 de `docs/DECISIONS.md`) : une fuite se corrige au fil de l'eau, avec le
  choix prudent (ne rien révéler), sans question au propriétaire et sans changer aucun rôle ni aucun droit. Le sujet « équipe et
  droits » (rôles, grille, règles d'équipe) reste à la fin (D-259). *(Orchestrateur, moment A, D-268.)*
- Les fuites ne changent **aucun** droit ni aucun rôle. Seul ce que la réponse **montre** change, plus un cas d'ordre : la fuite 4
  rend le refus « LIRE » **avant** la décision pour une écriture sur une cible introuvable (B3), là où il n'y a rien à écrire.
  En mode individuel, rien ne change (`filterResult` sort l. 1224 ; `effective()` et les refus ne décident rien sans équipe).
  *(Orchestrateur, moment A, D-268.)*

## Mission

Fuites livrables chacune seule, un commit par fuite, dans cet ordre : 1, 2, 4, 3, puis 5 si l'essai d'observation la confirme.
Toutes passent sur `access/service.ts`. La fuite 4 a été ajoutée sur consigne de la coordination ; la fuite 5 vient du mineur m4
de la relecture. *(Orchestrateur, moment A, D-268.)*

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
- **Constat (vérifié)** : `projects.get` passe dans `filterResult` par `METHOD_COUNT_VIEWS` (l. 249-268, entrée l. 260) et ressort
  l. 1228 par `withReadableProjectCounts` (l. 2350) : seul le nombre de projets des méthodes est recompté ; `moduleData` sort tel
  quel. *(Orchestrateur, moment A, D-268.)*
- **Correction (dans `access/service.ts` seulement)** : pour `projects.get`, après `withReadableProjectCounts`, `moduleData[m]` ne
  reste vrai que si le compte lit la liste de ce module, décidé à blanc par `decideFor(méthode, { projectId }, account)` (aucune
  trace de refus). Table module → méthode de lecture (choix d'ORCH, vérifié au catalogue `src/core/access/catalog.ts`) :
  *(Orchestrateur, moment A, D-268.)*

  | Module | Méthode de lecture | Catalogue |
  |---|---|---|
  | `documents` | `documents.list` | l. 412 |
  | `recordings` | `recordings.list` | l. 798 |
  | `connectors` | `connectors.list` | l. 646 |
  | `analyses` | `analysis.list` (préfixe `analysis`, pas `analyses`) | l. 986 |
  | `stakeholders` | `links.list` (le module n'a pas d'API : la matrice RACI est faite de liens du noyau) | l. 271 |
  | `providers` | `providers.runs` | l. 713 |

- **Exception écrite : `access`** (relecture, B4). La sonde `access` vaut « mode équipe » (`access/index.ts` l. 156), que tout
  compte de l'équipe connaît : **laissée telle quelle, elle ne dit que le mode équipe**. L'onglet « Partage » en dépend
  (`src/renderer/features/access/index.tsx` l. 20) et dit, comme voulu, à un compte sans droit : « La liste des accès de ce projet
  est gérée par son propriétaire » (`SharingTab.tsx` l. 27-34) ; essayé par `tests/e2e/partage-projet.spec.ts` l. 89-90 et
  165-166. Le cacher serait une régression. *(Orchestrateur, moment A, D-268.)*
- Un module absent de la table, hors `access` : `moduleData` faux (choix prudent d'ORCH ; un module futur s'y inscrit).
  *(Orchestrateur, moment A, D-268.)*
- **À l'écran** : rien n'est modifié. L'onglet n'apparaît plus quand il ne tient qu'à `moduleData` (`features/*/index.tsx`,
  `isAvailable`). Il reste montré quand la **méthode** propose le module (par exemple un type portant le trait `document`) : la
  méthode est lisible par le compte, ce n'est pas une fuite. `recordings` n'a pas d'onglet de projet : seul le booléen de la
  réponse change. La carte « Documents à examiner » du tableau de bord suit (`projectDefaultDashboard`, `src/core/domain/dashboard.ts`
  l. 84). *(Orchestrateur, moment A, D-268.)*
- Ni `src/backend/modules/core/**`, ni les modules sondés ne sont modifiés. *(Orchestrateur, moment A, D-268.)*

### Fuite 2 — existence d'un projet révélée par un refus ou par l'aperçu de ses permissions (relecture de niveau 3 de BAO-8, m1)

- **Constat 1, appel refusé (vérifié sur `2e4d14ff`)** : un refus sur un projet **existant mais absent de la liste du compte** dit
  « … sur le projet « (projet non visible) » — … » (`shownName` l. 1033 ; `MASKED_PROJECT` l. 187) ; sur un **identifiant
  inexistant**, la cible devient `{ projectId: null, unresolved }` (`src/core/access/targets.ts` l. 143 et 176) et le texte dit
  « … sur l'espace (élément introuvable : seule une permission sur tout l'espace s'applique) » (`targetText`,
  `src/core/access/decision.ts` l. 224-230). Écart vu sur `finance.exportBudget` et `finance.budget` ; il vaut pour toute règle de
  cible `project`, `optionalProject` ou `newItem`. *(Orchestrateur, moment A, D-268.)*
- **Constat 2, aperçu des permissions (relecture, B1)** : `access.myPermissions` est toujours permise (`catalog.ts` l. 1179) et
  passe par `effective()` (l. 4925-4975). Pour un identifiant inexistant sans copie, l. 4930 lève `NOT_FOUND` « Projet
  introuvable. » ; pour un projet existant non listé, elle rend un aperçu complet nommé « (projet non visible) » (l. 4938 et 4973).
  *(Orchestrateur, moment A, D-268.)*
- **Constat 3, écritures de service (relecture, B5)** : `authorizeServiceWrite` (l. 762-800) et `serviceReadRequired` (l. 809-822)
  servent les écritures indirectes (connecteur, import, assistant) et rendent leurs propres messages, tirés de
  `src/core/access/service-writes.ts` l. 49 (« Écriture refusée pendant … : » suivi du texte de `decide`). *(Orchestrateur, moment A, D-268.)*
- **Correction, appel refusé (l. 1028-1140)** : les deux cas deviennent **indiscernables**, avec le texte qui existe déjà pour le
  projet non visible (les aperçus des conséquences, l. 171, 3211 et 3213, restent vrais). Quand la cible est un projet absent de la
  liste du compte, ou un identifiant de projet introuvable venu d'une de ces trois règles, le message du refus est celui que `decide`
  rend pour une **cible de projet fantôme** : un `projectId` qu'aucune permission de projet ne couvre, nom « (projet non visible) »,
  **sans `typeKey` ni `subject`** (m1 : sinon « (type « x ») » et « règle … non remplie » restent des signes, `targets.ts`
  l. 144-145 et 177-189). La décision elle-même reste la décision réelle. Détails de l'erreur identiques : `projectId: null`, pas
  d'`objectId`, mêmes clés. *(Orchestrateur, moment A, D-268.)*
- **Correction, aperçu (`effective()`, l. 4925-4975 ; choix d'ORCH, B1)** : en vue du compte lui-même (`ownView`, l. 4915) et en
  équipe, un identifiant de projet inexistant **sans copie** rend l'aperçu d'un **projet fantôme**, identique à celui d'un projet
  existant non listé (même nom « (projet non visible) », mêmes décisions qu'un projet qu'aucune permission de projet ne couvre),
  au lieu de `NOT_FOUND`. Inchangés : le mode individuel, la vue d'un gestionnaire (`access.effective`, `ownView` faux) et
  « Compte introuvable. » (l. 4927). *(Orchestrateur, moment A, D-268.)*
- **Correction, écritures de service (l. 762-824, B5)** : même règle ; le texte rendu par `decideServiceWrite` pour un projet non
  listé et pour un identifiant de projet introuvable est celui de la cible fantôme, avec le même préfixe « Écriture refusée pendant
  … : » ; mêmes détails. `service-writes.ts` n'est pas modifié (le texte vient de `decide` sur la cible que `access/service.ts` lui
  passe). *(Orchestrateur, moment A, D-268.)*
- **Gardé** : un compte qui liste le projet garde le message et l'aperçu actuels, nom réel compris. *(Orchestrateur, moment A, D-268.)*
- `decision.ts`, `targets.ts` et `service-writes.ts` ne sont pas modifiés ; si un essai rouge prouve que c'est impossible sans eux :
  demande au coordinateur, rien n'y est touché. *(Orchestrateur, moment A, D-268.)*
- La trace du refus reste entière ; ce qu'en voit un compte qui n'administre pas l'espace suit la règle de la trace de la fuite 4
  (R1). *(Orchestrateur, moment A, D-268.)*

### Fuite 4 — existence d'une cible révélée par un refus, pour toute règle d'élément (consigne de la coordination ; relecture, B2, B3, B5)

- **Consigne de la coordination (2026-11-23)** : règle de D-267 « Corriger tout maintenant » ; même traitement que la fuite 2.
  *(Orchestrateur, moment A, D-268.)*
- **Constat (vérifié sur `2e4d14ff`)**. Toute règle `item`, `entity`, `moduleEntity` ou `proposal` : *(Orchestrateur, moment A, D-268.)*
  - un élément existant donne `{ projectId, typeKey, objectId, subject }` (`src/core/access/targets.ts` l. 153) ; un projet ou une
    entité connue de l'historique donne `{ projectId, objectId }` (l. 155-157) ; `fromModule` (l. 247) fait de même pour un sondage
    ou une capture ; une proposition de création rend une cible de projet (l. 172) ; un identifiant inexistant donne
    `{ projectId: null, objectId, unresolved }` (l. 159) ; un élément d'un autre projet que celui annoncé, `incoherent` (l. 246) ;
  - `elementOf` (l. 837) rend `null` pour tout ce qui n'est pas un élément : connexion, import, lien, case à cocher, sondage,
    enregistrement, point d'ordre du jour sans réunion lue, proposition de création, et `history.list({ entityId: <id de projet> })`
    (catalogue l. 289) ;
  - le texte n'est pas bâti par `targets.ts` (qui ne rend que la cible) mais par `targetText` (`decision.ts` l. 224-230, dont
    « données incohérentes » l. 226) et par le refus « LIRE » (`readRequiredMessage`, l. 183-184) ;
  - signes qui distinguent une cible existante non lue d'un identifiant inexistant : (1) lecture : projet et type nommés contre
    « l'espace (élément introuvable …) » ; (2) écriture : refus « LIRE » (l. 1040-1056, `readRequired: true`) contre décision
    ordinaire ; (3) **écriture accordée** (B3) : un compte qui écrit sur tout l'espace sans tout lire (l. 171) reçoit `FORBIDDEN`
    « LIRE » sur un élément existant non lu, mais sur un identifiant inexistant l'appel passe par la permission d'espace
    (`scopeCovers`, `decision.ts` l. 55) puis le gestionnaire répond `NOT_FOUND` ; (4) détails : `objectId` rendu pour l'identifiant
    inexistant (l. 1132-1139), vrai `projectId` du refus « LIRE » pour un projet listé (l. 1046-1051) ; (5) trace `access.denied` qui
    garde `objectId` (l. 1157-1166) dans l'historique du projet, lu par un lecteur de tout le projet (l. 2649-2651) ; (6) écritures de
    service : `serviceReadRequired` et `authorizeServiceWrite` (l. 762-824), mêmes signes. *(Orchestrateur, moment A, D-268.)*
- **Règle (choix d'ORCH, B2)** : **une seule réponse par nature (lecture, écriture)** pour tout refus dont la cible vient d'une
  règle `item`, `entity`, `moduleEntity` ou `proposal`. **Seule exception** : le compte lit la cible de façon prouvée — un élément
  par `readsElement` (l. 865) ; une entité qui n'est pas un élément, par projet listé **et** lecture de son module accordée à blanc
  (`decideFor`, sans trace), selon la table ci-dessous. Dans l'exception, le message actuel est gardé. *(Orchestrateur, moment A, D-268.)*

  Table « lecture de son module accordée à blanc » (choix d'ORCH, R3 ; vérifiée au catalogue `src/core/access/catalog.ts`) :

  | Entité | Lecture décidée à blanc | Catalogue |
  |---|---|---|
  | connexion | `connectors.get` (cible : la connexion) | l. 647 |
  | sondage | `survey.get` (cible : le sondage) | l. 960 |
  | import | `imports.get` (cible : l'import) | l. 610 |
  | lien | `links.list` (cible : le projet) | l. 271 |
  | case à cocher | `checklist.list` (cible : l'action qui la porte, lue elle-même par `readsElement`) | l. 935 |
  | enregistrement, transcription | `recordings.list` (cible : le projet) | l. 798 |
  | point d'avancement | `report.get` (cible : le point) | l. 1218 |
  | réunion, point d'ordre du jour | `meetings.get` (cible : la réunion ; un point sans réunion lue est non lu) | l. 332 |
  | proposition de création | `proposals.list` (cible : le projet) | l. 276 |

  **Règle** : une entité **sans lecture connue** dans cette table (module futur, entité non listée ici) est **réputée non lue** ; la
  session complète la table par le catalogue pour toute autre entité qu'elle rencontre, et l'écrit au journal. *(Orchestrateur, moment A, D-268.)*
  - **lecture refusée** : un seul texte neutre : « Opération refusée : « <libellé> » (<méthode>) — élément introuvable, ou que le
    compte « <nom> » ne lit pas. Demandez la lecture à une personne qui gère les droits de l'espace. » Il remplace aussi
    « données incohérentes » (`decision.ts` l. 226) pour ces règles ;
  - **écriture refusée** : le refus « LIRE » actuel, mot pour mot (« Modification refusée : » + `readRequiredMessage`), pour la
    cible existante non lue comme pour l'identifiant inexistant ;
  - **écriture sur une cible non résolue (B3)** : si `decideFor('items.get', cible)` est refusée, le refus « LIRE » est rendu
    **avant** la décision, même quand une permission d'espace l'accorderait. Aucun droit ne change : il n'y a rien à écrire.
    Conditions (R2) : les mêmes que le refus « LIRE » de l. 1040 (compte actif, jamais au rejeu reçu) ; **jamais** pour une cible
    détenue en copie partielle par ce poste (le compte garde le message « copie reçue, en lecture seule » du noyau,
    `src/backend/modules/core/handlers.ts` l. 134-135). **Non-régression (R5)** : si `items.get` est **accordée** sur la cible
    introuvable (compte qui lit tout l'espace), le message actuel est gardé (il ne reçoit jamais « ne peut pas lire cet élément »,
    faux pour lui) ;
  - **détails** identiques (m2) : `capability`, `label`, `account`, `projectId: null`, ni `objectId` ni `typeKey` ; en écriture,
    `readRequired: true` dans les deux cas (le refus « LIRE » ne rend plus le vrai `projectId` d'un projet listé, l. 1046-1051) ;
  - **trace `access.denied` (choix d'ORCH, R1)** : la trace (`recordDenial`, l. 1157-1166) reste **entière** (`projectId`,
    `objectId` et vrai message : le gestionnaire garde la cible), avec une **marque** dans `data` qui dit « refus neutre ». On agit
    **à la lecture** : pour un compte qui n'administre pas l'espace, `filterHistoryEvents` et `neutralForReader` (l. 2476-2557)
    **retirent** de l'historique les `access_denial` marqués. Raison : un lecteur de tout le projet voit les événements de ce projet
    (l. 2492-2495, cas `default` l. 2649-2651), alors qu'un refus sur un identifiant inexistant n'a pas de projet et n'est vu que d'un
    administrateur (l. 2491) ; une ligne nouvelle dans l'historique du projet trahirait l'objet ;
  - **Journal** (`src/backend/modules/backup/audit.ts`, même règle) : la session vérifie d'abord par un essai d'observation, rouge
    s'il fuit ; si c'est confirmé, elle corrige sous la même règle (passage CH-168, lecture du Journal seulement) ;
  - **écritures de service (B5, l. 762-824)** : même règle ; préfixe « Écriture refusée pendant … : » gardé, suivi du même texte,
    mêmes détails (`readRequired: true`). *(Orchestrateur, moment A, D-268.)*
- La **décision réelle** ne change pas pour une cible lue ou résolue ; seul le cas B3 rend le refus « LIRE » avant elle, sur une
  cible introuvable. *(Orchestrateur, moment A, D-268.)*
- Pour une cible d'élément, cette règle prime sur celle de la fuite 2. *(Orchestrateur, moment A, D-268.)*
- **`targets.ts`, `decision.ts` et `service-writes.ts` : non modifiés.** La correction se fait dans `access/service.ts`, qui connaît
  la règle, la cible, l'élément (`elementOf`) et la lecture (`readsElement`, `decideFor`) au moment du refus. Aucun passage n'est
  accordé sur `src/core/access/**`. Si la session prouve (essai rouge à l'appui) que c'est impossible sans eux : demande au
  coordinateur, rien n'y est touché. *(Orchestrateur, moment A, D-268.)*
- **Aperçus des conséquences** (l. 171, 3211 et 3213) : ajouter « (ou, pour une cible qu'il ne lit pas, un message neutre) » dans
  ces trois phrases seulement. *(Orchestrateur, moment A, D-268.)*

### Fuite 3 — onglet « Charge » d'un projet (relecture de niveau 3 de BAO-5 relance 1, m1)

- **Constat (vérifié sur `2e4d14ff`)** : un rôle réglé capacité par capacité qui a `finance.workload` sans `resources.project` voit
  les affectations (noms et parts) dans l'onglet « Charge ». Cause : `FinanceService.workload()`
  (`src/backend/modules/finance/service.ts` l. 63) lit `forProject(projectId)`, sans décision. *(Orchestrateur, moment A, D-268.)*
- **Écart trouvé en plus (vérifié)** : le recalcul en lecture partielle de `finance.workload` (`workloadOfReadItems`, l. 1925) lit
  lui aussi `forProject(projectId)` sans décision. Corriger seulement `finance/service.ts` laisserait la fuite pour un compte qui lit
  une partie du projet. *(Orchestrateur, moment A, D-268.)*
- **Correction (même règle que BAO-5 relance 1, D-267 question 6)** : `finance/service.ts` l. 63 emploie
  `forProjectIfReadable(projectId)` (`src/core/resources/index.ts` l. 63) au lieu de `forProject`. L. 1925 : affectations seulement
  si `decideFor('resources.project', { projectId }, account).allowed`, sinon aucune, comme `sharedWorkloadOfReadItems` l. 1983. Sans
  le droit, la charge se répartit sans affectations (champ « personne » de l'élément) ; ni nom ni part d'affectation n'apparaît.
  Restes à faire inchangés. *(Orchestrateur, moment A, D-268.)*
- **Titulaire de `finance/service.ts`** : COORD (module `finance` du chantier E, clos ; `UC18.charge-projet`, voir CH-143 ; fiche
  BAO-5 l. 127 « module finance repris par la coordination »). Aucun passage en cours sur `workload()` : BAO-4 et BAO-5 étape 2 sont
  intégrés à `2e4d14ff`. Passage borné accordé : CH-163. *(Orchestrateur, moment A, D-268.)*

### Fuite 5, à confirmer — événements d'un module non lu dans l'historique du projet (relecture, m4)

- **Hypothèse (non vérifiée)** : un lecteur de tout le projet qui n'a pas la lecture d'un module voit peut-être les événements de ce
  module dans l'historique du projet : cas `default` du filtrage de `history.list` (l. 2649-2651), qui rend `entire(e.projectId)`
  sans regarder le module. *(Orchestrateur, moment A, D-268.)*
- **D'abord un essai d'observation, rouge d'abord** : `tests/integration/coord-d268-historique-module.test.ts` (compte qui lit tout
  le projet sans la lecture d'un module, un événement de ce module). *(Orchestrateur, moment A, D-268.)*
- **Si c'est confirmé** : la session le corrige dans le même chantier, comme fuite 5, **bornée (R4)** : seuls les événements des
  **six modules de la table de la fuite 1** sont visés, avec **la même table** pour savoir si le compte lit le module ; un tel
  événement d'un module que le compte ne lit pas est **retiré** de l'historique (« masqué » veut dire « retiré »). Les autres
  événements ne changent pas. Passage CH-167, cas `default` (l. 2649-2651) seulement. **Sinon** : l'essai reste comme témoin, et le
  journal dit « non confirmé ». *(Orchestrateur, moment A, D-268.)*
- **Témoin** : un événement du noyau (élément, projet) reste visible au lecteur de tout le projet. *(Orchestrateur, moment A, D-268.)*

## Résultats attendus

- En équipe, un compte qui ne lit pas la liste d'un module (hors `access`) ne reçoit pas `moduleData[module] = true` et ne voit pas
  l'onglet qui n'en dépend que ; aucun refus inscrit à l'ouverture du projet ; l'onglet « Partage » est inchangé.
  *(Orchestrateur, moment A, D-268.)*
- Un refus, une écriture de service refusée ou l'aperçu de ses propres permissions sur un projet non listé et sur un identifiant de
  projet inexistant rendent la même réponse. *(Orchestrateur, moment A, D-268.)*
- De même, par nature (lecture, écriture), pour toute cible d'une règle d'élément que le compte ne lit pas de façon prouvée et pour
  un identifiant inexistant, appel direct comme écriture de service ; l'historique du projet vu par un compte qui n'administre pas
  l'espace est le même dans les deux cas. *(Orchestrateur, moment A, D-268.)*
- Sans `resources.project`, la réponse de `finance.workload` ne contient aucun nom ni aucune part venus des affectations, que le
  compte lise tout le projet ou une partie. *(Orchestrateur, moment A, D-268.)*
- Fuite 5 : confirmée et corrigée, ou écrite « non confirmée » avec son essai. *(Orchestrateur, moment A, D-268.)*

## Limites écrites

- **L1 (m5)** : les délais de réponse ne sont pas mesurés. Un refus sur une cible existante coûte une lecture de base de plus qu'un
  refus sur un identifiant inexistant (ou l'inverse) : un écart de temps peut subsister. Non corrigé ici. *(Orchestrateur, moment A, D-268.)*

- **L2 (D3, relance 1)** : le noyau vérifie l'existence du projet **avant** la décision d'une écriture de service (connecteur, import,
  assistant). Dans un parcours réel, une écriture de service sur un projet inexistant rend donc « introuvable » du noyau, et non le
  refus du projet fantôme : les deux cas restent distincts sur ce chemin. Le corriger demande un passage sur
  `src/backend/modules/core/**`, non accordé. Non corrigé ici. *(Session COORD-FUITES-D268, relance 1.)*
- **L3 (m3, relance 1 ; constat de la relecture, non rejoué par la session)** : un compte qui **écrit sur tout l'espace sans le lire**
  distingue un projet existant d'un identifiant inexistant : `baselines.capture` lui répond « demande de voir tous les éléments »
  sur un projet existant et « Projet introuvable » sur un fantôme ; `items.create` réussit sur l'un et rend `NOT_FOUND` sur l'autre.
  Ce compte a un droit d'écriture sur tout l'espace : sans lui retirer un droit, la réussite elle-même dit que le projet existe.
  Le fond relève du sujet « équipe et droits », renvoyé à la fin (D-259). Non corrigé ici. *(Session COORD-FUITES-D268, relance 1.)*
- **L4 (m4 de la relecture de la cinquième fuite ; corrigée à la relance 2, D8)** : l'hypothèse écrite à la relance 1 était
  **inexacte** (elle parlait d'une écriture *réussie* sur une entité qui n'est pas un élément). Le point m4, reçu à la relance 2,
  dit : « identifiant connu de l'historique passé à une méthode d'élément. Pour un compte qui écrit sur tout l'espace sans le
  lire, un identifiant de connexion passé à `assistantFill.fill` est accordé (puis introuvable au gestionnaire), alors qu'un
  fantôme reçoit le refus « LIRE ». Garde `knownEntity`, `access/service.ts` l. 1146. Limite déjà écrite, sans droit en jeu. »
  **Confirmé** : le refus « LIRE » anticipé de la fuite 4 (B3) ne vaut que pour un identifiant que rien ne connaît ; un identifiant
  connu de l'historique (connexion, import, sondage… : `knownEntity`, aujourd'hui l. 1184 de `access/service.ts`) passé à une
  méthode dont la cible est un élément suit la décision ordinaire : la permission d'écriture sur tout l'espace l'accorde, puis le
  gestionnaire répond « introuvable ». Ce compte distingue donc « identifiant d'une entité qui existe ou a existé » de
  « identifiant que rien ne connaît » ; il n'apprend ni le projet, ni le genre, ni le contenu, et aucun droit n'est en jeu (il
  écrit déjà partout). **Constaté par un essai** (`tests/integration/coord-d268-relance2-limite-l4.test.ts`, avec `items.update`
  et l'identifiant d'une vraie connexion : `NOT_FOUND` contre `FORBIDDEN` « Modification refusée »). Même fond que L3 (sujet
  « équipe et droits », D-259). Non corrigé ici : retirer la garde `knownEntity` rendrait « LIRE » à ce compte pour une entité
  que la table R3 lui ferait lire, ce que la relance ne demande pas. *(Session COORD-FUITES-D268, relance 2.)*
- **L5 (B1, relance 1)** : pour compléter une page, le filtre relit l'historique par lots de 500 jusqu'à la borne ou l'épuisement.
  Un compte à qui presque tout est retiré dans un très long historique fait relire beaucoup de lots : le délai de réponse grandit
  avec le nombre d'événements retirés (même nature que L1, non mesurée). Les numéros `seq` rendus gardent leurs trous, comme pour
  tout événement d'un autre projet. *(Session COORD-FUITES-D268, relance 1.)*

- **L6 (D11 (b), relance 3 — écrite comme limite sur consigne d'ORCH, non corrigée)** : hors du dispatcher (corrigé par D14),
  27 autres `console.error` existent sous `src/backend` et `src/main` (compte de la relance 2, non refait) ; plusieurs écrivent une
  erreur brute sur la sortie d'erreur (`[extensions]`, `[access] trace du refus impossible`, `[hosting]`…), donc son message et sa
  pile, qui peuvent porter un chemin, un nom ou une valeur. Sur le point de synchronisation, cette sortie est gardée dans des
  fichiers (voir D14 au journal de la relance 2). Non regardés un à un. *(Session COORD-FUITES-D268, relance 3.)*
- **L7 (B1, relance 3)** : en équipe, la « Dernière activité » demande une lecture de l'historique par projet affiché (et, si le
  dernier événement est retiré, des lots de complément — même nature que L5), au lieu d'une requête pour tous les projets ; le
  délai n'est pas mesuré. Le mode individuel garde la requête par lot. *(Session COORD-FUITES-D268, relance 3.)*
- **L8 (m1, relance 3)** : `history.list({ entityId })` sur une cible non lue n'inscrit plus de refus : l'administrateur ne voit
  plus ces tentatives au Journal (avant, la trace existait pour une cible refusée, pas pour une cible d'un projet dont le compte
  lisait l'historique). *(Session COORD-FUITES-D268, relance 3.)*
- **L9 (m2 b, relance 4 ; corrigée à la relance 5, Bq1)** : le coût prévu d'une référence (`baselines.compare`) n'est rendu qu'à un
  compte qui lit chaque élément du projet, **supprimés compris** (`readsAllItems(…, true)`), même s'il lit toutes les lignes du
  budget (côté prudent : les deux clichés sont des totaux du projet entier, gardés sans le détail des lignes). La version de la
  relance 4 décidait sur les seuls éléments vivants du jour : une ligne jamais lue, une fois supprimée, se lisait par l'écart entre
  le cliché et le jour (Bq1). **Indice d'existence, accepté et écrit** : `budget: null` avec `budgetCaptured: true` apprend au
  compte qu'au moins un élément du projet, vivant ou supprimé, lui échappe — même nature que le refus « ne les voit pas tous » ;
  il n'apprend ni lequel, ni combien, ni aucun montant. Conséquence : un compte qui lit chaque élément vivant mais pas un élément
  supprimé ne reçoit plus le coût prévu, pour toutes les références du projet, tant que cet élément reste à la corbeille.
  *(Session COORD-FUITES-D268, relances 4 et 5.)*
- **L10 (m6, relance 4 ; corrigée à la relance 5, m1 et m5)** : la mention « lignes que lisait l'auteur du point » suit la portée
  gardée avec le cliché. Depuis la relance 5, cette portée n'est « tout le projet » que si l'auteur avait la liste des éléments
  **et** lisait chaque élément vivant ; sinon elle vaut les types des éléments qu'il lisait, et la mention est écrite. Restes :
  (a) la mention est écrite aussi quand l'auteur, sans la liste des éléments, lisait pourtant toutes les lignes du budget par des
  portées étroites (elle reste vraie) ; (b) un point créé **entre la relance 4 et la relance 5** par un auteur partiel qui avait
  `items.list` garde la portée « tout le projet » : il reste sans mention (rien ne permet de le recalculer) ; (c) un point
  d'ancienne forme ou illisible (portée inconnue) ne porte pas la mention, même si son auteur était partiel (m5) ; (d) la portée
  du **lecteur** (`readerScope`, comparaison « fait depuis ») n'est pas changée : hors de la demande ; (e) `report.get` rend
  toujours les totaux gardés sans indication propre (aucun champ ajouté au contrat) ; l'écran ne les lit que par `report.latest`.
  *(Session COORD-FUITES-D268, relances 4 et 5.)*
  Complément de la coordination sur (b) : la relance 4 n'a jamais été intégrée seule ni envoyée sur les branches communes (elle
  l'est avec la relance 5, second envoi de D-268) ; seul un produit construit sur la branche de la session entre ces deux relances
  peut avoir de tels points. *(Orchestrateur, D-268.)*
- **L11 (m4, relance 4)** : le code système non filtré reste dans les détails de l'erreur rendue à l'appelant (`details.systemCode`,
  `internalErrorData`) ; seule la sortie d'erreur est filtrée, comme le journal technique. *(Session COORD-FUITES-D268, relance 4.)*
- **L12 (m5, relance 4)** : `src/backend/modules/core/baselines.ts` l. 196 (`currentBudget`) garde une troisième copie de la recette
  d'appel de `computeBudget`, hors du passage CH-200. *(Session COORD-FUITES-D268, relance 4.)*

- **L13 (Bq2, relance 5)** : les totaux gardés d'un point demandent « Lire le budget », la liste des éléments du projet **et** la
  lecture de chaque élément, supprimés compris. Un compte qui lit chaque élément par des portées étroites sans la liste des
  éléments ne les reçoit toujours pas (limite de la relance 3, gardée : côté prudent). La lecture de chaque élément est décidée
  dans le module des points par des décisions à blanc d'`items.get` (permissions dérivées « invité » et « copie partielle »
  comprises, comme un appel direct), alors que le coût prévu d'une référence (Bq1) la décide dans le filtre d'accès par la
  décision ordinaire seule : deux chemins, même sens, pas de fonction commune (l'import entre modules est interdit ; un port
  « lit tout le projet » est annoncé dans le code d'`access` mais n'existe pas). Coût : une décision par élément du projet, à
  chaque lecture d'un point, pour un compte qui ne lit pas tout le projet sans condition (non mesuré).
  *(Session COORD-FUITES-D268, relance 5.)*
- **L14 (m2 de la relecture r3, relance 5)** : le raccourci de la « Dernière activité » ne vaut que pour un compte sans aucune
  permission de `history.list` dont la portée peut toucher le projet et sans copie du projet ni d'un de ses éléments. Un compte
  qui a une telle permission mais à qui le filtre ne garde rien (portée « type » sans élément de ce type, règle jamais remplie,
  module non lu) fait encore relire tout l'historique par lots (L5, L7). La durée n'est pas mesurée par l'essai : il compte les
  lectures brutes de l'historique (0 au lieu de 4 pour 1 200 événements). *(Session COORD-FUITES-D268, relance 5.)*
  Complément de la coordination (relecture de la relance 5) : la durée est pourtant mesurable — environ 426 ms sans le raccourci
  contre 4 ms avec lui — ; et la condition « copie » du raccourci (`itemCopies` : toute copie d'un élément du projet sur le poste)
  est plus large que celle du filtre (`copyItemHeld` : copie gardée d'un élément absent du poste) : dans ce cas la lecture a lieu,
  côté prudent. *(Orchestrateur, D-268.)*

## Fichiers attribués (seuls modifiables)

- `docs/chantiers/COORD-FUITES-D268.md`
- `tests/integration/coord-d268-*.test.ts`
- `tests/e2e/coord-d268-*.spec.ts`

## Passages bornés

- `src/backend/modules/access/service.ts` (zone UC08/SEC, sans session active) : fuite 1, le cas `projects.get` de `filterResult`
  (l. 1228) et une aide privée nouvelle avec sa table (sans `access`) ; rien d'autre (CH-161). *(Orchestrateur, moment A, D-268.)*
- `src/backend/modules/access/service.ts` : fuite 2, le message et les détails du refus (l. 1028-1140), les écritures de service
  (l. 762-824) et l'aperçu `effective()` (l. 4925-4975) seulement (CH-162). *(Orchestrateur, moment A, D-268.)*
- `src/backend/modules/access/service.ts` : fuite 4, le message, les détails et l'ordre du refus d'une cible de règle d'élément
  (l. 1028-1140), la marque de la trace (`data` de `recordDenial`, l. 1157-1166, ajout seul), le retrait à la lecture
  (`filterHistoryEvents` et `neutralForReader`, l. 2476-2557), les écritures de service (l. 762-824) et les trois phrases des aperçus (l. 171, 3211,
  3213) seulement ; attentes **du message et des détails** dans les essais existants qui citent un tel refus (liste écrite au journal
  **avant** de les modifier ; aucun autre changement d'essai) (CH-166). *(Orchestrateur, moment A, D-268.)*
- `src/backend/modules/finance/service.ts` (COORD) : l. 63 seulement ; `src/backend/modules/access/service.ts` : l. 1924-1925
  (`workloadOfReadItems`) seulement (CH-163). *(Orchestrateur, moment A, D-268.)*
- Fuite 4, seulement si l'essai d'observation du Journal est rouge : `src/backend/modules/backup/audit.ts`, la lecture des
  `access_denial` marqués pour un compte qui n'administre pas l'espace (CH-168 ; zone SAV/SEC, annonce P-6 à la fiche SEC).
  *(Orchestrateur, moment A, D-268.)*
- Fuite 5, seulement si confirmée : `src/backend/modules/access/service.ts`, cas `default` du filtrage de l'historique
  (l. 2649-2651) (CH-167). *(Orchestrateur, moment A, D-268.)*
- Essais d'autres chantiers : des attentes existantes changent pour les fuites 2 et 4 (messages et détails : par exemple
  `acces-lire-pour-modifier`, `access-review-m2r1`, `acces-acceptation-proposition`, qui citent `readRequired`) ; elles sont dans
  CH-166 aux conditions écrites ci-dessus. La fuite 1 ne change aucune attente existante, **à condition** que la ligne `access` reste
  hors de la table (`partage-projet` le prouve). *(Orchestrateur, moment A, D-268.)*
- Rien d'autre : ni `src/core/access/**`, ni `src/backend/modules/core/**`, ni les modules sondés, ni `src/renderer/**`.

## Essais attendus (rouges d'abord, puis verts)

1. **Fuite 1** — `tests/integration/coord-d268-onglets.test.ts`, en équipe, **un cas par module de la table** (six) : projet qui a
   des données du module ; compte qui lit le projet sans la méthode de lecture du module : `moduleData[m]` faux ; compte qui la lit :
   vrai ; `moduleData.access` vrai en équipe pour tout compte ; aucun `access.denied` inscrit ; mode individuel inchangé. e2e
   `tests/e2e/coord-d268-onglets.spec.ts` (l'écran change) : onglet « Documents » absent pour le premier compte, présent pour le
   second, sur une méthode qui ne propose pas de document ; onglets lus seulement par `ongletProjet` / `ongletsProjet`. Rejeu : e2e
   `documents`, `bao-16-tableau-de-bord`, `cockpit`, **`partage-projet`**. *(Orchestrateur, moment A, D-268.)*
2. **Fuite 2** — `tests/integration/coord-d268-refus-projet.test.ts` : *(Orchestrateur, moment A, D-268.)*
   - pour `finance.budget`, `finance.exportBudget` et une écriture de cible projet (`finance.setCapacity`), l'erreur sur un projet
     non visible et sur un identifiant inexistant est égale (code, message, détails) ; cas d'un rôle à règle et d'une permission
     limitée à un type sur le projet non visible (m1) ; compte qui liste le projet : message actuel, nom réel ;
   - `access.myPermissions({ projectId })` : réponses égales pour un projet non listé et pour un identifiant inexistant, pour un
     compte sans droit sur le projet (B1) ; `access.effective` d'un gestionnaire et mode individuel inchangés ;
   - une écriture de service (connecteur ou import) sur un projet non listé contre un identifiant inexistant : même refus (B5).
3. **Fuite 4** — `tests/integration/coord-d268-refus-element.test.ts`, en équipe : *(Orchestrateur, moment A, D-268.)*
   - lecture et écriture sur un élément existant non lu (projet listé, projet non listé) contre un identifiant inexistant : même
     réponse par nature (code, message, détails) ; élément lu : message actuel ;
   - cibles qui ne sont pas des éléments (B2) : une connexion, un sondage, une proposition de création, et
     `history.list({ entityId: <id de projet> })` ; une entité lue de façon prouvée garde son message ;
   - cas « écriture d'espace sans lecture d'espace » (B3) : sur un identifiant inexistant, refus « LIRE » et non `NOT_FOUND` ;
   - trace (R1) : après un refus sur une connexion existante non lue et un refus sur un identifiant inexistant, l'historique du
     projet est **le même** pour le compte (lecteur de tout le projet) ; l'administrateur voit les deux traces, cible comprise ;
     Journal : essai d'observation, puis même règle si rouge ;
   - copie partielle (R2) : écriture d'espace sur une cible détenue en copie : message « copie reçue, en lecture seule » gardé ;
     rejeu reçu : aucun refus « LIRE » anticipé ;
   - non-régression (R5) : compte qui lit tout l'espace sans écrire, écriture sur un identifiant inexistant : message actuel, jamais
     « ne peut pas lire cet élément » ;
   - table de R3 : une entité de chaque ligne, lue et non lue ; une entité hors de la table : non lue ;
   - écriture de service (connecteur, import ou assistant) sur un élément existant non lu contre un identifiant inexistant (B5).
4. **Fuite 3** — `tests/integration/coord-d268-charge.test.ts` : rôle réglé capacité par capacité avec `finance.workload` sans
   `resources.project` ; projet avec deux personnes affectées à un élément : aucun nom ni part d'affectation, lecteur complet et
   lecteur partiel ; avec `resources.project` : les affectations ; aucun `access.denied`. Pas d'e2e : l'écran ne change pas, seules
   les données. *(Orchestrateur, moment A, D-268.)*
5. **Fuite 5** — `tests/integration/coord-d268-historique-module.test.ts`, essai d'observation d'abord (voir plus haut) ; un
   événement d'un des six modules, lu et non lu ; témoin du noyau (R4).
   *(Orchestrateur, moment A, D-268.)*

**Rejeu complet (m3)** : `access.test.ts`, `access-reach`, `access-mission3`, `access-delegation`, `access-link-ends-mask`,
`acces-resume-projet-partiel`, `acces-lire-pour-modifier`, `access-review-m2r1`, `access-review-r3`, `sec2e-invite`,
`sec2f-nom-projet-liste`, `sec-extensions-accords`, `meetings-guests`, `copies-lecture`, `copies-partielles`, `copies-titulaire`,
`d229-copies-*`, `access-replay-scope`, `bao5-*`, `bao4-*`, `acces-fuites-charge-colonnes`, puis tous
les `tests/integration/access*`, `acces-*` et `sec*` (un seul vitest à la fois) ; e2e `access-consequences`,
`access-consequences-reach`, `partage-projet`. *(Orchestrateur, moment A, D-268.)*

**Mutations (au moins deux par fuite, une à la fois, remises)** *(Orchestrateur, moment A, D-268.)*

- Fuite 1 : (1) une ligne de la table retirée ou toujours vraie ; (2) décision par `check` au lieu de `decideFor` (un refus
  s'inscrit) ; (3) `access` ajouté à la table : `moduleData.access` devient faux pour un compte sans `access.projectShares`, et
  l'essai de la fuite 1 et l'e2e `partage-projet` rougissent.
- Fuite 2 : (1) texte « élément introuvable » remis pour un projet ; (2) message réel gardé pour un projet non visible couvert par
  une règle ; (3) message masqué aussi pour un projet listé ; (4) `typeKey` gardé sur la cible fantôme ; (5) `NOT_FOUND` remis dans
  `effective()` ; (6) message réel gardé dans `authorizeServiceWrite`.
- Fuite 4 : (1) texte « élément introuvable » remis pour l'identifiant inexistant (lecture) ; (2) `objectId` rendu dans les détails
  ou dans la trace ; (3) texte neutre appliqué à un élément lu ; (4) écriture sur un identifiant inexistant sans `readRequired` ;
  (5) refus « LIRE » rendu après la décision (le cas B3 rend `NOT_FOUND`) ; (6) connexion traitée comme lue sans preuve ; (7) trace
  marquée non retirée pour le lecteur du projet (R1) ; (8) refus « LIRE » anticipé sur une cible en copie (R2) ; (9) refus « LIRE »
  anticipé malgré `items.get` accordée (R5) ; (10) entité hors table réputée lue (R3).
- Fuite 3 : (1) `forProject` remis dans `finance/service.ts` ; (2) `forProject` remis dans `workloadOfReadItems` (le cas du lecteur
  partiel doit rougir seul) ; (3) décision inversée.
- Fuite 5 (si confirmée) : (1) cas `default` remis ; (2) retrait appliqué aussi au lecteur du module ; (3) retrait étendu à un
  événement du noyau (le témoin rougit).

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
- Commandes de fin : `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`, essais touchés et rejeu complet,
  `node scripts/build.mjs` puis les e2e cités.
- Restitution (CLAUDE.md) : UC, fichiers, commandes et résultats, limites, décisions ouvertes. Jamais « terminé » sans preuve sur
  le produit assemblé.

## Chevauchements

- BAO-8 étape 3 (même vague) ne touche pas `access/service.ts` ni `finance/service.ts` : son passage est sur le gestionnaire
  `'finance.budget'` de `src/backend/modules/finance/index.ts` (CH-164). Aucun ordre imposé. *(Orchestrateur, moment A, D-268.)*
- UC08 (sans activité depuis le 2026-10-25) et SEC (actif, sans session) : aucune tranche en cours sur `access/service.ts` ;
  annonce P-6 à la fiche SEC. *(Orchestrateur, moment A, D-268.)*

## Relance 1 (D-268, consignes d'ORCH)

*(Consignes de l'orchestrateur ORCH, relance 1 de la vague D-268, 2026-11-23, recopiées mot pour mot par la session.)*

La relecture indépendante (niveau 3) est « non conforme » pour un seul bloquant ; aucun droit n'a changé et les dix mutations sont tuées. Règle (ligne D-267 de `docs/DECISIONS.md`) : toute fuite se corrige maintenant, avec le choix prudent (ne rien révéler), sans changer aucun rôle ni aucun droit ; le mode individuel ne change pas.

- **B1 (bloquant) — la borne `limit` de `history.list` trahit les événements retirés.** Le gestionnaire coupe à `limit` (200 par défaut) avant le filtre d'accès, qui retire ensuite sans compléter (`src/backend/modules/access/service.ts` l. 1494-1496, 2700, 2864 ; `src/backend/modules/core/history.ts` l. 95-106). Constat : compte lecteur de tout Alpha sauf les connecteurs, `history.list({ projectId: alpha, limit: 1 })` rend `[access_assignment]` avant, et après un refus sur un identifiant inexistant, mais `[]` après un refus sur la connexion existante ; `kinds: ['connector','project'], limit: 1` rend `[]` alors que `kinds: ['project'], limit: 1` rend `['project']`. Corrige pour que la page rendue soit la même que si les événements retirés n'avaient jamais existé (par exemple compléter la page après filtrage, comme `src/backend/sync-server/authority.ts` l. 627-641) ; couvre l'écran (`ProjectHistory.tsx`, par pages) et l'encart « Dernières modifications » (limite 8). Passage **CH-173** sur `src/backend/modules/core/history.ts` (seulement ce qu'il faut pour la page complétée). Essais avec `limit` et avec curseur de page.
- **D4 (a) — fuite réelle** : le raccourci de `filterHistoryEvents` pour un compte qui lit tout élément et toute fiche de l'espace (`access/service.ts` l. 2689-2690) ne passe pas par le contrôle du module : un compte qui lit tout sauf les connecteurs voit l'événement `connector` dans l'historique, alors que `moduleData.connectors` est faux et `connectors.list` refusé. Corrige.
- **D4 (b) — fuite réelle, qui annule la fuite 5** : le Journal (`src/backend/modules/backup/audit.ts`, cas par défaut de `shown`, vers l. 922) applique sa propre copie de la règle et rend l'événement en entier (libellé, fichier, configuration) au lecteur d'Alpha sans les connecteurs. Corrige en réutilisant la règle de l'historique (une seule implémentation, CH-12), pas une seconde copie. Passage **CH-174** sur `backup/audit.ts` (la coordination fera l'annonce P-6 à la fiche SEC).
- **Q1 — choix de la coordination (règle D-267, aucune question au propriétaire)** : un compte qui lit une réunion mais à qui `recordings.meeting` et `recordings.list` sont refusés voit aujourd'hui dans l'historique `recording:imported` et `recording_consent:recording_granted`. C'est une petite fuite d'existence, pas un droit donné. Garde ces événements **seulement si `recordings.meeting` est accordée sur cette réunion** ; une permission du groupe « enregistrements » limitée à la réunion garde donc ses événements, et la phrase de l'aperçu reste vraie. Adapte l'essai `acces-historique-lecture` (compte « Sec ») en disant pourquoi. Regarde aussi `meetings.minutesSource` (`meetings/service.ts` l. 1277 environ), qui liste les enregistrements transcrits de la réunion : s'il les révèle à un compte qui n'a pas `recordings.meeting`, applique le même choix, et dis-le.
- **m1 — numéro `seq` et dédoublonnage des refus (fuite 2)**, `access/service.ts` l. 1324 : la clé de dédoublonnage ne contient pas l'identifiant de projet demandé quand il est introuvable ; un second refus fantôme n'inscrit rien, alors qu'un projet existant non listé inscrit un événement : le `seq` suivant avance de 1 contre 2. Rends les deux cas indiscernables, y compris par `seq`.
- **m2 — notification à l'écran** (`src/backend/workspace/session.ts` l. 461, `src/main/main.ts` l. 511) : chaque refus inscrit émet `data.changed` avec le `projectId` réel de la cible (projet non listé) contre `null` pour un fantôme. Pour un refus rendu neutre, émets la même chose dans les deux cas. Passage **CH-175** sur `session.ts` (et `main.ts` seulement si indispensable).
- **m3** : un compte qui écrit sur tout l'espace sans le lire reçoit, pour `baselines.capture`, « demande de voir tous les éléments » sur un projet existant et « Projet introuvable » sur un fantôme ; `items.create` réussit ou rend `NOT_FOUND`. Ce compte a un droit d'écriture sur tout l'espace ; écris-le comme **limite** (le fond relève du sujet « équipe et droits », renvoyé à la fin, D-259), avec D3 et m4, dans « Limites écrites ».
- **m5 et m6** : l'administrateur et le lecteur de tout l'espace, qui voient tous les projets, reçoivent désormais « (projet non visible) » au lieu de « Projet introuvable » (aperçu `access.effective` sur soi, l. 5150 ; écriture sur un projet inexistant). Pour un compte qui liste tous les projets, garde le message exact, comme R5 pour les éléments.
- **m7** : `access/service.ts` l. 436-438, `isNeutralDenial` inséré entre le commentaire de `stringsOf` et sa fonction : remets le commentaire à sa place.
- **m8** : titre de `tests/integration/copies-titulaire.test.ts` l. 150 (« reçoit NOT_FOUND ») à corriger ; `tests/integration/access-sources.test.ts` ne prouve plus le fichier hors espace pour `connectors.update` : crée une vraie connexion pour garder la preuve.
- **m9** : `access/service.ts` l. 2864 décide une fois par événement, sans mémoire : mets en mémoire la décision par module ou par cible pendant un même appel, si c'est simple.
- **m10** : `documents.inspectFile`, `shell.openPath` et `shell.showItemInFolder` gardent un texte différent selon que l'élément du chemin existe ou non : essaie-le d'abord (rouge), puis rends le refus neutre comme pour la fuite 4.

Règles communes (vague D-268, 2026-11-23) :
- Lis `CLAUDE.md`, puis ta fiche en entier. Fais seulement ce que demande cette relance ; un autre besoin va en « Demandes au coordinateur » de ta fiche, et tu continues.
- Travaille et pousse seulement sur ta branche (`git push -u origin claude/coord-fuites-d268`, jusqu'à 4 essais en cas d'erreur réseau ; vérifie ensuite par `git ls-remote` que la tête distante est bien la tienne). Commits en français, terminés par les deux lignes d'attribution de la session. Aucun identifiant de modèle dans le dépôt. Pas de `git stash`.
- Essais rouges d'abord (garde la sortie), puis verts ; au moins une mutation par point B1, D4 (a), D4 (b), Q1, m1, m2 et m10, chacune tuée. `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps` et les essais touchés passent ; e2e seulement par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs` ; un seul vitest à la fois ; ni tolérance ni retentative.
- Ne touche jamais `.github/`, ni `docs/DECISIONS.md`, `docs/STATUS.md`, le registre des responsabilités, `docs/CONTRACTS.md`. Ne touche pas `src/backend/modules/finance/**` ni les essais `bao8-*` (une autre session y travaille). Aucune exécution GitHub. Aucune dépendance nouvelle. Le produit ne lit jamais une variable d'environnement d'essai. Aucun rôle ni aucun droit ne change. Aucune décision métier : une question ouverte va en « Questions au propriétaire » avec ta proposition.
- Fin : journal de la fiche tenu (ce qui est fait point par point, fichiers, commandes et résultats réels, limites), puis push. N'annonce rien comme « vérifié » sans la sortie de la commande.

**Passages bornés nouveaux de la relance 1** *(Orchestrateur, relance 1, D-268.)*

- **CH-173** : `src/backend/modules/core/history.ts` — seulement ce qu'il faut pour la page complétée (B1).
- **CH-174** : `src/backend/modules/backup/audit.ts` — réutilisation de la règle de l'historique par le Journal (D4 (b)) ; annonce P-6 à la fiche SEC par la coordination.
- **CH-175** : `src/backend/workspace/session.ts` (et `src/main/main.ts` seulement si indispensable) — notification d'un refus rendu neutre (m2).

## Relance 2 (D-268, consignes d'ORCH)

*(Consignes de l'orchestrateur ORCH, relance 2 de la vague D-268, 2026-11-23, recopiées mot pour mot par la session. Tête de départ : `3d92dad3` (relance 1). Une relecture indépendante de la relance 1 tourne en parallèle : ce que la relance 1 a fait n'est pas réécrit, sauf si un point ci-dessous l'exige.)*

Règle (ligne D-267 de `docs/DECISIONS.md`) : toute fuite se corrige maintenant, avec le choix prudent (ne rien révéler), sans changer aucun rôle ni aucun droit ; mode individuel inchangé.

- **D12 (demande BAO-8-D12, confirmée par une relecture de niveau 3) — fuite du budget vers un lecteur partiel.** `finance.budget` calcule ses totaux sur toutes les lignes du projet ; le filtre d'accès (`src/backend/modules/access/service.ts`, cas `'finance.budget'`, l. 1532-1536 ou voisines sur ta tête) retire les lignes et les alertes à `itemId` sans rien recalculer. Un lecteur qui lit « Licences » (2 000 / 500 / 100, logiciel, fonctionnement, 2026) mais pas une ligne cachée (1 000 / 7 777 / 333, matériel, investissement, 2027) reçoit, en comptant la ligne cachée : `totals.planned`, `.committed`, `.actual` ; `variances.committed`, `.actual` ; `byCategory[]` (rangée « Matériel » entière) ; `byState[]` ; `alerts[]` sans `itemId` (« Dépassement : le total engagé (8 277 €) dépasse… ») ; `explanations[].value` et `.text` (dont « de 2 lignes non annulées ») ; `outlook.totals.forecast`, `.toPay`, `.variance`, `.toCommit` ; `outlook.byYear[]` (rangée « 2027 ») ; `outlook.byNature[]` (rangée « Investissement ») ; `outlook.alerts[]` ; `outlook.explanations[]` ; `outlook.resources.complete` et son explication. Même fuite dans `finance.exportBudget` (Excel et PDF) et dans l'export du tableau de bord et l'encart, qui relisent `finance.budget` ; `reports/service.ts` l. 430 lit aussi `finance.budget` : vérifie-le. Le portefeuille (`portfolio.overview`) recalcule déjà sur les éléments lus : prends-le pour modèle. **Correction** : pour un compte qui ne lit pas toutes les lignes, le budget est **recalculé sur les seules lignes lues** (même calcul que pour le projet entier, par la même fonction du noyau — une seule implémentation, CH-12), y compris prévision, années, natures, alertes et explications ; un compte qui lit tout reçoit exactement la réponse d'aujourd'hui. Le coût des ressources (`outlook.resources`, calculé par BAO-8 sur les éléments lus) ne change pas ; seul `complete` doit additionner le prévu des lignes lues. Les phrases qui décrivent aujourd'hui l'ancien comportement comme normal sont dans des fichiers de BAO-8 (`src/core/finance/budget-outlook.ts` explications `resources_cost` et `budget_complete`, `docs/guide/06-risques-budget.md` section « Coût des ressources au budget ») et l'essai « lecteur partiel (relance 1, m3) » de BAO-8 (`tests/integration/bao8-ressources.test.ts`) rougira : **ne touche ces fichiers que par un passage borné nommé** (CH-181 et suivants) et seulement pour ces phrases et cet essai ; écris l'annonce P-6 dans la fiche BAO-8. Essais : lecteur partiel par objet et par règle, contre le même monde sans la ligne cachée : réponses et exports égaux ; lecteur complet et mode individuel inchangés ; mutations.
- **D14 (demande BAO-8-D14, confirmée)** : `src/backend/api/dispatcher.ts` l. 390 écrit `console.error('[api] <méthode>', e)` pour toute erreur `INTERNAL`, donc le message et la pile bruts (vu : « [api] resources.project Error: panne Marie Durand 450 »), alors que le journal technique (`logInternal`, l. 49-52) ne porte que le code, la méthode et le code système. Choix prudent : la ligne de la sortie d'erreur ne porte plus le message de l'erreur ni sa pile, seulement ce que porte `logInternal` (passage borné sur `dispatcher.ts`) ; dis si cette sortie est recopiée dans un fichier par l'application empaquetée.
- **D7 (ta relance 1)** : le refus « fichier source » d'une méthode qui copie un fichier (`check`, paramètres `sources`) dit « le projet « … » » quand l'élément du chemin existe et « l'espace (fichier sans élément connu …) » sinon : essaie-le d'abord (rouge), puis rends le texte neutre comme pour m10.
- **D5 (ta relance 1)** : place la clé et la forme du port `access.historyModuleRule` dans un fichier commun sous `src/core/` (par exemple à côté des autres contrats de services de session), importé par `access/service.ts` et `backup/audit.ts`, pour qu'il n'y ait plus de redite ; passage borné nommé ; la coordination inscrira le contrat.
- **D8** : texte du point m4 de la relecture de la cinquième fuite, pour ta limite L4 : « m4 — identifiant connu de l'historique passé à une méthode d'élément. Pour un compte qui écrit sur tout l'espace sans le lire, un identifiant de connexion passé à `assistantFill.fill` est accordé (puis introuvable au gestionnaire), alors qu'un fantôme reçoit le refus « LIRE ». Garde `knownEntity`, `access/service.ts` l. 1146. Limite déjà écrite, sans droit en jeu. » Confirme ou corrige L4 en conséquence.

Règles communes (vague D-268, 2026-11-23) :
- Lis `CLAUDE.md`, puis ta fiche en entier. Fais seulement ce que demande cette relance ; un autre besoin va en « Demandes au coordinateur » de ta fiche, et tu continues.
- Travaille et pousse seulement sur ta branche (`git push -u origin claude/coord-fuites-d268`, jusqu'à 4 essais en cas d'erreur réseau ; vérifie ensuite par `git ls-remote` que la tête distante est la tienne). Commits en français, terminés par les deux lignes d'attribution de la session. Aucun identifiant de modèle dans le dépôt. Pas de `git stash`.
- Essais rouges d'abord (garde la sortie), puis verts ; au moins une mutation par point D12, D14 et D7, chacune tuée. `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps` et les essais touchés passent ; e2e seulement par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs` ; un seul vitest à la fois ; ni tolérance ni retentative.
- Ne touche jamais `.github/`, ni `docs/DECISIONS.md`, `docs/STATUS.md`, le registre des responsabilités, `docs/CONTRACTS.md`. Aucune exécution GitHub. Aucune dépendance nouvelle. Le produit ne lit jamais une variable d'environnement d'essai. Aucun rôle ni aucun droit ne change. Aucune décision métier : une question ouverte va en « Questions au propriétaire » avec ta proposition.
- Fin : journal de la fiche tenu (ce qui est fait point par point, fichiers, commandes et résultats réels, limites), puis push. N'annonce rien comme « vérifié » sans la sortie de la commande.

**Passages bornés nouveaux de la relance 2** *(numérotés par la session sur consigne d'ORCH : CH-181 et suivants ; CH-176 à CH-180 sont réservés à l'étape 4 de BAO-8.)*

- **CH-181** (D12) : `src/backend/modules/access/service.ts` — le cas `'finance.budget'` de `filterModuleView` et une aide privée nouvelle (budget recalculé sur les lignes lues par la fonction du noyau `computeBudget`), avec leurs imports ; rien d'autre.
- **CH-182** (D12, fichiers de BAO-8) : `src/core/finance/budget-outlook.ts` — seulement les phrases des explications `resources_cost` et `budget_complete` ; `docs/guide/06-risques-budget.md` — seulement la section « Coût des ressources au budget » ; `tests/integration/bao8-ressources.test.ts` — seulement l'essai « lecteur partiel (relance 1, m3) » ; `docs/chantiers/BAO-8-BUDGET-COMPLET.md` — seulement l'annonce P-6. Ces fichiers ne sont pas sur `3d92dad3` : ils viennent de `claude/bao-8-budget-complet`, fusionnée dans cette branche pour ce point (voir le journal).
- **CH-183** (D14) : `src/backend/api/dispatcher.ts` — seulement la ligne de la sortie d'erreur d'une erreur `INTERNAL` (l. 390 ou voisine). **Précision de la session** : les quatre autres lignes « [api] … » du même fichier (revalidation des droits, fin d'opération, contrôle d'accès, filtrage des droits) écrivaient la même erreur brute pour une panne traduite en `INTERNAL` ; elles sont corrigées par la même aide, dans le même passage (voir le journal).
- **CH-184** (D7) : `src/backend/modules/access/service.ts` — seulement le texte, les détails et la trace du refus « fichier source » (`check`, paramètres `sources`).
- **CH-185** (D5) : un fichier commun nouveau sous `src/core/` pour la clé et la forme du port `access.historyModuleRule` ; `src/backend/modules/access/service.ts` et `src/backend/modules/backup/audit.ts` — seulement l'import de ce fichier à la place de la redite. La coordination inscrira le contrat.
- **CH-186** (D12 et D7, ajouté par la session ; attentes d'essais existants, liste écrite au journal) : `tests/unit/bao8-ressources.test.ts` — la seule attente qui cite la phrase de `budget_complete` ; `tests/integration/acces-fuites-listes.test.ts` — les deux attentes qui constataient l'ancien budget d'un lecteur partiel (alertes du projet gardées, « LIMITE : totaux … du projet entier ») ; `tests/integration/access-review-r3.test.ts` — le texte attendu du refus « fichier source » ; `tests/unit-web/audit-identity-copies.test.ts` — l'attente `NOT_FOUND` d'un aperçu sur un projet non détenu, rouge depuis la fuite 2 de ce chantier (oubli trouvé au rejeu final, voir le journal). Aucun autre changement d'essai existant.

## Relance 3 (D-268, consignes d'ORCH)

*(Consignes de l'orchestrateur ORCH, relance 3 de la vague D-268, 2026-11-23, recopiées mot pour mot par la session. Tête de départ : `a8e2a6c5` (relance 2). Une relecture indépendante de la relance 2 tourne en parallèle : ce que les relances 1 et 2 ont fait n'est pas réécrit, sauf si un point ci-dessous l'exige.)*

Règle (ligne D-267 de `docs/DECISIONS.md`) : toute fuite se corrige maintenant, avec le choix prudent (ne rien révéler), sans changer aucun rôle ni aucun droit ; mode individuel inchangé. La relecture de ta relance 1 dit : points demandés conformes, aucun droit changé (balayage de 744 appels × 6 comptes), 15 mutations sur 17 tuées, mais un bloquant nouveau, antérieur à la relance.

- **B1 — `portfolio.overview`, colonne « Dernière activité », rend le dernier événement brut du projet.** `src/backend/modules/portfolio/service.ts` l. 279-292 (`lastEvents`, `MAX(seq)` sans filtre) et l. 586-589 ; filtre d'accès `src/backend/modules/access/service.ts` l. 2300-2318 (ligne rendue telle quelle si le compte lit tous les éléments et l'historique ; sinon seul le résumé est neutralisé, la date et l'auteur restent). Constat (compte « Tom », lecteur de tout l'espace sauf les connecteurs) : avant `"Modification du projet"` ; après une modification de la connexion par l'administrateur `"Connexion « Suivi-secret-2 » modifiée (nom)"` alors que `history.list limit 1` rend `22:project:updated` ; après un refus sur la connexion existante `"Refus : « Lire une connexion » (connectors.get) pour le compte « Tom »"`, inchangé après un refus fantôme. Correction prudente : la « Dernière activité » d'un compte est le dernier événement **que le filtre de l'historique lui garde** (même règle, une seule implémentation, CH-12) — date, auteur et résumé compris ; vérifie aussi l'export du portefeuille.
- **B2 — `PortfolioBudget.overrun` rendu à un lecteur partiel.** `filterPortfolioOverview` (`access/service.ts` l. 2317) remet à vide les alertes du budget d'un lecteur partiel, mais garde `overrun`, vrai dès qu'une ligne quelconque dépasse son prévu (`src/core/portfolio/indicators.ts` l. 350), ligne non lue comprise ; il est montré par la marque « Dépassement » (`IndicatorsPanel.tsx` l. 258), le filtre de priorité (l. 58) et l'export du portefeuille (`portfolio-print.ts` l. 58, « Oui / Non »). Vérifie d'abord par un essai si le budget du portefeuille d'un lecteur partiel est déjà recalculé sur les lignes lues ; si `overrun` compte une ligne non lue, corrige (recalcul sur les lignes lues, sinon `false`) — même famille que D12. Ne crée pas `paidOverrunToExplain` (réservé à une relance de BAO-8, CH-169 à CH-172).
- **D9 de ta relance 2 — totaux du budget gardés avec un point d'avancement.** Choix de la coordination : ta proposition (ces totaux gardés et la ligne d'écart du budget ne sont rendus qu'à un compte qui lit tout le projet : `finance.budget` et `items.list` accordés sans restriction ; un cliché ne se recalcule pas) — `src/backend/modules/reports/service.ts` l. 207 (`full()`) et l. 279 (`report.latest`) ; passage borné nommé sur ce fichier (chantier BAO-7, actif : écris l'annonce P-6 dans la fiche BAO-7). Retourne l'essai `it.fails` de `coord-d268-relance2-budget.test.ts` en essai vert ; vérifie aussi l'export du rapport (Word, diaporama) et l'encart météo s'ils montrent ces totaux.
- **m1** — `history.list({ entityId })` distingue un identifiant existant non lu (`[]`) d'un inexistant (`FORBIDDEN` « élément introuvable, ou que le compte ne lit pas ») pour un compte lecteur des seules actions d'Alpha avec l'historique (règle `src/core/access/catalog.ts` l. 289 ; résolution `access/service.ts` l. 706-707). Rends `[]` dans les deux cas (n'en fais pas une erreur de plus).
- **m3** — repli permissif du port du Journal : `src/backend/modules/backup/audit.ts` l. 836 et 862 (`NO_HISTORY_MODULE_RULE` rend « oui ») ; le port n'est inscrit qu'à la construction d'`AccessService` (l. 668), alors que le précédent (`src/backend/modules/resources/index.ts` l. 34-35) s'inscrit à `onSessionOpen`. Rends le repli **fermé** (sans règle inscrite en équipe, le Journal ne montre pas les événements de module) ou inscris le port à l'ouverture de session ; essaie l'ordre inverse.
- **m4** — deux trous d'essai (mutations qui survivent) : `includeIncomingLinks` oublié à la relecture des lots (`access/service.ts` l. 2800 environ) ; mémoire de Q1 commune à toutes les réunions (l. 2980 environ) : ajoute un essai avec deux réunions aux droits différents.
- **m5** — commentaire périmé `src/core/domain/history-page.ts` l. 3-7 (dit que le service borne avant le contrôle d'accès).
- **m6** — Q1 trop restrictif : un compte qui a `recordings.list` sans `recordings.meeting` ne voit plus les événements d'enregistrement d'une réunion, alors que `recordings.list` lui montre ces enregistrements. Garde ces événements si le compte lit les enregistrements de cette réunion **par l'une ou l'autre** méthode (jamais au-delà de ce qu'il lit).
- **Migration** (lu dans le code, non essayé) — `src/backend/modules/core/project-migration.ts` l. 365-368 compte tout événement du projet : un refus rendu neutre inscrit dans l'historique du projet rendrait-il une migration non annulable ? Essaie-le ; si oui, corrige (les refus ne comptent pas comme activité), passage borné nommé.
- **D11 (a) de ta relance 2** — corrige le commentaire d'`internalErrorData` (`src/backend/util/errors.ts` l. 9-12). D11 (b) (les 27 autres `console.error`) : écris-le comme limite, sans corriger.

Règles communes (vague D-268, 2026-11-23) :
- Lis `CLAUDE.md`, puis ta fiche en entier. Fais seulement ce que demande cette relance ; un autre besoin va en « Demandes au coordinateur » de ta fiche, et tu continues.
- Travaille et pousse seulement sur ta branche (`git push -u origin claude/coord-fuites-d268`, jusqu'à 4 essais en cas d'erreur réseau ; vérifie ensuite par `git ls-remote` que la tête distante est la tienne). Commits en français, terminés par les deux lignes d'attribution de la session. Aucun identifiant de modèle dans le dépôt. Pas de `git stash`.
- Essais rouges d'abord (garde la sortie), puis verts ; au moins une mutation par point B1, B2, D9, m1, m3, m6, chacune tuée. `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps` et les essais touchés passent ; e2e seulement par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs` ; un seul vitest à la fois ; ni tolérance ni retentative. Les deux essais `acces-fuites-listes` et `acces-fuites-balayage-complet` sont rouges sur ta branche pour la raison connue BAO-8-D9 (la coordination les a alignés ailleurs) : ne les touche pas, mais dis s'ils échouent pour une autre raison.
- Ne touche jamais `.github/`, ni `docs/DECISIONS.md`, `docs/STATUS.md`, le registre des responsabilités, `docs/CONTRACTS.md`. Aucune exécution GitHub. Aucune dépendance nouvelle. Le produit ne lit jamais une variable d'environnement d'essai. Aucun rôle ni aucun droit ne change. Aucune décision métier : une question ouverte va en « Questions au propriétaire » avec ta proposition.
- Fin : journal de la fiche tenu (ce qui est fait point par point, fichiers, commandes et résultats réels, limites), puis push. N'annonce rien comme « vérifié » sans la sortie de la commande.

**Passages bornés nouveaux de la relance 3** *(numérotés par la session sur consigne d'ORCH : CH-187 et suivants ; CH-169 à CH-180 sont pris par l'étape 4 de BAO-8, CH-181 à CH-186 par la relance 2. Un passage peut être précisé au journal si le code lu l'exige ; il n'est jamais élargi à un autre point.)*

- **CH-187** (B1) : `src/backend/modules/access/service.ts` — `filterPortfolioOverview` et son appel (cas `'portfolio.overview'`), plus une aide privée qui rend le dernier événement gardé par le filtre de l'historique ; `src/backend/modules/portfolio/service.ts` — seulement `lastEvents`, son appel et ce que la ligne « Dernière activité » en lit, si le filtre ne peut pas tout faire seul ; l'export du portefeuille seulement s'il lit la dernière activité par un autre chemin.
- **CH-188** (B2) : `src/backend/modules/access/service.ts` — dans `filterPortfolioOverview`, seulement le budget de la ligne d'un lecteur partiel (`overrun`) ; `src/backend/modules/portfolio/service.ts` — seulement le calcul du budget de la ligne, si `overrun` y compte une ligne non lue. Sans création de `paidOverrunToExplain`.
- **CH-189** (D9) : `src/backend/modules/reports/service.ts` (chantier BAO-7, actif) — seulement la condition de rendu des totaux gardés du budget (`full()`, l. 207 ou voisine) et de la ligne d'écart du budget (`report.latest`, l. 279 ou voisine), et les exports du rapport ou l'encart météo seulement s'ils montrent ces totaux par un autre chemin ; `docs/chantiers/` fiche de BAO-7 — seulement l'annonce P-6.
- **CH-190** (m1) : `src/backend/modules/access/service.ts` — seulement la résolution de la cible de `history.list({ entityId })` (l. 706-707 ou voisines) et le refus qui en découle.
- **CH-191** (m3) : `src/backend/modules/backup/audit.ts` — seulement le repli du port de la règle des événements de module (l. 836 et 862 ou voisines) ; `src/core/access/history-module-rule.ts` — seulement la valeur de repli ; `src/backend/modules/access/service.ts` ou son `index.ts` — seulement l'inscription du port.
- **CH-192** (m6) : `src/backend/modules/access/service.ts` — seulement la règle Q1 des événements d'enregistrement d'une réunion et sa mémoire (l. 2980 ou voisines). Les essais de m4 sont dans les fichiers attribués (`tests/integration/coord-d268-*.test.ts`).
- **CH-193** (m5 et D11 (a), commentaires seuls) : `src/core/domain/history-page.ts` l. 3-7 ; `src/backend/util/errors.ts` l. 9-12.
- **CH-194** (Migration, seulement si l'essai est rouge) : `src/backend/modules/core/project-migration.ts` — seulement le compte des événements d'activité (l. 365-368 ou voisines).
- **CH-195** (attentes d'essais existants, seulement si un rejeu en montre de rouges à cause d'un point ci-dessus ; liste écrite au journal avant de les modifier ; aucun autre changement d'essai).

## Relance 4 (D-268, consignes d'ORCH)

*(Consignes de l'orchestrateur ORCH, relance 4 de la vague D-268, 2026-11-23, recopiées mot pour mot par la session. Tête de départ : `ac83b084` (relance 3). Une relecture indépendante de la relance 3 tourne en parallèle : ce que les relances précédentes ont fait n'est pas réécrit, sauf si un point ci-dessous l'exige.)*

Règle (ligne D-267 de `docs/DECISIONS.md`) : toute fuite se corrige maintenant, avec le choix prudent (ne rien révéler), sans changer aucun rôle ni aucun droit ; mode individuel inchangé. La relecture de ta relance 2 dit : D12, D14, D5, D8 conformes, aucun droit changé (4 787 appels × 6 comptes identiques), mais un bloquant sur D7.

- **B1 (D7, bloquant de la relecture de la relance 2)** — le nombre d'avis `data.changed` et d'événements distingue encore « élément existant » de « identifiant inexistant » pour un refus « fichier source » : la clé de dédoublonnage des refus répétés (60 s, `recordDenial`, `access/service.ts` vers l. 1375) contient `objectId = <id>` pour un élément existant mais `unresolved = <chemin complet>` pour un identifiant inexistant (`src/core/access/targets.ts` l. 197 et 203-213). Constat (lecteur partiel, `backup.inspect` sur `<id>/a.docx` puis `<id>/b.docx`) : élément existant non lu `{avis:1, événements:1}`, identifiant inexistant `{avis:2, événements:2}`. Rends la clé indépendante de l'existence (même forme dans les deux cas), et essaie avec **deux fichiers du même dossier**, puis le numéro de l'événement suivant.
- **m1 (relecture r2)** — `docs/guide/06-risques-budget.md` l. 148-149 (« ces tableaux comptent toutes les lignes du projet, même celles qu'un compte d'équipe ne lit pas ») et l. 169 (« les totaux et les ventilations restent ceux du projet entier ») sont devenues fausses depuis D12 : corrige-les par un passage borné nommé (fichier de BAO-8 ; une session BAO-8 étape 4a travaille en ce moment sur ce guide : ne touche que ces deux phrases, et écris l'annonce P-6 dans la fiche BAO-8).
- **m2 (relecture r2) — même famille que D12** : (a) `portfolio.overview` garde `budget.planned`, `committed`, `actual` du projet entier pour un lecteur partiel, seules les alertes étant retirées (`access/service.ts` vers l. 2349) : essaie-le, et si c'est le cas, rends au lecteur partiel les montants recalculés sur les lignes qu'il lit (même calcul, une seule implémentation) ; (b) `baselines.compare` rend le coût prévu du projet entier à tout compte qui a `finance.budget` (`src/backend/modules/core/handlers.ts` l. 269-275) : même traitement ; (c) le commentaire « agrégats gardés » (`access/service.ts` l. 1652) n'est plus vrai pour le budget : corrige-le.
- **m3 (relecture r2)** — D14 : quatre des cinq lignes « [api] … » changées n'ont aucun essai (une mutation qui remet l'erreur brute sur la ligne « contrôle d'accès » survit) : ajoute les essais.
- **m4 (relecture r2)** — D14 : le code système (`code` d'une erreur) part tel quel à la sortie d'erreur (`dispatcher.ts` l. 60-62), alors que le journal technique le filtre par motif : applique le même filtre.
- **m5 (relecture r2)** — D12 : la recette d'appel de `computeBudget` est recopiée (`access/service.ts` vers l. 2147, contre `finance/service.ts` l. 52) : si c'est simple, fais-en une seule fonction partagée ; sinon écris la limite et un essai qui rougit si les deux divergent.
- **m6 (relecture r2)** — un point d'avancement créé par un lecteur partiel garde ses totaux partiels (2 000 / 500 / 100), ensuite montrés aux lecteurs complets comme totaux du budget, sans mention : avec ton D9 de la relance 3, dis à l'écran et à l'export (sans rien révéler) que les totaux d'un point sont ceux que son auteur lisait, ou garde avec le point l'indication « totaux partiels » ; choisis le plus simple, sans question au propriétaire.
- **Mutation qui survit (relecture r2, D12a)** — explications d'origine gardées seulement pour un appel imbriqué (tableau de bord, point) : ajoute l'essai qui la tue.
- **D13 (ta relance 3)** — aligne `tests/integration/acces-fuites-listes.test.ts` l. 246 sur la conséquence voulue de B1 (le dernier événement que l'historique garde à ce compte), par un passage borné nommé ; ne touche pas les deux autres échecs connus BAO-8-D9 de ce fichier et du balayage.
- **D16 (b) (ta relance 3)** — essaie si les autres événements que le module `access` inscrit sur un projet (attributions de portée « projet »…) rendent une migration non annulable ; si oui, corrige comme pour les refus ; sinon écris le constat.

Règles communes (vague D-268, 2026-11-23) :
- Lis `CLAUDE.md`, puis ta fiche en entier. Fais seulement ce que demande cette relance ; un autre besoin va en « Demandes au coordinateur » de ta fiche, et tu continues.
- Travaille et pousse seulement sur ta branche (`git push -u origin claude/coord-fuites-d268`, jusqu'à 4 essais en cas d'erreur réseau ; vérifie ensuite par `git ls-remote` que la tête distante est la tienne). Commits en français, terminés par les deux lignes d'attribution de la session. Aucun identifiant de modèle dans le dépôt. Pas de `git stash`.
- Essais rouges d'abord (garde la sortie), puis verts ; au moins une mutation par point B1, m2, m3, m4, m6, chacune tuée. `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps` et les essais touchés passent ; e2e seulement par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs` ; un seul vitest à la fois ; ni tolérance ni retentative.
- Ne touche jamais `.github/`, ni `docs/DECISIONS.md`, `docs/STATUS.md`, le registre des responsabilités, `docs/CONTRACTS.md`. Aucune exécution GitHub. Aucune dépendance nouvelle. Le produit ne lit jamais une variable d'environnement d'essai. Aucun rôle ni aucun droit ne change. Aucune décision métier : une question ouverte va en « Questions au propriétaire » avec ta proposition.
- Fin : journal de la fiche tenu (ce qui est fait point par point, fichiers, commandes et résultats réels, limites), puis push. N'annonce rien comme « vérifié » sans la sortie de la commande.

**Passages bornés nouveaux de la relance 4** *(numérotés par la session sur consigne d'ORCH : CH-196 et suivants ; CH-169 à CH-195 sont pris. Un passage peut être précisé au journal si le code lu l'exige ; il n'est jamais élargi à un autre point.)*

- **CH-196** (B1) : `src/backend/modules/access/service.ts` — seulement la clé de dédoublonnage des refus répétés (`recordDenial`, l. 1375 ou voisine) et ce qui la nourrit pour un refus « fichier source » ; `src/core/access/targets.ts` — seulement la forme de la cible d'un chemin de fichier (l. 197 et 203-213), si la clé ne peut pas être rendue indépendante de l'existence dans le service seul.
- **CH-197** (m1, fichiers de BAO-8) : `docs/guide/06-risques-budget.md` — seulement les deux phrases citées (l. 148-149 et l. 169) ; `docs/chantiers/BAO-8-BUDGET-COMPLET.md` — seulement l'annonce P-6.
- **CH-198** (m2) : `src/backend/modules/access/service.ts` — dans `filterPortfolioOverview`, seulement le budget de la ligne d'un lecteur partiel (l. 2349 ou voisine), et le commentaire « agrégats gardés » (l. 1652 ou voisine) ; `src/backend/modules/portfolio/service.ts` — seulement le calcul du budget de la ligne, si les montants y comptent une ligne non lue ; `src/backend/modules/core/handlers.ts` — seulement le coût prévu de `baselines.compare` (l. 269-275 ou voisines), ou son filtre dans `access/service.ts` (cas `'baselines.compare'`).
- **CH-199** (m4) : `src/backend/api/dispatcher.ts` — seulement le code système écrit sur la sortie d'erreur (l. 60-62 ou voisines). Les essais de m3 sont dans les fichiers attribués.
- **CH-200** (m5) : `src/backend/modules/access/service.ts` — seulement l'appel de `computeBudget` de l'aide de D12 (l. 2147 ou voisine) ; `src/backend/modules/finance/service.ts` — seulement l'appel de `computeBudget` (l. 52 ou voisine) ; un fichier commun sous `src/core/finance/` pour la fonction partagée, si c'est simple.
- **CH-201** (m6) : `src/backend/modules/reports/service.ts` (chantier BAO-7) — seulement l'indication gardée avec le point ou rendue avec ses totaux ; l'écran du point et les exports du rapport — seulement la mention ; fiche de BAO-7 — seulement l'annonce P-6. Précisé au journal selon le choix fait.
- **CH-202** (D13) : `tests/integration/acces-fuites-listes.test.ts` — seulement l'attente de la l. 246.
- **CH-203** (D16 (b), seulement si l'essai est rouge) : `src/backend/modules/core/project-migration.ts` — seulement le compte des événements d'activité.
- **CH-204** (attentes d'essais existants, seulement si un rejeu en montre de rouges à cause d'un point ci-dessus ; liste écrite au journal avant de les modifier ; aucun autre changement d'essai).

## Relance 5 (D-268, consignes d'ORCH)

*(Consignes de l'orchestrateur ORCH, relance 5 de la vague D-268, 2026-11-23, recopiées mot pour mot par la session. Tête de départ : `d7e53d70` (relance 4).)*

Règle (ligne D-267 de `docs/DECISIONS.md`) : toute fuite se corrige maintenant, avec le choix prudent (ne rien révéler), sans changer aucun rôle ni aucun droit ; mode individuel inchangé. **Une règle de fonctionnement qui n'est pas une fuite ne se change pas sans décision du propriétaire** ; le sujet « équipe et droits » est renvoyé à la fin (D-259). La relecture de ta relance 4 dit : B1, m3, m4, m5, D12a, D13 conformes, aucun droit changé (4 662 décisions × 8 comptes identiques), 12 mutations sur 12 tuées, mais deux fuites de montants à fermer.

- **Bq1 — coût prévu d'une référence (m2 (b)) : une ligne non lue, une fois supprimée, se lit par les écarts.** `src/backend/modules/access/service.ts` l. 1789 décide « lit tout » sur les éléments vivants du jour (`readsAllLiveItems`). Scénario : référence prise avec la ligne « Matériel » cachée, puis ligne supprimée ; les trois lecteurs partiels (par objet, par objet avec `items.list`, par règle) reçoivent `budget.baseline` 3 000 / 8 277 / 433, `current` 2 000 / 500 / 100, écarts −1 000 / −7 777 / −333 — les montants de la ligne jamais lue — alors que leur liste `removed` est vide. Décide avec les éléments supprimés compris (comme `readsAllItems(…, true)` l. 1640 et 1770), et essaie ce scénario ; corrige ta limite L9 en conséquence (et écris-y l'indice d'existence : `budget: null` avec `budgetCaptured: true` apprend qu'au moins un élément échappe au compte — même nature que le refus « ne les voit pas tous », acceptable, à écrire).
- **Bq2 — totaux gardés d'un point rendus à un lecteur partiel qui a `items.list`.** `src/backend/modules/reports/service.ts` l. 165-167 : `readsStoredBudget` teste « Lire le budget » et `items.list` à blanc, pas « lit chaque élément ». Compte : groupes `projects` et `finance`, capacité `items.list` sur l'espace, lecture de la seule ligne « Licences » (par objet ou par règle) : son `finance.budget` rend 2 000 / 500 / 100, mais pour un point créé par l'administrateur il reçoit 3 000 / 8 277 / 433 par `report.latest`, `report.get`, le Word et le diaporama. Corrige : ces totaux gardés ne sont rendus qu'à un compte qui lit tout le projet (chaque élément vivant, même règle que Bq1).
- **m1 (relecture r4) — m6 incomplet** : `reports/service.ts` l. 176 garde `scope: null` dès que `items.list` est accordé, et la mention (l. 293) suit `cur.scope !== null` ; un auteur partiel qui a `items.list` (configuration du compte « Basile » de ton essai D12a) crée un point à 2 000 / 500 / 100 sans mention. La portée doit suivre ce que l'auteur lit vraiment.
- **D16 (b) de ta relance 4 — à retirer (choix de la coordination).** `src/backend/modules/core/project-migration.ts` l. 374 (`NOT IN ('access_denial', 'access_assignment')`) change une règle de fonctionnement (« annulable tant que rien n'a été fait dans le projet ») sur un geste volontaire d'administration ; ce n'est pas une fuite. Remets `access_assignment` dans le compte (garde l'exclusion des seules traces `access_denial`, qui ne sont pas des gestes), garde ton essai comme **constat** (une attribution de rôle de portée projet rend la migration non annulable, comme un changement de propriétaire `access.owner_changed`, l. 5299-5303), et écris la question en « Questions au propriétaire » pour le sujet « équipe et droits » (à la fin), avec une proposition et un exemple simple. Corrige le constat faux du journal (trois sortes d'événements du module `access` sur un projet, pas deux).
- **m4 (relecture r4)** — commentaire de `filterResult` (`access/service.ts` l. 1460-1461, « les agrégats… restent ceux du projet entier ») : faux pour le budget et la charge, corrige-le.
- **m5 (relecture r4)** — points d'ancienne forme (`storedSnapshot`, `reports/service.ts` l. 106-109, portée `[]`) : ils reçoivent la mention même si l'auteur lisait tout ; si c'est simple, ne mets la mention que quand la portée est connue et partielle ; sinon écris la limite.
- **Restes de la relecture de ta relance 3** : **m2** coût de B1 (`lastKeptEvents`, `access/service.ts` l. 2855-2865) : pour un compte à qui l'historique ne garde rien, tout l'historique du projet est relu par lots de 500 à chaque recalcul du portefeuille (544 ms pour 20 000 événements) — ajoute le raccourci sans rien révéler (ne rien lire si le compte n'a aucune lecture d'historique sur le projet et ne détient pas de copie) et un essai de durée raisonnable ; **m3** essai « compte absent ou désactivé : refus ordinaire » pour `history.list({ entityId })` (`access/service.ts` l. 1287, mutation qui retire `account?.active` survit) ; **m4** essais directs des replis neutres de `describeEvent` (`src/backend/modules/portfolio/service.ts` l. 497-540).
- **D17 (ta relance 4)** : les attentes `tests/integration/connectors-acces-realignement.test.ts` l. 204 et l. 388 sont déjà alignées dans l'intégration par la coordination (refus neutre, `c6301f30`) ; ne les touche pas.

Règles communes (vague D-268, 2026-11-23) :
- Lis `CLAUDE.md`, puis ta fiche en entier. Fais seulement ce que demande cette relance ; un autre besoin va en « Demandes au coordinateur » de ta fiche, et tu continues.
- Travaille et pousse seulement sur ta branche (`git push -u origin claude/coord-fuites-d268`, jusqu'à 4 essais en cas d'erreur réseau ; vérifie ensuite par `git ls-remote` que la tête distante est la tienne). Commits en français, terminés par les deux lignes d'attribution de la session. Aucun identifiant de modèle dans le dépôt. Pas de `git stash`.
- Essais rouges d'abord (garde la sortie), puis verts ; au moins une mutation par point Bq1, Bq2, m1 et le raccourci de m2, chacune tuée. `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps` et les essais touchés passent ; e2e seulement par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs` ; un seul vitest à la fois ; ni tolérance ni retentative.
- Ne touche jamais `.github/`, ni `docs/DECISIONS.md`, `docs/STATUS.md`, le registre des responsabilités, `docs/CONTRACTS.md`. Aucune exécution GitHub. Aucune dépendance nouvelle. Le produit ne lit jamais une variable d'environnement d'essai. Aucun rôle ni aucun droit ne change. Aucune décision métier : une question ouverte va en « Questions au propriétaire » avec ta proposition.
- Fin : journal de la fiche tenu (ce qui est fait point par point, fichiers, commandes et résultats réels, limites), puis push. N'annonce rien comme « vérifié » sans la sortie de la commande.

**Passages bornés nouveaux de la relance 5** *(numérotés par la session sur consigne d'ORCH : CH-205 et suivants ; CH-169 à CH-204 sont pris. Un passage peut être précisé au journal si le code lu l'exige ; il n'est jamais élargi à un autre point.)*

- **CH-205** (Bq1) : `src/backend/modules/access/service.ts` — seulement la décision « lit tout » du cas `'baselines.compare'` du filtre (l. 1789 ou voisine) et son commentaire.
- **CH-206** (Bq2, m1 et m5 de la relecture r4) : `src/backend/modules/reports/service.ts` (chantier BAO-7) — seulement `readsStoredBudget` (l. 165-167), la portée gardée avec le cliché à la création (l. 176 et l'appel de `create`), la condition de la mention (l. 293) et la lecture d'un point d'ancienne forme (`storedSnapshot`, l. 106-109), avec une aide privée de décision à blanc si elle est nécessaire ; fiche de BAO-7 — seulement l'annonce P-6.
- **CH-207** (D16 (b), retrait) : `src/backend/modules/core/project-migration.ts` — seulement le compte des événements d'activité (l. 374) et son commentaire.
- **CH-208** (m4 de la relecture r4) : `src/backend/modules/access/service.ts` — seulement le commentaire de `filterResult` (l. 1460-1461).
- **CH-209** (m2 de la relecture r3) : `src/backend/modules/access/service.ts` — seulement `lastKeptEvents` (l. 2855-2865 de la relecture, l. 2880-2890 sur `d7e53d70`) et, si nécessaire, une aide privée du raccourci.
- **CH-210** (attentes d'essais existants, seulement si un rejeu en montre de rouges à cause d'un point ci-dessus ; liste écrite au journal avant de les modifier ; aucun autre changement d'essai). Les essais de m3 et m4 de la relecture r3 sont dans les fichiers attribués (`tests/integration/coord-d268-*.test.ts`) ; `tests/integration/connectors-acces-realignement.test.ts` n'est pas touché (D17).

## Demandes au coordinateur

- **D1 (fuites 2 et 4, CH-166) — attentes d'essais existants qui dépassent « message et détails »**. Quatre attentes changées ne sont
  pas un texte de refus ; chacune est la conséquence directe d'une règle écrite de la fiche, et la suite ne pouvait pas rester rouge.
  À valider par la coordination (détail au journal de la fuite 4) : *(Session COORD-FUITES-D268.)*
  1. `copies-titulaire.test.ts` : code `NOT_FOUND` devenu `FORBIDDEN` « LIRE » pour une écriture d'espace sur un élément introuvable (B3) ;
  2. `access-sources.test.ts` : `connectors.update` sur une connexion inexistante, par un compte qui ne lit pas tout l'espace : `FORBIDDEN`
     « LIRE » au lieu de « introuvable » (B3) ; le contrôle du fichier source reste prouvé par les cinq autres méthodes ;
  3. `access-review-r2.test.ts` : un événement de moins dans l'historique du projet pour un lecteur qui n'administre pas (R1 : refus
     marqué neutre retiré) ;
  4. `sec2c-journal.test.ts` : le refus rendu neutre n'est plus au Journal d'un lecteur du projet (R1, CH-168) ; l'administrateur le garde.
- **D2 (CH-168)** — le passage conditionnel sur `src/backend/modules/backup/audit.ts` a servi (essai d'observation rouge : le Journal
  montrait le refus marqué à un lecteur de tout le projet). Une ligne ajoutée dans `AccountJournal.shown`. L'annonce P-6 à la fiche SEC
  et l'inscription au registre restent à faire par la coordination (fichiers hors de mes attributions). *(Session COORD-FUITES-D268.)*
- **D3 (limite de la fuite 2, hors passage)** — le noyau vérifie l'existence du projet avant la décision d'une écriture de service : un
  parcours réel sur un projet inexistant y rend « introuvable », pas le refus fantôme. Corriger demanderait un passage sur
  `src/backend/modules/core/**`. *(Session COORD-FUITES-D268.)*
- **D4 (fuite 5, hors du passage CH-167)** — trois endroits gardent l'écart, parce que le passage ne couvre que le cas `default` :
  (a) le raccourci de `filterHistoryEvents` pour un compte qui lit tout élément et toute fiche de l'espace (il ne passe pas par
  `elementEvents`) : ce compte voit encore les événements d'un module qu'il ne lit pas ; (b) le Journal (`backup/audit.ts`), qui
  applique sa propre copie de la règle ; (c) les événements rattachés à une réunion par `meetingId` (voir la question Q1).
  Un passage sur ces lignes est à décider par la coordination. *(Session COORD-FUITES-D268.)*

- **D4, suite (relance 1)** — (a) et (b) corrigés (CH-174 pour le Journal), (c) tranché par la coordination (Q1) et appliqué ; voir
  le journal de la relance 1. *(Session COORD-FUITES-D268, relance 1.)*
- **D5 (relance 1, D4 (b)) — emplacement commun de la clé du port**. Le Journal demande la règle des événements de module à
  l'historique par un service de session (`access.historyModuleRule`, inscrit par `AccessService` à sa construction ; précédent :
  `RESOURCE_ASSIGNMENTS_SERVICE`). La règle n'a qu'une implémentation (`moduleEventReader`, `access/service.ts`) ; mais la **clé**
  et la **forme** du port sont redites dans `backup/audit.ts` (l'import entre modules est interdit, et aucun fichier commun n'est
  dans mes passages). Demande : un emplacement commun (par exemple sous `src/core/`), ou une exception nominative de
  `lint:boundaries`. Restent aussi à la coordination : l'annonce P-6 à la fiche SEC (CH-174) et l'inscription de CH-173 à CH-175 au
  registre. *(Session COORD-FUITES-D268, relance 1.)*
- **D6 (relance 1) — trois essais existants changés hors de `coord-d268-*`**, à valider : (1) `tests/integration/acces-historique-lecture.test.ts`
  (compte « Sec », demandé par Q1 ; compte « SecEnr » ajouté pour garder la preuve inverse) ; (2) `tests/integration/copies-titulaire.test.ts`
  (titre) et `tests/integration/access-sources.test.ts` (vraie connexion), demandés par m8 ; (3) **`tests/e2e/sec2c-journal.spec.ts`,
  non demandé** : cet e2e était rouge sur l'application construite (il attendait « Projet caché » dans la réponse rendue à Bob, que
  la fuite 4 rend neutre ; il n'avait pas été rejoué avec la fuite 4 — son pendant d'intégration `sec2c-journal.test.ts` avait été
  adapté, demande D1 point 4). Je l'ai adapté de la même façon (réponse neutre à Bob, son refus absent du Journal de Léa, motif réel
  gardé pour l'administrateur) et j'y ai ajouté un refus ordinaire de Rémi pour garder à l'écran la preuve du motif neutre. Hypothèse
  (non vérifiée par un rejeu sur `14bbdd42`) : il était déjà rouge avant la relance 1. *(Session COORD-FUITES-D268, relance 1.)*
- **D7 (relance 1, observé en lisant le code, non essayé, hors des points demandés)** — le refus « fichier source » d'une méthode
  qui copie un fichier (`check`, paramètres `sources`) dit « le projet « … » » quand l'élément du chemin existe et « l'espace
  (fichier sans élément connu …) » sinon : même sorte d'écart que m10, sur un autre texte. À décider par la coordination.
  *(Session COORD-FUITES-D268, relance 1.)*
- **D8 (relance 1)** — texte du point m4 de la relecture à transmettre, pour confirmer ou corriger la limite L4.
  *(Session COORD-FUITES-D268, relance 1.)*

- **Suites de la relance 2** *(Session COORD-FUITES-D268, relance 2.)* :
  - **D5 — fait** : fichier commun `src/core/access/history-module-rule.ts` (CH-185) ; reste à la coordination : inscrire ce
    contrat (registre, `docs/CONTRACTS.md`) et les passages CH-181 à CH-186.
  - **D7 — fait** (CH-184). **D8 — fait** : L4 corrigée et constatée par un essai.
- **D9 (relance 2, trouvé en vérifiant `reports/service.ts` pour D12) — fuite confirmée, hors de mes passages : totaux du budget
  gardés avec un point d'avancement.** `report.create` lit bien `finance.budget` sous les droits du compte (l. 430) : un point créé
  par un lecteur partiel garde les totaux recalculés (essai vert). Mais les totaux **gardés** avec le point sont ensuite rendus tels
  quels à tout compte qui a « Lire le budget » (`reports/service.ts` l. 207, `full()` ; et l. 279, ligne d'écart du budget de
  `report.latest`) : un point créé par un lecteur complet montre 3 000 / 8 277 / 433 au lecteur partiel qui ne lit que « Licences ».
  Essai d'observation gardé en échec attendu (`it.fails`, `coord-d268-relance2-budget.test.ts`). Fichier du chantier BAO-7 (actif).
  **Proposition (choix prudent)** : ne rendre ces totaux gardés (et la ligne d'écart) qu'à un compte qui lit tout le projet —
  `this.may('finance.budget', …) && this.may('items.list', …)` aux deux lignes ; un cliché ne se recalcule pas. À décider et à
  attribuer par la coordination (passage sur `src/backend/modules/reports/service.ts`). *(Session COORD-FUITES-D268, relance 2.)*
- **D10 (relance 2, constat sur la branche de BAO-8, hors de mes points)** — deux essais existants sont **rouges sur la tête de
  BAO-8 seule** (`7202bcd`, rejoués dans une copie de travail à part, sans mes changements), donc aussi sur ma branche depuis la
  fusion : `tests/integration/acces-fuites-listes.test.ts` (« mode individuel, administrateur, lecteur de tout l'espace et lecteur
  de chaque objet : réponses inchangées ») et `tests/integration/acces-fuites-balayage-complet.test.ts` (« aucune réponse ne nomme
  un objet illisible… »). Cause lue dans la sortie : `outlook.resources` de `finance.budget` (étape 3 de BAO-8) dépend du droit des
  taux — « non calculé (aucun taux) » en mode individuel contre « non montré (droit) » en équipe — alors que ces essais comparent
  les deux réponses mot pour mot. Je n'y ai pas touché (essais de UC08/SEC, cause chez BAO-8). *(Session COORD-FUITES-D268, relance 2.)*
- **D11 (relance 2, D14, hors passage)** — (a) le commentaire d'`internalErrorData` (`src/backend/util/errors.ts` l. 9-12) dit
  encore que le message natif « reste au journal du poste (`console.error` à l'appelant) » : faux pour le dispatcher depuis D14 ;
  (b) 27 autres `console.error` existent sous `src/backend` et `src/main` hors du dispatcher ; plusieurs écrivent une erreur brute
  (`[extensions]`, `[access] trace du refus impossible`, `[hosting]`…) : non regardés un à un, hors de la demande ; (c) depuis D14,
  le message d'origine d'une panne n'est plus écrit nulle part (ni sortie d'erreur, ni journal technique) : le diagnostic d'une
  panne ne dispose plus que de la méthode et du code système — conséquence voulue du choix prudent, à connaître.
  *(Session COORD-FUITES-D268, relance 2.)*
- **D12 de cette fiche (relance 2) — fusion de la branche de BAO-8.** Les fichiers que le point D12 d'ORCH demande de modifier
  n'existaient pas sur `3d92dad3` : j'ai fusionné `origin/claude/bao-8-budget-complet` (`7202bcd`, fusion sans conflit) dans
  `claude/coord-fuites-d268`. Ma branche contient donc l'étape 3 de BAO-8 et sa relance 1 : à intégrer **après ou avec** BAO-8 ; si
  BAO-8 avance encore (étape 4, CH-176 à CH-180), les quatre fichiers de CH-182 et CH-186 peuvent entrer en conflit.
  *(Session COORD-FUITES-D268, relance 2.)*

- **Suites de la relance 3** *(Session COORD-FUITES-D268, relance 3.)* :
  - **D9 — fait** (CH-189, annonce P-6 écrite dans la fiche BAO-7). **D11 (a) — fait** ; **D11 (b)** : limite L6.
  - **D13 (B1) — `tests/integration/acces-fuites-listes.test.ts` est rouge pour une raison nouvelle.** L'essai « lecteur des
    modules sans les types concernés… » attend l. 246 `row.lastActivity?.summary` = « Activité enregistrée (détail réservé aux
    lecteurs de l'historique du projet) » ; depuis B1 il reçoit « Création : D-2 « Décision lisible ajoutée » » (le dernier
    événement que l'historique garde à ce compte, qui lit cette décision et son historique). Je n'ai pas touché ce fichier
    (consigne). À aligner par la coordination : attendre le résumé du dernier événement gardé. L'autre essai rouge du même
    fichier et `acces-fuites-balayage-complet` échouent pour la seule raison connue (BAO-8-D9 : « non calculé (aucun taux) »
    contre « non montré (droit) ») — pour le balayage, seule la première attente rouge est connue, l'essai s'arrête là.
  - **D14 (contrats et inscriptions)** — à inscrire par la coordination (registre, `docs/CONTRACTS.md`) : (a) le port nouveau
    `access.historyLastKept` (`src/core/access/history-last-kept.ts`, fourni par `access`, lu par `portfolio`) ; (b) le port
    `access.historyModuleRule` change de forme interne (une case `{ rule }` lue par `historyModuleRuleOf` et remplie par
    `provideHistoryModuleRule` ; `NO_HISTORY_MODULE_RULE` est remplacé par `CLOSED_HISTORY_MODULE_RULE`) ; (c) les passages
    CH-187 à CH-195 ; (d) les annonces P-6 que je n'ai pas écrites, faute de consigne : module `portfolio` (CH-187), noyau
    `core/project-migration.ts` (CH-194), fiche SEC pour `backup/audit.ts` (CH-191). Seule l'annonce à BAO-7 était demandée.
  - **D15 (passages précisés par la session, à valider)** — CH-187 : le port a demandé un fichier nouveau sous `src/core/access/`
    (non nommé dans le passage écrit au départ) ; CH-191 : le fichier commun du port reçoit la case et ses deux fonctions, pas
    seulement « la valeur de repli » ; CH-188 n'a pas servi (B2 : rien à corriger) ; CH-195 a servi pour six fichiers d'essais
    existants (listes au journal).
  - **D16 (observé, hors des points demandés, non corrigé)** — (a) `src/core/domain/history-page.ts` : le mode `local` (compte qui
    ne lit pas tout le projet) n'affirme jamais « fin » et ne propose pas de page plus ancienne ; depuis la page complétée (relance
    1, B1) cette prudence n'est plus nécessaire — l'écran pourrait paginer pour tous. Seul le commentaire est corrigé (m5).
    (b) Migration : seules les traces `access_denial` sont sorties du compte d'activité ; les autres événements que le module
    `access` inscrit sur un projet (attributions de portée « projet »…) comptent toujours — non essayé.

- **Suites de la relance 4** *(Session COORD-FUITES-D268, relance 4.)* :
  - **D13 — fait** (CH-202). **D16 (b) — confirmé et corrigé** (CH-203) ; D16 (a) reste ouvert. *(Relance 5 : la correction de
    D16 (b) est retirée, l'essai est gardé comme constat, la question est posée au propriétaire — Q2.)*
  - **D17 (trouvé au rejeu, antérieur à la relance 4, non corrigé)** — `tests/integration/connectors-acces-realignement.test.ts`
    a deux essais rouges (« C étendue (Alpha et Beta)… » l. 204 et « cas négatif… » l. 388) : ils attendent l'ancien texte d'un
    refus (« seule une permission sur tout l'espace s'applique », « sur le projet « Beta » ») et reçoivent le refus neutre de la
    fuite 4 (« élément introuvable, ou que le compte « Bob » ne lit pas »). **Rejoué sur `ac83b084` dans une copie de travail à
    part : mêmes deux échecs** — oubli d'une relance précédente de ce chantier (ce fichier n'était dans aucun rejeu), pas un effet
    de la relance 4. Hors de CH-204 (qui ne couvre que les points de cette relance) : à aligner par la coordination ou par un
    passage nommé (attendre le texte neutre).
  - **D18 (inscriptions)** — à inscrire par la coordination : passages CH-196 à CH-204 ; fichier nouveau
    `src/core/finance/project-budget.ts` (`projectBudget`, lu par `finance` et `access`) ; annonces P-6 non écrites faute de
    consigne : noyau (`core/project-migration.ts`, CH-203 ; `api/dispatcher.ts`, CH-199), module `finance` (CH-200). Écrites :
    BAO-8 (m1) et BAO-7 (m6).
  - **D19 (passages précisés par la session, à valider)** — CH-196 : la clé « chemin demandé » vaut aussi pour le refus neutre
    d'une méthode à cible « chemin » (`shell.openPath`, `shell.showItemInFolder`, `documents.inspectFile`, m10 de la relance 1) :
    l'essai y montrait le même écart (1 contre 2) ; `src/core/access/targets.ts` n'est pas touché. CH-198 : m2 (b) est fait dans le
    filtre d'accès (cas `'baselines.compare'`), `core/handlers.ts` et `portfolio/service.ts` ne sont pas touchés. CH-201 :
    `src/core/reports/report-values.ts` (`budgetGapLine`, fichier de BAO-7) reçoit le paramètre de la mention ; ni écran ni export
    touchés (ils lisent cette ligne). CH-204 a servi pour un fichier (`baselines-cost.test.ts`, voir le journal).
  - **D20 (m5, hors passage)** — troisième copie de la recette dans `core/baselines.ts` (limite L12) : à remplacer par
    `projectBudget` par le responsable du noyau.
  - **D21 (m6, hors passage)** — `docs/guide/15-communications.md` l. 289 ne dit pas la mention nouvelle de la ligne du budget
    d'un point (fichier de BAO-7, annonce écrite dans sa fiche).
  - **D22 (observé)** — `tests/integration/bao4-temps.test.ts` (« Journal : une ligne par enregistrement… ») a échoué une fois
    au rejeu large : il cherche « 3.75 » dans l'événement sérialisé, date comprise, et l'heure de l'événement valait
    « …17:08:23.757Z ». Vert au rejeu suivant du fichier seul. Essai fragile de BAO-4 (une fois sur quelques centaines), sans
    rapport avec la relance ; non touché.

- **Suites de la relance 5** *(Session COORD-FUITES-D268, relance 5.)* :
  - **D16 (b) — correction retirée** (CH-207), essai gardé comme constat, question Q2 posée. **D17** : non touché (consigne).
  - **D23 (constat fait en écrivant les essais de Bq2 et m1, non corrigé : aucun droit ne change)** — le compte de Bq2 et de m1
    (groupes `projects` et `finance`, capacité `items.list` sur l'espace, lecture de la seule ligne « Licences » par objet ou par
    règle) reçoit par `items.list({ projectId })` **les deux lignes du budget avec leurs valeurs** (« Matériel » : prévu 1 000,
    engagé 7 777, réalisé 333) : la capacité `items.list` accordée sur l'espace rend la liste entière, alors que `items.get`
    de « Matériel » lui est refusé et que `finance.budget` lui rend 2 000 / 500 / 100. Les totaux gardés d'un point lui sont
    maintenant refusés (Bq2), mais ce compte lit déjà ces montants par la liste — et le cliché des éléments d'un point
    (`report.get`, champ `snapshot`) lui rend « Matériel », puisqu'il suit cette liste. C'est un droit accordé (la capacité
    est donnée par l'administrateur), pas une réponse qui dépasse un droit : à regarder avec le sujet « équipe et droits »
    (D-259) — la liste des éléments doit-elle suivre la lecture de chaque élément ? Essai qui le constate :
    `coord-d268-relance5-budget.test.ts` (Bq2, attente sur `items.list`).
  - **D24 (inscriptions)** — à inscrire par la coordination : passages CH-205 à CH-210 ; annonces P-6 non écrites faute de
    consigne : noyau (`core/project-migration.ts`, CH-207). Écrite : BAO-7 (CH-206). Aucun contrat nouveau, aucun port nouveau.
  - **D25 (passages précisés par la session, à valider)** — CH-206 : une aide privée nouvelle `readsEachItem` dans
    `reports/service.ts` (décisions à blanc d'`items.get`, comme les aides `reads.ts` des modules `portfolio`, `imports`,
    `extensions`, `timesheets` : une copie de plus de la même recette, faute d'emplacement commun — demande déjà écrite dans
    `portfolio/reads.ts`). CH-209 : une aide privée nouvelle `keepsNoHistoryOf` dans `access/service.ts`. CH-210 n'a pas servi.
  - **D26 (m2 de la relecture r3, hors passage)** — `completedHistoryPage` (`history.list` direct) garde la relecture par lots
    pour un compte à qui rien n'est gardé : le raccourci n'est posé que sur le chemin du portefeuille, comme demandé.

## Questions au propriétaire

(aucune au moment A : règle des fuites de D-267 ; choix prudent « ne rien révéler » ; les choix d'ORCH sont marqués comme tels.)

- **Q1 (fuite 5, posée par la session)** — Un compte lit une réunion, mais pas les enregistrements. Aujourd'hui, l'historique du
  projet lui montre qu'un enregistrement de cette réunion existe (événement rattaché à la réunion). C'est une règle déjà en place
  (`uc08-HIST` ; l'aperçu des permissions dit aussi qu'une permission limitée à une réunion couvre ses enregistrements) et un essai
  existant la garde (`acces-historique-lecture`, compte « Sec »). La règle R4 de cette fiche, lue à la lettre, la retirerait.
  **Proposition de la session** : ne rien changer (l'événement suit la lecture de la réunion), ce que le code livré fait ; l'autre
  choix (le retirer sans la lecture des enregistrements) demande de changer cet essai et la phrase de l'aperçu.
  *(Session COORD-FUITES-D268.)*
  **Close à la relance 1 (2026-11-23)** : choix de la coordination (règle D-267, aucune question au propriétaire) — ces événements
  ne sont gardés que si `recordings.meeting` est accordée sur la réunion ; appliqué, la phrase de l'aperçu reste vraie.
  *(Session COORD-FUITES-D268, relance 1.)*
- **Q2 (relance 5, posée par la session — pour le sujet « équipe et droits », à la fin, D-259)** — Après avoir fait passer un
  projet à une nouvelle version de sa méthode, vous pouvez annuler cette migration « tant que rien n'a été fait dans le projet ».
  Aujourd'hui, un geste sur les **droits** du projet compte comme « quelque chose de fait » : partager le projet avec un collègue,
  lui donner ou lui retirer un rôle sur ce projet, changer le propriétaire. Après l'un de ces gestes, l'annulation n'est plus
  proposée, alors que rien n'a changé dans le contenu du projet.
  **Exemple** : lundi, vous migrez le projet « Alpha ». Mardi, vous le partagez en lecture avec Tom ; personne ne modifie rien.
  Mercredi, vous voulez annuler la migration : c'est refusé.
  **Proposition de la session** : un geste sur les droits (partage, rôle sur le projet, changement de propriétaire) ne compte pas
  comme une activité du projet ; seuls les changements du contenu (éléments, fiche, phases, documents…) empêchent d'annuler.
  **Autre choix** : garder la règle actuelle (tout geste compte), plus simple à expliquer mais plus stricte.
  État du produit : règle actuelle gardée (la correction de la relance 4 est retirée, CH-207) ; le constat est tenu par l'essai
  `tests/integration/coord-d268-relance4-migration.test.ts`. La trace d'un **refus** d'accès, elle, ne compte pas (relance 3) :
  ce n'est pas un geste. *(Session COORD-FUITES-D268, relance 5.)*

## Journal

- 2026-11-23 — fiche écrite par la coordination au moment A de la vague D-268 (procédure CTRL-5) ; chantier inscrit au registre
  (état `prévu`, CH-161 à CH-163) ; annonce P-6 faite dans la fiche SEC. Rien n'est construit. *(Orchestrateur, moment A, D-268.)*
- 2026-11-23 — fuite 4 ajoutée sur consigne de la coordination (écart relevé au moment A : refus sur un élément) ; CH-166 ;
  annonce P-6 complétée dans la fiche SEC. Rien n'est construit. *(Orchestrateur, moment A, D-268.)*
- 2026-11-23 — relecture indépendante de niveau 3 (tête `0aca1e7b`) : « non conforme », bloquants B1 à B5. Corrigé dans cette
  fiche : B1 (aperçu `effective()` dans la fuite 2), B2 (toutes les cibles d'une règle d'élément, trace, « données incohérentes »),
  B3 (refus « LIRE » avant la décision sur une cible introuvable), B4 (`access` hors de la table de la fuite 1), B5 (écritures de
  service) ; mineurs m1 à m6 (cible fantôme sans type ni sujet, détails de l'écriture, rejeu complet, fuite 5 à confirmer, limite
  des délais, annonces et registre). CH-161, CH-162 et CH-166 étendus, CH-167 ajouté. Rien n'est construit.
  *(Orchestrateur, moment A, D-268.)*
- 2026-11-23 — contre-relecture (tête `b5438a9c`) : « conforme avec réserves ». Corrigé : R1 (trace gardée entière et marquée,
  retrait à la lecture dans `filterHistoryEvents` et `neutralForReader`, Journal par essai d'observation ; L2 supprimée ; CH-168 si
  besoin), R2 (conditions du refus « LIRE » anticipé, copie partielle exclue, rejeu des copies), R3 (table des lectures d'entité,
  entité inconnue réputée non lue), R4 (fuite 5 bornée aux six modules, « retiré », témoin du noyau), R5 (lecteur de tout l'espace :
  message actuel). Rien n'est construit. *(Orchestrateur, moment A, D-268.)*
- 2026-11-23 — **fuite 1 faite** (session COORD-FUITES-D268, CH-161). *(Session COORD-FUITES-D268.)*
  - **Fait** : dans `filterResult`, pour `projects.get`, après `withReadableProjectCounts`, l'aide privée nouvelle
    `withReadableModuleData` ne laisse `moduleData[m]` vrai que si `decideFor(MODULE_DATA_READS[m], { projectId }, compte)` accorde
    (à blanc, sans trace). Table `MODULE_DATA_READS` : les six lignes de la fiche ; `access` laissé tel quel ; tout autre module : faux.
    En mode individuel, `filterResult` sort avant (inchangé).
  - **Fichiers** : `src/backend/modules/access/service.ts` (cas `projects.get`, table, aide) ;
    `tests/integration/coord-d268-onglets.test.ts` ; `tests/e2e/coord-d268-onglets.spec.ts`.
  - **Rouge d'abord** : `npx vitest run tests/integration/coord-d268-onglets.test.ts` avant la correction : 7 échecs, 1 réussite (le cas
    du mode individuel) ; e2e sur l'application construite sans la correction : 1 échec (« Documents » présent pour le compte sans
    la lecture).
  - **Vert** : le même essai : 8 réussis sur 8. e2e (`node scripts/build.mjs`, puis
    `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off`) : `documents` (3), `bao-16-tableau-de-bord` (2), `cockpit` (1),
    `partage-projet` (2), `coord-d268-onglets` (1) : 9 réussis sur 9. `npm run typecheck`, `npm run lint:boundaries`,
    `npm run lint:overlaps` : code 0 ; garde `tests/unit/onglets-projet-garde.test.ts` : 9 sur 9.
  - **Mutations (une à la fois, remises)** : (1a) ligne `analyses` retirée de la table : tuée (6 échecs) ; (1b) `connectors` toujours
    vrai : tuée (2 échecs) ; (2) décision par `check` au lieu de `decideFor` : tuée (7 échecs, un refus s'inscrit) ; (3) `access` décidé
    par `access.projectShares` : tuée par l'essai d'intégration (7 échecs) et, sur l'application construite, par les e2e
    `partage-projet` (2 échecs) et `coord-d268-onglets` (1 échec).
  - **Choix de la session pour l'e2e** : une méthode d'essai en deux versions (la seconde garde le type « Document » sans son trait),
    projet migré de l'une à l'autre : l'onglet ne tient alors qu'à `moduleData.documents`. Données préparées par l'interface de
    programmation du produit ; passage en équipe, comptes et choix du compte à l'écran. Les deux comptes lisent tous les groupes
    (sans quoi l'écran du projet ne s'ouvre pas) ; un seul lit le groupe « Documents des projets ».
  - **Limites** : un projet détenu en copie partielle n'est pas essayé ici (ses sondes lisent les tables réelles, vides pour une
    copie) ; seule la décision ordinaire compte (ni invité, ni copie).
- 2026-11-23 — **fuite 2 faite** (session COORD-FUITES-D268, CH-162). *(Session COORD-FUITES-D268.)*
  - **Fait, appel refusé** (`check`) : quand la règle de cible qui s'applique est `project`, `optionalProject` ou `newItem` (pour
    `firstOf`, la première dont le paramètre est présent : aide `appliedTargetRule`) et que le projet n'est pas dans la liste du
    compte, ou que son identifiant est introuvable, le message rendu est celui de `decide` sur le **projet fantôme**
    (`PHANTOM_PROJECT` : un identifiant qu'aucune permission ne couvre, sans type ni objet, nommé « (projet non visible) »). La
    décision et la trace (`recordDenial` : projet réel, vrai message) ne changent pas. Détails : `capability`, `label`, `account`,
    `projectId: null` dans les deux cas (déjà le cas avant).
  - **Fait, aperçu** (`effective`) : en vue du compte lui-même, en équipe, un identifiant de projet introuvable sans copie rend
    l'aperçu du projet fantôme (décisions sur `PHANTOM_PROJECT_ID`, nom « (projet non visible) », identifiant demandé rendu tel quel
    dans `target`). Mode individuel, vue d'un gestionnaire et « Compte introuvable. » : inchangés (`NOT_FOUND`).
  - **Fait, écritures de service** (`authorizeServiceWrite`) : cible de projet (sans objet) dans un projet non listé par le compte
    de l'opération, ou d'identifiant introuvable : `decideServiceWrite` reçoit le projet fantôme ; même préfixe, mêmes détails.
  - `src/core/access/**` n'est pas modifié.
  - **Fichiers** : `src/backend/modules/access/service.ts` ; `tests/integration/coord-d268-refus-projet.test.ts`.
  - **Rouge d'abord** : `npx vitest run tests/integration/coord-d268-refus-projet.test.ts` avant la correction : 4 échecs, 2 réussites
    (les deux témoins : trace réelle, mode individuel). **Vert** : 6 sur 6.
  - **Mutations (une à la fois, remises), toutes tuées** : (1) « élément introuvable » remis pour un identifiant de projet : 2 échecs ;
    (2) message réel gardé pour un projet non visible : 1 échec (cas du type et de la règle) ; (3) message masqué aussi pour un projet
    listé : 1 échec ; (4) `typeKey` gardé sur la cible fantôme : 2 échecs ; (5) `NOT_FOUND` remis dans `effective()` : 1 échec ;
    (6) message réel gardé dans `authorizeServiceWrite` : 1 échec.
  - **Attentes d'essais existants changées (CH-166 ; liste écrite ici, dans le même commit que leur modification)** — deux, et
    seulement le message ou la forme de la réponse :
    1. `tests/integration/access.test.ts` (l. 104-106) : refus de `items.create` dans un projet non visible ; le texte ne dit plus
       « (type « action ») » (cible fantôme, m1).
    2. `tests/integration/copies-titulaire.test.ts` (l. 141-143) : `access.myPermissions({ projectId })` d'un compte qui n'est pas le
       titulaire, sur le projet copié et sur un identifiant inconnu : au lieu de deux `NOT_FOUND`, deux aperçus « (projet non
       visible) » **égaux** (B1). La propriété essayée (« même réponse qu'un projet que le poste ne détient pas ») est gardée.
  - **Rejeu** : un seul vitest sur les 93 fichiers `access*`, `acces-*`, `sec*`, `meetings-guests`, `copies-*`, `d229-copies-*`,
    `bao4-*`, `bao5-*`, `coord-d268-*` : 91 fichiers verts, 2 rouges (les deux attentes ci-dessus, 944 essais réussis, 2 échecs) ;
    après leur mise à jour, les deux fichiers et les deux essais du chantier : 32 réussis sur 32. `npm run typecheck`,
    `npm run lint:boundaries`, `npm run lint:overlaps` : code 0.
  - **Limites** : (a) le noyau vérifie l'existence du projet **avant** d'appeler la décision d'une écriture de service : dans un
    parcours réel, un projet inexistant y rend donc « introuvable » du noyau, et non ce refus ; l'égalité est prouvée sur la décision
    (`checkServiceWrite`), seule partie du passage. (b) Un compte qui a une permission d'écriture sur un projet qu'il ne liste pas
    voit ses appels y réussir : la décision réelle n'est pas changée (règle de la fiche). (c) La marque « refus neutre » de la trace
    et son retrait à la lecture viennent avec la fuite 4 (même passage CH-166).
- 2026-11-23 — **fuite 4 faite** (session COORD-FUITES-D268, CH-166 et CH-168). *(Session COORD-FUITES-D268.)*
  - **Fait, appel refusé** (`check`) : pour une règle de cible qui s'applique `item`, `entity`, `moduleEntity` ou `proposal`, l'aide
    privée nouvelle `provenRead` dit si le compte lit la cible de façon prouvée. Sinon : lecture refusée → texte neutre de la fiche ;
    écriture refusée → refus « LIRE » mot pour mot ; détails `capability`, `label`, `account`, `projectId: null` (et `readRequired: true`
    en écriture), jamais `objectId` ni type. Le texte neutre remplace aussi « données incohérentes ». Le refus « LIRE » d'un élément
    existant ne rend plus le projet, même listé (m2).
  - **Fait, B3** : écriture (compte actif, hors rejeu reçu) sur un identifiant introuvable — ni élément, ni entité connue d'un module,
    ni entité connue de l'historique (`knownEntity`) — que le compte ne lit pas de façon prouvée : refus « LIRE » **avant** la décision.
    Jamais pour une cible détenue en copie partielle par le compte (R2), jamais si le compte lit tout élément de l'espace (R5).
  - **`provenRead` (choix de la session, dans la règle de la fiche)** : élément → `readsElement` ; entité portée par un élément (case à
    cocher, point d'ordre du jour, enregistrement, commentaire, fichier joint) → `readsElement` de l'élément **et** lecture de la table ;
    entité qui n'est pas un élément → projet listé **et** lecture de la table ; entité qui est le projet lui-même
    (`history.list({ entityId })`) → « Lire un projet » ; cible introuvable → seulement si `items.get` (et la lecture de la table, s'il y
    en a une) est accordée sur tout l'espace, ou si la cible est détenue en copie. `items.get` refusée sur l'élément même : non lu, sans
    seconde décision (l'essai de charge `acces-resume-projet-partiel` reste à zéro décision par élément).
  - **Table R3 complétée par le catalogue (à relire)** : aux neuf lignes de la fiche s'ajoutent `comment` → `comment.list` et
    `cardfile` → `cardfile.list` (sur l'élément qui porte l'entité) ; l'entité « projet » → `projects.get`. Restent **hors table, donc
    réputés non lus** : `access.unassign` (une attribution) et `recordingShares.*` (un partage d'enregistrement), sauf si le module rend
    un élément porteur lu **et** que le préfixe est dans la table (ce n'est pas le cas de `recordingShares`).
  - **Fait, trace (R1)** : `recordDenial` reçoit une marque (`data.neutral: true`, ajout seul) pour tout refus rendu neutre (fuite 4,
    et projet fantôme de la fuite 2) ; projet, `objectId` et vrai message gardés. `filterHistoryEvents` retire ces refus marqués pour
    un compte qui n'administre pas l'espace. Le retrait est fait au filtre des événements gardés ; `neutralForReader` n'a pas eu à
    changer.
  - **Fait, Journal (CH-168)** : essai d'observation **rouge** (le Journal d'un lecteur de tout le projet gagnait une ligne
    « Refus d'accès » après le refus sur la connexion existante, aucune après l'identifiant inexistant) ; corrigé par une ligne dans
    `AccountJournal.shown` de `src/backend/modules/backup/audit.ts` (même règle, lecture seulement).
  - **Fait, écritures de service (B5)** : `serviceReadRequired` rend le même refus « LIRE » (préfixe « Écriture refusée pendant … : »,
    `readRequired: true`) pour un identifiant d'élément introuvable que pour un élément existant non lu.
  - **Fait, aperçus** : « (ou, pour une cible qu’il ne lit pas, un message neutre) » ajouté aux trois phrases (notice « Liste des
    projets et refus » et les deux conséquences).
  - `src/core/access/**` n'est pas modifié.
  - **Fichiers** : `src/backend/modules/access/service.ts`, `src/backend/modules/backup/audit.ts`,
    `tests/integration/coord-d268-refus-element.test.ts`, et les huit essais existants listés ci-dessous.
  - **Rouge d'abord** : `npx vitest run tests/integration/coord-d268-refus-element.test.ts` avant la correction : 9 échecs, 1 réussite
    (le témoin R5). **Vert** : 10 sur 10.
  - **Mutations (une à la fois, remises), toutes tuées** : (1) « élément introuvable » remis pour l'identifiant inexistant : 6 échecs ;
    (2) `objectId` rendu dans les détails : 4 ; (3) texte neutre appliqué à un élément lu : 4 ; (4) écriture sur un identifiant
    inexistant sans `readRequired` : 5 ; (5) refus « LIRE » rendu après la décision (B3 rend `NOT_FOUND`) : 2 ; (6) connexion traitée
    comme lue sans preuve : 5 ; (7) trace marquée non retirée pour le lecteur du projet : 1 ; (8) refus « LIRE » anticipé sur une cible
    en copie : 1 ; (9) refus « LIRE » anticipé malgré `items.get` accordée : 1 ; (10) entité hors table réputée lue : 1 ; en plus :
    (11) écriture de service sur un identifiant introuvable laissée à la décision ordinaire : 1 ; (12) ligne du Journal retirée : 1 ;
    (13) marque non posée dans la trace : 3. La mutation (2) porte sur les détails ; la trace garde `objectId` par décision (R1).
  - **Attentes d'essais existants changées (CH-166 ; liste écrite ici, dans le même commit)** — relevées par un rejeu de 134 fichiers
    (9 essais rouges sur 1470, dans 8 fichiers) :
    1. `acces-lire-pour-modifier.test.ts` (WilP) : détails du refus « LIRE » : `projectId: null` au lieu du projet listé (m2).
    2. `acces-resume-projet-partiel.test.ts` (trois endroits : Tib ; Tiw projet non listé ; Tiw projet listé) : `items.get` refusée sur un
       élément non lu : texte neutre au lieu de « (projet non visible) » ou du nom du projet.
    3. `access-delegation.test.ts` (`meetings.removeAgendaPoint`, Bêta et identifiant inconnu) : le même refus « LIRE » au lieu de
       « le projet « (projet non visible) » » et de « élément introuvable ».
    4. `access-recordings.test.ts` (M2R3-K-2) : texte neutre au lieu de « données incohérentes » (remplacement écrit dans la fiche).
    5. `access-review-r2.test.ts` (S6) : Lou, lecteur du projet, voit un événement de moins que le propriétaire (le refus de Rex,
       marqué neutre). **Demande D1.**
    6. `access-sources.test.ts` : `connectors.update` sur une connexion inexistante avec un fichier hors de l'espace : `FORBIDDEN`
       « LIRE » (B3). **Demande D1.**
    7. `copies-titulaire.test.ts` (Wanda) : `items.update` sur l'élément copié d'un autre titulaire et sur un identifiant inconnu :
       `FORBIDDEN` « LIRE », réponses égales, au lieu de deux `NOT_FOUND` (B3) ; les projets gardent `NOT_FOUND`. **Demande D1.**
    8. `sec2c-journal.test.ts` (C-1) : réponse neutre rendue à Bob ; son refus n'est plus au Journal de Léa ; l'administrateur le garde
       avec le vrai motif. Le motif neutre d'un refus ordinaire au Journal est essayé dans l'essai du chantier. **Demande D1.**
  - **Rejeu après mise à jour** : un seul vitest sur les mêmes 134 fichiers (les 93 du rejeu de la fuite 2, plus tout essai qui cite
    `readRequired`, « élément introuvable », « données incohérentes », `access.denied` ou « projet non visible ») : 134 fichiers verts,
    1465 essais réussis, 1 échec attendu (`it.fails` existant), 4 ignorés. `npm run typecheck`, `npm run lint:boundaries`,
    `npm run lint:overlaps` : code 0.
  - **Limites** : (a) un compte qui écrit sur tout l'espace sans le lire réussit son écriture sur une entité existante qui n'est pas
    un élément (droit inchangé) et reçoit « LIRE » sur un identifiant inexistant : la réussite elle-même distingue les deux cas, sans
    changer un droit on ne peut pas l'éviter. (b) Une entité existante que ni l'historique ni son module ne rattachent à un projet
    garde la décision ordinaire en écriture (garde `knownEntity`, pour ne retirer aucun droit) ; son refus, lui, est neutre.
    (c) Un invité d'une réunion qui se voit refuser une autre méthode sur elle reçoit la réponse neutre (seule la décision ordinaire
    prouve une lecture). (d) L1 de la fiche (délais) inchangée.
- 2026-11-23 — **fuite 3 faite** (session COORD-FUITES-D268, CH-163). *(Session COORD-FUITES-D268.)*
  - **Fait** : `FinanceService.workload()` lit les affectations par `forProjectIfReadable(projectId)` (une ligne) ;
    `workloadOfReadItems` ne lit les affectations que si `decideFor('resources.project', { projectId }, compte)` accorde, sinon aucune
    (comme `sharedWorkloadOfReadItems`). Sans le droit, la charge se répartit par le champ « personne » ; restes à faire inchangés.
  - **Fichiers** : `src/backend/modules/finance/service.ts` (ligne des affectations de `workload()`),
    `src/backend/modules/access/service.ts` (`workloadOfReadItems`, lecture des affectations),
    `tests/integration/coord-d268-charge.test.ts`.
  - **Rouge d'abord** : `npx vitest run tests/integration/coord-d268-charge.test.ts` avant la correction : 2 échecs (lecteur complet et
    lecteur partiel sans `resources.project` : « Marie Durand » 3 et « Paul Petit » 2 rendus), 2 réussites (témoins : avec le droit,
    mode individuel). **Vert** : 4 sur 4 ; aucun `access.denied` inscrit (compté dans l'essai).
  - **Mutations (une à la fois, remises), toutes tuées** : (1) `forProject` remis dans `finance/service.ts` : 1 échec (lecteur complet) ;
    (2) `forProject` sans décision dans `workloadOfReadItems` : 1 échec, **le cas du lecteur partiel seul** ; (3) décision inversée :
    2 échecs.
  - **Rejeu** : un seul vitest sur 67 fichiers (tout essai qui cite la charge ou les affectations, `bao4-*`, `bao5-*`,
    `acces-fuites-charge-colonnes`, `coord-d268-*`) : 66 fichiers verts, 1 fichier ignoré (essai à condition d'exécution, que ce chantier ne modifie pas), 910 essais réussis, 2 échecs
    attendus (`it.fails` existants), 7 ignorés. `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps` : code 0.
  - **Pas d'e2e** (fiche : l'écran ne change pas, seules les données).
  - **Limite** : le nom saisi dans le champ « personne » d'un élément lu reste rendu (c'est une valeur de l'élément, pas une
    affectation) ; les capacités saisies (`ignoredCapacities`) ne sont pas touchées (limite déjà écrite dans le code).
- 2026-11-23 — **fuite 5 : confirmée, corrigée dans la borne du passage** (session COORD-FUITES-D268, CH-167). *(Session COORD-FUITES-D268.)*
  - **Essai d'observation, rouge** : `npx vitest run tests/integration/coord-d268-historique-module.test.ts` avant la correction :
    un lecteur de tout le projet sans la lecture d'un module voyait 1 événement de ce module dans `history.list({ projectId })`, pour
    les analyses, les connecteurs et les enregistrements (3 échecs, 2 réussites après correction du relevé de référence de l'essai).
    L'hypothèse de la fiche est donc **confirmée**.
  - **Fait** : cas `default` d'`elementEvents` : un événement dont le genre est celui d'un des modules de la table de la fuite 1
    (`moduleOfEventKind` : `analysis` ; `connector*` ; `recording*` ; `provider*` ; `document*`) n'est rendu que si
    `decideFor(MODULE_DATA_READS[module], { projectId }, compte)` accorde ; sinon il est retiré. Les autres événements ne changent pas.
  - **Écart à la lettre de R4, gardé exprès** : un événement rattaché à une réunion par `meetingId` (enregistrement, accord, capture)
    suit toujours la lecture de la réunion — sans quoi l'essai existant `acces-historique-lecture` (« Sec ») rougit (vu au rejeu
    final), et aucun passage ne permet de changer cette attente. Question Q1 au propriétaire, demande D4.
  - **Fichiers** : `src/backend/modules/access/service.ts` (cas `default`, aide `moduleOfEventKind` à côté de la table de la fuite 1),
    `tests/integration/coord-d268-historique-module.test.ts`.
  - **Vert** : 5 sur 5 (analyses et connecteurs retirés sans leur lecture ; témoin des enregistrements rattachés à une réunion ;
    témoin du noyau : `item`, `project`, `meeting` inchangés ; lecteur de toutes les lectures : même historique que l'administrateur).
  - **Mutations (une à la fois, remises), toutes tuées** : (1) cas `default` remis (contrôle du module retiré) : 2 échecs ; (2) retrait
    appliqué aussi au lecteur du module : 4 échecs ; (3) retrait étendu aux autres événements du cas `default` (attribution du compte) :
    1 échec. Les événements `item` et `project` n'atteignent pas ce cas : le témoin du noyau est leur nombre inchangé dans chaque essai.
  - **Limites** : (a) `stakeholders` n'écrit que des liens du noyau (cas `link`, hors passage) : inchangé ; (b) `documents` : ses
    événements portent sur des éléments (voie « élément »), jamais sur ce cas ; les événements `provider*` d'un projet ne sont pas
    essayés ici (ils demandent une demande réelle à un assistant) ; (c) demande D4 : raccourci du lecteur de tout l'espace et Journal
    non couverts.
- 2026-11-23 — **restitution de la session** (COORD-FUITES-D268). *(Session COORD-FUITES-D268.)*
  - **UC couverts** : UC-08 (fuites 1, 2, 4, 5), UC-18 (fuite 3) ; aucun UC clos.
  - **Commits (dans l'ordre demandé 1, 2, 4, 3, 5)** : `a41b29a` fuite 1 ; `99d5f03` fuite 2 ; `dce4cc6` fuite 4 ; `c12647b` fuite 3 ; la
    fuite 5 dans le commit qui porte cette ligne.
  - **Fichiers du produit modifiés** : `src/backend/modules/access/service.ts` (CH-161, 162, 163, 166, 167),
    `src/backend/modules/finance/service.ts` (CH-163, une ligne), `src/backend/modules/backup/audit.ts` (CH-168, une ligne et son
    commentaire). Ni `src/core/access/**`, ni `src/backend/modules/core/**`, ni les modules sondés, ni `src/renderer/**`. Aucun rôle,
    aucun préréglage, aucune entrée du catalogue changé ; aucune dépendance nouvelle.
  - **Essais du chantier** : `tests/integration/coord-d268-onglets` (8), `-refus-projet` (6), `-refus-element` (10), `-charge` (4),
    `-historique-module` (5) ; `tests/e2e/coord-d268-onglets.spec.ts` (1). Dix essais existants ont une attente changée (deux pour la
    fuite 2, huit fichiers pour la fuite 4 ; listes ci-dessus ; demande D1).
  - **Vérifications finales, sur le code du dernier commit** : un seul vitest sur 351 fichiers d'essai (tous les `access*`, `acces-*`,
    `sec*`, `meetings-guests`, `copies-*`, `d229-copies-*`, `bao4-*`, `bao5-*`, tout essai qui cite un refus, la charge, l'historique ou
    le Journal, et les essais du chantier) : **350 fichiers verts, 1 ignoré, 4305 essais réussis**, 2 échecs attendus (`it.fails`
    existants), 12 ignorés, aucun échec. `node scripts/build.mjs`, puis
    `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off` : `access-consequences` (1), `access-consequences-reach` (2),
    `partage-projet` (2), `coord-d268-onglets` (1), `documents` (3), `bao-16-tableau-de-bord` (2), `cockpit` (1) : **12 réussis sur 12**.
    `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps` : code 0 (« aucun chevauchement trouvé »).
  - **Non fait** : la suite complète `npm test` (925 fichiers d'intégration et les autres dossiers) et la suite e2e complète n'ont pas
    été lancées ; seuls les fichiers cités l'ont été. Rien n'a été intégré à `claude/scr-integration` : la preuve sur le produit
    assemblé est celle des e2e ci-dessus, sur cette branche seulement.
  - **Limites** : celles écrites à chaque fuite, et L1 (délais de réponse non mesurés).
  - **Ouvert** : demandes D1 à D4 au coordinateur ; question Q1 au propriétaire (enregistrements d'une réunion lue).

- 2026-11-23 — **relance 1 traitée** (session COORD-FUITES-D268, relance 1 ; CH-173, CH-174, CH-175). *(Session COORD-FUITES-D268, relance 1.)*
  - **B1 — fait**. `filterResult('history.list')` passe par l'aide nouvelle `completedHistoryPage` : tant que la page filtrée
    n'est pas pleine et que la lecture brute n'est pas épuisée, la suite est relue par lots de 500 (`beforeSeq` : dernier numéro brut
    balayé ; mêmes filtres `projectId`, `entityId`, `kinds`, `includeIncomingLinks`), filtrée par la même règle, puis coupée à
    `limit`. CH-173 : une seule chose dans `core/history.ts`, la constante exportée `HISTORY_DEFAULT_LIMIT` (200), employée par
    `list` et par le filtre. Mode individuel inchangé (`filterResult` sort avant).
    Essais (`coord-d268-relance1-historique.test.ts`) : `limit: 1` avant, après un refus sur un identifiant inexistant et après un
    refus sur la connexion existante (même page) ; encart, `limit: 8` ; `kinds: ['connector','project']` comme `['project']` ;
    curseur `beforeSeq` par pages de 1, 2 et 3 (suite des pages = historique lu en une fois) ; appel exact de l'écran (pages de
    `HISTORY_PAGE` = 300, liens entrants, 305 éléments créés : première page pleine, `endState` « more », seconde page, fusion sans
    trou ni doublon) ; témoins administrateur et mode individuel.
  - **D4 (a) — fait**. Le raccourci du lecteur de tout l'espace ne rend plus « tout » : un événement d'un des six modules, hors
    élément, passe par `moduleEventReader`. Essai : lecteur de tout l'espace sauf les connecteurs — `moduleData.connectors` faux,
    `connectors.list` refusée, aucun événement `connector*` dans l'historique, le reste égal à celui de l'administrateur.
  - **D4 (b) — fait** (CH-174). Le Journal n'a pas de copie de la règle : `AccountJournal.shown` (cas par défaut, hors élément)
    appelle le port `access.historyModuleRule`, service de session inscrit par `AccessService` à sa construction et servi par
    `moduleEventReader`, la seule implémentation. Seules la clé et la forme du port sont redites dans `backup/audit.ts` (demande D5).
    Essais : lecteur d'Alpha et lecteur de tout l'espace sans les connecteurs — aucun événement `connector*` au Journal, ni
    « Suivi-secret » ni `suivi.csv` ; mêmes numéros que `history.list` ; témoin avec la lecture.
  - **Q1 — fait** (choix de la coordination). Un événement d'enregistrement (`recording*`) rattaché à une réunion par `meetingId`
    n'est rendu que si `recordings.meeting` est accordée sur cette réunion (et la réunion lue, comme avant), dans l'historique et
    au Journal. Essais : sans `recordings.meeting` ni `recordings.list` : retirés ; `recordings.meeting` sans `recordings.list` :
    gardés ; `recordings.list` sans `recordings.meeting` : retirés. `acces-historique-lecture` (« Sec ») adapté, raison écrite dans
    l'essai ; compte « SecEnr » ajouté (mêmes lectures plus `recordings.meeting` : événements gardés). L'ancien témoin de
    `coord-d268-historique-module` dit maintenant la règle nouvelle. La phrase de l'aperçu (« une permission limitée à une réunion
    … couvre ses enregistrements ») reste vraie, non modifiée.
    **`meetings.minutesSource` : rien à corriger.** En équipe, `spokenState` ne lit aucune table d'enregistrement (`transcripts`
    vide) : `recordings: []`, `selectedRecordingId: null`, `effect: null`, pour l'administrateur comme pour un compte sans
    `recordings.meeting` (essai témoin). `meetings/service.ts` n'est pas modifié.
  - **m1 — fait**. La clé de dédoublonnage de `recordDenial` contient l'identifiant demandé quand il est introuvable
    (`target.unresolved`). Essai : deux refus sur deux projets non listés, puis sur deux identifiants inexistants : l'événement
    suivant du compte avance de 3 dans les deux cas (2 avant correction pour les fantômes) ; même identifiant deux fois : 1 et 1.
  - **m2 — fait** (CH-175). `RecordInput.noticeWithoutProject` (ajout seul dans `session.ts`) : l'événement garde son projet, l'avis
    de changement n'en porte pas ; `recordDenial` le pose pour tout refus rendu neutre. `main.ts` non touché. Essai sur
    `BackendApp.onChange` : mêmes avis (`projectId: null`) pour projet non listé et fantôme, pour élément non lu et identifiant
    inexistant ; un refus ordinaire garde son projet ; la trace lue par l'administrateur garde le projet réel.
  - **m3 — écrit comme limite L3** ; D3 → L2 ; m4 → L4 (texte non reçu, hypothèse écrite, demande D8).
  - **m5 et m6 — fait**. Aide `listsEveryProject` (« Lire un projet » accordée sur tout l'espace) : un tel compte garde
    « Projet introuvable. » (`effective` en vue de soi) et le message exact d'une écriture sur un projet inexistant (« élément
    introuvable : seule une permission sur tout l'espace s'applique »), appel direct et écriture de service. Essais : administrateur
    (`access.effective` sur soi, `access.myPermissions`), lecteur de tout l'espace (aperçu, `finance.setCapacity`) ; témoin : un
    compte qui ne liste pas tout garde la réponse du projet fantôme. Le cas « écriture de service » n'a pas d'essai propre.
  - **m7 — fait** : commentaire de `stringsOf` remis au-dessus de sa fonction.
  - **m8 — fait** : titre de `copies-titulaire.test.ts` corrigé ; `access-sources.test.ts` crée une vraie connexion d'Alpha :
    `connectors.update` y est de nouveau refusée pour un fichier de Bêta et jamais pour un fichier hors de l'espace (les six
    méthodes prouvent le contrôle du fichier source).
  - **m9 — fait** : `moduleEventReader` mémorise ses décisions par module et projet, et par réunion, le temps d'un appel (un lot).
  - **m10 — fait**. Essai rouge d'abord, puis : une règle de cible « chemin » dont la cible n'est pas l'espace suit la règle de la
    fuite 4 ; lecture prouvée = règle unique des fichiers (`fileReading` : une lecture de l'élément dont le fichier dépend, ou
    « Ouvrir un fichier de l'espace »). Sinon refus neutre (texte de la fuite 4, `projectId: null`, trace marquée). Essais, pour
    `shell.openPath`, `shell.showItemInFolder` et `documents.inspectFile` : élément existant non lu (projet non listé, projet
    listé), identifiant inexistant, dossier d'un projet non listé, dossier sans identifiant → une seule réponse ; témoin : un
    compte qui lit l'élément garde le message qui nomme le projet.
  - **Fichiers du produit modifiés** : `src/backend/modules/access/service.ts`, `src/backend/modules/core/history.ts` (CH-173,
    une constante), `src/backend/modules/backup/audit.ts` (CH-174), `src/backend/workspace/session.ts` (CH-175, un champ et une
    ligne). Ni `src/core/access/**`, ni `src/main/main.ts`, ni `src/renderer/**`, ni `finance/**`, ni un essai `bao8-*`. Aucun
    rôle, aucun préréglage, aucune entrée du catalogue changé ; aucune dépendance nouvelle ; aucune variable d'environnement lue.
  - **Essais** : nouveaux `tests/integration/coord-d268-relance1-historique.test.ts` (17) et `coord-d268-relance1-refus.test.ts`
    (9) ; changés : `coord-d268-historique-module.test.ts`, `acces-historique-lecture.test.ts`, `copies-titulaire.test.ts`,
    `access-sources.test.ts`, `tests/e2e/sec2c-journal.spec.ts` (demande D6).
  - **Rouge d'abord** (sorties gardées pendant la session) : `npx vitest run tests/integration/coord-d268-relance1-historique.test.ts`
    avant correction : 10 échecs, 6 réussites — dont 2 échecs dus à des paramètres mal écrits dans l'essai (« Paramètres
    invalides » : essai `kinds` et premier essai de Q1), corrigés ensuite ; leur rouge réel est prouvé par les mutations B1-1 et
    Q1-1. `coord-d268-relance1-refus.test.ts` avant correction : 6 échecs (m1 : « expected 2 to be 3 » ; m2 ; m5/m6 ; m10 × 3),
    3 réussites (témoins). Les chemins de l'essai m10 ont été précisés après ce rouge (dossier `files/documents/`) ; rouge
    reconfirmé par la mutation m10-1.
  - **Vert** : les deux fichiers nouveaux : 17 sur 17 et 9 sur 9.
  - **Mutations (une à la fois, remises ; essai du point relancé à chaque fois)** : B1-1 boucle retirée : tuée (5 échecs) ; B1-3
    genres oubliés à la relecture : tuée (1) ; B1-4 page non coupée : tuée (5) ; B1-5 boucle retirée, essai de l'écran seul : tuée ;
    **B1-2 curseur repris au dernier événement rendu : survit — mutation équivalente** (elle ne fait que relire des événements déjà
    retirés) ; D4 (a) raccourci sans règle : tuée (2) ; D4 (b) Journal sans le port : tuée (3) ; Q1-1 la réunion lue suffit : tuée
    (2) ; Q1-2 liste du module au lieu de `recordings.meeting` : tuée (2) ; m1 clé sans l'identifiant : tuée (1) ; m2-1 avis avec
    le projet (`session.ts`) : tuée ; m2-2 marque non posée : tuée ; m2-3 avis sans projet pour tout refus : tuée ; m5 : tuée ;
    m6 : tuée ; « tout compte réputé lister tout » : tuée ; m10-1 chemin hors de la règle : tuée (3) ; m10-2 chemin réputé lu :
    tuée (3) ; m10-3 chemin jamais lu : tuée (1).
  - **Rejeux** : (1) après B1, D4 et Q1, un seul vitest sur les 226 fichiers qui lisent `history.list` ou le Journal : 225 verts,
    1 ignoré, 2767 essais réussis, 8 ignorés. (2) Sur le code final du produit, un seul vitest sur 343 fichiers (tous les
    `access*`, `acces-*`, `sec*`, `meetings-guests`, `copies-*`, `d229-copies-*`, `bao4-*`, `bao5-*`, `coord-d268-*`, et tout essai
    qui cite un refus, l'historique, le Journal, les enregistrements d'une réunion ou un chemin de fichier) : **342 fichiers verts,
    1 ignoré, 4052 essais réussis**, 1 échec attendu (`it.fails` existant), 12 ignorés, aucun échec. (3) Après les derniers
    changements d'essais : les 12 fichiers touchés ou du chantier : 99 réussis sur 99.
  - **Vérifications** : `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps` : code 0 (« aucun chevauchement
    trouvé »). `node scripts/build.mjs` : code 0, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off` sur
    32 fichiers (les 27 e2e qui citent un refus ou l'historique, dont `sec2c-journal`, `access-consequences`,
    `access-consequences-reach`, `bao-16-tableau-de-bord`, plus `history-amont`, `cockpit`, `partage-projet`, `coord-d268-onglets`,
    `documents`) : **84 réussis, 1 ignoré** (ignoré par l'essai lui-même, `w3-5-equipe-deux-postes`), aucun échec. Premier passage :
    `sec2c-journal.spec.ts` rouge (attente d'avant la fuite 4), adapté (demande D6), puis vert.
  - **Non fait** : la suite complète `npm test` et la suite e2e complète (395 fichiers) n'ont pas été lancées ; aucun e2e nouveau
    n'a été écrit pour l'écran de l'historique (il faudrait plus de 300 événements à l'écran) : la page de l'écran est prouvée par
    l'essai d'intégration qui fait le même appel que `ProjectHistory.tsx`. Rien n'est intégré à `claude/scr-integration`.
  - **Limites** : L2 à L5 ci-dessus ; `GET /v1/history` du point complétait déjà ses pages (non modifié) ; le port du Journal
    suppose le module `access` installé à l'ouverture de l'espace (sinon rien n'est décidé, comme en mode individuel).
  - **Ouvert** : demandes D1, D2, D5 à D8 au coordinateur ; aucune question au propriétaire.
- 2026-11-23 — **relance 2 traitée** (session COORD-FUITES-D268, relance 2 ; CH-181 à CH-186). Un commit par point :
  consignes `5689bab`, fusion de BAO-8 (commit de fusion), D12 `2570d2b`, D14 `990bdb9`, D7 `03858f9`, D5 `89b1860`, puis D8 et
  ce journal. *(Session COORD-FUITES-D268, relance 2.)*
  - **Préalable (choix de la session, demande D12 de cette fiche)** : `origin/claude/bao-8-budget-complet` (`7202bcd`) fusionnée
    dans la branche, sans conflit — les phrases et l'essai que le point D12 demande de modifier n'étaient pas sur `3d92dad3`.
  - **D12 — fait** (CH-181, CH-182, CH-186). **Résultat vérifié** : dans `filterModuleView`, le cas `'finance.budget'` appelle
    l'aide privée nouvelle `budgetOfReadLines`. Pour un compte qui ne lit pas toutes les lignes, le budget est refait par la
    fonction du noyau `computeBudget` (inchangée, seule implémentation) sur les seuls éléments lus (`itemReader`, décision
    `items.get`, aucune trace) : totaux, écarts, catégories, états, alertes, explications, prévision, années, natures. L'enveloppe
    (champ de la fiche du projet) est gardée. `outlook.resources` : gardé tel quel hors de l'état « montré » ; dans l'état
    « montré », mêmes totaux et budget complet refait par `withResourcesOutlook` (fonction de BAO-8, inchangée) avec le prévu des
    lignes lues. Compte qui lit toutes les lignes, budget non configuré ou sans ligne : réponse du module rendue telle quelle.
    Mode individuel : `filterResult` sort avant, inchangé.
    - **Exports et lectures dérivées, vérifiés par essai** : `finance.exportBudget` (classeur relu cellule par cellule, HTML du
      PDF) et `documents.exportDashboard` (encarts « budget » et « graphique du budget », PDF et classeur) relisent
      `finance.budget` sous les droits du compte : égaux à ceux du monde sans la ligne cachée. L'encart de l'écran lit la même
      méthode. `reports/service.ts` l. 430 (`report.create`) : le point créé par le lecteur partiel garde 2 000 / 500 / 100.
      **Fuite restante trouvée, non corrigée (demande D9)** : les totaux gardés avec un point créé par un lecteur complet sont
      rendus au lecteur partiel par `report.get` et `report.latest`.
    - **Fichiers de BAO-8 (CH-182, annonce P-6 écrite au journal de la fiche BAO-8)** : `src/core/finance/budget-outlook.ts`, une
      phrase de `budget_complete` (« Le total prévu ne compte que les lignes du budget que votre compte lit ; … ») ; la phrase de
      `resources_cost` (« Ce coût ne compte que les éléments que votre compte lit. ») reste vraie et n'est pas modifiée ;
      `docs/guide/06-risques-budget.md`, un paragraphe de la section « Coût des ressources au budget » ;
      `tests/integration/bao8-ressources.test.ts`, l'essai « lecteur partiel (relance 1, m3) » (2 000 € et 5 600 € au lieu de
      3 000 € et 6 600 €).
    - **Attentes d'essais existants changées (CH-186)** : `tests/unit/bao8-ressources.test.ts` (la phrase) ;
      `tests/integration/acces-fuites-listes.test.ts`, deux attentes qui constataient l'ancien comportement (alertes du projet
      entier gardées ; « LIMITE : totaux du budget … du projet entier », dont le titre est corrigé).
    - **Essai nouveau** : `tests/integration/coord-d268-relance2-budget.test.ts` (9 essais, dont 1 échec attendu : D9). Deux mondes
      construits par les mêmes appels, avec et sans la ligne cachée (« Matériel » 1 000 / 7 777 / 333, matériel, investissement,
      2027 ; lue : « Licences » 2 000 / 500 / 100, logiciel, fonctionnement, 2026 ; enveloppe 5 000 €) : lecteur partiel **par
      objet** et **par règle** (`nature = fonctionnement`), réponses égales (identifiants remplacés par le titre) ; chaque champ
      nommé par la demande contrôlé en dur ; exports égaux ; point d'avancement ; lecteur de toutes les lignes (tout l'espace, par
      type, par objets) égal au mode individuel, hors `outlook.resources` qui dépend d'un autre droit ; aucune ligne lue.
    - **Rouge d'abord** : `npx vitest run tests/integration/coord-d268-relance2-budget.test.ts` avant correction : 6 échecs,
      2 réussites (sortie gardée). Deux des six échecs venaient de l'essai lui-même (permission `items.list` du tableau de bord,
      valeur de météo du point), corrigés ensuite : leur rouge réel est prouvé par la mutation D12-1, qui les fait échouer.
      L'essai m3 de BAO-8, non modifié, rougit avec la correction (mutations D12-1 à D12-3).
    - **Vert** : les six fichiers du budget (`coord-d268-relance2-budget`, `bao8-ressources` intégration, unité et écran,
      `bao8-export`, `bao8-classeur-egalite`) : 63 réussis, 1 échec attendu.
    - **Mutations (une à la fois, remises)** : D12-1 recalcul sur toutes les lignes : **tuée** (7 échecs) ; D12-2 budget complet non
      refait : **tuée** (1, l'essai m3 de BAO-8) ; D12-3 ancien filtre remis dès qu'une ligne est lue : **tuée** (6) ; D12-4
      recalcul aussi pour qui lit toutes les lignes : **survit — mutation équivalente** (le recalcul rend alors la réponse du module).
    - **Rejeu** : un seul vitest sur les 123 fichiers qui citent `finance.budget`, les exports, la charge, le point d'avancement ou
      le portefeuille : 120 verts, 1 ignoré, 2 rouges (4 essais) — deux attentes de l'ancien comportement, adaptées (CH-186), et
      deux échecs qui existent sur la tête de BAO-8 seule (demande D10).
    - **Limites** : (a) demande D9 ; (b) les montants liés d'une ligne (`linked`, demande BAO-10-1) ne sont pas repris par le
      recalcul — aucun appelant ne les fournit aujourd'hui (`FinanceService.budget` n'en passe pas) ; (c) un compte qui lit toutes
      les lignes du budget sans lire tout le projet garde la réponse du module (elle ne compte que des lignes) ; (d) l'égalité
      « exactement la réponse d'aujourd'hui » du lecteur complet est prouvée contre le mode individuel du même monde, pas contre
      une copie de la réponse d'avant correction.
  - **D14 — fait** (CH-183). `src/backend/api/dispatcher.ts` : aide nouvelle `printInternal` ; la ligne de la sortie d'erreur est
    « [api] <méthode> : INTERNAL » suivie de « (<code système>) » s'il existe — ni l'erreur, ni son message, ni sa pile. **Les cinq
    lignes « [api] … » du fichier** sont passées par cette aide (panne d'un gestionnaire, l. 390 demandée ; revalidation des
    droits ; fin d'opération ; contrôle d'accès ; filtrage des droits) : les quatre autres écrivaient la même erreur brute pour une
    panne traduite en `INTERNAL`. Seule celle du gestionnaire a un essai. Le journal technique (`logInternal`) est inchangé.
    - **Essai** : `tests/integration/coord-d268-relance2-sortie-erreur.test.ts` (4) — « panne Marie Durand 450 » ; erreur du
      système avec code `ENOSPC` et chemin ; valeur levée qui n'est pas une erreur ; témoin : un refus explicite n'écrit rien.
      **Rouge d'abord** : 3 échecs, 1 réussite (la ligne reçue : « [api] people.list Error: panne Marie Durand 450 » et sa pile).
      **Vert** : 4 sur 4 ; les 15 fichiers qui espionnent `console.error` et `bao8-ressources` : 17 fichiers, 138 réussis, 13 ignorés.
    - **Mutations** : D14-1 erreur d'origine remise : **tuée** (3) ; D14-2 message ajouté à la ligne : **tuée** (3) ; D14-3 code
      système oublié : **tuée** (1).
    - **Cette sortie est-elle recopiée dans un fichier ?** *Lu dans le code et les fichiers de déploiement, non essayé sur une
      application empaquetée.* **Application de bureau** : aucun code de `src/main` ne redirige la sortie d'erreur vers un fichier
      (pas de journal de fichier branché sur `console`) ; elle n'est gardée que si la personne lance l'application depuis un
      terminal ou la redirige elle-même. **Point de synchronisation** (même dispatcher, `src/backend/sync-server/`) : **oui** — le
      service Windows fourni garde les sorties dans des fichiers tournants (`deploy/point/windows/project-os-point.xml`,
      `<log mode="roll-by-size">`), le service systemd les envoie au journal du système (`deploy/point/project-os-point.service`,
      sortie par défaut), un conteneur les garde dans ses journaux. Les e2e les lisent aussi (`tests/e2e/documents-xlsb.spec.ts`).
    - **Limites** : demande D11 (commentaire d'`internalErrorData` à corriger, autres `console.error` du serveur non regardés,
      diagnostic d'une panne réduit à la méthode et au code système).
  - **D7 — fait** (CH-184). Essai rouge d'abord, puis : dans `check`, un refus « fichier source » rend une seule réponse —
    « Opération refusée : le fichier source (<paramètre>) dépend d'un élément introuvable, ou que le compte « <nom> » ne lit pas :
    aucune de ses lectures ne le couvre. Demandez la lecture à une personne qui gère les droits de l'espace. », détails
    `capability`, `label`, `account`, `projectId: null`, sans `objectId`. La trace garde la cible réelle et l'ancien texte (projet
    nommé), marquée « refus neutre » : retirée de l'historique d'un compte qui n'administre pas, avis de changement sans projet.
    La décision ne change pas (un fichier que le compte lit, ou hors de l'espace, n'est pas refusé).
    - **Essai** : `tests/integration/coord-d268-relance2-fichier-source.test.ts` (5) — `backup.inspect`, `studio.readPack`,
      `documents.importTemplate` : fichier d'un document de Bêta (projet non listé), d'un document d'Alpha non lu (projet listé),
      d'un identifiant inexistant, d'un dossier sans identifiant → réponses égales, attendues en dur ; avis de changement égaux ;
      trace lue par l'administrateur ; témoins (hors de l'espace, compte qui lit le document). **Rouge d'abord** : 4 échecs,
      1 réussite (dont 1 échec dû à une permission de l'essai, récrit ensuite). **Vert** : 5 sur 5.
    - **Attente d'essai existant changée (CH-186)** : `tests/integration/access-review-r3.test.ts` l. 178, le texte du refus.
    - **Mutations** : D7-1 refus neutre retiré : **tuée** (3) ; D7-3 projet réel dans les détails : **tuée** (3) ; D7-2 trace non
      marquée : d'abord **survivante** (l'essai d'historique ne la voyait pas : un lecteur de tout le projet lit aussi le fichier),
      essai remplacé par celui des avis de changement, puis **tuée** (1).
    - **Rejeu** : un seul vitest sur 280 fichiers qui citent un fichier source ou un refus : 276 verts, 1 ignoré, 3 rouges
      (6 essais), aucun dû à D7 — `acces-fuites-balayage-complet` (demande D10) ; `documents-one` et `formats-pieces` (5 essais :
      « Le lecteur OneNote facultatif est absent », composant non préparé sur cette machine).
  - **D5 — fait** (CH-185). Fichier nouveau `src/core/access/history-module-rule.ts` : clé `HISTORY_MODULE_RULE_SERVICE`, formes
    `HistoryModuleEvent` et `HistoryModuleRule`, valeur sans module `NO_HISTORY_MODULE_RULE` ; `access/service.ts` et
    `backup/audit.ts` l'importent, leurs redites sont retirées. Aucun comportement changé. Vérifié : `npm run typecheck`,
    `npm run lint:boundaries` (« conformes »), et les essais du port (`coord-d268-relance1-historique`,
    `coord-d268-historique-module`, `sec2c-journal`) verts.
  - **D8 — fait**. Limite L4 **corrigée** (l'hypothèse de la relance 1 était inexacte) et **constatée** par
    `tests/integration/coord-d268-relance2-limite-l4.test.ts` (1 essai, vert : connexion existante → `NOT_FOUND`, identifiant
    inexistant → `FORBIDDEN` « Modification refusée »). L'essai emploie `items.update` (même sorte de règle que
    `assistantFill.fill`, paramètres plus simples) ; `assistantFill.fill` lui-même n'est pas essayé.
  - **Fichiers du produit modifiés par la session** : `src/backend/modules/access/service.ts`, `src/backend/api/dispatcher.ts`,
    `src/backend/modules/backup/audit.ts`, `src/core/access/history-module-rule.ts` (nouveau), `src/core/finance/budget-outlook.ts`
    (une phrase), `docs/guide/06-risques-budget.md` (un paragraphe). Tout autre fichier changé depuis `3d92dad3` vient de la
    fusion de BAO-8. Aucun rôle, aucun préréglage, aucune entrée du catalogue changé ; aucune dépendance nouvelle ; aucune
    variable d'environnement lue ; ni `.github/`, ni `docs/DECISIONS.md`, `docs/STATUS.md`, le registre, `docs/CONTRACTS.md`.
  - **UC** : UC-08 (visibilité selon les droits), UC-18 (budget) ; aucun UC clos.
  - **Rejeu final** (sur le code terminé, un seul vitest) : 1 156 fichiers — tous les `access*`, `acces-*`, `sec*`, `coord-d268-*`,
    `bao8-*`, `bao5-*`, `bao4-*`, `bao-16-*`, `bao-7-*`, `copies-*`, `d229-copies-*`, `meetings-guests*` d'intégration, et tous les
    essais unitaires (`tests/unit`, `tests/unit-web` et dossiers voisins) : **1 147 fichiers verts, 2 ignorés, 7 rouges ;
    13 871 essais réussis, 2 échecs attendus, 76 ignorés, 17 échecs**. Les 17 échecs, classés :
    - 2 : `acces-fuites-listes` et `acces-fuites-balayage-complet`, rouges sur la tête de BAO-8 seule (demande D10) ;
    - 14 : `one-wasm-component` (10), `one-wasm-parity` (2), `formats-pieces` (1), `formats-matrix` (1) — composant OneNote
      facultatif non préparé sur cette machine (`ENOENT … build/one/win32-x64/manifest.json`, « Le lecteur OneNote facultatif est
      absent ») ; **hypothèse** : sans rapport avec la relance (aucun fichier touché n'y est lu), non rejoués ailleurs ;
    - 1 : `tests/unit-web/audit-identity-copies.test.ts` — **oubli de ce chantier** : l'attente `NOT_FOUND` d'un aperçu de
      permissions sur un projet non détenu est rouge depuis la fuite 2 (B1) ; vérifié dans deux copies de travail à part (verte sur
      `374a947`, rouge sur `3d92dad3`). Les rejeux de la fuite 2 et de la relance 1 n'avaient pas pris `tests/unit-web`.
      Attente adaptée (compte restreint : aperçu « (projet non visible) » ; administrateur : « Projet introuvable. », m5), puis
      verte (4 sur 4). Ajoutée à CH-186 ; à valider par la coordination.
  - **Vérifications** : `npm run typecheck` : code 0 ; `npm run lint:boundaries` : « Frontières d'architecture : conformes. » ;
    `npm run lint:overlaps` : « aucun chevauchement trouvé ». `node scripts/build.mjs` : code 0, puis
    `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off` sur 11 fichiers (`bao8-ressources`, `bao8-budget-complet`,
    `bao8-export-budget`, `bao-16-tableau-de-bord`, `finance`, `cockpit`, `sec2c-journal`, `access-consequences`,
    `access-consequences-reach`, `partage-projet`, `coord-d268-onglets`) : **15 réussis, aucun échec**.
  - **Non fait** : la suite `npm test` entière (les autres dossiers d'intégration) et la suite e2e entière n'ont pas été lancées ;
    aucun e2e nouveau (l'écran ne change pas : seules les données rendues et un texte de refus changent) ; D14 n'est pas essayé
    sur une application empaquetée ni sur un point de synchronisation réel ; rien n'est intégré à `claude/scr-integration`.
  - **Ouvert** : demandes D9 (fuite restante des points d'avancement), D10 (deux essais rouges venus de BAO-8), D11, D12 (ordre
    d'intégration avec BAO-8), et les inscriptions (registre, contrat du port, CH-181 à CH-186) ; aucune question au propriétaire.
- 2026-11-23 — **relance 3** (consignes d'ORCH recopiées plus haut ; tête de départ `a8e2a6c5`). *(Session COORD-FUITES-D268, relance 3.)*
  - **B1 — attentes d'essais existants à adapter (CH-195), liste écrite avant de les modifier.** Le rejeu des 71 fichiers qui
    lisent le portefeuille, après la correction, montre des attentes de l'ancien comportement : elles attendaient le résumé
    **neutre** du dernier événement brut (« Création d'un lien », « Modification », « Activité »…) pour un compte à qui
    l'historique ne rend pas cet événement ; la dernière activité est maintenant le dernier événement que l'historique lui garde.
    1. `tests/integration/sec-portfolio-activite.test.ts` — huit attentes (l. 84, 97, 120 et 122, 134, 170, 229, 237, 248) ;
    2. `tests/integration/f1a-resume-evenement.test.ts` — une attente (l. 61, compte « Tia ») ;
    3. `tests/integration/sec-lectures-copie-illisible.test.ts` — une attente (l. 99, compte « Lou ») ;
    4. `tests/integration/acces-fuites-listes.test.ts` l. 246 (« Activité enregistrée (détail réservé aux lecteurs de
       l'historique du projet) ») : **non touchée** (consigne d'ORCH : ne pas toucher ce fichier) ; cet essai (« lecteur des
       modules sans les types concernés… ») est donc rouge **pour une raison nouvelle**, due à B1 — voir la demande D13.
  - **m1 et m6 — attentes d'essais existants à adapter (CH-195), liste écrite avant de les modifier.** Rejeu des 247 fichiers qui
    lisent l'historique, le Journal ou les enregistrements : 5 rouges, dont `acces-fuites-balayage-complet` (raison connue, non
    touché). Les quatre autres attendaient l'ancien comportement :
    1. `tests/integration/access-review-r3.test.ts` l. 247 (T7) — `history.list({ entityId })` d'un document non lu, comptes
       « Tia » et « Rex » : `FORBIDDEN` attendu, liste vide désormais (m1) ;
    2. `tests/integration/sec2e-invite.test.ts` l. 150 — historique de la réunion demandé par un invité (« Gil », qui lit la
       réunion par invitation mais pas son historique) : `FORBIDDEN` attendu, liste vide désormais (m1) ;
    3. `tests/integration/coord-d268-refus-element.test.ts` l. 220-221 (fichier attribué) — `history.list({ entityId })` d'un
       projet non listé et d'un identifiant inexistant : refus neutre attendu, liste vide désormais (m1) ;
    4. `tests/integration/coord-d268-relance1-historique.test.ts` (fichier attribué), essai « `recordings.list` accordée sans
       `recordings.meeting` : les événements rattachés à la réunion sont retirés » : inversé par m6 (ils sont gardés).
  - **B1 — fait** (CH-187). Essai rouge d'abord (3 échecs sur 6 : le compte « Tom » recevait « Connexion « Suivi-secret-2 »
    modifiée (nom) », date et auteur de l'administrateur compris ; l'export Excel aussi ; un lecteur du projet sans « Lire
    l'historique » recevait la date et l'auteur). Correction : port nouveau `access.historyLastKept`
    (`src/core/access/history-last-kept.ts`), rempli par `AccessService` (`lastKeptEvents` : le premier événement de
    `history.list({ projectId, limit: 1 })` rendu par `completedHistoryPage` — même filtre, aucune seconde règle) et lu par
    `PortfolioService.computeOverview` à la place de `lastEvents` ; hors équipe, le port rend `null` et la requête par lot reste.
    `describeEvent` résume l'événement gardé (date, auteur et résumé viennent donc de lui). `filterPortfolioOverview` ne
    retouche plus la dernière activité : sans « Lire l'historique », aucun événement n'est gardé, donc **aucune** dernière
    activité (avant : texte neutre, avec la date et l'auteur). Export du portefeuille : il relit `portfolio.overview` sous les
    droits du compte (`documents/bao16-portfolio.ts`), rien à y changer ; essayé (Excel).
    - **Essai** : `tests/integration/coord-d268-relance3-portefeuille.test.ts` (4 pour B1). **Vert** : 6 sur 6 (avec B2).
    - **Mutations** : B1-1 port non lu par le portefeuille : **tuée** (3) ; B1-2 filtre sans page complétée : **tuée** (3) ;
      B1-3 dernier événement brut dans le port : **tuée** (3).
    - **Attentes d'essais existants adaptées** (liste plus haut) : dix attentes dans trois fichiers ; `acces-fuites-listes`
      non touché (demande D13). **Rejeu** des 71 fichiers qui lisent le portefeuille : 68 verts, 1 ignoré, 2 rouges (3 essais,
      tous dans `acces-fuites-listes` et `acces-fuites-balayage-complet`).
    - **Limites** : L7 ; les replis neutres de `describeEvent` (lien dont une extrémité n'est pas lue…) ne servent presque plus
      (l'historique retire déjà ces événements), ils restent comme seconde barrière.
  - **B2 — vérifié, rien à corriger.** Essai d'abord (`coord-d268-relance3-portefeuille.test.ts`, 2 essais, **verts dès le
    premier lancement**) : le budget de la ligne du portefeuille est déjà calculé sur les seules lignes lues (`seenItems`,
    SEC-2a) — lecteur de « Licences » seule : 2 000 / 500 / 100, `overrun` faux, aucune alerte, export sans « Oui » ; lecteur de
    la ligne en dépassement : `overrun` vrai. **Mutation** B2-1 (éléments non lus gardés dans `seenItems`) : **tuée** (2).
    `paidOverrunToExplain` n'est pas créé. CH-188 n'a pas servi.
  - **D9 — fait** (CH-189). Essai rouge d'abord (2 échecs : `report.get` rendait 3 000 / 8 277 / 433 au lecteur partiel).
    `src/backend/modules/reports/service.ts` : aide privée `readsStoredBudget` (`finance.budget` **et** `items.list` accordés sur
    le projet, décisions à blanc), employée par `full()` (totaux gardés) et `contextOf` (ligne d'écart du budget, lue par
    `report.latest`, l'export Word et le diaporama — un seul chemin). L'essai `it.fails` est devenu deux essais verts
    (`coord-d268-relance2-budget.test.ts`, 10 sur 10) : `report.get`, `report.latest`, Word et diaporama relus par les lecteurs du
    produit ; témoins (lecteur de tout le projet non administrateur : rendu ; sans « Lire le budget » : non). Encart météo :
    `ReportsTab.tsx` demande la section « budget » par `report.latest`, donc par le même chemin. Annonce P-6 écrite dans la fiche
    BAO-7. **Mutations** : D9-1 ancienne condition dans `full()` : **tuée** (2) ; D9-2 ancienne condition dans `contextOf` :
    **tuée** (1) ; D9-3 « Lire le budget » oublié : d'abord **survivante**, témoin ajouté, puis **tuée** (1). **Rejeu** des
    19 fichiers qui citent les points d'avancement ou l'export du tableau de bord : 19 verts (290 essais).
    **Limite** : un compte qui lit chaque ligne par des portées étroites ne reçoit pas ces totaux (côté prudent, essayé).
  - **m1 — fait** (CH-190). Essai rouge d'abord (2 échecs : `[]` pour une décision et une connexion d'Alpha, `FORBIDDEN` pour un
    élément de Bêta, le projet Bêta et un identifiant inexistant). Dans `check`, le refus neutre d'une règle de cible d'élément
    n'est plus levé pour `history.list` d'un compte actif : l'appel passe et le filtre de l'historique rend une liste vide dans
    tous les cas ; aucune trace. Une entité lue de façon prouvée garde le refus ordinaire. **Mutation** m1-1 (ligne retirée) :
    **tuée** (2). Limite L8.
  - **m3 — fait** (CH-191). Constat : `WorkspaceSession.service` garde la première fabrique ; un Journal lu avant la construction
    d'`AccessService` aurait laissé le repli permissif pour toute la session. Dans l'application, `access` construit déjà son
    service à `onSessionOpen` : l'ordre inverse n'arrivait pas en parcours réel (**lu dans le code**, `access/index.ts`). Correction :
    le service de session est une case remplie par `provideHistoryModuleRule` et relue par `historyModuleRuleOf` à chaque appel ;
    repli **fermé** (`CLOSED_HISTORY_MODULE_RULE`). Essais (rouges d'abord, 2) : ordre inverse sur une session réduite à ses
    services ; vrai serveur, règle retirée de la case : le Journal d'un lecteur de tout l'espace ne montre plus aucun événement
    de connecteur ni d'enregistrement, puis les remontre. **Mutations** : m3-1 repli ouvert : **tuée** (2) ; m3-2 inscription hors
    de la case : **tuée** (4). **Limite** : le repli fermé retire tout événement du cas par défaut du Journal (pas seulement ceux
    des six modules), tant que la règle manque.
  - **m4 — fait** (essais seuls). (1) Page complétée avec `includeIncomingLinks` : le lien entrant est rendu quand l'événement
    plus récent est retiré — mutation m4-1 (`includeIncomingLinks` oublié à la relecture des lots) : **tuée** (1). (2) Deux
    réunions aux droits différents (« Lire les enregistrements d'une réunion » sur une seule) : seuls ses événements sont gardés
    — mutation m4-2 (mémoire commune à toutes les réunions) : **tuée** (2).
  - **m5 — fait** (CH-193) : commentaire de `src/core/domain/history-page.ts` corrigé ; le calcul n'est pas changé (demande D16 (a)).
  - **m6 — fait** (CH-192). Essai rouge d'abord (2 échecs). `moduleEventReader` : un événement d'enregistrement rattaché à une
    réunion est gardé si `recordings.meeting` **ou** `recordings.list` est accordée sur la réunion (une permission sur le projet ou
    sur l'espace couvre la réunion). **Mutations** : m6-1 `recordings.list` oubliée : **tuée** (1) ; m6-2 décision élargie à la
    lecture des réunions : **tuée** (3) ; m6-3 : une clause « sur le projet », ajoutée d'abord, **survivait** (redondante avec la
    décision sur la réunion) — clause retirée. L'essai de la relance 1 (« Noé ») est inversé.
  - **Attentes adaptées pour m1 et m6** (liste plus haut) : quatre fichiers. **Rejeu** des 247 fichiers qui lisent l'historique,
    le Journal ou les enregistrements : 246 verts ou ignorés après adaptation, 1 rouge (`acces-fuites-balayage-complet`).
  - **Migration — confirmé, corrigé** (CH-194). Essai d'observation rouge (`coord-d268-relance3-migration.test.ts`) : après un
    refus rendu neutre et un refus ordinaire d'un lecteur partiel sur le projet, `projects.migrations` rendait `revertible: false`.
    Correction : le compte des événements postérieurs ne prend plus les traces `access_denial`. Vert : 2 sur 2 (dont le témoin :
    une vraie modification rend toujours la migration non annulable). **Mutation** MIG-1 (condition inversée) : **tuée** (2).
    **Rejeu** des 44 fichiers qui citent une migration : 43 verts, 1 rouge (`acces-fuites-balayage-complet`).
  - **D11 (a) — fait** (CH-193) : commentaire d'`internalErrorData` corrigé. **D11 (b)** : limite L6.
  - **Fichiers du produit modifiés** : `src/backend/modules/access/service.ts`, `src/backend/modules/portfolio/service.ts`,
    `src/backend/modules/reports/service.ts`, `src/backend/modules/backup/audit.ts`, `src/backend/modules/core/project-migration.ts`,
    `src/core/access/history-last-kept.ts` (nouveau), `src/core/access/history-module-rule.ts`, et deux commentaires
    (`src/core/domain/history-page.ts`, `src/backend/util/errors.ts`). Essais nouveaux : `coord-d268-relance3-portefeuille`,
    `-historique`, `-migration`. Aucun rôle, aucun préréglage, aucune entrée du catalogue changé ; aucune dépendance nouvelle ;
    aucune variable d'environnement lue ; ni `.github/`, ni `docs/DECISIONS.md`, `docs/STATUS.md`, le registre, `docs/CONTRACTS.md`.
  - **UC** : UC-08 (visibilité selon les droits), UC-21 (portefeuille), UC-15 (points d'avancement) ; aucun UC clos.
  - **Rejeu final** (code terminé, un seul vitest) : 138 fichiers d’intégration (`access*`, `acces-*`, `sec*`, `coord-d268-*`,
    `bao8-*`, `bao5-*`, `bao4-*`, `bao-16-*`, `bao-7-*`, `copies-*`, `d229-copies-*`, `meetings-guests*`, `portfolio*`, `f1a-*`,
    `history*`, `recordings*`, `a2-methodes*`) et tous les essais de `tests/unit` et `tests/unit-web` : **1 181 fichiers —
    1 172 verts, 3 ignorés, 6 rouges ; 14 203 essais réussis, 1 échec attendu, 83 ignorés, 17 échecs**. Les 17 échecs :
    - 3 : `acces-fuites-listes` (2) et `acces-fuites-balayage-complet` (1) — raison connue pour deux, raison nouvelle (B1) pour
      un (demande D13) ;
    - 14 : `one-wasm-component` (10), `one-wasm-parity` (2), `formats-pieces` (1), `formats-matrix` (1) — composant OneNote
      facultatif non préparé sur cette machine, mêmes échecs qu'à la relance 2 (**hypothèse** : sans rapport avec la relance).
  - **Vérifications** : `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « Frontières d'architecture :
    conformes. » ; `npm run lint:overlaps` : « aucun chevauchement trouvé ». `node scripts/build.mjs` : code 0, puis
    `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off` sur 13 fichiers (`portfolio`, `bao-16-portefeuille`,
    `bao-7-meteo`, `bao-7-rapport`, `bao-7-diaporama`, `sec2c-journal`, `migration`, `history-amont`, `access-consequences`,
    `access-consequences-reach`, `partage-projet`, `coord-d268-onglets`, `recordings`) : **18 réussis, aucun échec**.
  - **Non fait** : la suite `npm test` entière (les autres dossiers d'intégration) et la suite e2e entière n'ont pas été lancées ;
    aucun e2e nouveau (seules des données rendues changent ; la colonne « Dernière activité » vide et la section « budget »
    absente ne sont pas regardées à l'écran pour un lecteur partiel) ; rien n'est intégré à `claude/scr-integration`.
  - **Ouvert** : demandes D13 (essai à aligner), D14 (contrats, registre, annonces P-6), D15 (passages précisés), D16 ; D10 et
    D12 de la relance 2 ; aucune question au propriétaire.
- 2026-11-23 — **relance 4** (consignes d'ORCH recopiées plus haut ; tête de départ `ac83b084`). *(Session COORD-FUITES-D268, relance 4.)*
  - **Attente d'essai existant adaptée (CH-204), liste :** `tests/integration/baselines-cost.test.ts`, essai « MC12-R-2 : décision au
    niveau du projet… » — le compte « Zoé » (« Lire le budget » sur le seul projet A, aucune lecture d'élément) attendait le coût
    prévu de A ; depuis m2 (b) il n'est rendu qu'à un compte qui lit chaque élément. Zoé reçoit en plus la lecture des éléments de
    l'espace ; les deux attentes (A rendu, B nul) sont inchangées et prouvent toujours que le droit du budget se décide par projet.
    Aucune autre attente existante changée, hors D13 (CH-202).
  - **B1 — fait** (CH-196). Essai rouge d'abord (`coord-d268-relance4-refus-fichier.test.ts`, 2 échecs sur 3 : deux fichiers du
    dossier d'un élément existant non lu rendaient `{avis: 1, événements: 1, avance du numéro: 1}` contre 2 / 2 / 2 attendus, pour
    `backup.inspect` **et** pour `shell.openPath`). Correction : `recordDenial` reçoit le chemin demandé pour un refus neutre sur un
    chemin (« fichier source » et cible « chemin ») ; la clé est alors `compte|méthode|chemin|<chemin demandé>`, jamais la cible
    résolue. Deux fichiers du même dossier : 2 avis, 2 événements, numéro suivant avancé de 2, que l'élément existe (projet listé
    ou non) ou non ; le même fichier demandé deux fois reste dédoublonné (1). Vert : 3 sur 3. **Mutations** : B1-1 chemin non passé
    au refus « fichier source » : **tuée** (1) ; B1-2 chemin non passé au refus de cible « chemin » : **tuée** (1) ; B1-3 clé
    reprenant l'identifiant résolu : **tuée** (2). Conséquence : un élément existant non lu inscrit désormais une trace par fichier
    demandé (avant : une par élément et par minute).
  - **m1 — fait** (CH-197) : deux phrases de `docs/guide/06-risques-budget.md` (sections « Par année et par nature » et « Exporter
    le budget ») ; annonce P-6 écrite dans la fiche BAO-8. Rien d'autre dans ce guide.
  - **m2 (a) — vérifié, rien à corriger** : le budget de la ligne du portefeuille d'un lecteur partiel est déjà calculé sur les
    seules lignes lues (constat B2 de la relance 3 : lecteur de « Licences » seule 2 000 / 500 / 100, lecteur de « Matériel » seule
    1 000 / 7 777 / 333 ; `coord-d268-relance3-portefeuille.test.ts`, rejoué vert ; mutation B2-1 tuée à la relance 3). Le constat
    de la relecture (montants du projet entier) n'est pas reproduit sur cette tête.
  - **m2 (b) — fait** (CH-198). Essai rouge d'abord (`coord-d268-relance4-budget.test.ts` : le lecteur partiel recevait
    `budget.baseline` et `budget.current` à 3 000 / 8 277 / 433). Choix : un cliché de totaux ne se recalcule pas sur les lignes
    lues (la référence ne garde pas le détail) ; le coût prévu n'est donc rendu qu'à un compte qui lit chaque élément vivant du
    projet (filtre d'accès, cas `'baselines.compare'`) ; sinon `budget: null`, `budgetCaptured` inchangé, aucun refus inscrit.
    Témoins verts : mode individuel, lecteur de tout le projet non administrateur, lecteur de chaque élément par des portées
    étroites (rendu) ; sans « Lire le budget » (nul, comme avant). **Mutations** : m2-1 coût prévu toujours rendu : **tuée** (1) ;
    m2-2 lecteur de chaque élément par portées étroites oublié : **tuée** (1). Limite L9.
  - **m2 (c) — fait** : commentaire de `filterModuleView` corrigé (« agrégats gardés, sauf ceux du budget et de la charge… »). Le
    commentaire de `filterResult` (l. 1458-1461, « les agrégats… restent ceux du projet entier ») n'est pas touché (hors du passage) ;
    il reste vrai pour les autres modules, faux pour le budget et la charge.
  - **m3 — fait** (essais seuls, `coord-d268-relance4-sortie-erreur.test.ts`) : une panne provoquée dans chaque étape du vrai
    dispatcher de l'application (contrôle d'accès, filtrage des droits, revalidation `checkAccess`, fin d'opération) — la ligne
    est « [api] <étape> <méthode> : INTERNAL », sans message ni pile. Verts dès le premier lancement (le code était déjà corrigé).
    **Mutations** (erreur brute remise sur chaque ligne) : revalidation **tuée** (1), contrôle d'accès **tuée** (2), filtrage
    **tuée** (1), fin d'opération **tuée** (1).
  - **m4 — fait** (CH-199). Essai rouge d'abord (7 échecs : « [api] people.list : INTERNAL (Marie Durand 450) », un chemin, un
    code en minuscules, « E », un code de 42 caractères, un code suivi d'une pile). `printInternal` passe le code système par
    `sanitizeTechEvent` (le filtre du journal technique, une seule règle). Vert : 14 sur 14, et les 4 essais de la relance 2.
    **Mutation** m4-1 (code écrit tel quel) : **tuée** (7). Limite L11.
  - **m5 — fait** (CH-200) : fonction partagée `projectBudget` (`src/core/finance/project-budget.ts`), appelée par
    `FinanceService.budget` et par `budgetOfReadLines` ; essai d'égalité avec `computeBudget` et avec la réponse du module.
    **Mutation** (fiche du projet oubliée dans la fonction) : **tuée** (1). Limite L12 (troisième copie dans `core/baselines.ts`).
  - **m6 — fait** (CH-201). Choix le plus simple : rien de plus n'est gardé — la portée lue par l'auteur est déjà gardée avec le
    cliché (`scope`, non nulle si l'auteur ne lisait pas tout le projet) ; la ligne d'écart du budget dit alors « Budget au
    JJ/MM/AAAA (lignes que lisait l'auteur du point) : prévu … ». Un seul chemin (`contextOf`) pour l'écran (`report.latest`),
    le Word et le diaporama. Essai rouge d'abord (1 échec), puis vert ; témoin : point d'un lecteur de tout le projet sans mention.
    **Mutations** : m6-1 mention jamais écrite : **tuée** (1) ; m6-2 mention toujours écrite : **tuée** (1). Annonce P-6 écrite
    dans la fiche BAO-7. Limite L10.
  - **Mutation qui survivait (D12a) — essai ajouté** : les réponses de `finance.budget` rendues pendant l'export du tableau de bord
    et la création d'un point (appels imbriqués, relevés par un espion sur `app.call`) sont comparées à l'appel direct et au
    monde sans la ligne cachée, explications comprises. D'abord rouge pour une raison d'essai (le coût des ressources n'est joint
    qu'à la lecture directe : mis à part), puis vert. **Mutation** (explications d'origine gardées quand `callInfo().depth > 0`) :
    **tuée** (2).
  - **D13 — fait** (CH-202) : `acces-fuites-listes.test.ts`, l'attente de la dernière activité devient « Création : D-2
    « Décision lisible ajoutée » » ; cet essai est vert. L'autre essai rouge du fichier et le balayage ne sont pas touchés.
  - **D16 (b) — confirmé, corrigé** (CH-203). Essai d'observation rouge (`coord-d268-relance4-migration.test.ts` : après
    `access.assign` d'un rôle de portée « projet », `projects.migrations` rendait `revertible: false`). Le module `access`
    n'inscrit sur un projet que deux sortes d'événements (**lu dans le code** : `access_denial`, `access_assignment` pour
    `access.assigned` et `access.unassigned`) — **constat faux, corrigé à la relance 5** : il en inscrit **trois** ; la troisième
    est le changement de propriétaire (`access.owner_changed`, genre `project`, inscrit sur la fiche du projet par
    `transferProjectOwner`), qui comptait déjà et compte toujours dans l'activité. **La correction décrite ici est retirée à la
    relance 5** (choix de la coordination, CH-207) ; le compte des événements postérieurs ne prend plus ni l'une ni l'autre. Vert :
    2 sur 2 (attribution puis retrait : toujours annulable, annulation réussie ; témoin : une vraie modification la rend non
    annulable). **Mutation** (`access_assignment` recompté) : **tuée** (1).
  - **Fichiers du produit modifiés** : `src/backend/modules/access/service.ts`, `src/backend/modules/finance/service.ts`,
    `src/backend/modules/reports/service.ts`, `src/backend/modules/core/project-migration.ts`, `src/backend/api/dispatcher.ts`,
    `src/core/reports/report-values.ts`, `src/core/finance/project-budget.ts` (nouveau), `docs/guide/06-risques-budget.md`.
    Essais nouveaux : `coord-d268-relance4-refus-fichier`, `-budget`, `-sortie-erreur`, `-migration`. Essais existants touchés :
    `acces-fuites-listes.test.ts` (une attente, D13), `baselines-cost.test.ts` (un compte témoin, CH-204). Aucun rôle, aucun
    préréglage, aucune entrée du catalogue changé ; aucune dépendance nouvelle ; aucune variable d'environnement lue ; ni
    `.github/`, ni `docs/DECISIONS.md`, `docs/STATUS.md`, le registre, `docs/CONTRACTS.md`.
  - **UC** : UC-08 (visibilité selon les droits), UC-18 (budget), UC-15 (points d'avancement) ; aucun UC clos.
  - **Rejeu** (code terminé, un seul vitest à la fois), en deux lancements :
    1. 150 fichiers d'intégration des familles touchées (`access*`, `acces-*`, `sec*`, `coord-d268-*`, `bao8-*`, `bao5-*`,
       `bao4-*`, `bao-16-*`, `bao-7-*`, `bao10-*`, `copies-*`, `d229-copies-*`, `meetings-guests*`, `portfolio*`, `f1a-*`,
       `history*`, `recordings*`, `a2-methodes*`, `baseline*`, `finance*`, `report*`, `migration*`, `a5-*`…) : **145 verts,
       1 ignoré, 4 rouges ; 1 521 essais réussis, 1 échec attendu, 11 ignorés, 4 échecs** — `acces-fuites-listes` (1) et
       `acces-fuites-balayage-complet` (1), raison connue BAO-8-D9 (lue dans la sortie pour le premier : « non calculé (aucun
       taux) » contre « non montré (droit) ») ; `baselines-cost` (1), dû à m2 (b), adapté ensuite (CH-204) puis vert (8 sur 8) ;
       `bao4-temps` (1), hasard d'horodatage (demande D22), vert au rejeu du fichier seul (16 sur 16).
    2. 264 autres fichiers d'intégration qui citent une méthode touchée, et tous les essais de `tests/unit` et `tests/unit-web` :
       **1 308 fichiers — 1 300 verts, 2 ignorés, 6 rouges ; 15 610 essais réussis, 1 échec attendu, 104 ignorés, 20 échecs** —
       18 du composant OneNote facultatif non préparé sur cette machine (`one-wasm-component` 10, `one-wasm-parity` 2,
       `formats-pieces` 1, `formats-matrix` 1, `documents-one` 4 ; **hypothèse** : sans rapport avec la relance, mêmes fichiers
       qu'aux relances 2 et 3 pour les 14 premiers) ; 2 de `connectors-acces-realignement`, rouges à l'identique sur `ac83b084`
       (demande D17). Un premier lancement de ce second rejeu a été arrêté par la limite de temps de la machine (dix minutes),
       puis relancé en entier.
  - **Vérifications** : `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « Frontières d'architecture :
    conformes. » ; `npm run lint:overlaps` : « aucun chevauchement trouvé ». `node scripts/build.mjs` : code 0.
  - **e2e** (après `node scripts/build.mjs`, code 0) : `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off` sur
    15 fichiers (`bao-7-meteo`, `bao-7-rapport`, `bao-7-diaporama`, `baselines-cost`, `baselines`, `fin-b1-cout-references`,
    `migration`, `finance`, `bao8-budget-complet`, `sec2c-journal`, `sm05-journal-technique`, `portfolio`, `partage-projet`,
    `coord-d268-onglets`, `access-consequences`) : **19 réussis, aucun échec**. Typecheck (code 0) et les deux contrôles relancés
    après le dernier changement d'essai : mêmes résultats.
  - **Non fait** : la suite `npm test` entière (530 autres fichiers d'intégration, qui ne citent aucune méthode touchée) et la
    suite e2e entière n'ont pas été lancées ; aucun e2e nouveau — la mention de m6 et le coût prévu absent (m2 b) pour un lecteur
    partiel ne sont pas regardés à l'écran, seulement dans les réponses et les fichiers exportés ; rien n'est intégré à
    `claude/scr-integration`.
  - **Ouvert** : demandes D17 (deux essais rouges antérieurs), D18 (inscriptions, annonces P-6), D19 (passages précisés), D20 à
    D22 ; D10, D12, D14 à D16 (a) des relances précédentes ; aucune question au propriétaire.
- 2026-11-23 — **relance 5** (consignes d'ORCH recopiées plus haut ; tête de départ `d7e53d70`). *(Session COORD-FUITES-D268, relance 5.)*
  - **Départ** : la copie de travail était sur `14bbdd42` (première livraison) ; avancée sans fusion jusqu'à `d7e53d70`, tête
    distante de la branche, avant tout changement. Dépendances installées par `npm ci` (absentes de la machine).
  - **Attentes d'essais existants (CH-210)** : aucune changée hors des fichiers attribués. Dans les fichiers attribués :
    `coord-d268-relance4-migration.test.ts` réécrit en constat (D16 (b)).
  - **Bq1 — fait** (CH-205). Essai rouge d'abord (`coord-d268-relance5-budget.test.ts`, les trois lecteurs partiels — par objet,
    par objet avec `items.list`, par règle : `budget` rendu au lieu de nul après la suppression de « Matériel »). Correction : le
    cas `'baselines.compare'` du filtre décide « lit tout » avec les éléments supprimés compris (`readsAllItems(…, true)`). Vert :
    `budget: null`, `budgetCaptured: true`, `removed` vide, rien de la ligne, aucun refus inscrit ; témoins : lecteur de tout le
    projet et lecteur de chaque élément par objet, ligne supprimée comprise : coût prévu rendu (3 000 / 8 277 / 433 contre
    2 000 / 500 / 100). **Mutation** Bq1-1 (éléments vivants seuls) : **tuée** (3). Limite L9 corrigée, indice d'existence écrit.
    Recherche d'une suppression définitive d'élément (`DELETE FROM items` sous `src`) : aucune trouvée.
  - **Bq2 — fait** (CH-206). Essai rouge d'abord (lecteur partiel avec `items.list`, par objet et par règle : `report.get` rendait
    3 000 / 8 277 / 433). Correction : `readsStoredBudget` demande en plus la lecture de chaque élément du projet, supprimés
    compris (aide privée `readsEachItem`, décisions à blanc d'`items.get`). Vert : `report.get` budget nul, `report.latest` sans
    ligne d'écart, Word et diaporama sans rien de la ligne cachée, aucun refus inscrit ; ligne cachée supprimée après le point :
    toujours nul ; témoins : lecteur de tout le projet, et lecteur de chaque élément un à un avec la liste : totaux rendus.
    **Mutations** : Bq2-1 (condition retirée) **tuée** (3) ; Bq2-2 (éléments vivants seuls) **tuée** (1) ; Bq2-3 (`items.list`
    tenu pour « lit chaque élément ») **tuée** (5). Constat D23 (ce compte lit déjà « Matériel » par `items.list`). Limite L13.
  - **m1 (relecture r4) — fait** (CH-206). Essai rouge d'abord (auteur partiel avec `items.list` : ligne sans mention). À la
    création, la portée gardée n'est « tout le projet » que si l'auteur lit chaque élément vivant ; sinon les types des éléments
    qu'il lit (`['ligne_budgetaire']` dans l'essai). Vert : mention à l'écran (`report.latest`), au Word et au diaporama ; témoin :
    auteur qui lit chaque élément un à un : portée `null`, aucune mention. **Mutations** : m1-1 (ancienne portée) **tuée** (2) ;
    m1-2 (portée toujours partielle dès `items.list`) **tuée** (1). Limite L10.
  - **m5 (relecture r4) — fait, c'était simple** (CH-206) : `storedSnapshot` rend `scopeKnown` ; la mention n'est écrite que si la
    portée est connue et partielle. Essai rouge d'abord (point remis sous l'ancienne forme : mention écrite), puis vert.
    **Mutation** m5-1 : **tuée** (1).
  - **m4 (relecture r4) — fait** (CH-208) : commentaire de `filterResult` corrigé (« sauf ceux du budget et de la charge… »).
  - **D16 (b) — retiré** (CH-207) : `core/project-migration.ts` revient à `entity_kind <> 'access_denial'` (ligne identique à celle
    d'avant la relance 4), commentaire réécrit. Essai gardé comme **constat** (4 sur 4) : rôle de portée « projet » attribué,
    projet partagé en lecture, propriétaire changé — chacun rend la migration non annulable (annulation `CONFLICT` pour le
    premier) ; témoin sans geste : annulable, annulation réussie. **Mutation** (exclusion remise) : **tuée** (2). Constat faux du
    journal de la relance 4 corrigé sur place (trois sortes d'événements, **lu dans le code** : `access_denial`,
    `access_assignment`, `access.owner_changed` de genre `project`). Question Q2 écrite.
  - **m2 (relecture r3) — fait** (CH-209). Essai rouge d'abord (`coord-d268-relance5-historique.test.ts` : 4 lectures brutes de
    l'historique d'Alpha, 1 200 événements, pour un compte sans aucune lecture de l'historique ; 0 attendu). Raccourci
    `keepsNoHistoryOf` dans `lastKeptEvents` : rien n'est lu si aucune permission de `history.list` du compte ne peut toucher le
    projet et si le poste ne détient ni copie du projet ni copie d'un de ses éléments. Vert : 0 lecture par le port et par
    `portfolio.overview`, dernière activité `null` ; témoins : six comptes (administrateur, sans connecteurs, sans historique,
    par objet, par type, un seul projet) — résultat du port écrit en dur et égal à `history.list({ projectId, limit: 1 })` quand
    cet appel est permis ; projet copié et élément copié seul : événements gardés. **Mutations** : raccourci retiré **tuée** (1) ;
    copies ignorées **tuée** (1) ; copie d'élément ignorée **tuée** (1) ; copie de projet ignorée **tuée** (1) ; portée sans
    projet ignorée **tuée** (1) ; portée d'un projet ignorée **tuée** (1). Une première mutation survivait parce qu'une ligne du
    raccourci était redondante (cas « espace ») : ligne retirée. Durée non mesurée (limite L14).
  - **m3 (relecture r3) — fait** (essais seuls) : `history.list({ entityId })` sans compte choisi (« aucun compte n'est choisi sur
    ce poste ») et sous un compte désactivé resté choisi (« le compte « Dan » est désactivé. ») : `FORBIDDEN`, même réponse pour
    un identifiant existant et inexistant. Verts dès le premier lancement. **Mutation** (`account?.active` retiré) : **tuée** (2).
  - **m4 (relecture r3) — fait** (essais seuls, appel direct de `describeEvent` avec un cache et des décisions écrits à la
    main) : résumé stocké, événement d'élément, événement de lien (extrémité non lue, introuvable, charge de remplacement non
    lue). Verts dès le premier lancement. **Mutations** dans `portfolio/service.ts` (six : résumé toujours rendu, résumé rendu
    pour un objet non lu, titre d'un objet non lu, extrémité non lue citée, charge non lue citée, action brute au lieu
    d'« Activité ») : **toutes tuées** (1 chacune). Aucune ligne du module `portfolio` n'est changée.
  - **Écart de méthode, dit** : une première série de mutations de m2, m3 et m4 a tourné alors qu'un témoin de l'essai était
    encore rouge (attendu mal écrit) ; ses résultats sont écartés, toutes ont été relancées sur l'essai vert (résultats ci-dessus).
  - **Fichiers du produit modifiés** : `src/backend/modules/access/service.ts`, `src/backend/modules/reports/service.ts`,
    `src/backend/modules/core/project-migration.ts`. Fiches : celle-ci, `BAO-7-METEO-RAPPORT.md` (annonce P-6). Essais nouveaux :
    `coord-d268-relance5-budget` (11), `coord-d268-relance5-historique` (8) ; réécrit : `coord-d268-relance4-migration` (4).
    Aucun rôle, aucun préréglage, aucune entrée du catalogue changé ; aucune dépendance nouvelle ; aucune variable
    d'environnement lue ; ni `.github/`, ni `docs/DECISIONS.md`, `docs/STATUS.md`, le registre, `docs/CONTRACTS.md` ;
    `connectors-acces-realignement.test.ts` non touché (D17).
  - **UC** : UC-08 (visibilité selon les droits), UC-18 (budget), UC-15 (points d'avancement), UC-21 (portefeuille) ; aucun UC clos.
  - **Rejeu** (code terminé, un seul vitest à la fois) : 189 fichiers d'intégration des familles touchées (`access*`, `acces-*`,
    `sec*`, `coord-d268-*`, `bao8-*`, `bao5-*`, `bao4-*`, `bao-16-*`, `bao-7-*`, `bao10-*`, `copies-*`, `d229-copies-*`,
    `meetings-guests*`, `portfolio*`, `f1a-*`, `history*`, `recordings*`, `a2-methodes*`, `baseline*`, `finance*`, `report*`,
    `migration*`, `a5-*`, `stu-*`, `t12-*`, `sm08*`, `uc08*`, `partage-projet`, `connectors-acces*`, `changements-report*`) :
    **185 verts, 1 ignoré, 3 rouges ; 1 879 essais réussis, 1 échec attendu, 11 ignorés, 4 échecs** — `acces-fuites-listes` (1)
    et `acces-fuites-balayage-complet` (1), raison connue BAO-8-D9 (lue dans la sortie des deux : « non calculé (aucun taux) »
    contre « non montré (droit) ») ; `connectors-acces-realignement` (2), D17 (ancien texte attendu, aligné dans l'intégration
    par la coordination, non touché ici). Aucun échec dû à la relance.
  - **Vérifications** : `npm run typecheck` : code 0 ; `npm run lint:boundaries` : « Frontières d'architecture : conformes. » ;
    `npm run lint:overlaps` : « aucun chevauchement trouvé ».
  - **e2e** (après `node scripts/build.mjs`, code 0) : `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off` sur
    10 fichiers (`bao-7-meteo`, `bao-7-rapport`, `bao-7-diaporama`, `baselines-cost`, `baselines`, `fin-b1-cout-references`,
    `migration`, `portfolio`, `bao8-budget-complet`, `coord-d268-onglets`) : **12 réussis, aucun échec** (code 0).
  - **Non fait** : la suite `npm test` entière, les essais de `tests/unit` et `tests/unit-web`, et la suite e2e entière n'ont pas
    été lancés ; aucun e2e nouveau — rien de cette relance n'est regardé à l'écran, seulement dans les réponses et les fichiers
    exportés ; le raccourci de m2 n'est pas chronométré ; rien n'est intégré à `claude/scr-integration`.
  - **Ouvert** : question Q2 (propriétaire, sujet « équipe et droits ») ; demandes D23 (liste des éléments par `items.list`),
    D24 (inscriptions), D25 (passages précisés), D26 ; D10, D12, D14 à D16 (a), D18 à D22 des relances précédentes.

- 2026-11-24 — **annonce P-6 (D-271, moment A, ORCH)** : passage borné **CH-215** de BAO-8 (sous-étape 4a, relance 1) sur la migration
  de version : `src/backend/modules/core/project-migration.ts` (exécution, l. 266) et `src/core/domain/migration.ts` (plan, l. 211) :
  les définitions source et cible de `migrateFieldValues` deviennent les champs du type + `budgetToolFields` de chaque version, pour
  que les quatre clés de l'outil d'une ligne budgétaire ne soient pas perdues ; rien d'autre : le compte des événements de
  `revertible` (l. 375-379, vos passages CH-194, CH-203 et CH-207) n'est pas touché. Essais rejoués par BAO-8 :
  `tests/integration/sm06-changement-version.test.ts`, `tests/unit/migration-traits.test.ts`,
  `tests/integration/coord-d268-relance3-migration.test.ts`, `tests/integration/coord-d268-relance4-migration.test.ts`. *(Orchestrateur, moment A, D-271.)*

### 2026-11-24 — coordination : chantier clos (D-268, second envoi)

- Relances 1 à 5 relues au niveau 3, intégrées et vérifiées (vérification complète, D-268) ; fuites relevées closes pour la vague ; D23, Q2, D3, m3 et m4 renvoyés à « équipe et droits » (D-259) ; D25 (copie de `readsEachItem`) à reprendre. **Chantier clos** au registre et au README des chantiers. Ses essais (`tests/integration/coord-d268-*.test.ts`) passent en zone COORD : la relance 1 de l'étape 4a de BAO-8 aligne sous son passage CH-214 ceux qui rougissent pour la raison voulue (mots « commandé » et « payé », D-271). *(Orchestrateur, D-268.)*

### 2026-11-27 — annonce de la coordination (P-6, D-274)

- EQUIPE-DROITS, étape 1a, corrige la fuite des lignes d'accès de l'historique (CH-262) et la limite L2 (projet fantôme sur le chemin du noyau, CH-264). L'attente de la mutation 3 de `coord-d268-historique-module` change volontairement. *(Orchestrateur, moment A, D-274.)*
