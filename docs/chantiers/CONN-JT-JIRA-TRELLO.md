# CONN-JT — Connecteurs Jira Cloud et Trello en lecture

- **Branche** : `claude/conn-jt`
- **UC** : UC-39
- **État** : actif — lancé le 2026-11-18 (D-253) ; Jira essayé sur serveur simulé, Trello en faisabilité (en attente de la demande D-JT-1)
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen
- **Mission** : Construire les connexions directes **en lecture seule** vers Jira Cloud (projets, tickets et leurs champs utiles) et Trello (tableaux, listes, cartes), sur le modèle de Redmine : descripteur REST (`src/core/connectors/descriptor.ts`, `descriptors/redmine.ts`), clé ou jeton gardé au coffre, aperçu exact puis accord explicite, correspondance de champs vers les éléments du projet, aucun envoi hors des appels nécessaires. Essais contre un **serveur simulé** ; aucun vrai compte (l'essai réel se fera avec un compte gratuit du propriétaire). Levée de la pause des connecteurs pour ces deux outils seulement (décision du propriétaire du 2026-11-18, D-253).

## Résultats attendus

Jira passe de « conçu » à « essayé sur serveur simulé » au catalogue ; Trello reste « conçu » (étape de faisabilité seulement,
demande D-JT-1 ; voir les Précisions du moment A) ; parcours e2e Jira de connexion, aperçu, accord et lecture ; guide ch. 12 complété.

## Fichiers attribués (seuls modifiables)

- `src/core/connectors/descriptors/jira.ts`
- `src/core/connectors/descriptors/trello.ts`
- `src/core/connectors/catalog/jira.ts`
- `src/core/connectors/catalog/trello.ts`
- `tests/unit/conn-jt-*.test.ts`
- `tests/integration/conn-jt-*.test.ts`
- `tests/e2e/conn-jt-*.spec.ts`
- `tests/fixtures/conn-jt/**`
- `docs/chantiers/CONN-JT-JIRA-TRELLO.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- src/core/connectors/descriptors/index.ts (une ligne par descripteur)
- docs/guide/12-connecteurs-assistants.md (une section « Jira et Trello »)

## Règles de la session (communes aux chantiers de D-253)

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

## Précisions du moment A pour CONN-JT

- **Jira d'abord, en entier.** **Trello en étape de faisabilité seulement** : sa forme d'authentification (clé et jeton,
  ou en-tête `Authorization: OAuth …`) n'est pas acceptée par le descripteur actuel (`src/core/connectors/descriptor.ts`,
  `remote.ts`) et le mode d'authentification est dans le contrat `connectors.ts` (attribué à CONN-M365) : écris ce qu'il
  faudrait en demande, avec un essai rouge qui le montre, et n'écris pas le connecteur Trello avant la réponse.
- Jira et Trello étaient prévus par la session CF (CF2-1, CF2-3) : **transférés à CONN-JT** (fiche CF annotée).
- `src/core/connectors/catalog.ts` n'est **pas** à modifier : les entrées Jira et Trello y sont déjà branchées ; seul ton
  fichier `catalog/jira.ts` (et `trello.ts` après la réponse) change.
- `src/core/connectors/descriptors/index.ts` : tu peux modifier sa liste (ligne unique) pour y ajouter `jira`.
- Le serveur simulé et ses profils vont sous `tests/fixtures/conn-jt/**` (pas dans `tests/helpers/simulated/`, zone CF).

## Précisions communes du moment A (revue indépendante du 2026-11-18)

- **Inventaires des écritures** (`tests/integration/recovery-fields-inventory.test.ts`, `tests/integration/f3b-garde-inventaire.test.ts`) :
  toute méthode nouvelle doit y être classée. Tu peux ajouter **les seules entrées de tes méthodes nouvelles** dans
  `src/backend/modules/sync/recovery-fields.ts` (passage borné, annoncé au journal) ; rien d'autre dans `sync/**`.
- **Catalogue des droits** `src/core/access/catalog.ts` : tes entrées dans un bloc commenté à ton nom de chantier, aucune
  ligne existante modifiée, **aucun groupe nouveau** dans `ACCESS_GROUPS` (la grille des droits est en pause).
- **Contrats** : par dérogation au § 7 de `docs/CONTRACTS.md` (D-253), seul le chantier à qui un contrat est attribué le
  modifie ; il écrit dans sa fiche le texte de sa ligne de journal, que l'orchestrateur verse au § 8 à l'intégration.
- `docs/formats/MATRICE.md` est **généré** : ne le modifie pas ; l'orchestrateur le régénère à l'intégration.
- **Feuilles de style** : aucune couleur codée en dur nouvelle ; seulement les variables de `src/renderer/styles.css`
  (le thème sombre, UI-SOMBRE, est intégré en dernier).
- Réutilise l'existant avant d'écrire : cherche la fonction voisine (aide unique, CH-12) et dis dans ton rapport ce que tu as repris.

## Demandes au coordinateur

- **D-JT-1 (contrat `connectors.ts`, CONN-M365 ; `descriptor.ts` et `remote.ts`, zone CF) — authentification de Trello.**
  Trello attend deux secrets (clé d’API du Power-Up et jeton de l’utilisateur) en `?key=…&token=…` ou dans l’en-tête
  `Authorization: OAuth oauth_consumer_key="<clé>", oauth_token="<jeton>"` [H : documentation non ouverte]. Le descripteur v1
  ne le permet pas : `auth` ∈ {bearer, basic} (oauth2 refusé), `Authorization` interdit en en-tête fixe et en `tokenHeader`,
  `query` en chaînes fixes (secrets hors du coffre et dans l’adresse), un seul secret placé tel quel. Ce qu’il faudrait :
  (a) un genre `key-token` dans `WebdavAuth` / `RemoteConfig.auth` (contrat) et dans `auth` du descripteur ; (b) deux
  secrets au coffre pour une connexion (ou un secret structuré `clé` + `jeton`), saisis par deux champs ; (c) l’échange compose
  l’en-tête `Authorization: OAuth oauth_consumer_key="…", oauth_token="…"` (jamais l’adresse) ; (d) un motif qui ne cite
  aucun des deux secrets. OAuth 2 (CF5) ne couvre pas Trello (OAuth 1.0a). Essai rouge : `tests/unit/conn-jt-trello-faisabilite.test.ts`
  (`it.fails` « ROUGE : descripteur Trello souhaité ») ; il passera au rouge franc le jour où le contrat l’accepte. Pagination
  des cartes d’un tableau : à établir à la source (paramètres `limit` / `before`, [H]).
- **D-JT-2 (essais d’autres chantiers qui épinglent le catalogue)** : l’activation de Jira fait tomber 4 essais que je ne peux
  pas modifier (sortie gardée au journal du 2026-11-18). Changements exacts proposés :
  - `tests/unit/connectors-policy.test.ts:84` : `/^tests\/integration\/connectors/` → `/^tests\/integration\/(connectors|conn-)/`
    (les essais de CONN-JT sont nommés `conn-jt-*` par la fiche) ;
  - `tests/unit/connectors-verification.test.ts:145` : `['jira', 'conçu']` → `['jira', TESTED_NETWORK]` ;
  - `tests/unit-web/connectors-source-form.test.ts:69` : ajouter `'jira-cloud-issues'` en fin de `provided` ; l. 77 : ajouter
    `'jira-cloud-issues'` en fin de liste attendue ; l. 78 : ajouter `'jira'` aux entrées retirées de `without(…)` ; l. 251 : `toHaveLength(4)` → `toHaveLength(5)` (et « quatre outils » →
    « cinq outils » dans les titres des l. 68 et 243 si l’on veut des titres justes). Vérifié en local (changements appliqués puis retirés) : les trois fichiers passent, 78 essais verts, dont la boucle
    de la l. 252 pour Jira (Titre coché, colonnes absentes décochées).
- **D-JT-3 (service, `usable.ts` ou `service.ts`, zone CF)** : le service ne vérifie pas que l’authentification rangée
  (`remote.auth`) est l’une de celles du descripteur : une connexion Jira en `bearer` est acceptée puis refusée par Jira (401).
  Le formulaire n’offre que Basic ; un appel direct le contourne. L’essai `conn-jt-jira.test.ts` (« jeton seul ») fixe l’issue
  d’aujourd’hui et serait à inverser.
- **D-JT-4 (`remote.ts`)** : pour une source REST en Basic, le message « Aucun mot de passe d’application enregistré… » devrait
  dire « jeton d’accès ou clé d’API » (comme le champ de `ConnectionAccess.tsx`) ; l’essai l’épingle tel qu’il est.
- **D-JT-5 (`descriptor.ts`, zone CF ; facultatif)** : permettre `{clé}` d’un paramètre dans une valeur de `query`, pour un
  paramètre « Projet Jira » qui fabrique `project = "{clé}" ORDER BY created ASC` au lieu d’une JQL saisie à la main.
- **D-JT-6 (orchestrateur)** : `docs/STATUS.md` (UC-39), tableau d’en-tête du guide ch. 12 (ligne Jira Cloud « simulé
  seulement », e2e `conn-jt-jira.spec.ts`), registre (`UC39.connecteur-jira` → simulé ; `UC39.connecteur-trello` en attente de D-JT-1).
  Aucune ligne de journal de contrat : aucun contrat modifié.

## Questions au propriétaire

- **Q-JT-1** : requête JQL par défaut. Aujourd’hui, laissée vide, la connexion lit **tous** les tickets que le compte voit
  (`created >= "1970-01-01"`, pour une requête « bornée »). Préférez-vous exiger un projet (donc refuser une connexion sans
  JQL) ? (Hypothèse : la borne par date suffit à Jira ; à confirmer à l’essai réel.)
- **Q-JT-2** : identifiant distant = numéro interne du ticket (`id`, stable si le ticket change de projet), la clé « ABC-12 »
  étant une colonne. Convient-il, ou voulez-vous la clé comme identifiant (lisible, mais un ticket déplacé deviendrait un nouveau) ?
- **Q-JT-3** : Trello : accepter un genre d’authentification « clé et jeton » (deux secrets au coffre, D-JT-1), ou laisser
  Trello « conçu » ?
- **Q-JT-4 (essai réel)** : sur votre compte gratuit Jira Cloud : créer un jeton d’API, une connexion « Jira Cloud : tickets »
  avec votre adresse électronique, JQL `project = <clé> ORDER BY created ASC`, Tester la connexion, Analyser. À relever :
  réponse 200, pagination (`nextPageToken`), noms des colonnes remplies, refus 400 d’une JQL vide de restriction.

## Journal

- 2026-11-18 : fiche écrite et chantier lancé par l’orchestrateur (D-253).
- 2026-11-18 — CONN-JT, session (UC-39). **Contrôle** : `check-overlaps --statique --chantier CONN-JT` avant le premier
  changement et à la fin : aucun chevauchement (0 bloquant). Accès web : `curl` refusé (CONNECT 403) ; une recherche a rendu
  des extraits de forums seulement : **documentation d’Atlassian non ouverte**, points marqués [H] dans `descriptors/jira.ts`.
  - **Repris de l’existant (CH-12)** : moteur REST de CF1a sans changement (`descriptor.ts`, `paging.ts` genre `body-cursor`,
    `sources/rest.ts`, `remote.ts` Basic) ; forme du descripteur, de l’entrée, du serveur simulé et des essais calquée sur
    Redmine (CONN-S2b) ; outils communs `connectors-usage-guard-commun.ts`, `sourceCreateRequest`, `tests/e2e/app.ts`.
  - **Jira Cloud (fait)** : descripteur `jira-cloud-issues` v1 (`GET rest/api/3/search/jql`, Basic adresse électronique +
    jeton d’API au coffre, curseur `nextPageToken`, `fields` limité aux colonnes lues, JQL par défaut bornée sur `created`,
    filtre « Requête JQL », identifiant `id`, 12 colonnes, aucun nom de statut/type/priorité codé) ; entrée `jira` → « testé
    sur serveur simulé », descripteur porté ; serveur simulé `tests/fixtures/conn-jt/jira-server.ts` (Basic seul, 401, 400 si
    JQL non bornée, 429 sur demande, journal des requêtes).
  - **Trello (faisabilité seulement, aucun connecteur écrit)** : `tests/unit/conn-jt-trello-faisabilite.test.ts` montre les
    quatre refus du descripteur v1 et porte l’essai rouge `it.fails` ; demande D-JT-1 ; entrée `trello` inchangée (« conçu »).
  - **Fichiers modifiés** : attribués — `src/core/connectors/descriptors/jira.ts` (nouveau), `src/core/connectors/catalog/jira.ts`,
    `tests/integration/conn-jt-jira.test.ts`, `tests/unit/conn-jt-trello-faisabilite.test.ts`, `tests/e2e/conn-jt-jira.spec.ts`,
    `tests/fixtures/conn-jt/jira-server.ts`, cette fiche. **Partagés (mes ajouts, annoncés)** : `src/core/connectors/descriptors/index.ts`
    (liste : `JIRA_DESCRIPTOR` ajouté en fin ; une ligne d’import ajoutée) ; `docs/guide/12-connecteurs-assistants.md` (section
    nouvelle « Jira et Trello », avant « Messagerie » ; aucune ligne existante modifiée, le tableau d’en-tête est laissé à
    l’orchestrateur, D-JT-6). Non touchés : `catalog/trello.ts`, `descriptors/trello.ts` (en attente de D-JT-1), `sync/**`,
    `access/catalog.ts` (aucune méthode nouvelle, rien à classer aux inventaires), contrats.
  - **Essais rouges d’abord** : `conn-jt-jira.test.ts` lancé avant le descripteur → échec à l’import de `descriptors/jira`
    (« Test Files 1 failed, no tests ») ; puis 10/10 verts. Essai rouge Trello : `it.fails` (1 « expected fail »).
  - **Mutations tuées (4/4)** sur `descriptors/jira.ts` (fichier remis à l’identique, `cmp` vérifié) : `cursorParam`
    → `pageToken` (2 essais échouent : pagination bouclée, 100 lus au lieu de 121) ; `auth` + `bearer` (1) ; `status` retiré de
    `fields` (2) ; pointeur du statut `/fields/status/id` (1).
  - **Vérifications exécutées** : `npx vitest run tests/integration/conn-jt-jira.test.ts` → 10 verts ;
    `tests/unit/conn-jt-trello-faisabilite.test.ts` → 5 verts + 1 échec attendu ; `npm run typecheck` → sans erreur ;
    `npm run lint:boundaries` → conformes ; `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
    tests/e2e/conn-jt-jira.spec.ts` → 1 vert, deux passes (35 s chacune ; la première passe avant correction a échoué :
    119 lignes refusées pour la priorité « Moyenne », hors des valeurs de la méthode — comportement juste, le parcours décoche
    désormais « Priorité ») ; e2e voisin `connectors-sources.spec.ts` (Redmine) → 2 verts.
    Suite voisine (16 fichiers qui lisent le catalogue + `tests/unit/connectors-*`, un seul vitest) : **369 verts, 4 échoués,
    1 échec attendu** ; les 4 échecs sont les épinglages du catalogue d’autres chantiers (D-JT-2) : `connectors-policy.test.ts:84`,
    `connectors-verification.test.ts:145`, `connectors-source-form.test.ts:71` et `:251`. Avec les changements de D-JT-2
    appliqués temporairement (puis retirés, `git checkout`) : 78/78 verts sur ces trois fichiers.
    Ignorés : suite complète, e2e hors connecteurs, inventaires des écritures (aucune méthode nouvelle).
  - **Limites** : aucun Jira réel essayé ; simulateur écrit d’après des extraits ([H] : JQL bornée, plafond `maxResults`,
    `fields` absent → identifiant seul, Bearer refusé) ; un serveur qui renverrait toujours le même `nextPageToken` arrête la
    lecture comme une fin (règle commune de `paging.ts`, jeton déjà vu) — une lecture incomplète ne serait alors pas signalée
    (rapporté sur des forums pour cette recherche, [H]) ; priorités de Jira jamais égales aux valeurs de la méthode sans
    correspondance ; description non lue (ADF) ; pas de date de début (champ personnalisé selon le site) ; un seul descripteur
    (tickets), pas de liste des projets ; Trello non lisible (D-JT-1).
  - **Décisions ouvertes** : Q-JT-1 à Q-JT-4 ; demandes D-JT-1 à D-JT-6.
- 2026-11-18 — CONN-JT, **Relance 1** (relecture adverse « à corriger »). **Contrôle** : `check-overlaps --statique --chantier CONN-JT`
  au début et à la fin : « aucun chevauchement trouvé ». Dépendances installées par `npm ci` (conteneur neuf).
  - **I1 (fait)** : `tests/integration/conn-jt-jira.test.ts:122` — nouvel essai « aperçu exact, cellule par cellule » : chaque
    colonne est reliée tour à tour à un champ de l’action (connexions distinctes par une JQL bornée sur une date propre, une
    source n’appartenant qu’à une connexion) et la valeur de la ligne nouvelle est relue : Clé `INTRA-1/2/3`, Catégorie `new`,
    Étiquettes `web; urgent` puis vides (tickets 2 et 3), Échéance `2026-11-15` (montrée `15/11/2026` à l’aperçu), Responsable
    `Bruno Petit` puis vide (ticket 2) ; aucune erreur de ligne, rien appliqué. L’ancien essai (l. 113) est gardé.
    **Rouge d’abord** : première exécution en échec (cellules vides attendues `''`, reçues absentes ; date attendue sous forme
    ISO), puis assertions ajustées à la forme réelle. **Mutations tuées 4/4** sur `descriptors/jira.ts` (remis à l’identique,
    `cmp`) ; chacune **survivait** à l’ancien essai (« 1 passed ») et fait échouer le nouveau (« 1 failed | 10 passed ») :
    `/key` → `/id` (reçu `20001`) ; `statusCategory/key` → `statusCategory/name` (reçu `To Do`) ; `as: 'list'` → `'text'` des
    étiquettes (reçu `["web","urgent"]`) ; `assignee/displayName` → `assignee/accountId` (reçu `a-2`).
  - **I2 (fait, décision réversible de l’orchestrateur)** : colonne renommée « Priorité Jira » (`src/core/connectors/descriptors/jira.ts:62`,
    commentaire l. 23-26) ; elle n’est plus reliée d’office à « Priorité ». Essai `conn-jt-jira.test.ts:153` : les champs
    proposés d’office (même règle que `rowsFrom` : libellé égal à une colonne lue, sauf le statut) sont exactement Titre,
    Responsable, Échéance ; une connexion avec ces seuls champs s’analyse sans aucune ligne refusée. `rowsFrom` n’est pas
    importé : `ConnectionForm.tsx` est typé pour le navigateur et fait échouer `tsc -p tsconfig.node.json` (131 erreurs constatées
    puis retirées) ; l’e2e vérifie la case à l’écran. **Rouge** (libellé « Priorité » remis temporairement) : « Tests 2 failed |
    10 passed (12) » (liste des colonnes l. 72, et champs proposés : 4 au lieu de 3) ; vert ensuite. E2E : la case n’est plus
    décochée à la main (`tests/e2e/conn-jt-jira.spec.ts:57` : « Synchroniser « Priorité » » non cochée d’office ; l. 58-59 :
    Responsable et Échéance cochées) ; 120 tickets appliqués sans refus. Guide l. 205-209 aligné.
  - **m4 (fait)** : `conn-jt-jira.test.ts:199` — en 401, `connectors.testRemote` est vérifié (`"ok":false`, `401`) ; ni le jeton,
    ni la forme Base64 `adresse:jeton` (entière ou ses 24 premiers caractères) n’apparaissent dans le résultat du test ni dans
    le refus de l’analyse ; précondition : le serveur a reçu cette forme. **Mutations tuées 2/2** (fuite Base64 ajoutée
    temporairement à `sources/rest.ts`, hors de mes fichiers, remis à l’identique, `cmp`) : au refus de l’analyse (« 1 failed »)
    et au détail du test de connexion (« 1 failed »).
  - **m5 (fait)** : `.check().catch(() => undefined)` retiré. Sans lui, l’e2e **échouait** (la case n’existe pas : le site simulé
    est en `http://127.0.0.1`, liaison locale admise sans case, `remoteInsecure` de `ConnectionForm.tsx`) : l’étape ne cochait
    rien. Remplacée par la vérification de son absence (`tests/e2e/conn-jt-jira.spec.ts:50-53`).
  - **m7 (fait)** : guide ch. 12, étape 3 (`docs/guide/12-connecteurs-assistants.md:198-200`) : refus d’une JQL sans
    restriction marqué « Hypothèse, à confirmer sur un site réel ». (Section « Jira et Trello » : mes propres lignes.)
  - **m8 (fait)** : « Résultats attendus » de cette fiche : Jira seul « essayé sur serveur simulé », Trello reste « conçu ».
  - **Essai « Bearer » (fait)** : gardé, titre `conn-jt-jira.test.ts:219` : « DÉFAUT FIGÉ, à inverser quand D-JT-3 sera traité ».
  - **Non faits (consigne)** : D-JT-2, D-JT-6 (orchestrateur à l’intégration) ; Q-JT-1 à Q-JT-4 (propriétaire). `.github/` non touché.
  - **Commandes et décomptes (recopiés de la sortie)** :
    - `npx vitest run tests/integration/conn-jt-jira.test.ts` → « Test Files 1 passed (1) ; Tests 12 passed (12) ».
    - `npx vitest run tests/unit/conn-jt-trello-faisabilite.test.ts` → « Tests 5 passed | 1 expected fail (6) ».
    - `npm run typecheck` → code 0 (avant correction de l’import : code 1, 131 erreurs) ; `npm run lint:boundaries` → « Frontières
      d’architecture : conformes ».
    - `node scripts/build.mjs` → code 0 ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/conn-jt-jira.spec.ts`
      → première passe après m5 : « 1 failed » (case absente) ; après correction : « 1 passed (5.8s) ».
    - Suite voisine, un seul vitest (`tests/unit/connectors-*` (11), `tests/unit-web/connectors-source-form.test.ts`,
      `tests/integration/connectors-rest.test.ts`, `connectors-redmine.test.ts`, `conn-jt-jira.test.ts`,
      `tests/unit/conn-jt-trello-faisabilite.test.ts`) → « Test Files 3 failed | 13 passed (16) ; Tests 4 failed | 288 passed |
      1 expected fail (293) » ; ignorés : 0. Les 4 échecs sont ceux de D-JT-2, inchangés (`connectors-policy`,
      `connectors-verification`, deux dans `connectors-source-form`).
  - **Fichiers modifiés** : `src/core/connectors/descriptors/jira.ts`, `tests/integration/conn-jt-jira.test.ts`,
    `tests/e2e/conn-jt-jira.spec.ts`, cette fiche ; partagé : `docs/guide/12-connecteurs-assistants.md` (section « Jira et
    Trello » seulement, mes lignes).
  - **Limites** : l’aperçu ne rend que les colonnes reliées, d’où une connexion par colonne vérifiée ; Type, Auteur, Projet,
    Statut et Mis à jour ne sont pas vérifiés cellule par cellule ; renommer la colonne ne relie pas les priorités (aucune
    correspondance de valeurs proposée) ; aucun Jira réel essayé.
