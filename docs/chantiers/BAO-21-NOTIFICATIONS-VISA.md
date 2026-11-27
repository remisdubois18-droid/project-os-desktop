# BAO-21 — Notifications d'activité, mentions @ et circuit de validation d'un document (relecteurs, visa)

> **Réponse du propriétaire (2026-11-19, D-259, par bouton, mot pour mot) à Q1 : « Oui, « inscrit par » (Recommandé) »** — option : « Visa marqué « inscrit par Y », avec la source obligatoire (courriel, papier…) ; un relecteur qui a un compte vise toujours lui-même. » Effet : l'étape 3 n'attend plus de réponse ; elle se fera dans une session à part, au niveau 3, après les étapes 1 et 2 (lancées maintenant au niveau 1), avec la garde par identifiant (B2 de la relecture).

- **Préalables** : étapes 1 et 2, aucun : **lancées maintenant** (la demande D1 à SAV-ANON-COURRIELS est posée dès
  l'étape 2 : la table de la marque « vu » y naît). Étape 3 (visa) : **plus tard, dans une session à part**, après
  l'étape 2 livrée (la demande de visa arrive dans « Pour vous »). La réponse à Q1 est **remplie** (D-259, citée plus haut).
  Préalables réels de l'étape 3 : (1) **réponse du propriétaire à la Q6** (décision ouverte n° 101 de
  `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md`, « à trancher avant l'étape 3 ») ; (2) **D2** : l'entrée `document_review` de
  `HISTORY_KINDS` (`src/core/contracts/api/core.ts`, l. 66 ; absente aujourd'hui) ajoutée par l'orchestrateur ; (3) **D1(c)**
  inchangé (tables du circuit de visa et données des événements `document_review` à traiter par SAV-ANON-COURRIELS). *(Orchestrateur, moment A, D-262.)*
- **Branche** : `claude/bao-21-notifications`
- **UC** : UC-16 (assignation d'une action à une personne, vue par elle), UC-37 (activité lue dans l'historique : auteur,
  date, avant et après), UC-42 (même fonctionnement sur un poste seul et en équipe), UC-27 (le visa porte sur une version du
  document ; aucun cycle documentaire imposé), UC-36 (qui peut poser un visa)
- **État** : actif — session lancée le 2026-11-19 (D-259) ; étapes 1 et 2 intégrées par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relues ; reste : étape 3 (circuit de visa, niveau 3, session à part ; question 6 à trancher avant)
- **Niveau du modèle** : décidé par la coordination (2026-11-19) : **étapes 1 et 2, niveau 1** (Opus 5.5, effort
  moyen) : lecture de données existantes, aucun droit nouveau ; **étape 3, niveau 3** (Fable 5.2), plus tard : droits d'accès (seul le
  relecteur désigné pose son visa, garde rejouée sur chaque poste), noms des relecteurs = données personnelles.
- **Mission** : Réponses du propriétaire (2026-11-19, D-259, mot pour mot) : il a coché « Courriel et marchés » parmi les
  outils primordiaux et « Duplication, agile, alertes » parmi les outils utiles. Ligne BAO-21 du relevé
  (`docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md`, l. 50) : « Notifications d'activité et mentions @ (commentaire,
  assignation) ; circuit de validation d'un document (relecteurs, visa) » ; manque relevé : « aucune mention ; statut de
  document seulement par le workflow » ; taille « moyen ; plus utile avec le partage en équipe » ; valeur ★★.
  Sur le partage en équipe, pas encore repris, le propriétaire a dit : « on verra une fois tout le reste terminé ». Donc les
  mentions et les notifications **marchent sur un poste seul et en équipe telle qu'elle existe** (synchronisation actuelle),
  sans rien attendre d'un partage nouveau.

  Ce qui existe déjà [V, tête `4963815d`] et **ne se réécrit pas** (règle CH-12) : commentaires des cartes (module
  `comments`, répliqués), centre « Rappels du jour » (A4 : bouton « Rappels », groupes, « Cartes du tableau »), historique
  (`history.list`, rejoué en équipe au nom de l'auteur), désignation d'une personne sur une action (`designatedOn`), liste
  des personnes proposées (`usePeople`), statut d'un document par le workflow de son type.

  À construire, en trois étapes **livrables seules**, dans l'ordre :
  1. **Mentions @ dans les commentaires.** En écrivant « @ » dans un commentaire, une liste propose les personnes de
     l'écran (`usePeople`) ; le choix écrit « @Nom » dans le texte. Le commentaire reste du texte simple (rien de nouveau
     n'est gardé). À l'affichage, une mention reconnue est mise en évidence. Une mention ne compte que si le nom suit « @ »
     **exactement** (règle `sameName`, ou un alias confirmé) : rien n'est deviné.
  2. **« Pour vous » dans le centre de notifications existant.** Dans le panneau du bouton « Rappels », une section
     « Pour vous » liste, pour la personne de l'écran : les commentaires qui la mentionnent ; les éléments qu'un autre lui a
     assignés (champ « personne » d'une action) ; les commentaires d'un autre sur un élément qui la désigne ; à l'étape 3, les
     visas qu'on lui demande et ceux qu'on a posés sur ses demandes. Chaque ligne ouvre l'élément. Tout est **calculé** depuis
     l'historique déjà lu ; seule la marque « vu jusqu'ici » est gardée, sur ce poste, pour ce compte. Rien ne sort du poste.
  3. **Circuit de visa d'un document.** Dans la fiche d'un élément de type document, un encart « Visas » : la personne
     ouvre un circuit sur **une version** du document et nomme les relecteurs (et une date souhaitée, facultative). Chaque
     relecteur pose **lui-même** son visa (favorable, favorable avec réserves, défavorable), avec un motif pour une réserve
     ou un refus. L'encart montre l'état (« 2 visas sur 3, 1 réserve »). **Le logiciel ne pose jamais un visa** et ne change
     jamais le statut du document : le passage à « validé » reste un geste humain par le workflow existant.

## Résultats attendus

- Étape 1 — La reconnaissance des mentions est une fonction pure du noyau : nom exact, alias confirmé, nom le plus long
  quand deux noms commencent pareil, « @ » au milieu d'une adresse de courriel ignoré, nom inconnu non reconnu. Essais
  `tests/unit/bao21-*.test.ts`, rouges d'abord, au moins trois mutations tuées.
- Étape 1 — Saisie : « @ » ouvre la liste au clavier (flèches, Entrée, Échap), annoncée au lecteur d'écran ; le texte
  publié est celui qui est montré ; limite de 2 000 signes inchangée. Affichage : la mention est marquée autrement que par la
  seule couleur ; aucun HTML n'est interprété. Essais `tests/unit-web/bao21-*.test.tsx` et e2e
  `tests/e2e/bao21-*.spec.ts` (publier, modifier un commentaire avec mention).
- Étape 2 — Calcul pur de « Pour vous » à partir d'événements d'historique (genres `comment`, `item`, puis
  `document_review`) : mention de moi par un autre, assignation à moi par un autre (création ou changement d'un champ
  « personne » d'une action vers mon nom), commentaire d'un autre sur un élément qui me désigne ; mes propres gestes
  exclus ; un commentaire supprimé ne notifie plus ; une mention retirée par modification ne notifie plus (dernier état
  du commentaire). Essais unitaires.
- Étape 2 — Équipe : deux comptes sur deux instances (aides d'essai à deux comptes existantes, comme
  `f3b-garde-inventaire.test.ts`) : Paul mentionne Lucie et lui assigne une action ; après synchronisation, « Pour vous »
  de Lucie montre les deux lignes, celui de Paul aucune. Essai `tests/integration/bao21-*.test.ts`.
- Étape 2 — Poste seul : même calcul avec l'identité du poste (`readScreenScope`). Tous les gestes y sont ceux de la
  personne : « Pour vous » y est donc **vide par construction** (sauf projet reçu d'un autre) ; l'écran et le guide le
  disent, l'essai le montre.
- Étape 2 — Lectures sans trace : un compte qui ne lit pas un projet n'en voit rien et **aucun refus n'est inscrit** au
  Journal (relecture de `history.list`, genre `access_denial`). Un compte mentionné sur une carte qu'il ne lit pas n'a
  aucune ligne et aucun refus au Journal (essai à deux comptes). La marque « vu » est propre au poste et au compte ; « Tout
  marquer comme vu » la pose ; elle n'est ni répliquée ni dans le fichier de projet. Essais d'intégration (la règle rejouée sur
  l'API réelle, avec un chargeur écrit dans l'essai) **et** essai d'écran du vrai chargeur `loadActivity`, `call`/`callFor` simulés
  (`tests/unit-web/bao21-pour-vous-chargeur.test.ts`, relance 1).
- Étape 2 — Le nombre du bouton « Rappels » et la notification de bureau ne changent pas (Q4) ; les essais
  `a4-rappels.spec.ts` et `rappels.spec.ts` restent verts, ou sont mis en Demande s'ils figent le contenu du bouton.
- Étape 3 — Circuit : ouvrir, nommer les relecteurs, poser un visa, clore ou retirer le circuit ; chaque geste est une
  transaction et une ligne d'historique (genre `document_review`). Un visa d'un autre compte que le relecteur nommé est
  refusé **à l'origine, au point et au rejeu** (comme la règle « seul l'auteur » des commentaires). Essais forgés au
  point : visa par un autre compte, `documentId` d'un autre projet, relecteur substitué. Un compte qui ne lit pas le
  document ne reçoit aucun événement `document_review`, ni nom de relecteur, ni motif ; un compte qui ne lit que ce
  document reçoit la demande. Aucun chemin du code ne
  pose un visa ni ne change le statut de l'élément : essai qui balaie le service et un essai de bout en bout qui vérifie
  l'état du document après le dernier visa. Essais `tests/integration/bao21-*.test.ts`, deux comptes, rejeu compris.
- Étape 3 — Le visa porte sur la version numérotée ; une nouvelle version du document ne reprend pas les visas : l'encart
  le dit. Essai d'intégration.
- Les trois étapes : guide mis à jour ; `npm run typecheck`, `npm run lint:boundaries` verts.

## Fichiers attribués (seuls modifiables)

- `src/core/mentions/**` (nouveau, pur : reconnaissance des mentions)
- `src/core/activity/**` (nouveau, pur : calcul de « Pour vous »)
- `src/core/doc-reviews/**` (nouveau, pur : règles du circuit et de l'état des visas)
- `src/core/contracts/api/activity.ts` (nouveau)
- `src/core/contracts/api/docReviews.ts` (nouveau, étape 3)
- `src/backend/modules/activity/**` (nouveau : marque « vu », table propre au poste)
- `src/backend/modules/docreviews/**` (nouveau, étape 3 : tables répliquées de portée projet)
- `src/renderer/components/mentions/**` (nouveau : zone de saisie avec « @ », texte avec mentions)
- `src/renderer/features/reminders/activity-*.ts` et `src/renderer/features/reminders/activity-*.tsx` (nouveaux : section
  « Pour vous » et son chargeur)
- `src/renderer/features/docreviews/**` (nouveau module d'interface, étape 3 : encart « Visas »)
- `tests/unit/bao21-*.test.ts`
- `tests/unit-web/bao21-*.test.ts`
- `tests/unit-web/bao21-*.test.tsx`
- `tests/integration/bao21-*.test.ts`
- `tests/e2e/bao21-*.spec.ts`
- `tests/fixtures/bao21/**`
- `docs/chantiers/BAO-21-NOTIFICATIONS-VISA.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

L'orchestrateur fixe l'ordre des blocs des chantiers de D-258 et D-259 dans chaque fichier ; place ton ajout à la suite des
autres et dis-le au journal.

- `src/backend/modules/registry.ts` : imports et `activityModule,` (étape 2) puis `docReviewsModule,` (étape 3) dans
  `BACKEND_MODULES`, après `peopleModule,` (l. 74) et les ajouts des autres chantiers, avant `techLogModule`. Rien d'autre.
- `src/renderer/features/registry.ts` : import et `docReviewsFeature,` (étape 3), après `peopleFeature,` (l. 54) et les
  ajouts des autres chantiers. Rien d'autre.
- `src/core/contracts/api/index.ts` : import de `activity.ts` (puis `docReviews.ts`) après la l. 45 ; `& ActivityApi`
  (puis `& DocReviewsApi`) au bout de `ApiSpec` (l. 47) ; `activity: activityParams,` (puis `docReview: docReviewParams,`),
  chacun avec une ligne de commentaire, à la fin de `API_MODULE_PARAMS` (après l. 112) ; les noms ajoutés au bout des
  lignes d'export (l. 118-119). Prolonger `ApiSpec` (l. 47) et ces lignes d'export est **l'exception
  accordée** à la règle « jamais une ligne existante modifiée » ; dis-le au journal.
- `src/core/access/catalog.ts` : un bloc `// --- Chantier BAO-21 (D-259) …` / `// --- Fin du bloc BAO-21. ---`, à la suite
  des blocs de D-258 et D-259 placés après `'checklist.counts'` (l. 829). `activity.seen` et `activity.markSeen` :
  `always(…, 'workspace', POSTE)` (marque du poste ; `markSeen` de nature écriture), comme `profile.get` (l. 142-146).
  Étape 3 : `docReview.list` lecture `item('documentId')`, écritures du groupe `documents` (`item('documentId')` ou
  `entity()` avec un résolveur). **Aucun groupe nouveau** dans `ACCESS_GROUPS` (l. 68-99).
- `src/backend/modules/sync/recovery-fields.ts` (zone SD) : un bloc commenté de tes seules méthodes, à la suite des blocs de
  D-258 et D-259 placés après `'checklist.markConverted': none(),` (l. 377). `activity.markSeen` : `station('…')`
  (marque propre au poste) ; étape 3 : `docReview.open` et `docReview.giveVisa` : `create(…)` des champs saisis (motif,
  note), `docReview.close` : `none()`. Jamais en fin de table.
- `tests/integration/f3b-garde-inventaire.test.ts` (étape 3) : à la suite des blocs d'ajout de CONN-M365 (l. 87-89) et des
  chantiers de D-258 et D-259, un bloc commenté « BAO-21 (ajout seul) » : `MODULE_DIR.docReview = 'src/backend/modules/docreviews';`
  et `BY_SERVICE.docReview = [...]` (tes écritures qui passent par `assertWritable`). Rien d'autre.
- `tests/unit/migrations-frozen.test.ts` : les empreintes de tes migrations (`activity.0001_…`, `docreviews.0001_…`) dans
  la liste `INTEGRATED`, si la session les fige ; sinon l'orchestrateur les ajoute à l'intégration.
- `src/renderer/features/history/JournalPage.tsx` (étape 3) : une entrée `document_review: 'Visa d’un document'` dans
  `KIND_LABELS` (l. 23). `src/core/journal/action-labels.ts` (étape 3) : une ligne par action du circuit, à la suite de
  celles des commentaires (l. 160-162). Sans elles, le Journal montrerait les clés en clair. Rien d'autre.
- `docs/guide/04-projets-vues.md` : un paragraphe « Mentionner une personne » à la fin de « ### Commentaires et pièces
  jointes d'une carte » (avant la l. 427) ; une sous-section « ### Pour vous » à la fin de « ## Rappels et notifications »
  (avant la l. 1179). Aucune phrase existante modifiée. Limites à y écrire : sur un poste seul, « Pour vous » est
  normalement vide ; la mention n'est pas gardée (un compte renommé perd ses mentions passées, un compte créé plus tard
  sous le même nom en hérite, dans l'horizon affiché) ; une personne mentionnée qui ne lit pas l'élément ne reçoit rien.
- `docs/guide/08-documents-modeles.md` (étape 3) : une section « ## Visas d'un document » placée avant « ## Ranger les
  documents dans un dossier partagé de l'entreprise » (l. 354). Aucune phrase existante modifiée. À y dire : aucun
  avertissement n'est tiré des droits d'un autre quand on nomme un relecteur qui ne lit pas le document.

## Passages bornés

- `src/renderer/features/projects/CardComments.tsx` (zone COORD ; D2B clos) : (a) une ligne d'import de
  `components/mentions/` ; (b) les deux `<textarea>` (édition l. 238-245, saisie l. 290-298) remplacés par la zone de saisie
  avec « @ », **mêmes** propriétés, valeur et raccourcis (Ctrl + Entrée) ; (c) l'affichage du texte l. 256
  (`<p className="card-comment-text">{c.text}</p>`) rendu par le composant « texte avec mentions », même balise et même
  classe. Le composant transmet `ref={model.fieldRef}`, `autoFocus` et `aria-describedby`. Rien d'autre : ni les
  règles, ni les messages, ni les appels.
- `src/renderer/features/reminders/ReminderCenter.tsx` (A4 clos ; la coordination accorde le passage) : (a) imports des
  fichiers `activity-*` ; (b) dans `ReminderCenter` (l. 206 et suivantes), le chargement de « Pour vous » ; (c) dans le
  bouton (l. 333-352), un compteur distinct « Pour vous N » ajouté **après** le compteur « Cartes » (l. 347-351), sur le
  modèle de ce dernier, et son nom accessible ajouté à `aria-label` sans changer la phrase actuelle ; (d) dans la région du
  panneau (l. 354-377), la section « Pour vous » ajoutée **après** `<ReminderPanel … />`. `total`, `ReminderPanel`, les
  réglages et la notification de bureau ne changent pas. Quand N = 0 : ni compteur ni ajout au nom accessible
  (`boardBadgeName`, l. 339, inchangé), pour que `a4-rappels` et `tl1b-rappels-cartes` restent verts. **BAO-21 est seul
  titulaire du passage sur ce fichier pendant la vague** (voir « Voisins »).
- `src/core/contracts/api/core.ts` (zone COORD, contrat tenu en ce moment par GANTT-LIENS pour les liens, CH-128) : **la
  session ne le modifie pas**. L'entrée `'document_review',` de `HISTORY_KINDS` (l. 66 et suivantes, après `'document'`)
  est la demande D2 : l'orchestrateur l'ajoute. L'essai `tests/integration/tl2-historique-api.test.ts` relit le code et
  échoue si un genre écrit manque.
- `src/renderer/components/icons.tsx` (zone COORD), seulement si une icône manque : des lignes d'export nommées nouvelles.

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

## Précisions du moment A pour BAO-21

**Mentions (étape 1)**

- Personnes proposées : `usePeople()` (`src/renderer/components/people-context.tsx` l. 30) ; en équipe, les comptes actifs ;
  hors équipe, le nom du profil (`peopleFrom`, même fichier). Le contexte est posé autour des écrans des projets
  (`WorkspaceLayout`), donc présent pour `CardComments`. Hors contexte (`null`) : pas de liste, la saisie reste libre.
- Comparaison des noms : **aucune règle nouvelle**. `sameName` (`core/domain/workcal-resolve.ts` l. 49) et les alias
  (`aliases` de `PersonChoice`). `aliasChoice` est dans `src/renderer/components/people-context.tsx` (l. 78), couche que
  le noyau ne peut pas importer : la fonction de `src/core/mentions/**` reçoit `{ name, aliases }` et compare par
  `sameName` seulement ; jamais `normalizeLabel` (il sert à **proposer** une fusion, pas à
  désigner : `core/people/index.ts` l. 8-12).
- Texte : `COMMENT_TEXT_MAX = 2000` (`core/domain/card-notes.ts` l. 12) ; la validation reste `validateCommentText` (l. 34).
  Une mention est écrite « @Nom » en clair : un nom avec des espaces se reconnaît par la liste, jamais par une règle de
  ponctuation inventée.
- Le guide dit qu'aucune mise en forme n'est lue et qu'une adresse n'est pas cliquable (`04-projets-vues.md` l. 389-390) :
  la mise en évidence est un simple balisage du texte, sans lien ni HTML.

**« Pour vous » (étape 2)**

- Source : `history.list` (`core/contracts/api/core.ts` l. 560 et suivantes, filtre `kinds`, `projectId`, `limit` ≤ 1000).
  Les événements de commentaire portent le texte d'avant et d'après dans `data` (`comments/service.ts` l. 113-120, appelé
  l. 163, 183, 199). Les changements d'un élément sont dans `changes` (`{ field, before, after }`, `entities.ts` l. 787-791) ;
  la clé d'un champ est `fields.<clé>` (voir l'en-tête de `recovery-fields.ts`, l. 10-14). **Vérifie ces formes sur des
  événements réels** avant d'écrire le calcul (création d'un élément comprise) et dis-le au journal.
- **Source unique, filtrée par les droits** : « Pour vous » ne lit que le résultat de `history.list`, appelé par projet
  avec `callIfAllowed` ; ce résultat est déjà filtré et réduit selon les droits du compte (`filterHistoryEvents`,
  `src/backend/modules/access/service.ts` l. 2445-2480). Le module `activity` ne lit **jamais** la table d'historique et
  ne calcule rien : il garde la marque « vu ». Le titre et la référence d'une ligne viennent de l'événement, jamais d'un
  `items.get` de plus. Une mention retirée par modification ne notifie plus (dernier état du commentaire).
- **Personnes dans le centre des rappels** : `usePeople()` y vaut `null` (`src/renderer/shell/WorkspaceLayout.tsx` l. 368
  monte `<ReminderCenter />` hors de `PeopleContext.Provider`, l. 377-385). Le chargeur `activity-*.ts` lit donc lui-même
  les personnes : `access.status` et `profile.get` passés à `peopleFrom` (`components/people-context.tsx`), la liste des
  personnes par `callIfAllowed`. Aucun passage sur `WorkspaceLayout.tsx`. Liste non lue : aucune mention comptée, et
  c'est dit à l'écran (sans elle, « @Jean Martin » notifierait Jean).
- En équipe, l'historique est **reproduit** par le rejeu, au nom de l'auteur (`backend/api/dispatcher.ts` l. 313-318 ;
  `modules/core/index.ts` l. 11) : c'est ce qui fait marcher « Pour vous » sans rien de nouveau entre les postes. `seq` est
  propre au poste : la marque « vu » l'est donc aussi (table du poste, `stationTables`, méthodes non captées).
- Champs qui désignent : `designationFieldsOf` et `designatedOn` (`core/access/designation.ts` l. 21 et 44), égalité stricte,
  comme « Mon travail ». Ne crée pas un second sens de « me concerne ».
- Identité : `readScreenScope` (`src/renderer/features/projects/views/use-current-person.ts` l. 17-27) : compte courant
  en équipe, nom du profil hors équipe ; importable par tout module d'interface (exception `projects` de
  `scripts/check-boundaries.mjs` l. 122-127). **Pas de troisième lecture** : ne touche ni `my-work/data.ts`
  (`currentPerson`), ni `use-current-person.ts`. « Moi » est comparé à l'auteur d'un événement par l'identifiant du
  compte en équipe, par l'acteur du poste hors équipe (jamais par le seul nom).
- Lectures : droits lus sans trace par `readProjectRights` et `callIfAllowed` (`components/permissions.ts` l. 80), sur le
  modèle du chargeur des rappels (`features/reminders/data.ts`, `RIGHTS`, `loadGenerations`). Une lecture sautée est
  **dite**, jamais une liste vide trompeuse. Horizon proposé : 14 jours et 200 événements par projet, dit à l'écran.
- Itinéraire d'une ligne : celui des rappels (`lineRoute`, `reminders-model.ts` l. 88-91 : `{ kind: 'project', projectId,
  itemId }`).
- Précédent de section ajoutée au panneau sans changer le nombre du bouton : « Cartes du tableau » (`BoardCardsSection`,
  `ReminderCenter.tsx` l. 144 ; guide `04-projets-vues.md` l. 896-912). Suis le même modèle.
- Aucune notification de bureau nouvelle (elle passe par `src/main/**`, hors zone) ; rien n'est envoyé hors du poste.

**Visas (étape 3)**

- Encart dans la fiche de l'élément par le point d'extension `itemFieldMarks` (`features/types.ts` l. 139-154 ; monté par
  `ItemEditor.tsx` l. 545 ; liste dans `features/registry.ts` l. 75) : **aucun passage** dans `ItemEditor.tsx`. N'afficher
  l'encart que pour un type qui porte le trait `document`.
- Versions : lecture par `documents.get` (`catalog.ts` l. 399, `item('documentId')`) ; module `documents/**` (zone SD,
  active) **jamais modifié**. Le statut reste le workflow du type (`documents/service.ts` l. 3) : le circuit ne fait aucune
  transition, ni d'office, ni « quand tout est visé ».
- Lecture de la version sans importer `documents` (un module backend n'importe que le noyau) : par
  `ctx.app.call('documents.get', { documentId })`, droits de l'appel, sur le modèle des ports de
  `connectors/microsoft/handlers.ts` l. 63-69 ; version inexistante ou élément sans le trait `document` refusés à
  l'origine et au point seulement ; document supprimé ou projet non modifiable refusés toujours.
- Événements : chaque événement `document_review` a `entityId` = identifiant de l'**élément document** (jamais celui du
  circuit) et ses données ne citent aucun autre élément. Le filtre des droits de `history.list` décide par `entityId`
  (`access/service.ts` l. 2583-2627) : avec un autre identifiant, la lecture de tout le projet serait exigée et un
  relecteur qui ne lit que ce document ne recevrait jamais la demande.
- Modèle de règles à suivre : les commentaires (`comments/service.ts` l. 1-14) : identifiants par `session.newEntityId()`,
  valeurs absolues, garde « seul le relecteur nommé » **toujours** (origine, point, rejeu), bornes de texte à l'origine et
  au point seulement ; tables déclarées `replicatedTables` et `tableScopes` de portée projet (`comments/index.ts` l. 33-34).
- Mots du visa : sur le modèle des décisions de jalon (`MILESTONE_DECISIONS`, `entities.ts` l. 427 : approuvé, approuvé avec
  réserves, refusé), sans dérogation ; motif obligatoire pour une réserve ou un refus (Q5).
- Droits : la règle d'accès seule ne suffit pas. Le relecteur est gardé par **l'identifiant de son compte** (le nom
  n'est qu'un libellé). Garde, **toujours** (origine, point, rejeu) : `actor.id === reviewer_account_id` (au rejeu,
  l'acteur est le compte auteur, `dispatcher.ts` l. 313-318 ; modèle : `comments/service.ts` l. 108). Un relecteur qui a
  un compte n'est jamais inscriptible par un autre. Voie de Q1 (visa reçu), **seulement après la réponse du
  propriétaire** : pour un relecteur sans compte uniquement, inscrite par la personne qui a ouvert le circuit,
  `inscribed_by = actor.id`, même garde au rejeu. Les préréglages (`core/access/presets.ts` l. 53-66 : « Valideur » n'a
  pas l'écriture des documents) **ne sont pas modifiés** : la grille des droits est reportée par le propriétaire ; le
  droit de poser un visa suit l'écriture des documents.
- Aucun avertissement tiré des droits d'un autre quand on nomme un relecteur qui ne lit pas le document (cela
  révélerait ses droits).
- Export anonymisé : les tables nouvelles gardent des noms (relecteurs, auteur) et du texte libre (motifs). Le fichier
  `src/backend/modules/backup/anonymize.ts` a un seul titulaire pendant la vague (SAV-ANON-COURRIELS) : demande D1, posée
  **dès l'étape 2**. La marque « vu » (étape 2) ne garde qu'un identifiant de compte et un numéro : à inscrire dans
  l'essai d'inventaire de SAV-ANON (`tests/integration/sav-anon-inventaire.test.ts`, liste figée des tables). Les données
  des événements `document_review` (noms, motifs) et les « @Nom » écrits dans le texte des commentaires et leurs
  événements sont aussi à lui remettre (traitement du texte des commentaires par l'export : non vérifié au moment A).
- Inventaires à tenir : `recovery-fields.ts` et `tests/integration/recovery-fields-inventory.test.ts` (toute méthode
  d'écriture classée) ; `tests/integration/f3b-garde-inventaire.test.ts` ; `tests/unit/migrations-frozen.test.ts` ;
  `tests/unit/presets-sans-assistant.test.ts` (les lectures nouvelles restent accordées à Contributeur, Valideur et
  Observateur : vérifie qu'il reste vert) ; les portées des tables (`checkTableScopes`, `sync/scopes.ts`).
  `tests/integration/connectors-portees.test.ts` n'est pas concerné.

**Pièges**

- Aucune règle Exempleville : les mots du visa et le circuit sont génériques ; rien n'est repris d'un ancien modèle.
- Un relecteur peut n'avoir aucun compte (prestataire, poste seul) : voir Q1 (sur un poste seul, tout visa est un « visa
  reçu » : d'où l'attente de la réponse avant l'étape 3) ; ne jamais présenter un visa saisi par un
  autre comme posé par le relecteur.
- `ReminderCenter` est chargé à chaque écran de l'espace : le chargement de « Pour vous » ne doit pas retarder les rappels
  (chargement séparé, annulé à la sortie comme `cancelReminders`).

**Essais d'autres chantiers qui peuvent devenir rouges (à mettre en Demande, l'orchestrateur les adapte)**

- `tests/e2e/a4-rappels.spec.ts`, `tests/e2e/rappels.spec.ts`, `tests/e2e/tl1b-rappels-cartes.spec.ts` et les essais
  `tests/unit-web/` du panneau des rappels (nom accessible du bouton, contenu du panneau) ;
  `tests/e2e/d2b-kanban-commentaires-pieces.spec.ts` et `tests/e2e/t10-commentaires.spec.ts` (zone de saisie) ;
  `tests/integration/tl2-historique-api.test.ts` (genre `document_review`) ;
  `tests/integration/sav-anon-inventaire.test.ts` (SAV-ANON-COURRIELS : toute table nouvelle, dès l'étape 2).

**Voisins de la vague D-259 (rappels)**

- BAO-21 ne touche ni `src/core/reminders/compute.ts`, ni `reminders/reminders-model.ts`, ni `reminders/data.ts`, ni
  `reminders/BoardCardsSection.tsx`. Il est **seul titulaire du passage sur `ReminderCenter.tsx`** pendant la vague.
- BAO-11 (étape 4, revues de risques) et BAO-10 (étape 5, préavis) visent `compute.ts` : le point d'extension des rappels
  vient ensuite, avec BAO-11 étape 4 ; la ligne `reviews: 0` de BAO-11 (`ReminderCenter.tsx` l. 199) passe par une
  demande que l'orchestrateur applique. Le titulaire unique de `compute.ts` est choisi par la coordination.
- Registre : les fichiers nouveaux `reminders/activity-*` sont dans la fonction intégrée `UC15.centre-rappels` (A4, clos) ;
  la coordination inscrit l'entrée CH correspondante.

## Demandes au coordinateur

- **D1 (posée le 2026-11-19, étape 2) — à SAV-ANON-COURRIELS** (ou à SAV après sa clôture) : (a) inscrire la table nouvelle
  `activity_seen` (module `activity`, **propre au poste**, colonnes `account_key` = `local` ou identifiant du compte, `seq`,
  `updated_at` ; ni nom ni texte) dans l'essai d'inventaire `tests/integration/sav-anon-inventaire.test.ts` (absent de la base
  `claude/scr-integration` au moment de la session : non lancé) ; (b) dire comment l'export anonymisé traite les « @Nom » du texte des
  commentaires et de leurs événements (`card_comments.text`, `events.data["Texte avant"/"Texte après"]`). **Lu, non essayé** : l'en-tête
  de `backup/anonymize.ts` dit que le remplacement générique couvre les noms **des comptes** dans les textes libres ; un « @Nom »
  d'une personne **sans compte** (liste des personnes) n'y est pas relevé ; (c) à l'étape 3 : tables du circuit de visa et données
  des événements `document_review` (noms des relecteurs et des auteurs, motifs).
- **D2 (étape 3, inchangée)** : l'orchestrateur ajoute `'document_review',` dans `HISTORY_KINDS`.
- **D3 (2026-11-19) — `tests/unit/access.test.ts` l. 178** (fichier d'un autre responsable) : la borne « méthodes toujours permises »
  passe de 85 à **87** avec les deux entrées que la fiche impose (`activity.seen`, `activity.markSeen` : `always(…, 'workspace',
  POSTE)`, comme `profile.get`). Essai rouge sur la branche tant que la borne n'est pas relevée (« expected 87 to be less than or
  equal to 85 ») ; commentaire proposé : « 85 + 2 = 87 (BAO-21, D-259) : `activity.seen` et `activity.markSeen` — marque « vu » de
  « Pour vous », propre au poste et au compte (comme `profile.get`) ».
- **D4 (2026-11-19) — guide `04-projets-vues.md`, phrase existante** de « Ce que ces deux blocs ne font pas » (section des
  commentaires) : « pas de « @nom », pas de rappel ni de notification » est devenue fausse avec l'étape 1 et l'étape 2. La session ne
  modifie aucune phrase existante : à reformuler par la coordination (proposition : « pas de réponse à un commentaire ; une mention
  « @Nom » ne prévient que par « Pour vous », sans notification de bureau »).
- **D5 (2026-11-19) — registre** : inscrire les fichiers nouveaux `reminders/activity-*` dans `UC15.centre-rappels` (prévu par la
  fiche) et `src/renderer/components/mentions/**`, `src/core/mentions/**`, `src/core/activity/**`, `src/backend/modules/activity/**`
  au nom de BAO-21.

À poser par la session si besoin, préparée au moment A :
- D1 (dès l'étape 2) : à SAV-ANON-COURRIELS (ou à SAV après sa clôture) : inscrire la table de la marque « vu » dans
  l'essai d'inventaire ; dire comment l'export anonymisé traite les « @Nom » du texte des commentaires et de leurs
  événements ; à l'étape 3, traiter les tables du circuit de visa et les données des événements `document_review` (noms
  des relecteurs et des auteurs, motifs).
- D2 (étape 3) : l'orchestrateur ajoute `'document_review',` dans `HISTORY_KINDS` (`src/core/contracts/api/core.ts`,
  après `'document'`) ; la session ne modifie pas ce contrat.

## Questions au propriétaire

- **Q1 — Relecteur sans compte (poste seul, prestataire).** Qui inscrit son visa ? **Posée par la coordination ; l'étape 3
  attend la réponse.** *Proposition* (avec la garde par identifiant de compte des « Précisions ») : un relecteur
  qui a un compte pose lui-même son visa, personne d'autre ne le fait à sa place ; pour un relecteur sans compte, la personne
  peut **inscrire un visa reçu** (par courriel, oral, papier), avec la source obligatoire ; l'encart dit « visa de X, inscrit
  par Y le …, source : … », jamais « posé par X ».
- Q2 (le circuit bloque-t-il le passage à « validé » ?) : **retirée** par la coordination le 2026-11-19, déjà tranchée
  par UC-27 et R-07 (aucun cycle documentaire imposé) : le circuit informe seulement, il ne bloque rien.
- Q3 (préréglage « Valideur ») : **retirée** par la coordination le 2026-11-19 : la grille des droits est reportée par le
  propriétaire ; préréglages inchangés, le droit de poser un visa suit l'écriture des documents.
- **Q4 — « Pour vous » change-t-il le nombre du bouton « Rappels » ou la notification de bureau ?** *Appliqué en
  attendant* : non ; un compteur distinct « Pour vous N » à côté, comme « Cartes N ».
- **Q6 (2026-11-19, ouverte) — Compte qui ne lit qu'une partie d'un projet.** L'aperçu des droits n'accorde pas `history.list`
  sur le projet entier à un compte qui ne lit qu'une carte : « Pour vous » saute ce projet (et le dit), il ne lit rien et n'inscrit
  aucun refus. Un tel compte ne reçoit donc pas les mentions ni les assignations de ce projet. *Proposition* : le laisser ainsi
  (aucune lecture de plus) ; ou, plus tard, lire l'historique carte par carte (`history.list` avec `entityId`) pour les seules
  cartes lues — plus d'appels à chaque ouverture d'écran. Choix du propriétaire.
- **Q5 — Mots du visa.** *Appliqué en attendant* : « Favorable », « Favorable avec réserves », « Défavorable » ; motif
  obligatoire pour les deux derniers.

## Journal

- 2026-11-19 — fiche écrite au moment A (D-259).
- 2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
2026-11-19 — réponse du propriétaire (D-259) inscrite en tête par la coordination.
- 2026-11-19 — **session BAO-21, étapes 1 et 2** (branche `claude/bao-21-notifications`, partie de `claude/scr-integration` à
  `9f965d0c`). Étape 3 (visa) non commencée : session à part, niveau 3.
  - **UC couverts (en partie)** : UC-16 (une assignation et une mention vues par la personne désignée), UC-37 (activité lue dans
    l'historique : auteur, date ; dernier état d'un commentaire), UC-42 (même calcul sur un poste seul et en équipe ; essai à deux
    postes et un point réels). UC-27 et UC-36 : étape 3, non commencée.
  - **Formes vérifiées sur des événements réels** (sonde jetable sur l'API, puis essais d'intégration) : `item` `created` porte
    `data.ref`, `data.typeKey`, `data.title`, `data.fields` (`changes` vide) ; `item` `updated` porte `changes`
    `{ field: 'fields.<clé>' | 'title', before, after }` et `data.ref` **seul** (ni titre ni type) ; `comment.added|edited|removed`
    portent `data.ref`, `data.title`, `data.commentId`, `data["Texte avant"]`, `data["Texte après"]` (`removed` : pas de « Texte
    après ») ; `entityId` = la carte. En équipe, `actorId` = identifiant du compte ; hors équipe, `actorId` = identifiant du profil
    du poste (`profile.get`). D'où : le type d'un élément dont la création n'est pas lue se déduit de la méthode **seulement** si
    tous les types qui ont ce champ « personne » portent le trait `action` (essai et mutation M9) ; sinon rien n'est deviné.
  - **Étape 1 livrée** : `src/core/mentions/index.ts` (pur : `findMentions`, `mentionSegments`, `mentionedPeople` ; `sameName`
    seulement, alias confirmés, nom le plus long, « @ » collé à un mot ignoré, homonymes non reconnus) ;
    `src/renderer/components/mentions/` (`MentionTextarea` : `<textarea>` inchangé + liste au clavier, `aria-autocomplete`,
    `aria-controls`, `aria-activedescendant`, zone d'état ; le choix passe par l'événement natif `input`, donc par le `onChange` du
    parent ; `MentionText` : `<mark class="mention">` en gras souligné, aucun HTML) ; passage borné `CardComments.tsx` (import, deux
    `<textarea>` → `MentionTextarea` mêmes propriétés, `<p className="card-comment-text">` → `MentionText` même balise et classe).
  - **Étape 2 livrée** : `src/core/activity/index.ts` (pur : `computeForYou`, `unseenCount`) ; contrat
    `src/core/contracts/api/activity.ts` (`activity.seen`, `activity.markSeen`) ; module `src/backend/modules/activity/` (table du
    poste `activity_seen`, `stationTables`, `uncapturedMethods: ['activity.*']`, aucun événement, migration `activity.0001_seen`) ;
    `src/renderer/features/reminders/activity-data.ts` (chargeur séparé, annulé à la sortie, `readProjectRights` + `callFor`, 14 jours
    et 200 événements par projet actif, lectures sautées dites), `activity-model.ts` (textes, compteur, nom accessible),
    `activity-section.tsx` (section et `InReminderPanel`) ; passage borné `ReminderCenter.tsx` : (a) imports, (b) chargement séparé
    et « Tout marquer comme vu », (c) compteur « Pour vous N » après « Cartes N » et ajout « ; N nouveautés pour vous » au nom
    accessible seulement si N > 0 (`boardBadgeName` inchangé), (d) section déclarée après `<ReminderPanel … />` et **rendue dans le
    panneau flottant** par un portail (`InReminderPanel`) : sans cela elle s'affichait hors du panneau (`.reminders-panel` est en
    position absolue) ; `total`, `ReminderPanel`, réglages et notification de bureau inchangés.
  - **Fichiers partagés (ajouts seuls)** : `src/backend/modules/registry.ts` (import et `activityModule,` après `peopleModule,`,
    avant `techLogModule`) ; `src/core/contracts/api/index.ts` (import, `& ActivityApi` au bout de `ApiSpec`, `activity:
    activityParams,` avec commentaire à la fin de `API_MODULE_PARAMS`, noms au bout des deux lignes d'export — **exception accordée**
    pour `ApiSpec` et les lignes d'export) ; `src/core/access/catalog.ts` (bloc BAO-21 après `'checklist.counts'`, aucun autre bloc
    D-258/D-259 présent sur la base : placé juste après) ; `src/backend/modules/sync/recovery-fields.ts` (bloc BAO-21 après
    `'checklist.markConverted': none(),`, `activity.markSeen: station(…)`) ; `tests/unit/migrations-frozen.test.ts` (empreinte
    `activity.0001_seen` = `a612d58b…4974` dans `INTEGRATED`, après `people.0002_distinct`) ; `docs/guide/04-projets-vues.md`
    (paragraphe « Mentionner une personne » à la fin de la section des commentaires, sous-section « ### Pour vous » à la fin de
    « ## Rappels et notifications » ; aucune phrase existante modifiée — voir D4).
  - **Vérifications exécutées** (résultats) :
    - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-21` avant le premier changement : « aucun chevauchement
      trouvé » (4 UC partagés « à examiner », sans découpage au registre) ; à la fin : voir l'entrée suivante.
    - Rouges d'abord : `tests/unit/bao21-mentions.test.ts` et `tests/unit/bao21-pour-vous.test.ts` en échec à l'import (module
      absent) avant le code ; les essais d'écran et d'intégration ont été écrits après le code (dit tel quel), éprouvés par les
      mutations ci-dessous et par l'e2e.
    - `npx vitest run` des essais BAO-21 : `bao21-mentions` 13 ✓, `bao21-pour-vous` 28 ✓, `bao21-mentions-ecrans` 13 ✓,
      `bao21-pour-vous-ecrans` 9 ✓, `bao21-pour-vous-deux-postes` 4 ✓ (deux postes et un point réels), `bao21-pour-vous-droits` 3 ✓.
    - Mutations (9 tuées sur 9) : M1 « @ » collé à un mot accepté, M2 premier nom au lieu du plus long, M3 fin de nom non contrôlée,
      M4 homonymes acceptés (`bao21-mentions` rouge) ; M5 propres gestes non exclus (7 rouges), M6 suppression ignorée, M7 mention
      retirée ignorée, M8 réassignation à un autre ignorée, M9 déduction du type sans exclure les autres types (`bao21-pour-vous`
      rouge). Fichiers rétablis après chaque mutation.
    - `npm run typecheck` : vert. `npm run lint:boundaries` : « Frontières d'architecture : conformes ».
    - Voisins : `migrations-frozen`, `recovery-fields-*`, `presets-sans-assistant` (vert : lectures nouvelles toujours accordées),
      `sync-portees*`, `access-replay-scope`, `a4-rappels*`, `tl1b-*`, `t7-rappels-*`, `t4-rappels-*`, `d2b-commentaires-*`,
      `tl2-historique-*`, `scr-a4-fingerprint`, `backup-anonymisation`, `acces-fuites-balayage-complet`, `f3b-garde-inventaire`,
      `ui-sombre-couleurs` : verts. **Rouge** : `tests/unit/access.test.ts` (borne 85 des méthodes toujours permises, 87 avec les
      deux entrées imposées par la fiche) : demande D3.
    - Suite `tests/unit` + `tests/unit-web` entière : seuls rouges hors BAO-21 = `one-wasm-component` (8), `formats-pieces` (3),
      `formats-matrix` (1) — **mêmes échecs sur la base propre** (`git stash -u`, 11 rouges sur les deux premiers) : composant ONE
      non préparé dans ce conteneur ; plus `access.test.ts` (D3).
    - e2e (`node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs …`) : `bao21-mentions.spec.ts` ✓
      (liste au clavier, Échap sans fermer la fiche, annonce, publication et modification avec mention, texte publié = texte montré,
      aucune balise interprétée, « Pour vous 1 » chez Lucie, nom accessible du bouton inchangé chez l'auteur, « Tout marquer comme
      vu », la ligne ouvre la carte) ; `a4-rappels` (6), `rappels` (3), `tl1b-rappels-cartes` (8), `d2b-kanban-commentaires-pieces`
      (4), `t10-commentaires` (1) : verts (première passe, avant le portail ; seconde passe : entrée suivante).
  - **Limites** : « Pour vous » ne lit que les projets **actifs** (ni copies, ni copies rendues), 14 jours et 200 événements par
    projet ; un compte qui ne lit qu'une partie d'un projet n'en a pas l'historique : projet sauté et dit (Q6) ; une action créée
    avant l'horizon n'est reconnue comme me désignant que par un changement lu ; la mention est relue avec les noms d'aujourd'hui
    (compte renommé, homonyme créé plus tard) ; liste des personnes non lue = mentions non comptées (dit). L'itinéraire d'une ligne
    vers le projet **déjà ouvert** ne rouvre pas la fiche (comportement existant de `ProjectPage`, le même pour les lignes des
    rappels) : constaté en e2e, non corrigé (hors zone). Pas de lecteur d'écran réel essayé (attributs et annonces vérifiés). Windows
    non essayé.
  - **Décisions ouvertes** : Q4 et Q5 (appliquées en attendant), Q6 (nouvelle) ; demandes D1, D3, D4, D5.
- 2026-11-19 — **BAO-21, fin de session (étapes 1 et 2)** : après le portail, la section « Pour vous » est rendue dans le panneau
  flottant, dans un emplacement posé **juste avant « Réglages des rappels »** (capture vérifiée : lisible sans défiler) ; l'e2e le
  vérifie (`activity-section` immédiatement avant `reminders-settings`). Seconde passe e2e après construction : `bao21-mentions` (1),
  `a4-rappels` (6), `rappels` (3), `tl1b-rappels-cartes` (8), `d2b-kanban-commentaires-pieces` (4), `t10-commentaires` (1) :
  **27 verts sur 27** (puis `bao21-mentions` relancé seul après le dernier ajout : vert). Essais vitest BAO-21 et
  `ui-sombre-couleurs` : 318 verts (couleurs codées en dur retirées de `mentions.css`). `npm run typecheck` : vert (les essais
  d'intégration n'importent plus `people-context.tsx` : la couche interface dans le projet TypeScript des essais faisait échouer les
  types DOM des e2e d'autres chantiers ; la règle de `peopleFrom` y est réécrite à l'identique). `npm run lint:boundaries` :
  conformes. `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-21` : « aucun chevauchement trouvé » (mêmes 4 UC
  partagés « à examiner »). Toujours rouge, hors zone : `tests/unit/access.test.ts` (D3). Rien poussé ailleurs que sur la branche ;
  aucun `.github/`, aucune exécution GitHub Actions.
- 2026-11-19 — **BAO-21, relance 1** (relecture adverse indépendante : « à corriger »). Partie de `claude/bao-21-notifications`
  (`c065acb`). Étape 3 (visa) toujours non commencée. Hors relance, non touchés : D1 à D5, STATUS, DECISIONS, § 8 de `CONTRACTS.md`,
  `.github/`.
  - **Point 1 — le vrai chargeur essayé hors du parcours heureux** : nouvel essai `tests/unit-web/bao21-pour-vous-chargeur.test.ts`
    (5 essais) qui appelle `loadActivity` de `activity-data.ts` avec `call` et `callFor` simulés ; le monde simulé compte comme refus
    inscrit tout appel d'une méthode non accordée. Droit absent sur un projet : sauté et dit, ni `projects.get` ni `history.list`
    pour lui, zéro refus (l. 118-134) ; compte qui ne lit qu'une carte (aperçu « partial ») : sauté, aucune ligne, zéro refus, et
    `people.list` non accordé non appelé (l. 136-149) ; lectures épinglées au compte lu par `callFor` (l. 151-157). Ces trois-là
    couvrent un comportement déjà présent : **verts au premier passage** ; prouvés par mutation (M-droit : saut du droit retiré →
    2 rouges ; M-épingle : `callFor(undefined, …)` → 1 rouge). Phrase de la fiche corrigée (« Résultats attendus », lectures sans
    trace, l. 70-72) : les essais d'intégration rejouent la règle avec leur propre chargeur ; le vrai chargeur est essayé en écran.
  - **Point 2 — portail retiré** : `ReminderPanel` reçoit un emplacement facultatif déclaré `extra?: ReactNode`
    (`ReminderCenter.tsx` l. 62, 81-82), rendu à place fixe après « Cartes du tableau » et avant « Réglages des rappels » (l. 152) ;
    `ReminderCenter` lui passe la section (l. 383-385, 444) et, sans panneau (chargement ou échec des rappels), la rend dans la région
    (l. 449). `InReminderPanel`, `createPortal` et l'enveloppe `.activity-slot` supprimés de `activity-section.tsx`. Ligne d'import
    nouvelle `import type { ReactNode } from 'react';` (l. 35, ligne ajoutée, l. 7 inchangée). Cet emplacement dépasse le passage
    borné (a)-(d) d'origine : il est **demandé par la relance** (BAO-21 titulaire du fichier, CH-139). Essai de placement
    `tests/unit-web/bao21-pour-vous-panneau.test.ts` (dans le panneau, après « Cartes du tableau », rien entre la section et les
    réglages ; sans section, panneau inchangé ; `InReminderPanel` absent). L'e2e `bao21-mentions.spec.ts` (l. 115-122) vérifie
    désormais que la section est l'enfant direct du panneau juste avant les réglages (il cherchait l'enveloppe du portail : rouge
    après le changement, « Expected: true, Received: false » l. 121, puis vert).
  - **Point 3 — mineurs** :
    - `activityBadgeCount` appelle `unseenCount` du noyau (`activity-model.ts` l. 24). Refactorisation à comportement égal : **pas
      d'essai rouge possible** ; essais existants du compteur verts avant et après.
    - Échec de `activity.seen` dit : `seenFailed` dans `ActivityLoad` (`activity-data.ts` l. 47, 90-94, 130), phrase
      `ACTIVITY_SEEN_UNREAD` (« Marque « vu » non lue : toutes les lignes sont montrées comme nouvelles. », `activity-model.ts` l. 19,
      63). Rouge d'abord (« expected undefined to be true »), puis vert.
    - Relecture filtrée : `activityNoticesRelevant` (`activity-model.ts` l. 31) : `item`, `comment`, `access_*` sauf
      `access_denial` ; appliqué dans `ReminderCenter.tsx` l. 250. Rouge d'abord (« activityNoticesRelevant is not a function »).
      Limite : un projet créé ou archivé, un profil renommé ou la liste des personnes changée ne relancent pas « Pour vous » avant le
      prochain avis d'élément, de commentaire ou de droits, ou la réouverture de l'espace.
    - `me` tiré d'une seule lecture de `access.status` (`activity-data.ts` l. 73-83 : même règle que `readScreenScope`, appliquée à
      cette lecture ; `readScreenScope` n'est plus appelé) ; si le compte relu par `readProjectRights` diffère, arrêt sans autre appel
      (`SupersededLoadError`, l. 100) : l'avis du changement de compte relance. Rouge d'abord (« promise resolved … instead of
      rejecting »), puis vert.
    - Limite écrite (guide `04-projets-vues.md`, sous-section « Pour vous », puce ajoutée ; même ici) : hors équipe, l'historique
      garde l'identifiant du profil du poste. Le premier compte, créé au passage en équipe, **reprend cet identifiant**
      (`access/service.ts` l. 3192-3215, lu) : ses gestes d'avant restent les siens. Une personne qui a travaillé seule sur un
      **autre** poste puis a reçu un compte n'est pas reconnue dans ses gestes d'avant : ils peuvent paraître venir d'une autre
      personne dans son « Pour vous ». Lu dans le code, non essayé. Puce ajoutée aussi pour la marque « vu » non lue.
  - **Mutations de la relance (4 tuées sur 4, fichiers rétablis)** : M10 garde du compte retirée (1 rouge), M11 `{extra}` déplacé après
    les réglages (1 rouge), M12 avis de droits ignorés (1 rouge), M13 refus inscrit accepté comme avis (1 rouge).
  - **Commandes exécutées (décomptes recopiés)** :
    - Début : `npm ci` (conteneur neuf, dépendances absentes : premier `npm run typecheck` en échec « Cannot find type definition
      file for 'node' ») ; puis `npm run typecheck` : exit 0, 0 erreur ; `node scripts/controle/check-overlaps.mjs --statique
      --chantier BAO-21` : « Verdict : aucun chevauchement trouvé » (4 « À examiner par la revue »).
    - Rouge : `npx vitest run tests/unit-web/bao21-pour-vous-chargeur.test.ts tests/unit-web/bao21-pour-vous-panneau.test.ts` :
      « Test Files 2 failed (2) ; Tests 6 failed | 4 passed (10) ». Vert, même commande : « Tests 10 passed (10) ».
    - `npx vitest run tests/unit/bao21- tests/unit-web/bao21- tests/integration/bao21- tests/unit-web/a4-rappels tests/unit-web/t7-rappels
      tests/unit-web/tl1b- tests/unit-web/t4-rappels tests/unit-web/cal-rappels tests/unit-web/cal-e-integration tests/unit/ui-sombre-couleurs
      tests/unit/scr-a4 tests/unit-web/ui-sombre` : « Test Files 25 passed (25) ; Tests 512 passed (512) ».
    - `npx vitest run tests/unit tests/unit-web` : « Test Files 5 failed | 855 passed | 2 skipped (862) ; Tests 15 failed | 10581
      passed | 72 skipped (10668) ». Les 15 rouges : `one-wasm-component` (10), `one-wasm-parity` (2), `formats-pieces` (1),
      `formats-matrix` (1) — lecteur OneNote, `build/one` absent du conteneur, connus ; `access.test.ts` (1, « expected 87 to be less
      than or equal to 85 ») : D3.
    - `node scripts/build.mjs` : « Build terminé ». `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `bao21-mentions`,
      `a4-rappels`, `rappels`, `tl1b-rappels-cartes` : « 1 failed, 21 passed » (le contrôle de place de `bao21-mentions`, voir
      point 2) ; après adaptation, les mêmes plus `d2b-kanban-commentaires-pieces` et `t10-commentaires` : « 27 passed (2.7m) ».
    - `npm run lint:boundaries` : « Frontières d'architecture : conformes ».
    - Fin : voir l'entrée suivante.
  - **Fichiers modifiés** : `src/renderer/features/reminders/activity-data.ts`, `activity-model.ts`, `activity-section.tsx`,
    `ReminderCenter.tsx` ; `tests/unit-web/bao21-pour-vous-chargeur.test.ts` et `bao21-pour-vous-panneau.test.ts` (nouveaux) ;
    `tests/e2e/bao21-mentions.spec.ts` ; `docs/guide/04-projets-vues.md` (deux puces ajoutées à ma sous-section « Pour vous ») ;
    cette fiche.
  - **Restent ouverts** : Q4, Q5 (appliquées en attendant), Q6 ; D1 à D5 (orchestrateur).
- 2026-11-19 — **BAO-21, relance 1, contrôles de fin** : `npm run typecheck` : exit 0, 0 erreur ; `node scripts/controle/check-overlaps.mjs
  --statique --chantier BAO-21` : « Verdict : aucun chevauchement trouvé » (4 « À examiner par la revue », les mêmes qu'au début).
  Commit et push sur `claude/bao-21-notifications` seulement ; aucune pull request ; aucun `.github/` ; aucune exécution GitHub Actions.
  Intégration au produit assemblé : à faire par l'orchestrateur.

## Étape 3, lancement (moment A, ORCH)

Arbre lu : `/home/user/wt-ma273`, tête `b379be875` (contenue dans `origin/claude/orch-sauvegarde`), en lecture seule. Chaque numéro de
ligne cité ci-dessous a été relu sur cette tête. Quand il diffère de celui des sections plus haut (écrites sur `9f965d0c`), **celui-ci
fait foi**. Les marques [V] (vérifié dans le code ou en exécutant une commande), [H] (hypothèse, à sonder par la session) et
[P] (proposition de la coordination) séparent ce qui est sûr de ce qui ne l'est pas. Cette section a été corrigée après une relecture
indépendante de niveau 3 (« prête avec corrections », Q6 détachée). *(Orchestrateur, moment A, D-274.)*

### Préalables de l'étape 3 (remplacent ceux des l. 8-11)

- (1) **Q6 : non requise pour l'étape 3.** Décision de la coordination : la Q6 est inchangée à l'étape 3. « Pour vous » saute un projet
  lu en partie et le dit (appliqué en attendant). La lecture carte par carte est renvoyée au chantier « Équipe et droits », où le
  propriétaire a choisi le 2026-11-27 de construire la grille fine des droits. Raison, constatée par sonde : la clé de `recordDenial`
  (`src/backend/modules/access/service.ts`, l. 1388-1398) ne contient pas le type. Chaque ouverture du panneau inscrirait donc des
  refus que la règle de la minute ne regrouperait pas comme prévu. *(Orchestrateur, moment A, D-274.)*
- (2) **D2**, posée par la coordination avant le lancement (texte plus bas). *(Orchestrateur, moment A, D-274.)*
- (3) **D1(c)** : classement arrêté ici, appliqué par la coordination à l'intégration (texte plus bas). *(Orchestrateur, moment A, D-274.)*
- **Réponse du propriétaire à la Q7**, 2026-11-27, mot pour mot : « oui tant que c'est ouvert mais il faut un historique avec la cause
  du changement pour avoir une trace en cas de désaccord ou conflit ». *(Orchestrateur, moment A, D-274.)*

### Constat vérifié

- [V] **Rien de l'étape 3 n'existe**, ni sur l'assemblage ni sur une branche non intégrée. `src/core/doc-reviews/`,
  `src/backend/modules/docreviews/`, `src/renderer/features/docreviews/` et `src/core/contracts/api/docReviews.ts` sont absents. Aucune
  occurrence de `docReview` ni de `document_review` dans `src/` ni dans `tests/`, et aucune dans les branches distantes en avance sur
  la tête (`git grep` branche par branche). `origin/claude/bao-21-notifications` (`3d674181a`) est entièrement dans la tête.
  *(Orchestrateur, moment A, D-274.)*
- [V] Contrôle `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-21` exécuté sur la tête : « Verdict : aucun
  chevauchement trouvé », avec les 4 mêmes « À examiner par la revue ». *(Orchestrateur, moment A, D-274.)*
- [V] **Genres** :
  - `HISTORY_KINDS` (`src/core/contracts/api/core.ts`, l. 66-125) suit l'ordre alphabétique : `'document',` l. 81,
    `'document_template',` l. 82. `document_review` n'y est pas ;
  - `tests/integration/tl2-historique-api.test.ts` (l. 159-185) exige que tout `entityKind: '…'` écrit sous `src/backend` soit dans
    l'énumération (l. 181), puis appelle `history.list` pour chaque genre (l. 183) ;
  - le libellé du genre pour l'audit se trouve dans `src/backend/modules/backup/audit.ts`, où `document_template:` est à la l. 121.

  D2 peut donc entrer avant la session sans rien rendre rouge. *(Orchestrateur, moment A, D-274.)*
- [V] **Filtre de l'historique** :
  - `filterHistoryEvents` : `access/service.ts`, l. 2809-2855 (fiche : 2445-2480) ;
  - `elementEvents` : l. 3024-3069. Quand l'`entityId` est un élément, il décide par la lecture de cet élément (`readsId`,
    l. 3041-3042), avant toute règle de module ;
  - `moduleOfEventKind` (l. 353-360) classe `document_review` dans le module `documents`, à cause du préfixe `document_`. Cette règle
    ne joue que si l'`entityId` n'est pas un élément ;
  - avec `entityId` = l'élément document (fiche, l. 260-263), un relecteur qui lit ce document reçoit l'événement par
    `history.list({ entityId })` ;
  - pour un élément non lu, `history.list({ entityId })` rend `[]` sans trace (l. 1287-1291).

  *(Orchestrateur, moment A, D-274.)*
- [V] **Réduction des événements** : les actions `document_review` ne sont pas dans `OBJECT_CONTENT_EVENTS` (l. 423-445).
  - `reduceObjectEvents` (l. 3141-3163) rend l'événement neutre pour un lecteur partiel dès qu'une chaîne de ses données est un élément
    ou une proposition connus et non lus ;
  - `neutralForReader` (l. 2937-2960) le rend neutre dès qu'une chaîne nomme un projet non lu, y compris dans un motif (faux positif
    admis).

  D'où la règle : **les données d'un événement de visa ne citent aucun autre élément**. Rien n'est à changer dans
  `access/service.ts`. *(Orchestrateur, moment A, D-274.)*
- [V] **« Pour vous » aujourd'hui** (`src/renderer/features/reminders/activity-data.ts`) :
  - il saute un projet dont `projects.get` ou `history.list` n'est pas acquis sans condition (l. 109-113) et le dit
    (`activity-model.ts`, l. 60) ;
  - il lit `history.list({ projectId, kinds: ['item', 'comment'], limit: 200 })` (l. 117).

  À l'étape 3, seul `kinds` change. *(Orchestrateur, moment A, D-274.)*
- [V] **Documents** :
  - `documents.get` est une lecture `item('documentId')` du groupe `documents` (`catalog.ts`, l. 413 ; fiche : 399). Elle rend
    `DocumentDetail.versions` (`contracts/api/documents.ts`, l. 353-373) et `currentVersion` (l. 385) ;
  - le statut reste le workflow du type (`documents/service.ts`, l. 2-3) ;
  - le mot « examiner » est **déjà pris** : `awaitingReview` (l. 388-392), `documentReviewSignal` et `documentReviewCell` (registre,
    `UC27.signal-hors-module`, FORMATS). Le circuit ne les lit pas pour décider, ne les modifie pas et n'emploie pas ce mot ;
  - le visa ne touche pas `documents.ts` : il n'entre pas dans la file de CH-131.

  *(Orchestrateur, moment A, D-274.)*
- [V] **Droits** :
  - le groupe `documents` existe (`ACCESS_GROUPS`, `catalog.ts`, l. 68-99) ;
  - « Contributeur » a l'écriture des documents (`core/access/presets.ts`, l. 50), « Valideur » non (l. 53-70) ;
  - le bloc BAO-21 du catalogue occupe les l. 951-954 ;
  - la borne des méthodes toujours permises de `tests/unit/access.test.ts` est de 95 (l. 196), et l'étape 3 n'en ajoute aucune.

  *(Orchestrateur, moment A, D-274.)*
- [V] **Modèles à suivre** :
  - garde « seul l'auteur » des commentaires : `comments/service.ts`, l. 107-111, et `canChangeComment`, `core/domain/card-notes.ts`,
    l. 42 ;
  - tables répliquées de portée projet : `comments/index.ts`, l. 33-34 ;
  - rejeu sous le compte auteur : `backend/api/dispatcher.ts`, l. 327-332 ;
  - mots du visa : `MILESTONE_DECISIONS`, `contracts/entities.ts`, l. 432 ;
  - comparaison des noms : `sameName`, `core/domain/workcal-resolve.ts`.

  *(Orchestrateur, moment A, D-274.)*
- [V] **Points d'attache relus** :

  | Fichier | Point d'attache sur cette tête |
  |---|---|
  | `src/renderer/features/types.ts` | `ItemFieldMarks`, l. 139-154 |
  | `src/renderer/features/registry.ts` | `itemFieldMarks()`, l. 103-104 ; `mailsendFeature,` l. 82 ; dernier import l. 40 |
  | `src/renderer/features/projects/ItemEditor.tsx` | encarts, l. 551 |
  | `src/backend/modules/registry.ts` | `analysesModule,` l. 98, `techLogModule,` l. 99 ; imports l. 47-49 |
  | `src/core/contracts/api/index.ts` | imports l. 53-54 ; `ApiSpec` l. 56 ; `mailsend: mailsendParams,` l. 136 ; exports l. 142-143 |
  | `src/backend/modules/sync/recovery-fields.ts` | bloc BAO-21, l. 430-432 |
  | `tests/integration/f3b-garde-inventaire.test.ts` | dernier bloc d'ajout, l. 159-164 |
  | `tests/unit/migrations-frozen.test.ts` | `activity.0001_seen` l. 270 |
  | `src/renderer/features/history/JournalPage.tsx` | `KIND_LABELS` l. 23 ; `document:` l. 47 |
  | `src/core/journal/action-labels.ts` | commentaires, l. 159-162 |
  | `docs/guide/08-documents-modeles.md` | « ## Ranger les documents dans un dossier partagé de l'entreprise », l. 369 |
  | `docs/guide/04-projets-vues.md` | « ### Pour vous », l. 1531 |

  *(Orchestrateur, moment A, D-274.)*
- [V] **Export anonymisé** :
  - `src/backend/modules/backup/anonymize.ts` reconnaît comme identifiant de compte toute colonne au motif
    `(^|_)(account_id|profile_id|actor_id|account_key|granted_by_id)$` (`PERSON_ID_COLUMN`, l. 221) ;
  - il reconnaît comme nom les colonnes de `PERSON_NAME_COLUMNS` (l. 171-196) et de `PERSON_NAME_TABLE_COLUMNS` (l. 202-218) ;
  - il relève les noms orphelins des événements (modèle : l'auteur d'un lien, l. 805-809).

  `tests/integration/sav-anon-inventaire.test.ts` fige les tables (l. 46-77), exige que chaque colonne soit classée une seule fois
  (l. 459-481) et refuse une déclaration de l'aide sur une table absente (l. 483-491). Le titulaire de `anonymize.ts`,
  SAV-ANON-COURRIELS, est actif sans session (CH-130). Précédent : la coordination classe elle-même (SR-D4). *(Orchestrateur, moment A, D-274.)*

### Ce que la coordination fait avant le lancement

- **D2, deux lignes, puis vérification** :
  1. dans `src/core/contracts/api/core.ts`, après la l. 81 (`  'document',`) et avant `'document_template',` :
     ```ts
       'document_review',
     ```
  2. dans `src/backend/modules/backup/audit.ts`, après la l. 121 (`  document_template: 'Modèle de document',`) :
     ```ts
       document_review: 'Visa d’un document',
     ```

  Rien d'autre dans ces deux fichiers. Ligne du journal des contrats (`docs/CONTRACTS.md` § 8, à la suite de la dernière) :
  `| 2026-11-27 | \`src/core/contracts/api/core.ts\` (\`HISTORY_KINDS\` += \`document_review\`) et \`src/backend/modules/backup/audit.ts\` (libellé du genre) (coordination, demande D2 de BAO-21 ; UC-27, UC-37 ; D-274) | Genre d'événement du circuit de visa d'un document, écrit par le module \`docreviews\` (étape 3 de BAO-21), \`entityId\` = l'élément document. | Additif ; aucun autre type changé. |`

  Annonce P-6 au journal de GANTT-LIENS (CH-128 cite `core.ts`). Vérification : `npx vitest run
  tests/integration/tl2-historique-api.test.ts tests/integration/w4-1-journal-genres.test.ts`, puis `npm run typecheck`.
  *(Orchestrateur, moment A, D-274.)*
- **D1(c), classement arrêté maintenant, appliqué à l'intégration (moment C)** : la session crée **exactement** les colonnes
  ci-dessous. Les noms sont choisis pour que l'aide les reconnaisse déjà, sauf le nom du relecteur. *(Orchestrateur, moment A, D-274.)*

  Table `doc_review_circuits` (répliquée, portée projet par `project_id`) :

  | Colonne | Classement |
  |---|---|
  | `id`, `project_id`, `document_id`, `version_id` | `ID` |
  | `version` | `NOMBRE` |
  | `due_on` | `DATE` (facultative) |
  | `state` | `ETAT` (`open`, `closed`, `withdrawn`) |
  | `created_by_actor_id`, `ended_by_actor_id` | traitées par l'aide (motif) : pas de ligne dans `INVENTAIRE` |
  | `created_at`, `ended_at` | `DATE` |
  | `rev` | `REV` |

  Table `doc_review_reviewers` (répliquée, portée projet) :

  | Colonne | Classement |
  |---|---|
  | `id`, `circuit_id`, `project_id` | `ID` |
  | `position` | `NOMBRE` |
  | `reviewer_account_id` | traitée par l'aide (motif) ; `NULL` pour un relecteur sans compte |
  | `reviewer_name` | nom d'une personne : passage de la coordination ci-dessous |
  | `verdict` | `ETAT` (`favorable`, `favorable_with_reserves`, `unfavorable`, ou `NULL` avant le visa) |
  | `reason` | `libre('motif d’une réserve ou d’un refus, saisi : noms connus et adresses remplacés ; un nom inconnu de l’espace reste')` |
  | `change_cause` | `libre('cause du dernier changement de visa, saisie ; les causes d’avant sont dans l’historique')` |
  | `source` | `libre('source d’un visa reçu et inscrit (courriel, papier…), saisie')` |
  | `inscribed` | `technique('marque « visa reçu, inscrit par un autre » (0 ou 1)')` |
  | `given_by_actor_id` | traitée par l'aide (motif) |
  | `given_at` | `DATE` |

  À l'intégration, la coordination :
  1. ajoute les deux tables à `TABLES_FIGEES`, avec le commentaire « // BAO-21 étape 3 : circuit de visa d'un document. » ;
  2. ajoute les deux blocs à `INVENTAIRE` ;
  3. fait un passage sur `anonymize.ts` (annonce P-6 à SAV-ANON-COURRIELS ; **CH-242**) :
     - `doc_review_reviewers: new Set(['reviewer_name'])` dans `PERSON_NAME_TABLE_COLUMNS` ;
     - à côté du relevé de l'auteur d'un lien (l. 805-809), le relevé des noms des relecteurs des événements `document_review`
       (`reviewers[].name`, `reviewer.name`, lecture tolérante) ;
     - un cas d'essai : nom d'un relecteur sans compte, motif et cause qui citent un compte, tous remplacés dans les tables et dans
       les événements.

  Limite écrite : le motif, la cause et la source restent du texte libre, et un nom inconnu de l'espace y reste.
  *(Orchestrateur, moment A, D-274.)*
- **Registre et fiche** :
  - ligne BAO-21 et `BAO21.boite-a-outils` : « étape 3 lancée le … (branche `claude/bao-21-notifications`, niveau 3) » ;
  - **CH-241** : ajouts de l'étape 3 aux fichiers partagés (liste plus bas) ;
  - **CH-242** : passage de la coordination sur `anonymize.ts` à l'intégration ;
  - Q6 de cette fiche : « Non requise pour l'étape 3 ; lecture carte par carte renvoyée au chantier « Équipe et droits » (D-274) » ;
  - Q7 ajoutée avec la réponse du propriétaire mot pour mot.

  *(Orchestrateur, moment A, D-274.)*

### Attendu (étape 3 de la fiche, mots de la Q5 appliqués, Q7 répondue)

- **Gestes**, chacun une transaction et une ligne d'historique de genre `document_review`, `entityId` = l'élément document, avec les
  actions `docReview.opened`, `docReview.visaGiven`, `docReview.visaChanged`, `docReview.visaInscribed`, `docReview.closed` et
  `docReview.withdrawn` :
  - **ouvrir** un circuit sur **une version numérotée** (`version` lue par `ctx.app.call('documents.get', …)` sous les droits de
    l'appel), avec les relecteurs nommés et une date souhaitée facultative ;
  - **poser son visa** ;
  - **changer son visa** (Q7) ;
  - **inscrire un visa reçu** (Q1) ;
  - **clore** ;
  - **retirer**.

  Les relecteurs sont nommés à l'ouverture. Pour en changer, on retire le circuit et on en ouvre un autre [P]. *(Orchestrateur, moment A, D-274.)*
- **Mots** (Q5) : « Favorable », « Favorable avec réserves », « Défavorable ». Le motif est obligatoire pour les deux derniers
  (2 000 signes au plus, borne à l'origine et au point). Aucune dérogation. *(Orchestrateur, moment A, D-274.)*
- **Changer son visa (Q7, réponse du propriétaire)** :
  - seulement tant que le circuit est ouvert ;
  - seulement par le relecteur lui-même, ou, pour un relecteur sans compte, par l'ouvreur qui avait inscrit le visa ;
  - avec une **cause du changement obligatoire** (2 000 signes au plus) ;
  - mêmes règles de motif que pour un premier visa ;
  - l'événement `docReview.visaChanged` porte l'**ancien visa** (mot et motif), le **nouveau**, la **cause**, et, par l'événement lui-même,
    l'**auteur** et la **date**. L'historique garde ainsi chaque changement, pour une trace en cas de désaccord ou de conflit ;
  - l'encart montre le visa en place et « changé le … : cause … », avec l'accès à l'historique de l'élément ;
  - circuit clos ou retiré : changement refusé, toujours (à l'origine, au point et au rejeu) ;
  - un changement sans cause est refusé à l'origine et au point.

  *(Orchestrateur, moment A, D-274.)*
- **Garde par l'identifiant du compte, toujours** (à l'origine, au point et au rejeu) : `actor.id === reviewer_account_id`. Le nom n'est
  qu'un libellé. Un relecteur qui a un compte n'est **jamais** inscriptible par un autre. *(Orchestrateur, moment A, D-274.)*
- **Visa reçu (Q1)** :
  - seulement pour un relecteur sans compte, seulement par l'ouvreur (même garde au rejeu), avec une source obligatoire (200 signes au
    plus) ;
  - l'encart dit « Visa de X, inscrit par Y le …, source : … », jamais « posé par X » ;
  - **homonyme (R2-1)** : un relecteur nommé « sans compte » dont le nom est, par `sameName`, celui d'un compte actif de l'espace est
    **refusé** à l'ouverture, à l'origine et au point. La phrase demande de choisir le compte. Le visa de cette personne ne peut ainsi
    jamais être inscrit par un autre.

  *(Orchestrateur, moment A, D-274.)*
- **Poste seul (R2-4)** : sans équipe, aucun compte n'existe et tout visa est un visa reçu (« Pièges », l. 294-296). Le libellé dit
  « Visa de X, inscrit sur ce poste par Y (nom du profil) le …, source : … ». La limite est dite à l'écran et au guide 08 : sur un poste
  seul, le logiciel ne peut pas prouver que le relecteur a lui-même donné son visa. *(Orchestrateur, moment A, D-274.)*
- **Aucune validation officielle prise à la place d'un humain** : aucun chemin du code ne pose un visa ni ne change le statut. Aucune
  transition d'office, ni « quand tout est visé ». Le circuit informe, il ne bloque rien (UC-27, R-07). *(Orchestrateur, moment A, D-274.)*
- **Aucun rôle ni droit changé** :
  - lecture `docReview.list` : `item('documentId')`, groupe `documents` ;
  - écritures dans le groupe `documents` : `docReview.open` en `item('documentId')` ; `giveVisa`, `changeVisa`, `inscribeVisa`,
    `close` et `withdraw` en `entity()`, cible rendue par le module, comme `comment.edit` (`catalog.ts`, l. 1063) ;
  - aucun groupe nouveau, aucune méthode toujours permise, préréglages non touchés ;
  - clore et retirer suivent l'écriture du document [P].

  **Limites dites**, renvoyées à « Équipe et droits » :
  - un relecteur sans l'écriture des documents ne vise pas : c'est le cas du « Valideur » et de l'« Observateur » ;
  - un relecteur qui ne lit que le document ne peut pas ouvrir la fiche (`ProjectPage.tsx`, l. 259) ;
  - aucun avertissement n'est tiré des droits d'un autre à la nomination.

  *(Orchestrateur, moment A, D-274.)*
- **Élément lu sans le groupe `documents` (R2-2)** [H, à sonder d'abord] : un compte lit l'élément document par le groupe des objets,
  sans lire le groupe `documents`. `documents.get` et `docReview.list` lui sont alors refusés. Pour ce compte :
  - l'encart **s'abstient** (aperçu des droits, sans refus inscrit) et dit « Visas non lus par votre compte » ;
  - les événements `document_review` lui arrivent ou non par l'historique selon le filtre réel. La sonde le dit et c'est écrit au
    journal ;
  - s'ils arrivent, ils ne disent rien de plus que la règle des fuites ne permet ;
  - une écriture du circuit lui est refusée.

  Essai d'intégration dédié. *(Orchestrateur, moment A, D-274.)*
- **Fichier de projet (R2-3)** [H] : le module `projectfile` ne cite aucune table de module (aucune mention de `card_comments` sous
  `src/backend/modules/projectfile/`). Le circuit de visa ne voyagerait donc pas dans un fichier de projet déposé ou relayé. La session
  le vérifie par un essai sur le modèle de `f1a-*`. Si c'est confirmé, c'est une limite écrite au guide 08 (« les visas restent dans
  l'espace, ils ne partent pas dans le fichier du projet ») ; aucun ajout au fichier de projet. *(Orchestrateur, moment A, D-274.)*
- **Règle des fuites (D-267)** : toute fuite trouvée se corrige maintenant, par le choix prudent, sans question et sans changer aucun
  rôle ni aucun droit. Un compte qui ne lit pas le document ne reçoit ni événement, ni nom, ni motif, ni cause, ni nombre de visas.
  Forme fixée des données :
  - `opened` : `{ ref, title, circuitId, version, dueOn?, reviewers: [{ accountId | null, name }] }` ;
  - `visaGiven` et `visaInscribed` : `{ ref, title, circuitId, version, reviewer: { accountId | null, name }, verdict, reason?, inscribed, source? }` ;
  - `visaChanged` : idem, plus `before: { verdict, reason? }` et `cause` ;
  - fin : `{ ref, title, circuitId, version }`.

  Aucun autre élément n'est cité. *(Orchestrateur, moment A, D-274.)*
- **Version** : un visa porte sur la version numérotée et n'est pas repris par une version nouvelle. L'encart dit « Ces visas portent
  sur la version N ; la version M n'est pas visée ». *(Orchestrateur, moment A, D-274.)*
- **Encart « Visas »** : par `itemFieldMarks`, seulement pour un type qui porte le trait `document`, sans passage dans `ItemEditor.tsx`.
  Il montre l'état (« 2 visas sur 3, 1 réserve »). Ses mots sont distincts de « version à examiner ». L'état est écrit, pas seulement
  en couleur. *(Orchestrateur, moment A, D-274.)*
- **« Pour vous »** :
  - lignes « Visa demandé » et « Visa posé » (dont « Visa changé ») depuis les événements `document_review` lus ;
  - `kinds` du chargeur : `['item', 'comment', 'document_review']`, et rien d'autre ne change dans la lecture ;
  - mes propres gestes sont exclus ; un circuit clos ou retiré ne demande plus rien ;
  - un projet lu en partie reste sauté et dit (Q6 inchangée) ;
  - sur un poste seul, « Pour vous » reste vide par construction.

  *(Orchestrateur, moment A, D-274.)*

### Fichiers et passages bornés (titulaire : BAO-21 ; CH-241 ; annonces P-6)

- **Attribués** (inchangés, l. 90-109) : `src/core/doc-reviews/**`, `src/core/contracts/api/docReviews.ts`,
  `src/backend/modules/docreviews/**` (migration `docreviews.0001_init`), `src/renderer/features/docreviews/**`,
  `src/core/activity/**`, `src/renderer/features/reminders/activity-*.ts(x)`, les essais `bao21-*` et cette fiche.
  *(Orchestrateur, moment A, D-274.)*
- **Partagés (ajouts seuls, annoncés au journal)** :

  | Fichier | Ajout |
  |---|---|
  | `src/core/contracts/api/index.ts` | import après l. 54 ; `& DocReviewsApi` au bout de l. 56 ; `docReview: docReviewParams,` avec commentaire après l. 136 ; noms au bout des l. 142-143 |
  | `src/backend/modules/registry.ts` | import après l. 48 ; `docReviewsModule,` après l. 98 |
  | `src/renderer/features/registry.ts` | import après l. 40 ; `docReviewsFeature,` après l. 82 |
  | `src/core/access/catalog.ts` | lignes `docReview.*` avant l. 954 |
  | `src/backend/modules/sync/recovery-fields.ts` | avant l. 432 : `open: create(…)` ; `giveVisa`, `changeVisa`, `inscribeVisa: create(…)` (motif, cause, source) ; `close` et `withdraw: none()` |
  | `tests/integration/f3b-garde-inventaire.test.ts` | après l. 164 : `MODULE_DIR.docReview` et `BY_SERVICE.docReview` |
  | `tests/unit/migrations-frozen.test.ts` | après l. 270, si la session fige sa migration |
  | `src/renderer/features/history/JournalPage.tsx` | après l. 47 : `document_review: 'Visa d’un document',` |
  | `src/core/journal/action-labels.ts` | après l. 162 : « Circuit de visa ouvert », « Visa posé », « Visa changé », « Visa reçu inscrit », « Circuit de visa clos », « Circuit de visa retiré » |
  | `docs/guide/08-documents-modeles.md` | « ## Visas d'un document » avant l. 369, avec les limites (droits, homonyme, poste seul, fichier de projet, nouvelle version) |
  | `docs/guide/04-projets-vues.md` | une puce sur les visas à la fin de « ### Pour vous » |

  *(Orchestrateur, moment A, D-274.)*
- **Non touchés** : `core.ts` et `audit.ts` (D2, coordination), `access/service.ts`, `documents/**`, `documents.ts`, `presets.ts`,
  `anonymize.ts` et `sav-anon-inventaire.test.ts` (D1(c), coordination), `projectfile/**`, `ItemEditor.tsx`, `ReminderCenter.tsx`.
  Un besoin hors de cette liste fait l'objet d'une demande. *(Orchestrateur, moment A, D-274.)*

### Essais rouges d'abord, mutations

- **Rouges d'abord** (sortie gardée) :
  - unitaires `tests/unit/bao21-visa-*.test.ts` :
    - état du circuit et mots ;
    - motif exigé ;
    - garde par identifiant ;
    - visa reçu réservé à un relecteur sans compte et à l'ouvreur ;
    - homonyme refusé ;
    - changement : ouvert seulement, cause exigée, ancien et nouveau visa gardés ;
    - version ;
  - intégration `tests/integration/bao21-visa-*.test.ts`, deux comptes, point et rejeu réels :
    - forgés au point : visa et changement par un autre compte, `documentId` d'un autre projet, relecteur substitué, visa reçu pour un
      relecteur qui a un compte ou pour un homonyme d'un compte actif, changement sur un circuit clos ;
    - compte qui ne lit pas le document : rien ;
    - compte qui ne lit que ce document : il reçoit la demande par `history.list({ entityId })` ;
    - élément lu sans le groupe `documents` (R2-2) ;
    - historique d'un changement : ancien, nouveau, cause, auteur et date ;
    - balayage : aucune transition ;
    - nouvelle version ;
    - fichier de projet (R2-3) ;
    - poste seul : libellé (R2-4) ;
  - écran `tests/unit-web/bao21-visa-*.test.tsx` ;
  - e2e `tests/e2e/bao21-visa.spec.ts` : ouvrir, viser, changer avec cause, état du document inchangé.

  *(Orchestrateur, moment A, D-274.)*
- **Mutations** (chacune tuée, sortie au journal, fichier rétabli) :

  | N° | Mutation |
  |---|---|
  | V1 | garde du relecteur retirée à l'origine |
  | V2 | garde retirée au rejeu seulement |
  | V3 | relecteur comparé par le nom |
  | V4 | motif non exigé pour « Défavorable » |
  | V5 | `entityId` = le circuit |
  | V6 | visas reportés sur la nouvelle version |
  | V7 | transition du statut au dernier visa |
  | V8 | visa reçu accepté pour un relecteur qui a un compte |
  | V9 | visa reçu inscrit par un autre que l'ouvreur |
  | V10 | identifiant d'un autre élément dans les données d'un événement |
  | V11 | avertissement tiré des droits d'un autre |
  | V16 | `document_review` absent des genres lus par « Pour vous » |
  | V17 | relecteur « sans compte » homonyme d'un compte actif accepté |
  | V18 | changement accepté sans cause |
  | V19 | changement accepté sur un circuit clos ou retiré |
  | V20 | ancien visa absent de l'événement de changement |
  | V21 | changement par un autre compte que le relecteur |

  V12 à V15 sont retirées avec la Q6. *(Orchestrateur, moment A, D-274.)*
- **Voisins à rejouer** (un seul vitest à la fois) :
  - historique et Journal : `tl2-historique-api`, `w4-1-journal-genres`, `w4-1-journal-genres-ecran`, `aud-8-journal-actions` ;
  - inventaires : `recovery-fields-inventory`, `f3b-garde-inventaire`, `migrations-frozen` ;
  - droits : `presets-sans-assistant`, `access`, `access-replay-scope`, `acces-fuites-balayage-complet`, `acces-fuites-historique`,
    `coord-d268-historique-module` ;
  - réplication et fichier de projet : `sync-portees*`, `f1a-*` ;
  - BAO-21 et rappels : `bao21-*`, `a4-rappels*`, `tl1b-*`.

  `sav-anon-inventaire` deviendra rouge dès la migration : à mettre en demande D1(c), la coordination le classe à l'intégration. Puis
  `npm run typecheck`, `npm run lint:boundaries`, l'e2e par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après
  `node scripts/build.mjs`, et `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-21`. *(Orchestrateur, moment A, D-274.)*

### Niveau, branche, dépendances et chevauchements

- **Niveau 3** (Fable 5.2, effort élevé). Motifs : droits, garde rejouée, données personnelles. **Branche
  `claude/bao-21-notifications`** (celle du registre), avancée à la tête de `claude/orch-sauvegarde` après D2. Session à part. Relecture
  indépendante de niveau 3 avant l'intégration. *(Orchestrateur, moment A, D-274.)*
- **Sessions en cours**, aucun fichier commun avec la liste ci-dessus :
  - BAO-8 années : `src/core/finance/**`, guide 06 ;
  - BAO-8 portefeuille : `src/core/portfolio/indicators.ts`, `portfolio-print.ts`, `IndicatorsPanel.tsx`, guide 07, et les
    commentaires de `access/service.ts` (CH-237). L'étape 3 ne touche pas ce fichier ; un besoin éventuel attend l'intégration de BAO-8
    portefeuille ;
  - BAO-26 étape 4 : `src/core/leveling/`, `complements`, guide 06 (fiche BAO-26, l. 258-263) ;
  - SONDAGES-REUNIONS relance 2 : `minutes-text.ts`, guide 09 ;
  - TABLEAU-BLANC relance 2 : `whiteboard-svg.ts`.

  *(Orchestrateur, moment A, D-274.)*
- **File du contrat des documents (CH-131)** : sans objet. Tout besoin dans `documents.ts` fait l'objet d'une demande, qui prend son
  tour. *(Orchestrateur, moment A, D-274.)*

### Hypothèses et points ouverts

- [H] R2-2 (élément lu sans le groupe `documents`) et R2-3 (fichier de projet) sont lus dans le code, non sondés. La session les sonde
  d'abord et écrit le résultat au journal. *(Orchestrateur, moment A, D-274.)*
- [H] Le Journal applique peut-être aux événements `document_review` la règle du module `documents` (port
  `HISTORY_MODULE_RULE_SERVICE`). À constater et écrire, sans rien corriger hors de la zone. *(Orchestrateur, moment A, D-274.)*
- **Renvoyés au chantier « Équipe et droits »** : la Q6 (lecture carte par carte) ; le visa d'un relecteur sans l'écriture des
  documents ; l'ouverture de la fiche par un lecteur partiel. *(Orchestrateur, moment A, D-274.)*
