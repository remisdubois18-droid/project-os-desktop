# BAO-21 — Notifications d'activité, mentions @ et circuit de validation d'un document (relecteurs, visa)

> **Réponse du propriétaire (2026-11-19, D-259, par bouton, mot pour mot) à Q1 : « Oui, « inscrit par » (Recommandé) »** — option : « Visa marqué « inscrit par Y », avec la source obligatoire (courriel, papier…) ; un relecteur qui a un compte vise toujours lui-même. » Effet : l'étape 3 n'attend plus de réponse ; elle se fera dans une session à part, au niveau 3, après les étapes 1 et 2 (lancées maintenant au niveau 1), avec la garde par identifiant (B2 de la relecture).

- **Préalables** : étapes 1 et 2, aucun : **lancées maintenant** (la demande D1 à SAV-ANON-COURRIELS est posée dès
  l'étape 2 : la table de la marque « vu » y naît). Étape 3 (visa) : **plus tard, dans une session à part**, après la
  réponse du propriétaire à Q1 (la coordination la pose) ; étape 2 livrée (la demande de visa arrive dans « Pour
  vous ») ; l'entrée `document_review` de `HISTORY_KINDS` ajoutée par l'orchestrateur (demande D2).
- **Branche** : `claude/bao-21-notifications`
- **UC** : UC-16 (assignation d'une action à une personne, vue par elle), UC-37 (activité lue dans l'historique : auteur,
  date, avant et après), UC-42 (même fonctionnement sur un poste seul et en équipe), UC-27 (le visa porte sur une version du
  document ; aucun cycle documentaire imposé), UC-36 (qui peut poser un visa)
- **État** : prévu — moment A du 2026-11-19 (D-259) ; passe à « actif » au lancement de la session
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
  marquer comme vu » la pose ; elle n'est ni répliquée ni dans le fichier de projet. Essais d'intégration.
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

(aucune pour l'instant)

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
- **Q5 — Mots du visa.** *Appliqué en attendant* : « Favorable », « Favorable avec réserves », « Défavorable » ; motif
  obligatoire pour les deux derniers.

## Journal

- 2026-11-19 — fiche écrite au moment A (D-259).
- 2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
2026-11-19 — réponse du propriétaire (D-259) inscrite en tête par la coordination.
