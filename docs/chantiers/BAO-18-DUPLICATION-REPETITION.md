# BAO-18 — Modèle ou duplication d'un projet géré par une méthode ; répétition des actions à statuts

> **Réponse du propriétaire (2026-11-19, D-259, par bouton, mot pour mot) à Q1 élargie : « Oui, elle compte (Recommandé) »** — option : « L'action suivante est une vraie action du projet ; l'action terminée reste visible, avec son historique ; rien n'est créé sans le geste d'une personne. » Effet : **l'étape A part tout de suite** (elle n'attend plus rien) ; l'action suivante compte dans l'avancement, les retards, les rappels et le tableau de bord ; l'action terminée n'est pas archivée ; l'étape B attend toujours l'intégration de BAO-2 (et de GANTT-LIENS). Partout où la fiche dit « en attente de Q1 », lire « Q1 répondue ».

- **Branche** : `claude/bao-18-duplication`
- **UC** : UC-05 (« créer un projet avec aide adaptée », `docs/USE_CASES.md` l. 13) et UC-04 (la méthode et sa version
  restent associées au projet, l. 12) pour la duplication ; UC-16 (« suivre actions et tâches », l. 34) pour la répétition ;
  UC-36 et UC-42 en contrainte (droits, réplication, fichier du projet). Aucun autre UC n'est promis.
- **État** : actif — session lancée le 2026-11-19 (D-259) ; étape A intégrée par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relue ; **étape B livrée sur la branche le 2026-11-20 (vague D-262), à intégrer** (voir le journal)
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen (confirmé par la coordination au moment A). Raison : réemploi de moteurs
  existants (copie de T9, échéance qui se répète de T11b) ; les droits et la réplication sont des contraintes à respecter,
  pas un travail de sécurité neuf. Le niveau 3 n'est pas utile.
- **Mission** : Réponses du propriétaire (2026-11-19, D-259, mot pour mot) : il a coché « Exports et portefeuille » et
  « Duplication, agile, alertes » parmi les outils utiles à lancer maintenant. Ce chantier tient la ligne BAO-18 du relevé
  `docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md` (l. 47) : « Modèle ou duplication d'un projet géré par une méthode ;
  répétition des actions à statuts » ; manque relevé : « modèles seulement pour « Tableau libre » (`board-copy.ts:53-55`) ;
  répétition refusée pour une carte à statuts (`automations/service.ts:398`) » ; taille « moyen ». Lecture de la coordination : la coche « Duplication, agile, alertes » lève la réserve de
  D-112 (2) (« copier un projet qui suit une méthode : **pas maintenant** », 2026-11-02). Deux étapes, chacune livrable
  seule ; **ordre : étape A d'abord (Q1 répondue, D-259), étape B après l'intégration de BAO-2 et de GANTT-LIENS** (voir « Préalables ») :
  1. **Étape A — l'échéance qui se répète sur une action à statuts** (**Q1 répondue par le propriétaire, D-259 ;
     livrée sur la branche, à intégrer** ; le comportement ci-dessous suit la réponse en tête de fiche). Quand une action à statuts d'une série passe à un
     statut de catégorie « terminé », l'action suivante est créée (mêmes titre, champs, étiquettes, cases décochées ;
     échéance suivante ; **statut de départ** de la méthode). L'action terminée **reste telle quelle** : jamais archivée,
     jamais changée. « Annuler » est offert.
  2. **Étape B — dupliquer un projet géré par une méthode.** « Dupliquer un projet… » crée un projet neuf de la **même
     méthode et de la même version** : fiche du projet, éléments des types choisis (statut de départ), dates gardées,
     décalées ou vidées, dépendances internes, parent d'un élément (BAO-2), fin prévue des étapes. Un projet clos ou
     archivé sert de **modèle** : on le duplique (aucune galerie nouvelle, voir Q3).
- **Préalables** (ordre fixé par la coordination au moment A) : **étape B** après l'intégration de **BAO-2** (contrat du
  parent d'un élément) et de **GANTT-LIENS** (contrat des liens : `dependencyType`, `lagDays`) ; elle part de la tête
  d'intégration qui les contient. **Étape A** : partie après la réponse du propriétaire à **Q1 élargie** (D-66, D-69, D-112 (5) ;
  réponse D-259 en tête de fiche) ; elle ne dépend ni de BAO-2 ni de GANTT-LIENS.

## Résultats attendus

- **Étape A — répétition d'une action à statuts.**
  - `automation.setDueRepeat` accepte une action à statuts **si son type a au moins un statut de catégorie `done`** ; sinon
    refus dit (« Ce type n'a pas de statut terminé : son échéance ne se répète pas. »). Le refus d'aujourd'hui (l. 398)
    disparaît pour ces types seulement. Preuve : essais d'intégration rouges d'abord (`tests/integration/bao18-*.test.ts`).
  - `automation.beginRun` (`sourceKind: 'due'`) sur une action à statuts exige un statut de catégorie `done` (au lieu de la
    marque `board_done`) ; mêmes gardes que pour une carte (série active, pas en pause, carte porteuse, échéance inchangée,
    exécution déjà faite). Preuve : essais d'intégration (refus si l'action n'est pas terminée, deux appels → une avance).
  - Une section « Échéance qui se répète » dans la fiche d'une action à statuts (nouveau composant), réglage comme pour une
    carte (cadence, jours de travail, pause, mise de côté). Après « changer le statut » vers un statut terminé **dans la
    fiche**, l'action suivante est créée par l'écran de cette personne ; un message dit la date suivante et propose
    « Annuler ». Une action terminée ailleurs (autre écran, autre poste, import) : la section propose « Créer l'action
    suivante » à l'ouverture de la fiche. Preuve : `tests/unit-web/bao18-*` et e2e sur le produit construit.
  - L'action terminée garde son statut, ses commentaires, ses cases et son historique ; elle compte comme terminée dans
    l'avancement. Rien d'autre ne change de statut. Preuve : essai d'intégration (empreinte de l'action terminée avant et
    après ; avancement du projet = +1 élément compté, +1 terminé).
  - Deux postes : la même échéance n'avance qu'une fois (clé série + ancienne échéance, réclamation existante). Preuve :
    essai à deux postes sur le modèle de `tests/integration/t11-echeance-deux-postes.test.ts`.
- **Étape B — duplication.**
  - Calcul pur nouveau `src/core/domain/project-copy.ts` : d'après ce que l'écran a lu, le **plan** de la copie, vérifié
    **avant toute écriture** (borne d'éléments, types choisis, dates, références, parents, liens). Au-delà d'une borne :
    rien n'est créé. Preuve : essais unitaires rouges d'abord, au moins trois mutations tuées.
  - Moteur nouveau (sans React, `call` injecté, modèle `board-copy-run.ts`) : suite d'opérations **existantes**, aucune
    méthode de copie côté serveur. Non atomique, et dit : un arrêt laisse un projet partiel que la personne ouvre, complète
    ou supprime ; le projet source n'est jamais touché. Preuve : essai d'intégration qui rejoue le moteur contre le vrai
    module, avec deux postes (le projet copié arrive sur l'autre poste).
  - Fenêtre « Dupliquer un projet… » (page des projets seulement) : choix des
    types, des dates (garder, décaler de N jours, vider), nom « Copie de X ». Clavier, focus rendu, lecteur d'écran, thème
    sombre. Preuve : `tests/unit-web/bao18-*` et e2e.
  - Droits : avant d'écrire, `projects.create` et les droits de l'espace (sans projet), lus **sans trace**, comme T9
    (`useBoardCopyRights`, `views/use-board-copy.ts` l. 38) ; un refus après la création arrête la copie, dit le projet
    partiel et ne crée rien de plus. Seuls les éléments que le compte lit sont copiés. Preuve : essai d'intégration avec un
    compte partiel (aucun événement `access.denied` ; un élément illisible n'est pas copié et le bilan le dit).
- Guide : une section « L'échéance qui se répète sur une action à statuts » après la section « L'échéance qui se répète »
  (`docs/guide/04-projets-vues.md` l. 792-808), et une section « Dupliquer un projet » à la fin du chapitre 4. Aucune
  phrase existante modifiée.

## Fichiers attribués (seuls modifiables)

- `src/core/domain/project-copy.ts`
- `src/core/domain/status-repeat.ts`
- `src/renderer/features/projects/project-copy/**`
- `src/renderer/features/projects/status-repeat/**`
- `tests/unit/bao18-*.test.ts`
- `tests/integration/bao18-*.test.ts`
- `tests/unit-web/bao18-*.test.ts`
- `tests/unit-web/bao18-*.test.tsx`
- `tests/e2e/bao18-*.spec.ts`
- `tests/fixtures/bao18/**`
- `docs/chantiers/BAO-18-DUPLICATION-REPETITION.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `docs/guide/04-projets-vues.md` : les deux sections nouvelles décrites ci-dessus. Aucune phrase existante modifiée ;
  la phrase de la l. 796 (« La carte doit être sans étapes… ») reste telle quelle : ta section dit l'exception.

Aucune méthode, aucune table, aucun droit nouveaux : **rien** à ajouter à `catalog.ts`, `recovery-fields.ts`,
`f3b-garde-inventaire.test.ts` ni `migrations-frozen.test.ts` (vérifie-le à la fin et dis-le au journal).

## Passages bornés

- `src/backend/modules/automations/service.ts` (module de T11, clos → COORD), **étape A** :
  - l. 398 : la condition `!type || type.workflow` devient « type absent, ou type à statuts sans statut de catégorie
    `done` » ; message nouveau pour ce second cas. La l. 396-397 et la suite ne changent pas.
  - l. 577-578 (`beginDueRun`) : pour une action à statuts, la condition `type.workflow` est retirée de la l. 577 et la
    l. 578 (marque `board_done`) est remplacée, **pour ce seul cas**, par « statut courant de catégorie `done` » (lu par
    `stateCategory`, `core/domain/method-model.ts`). Pour une carte sans statuts, rien ne change.
  - Les gardes restent sous `if (!this.replayed)` (l. 396 et 569) : un poste d'une version ancienne rejoue sans refus.
    Aucune autre ligne ; aucun contrat changé (`automation.*` garde ses paramètres).
- `src/renderer/features/projects/ItemEditor.tsx` (zone COORD), **étape A** : (1) l'import du composant de
  `status-repeat/` et **une** ligne qui le rend **juste après** `<CardAutomations … />` (l. 494),
  **après la ligne de BAO-2** (rendue après `<CardReuse … />`, l. 493 ; BAO-2 intégré d'abord) ; (2) **une** ligne juste après
  `toast.success(…)` de la transition (l. 251) qui publie « action passée à un statut terminé » sur le petit canal propre
  à `status-repeat/` (projet, élément, statut atteint). Rien d'autre. Ce fichier est aussi visé par BAO-2 (sous-tâches) :
  lignes voisines, l'orchestrateur fusionne. BAO-4 n'y touche pas.
- `src/renderer/features/projects/ProjectsPage.tsx` (zone COORD), **étape B** : un bouton « Dupliquer un projet… » ajouté
  **après** celui de « Créer à partir d'un modèle ou d'un tableau… » (l. 183-185), son état et la ligne qui rend la fenêtre
  (après la l. 197), avec les imports. Les boutons existants ne bougent pas.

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

## Précisions du moment A pour BAO-18

**Pourquoi la répétition est refusée aujourd'hui (lu dans le code et les décisions)**

- Le refus est dans `setDueRepeat` (`src/backend/modules/automations/service.ts` l. 398) : « Une carte à statuts ne se
  répète pas : son échéance est celle du tableau de bord. » Le même interdit est dans `beginDueRun` (l. 577) et l'écran
  cache toute la section pour un type à statuts (`CardAutomations.tsx` l. 31 : `!type.workflow`).
- Raison 1 : l'avance part de la coche « Terminé » (`board_done`, l. 578 ; écran : `use-due-repeat.ts`, événement
  `card.done`). Cette coche n'existe que pour une carte **sans statuts** (`cardHasDoneBox`, `core/domain/board-done.ts`
  l. 25) : une action à statuts n'a donc aucun signal « terminée » pour ce moteur.
- Raison 2 : l'avance d'une carte **archive l'occurrence** et laisse une carte propre (`automation-due.ts`, en-tête,
  D-112 modifiée). Sur une action à statuts, archiver l'action terminée la retirerait du tableau ; et D-66 et D-69 disent
  que le Kanban et ses automatisations **ne font jamais avancer le projet** (ni étape, ni avancement, ni tableau de bord).
  D'où « son échéance est celle du tableau de bord ».
- **Donc, pour une action à statuts** : le signal est le **statut** (catégorie `done`), changé par la personne là où il se
  change déjà (volet « Statut » de la fiche, D-73) ; l'action terminée n'est **jamais** archivée ni modifiée ; l'action
  suivante est une **action neuve** au statut de départ. Le logiciel ne change le statut d'aucune action. **Proposition
  soumise au propriétaire, pas une décision** : la série reste une automatisation du Kanban (tableau obligatoire, l. 394-395),
  et l'action neuve compterait dans l'avancement, les retards, les rappels, le tableau de bord et le portefeuille, ce que
  D-66 (1) et D-69 (2) excluent pour le Kanban ; l'action terminée laissée telle quelle s'écarte de D-112 (5) (occurrence
  rangée, une seule carte propre). D'où Q1 élargie ; l'étape A attend sa réponse.
- Aucun essai existant ne fige le message de la l. 398 (`git grep "carte à statuts ne se répète" -- tests` : rien).

**Étape A : réutilise (règle CH-12)**

- Règle de cadence et calcul des dates : `validateRule` (`core/domain/automation-dates.ts` l. 55), `advanceDates` (l. 139),
  `advanceWorkdayDates` (l. 233), `dueKeyOf` (l. 168), `judgeModeChange` (`core/domain/automation-repeat.ts`). Rien de neuf.
- Stockage : la table existante `automation_due_repeats` (série, carte porteuse, cadence, pause, mise de côté) et
  `automation_due_occurrences` (`automations.0002_due_repeats`). **Aucune migration.** Piège : `view_key` est obligatoire
  (l. 393 : la carte doit être dans un tableau) ; les méthodes fournies ont un tableau qui porte le type « action »
  (`core/methods/builtin/*` : `{ key: 'kanban', kind: 'kanban', typeKeys: ['action'] }`). Un type à statuts absent de tout
  tableau : refus dit, inchangé, écrit en limite au guide.
- Suite écran : prends `automation-due.ts` (`runDueRepeat` l. 116) comme modèle, **sans** l'étape d'archivage (d) : (a)
  tout vérifier avant d'écrire ; (b) `automation.beginRun` ; (c) action neuve par `runCardCopy` / `planCopyPlacements`
  (`views/card-copy-run.ts` l. 99 et 218 : la recette de T5, `core/domain/card-copy.ts`) ; (e) `automation.finishRun` avec
  `nextCard` (la série passe à l'action neuve, `advanceSeries`). « Annuler » : modèle `automation-undo.ts` (`undoRun` l. 27) ;
  l'action neuve va à la corbeille (`items.delete`, restaurable, A4) **seulement** si elle n'a pas changé depuis (relire par
  `items.get`, comparer le `rev`) ; sinon le message dit pourquoi ; puis `automation.markUndone`.
- État et droits à l'écran : `useAutomations` (`views/use-automations.ts` l. 150) importé tel quel ; droits lus sans trace
  (`permissionFor` / `callIfAllowed`, `src/renderer/components/permissions.ts` l. 70 et 80 ; `readProjectRights` l. 148).
  **Jamais un appel « pour voir »** qui inscrirait un refus au Journal en équipe (défaut trouvé à D-257).
- La pause des automatisations du projet (l. 567) s'applique aussi : la section le dit. Un projet prêté, une copie
  (`isCopy`, `projects/copy-text.ts`) ou un compte sans le droit : section en lecture seule, phrase qui le dit.
- Le canal « action passée à un statut terminé » vit dans `status-repeat/` (même forme que `views/automation-events.ts`,
  `publishCardEvent` l. 15) ; **n'ajoute pas** de genre à `CARD_EVENTS` (`core/domain/automation-events.ts` l. 7, contrat
  de T11).

**Étape B : réutilise (règle CH-12)**

- Moteur de copie de T9 : `views/board-copy-run.ts` (ordre fixe, non atomique, arrêt, bilan), `core/domain/board-copy.ts`
  (`cutName`, `COPY_PREFIX`, `PROJECT_NAME_MAX` ; `copyBoardName` l. 45). Recette d'un élément : `copyRecipe`
  (`core/domain/card-copy.ts`) : titre, champs saisis (ni calculés ni vides), noms des étiquettes, listes à cocher
  décochées. **N'écris pas une seconde recette.** Droits de la copie : modèle `useBoardCopyRights` (`views/use-board-copy.ts`).
- `isFreeBoardProject` (`board-copy.ts` l. 53-55) **ne change pas** : la copie d'un tableau libre reste celle de T9 ; ta
  fenêtre propose la duplication aux projets qui **ne sont pas** des tableaux libres (et renvoie vers « Copier le tableau »
  sinon).
- Ordre d'écriture proposé (vérifie chaque méthode et ses paramètres au code) :
  1. `projects.create` (nom « Copie de X », description, champs de la fiche valides pour la même version, **sans code**,
     `methodKey` et `methodVersion` de la source ; version dépréciée : refus dit, comme T9) ;
  2. `phases.plan` pour la fin prévue de chaque étape (dates gardées, décalées ou vidées) ;
  3. éléments, par `items.create` (`core/contracts/api/core.ts` l. 474-483 : `phase` et `methodElement` repris), **parents
     d'abord** (ordre topologique du parent de BAO-2), chaque nouvel identifiant noté dans une table « ancien → neuf » ;
  4. parent posé **à la création** par `parentId` de `items.create` (BAO-2.md l. 40), avec l'identifiant **neuf** du
     parent ; `items.setParent` seulement si le contrat intégré l'exige ;
  5. étiquettes (par leur nom) et listes à cocher (décochées), comme T9 (`label.create`, `label.attach`,
     `checklist.addList`, `checklist.add`) ;
  6. dépendances **internes** (`links.create`, `kind: 'depends_on'`) avec les identifiants neufs, **type et décalage
     compris** (`dependencyType`, `lagDays` de GANTT-LIENS) ; une dépendance vers un autre projet n'est **pas** copiée
     (dite au bilan) ;
  7. champs `reference` : réécrits vers l'élément copié quand la cible est copiée, sinon vidés et dits au bilan.
- **Jamais copiés** (dits dans la fenêtre avant le clic) : statuts (chaque élément part au statut de départ), historique,
  commentaires, pièces jointes, documents et leurs versions, réunions, décisions de jalon, références (lignes de base),
  budget du module Finance, temps passés, automatisations et répétitions, rôles de projet (personnes), colonnes propres
  du tableau (le projet neuf a les colonnes de départ, K-LIBRE). Les champs `person` sont repris tels quels (recette T5).
- Dates : « garder », « décaler de N jours » (jours du calendrier, `dayNumber` / `fromDayNumber`, `core/domain/dates.ts`,
  jamais `toISOString`) ou « vider ». Le décalage s'applique à tous les champs `date` des éléments et aux fins prévues des
  étapes. Le décalage en jours de travail n'est pas promis (limite).
- Borne [H] : 500 éléments au plus, vérifiée avant toute écriture (sur le modèle de `BOARD_COPY_CARDS_MAX`, `board-copy.ts` l. 23, qui vaut 200 : la différence est dite au guide).

**Droits, réplication, fichier du projet**

- Lecture de la source : seulement ce que le compte lit (`items.list`, `phases.overview`, `links.list`) ; un élément refusé
  n'est pas copié, et le bilan donne leur nombre. Écritures : avant d'écrire, `projects.create` et les droits de l'espace
  (sans projet), comme T9 ; un refus après la création arrête la copie, dit le projet partiel et ne crée rien de plus.
- Source refusée : une **copie partielle** reçue du point (`project.copy === true`, `entities.ts` l. 170) et une copie
  **rendue** (`handedBack`, l. 176) ne se dupliquent pas (contenu incomplet ou plus à soi), ni un projet **prêté à ce
  poste** (contenu seulement prêté) ; phrase dite (Q2).
- Réplication : chaque opération est une méthode existante, déjà captée et rejouée ; le projet neuf voyage comme tout
  projet. Aucune méthode composée nouvelle (donc aucun ajout aux inventaires).
- Fichier du projet : le projet neuf est un projet ordinaire de ce poste ; le projet source n'est ni lu en fichier ni
  changé. Duplication d'un projet **prêté** à ce poste : refusée (Q2, choix de la coordination en attendant la réponse).

**Ordre avec BAO-2 et GANTT-LIENS (écrit pour l'orchestrateur)**

- BAO-2 prépare un parent d'élément pendant la vague. **Ordre** : BAO-2 est intégré **avant** le début de l'étape B ;
  l'étape B relit alors le contrat réel du parent (champ ou lien, méthode d'écriture) et le copie (point 4 ci-dessus).
- Secours, **seulement sur décision écrite de la coordination** (l'ordre retenu est « après BAO-2 et GANTT-LIENS ») : si l'étape B doit partir avant BAO-2, elle copie sans parent **et le dit** dans la fenêtre ; à l'intégration de BAO-2,
  une Demande de cette fiche ajoute la copie du parent (ou BAO-2 l'ajoute dans `project-copy/` par passage accordé). Aucune
  copie ne perd un parent sans le dire.
- Même règle pour GANTT-LIENS : sans son contrat, les liens sont copiés « fin → début » sans décalage, et la fenêtre le dit.

**Inventaires et essais d'autres chantiers**

- `src/backend/modules/sync/recovery-fields.ts`, `tests/integration/recovery-fields-inventory.test.ts`,
  `tests/integration/f3b-garde-inventaire.test.ts`, `tests/unit/migrations-frozen.test.ts`,
  `tests/integration/connectors-portees.test.ts`, `tests/unit/presets-sans-assistant.test.ts` : aucune méthode, table ni
  lecture nouvelle → rien à ajouter ; **lance-les** une fois et écris le résultat au journal.
- Catalogue `src/core/access/catalog.ts` : aucun ajout (la duplication n'a pas de droit propre : elle demande ceux de
  chaque méthode appelée, `projects.create` d'abord, l. 223 ; la répétition garde `automation.setDueRepeat`, l. 932).
- Export anonymisé `src/backend/modules/backup/anonymize.ts` : aucune table nouvelle → non concerné.
- Essais qui pourraient devenir rouges (à mettre en **Demande**, l'orchestrateur les adapte) :
  `tests/integration/t11-echeance-*.test.ts` et `tests/e2e/t11-echeance.spec.ts` si l'un attend la section absente d'une
  action à statuts ; `tests/e2e/t9-modeles-tableau.spec.ts` (clique `from-model-open` et vérifie le focus rendu, l. 31 et
  73) si le bouton nouveau change l'ordre de tabulation.

**Pièges**

- Ne réécris pas le comportement d'une carte sans statuts : tous les essais T11 et CAL de l'échéance qui se répète
  (`tests/integration/t11-echeance-*.test.ts`, `cal-echeance-repetee-jours.test.ts`, `cal-cadence-serveur.test.ts`) doivent
  rester verts sans changement.
- Mots simples : « action », « statut », « terminé », « dupliquer » ; pas « workflow », « template », « clone ».
- La transition dans `MeetingView.tsx` (l. 50) ne publie rien : l'action suivante est alors proposée à l'ouverture de la
  fiche (limite écrite au guide).

**Risques de chevauchement dans la vague**

- BAO-2 (sous-tâches) : `ItemEditor.tsx` et le contrat du parent ; ordre écrit ci-dessus.
- GANTT-LIENS : contrat des liens ; l'étape B copie ses champs après son intégration.
- BAO-19 (agile) et BAO-21 (notifications et visa) : peuvent toucher la fiche d'un élément, le Kanban ou les automatisations ;
  la ligne 398 et les l. 577-578 de `automations/service.ts` sont à toi seul pendant l'étape A (à confirmer par la
  coordination).
- BAO-4 (temps passés), BAO-8 (budget complet), BAO-10 (marchés) : données non copiées par la duplication ; si elles
  s'intègrent avant l'étape B, la liste « jamais copiés » les nomme.
- BAO-13 (modèles de livrables) : « modèle » y désigne un modèle de document, pas de projet ; garde le mot « dupliquer ».

## Demandes au coordinateur

Demande déjà prévue au moment A, à confirmer ou retirer par la session :
- **BAO-18-D1** (étape A, après Q1) — les commentaires du contrat `src/core/contracts/api/automations.ts` l. 173-174
  (« La carte est sans étapes ») deviennent faux : correction du commentaire par la coordination (aucun schéma changé).
  **Confirmée par la session (2026-11-19)** : le commentaire doit dire « La carte est sans étapes, ou c'est une action à statuts dont le type a un
  statut terminé (BAO-18) ». Aucun schéma changé.
- **BAO-18-D2** (étape A, trouvé par la relecture indépendante de la session) — `src/renderer/features/projects/views/AutomationsDialog.tsx`
  (l. 311-315, « Annuler » des exécutions récentes) et `views/use-automations.ts` (`undo`, l. 221-222) passent par l'annulation T11b (`undoDueRun`) pour
  **toute** exécution `sourceKind: 'due'`, y compris celles d'une action à statuts : l'action suivante y serait **archivée** sur le tableau (et resterait
  comptée dans l'avancement sans être visible), sans contrôle de version, au lieu d'aller à la corbeille. Demande : dans `use-automations.ts`, quand la
  carte de l'exécution est d'un type à statuts (`statusRepeatApplies` / `isStatusType`, `core/domain/status-repeat.ts`), appeler `undoStatusRepeat`
  (`status-repeat/status-repeat-run.ts`, exporté) au lieu de `undoDueRun` ; ou masquer « Annuler » pour ces lignes. Fichiers de T11 (COORD) : non touchés ici.
- **BAO-18-D3** — essais à surveiller à l'intégration : aucun n'a rougi ici (T11, CAL, inventaires, e2e `t11-echeance`). `ItemEditor.tsx` reçoit
  **deux** imports (le composant et le canal) au lieu d'un, plus les deux lignes prévues ; voisinage de BAO-2 à fusionner par l'orchestrateur.

- **BAO-18-D4** (relance 1, après l'intégration de BAO-2) — l'action suivante est créée par la recette de la copie (`status-repeat-run.ts`
  → `runCardCopy`, `views/card-copy-run.ts` ≈ l. 119 : `items.create` ne reçoit que `typeKey`, `title`, `fields`). Elle ne reprend donc **ni le parent**
  (sous-tâches de BAO-2), ni l'étape (elle prend l'étape courante du projet), ni les pièces jointes, ni les dépendances, ni les commentaires ; c'est dit au
  guide et dans l'aide de la section (`STATUS_HELP`). Demande : après l'intégration de BAO-2, reprendre `parentId` dans `card-copy-run.ts` (fichier de T5,
  COORD), ou permettre à `runStatusRepeat` de le passer ; **question ouverte au coordinateur** : l'étape de l'action terminée doit-elle être reprise
  (`phase` de `items.create`) plutôt que l'étape courante du projet ? Aucun changement de contrat demandé ici.
- **BAO-18-D2** : traitée par la relance 1 (passage borné accordé dans `views/use-automations.ts`) — voir le journal.
- **BAO-18-D5** (relance 1) — dans la fenêtre « Automatisations… », la phrase d'une annulation commence par celle de T11 (`undoSentence`,
  `views/automation-messages.ts`) : « Échéance qui se répète : 0 carte remise comme avant. » suivie de la phrase de BAO-18 (« C'est annulé : l'action
  suivante est dans la corbeille… »). Le « 0 carte remise comme avant » est exact mais maladroit ; demande facultative : omettre ce décompte quand il vaut 0
  et qu'une phrase suit (fichier de T11, non touché ici).

- **BAO-18-D6** (étape B) — `src/renderer/features/projects/ProjectsPage.tsx` (passage borné) : deux imports, un état `duplicating`, un bouton
  « Dupliquer un projet… » **après** « Créer à partir d'un modèle ou d'un tableau… » et une ligne qui rend la fenêtre juste après celle de
  `NewFromModelDialog`. Rien d'autre. Fichier aussi visé par d'autres chantiers de la vague (zone COORD) : l'orchestrateur fusionne. Aucun e2e T9 n'a
  rougi (`t9-modeles-tableau`, `t9-copier-tableau` : 7 réussis avec le bouton nouveau).
- **BAO-18-D7** (étape B) — `docs/guide/04-projets-vues.md` : section « Dupliquer un projet » ajoutée **à la fin** du chapitre 4 (après « Mon travail :
  « À faire cette semaine » »). D'autres sessions de la vague peuvent aussi ajouter en fin de chapitre : ordre des sections à fixer à la fusion
  (`tests/unit/bao18-duplication-guide.test.ts` exige seulement que la section vienne après « Mon travail : « À faire cette semaine » »).

## Questions au propriétaire

- **Q1 (élargie, posée par la coordination ; répondue par le propriétaire le 2026-11-19, D-259, réponse en tête de fiche).** « L'échéance qui se
  répète est un outil du Kanban (D-66, D-69 : il ne fait jamais avancer le projet). Pour une action à statuts, l'action
  suivante qu'il crée peut-elle compter dans l'avancement, les retards, les rappels, le tableau de bord et le
  portefeuille ? Et l'action terminée reste-t-elle telle quelle, ou est-elle rangée comme une carte (D-112 (5)) ? »
  Proposition soumise (non appliquée) : l'action suivante n'est créée que par le geste d'une personne (statut terminé dans
  la fiche, ou « Créer l'action suivante »), jamais en arrière-plan.
- **Q2. Dupliquer un projet qu'on n'a pas en propre ?** (projet prêté à ce poste, copie partielle, copie rendue).
  **Proposition prudente appliquée** : copie partielle, copie rendue **et projet prêté à ce poste** refusés (une copie
  durable d'un contenu seulement prêté contournerait la copie rendue, F3D).
- **Q3. Une galerie de modèles de projet ?** **Proposition prudente appliquée** : pas de galerie ; un projet clos ou archivé
  sert de modèle et se duplique. Une galerie (comme les modèles de tableau de T9, propres au poste) serait un chantier à
  part.

- **Q4 (étape B, posée par la session). Les dates de la fiche du projet suivent-elles le choix des dates ?** La fiche (l. 210-212) ne fait suivre le
  choix (garder, décaler, vider) qu'aux champs `date` des éléments et aux fins prévues des étapes. **Proposition prudente appliquée** : la fiche du projet
  garde ses dates (par exemple « Date de début », « Date de fin prévue » de la méthode par phases), et la fenêtre comme le guide le disent. Option :
  appliquer le même choix aux dates de la fiche.
- **Q5 (étape B, posée par la session). Un compte qui ne lit qu'une partie du projet peut-il en dupliquer la partie qu'il lit ?** La fiche (l. 67-68 et
  217-218) dit « seuls les éléments que le compte lit sont copiés ; le bilan donne leur nombre ». Vérifié au code : `items.list` rend **tous** les éléments
  à un compte qui a « Lister les objets » même si sa lecture d'un élément (`items.get`) est limitée par une règle (`tests/integration/connectors-compte-partiel.test.ts`
  l. 62-63) ; l'aperçu des droits ne dit pas, élément par élément et sans trace, lesquels sont lisibles (`partial`, `permissions.ts` l. 7-10). Copier la
  liste dupliquerait donc des éléments que le compte ne lit pas. **Proposition prudente appliquée** : sans lecture **entière** du projet (`projects.get`,
  `items.list`, `items.get`, `phases.overview`, `links.list`, `label.get`, `checklist.counts`, `checklist.list` accordées sans condition), la duplication est
  refusée avec sa phrase, rien n'est créé et aucun refus n'est inscrit (essai). Option : une lecture filtrée côté noyau (méthode ou filtre nouveau, hors
  de cette fiche : chantier à part).

## Journal

2026-11-19 — fiche écrite au moment A (D-259).
2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
2026-11-19 — réponse du propriétaire (D-259) inscrite en tête par la coordination.
2026-11-19 — **session BAO-18, étape A livrée sur la branche** (l'étape B attend BAO-2 et GANTT-LIENS ; rien n'en est codé).

- **UC** : UC-16 (répétition d'une action à statuts) ; UC-36 et UC-42 en contrainte (droits lus sans trace, deux postes). UC-04/05 (étape B) : non couverts.
- **Fichiers attribués créés** : `src/core/domain/status-repeat.ts` ; `src/renderer/features/projects/status-repeat/` (`status-repeat-run.ts` moteur sans
  React, `status-repeat-screen.ts` droits et appels, `status-events.ts` canal « action passée à un statut terminé », `status-repeat-messages.ts`,
  `StatusRepeatSection.tsx`) ; essais `tests/unit/bao18-repetition-statuts.test.ts`, `tests/unit-web/bao18-repetition-ecrans.test.ts`,
  `tests/integration/bao18-repetition-{api,suite,deux-postes}.test.ts`, `tests/e2e/bao18-repetition.spec.ts`.
- **Passages bornés** : `automations/service.ts` — l. 398 (garde de `setDueRepeat` : type absent, ou type à statuts sans statut `done` → message
  nouveau `NO_DONE_STATE`) et l. 577-578 (`beginDueRun` : `type.workflow` retiré de la garde d'échéance ; pour un type à statuts, statut courant de
  catégorie `done` exigé par `stateCategory`, message `NOT_AT_DONE_STATE` ; carte sans statuts inchangée) ; gardes toujours sous `if (!this.replayed)` ;
  deux imports. `ItemEditor.tsx` — deux imports, une ligne `publishStatusReached(…)` après `toast.success` de la transition, une ligne qui rend
  `<StatusRepeatSection …/>` juste après `<CardAutomations …/>`.
- **Fichier partagé** : `docs/guide/04-projets-vues.md` — section ajoutée « L'échéance qui se répète sur une action à statuts » avant « Cartes qui se
  répètent » (après la section de T11b) ; aucune phrase existante modifiée.
- **Inventaires** : aucune méthode, table, migration ni droit nouveaux ; rien ajouté à `catalog.ts`, `recovery-fields.ts`, `f3b-garde-inventaire`,
  `migrations-frozen` (vérifié : fichiers non modifiés, essais verts ci-dessous). Aucun genre ajouté à `CARD_EVENTS`.
- **Comportement livré** : passer l'action à un statut terminé dans sa fiche crée l'action suivante (recette T5 : titre, champs, étiquettes, cases
  décochées ; échéance suivante ; statut de départ posé par `items.create` ; rangée sous l'action terminée) ; l'action terminée n'est ni archivée ni
  modifiée ; message avec « Annuler » (série remise par `automation.markUndone`, puis action suivante à la corbeille par `items.delete` si sa version n'a
  pas changé). Action terminée ailleurs : « Créer l'action suivante » proposé à l'ouverture de la fiche si l'échéance n'a ni avancé ni été réclamée.
- **Vérifications exécutées** :
  - contrôle des chevauchements `--statique --chantier BAO-18` au début et à la fin : aucun chevauchement (deux UC partagés déjà connus, à la revue) ;
  - rouge d'abord : `bao18-repetition-api.test.ts` avant le changement du service : 5 échecs sur 5 (« Une carte à statuts ne se répète pas… ») ; puis vert ;
  - mutations tuées (6/6) : garde l. 398 rétablie (4 rouges) ; statut terminé non exigé dans `beginDueRun` (2) ; offre proposée après avance (1) ;
    échéance non avancée (1) ; « Annuler » sans contrôle de version (1) ; catégorie « terminé » mal lue (1) ;
  - `npm run typecheck` et `npm run lint:boundaries` : passent sur le dernier commit (le premier commit de la branche avait une erreur de type dans
    `tests/unit/bao18-repetition-statuts.test.ts`, corrigée au suivant) ; essais BAO-18 après corrections de la relecture : 5 fichiers, 34 réussis ;
  - essais BAO-18 + T11 + CAL + inventaires (`recovery-fields-inventory`, `f3b-garde-inventaire`, `migrations-frozen`, `connectors-portees`,
    `presets-sans-assistant`) : 37 fichiers, 467 réussis, 1 ignoré (préexistant), 0 échec ;
  - `tests/unit` + `tests/unit-web` entiers : 852 fichiers réussis, 4 en échec (14 essais) — `one-wasm-component`, `one-wasm-parity`,
    `formats-pieces` (13 échecs identiques sur la tête d'origine, rejoués dans une copie propre : composant wasm absent de cet environnement) et
    `formats-matrix` qui en dépend ; aucun ne touche ce chantier ;
  - `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao18-repetition.spec.ts` : 1 réussi ;
    `tests/e2e/t11-echeance.spec.ts` : 3 réussis (pas de régression de la fiche d'une carte) ;
  - relecture indépendante (lecture seule) : 4 défauts ; corrigés ici : offre proposée pour une échéance déjà réclamée sans occurrence (`runs` lus) ;
    « Annuler » appelait `items.get` sans droit lu (droit du tableau exigé) ; promesse « n'a pas changé » trop large (texte et guide précisés : seuls
    titre, informations et statut font monter la version) ; reste en demande BAO-18-D2 (annulation par la fenêtre « Automatisations… »).
- **Limites** : changement de statut hors de la fiche (tableau de réunion, `MeetingView.tsx`) ne crée rien tout de suite (offre à l'ouverture) ; un
  commentaire, une étiquette, une case cochée ou un déplacement sur le tableau ne comptent pas comme modification pour « Annuler » ; après une
  annulation, la même échéance n'avance plus (clé série + échéance) ; si la méthode remplit des champs au passage à « terminé », l'action suivante les
  reprend (recette T5 : seuls les champs calculés sont exclus) ; type à statuts absent de tout tableau ou sans statut terminé : section absente ;
  thème sombre non vérifié à l'œil (classes existantes de T11 seulement) ; rien vu par une personne, rien sous Windows.
- **Décisions ouvertes** : BAO-18-D2 ; Q2 et Q3 (étape B) inchangées. Ce journal ne vaut pas clôture : l'orchestrateur intègre et vérifie sur le
  produit assemblé.

### Relance 1 (2026-11-19) — corrections de la relecture adverse indépendante (« à corriger »)

Étape B toujours non commencée. Hors champ, laissés à l'orchestrateur : D1 (commentaire du contrat `automations.ts`), D3 (fusion avec BAO-2), registre,
STATUS, DECISIONS, § 8 de `docs/CONTRACTS.md`. Environnement : `node_modules` absent au départ ; `npm ci` lancé avant la première vérification de types
(sans lui, `npm run typecheck` échouait faute de `@types/node`, sans rapport avec le code).

1. **« Annuler » depuis « Automatisations… » (demande D2)** — fait. `views/use-automations.ts:223` (passage borné, plus un import l. 23) : pour une
   exécution d'échéance sur une action à statuts, `undoStatusInDialog` (`status-repeat/status-repeat-dialog.ts:22`, nouveau) appelle `undoStatusRepeat` :
   l'action suivante va **à la corbeille** (restaurable), jamais aux archives, et seulement si elle est encore à la version de création
   (`CREATED_REV = 1`, `status-repeat-run.ts:162` : `items.create` pose `rev` = 1 et la suite ne la fait pas monter ; la fenêtre n'a pas gardé la version
   lue après la création). Une carte sans statuts garde l'annulation de T11b (`isStatusRun`, `status-repeat-run.ts:170`, rend faux aussi quand la carte
   n'est pas lisible). Droits lus sans trace, déplacés dans `status-repeat/status-rights.ts` (nouveau) pour éviter une boucle d'imports
   (`status-repeat-screen.ts` les réexporte). Phrase nouvelle `STATUS_UNDO_NOTHING` (exécution sans action créée). Limite : la phrase de la fenêtre commence
   par « Échéance qui se répète : 0 carte remise comme avant. » (T11, demande D5).
   - Rouge d'abord : `tests/e2e/bao18-repetition.spec.ts` (essai « relance 1 », ajouté) avant la correction : **1 échec, 1 réussi** — attendu « C’est annulé »,
     reçu « Échéance qui se répète : 1 carte remise comme avant. » (l'action suivante archivée). Après : 2 réussis.
   - Essais : `tests/integration/bao18-relance1-fenetre.test.ts` (nouveau, 3 réussis : version 1 après la suite, corbeille et archives vides, refus si
     l'action a changé, carte sans statuts non reconnue).
2. **Ce que l'action suivante ne reprend pas** — fait. Vérifié au code : `runCardCopy` envoie `typeKey`, `title`, `fields` ; `items.create` sans `phase`
   prend l'étape **courante du projet** (`core/items.ts`, `resolvePhase`). Écrit dans `STATUS_HELP` (`status-repeat-messages.ts:10`) et au guide
   (`docs/guide/04-projets-vues.md:816`, puce nouvelle dans la section ajoutée par BAO-18) : ni parent, ni étape, ni pièces jointes, ni dépendances, ni
   commentaires. Demande **BAO-18-D4** écrite (reprendre `parentId` dans `card-copy-run.ts` après BAO-2 ; question ouverte sur l'étape).
3. **Mineurs** — faits.
   - Type absent : `automations/service.ts:399` dit `UNKNOWN_TYPE` (« Le type de cet élément n’est pas dans la méthode du projet… »,
     `core/domain/status-repeat.ts:24`) au lieu de « Une carte à statuts ne se répète pas ». Un élément d'un type absent ne se fabrique pas par
     l'interface : l'essai lit le service (preuve faible, dite).
   - Refus de `beginDueRun` pour une action à statuts : `service.ts:576-580` (le type est lu avant les gardes ; une carte sans statuts garde ses phrases) —
     `ACTION_NOT_CARRIER`, `ACTION_DELETED`, `ACTION_DUE_CHANGED`. Deux attentes de mes essais mises à jour (`bao18-repetition-api.test.ts`,
     `bao18-repetition-suite.test.ts`). Les refus de `setDueRepeat` des l. 396, 398 et 401 disent encore « carte » (hors du passage accordé : l. 399 seule).
   - « Créer l'action suivante » seulement avec `press` et `create` : `StatusRepeatSection.tsx:89` (droits de `useAutomations`, lus sans trace) ; sinon la
     phrase `STATUS_NO_RIGHT` (l. 209). `ui` du composant reçoit `rights`.
   - Guide : « ailleurs que dans la fiche (tableau de réunion, proposition acceptée…) » (l. 818 et 822) ; « Annuler » de « Automatisations… » dit (l. 822).
     Seules des phrases ajoutées par BAO-18 ont changé.
   - Fiche : l. 19-21, 31-32 et Q1 ne disent plus « en attente de Q1 » ; demandes D2 (traitée), D4, D5 ajoutées.
   - Rouges d'abord : `tests/integration/bao18-relance1-messages.test.ts` : **4 échecs sur 4** ; `tests/unit-web/bao18-relance1-ecrans.test.ts` (avec
     l'essai du guide, ensuite déplacé dans `tests/unit/bao18-relance1-guide.test.ts` car `node:fs` n'est pas permis côté écran) : **3 échecs sur 3**. Puis verts.
- **Mutations tuées (4/4)** : routage de `use-automations.ts` retiré (e2e rouge ci-dessus) ; `canCreate = true` (1 échec sur 2) ; `action = false` dans
  `beginDueRun` (3 échecs sur 4) ; `CREATED_REV = 2` (2 échecs sur 3).
- **Commandes exécutées (décomptes recopiés de la sortie)** :
  - `npm run typecheck` : au début (après `npm ci`) code 0 ; à la fin code 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
  - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-18` au début et à la fin : « Verdict : aucun chevauchement trouvé » (deux UC
    partagés déjà connus, UC-16 et UC-36).
  - `npx vitest run` BAO-18 seuls : Test Files 9 passed (9), Tests 44 passed (44).
  - BAO-18 + T11 + CAL + inventaires (`recovery-fields-inventory`, `f3b-garde-inventaire`, `migrations-frozen`, `connectors-portees`,
    `presets-sans-assistant`) : Test Files 62 passed (62), Tests 862 passed | 1 skipped (863).
  - `node scripts/build.mjs` (code 0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao18-repetition.spec.ts
    tests/e2e/t11-echeance.spec.ts tests/e2e/t11-boutons.spec.ts` : 8 passed.
  - Non relancés : `tests/unit` et `tests/unit-web` entiers (échecs connus du lecteur OneNote, composant `build/one` absent du conteneur ; non touchés).
- **Inventaires** : aucune méthode, table, migration ni droit nouveaux ; `catalog.ts`, `recovery-fields.ts` non modifiés.
- **Limites** : rien vu par une personne, rien sous Windows, thème sombre non vérifié à l'œil. Ce journal ne vaut pas clôture : l'orchestrateur intègre et
  vérifie sur le produit assemblé.

### Étape B (2026-11-20, vague D-262) — dupliquer un projet géré par une méthode

Partie de `claude/scr-integration` (a8d14f0b, BAO-2 et GANTT-LIENS intégrés). Étape A non touchée. Réponse D-259 en vigueur ; Q2 et Q3 : propositions
prudentes appliquées ; Q4 et Q5 nouvelles (ci-dessus), propositions prudentes appliquées.

- **UC servis** : UC-04 et UC-05 (projet neuf de la même méthode et de la même version, dupliqué depuis un projet actif, clos ou archivé) ; UC-36 et
  UC-42 en contrainte (droits lus sans trace ; deux postes et un point). Aucun autre UC promis.
- **Fichiers attribués créés** : `src/core/domain/project-copy.ts` (plan pur : refus de la source, prêt à ce poste, dates, borne de 500, parents
  d'abord, références, dépendances, ce qui n'est pas copié) ; `src/renderer/features/projects/project-copy/` (`project-copy-run.ts` moteur sans React,
  `call` injecté : droits, lecture de la source, suite d'opérations existantes ; `use-project-copy.ts` ; `project-copy-messages.ts` ;
  `ProjectCopyDialog.tsx`) ; essais `tests/unit/bao18-duplication-{plan,guide}.test.ts`, `tests/unit-web/bao18-duplication-ecrans.test.ts`,
  `tests/integration/bao18-duplication-{api,deux-postes}.test.ts`, `tests/e2e/bao18-duplication.spec.ts`.
- **Réemploi (CH-12)** : `copyRecipe` (T5) pour chaque élément, aucune seconde recette ; `copyBoardName`, `cutName`, `PROJECT_NAME_MAX` et
  `isFreeBoardProject` (T9, inchangé) ; `dayNumber` / `fromDayNumber` ; `compareItemsByRank` ; forme du moteur et de la fenêtre de T9 (`board-copy-run.ts`,
  `NewFromModelDialog.tsx`, classes de `board-models.css`) ; `Modal` (focus rendu).
- **Ordre d'écriture vérifié au code** : `projects.create` (nom, description, champs de la fiche, sans code, `methodKey` et `methodVersion` de la source) →
  droits relus sur le projet neuf → `phases.plan` → `label.create` → par élément, parents d'abord : `items.create` (`phase`, `methodElement`, `parentId`
  **neuf** : le contrat intégré de BAO-2 le prend à la création, `items.setParent` non nécessaire), `label.attach`, `checklist.addList` / `checklist.add`
  → champs `reference` vers un élément créé plus bas (`items.get` puis `items.update`) → `links.create` (`depends_on`, `dependencyType` et `lagDays` de
  GANTT-LIENS, omis quand ils valent « fin → début, 0 »). Aucune méthode, table, migration ni droit nouveaux.
- **Passage borné** : `ProjectsPage.tsx` (demande D6). **Fichier partagé** : `docs/guide/04-projets-vues.md`, section « Dupliquer un projet » ajoutée en
  fin de chapitre, aucune phrase existante modifiée (demande D7).
- **Comportement** : bouton « Dupliquer un projet… » sur la page des projets ; liste des projets non supprimés (clos et archivés compris : ils servent de
  modèle) ; à la sélection, la source est lue sans trace (`callIfAllowed`) et un refus est dit (copie partielle, copie rendue, prêté à ce poste, supprimé,
  version archivée, tableau libre renvoyé vers « Copier le tableau ») ; types cochés (réunions jamais proposées), nom « Copie de X », dates
  garder / décaler de N jours du calendrier (−3650 à 3650) / vider (une date obligatoire n'est pas vidée) ; ce qui est copié et ce qui ne l'est jamais
  dit avant le clic ; avancement, « Arrêter », bilan (créés, non copiés), « Ouvrir le projet ». Au clic : droits, prêt et source relus, plan vérifié en
  entier avant la première écriture ; appels épinglés au compte lu (`callFor`).
- **Vérifications exécutées (sorties gardées)** :
  - contrôle des chevauchements `--statique --chantier BAO-18` au début et à la fin : « Verdict : aucun chevauchement trouvé » (UC-16 et UC-36 partagés,
    déjà connus) ; aucune branche distante ne contient `project-copy` ni « Dupliquer un projet ».
  - **rouges d'abord** (contre une version vide du code, le code ayant été esquissé avant les essais — dit tel quel) : `bao18-duplication-plan` 17 échecs
    sur 17 ; `bao18-duplication-api` 6 échecs sur 6 (`performProjectCopy` rendant un refus) ; `bao18-duplication-ecrans` 8 échecs sur 10 (formulaire, avancement
    et bilan vides) ; e2e `bao18-duplication.spec.ts` sur un produit construit sans le bouton : 1 échec (« element(s) not found »). Puis verts.
  - **mutations tuées (6/6)** : parents d'abord retiré (plan : 1 échec) ; parent neuf non réécrit (api : 3 échecs) ; prêt à ce poste ignoré (plan 1, api 1) ;
    lecture partielle non refusée (api 1) ; type du lien perdu (api 1) ; réunions proposées (plan 1, écrans 1).
  - `npm run typecheck` : code 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
  - BAO-18 seuls (A et B) : Test Files 14 passed (14), Tests 80 passed (80).
  - BAO-18 + T9 (intégration et écrans) + garde des onglets + `ui-plural-unique` + écrans de la page des projets (`a5-projet-corbeille-ecrans`,
    `ux-lecture-limitee`) + inventaires (`recovery-fields-inventory`, `f3b-garde-inventaire`, `migrations-frozen`, `connectors-portees`,
    `presets-sans-assistant`) : Test Files 43 passed (43), Tests 515 passed | 1 skipped (516) (avant l'ajout de l'essai du guide, 2 réussis ensuite).
  - `node scripts/build.mjs` (code 0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao18-duplication.spec.ts
    tests/e2e/t9-modeles-tableau.spec.ts tests/e2e/t9-copier-tableau.spec.ts tests/e2e/bao18-repetition.spec.ts` : 11 passed, soit **un seul scénario e2e
    de duplication** (`bao18-duplication.spec.ts`) et 10 scénarios voisins rejoués (`t9-modeles-tableau` 3, `t9-copier-tableau` 5, `bao18-repetition` 2)
    (décompte corrigé en relance 1).
  - `catalog.ts`, `recovery-fields.ts`, `src/core/contracts/**`, module des automatisations : non modifiés (`git diff --quiet`).
- **Limites** : non atomique (dit) ; un arrêt pendant un élément laisse cet élément créé mais incomplet (compté non fait au bilan) ; compte à lecture
  partielle : refus entier (Q5) ; dates de la fiche du projet non décalées (Q4) ; décalage en jours du calendrier seulement ; liens d'un autre genre que
  `depends_on` non copiés (comptés) ; un champ `reference` de la fiche du projet est vidé (compté) ; un projet prêté à ce poste n'est reconnu qu'hors
  équipe (un espace d'équipe n'a pas de prêt) ; le document attendu (`methodElement`) est repris sans essai d'intégration (aucune méthode fournie n'en a :
  essai unitaire seulement) ; un champ obligatoire vide dans la source fait échouer la création de l'élément (projet partiel, dit) ; thème sombre : classes
  existantes de T9 seulement, non vérifié à l'œil ; rien vu par une personne, rien sous Windows.
- **Décisions ouvertes** : Q4, Q5 ; D6, D7 (fusion). Ce journal ne vaut pas clôture : l'orchestrateur intègre et vérifie sur le produit assemblé.

### Relance 1 de l'étape B (2026-11-20, vague D-262) — réserves de la relecture indépendante

Partie de la tête `7761d510` de `claude/bao-18-duplication`. Relecture : « conforme avec réserves » ; seuls ses quatre points sont traités.

- **UC** : inchangés (UC-04, UC-05 ; UC-36, UC-42 en contrainte).
- **Fichiers modifiés** : `src/core/domain/project-copy.ts` ; `src/renderer/features/projects/project-copy/project-copy-run.ts` ;
  `src/renderer/features/projects/project-copy/project-copy-messages.ts` ; `docs/guide/04-projets-vues.md` (section « Dupliquer un projet » seulement,
  demande D7) ; essais `tests/unit/bao18-duplication-{plan,guide}.test.ts`, `tests/unit-web/bao18-duplication-ecrans.test.ts`,
  `tests/integration/bao18-duplication-api.test.ts` ; cette fiche. Aucune méthode, table, migration ni droit nouveaux ; `catalog.ts` et
  `src/core/contracts/**` non modifiés.
- **1. Cartes archivées** (résultat vérifié) : la source lit `board.getArchive` (sans tableau annoncé : toutes les cartes archivées du projet, clé =
  l'élément ; lecture sans trace comme les autres, ajoutée à `SOURCE_READS`, donc exigée du compte en équipe et dite dans `SOURCE_UNREAD` et au guide).
  Le plan écarte les éléments archivés comme T9 (`board-copy.ts`) et les compte (`skipped.archived`, pour les types cochés ; ceux des types non cochés
  restent dans « non cochés ») ; un parent, une référence ou une dépendance vers une carte archivée suit la règle du non-copié (racine, vidée, non reprise,
  comptés). Une copie partielle refuse cette lecture : elle n'est pas lue (la source est refusée de toute façon). Dit dans `PROJECT_COPY_NEVER`
  (« Les cartes archivées du tableau. »), au bilan et au guide. Limite : les cartes rangées dans une **colonne** archivée (T4b, propre à un tableau)
  sont copiées — la duplication ne reprend aucun rangement de tableau, le projet neuf a les colonnes de départ.
- **2. Refus après la création** (résultat vérifié) : essai ajouté à `bao18-duplication-api`. Constat : le créateur d'un projet en devient propriétaire
  (P1a, `grantCreatorOwnership`) et y a toutes les écritures ; un compte qui a `projects.create` n'est donc refusé sur le projet neuf que si ses droits
  changent pendant la copie. L'essai le fait par la vraie opération : dès `projects.create`, l'administrateur reprend la propriété du projet neuf
  (`access.transferProjectOwner`, ancienne propriétaire gardée en lecture) ; il reste au compte son rôle d'espace (lire, créer un projet, `phases.plan`,
  `label.create`). Résultat : projet partiel, `failure` `{ stage: 'items', code: 'FORBIDDEN' }`, une fin d'étape et une étiquette faites, aucun appel
  après `label.create` hors lectures de droits, aucun `access.denied` au Journal, aucun élément ni lien dans le projet neuf. Cet essai est passé vert
  **dès son écriture** (le moteur refusait déjà sans trace) : ce n'est pas une correction, c'est la preuve qui manquait ; la mutation 3 ci-dessous montre
  qu'il n'est pas vide.
- **3. Étiquettes** (choix de la session, consigné) : seules les étiquettes posées sur un élément copié sont recréées, dans l'ordre du projet ; les autres
  sont comptées (`skipped.labelsUnused`) et dites au bilan, dans la fenêtre (`PROJECT_COPY_COPIED`) et au guide. Le réemploi de T9 ne l'impose pas :
  T9 recopie toutes les étiquettes d'un tableau libre, qui fait partie de sa structure ; ici, une étiquette non posée sur un élément copié n'a rien à
  étiqueter dans le projet neuf. Conséquence : « aucun type coché » ne recrée plus aucune étiquette (essai mis à jour).
- **4. Journal** : décompte e2e de l'étape B corrigé ci-dessus (un scénario de duplication, dix voisins nommés). Q4, Q5, D6, D7 restent ouvertes, telles
  quelles. **Q5, précision** : la fiche promettait « seuls les éléments que le compte lit sont copiés ; le bilan donne leur nombre ». La livraison **ne
  tient pas** cette promesse : elle refuse toute duplication à un compte qui ne lit pas tout le projet. C'est une **proposition prudente en attente de la
  réponse du propriétaire**, pas un résultat livré de la promesse.
- **Vérifications exécutées** :
  - **rouges d'abord** : `bao18-duplication-plan` 3 échecs sur 19 (archivées copiées ; toutes les étiquettes recréées ; « aucun type coché » recrée
    l'étiquette) ; `bao18-duplication-api` 2 échecs sur 8 : l'essai des cartes archivées (attendu `itemsDone: 4`, la carte archivée était copiée) et
    l'essai du refus après la création dans sa première forme (compte sans reprise de propriété : copie complète, ce qui a révélé la propriété du créateur
    et amené la forme décrite au point 2, verte dès lors). Puis verts.
  - **mutations tuées (5/5)**, chaque fichier restauré après : archivées non écartées (plan 2, api 1) ; toutes les étiquettes recréées (plan 2, api 1) ;
    refus non lu avant l'appel dans `runProjectCopy` (api 1 : l'essai du refus après la création) ; archive lue mais non transmise au plan (api 1) ;
    phrase des archivées retirée du bilan (écrans 1).
  - `npm run typecheck` : code 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
  - BAO-18 (A et B) + T9 + `onglets-projet-garde` + `ui-plural-unique` + `a5-projet-corbeille-ecrans` + `ux-lecture-limitee` + inventaires
    (`recovery-fields-inventory`, `f3b-garde-inventaire`, `migrations-frozen`, `connectors-portees`, `presets-sans-assistant`), un seul vitest :
    Test Files 48 passed (48), Tests 575 passed | 1 skipped (576).
  - `node scripts/build.mjs` (code 0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao18-duplication.spec.ts
    tests/e2e/t9-modeles-tableau.spec.ts tests/e2e/t9-copier-tableau.spec.ts tests/e2e/bao18-repetition.spec.ts` : 11 passed — un scénario de duplication
    (inchangé : il ne pose ni carte archivée ni étiquette inutilisée ; la nouvelle règle est prouvée en intégration), 3 + 5 + 2 voisins.
- **Limites** : celles de l'étape B, plus : cartes d'une colonne archivée copiées (ci-dessus) ; le refus après la création n'est obtenu que par un
  changement de droits pendant la copie (le créateur est propriétaire) ; rien vu par une personne, rien sous Windows.
- **Décisions ouvertes** : Q4, Q5 ; D6, D7 (fusion). Ce journal ne vaut pas clôture : l'orchestrateur intègre et vérifie sur le produit assemblé.
