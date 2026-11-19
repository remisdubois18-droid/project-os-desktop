# CONN-JT2 — Trello en lecture (clé et jeton) et projet exigé pour Jira

- **Branche** : `claude/conn-jt2`
- **UC** : UC-39
- **État** : actif — lancé le 2026-11-18 (D-256) ; Trello et Jira (projet exigé) essayés sur serveur simulé, en attente d'intégration par l'orchestrateur
- **Niveau du modèle** : **niveau 3, Fable 5.2** (secrets : clé et jeton Trello au coffre, masquage dans les traces ; cas d), signalé au propriétaire
- **Mission** : Suite de CONN-JT (clos), d'après les réponses du propriétaire du 2026-11-18 (D-255) : Trello « Clé et jeton
  au coffre » ; Jira sans requête « Exiger un projet ».
  1. **Trello en lecture seule** : tableaux, listes, cartes et leurs champs utiles, par un descripteur REST fourni, comme
     Jira (`src/core/connectors/descriptors/jira.ts`). Nouveau genre d'authentification **« clé et jeton »** : deux secrets
     (clé d'API et jeton de l'utilisateur) gardés au coffre du poste, envoyés **dans un en-tête**, jamais dans l'adresse, jamais
     dans un message d'erreur, jamais dans le journal.
  2. **Jira** : une connexion sans projet ni requête est refusée. La connexion demande un **projet Jira** ; une requête JQL
     reste possible.
  3. Essais sur **serveur simulé** ; e2e de connexion, aperçu et lecture ; guide ch. 12. Jamais « vérifié » sans compte réel
     (l'essai réel se fera avec un compte gratuit du propriétaire).

## Résultats attendus

- Trello passe de « conçu » à « testé sur serveur simulé » au catalogue (jamais « vérifié ») : descripteur(s) fourni(s),
  genre « clé et jeton » accepté de bout en bout (création, coffre, test de connexion, aperçu exact, accord, lecture).
- Jira : paramètre « Projet Jira » exigé ; une connexion sans projet est refusée avant toute requête ; la requête JQL reste
  un filtre facultatif.
- Demandes D-JT-1, D-JT-3, D-JT-4, D-JT-5 de CONN-JT traitées dans les passages bornés ci-dessous ; essai « Bearer »
  de `tests/integration/conn-jt-jira.test.ts` inversé (refus avant toute requête).
- Parcours e2e Trello (connexion, deux secrets, test, aperçu, accord, lecture) et e2e Jira adapté (projet) ; guide ch. 12,
  section « Jira et Trello », à jour.

## Fichiers attribués (seuls modifiables)

- `src/core/connectors/descriptors/trello*.ts` (nouveaux : un fichier par descripteur Trello)
- `src/core/connectors/descriptors/jira.ts` (repris de CONN-JT, clos)
- `src/core/connectors/catalog/trello.ts` (repris de CONN-JT, clos)
- `src/core/connectors/catalog/jira.ts` (repris de CONN-JT, clos)
- `src/core/connectors/key-token.ts` (nouveau : aide pure du genre « clé et jeton » — forme rangée au coffre, lecture,
  composition de l'en-tête, parties à masquer)
- `tests/unit/conn-jt2-*.test.ts`
- `tests/integration/conn-jt2-*.test.ts`
- `tests/e2e/conn-jt2-*.spec.ts`
- `tests/fixtures/conn-jt2/**`
- `tests/integration/conn-jt-jira.test.ts` (repris de CONN-JT, clos)
- `tests/e2e/conn-jt-jira.spec.ts` (repris de CONN-JT, clos)
- `tests/unit/conn-jt-trello-faisabilite.test.ts` (repris de CONN-JT, clos : à transformer ou à retirer, voir Précisions)
- `tests/fixtures/conn-jt/**` (repris de CONN-JT, clos)
- `docs/chantiers/CONN-JT2-TRELLO-JIRA-PROJET.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/core/connectors/descriptors/index.ts` : une ligne d'import par descripteur Trello ; ajout en fin de la liste
  `PROVIDED_DESCRIPTORS` (ligne unique, modifiable pour cet ajout seulement, comme pour CONN-JT).
- `docs/guide/12-connecteurs-assistants.md` : section « Jira et Trello » (l. 183-221, écrite par CONN-JT, clos) — tu la
  mets à jour, sous-section « Trello » réécrite ; **rien d'autre** du chapitre (le tableau d'en-tête, l. 12, est à
  l'orchestrateur : Demande ; la section « Outlook et Microsoft 365 » est à CONN-M365 / CONN-M365-2).
- `src/core/access/catalog.ts` et `src/backend/modules/sync/recovery-fields.ts` : **seulement** si une méthode nouvelle
  devient inévitable (non prévu : voir Précisions) ; entrées dans un bloc commenté « CONN-JT2 », aucun groupe nouveau.

## Passages bornés

Chaque passage est la **seule** modification permise dans ce fichier ; annonce-le au journal avec les lignes touchées.

- `src/core/contracts/api/connectors.ts` (contrat attribué à **CONN-M365-2**, même vague ; CONN-M365 est clos) —
  ajouts seulement, aucune ligne existante réécrite hors de celles-ci : (a) `'key-token'` ajouté **en fin** de
  `WEBDAV_AUTHS` (l. 133) et le commentaire de la l. 132 complété (nom du champ : `apiKey`, règle de nommage des secrets de
  `src/core/contracts/capture.ts` l. 90-95, corrigé à la relecture du moment A) ; (b) champ **facultatif** `apiKey` dans
  `'connectors.setSecret'` (l. 294-297), même plancher (4 caractères, SEC-C-3) et même plafond que `secret`. Rien d'autre
  (ni méthode nouvelle, ni champ du résumé). Écris dans ta fiche le texte de la ligne du journal des contrats (§ 8), que
  l'orchestrateur verse à l'intégration. **Condition** : l'orchestrateur confirme au lancement que CONN-M365-2 ne modifie pas
  ces lignes dans la même vague ; sinon ces deux ajouts deviennent une Demande à CONN-M365-2 et tu continues le reste. **Confirmé par l'orchestrateur le 2026-11-18 (D-256, entrée CH-126)** : la fiche de CONN-M365-2 lui interdit ces lignes ; le passage (a) et (b) t'est accordé.
- `src/core/connectors/descriptor.ts` (zone CF, actif) — (a) `'key-token'` dans l'énumération `auth` (l. 97) ; un
  `tokenHeader` avec `key-token` refusé dans le `superRefine` (l. 150-154) ; (b) D-JT-5 : `{clé}` d'un paramètre **déclaré**
  admis dans une valeur de `resource.query` — contrôle « paramètre déclaré » dans le `superRefine` (sur le modèle de la
  boucle du chemin, l. 155-158) et substitution dans `resourceUrl` (l. 233). Rien d'autre.
- `src/backend/modules/connectors/remote.ts` (zone CF, actif) — `headers()` (l. 50-66) : une branche `key-token` qui compose
  l'en-tête par l'aide de `key-token.ts` (refus lisible, sans secret, si l'une des parties manque ou contient un retour à la
  ligne ou un guillemet) ; l. 46 : rien à exiger d'un identifiant pour `key-token` ; D-JT-4 : message de la l. 52 pour une
  **source REST** (`remote.kind === 'rest'`) : « jeton d'accès ou clé d'API » au lieu de « mot de passe d'application »
  (WebDAV et CalDAV inchangés). Rien d'autre (ni `exchangeTyped`, ni les options d'échange).
- `src/backend/modules/connectors/usable.ts` (zone CF, actif) — D-JT-3 : à l'étape 6 (l. 115-121), refus si
  `remote.auth` n'est pas l'une des authentifications du descripteur ; refus de `key-token` pour un genre autre que `rest`
  (avant l'étape 5). Messages qui finissent par `NOTHING_DONE`. Rien d'autre.
- `src/backend/modules/connectors/service.ts` (zone CF, actif) — `setSecret` (l. 588-603) : accepte `apiKey` ; exigé pour une
  connexion `key-token`, refusé pour les autres ; range **une seule** valeur au coffre (`connectors/<id>`, liée par
  `bindSecret` comme aujourd'hui) qui porte les deux parties (forme de `key-token.ts`) ; `scrub` (l. 565-567) masque chacune des
  deux parties (et pas seulement la valeur rangée). Rien d'autre : les effacements (l. 606, 1094, 1126) restent justes parce
  qu'il n'y a qu'une entrée au coffre ; `hasSecret` (l. 813) suit.
- `src/renderer/features/connectors/ConnectionAccess.tsx` (zone CF, actif) — pour `key-token` : libellé de la l. 56
  (« clé d'API et jeton ») et deux champs masqués « Clé d'API Trello » et « Jeton Trello » à la place du champ unique
  (l. 70-84), envoyés par un seul `connectors.setSecret`. Rien d'autre.
- `src/renderer/features/connectors/ConnectionForm.tsx` (zone CF, actif) — `AUTH_LABELS` (l. 102) : entrée `key-token`
  (« Clé d'API et jeton ») ; `authChoices` (l. 106) : `key-token` gardé quand le descripteur l'offre. Sans descripteur, la
  liste reste `['basic', 'bearer', 'none']` (épinglée par `tests/unit-web/mineurs-passe-v11.test.ts:62`). Rien d'autre.

Ne t'attribue pas `src/renderer/features/connectors/index.tsx` ni `ConnectorsPage.tsx` (CONN-M365-2, même vague).

## Règles de la session (communes aux chantiers de D-256)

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

## Précisions du moment A pour CONN-JT2

- **Lis d'abord** `docs/chantiers/CONN-JT-JIRA-TRELLO.md` (clos, intégré) : demandes D-JT-1 (genre « clé et jeton »), D-JT-3,
  D-JT-4, D-JT-5, questions Q-JT-1 à Q-JT-3 (réponses : D-255), limites de son journal. Contrôle des chevauchements :
  `node scripts/controle/check-overlaps.mjs --statique --chantier CONN-JT2` au début et à la fin.
- **Réutilise (CH-12), ne réécris pas** :
  - moteur REST de CF1a : `src/core/connectors/descriptor.ts` (`resourceUrl`, `sourceValuesProblem` : un paramètre
    déclaré est déjà **exigé**, l. 257-262 — c'est lui qui refuse une connexion Jira sans projet), `paging.ts`,
    `src/backend/modules/connectors/sources/rest.ts` (l. 88 et 127 : le secret y passe tel quel, **sans changement**) ;
  - liaison du secret à l'adresse et au compte : `bindSecret`, `readBoundSecret`, `rawSecret`
    (`src/core/providers/secret-binding.ts`, zone AP : lecture seule) ; masquage : `scrubSecrets`
    (`src/core/providers/transport.ts:144`, lecture seule) ;
  - forme du descripteur, de l'entrée, du serveur simulé et des essais : Jira (`descriptors/jira.ts`,
    `tests/fixtures/conn-jt/jira-server.ts`, `tests/integration/conn-jt-jira.test.ts`), outils communs
    `tests/integration/connectors-usage-guard-commun.ts`, `sourceCreateRequest`
    (`src/renderer/features/connectors/sources/source-choice.ts`), `tests/e2e/app.ts`.
- **Forme proposée du secret double** (proposition, à confirmer par tes essais) : **une seule** entrée au coffre par connexion,
  dont la valeur liée porte les deux parties (forme écrite et lue par `key-token.ts`). Le secret traverse `rest.ts` et
  `exchangeTyped` sans changement ; seul `headers()` le décode pour `key-token`. Avantage : aucun chemin d'effacement à
  doubler (oubli = clé laissée au coffre). Piège : `scrub` doit masquer **chaque** partie, pas la valeur rangée entière.
- **En-tête Trello** [H : documentation à ouvrir si l'accès web le permet, sinon marquer chaque point [H] comme CONN-JT] :
  `Authorization: OAuth oauth_consumer_key="<clé>", oauth_token="<jeton>"`. Jamais `?key=…&token=…` dans l'adresse.
  `Authorization` reste interdit comme en-tête fixe d'un descripteur (`forbiddenHeader`, l. 68) : l'en-tête est composé par
  l'échange, pas par le descripteur. Adresse de base suggérée `https://api.trello.com` (champ `baseUrl.suggested`).
- **Ressources Trello** (chaque descripteur lit **une** ressource ; [H] à établir) : tableaux du compte
  (`1/members/me/boards`), listes d'un tableau (`1/boards/{board}/lists`), cartes d'un tableau (`1/boards/{board}/cards`,
  tableau JSON à la racine : `records.at = ''`, comme l'essai de faisabilité). Une entrée de catalogue porte **un**
  descripteur (`catalog.ts:60`) : l'entrée `trello` porte les cartes ; d'autres entrées éventuelles vont dans le même
  fichier `catalog/trello.ts` (une seule liste exportée, `tests/unit/connectors-contract.test.ts:90`).
- **Pièges Trello** [H] : une carte ne donne que `idList`, pas le nom de la liste (le descripteur ne sait pas joindre deux
  ressources) — limite à écrire, ou champ imbriqué si l'API le rend ; pagination des cartes (`limit`, `before`) : aucun genre
  de `PAGINATION_KINDS` (l. 83) ne l'exprime ; si la ressource plafonne (1 000 ?), une lecture tronquée ne doit **jamais**
  passer pour complète — sinon Demande (genre de pagination nouveau, zone CF) et limite écrite ; cartes archivées exclues par
  défaut [H].
- **Jira (D-JT-5)** : descripteur `jira-cloud-issues` en **version 2** (paramètre `projet` ajouté) ; requête par défaut
  `project = "{projet}" ORDER BY created ASC` ; motif de la clé de projet sans guillemet ni espace (par exemple
  `[A-Z][A-Z0-9_]{1,9}` [H]) : aucune injection dans la JQL. Piège : dans `query`, substituer la valeur **brute** (c'est
  `URLSearchParams` qui encode), pas `encodeURIComponent` comme pour le chemin (sinon double encodage). Une connexion réglée
  en version 1 reçoit le motif existant « Le connecteur a changé » (l. 252) : à dire au guide. Entrée `catalog/jira.ts` :
  version 2. La borne `created >= "1970-01-01"` disparaît (le projet borne la requête).
- **D-JT-3** : après le contrôle de `usable.ts`, l'essai `conn-jt-jira.test.ts:219` (« DÉFAUT FIGÉ ») devient : Bearer
  refusé **avant toute requête** (journal du serveur simulé vide), rien de créé.
- **Essai de faisabilité** `tests/unit/conn-jt-trello-faisabilite.test.ts` : son `it.fails` deviendra rouge quand le
  descripteur accepte `key-token` ; transforme-le en essai ordinaire (ou retire-le si `conn-jt2-*` le couvre, en le disant au
  journal).
- **Sécurité, essais exigés** : sur le serveur simulé Trello, journal des requêtes : aucune adresse ne contient la clé ni le
  jeton (ni `key=`, ni `token=`) ; en-tête exact ; en 401 / 403, ni la clé ni le jeton (ni un fragment) dans le résultat du
  test de connexion, le refus de l'analyse, l'historique ; secret absent : aucune requête ; une seule partie saisie : refus
  lisible ; clé ou jeton de moins de 4 caractères : refus ; redirection jamais suivie (règle de `remote.ts`).
- **Inventaires** : aucune méthode nouvelle prévue (`connectors.setSecret` reçoit un champ facultatif), donc rien à classer
  dans `src/backend/modules/sync/recovery-fields.ts`, `tests/integration/recovery-fields-inventory.test.ts`,
  `tests/integration/f3b-garde-inventaire.test.ts` ; aucune table ni migration (`tests/unit/migrations-frozen.test.ts`,
  `tests/integration/connectors-portees.test.ts` : inchangés) ; aucun droit nouveau (`src/core/access/catalog.ts`). Si une
  méthode nouvelle devenait inévitable : passages permis ci-dessus (ajouts seulement), et dis-le au journal.
- **Essais d'autres chantiers qui figent une liste** (ils deviendront rouges ; **ne les modifie pas** : Demande avec le
  changement exact, l'orchestrateur les adapte) :
  - `tests/unit/connectors-verification.test.ts:146` (`['trello', 'conçu']`) ;
  - `tests/unit-web/connectors-source-form.test.ts:69`, `:77`, `:78`, `:251` (`toHaveLength(5)`), titres l. 68 et 243 ;
  - `tests/integration/connectors-azure-devops-server.test.ts:162` et `tests/integration/connectors-openproject.test.ts:136`
    (message D-JT-4 pour une source REST en Basic) ;
  - tout autre essai `tests/unit/connectors-*`, `tests/integration/connectors-*`, `tests/unit-web/connectors-*` qui tombe
    après les contrôles de `usable.ts` ou de `descriptor.ts` : à lancer (un seul vitest) et à relever.
- **Feuilles de style** : aucune couleur codée en dur ; seulement les variables de `src/renderer/styles.css`.
- `docs/formats/MATRICE.md` est généré : ne le modifie pas.

## Demandes au coordinateur

- **D-JT2-1 (essais d'autres chantiers qui figent une liste ou un message ; non modifiés par moi)** : 5 essais tombent, tous
  prévus par les Précisions. Changements exacts (appliqués en local pour vérification puis retirés, voir le journal) :
  - `tests/unit/connectors-verification.test.ts:146` : la ligne `['trello', 'conçu'],` devient quatre lignes, à cette place :
    `['jira-jql', TESTED_NETWORK],`, `['trello', TESTED_NETWORK],`, `['trello-lists', TESTED_NETWORK],`,
    `['trello-boards', TESTED_NETWORK],` (la ligne `['jira', TESTED_NETWORK],` de la l. 145 reste) ;
  - `tests/unit-web/connectors-source-form.test.ts:69` : ajouter en fin de `provided` : `'jira-cloud-issues-jql',
    'trello-board-cards', 'trello-board-lists', 'trello-boards'` ; l. 77 : ajouter les mêmes quatre en fin de la liste
    attendue ; l. 78 : `without('redmine', 'gitlab', 'openproject', 'azure-devops-server', 'jira', 'jira-jql', 'trello',
    'trello-lists', 'trello-boards')` ; l. 251 : `toHaveLength(5)` → `toHaveLength(9)` (titres des l. 68 et 243 : « cinq
    outils » → « neuf descripteurs », et la liste entre parenthèses, si l'on veut des titres justes) ;
  - `tests/integration/connectors-azure-devops-server.test.ts:162` et `tests/integration/connectors-openproject.test.ts:136`
    (D-JT-4) : `'Aucun mot de passe d’application enregistré dans le coffre du poste pour cette connexion.'` →
    `'Aucun jeton d’accès ni clé d’API enregistré dans le coffre du poste pour cette connexion.'`.
- **D-JT2-2 (zone CF : `descriptor.ts` `PAGINATION_KINDS`, `paging.ts`) — pagination de Trello.** Aucun genre du moteur
  n'exprime `limit` + `before=<identifiant de la plus ancienne carte lue>` [H]. Les trois descripteurs Trello lisent **une
  seule réponse** (`link-header` déclaré faute de mieux : sans en-tête `Link`, fin après la première page). Si Trello
  plafonne la réponse (1 000 ? [H]), la lecture serait **incomplète sans être signalée**. Ce qu'il faudrait : un genre
  « identifiant de la dernière ligne » (`before` / `since`), ou au moins un refus quand la réponse compte exactement
  `pageSize` enregistrements sans page suivante. Limite écrite au guide (« Tableau très fourni ») et dans `trello-cards.ts`.
  **Relance 1 (2026-11-19)** : le refus au plafond est fait (drapeau `fullPageIsNotEnd`, passage borné accordé ; journal,
  « Relance 1 », point 1). Reste demandé : un genre de pagination `before` / `since` pour lire au-delà du plafond.
- **D-JT2-3 (zone CF : `src/renderer/features/connectors/sources/RestSourceForm.tsx`) — valeurs d'une version antérieure.**
  Quand le descripteur change de version, le formulaire garde les **filtres rangés que le descripteur ne déclare plus**
  (`set` recopie `current.filters`) : une connexion Jira de version 1 qui portait le filtre `jql` ne peut pas être réglée
  de nouveau par « Modifier » (refus « Filtre « jql » inconnu de ce connecteur » ; essai `conn-jt-jira.test.ts`,
  « connexion réglée en version 1 », qui rejoue ce qu'envoie le formulaire). Ce qu'il faudrait : n'envoyer que les
  paramètres et filtres déclarés par le descripteur choisi. Limite écrite au guide. Portée réelle faible : Jira n'a été
  intégré que le 2026-11-18, sur serveur simulé. **Relance 1 (2026-11-19)** : fait dans le passage borné accordé (journal,
  « Relance 1 », point 2) ; demande close côté chantier.
- **D-JT2-4 (zone CF : `ConnectionForm.tsx`, hors de mon passage) — adresse suggérée.** `baseUrl.suggested` du descripteur
  n'est pas repris par le formulaire (seul `hint` est montré) : la personne saisit `https://api.trello.com` à la main. Un
  préremplissage éviterait une faute de frappe (sans gravité pour le secret, lié à l'adresse saisie).
- **D-JT2-5 (orchestrateur, à l'intégration)** : tableau d'en-tête du guide ch. 12 (l. 13) : la ligne « Connexion
  directe : Trello — Non réalisée » devient « Connexion directe en lecture seule : Trello — **Simulé seulement** : testé sur
  serveur simulé, aucun compte réel essayé (e2e `conn-jt2-trello.spec.ts`, section « Jira et Trello ») » ; ligne Jira
  inchangée. `docs/STATUS.md` (UC-39), registre (`UC39.connecteur-trello` → simulé ; `UC39.jira-projet`), `docs/formats/MATRICE.md`
  s'il lit le catalogue. Phrase d'une autre section du guide devenue inexacte depuis D-JT-4 : l. 180 (Azure DevOps Server),
  « Les messages « mot de passe d'application » désignent ici votre jeton » (le message dit désormais « jeton d'accès ni clé
  d'API » pour toute source REST) ; à voir aussi pour Redmine, GitLab et OpenProject si leurs sections le disent.
- **D-JT2-6 (journal des contrats, § 8 — texte à verser)** :
  `| 2026-11-18 | src/core/contracts/api/connectors.ts (WEBDAV_AUTHS += key-token, en fin de liste ; connectors.setSecret : champ facultatif apiKey, 4 à 4 000 caractères) (chantier CONN-JT2, passage borné accordé par D-256, CH-126) | Genre d'authentification « clé et jeton » d'une source REST (Trello) : la clé d'API (apiKey) et le jeton (secret) sont rangés ensemble dans une seule entrée du coffre et envoyés dans l'en-tête Authorization, jamais dans l'adresse ; apiKey exigé pour une connexion key-token, refusé pour les autres ; aucune méthode nouvelle, aucun champ du résumé | Additif |`
  Et, pour `src/core/connectors/descriptor.ts` (texte mis à jour à la relance 1) :
  `| 2026-11-19 | src/core/connectors/descriptor.ts (auth += key-token, jamais avec tokenHeader ; « {clé} » d'un paramètre déclaré admis dans une valeur de resource.query, D-JT-5 ; pagination.fullPageIsNotEnd, booléen facultatif) (chantier CONN-JT2, passages bornés accordés par D-256 et par la relance 1) | Descripteur d'une source REST : genre « clé et jeton » ; paramètre substitué dans la requête ; drapeau « une page pleine sans page suivante n'est pas une fin sûre » — avec lui, une réponse qui atteint pageSize sans page suivante est refusée par nextPage (src/core/connectors/paging.ts) avec « La source a rendu le plafond de N enregistrements sans annoncer de page suivante : la lecture est peut-être incomplète » ; absent ou faux : comportement inchangé ; posé sur les trois descripteurs Trello seulement | Additif |`

## Points ouverts pour l'orchestrateur (choix faits par la session, réversibles)

- **PO-1 — deux descripteurs Jira au lieu d'un filtre facultatif.** Le résultat attendu dit « la requête JQL reste un filtre
  facultatif » ; le choix d'attente de Q-JT2-1 dit qu'elle **s'ajoute** au projet. Le moteur ne sait pas les deux à la fois :
  un filtre **remplace** un paramètre de requête entier (`resourceUrl`), et D-JT-5 ne substitue que des **paramètres**
  (obligatoires). J'ai gardé le passage borné tel qu'accordé et fourni **deux descripteurs** : `jira-cloud-issues` v2
  (projet seul) et `jira-cloud-issues-jql` v1 (projet + requête ajoutée, tous deux obligatoires), portés par les entrées
  `jira` et `jira-jql` de `catalog/jira.ts`. La requête reste facultative pour la personne (elle choisit le connecteur), pas
  au sens d'un « filtre » du descripteur. Autre voie (non prise, hors passage) : un fragment facultatif dans une valeur de
  `query` (zone CF), qui ramènerait à un seul descripteur.
- **PO-2 — D-JT-3 et l'authentification « aucune ».** La règle refuse toute authentification **qui porte un secret** et que
  le descripteur n'offre pas (Bearer sur Jira, Basic sur Trello, `key-token` ailleurs). **« Aucune » reste admise** : appliquée
  à la lettre, la règle faisait tomber 7 essais de `tests/integration/connectors-valeurs-recues.test.ts` (CF-Ta, états du
  coffre), dont le scénario repose sur une source REST sans authentification (sortie gardée au journal). Aucun secret ne
  part avec « aucune » ; le formulaire ne l'offre pas pour un outil. Variante stricte : retirer `net!.auth !== 'none' &&`
  dans `usable.ts` (règle 6) et adapter ces 7 essais.
- **PO-3 — trois entrées Trello au catalogue** (`trello`, `trello-lists`, `trello-boards`), une par descripteur
  (`catalog.ts` : une entrée porte un descripteur), dans `catalog/trello.ts`. La mission demande « tableaux, listes, cartes ».
- **PO-4 — ajout hors des lignes citées dans `descriptor.ts`** : une constante de module `QUERY_PARAM` (l. 82-83), employée
  par les deux endroits du passage (b). Rien d'autre.

## Questions au propriétaire

- **Q-JT2-1** : quand une requête JQL est saisie en plus du projet, doit-elle **remplacer** la requête du projet (comme le
  filtre d'aujourd'hui : la JQL saisie peut alors viser un autre projet) ou **s'ajouter** au projet (`project = X AND …`,
  la lecture reste dans le projet choisi) ? **En attendant la réponse (choix prudent de l'orchestrateur, D-256, d'après
  « Exiger un projet »)** : la requête saisie **s'ajoute** au projet (`project = "{projet}" AND (…) ORDER BY created ASC`) ;
  une requête saisie qui contient `ORDER BY` ou des parenthèses non équilibrées est refusée avec un message lisible (essai à
  l'appui) ; le guide le dit. **État (session CONN-JT2)** : choix d'attente réalisé par le descripteur
  `jira-cloud-issues-jql` (voir PO-1). Si la réponse est « remplacer », il suffit de retirer ce descripteur et son entrée, ou
  d'en changer la requête. **Close le 2026-11-19 (relance 1)** : réponse du propriétaire, mot pour mot (2026-11-18, D-256) :
  « Reste dans le projet » — la requête saisie s'ajoute au projet ; la livraison y est conforme, rien à changer.
- **Q-JT2-2 (essai réel Trello, compte gratuit)** : créer un Power-Up dans l'espace de travail, relever sa clé d'API, créer un
  jeton en lecture ; connexion « Trello : tableaux du compte » puis « Trello : cartes d'un tableau ». À relever, pour lever
  les [H] : l'en-tête `Authorization: OAuth oauth_consumer_key="…", oauth_token="…"` est-il accepté (200) ? l'identifiant
  court de l'adresse du tableau est-il admis dans le chemin ? le paramètre `fields` est-il honoré ? les cartes archivées
  sont-elles absentes ? forme de `due` (temps universel) ? nombre de cartes rendues pour un tableau fourni (plafond) ?
- **Q-JT2-3** : la liste d'une carte n'est lue que par son identifiant (le moteur ne joint pas deux ressources). Cela
  suffit-il (correspondance identifiant → état), ou le nom de la liste est-il attendu sur chaque carte (travail de moteur,
  zone CF) ?

## Journal

- 2026-11-18 — fiche écrite au moment A (D-256).
- 2026-11-18 — CONN-JT2, session (UC-39). **Contrôle** : `node scripts/controle/check-overlaps.mjs --statique --chantier CONN-JT2`
  avant le premier changement et à la fin : « aucun chevauchement trouvé » (0 bloquant ; 3 informations « fichier partagé »
  avec CONN-JT, clos). Dépendances installées par `npm ci` (conteneur neuf). **Accès web** : `curl` vers
  developer.atlassian.com refusé (« CONNECT tunnel failed, response 403 ») : **documentation d'Atlassian non ouverte** ; tous
  les points de forme de l'API Trello et de la JQL sont marqués [H] dans les descripteurs, le serveur simulé et le guide.
  - **Résultats, par rapport aux résultats attendus** (à vérifier par l'orchestrateur sur le produit assemblé) :
    - Trello : « conçu » → « testé sur serveur simulé » (jamais « vérifié ») ; trois descripteurs fournis (cartes, listes,
      tableaux) ; genre « clé et jeton » de bout en bout : création, **une** entrée au coffre qui porte les deux parties, test
      de connexion, aperçu exact, accord, lecture, relance sans doublon.
    - Jira : descripteur `jira-cloud-issues` **version 2**, paramètre « Projet Jira » exigé ; connexion sans projet refusée à
      la création et à l'usage, **avant toute requête** ; requête JQL ajoutée au projet par un second descripteur (PO-1,
      **écart** avec « filtre facultatif » : à trancher).
    - D-JT-1, D-JT-3, D-JT-4, D-JT-5 traitées dans les passages bornés ; essai « Bearer » de `conn-jt-jira.test.ts` inversé
      (refus avant toute requête, journal du site vide, rien de créé). D-JT-3 avec une **réserve** : « aucune » reste admise (PO-2).
    - e2e Trello nouveau, e2e Jira adapté (projet) ; guide ch. 12, section « Jira et Trello », réécrite.
  - **Repris de l'existant (CH-12), sans changement** : moteur REST (`sourceValuesProblem` refuse seul la connexion Jira sans
    projet ; `paging.ts` ; `sources/rest.ts` : le secret y passe tel quel), `bindSecret` / `readBoundSecret` / `rawSecret`,
    `scrubSecrets`, forme des descripteurs, du serveur simulé et des essais de Jira, `connectors-usage-guard-commun.ts`
    (`useGuardEnvironment`, `storeForm`), `sourceCreateRequest`, `tests/e2e/app.ts`.
  - **Fichiers attribués modifiés ou créés** : `src/core/connectors/key-token.ts` (nouveau) ;
    `src/core/connectors/descriptors/trello-cards.ts`, `trello-lists.ts`, `trello-boards.ts` (nouveaux) ;
    `src/core/connectors/descriptors/jira.ts` ; `src/core/connectors/catalog/trello.ts`, `catalog/jira.ts` ;
    `tests/unit/conn-jt2-cle-jeton.test.ts`, `tests/integration/conn-jt2-trello.test.ts`, `tests/e2e/conn-jt2-trello.spec.ts`,
    `tests/fixtures/conn-jt2/trello-server.ts` (nouveaux) ; `tests/integration/conn-jt-jira.test.ts`,
    `tests/e2e/conn-jt-jira.spec.ts`, `tests/fixtures/conn-jt/jira-server.ts` (clause `status = "…"` et forme
    `project = "X" AND (…)` comprises par le site simulé) ; **`tests/unit/conn-jt-trello-faisabilite.test.ts` retiré** : son
    essai rouge est devenu l'essai ordinaire « key-token accepté » de `conn-jt2-cle-jeton.test.ts`, ses refus 2 et 4 y sont
    gardés ; ses refus 1 et 3 n'ont plus d'objet ; cette fiche.
  - **Fichiers partagés (mes ajouts, annoncés)** : `src/core/connectors/descriptors/index.ts` — l. 7 (liste : quatre
    descripteurs ajoutés en fin : `JIRA_JQL_DESCRIPTOR`, `TRELLO_CARDS_DESCRIPTOR`, `TRELLO_LISTS_DESCRIPTOR`,
    `TRELLO_BOARDS_DESCRIPTOR`) et l. 15-18 (quatre lignes d'import, dont une pour le second descripteur Jira, non prévue par
    la fiche) ; `docs/guide/12-connecteurs-assistants.md` — section « Jira et Trello » seulement (l. 183-282 après
    réécriture), rien d'autre du chapitre. Non touchés : `src/core/access/catalog.ts`, `sync/recovery-fields.ts` (aucune
    méthode nouvelle), `catalog.ts`, `sources/rest.ts`, `index.tsx`, `ConnectorsPage.tsx`, `.github/`, `docs/DECISIONS.md`,
    `docs/STATUS.md`, registre, `docs/formats/MATRICE.md`.
  - **Passages bornés (lignes après changement)** : `src/core/contracts/api/connectors.ts` l. 132-137 (commentaire et
    `'key-token'` en fin de `WEBDAV_AUTHS`), l. 301-302 (`apiKey` facultatif, 4 à 4 000) ; `src/core/connectors/descriptor.ts`
    l. 100 (énumération `auth`), l. 157-158 (`tokenHeader` refusé avec `key-token`), l. 164-169 (paramètre déclaré dans la
    requête), l. 234 et 244-247 (commentaire et substitution dans `resourceUrl`), **plus** l. 82-84, constante `QUERY_PARAM`
    (PO-4) ; `src/backend/modules/connectors/remote.ts` l. 22 (import), l. 53-54 (message D-JT-4), l. 67-69 (branche
    `key-token`) ; l. 46 inchangée ; `src/backend/modules/connectors/usable.ts` l. 23-25 (en-tête), l. 68-70 (noms des
    authentifications), l. 111-116 (`key-token` hors REST), l. 131-137 (D-JT-3) ; `src/backend/modules/connectors/service.ts`
    l. 103 (import), l. 567-568 (`scrub`), l. 590 et 597-607 (`setSecret`) ; `ConnectionAccess.tsx` l. 24-26, 59, 73-78, 84,
    87-91 ; `ConnectionForm.tsx` l. 102 et 106.
  - **Forme du secret double (proposition de la fiche, confirmée par les essais)** : une valeur
    `{ form: 'project-os/key-token', v: 1, apiKey, token }` rangée par `bindSecret` sous `connectors/<id>` ; `headers()` seul
    la décode. Constat à l'essai rouge : `scrubSecrets` appliqué à la valeur rangée entière masquait bien chaque partie (règle
    des fragments), mais masquait **aussi à tort** tout mot repris de sa forme ; `secretsToMask` rend donc les deux parties
    seules. Parties refusées (à l'enregistrement et avant l'envoi) : moins de 4 caractères, espace, retour à la ligne,
    guillemet, barre oblique inverse, caractère hors ASCII ; aucun motif ne cite une partie.
  - **Essais rouges d'abord** (sorties gardées dans le dossier de travail de la session, non versées) : 1) avant tout code :
    « Test Files 2 failed (2) ; no tests » (imports absents) ; 2) fichiers purs écrits (aide, descripteurs, catalogue),
    passages bornés non appliqués : **31 essais rouges** sur 42 (dont « Paramètres invalides » pour `key-token`, D-JT-3 et
    D-JT-5 absents) ; puis verts. Une attente d'essai était fausse et a été corrigée d'après le rouge (masquage de la valeur
    rangée, ci-dessus).
  - **Mutations tuées : 16 sur 16** (une à la fois, les trois fichiers d'essais relancés, fichier remis par `git checkout`,
    arbre propre à la fin) : en-tête avec la clé à la place du jeton (9 essais tombent) ; parties non envoyables acceptées
    (2) ; `scrub` sur la valeur rangée seule (1) ; `apiKey` accepté hors `key-token` (1) ; D-JT-3 retiré (4) ; `key-token`
    admis hors REST (2) ; double encodage dans la requête (6) ; paramètre non déclaré admis (1) ; branche `key-token` de
    l'échange retirée (10) ; `ORDER BY` admis dans la requête saisie (2) ; clé de projet libre (2) ; cartes archivées lues
    (2) ; clé en clair dans la requête du descripteur (8) ; plancher de 4 caractères retiré du contrat (1) ; secret simple
    envoyé tel quel en `key-token` (1) ; clé manquante acceptée (1).
  - **Sécurité, essais exigés par la fiche** (tous dans `conn-jt2-trello.test.ts`, verts) : aucune adresse du journal du
    site ne contient la clé, le jeton, ni `key=`, `token=`, `oauth_…=` ; en-tête exact ; les deux secrets dans aucun autre
    en-tête ; 401 (clé fausse, puis jeton faux) : ni l'un ni l'autre, ni leurs 12 premiers ou derniers caractères, dans le
    résultat du test de connexion, le refus de l'analyse, les résumés, les synchronisations, l'historique du projet ; aucun
    fichier de l'espace ni des réglages de l'essai ne les contient (avec un témoin positif) ; secret absent : aucune requête ;
    une seule partie : refus lisible, rien au coffre ; moins de 4 caractères ou non envoyable : refus ; redirection 302
    jamais suivie ; adresse de page suivante hostile qui reprend la clé ou le jeton : refusée, parties masquées ; changement
    d'adresse : secret jamais envoyé à la nouvelle ; effacement et retrait : coffre vide.
  - **Commandes exécutées et résultats (recopiés des sorties)** :
    - `npx vitest run tests/unit/conn-jt2-cle-jeton.test.ts tests/integration/conn-jt2-trello.test.ts tests/integration/conn-jt-jira.test.ts`
      → « Test Files 3 passed (3) ; Tests 58 passed (58) » ; échoués 0, ignorés 0.
    - `npm run typecheck` → code 0 ; `npm run lint:boundaries` → « Frontières d'architecture : conformes. »
    - `node scripts/build.mjs` → code 0 ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` (`--trace off`) :
      `conn-jt2-trello.spec.ts`, `conn-jt-jira.spec.ts`, `connectors-sources.spec.ts`, `connectors-webdav.spec.ts` → « 5
      passed » ; `w3-6-connecteurs-reseau.spec.ts`, `connectors.spec.ts`, `connectors-equipe-bandeau.spec.ts` → « 6 passed ».
      Le produit n'a pas changé après cette construction (seuls des essais, le guide et la fiche).
    - Suite complète, un seul vitest (`npx vitest run`) → « Test Files 10 failed | 1589 passed | 5 skipped (1604) ; Tests
      **24 failed** | 17848 passed | 1 expected fail | 202 skipped (18075) ». Les 24 échecs :
      - **5 prévus, dus à ce chantier** (D-JT2-1) : `connectors-verification.test.ts` (1), `connectors-source-form.test.ts`
        (2), `connectors-azure-devops-server.test.ts` (1), `connectors-openproject.test.ts` (1). Avec les changements de
        D-JT2-1 appliqués en local puis retirés (`git checkout`) : ces quatre fichiers passent (105 essais verts, 1 ignoré).
      - **19 sans lien avec ce chantier** (composants ONE et ODB non préparés dans ce conteneur : « ENOENT …
        build/one/win32-x64/manifest.json ») : `one-wasm-component` (10), `one-wasm-parity` (2), `documents-one` (4),
        `formats-pieces` intégration (1) et unité (1), `formats-matrix` (1, qui cite `documents-one` et `imports-odb`).
        Vérifié sur le point de départ `558fa07` (arbre de travail à part) pour les cinq premiers fichiers : « 18 failed | 63
        passed » ; `formats-matrix` **non relancé** sur le point de départ (sa sortie ne cite que ONE et ODB).
    - Constat intermédiaire (PO-2) : D-JT-3 appliqué à la lettre → 12 échecs dans la suite voisine, dont 7 de
      `connectors-valeurs-recues.test.ts` (« L'authentification « Aucune » n'est pas offerte par ce connecteur ») ; « aucune »
      admise → ces 7 repassent.
  - **Limites** : aucun compte Trello ni Jira réel essayé ; simulateurs écrits d'après des hypothèses [H] (en-tête OAuth,
    chemins, `fields`, identifiant court dans le chemin, archives absentes, forme d'une clé de projet, citation en JQL) ;
    Trello sans pagination : lecture **incomplète non signalée** si Trello plafonne une réponse (D-JT2-2) ; liste d'une carte
    par identifiant seulement (Q-JT2-3) ; dates en temps universel (décalage possible d'un jour) ; requête JQL ajoutée :
    trois niveaux de parenthèses, guillemets doubles seulement, ni apostrophe ni barre oblique inverse ; connexion Jira de
    version 1 qui portait un filtre : non réglable par l'écran (D-JT2-3) ; adresse de l'API Trello à saisir à la main
    (D-JT2-4) ; écran : libellés « Clé d'API Trello » et « Jeton Trello » fixes pour tout connecteur `key-token` (fiche) ;
    les écrans ne sont couverts que par les e2e (aucun essai `unit-web` attribué) ; `apiKey` absent du coffre n'est pas un
    état distinct à l'écran (« Aucun secret enregistré » pour les deux).
  - **Décisions ouvertes** : Q-JT2-1 (remplacer ou ajouter), Q-JT2-2 (essai réel), Q-JT2-3 (nom de la liste) ; PO-1 à PO-4 ;
    demandes D-JT2-1 à D-JT2-6. Aucune décision métier prise ; aucun secret réel manipulé (valeurs fictives des fichiers
    d'essai seulement).

### Relance 1

- 2026-11-19 — CONN-JT2, relance 1 (UC-39), sur `claude/conn-jt2` (point de départ `9186d33`). **Contrôle** :
  `node scripts/controle/check-overlaps.mjs --statique --chantier CONN-JT2` au début et à la fin : voir « Commandes ».
  Dépendances réinstallées par `npm ci` (conteneur neuf). Reçu : Q-JT2-1 répondue (« Reste dans le projet ») et **close**
  ci-dessus ; PO-1 à PO-4 acceptés par l'orchestrateur ; les cinq essais de D-JT2-1 alignés par lui dans l'arbre
  d'intégration, **non touchés ici** (ils restent donc rouges sur cette branche : voir « Commandes »).
  - **Écarts de chemin par rapport au texte de la relance (à valider par l'orchestrateur)** : le passage accordé cite
    `src/backend/modules/connectors/paging.ts` et `src/renderer/features/connectors/RestSourceForm.tsx` ; ces fichiers
    n'existent pas. Les seuls fichiers de ce nom sont `src/core/connectors/paging.ts` et
    `src/renderer/features/connectors/sources/RestSourceForm.tsx` (celui que cite D-JT2-3) : ce sont eux qui ont été
    modifiés, dans la borne décrite. Fichiers nouveaux : `src/core/connectors/auth-labels.ts` (nommé par la relance),
    `tests/unit/conn-jt2-relance1.test.ts` (attribué), `tests/unit-web/conn-jt2-ecrans.test.ts` (dossier `unit-web` non
    listé aux fichiers attribués ; essai demandé par la relance, point 4).
  - **Point 1 — lecture Trello tronquée (D-JT2-2) : fait.** Drapeau facultatif `pagination.fullPageIsNotEnd` (booléen) :
    `src/core/connectors/descriptor.ts:139-144` ; contrôle dans `nextPage`, `src/core/connectors/paging.ts:116-123` (et
    l'en-tête, l. 10-12 ; import l. 14) : avec le drapeau, une réponse qui compte **au moins** `pageSize` enregistrements
    (lignes gardées **et** écartées par `skipIf`) sans page suivante rend le motif « La source a rendu le plafond de 1 000
    enregistrements sans annoncer de page suivante : la lecture est peut-être incomplète. Lecture arrêtée, rien n'est conclu
    ni écrit. » ; `rest.ts` (inchangé) en fait un refus : rien n'est écrit. Le message dit « la source » et
    « enregistrements » (et non « Trello », « cartes ») parce que `paging.ts` est commun à tous les descripteurs. Drapeau
    posé sur `trello-cards.ts:54`, `trello-lists.ts:25`, `trello-boards.ts:25` (commentaire `trello-cards.ts:19-24`). Sans
    le drapeau : rien ne change (`tests/unit/connectors-paging.test.ts` et les suites GitLab, Redmine, OpenProject, Azure
    DevOps Server vertes). Essais : `tests/unit/conn-jt2-relance1.test.ts` (au plafond, au-dessus, juste en dessous, page
    vide, page suivante annoncée, sans drapeau, trois descripteurs et eux seuls) ; `tests/integration/conn-jt2-trello.test.ts:337`
    (1 000 cartes : refus, rien d'écrit, une seule requête ; 999 ouvertes + 1 archivée rendue : refus ; 999 : lecture
    complète ; 1 000 listes : refus). **Limite** : le plafond réel de Trello reste une hypothèse [H] ; s'il est inférieur à
    1 000, la troncature n'est pas détectée (écrit au guide ; à relever à l'essai réel, Q-JT2-2). Un tableau de 1 000 cartes
    ou plus n'est pas lisible : il faudrait un genre de pagination `before` (D-JT2-2, reste demandé).
  - **Point 2 — connexion Jira réglée en version 1 avec filtre `jql` (D-JT2-3) : fait.**
    `src/renderer/features/connectors/sources/RestSourceForm.tsx:56-66` (`declaredValues` : valeurs réduites aux paramètres
    et filtres **déclarés** par le descripteur courant, à sa version), l. 68-83 (la vue part de cette valeur réduite ; à
    l'ouverture, une valeur d'une autre version ou qui porte une clé non déclarée est rendue une fois, réduite, à la
    version courante ; `set` n'ajoute plus rien d'autre). Le champ « Projet Jira » est offert, obligatoire et vide : la
    personne qui lit « Le connecteur a changé » ouvre Modifier, saisit le projet, enregistre. Le **texte** du message
    (`descriptor.ts:272`, « vérifiez les correspondances ») n'a pas été changé : hors du passage accordé ; le guide dit la
    marche à suivre. Essais : `tests/unit-web/conn-jt2-ecrans.test.ts` (six essais sur la vue, dont la saisie du projet par
    le gestionnaire du champ) ; `tests/integration/conn-jt-jira.test.ts:241` (ce qu'envoie désormais le formulaire est
    accepté et lit le seul projet donné ; un appel direct qui garde l'ancien filtre reste refusé). **Limites** : pas d'e2e
    de ce parcours (il faudrait ranger une connexion de version 1 dans l'espace depuis l'écran) : prouvé sur la vue et sur
    le service, **pas sur le produit assemblé** ; l'ancienne requête JQL n'est pas reprise (dit au guide) ; ouvrir
    « Modifier » sur une telle connexion marque le formulaire comme modifié (comme le fait déjà la valeur initiale).
  - **Point 3 — libellés d'authentification en double : fait.** Liste unique `AUTH_LABELS` dans
    `src/core/connectors/auth-labels.ts` (nouveau) ; `usable.ts:31` (import), `:69-70` (`authName` la lit ; `AUTH_NAMES`
    retiré), `:114` ; `ConnectionForm.tsx:36` (import ; la constante locale de la l. 102 est retirée), `:386`.
    **Conséquence visible** : dans le refus « ne vaut que pour une source REST », le libellé passe de « clé d'API et
    jeton » à « Clé d'API et jeton » (casse du formulaire) ; essais du chantier mis à jour
    (`conn-jt2-cle-jeton.test.ts:338-339`, `conn-jt2-trello.test.ts`, message exact). La phrase de `ConnectionAccess.tsx`
    (« authentification : clé d'API et jeton », en cours de phrase) n'est pas une liste de libellés : inchangée.
  - **Point 4 — mineurs.**
    - `jira.ts:48` (`JQL_ADDED`) : **« border by » admis** (limite de mot avant `ORDER` et après `BY`) ; `ORDER BY` toujours
      refusé (toute casse, blancs multiples, **même entre guillemets**) ; équilibre des parenthèses inchangé ; longueur du
      motif : **181** caractères (plafond 200). **Apostrophe entre guillemets doubles** : `summary ~ "l'intranet"` était
      **déjà admis** par le motif livré (l'essai ajouté est vert sans changement de code ; constat contraire à la relecture) ;
      l'essai reste, la règle est dite. Règle exacte écrite au guide (ch. 12, « Requête JQL facultative ») et à l'en-tête de
      `jira.ts:24-27`.
    - `service.ts:799-801` et `:826-827` : `hasSecret` n'est vrai pour une connexion `key-token` que si la valeur liée a la
      forme attendue ; sinon `secretToReEnter` (« Secret à ressaisir » à l'écran). Constat : le compte lié contient
      l'authentification (`key-token:`), donc un secret simple gardé d'une autre authentification était déjà « à
      ressaisir » ; le cas corrigé est celui d'une valeur de coffre liée au bon compte mais d'une autre forme. Essai :
      `conn-jt2-trello.test.ts:307` (rouge puis vert ; aucune requête ; ressaisie : lecture). **Non traité (hors demande)** :
      le cas inverse (valeur « clé et jeton » pour une connexion d'une autre authentification) ; il est déjà « à
      ressaisir » par le compte lié.
    - `conn-jt2-trello.test.ts:210-226` : messages **exacts**. Constat du rouge : pour moins de 4 caractères, c'est le
      **contrat** qui refuse avant le service : message « Paramètres invalides. », le motif lisible est dans le détail
      (`apiKey` : « La clé d'API fait moins de 4 caractères… », `secret` : « Le secret fait moins de 4 caractères… ») ;
      l'essai vérifie code, message et détail. Le motif du service (`keyTokenPartsProblem`) pour ce cas n'est donc joint
      que par un appel interne (essai unitaire existant). Valeur non envoyable : message exact du service vérifié.
      **À voir par l'orchestrateur** : l'écran montre-t-il le détail d'un « Paramètres invalides. » ? Non vérifié ici.
    - `tests/unit-web/conn-jt2-ecrans.test.ts` : `ConnectionAccess` en « clé et jeton » — deux champs `type="password"`,
      `autoComplete="off"`, vides, libellés « Clé d'API Trello » puis « Jeton Trello » reliés à leur champ, libellé
      d'authentification, « Secret à ressaisir », un seul champ pour toute autre authentification. Verts d'emblée (écran
      inchangé à cette relance : couverture ajoutée, pas une correction).
  - **Point 5 — guide ch. 12 (D-JT2-5) : fait.** `docs/guide/12-connecteurs-assistants.md:181-183` (Azure DevOps Server) :
    la phrase « Les messages « mot de passe d'application » désignent ici votre jeton » contredisait le message de D-JT-4 ;
    elle dit maintenant que le **choix d'authentification** porte ce nom et que la fiche d'accès et les messages disent
    « jeton d'accès ou clé d'API ». C'est une ligne **hors** de la section « Jira et Trello » (fichier partagé), modifiée
    sur demande expresse de la relance. Les l. 141, 168 et 198 citent le libellé du choix d'authentification, toujours
    exact : inchangées. Dans la section « Jira et Trello » : règle JQL (l. 207-218), connexion d'avant cette version
    (l. 229-234), « Secret à ressaisir » (l. 270-271), « Tableau très fourni » (l. 281-286). Le tableau d'en-tête (l. 13)
    reste à l'orchestrateur.
  - **Non fait (à l'orchestrateur)** : § 8 de `CONTRACTS.md` (texte de D-JT2-6 mis à jour ci-dessus, avec `descriptor.ts`
    et le drapeau), registre, `docs/STATUS.md`, `docs/DECISIONS.md`. `.github/` non touché ; aucune exécution GitHub
    Actions.
  - **Essais rouges d'abord** (sorties gardées dans le dossier de travail de la session, non versées) : unité, avant le
    code : « Tests 4 failed | 8 passed (12) » (plafond, drapeau des descripteurs, liste unique, « border by ») ; écrans :
    « Tests 3 failed | 5 passed (8) » (les trois essais de D-JT2-3) ; intégration, le contrôle de `paging.ts` retiré :
    « Tests 4 failed | 32 passed (36) », dont deux attentes fausses de ma part corrigées d'après le rouge (compte lié
    `key-token:` ; colonne « Titre » des listes) et le constat « Paramètres invalides. » ; puis `hasSecret` seul :
    « Tests 1 failed | 19 passed (20) ». Ensuite verts.
  - **Mutations : 12 tuées sur 12** (une à la fois, six fichiers d'essais relancés, fichier remis aussitôt) : plafond strict
    (`>` au lieu de `>=`) ; drapeau ignoré (refus pour tous) ; drapeau retiré des cartes ; des listes ; valeurs non
    réduites aux clés déclarées ; valeur périmée non rendue à l'ouverture ; version non comparée (**survivait** : essai
    ajouté, puis tuée) ; `hasSecret` sans contrôle de forme ; limite de mot retirée du motif ; `ORDER BY` admis ; libellé
    d'une autre casse ; libellé écrit en dur dans la règle d'usage.
  - **Commandes exécutées et résultats (recopiés des sorties)** :
    - `node scripts/controle/check-overlaps.mjs --statique --chantier CONN-JT2`, au début et à la fin : « Verdict : aucun
      chevauchement trouvé » (0 bloquant nouveau, 0 connu, 0 à examiner ; 3 informations « fichier partagé » avec CONN-JT,
      clos).
    - `npx vitest run tests/unit/conn-jt2-relance1.test.ts tests/unit/conn-jt2-cle-jeton.test.ts tests/unit-web/conn-jt2-ecrans.test.ts tests/integration/conn-jt2-trello.test.ts tests/integration/conn-jt-jira.test.ts`
      → « Test Files 5 passed (5) ; Tests 83 passed (83) ».
    - `npm run typecheck` → code 0 ; `npm run lint:boundaries` → « Frontières d'architecture : conformes. »
    - Suite voisine (`tests/unit/conn-jt2`, `tests/unit-web/conn-jt2`, `tests/integration/conn-jt`, `tests/unit/connectors`,
      `tests/unit-web/connectors`, `tests/unit-web/mineurs-passe-v11.test.ts`, `tests/unit-web/connexion`,
      `tests/integration/connectors`), avant l'ajout du dernier essai → « Test Files 4 failed | 49 passed (53) ; Tests 5
      failed | 774 passed (779) » : les 5 échecs sont ceux de D-JT2-1 (`connectors-verification` 1, `connectors-source-form`
      2, `connectors-azure-devops-server` 1, `connectors-openproject` 1), non touchés (alignés par l'orchestrateur dans
      l'arbre d'intégration).
    - `node scripts/build.mjs` → code 0 ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/conn-jt2-trello.spec.ts tests/e2e/conn-jt-jira.spec.ts tests/e2e/connectors-sources.spec.ts tests/e2e/connectors-webdav.spec.ts --trace off`
      → « 5 passed (52.2s) ». Après cette construction, seuls un essai `unit-web`, le guide et cette fiche ont changé.
    - Suite complète, un seul vitest (`npx vitest run`) → « Test Files 10 failed | 1591 passed | 5 skipped (1606) ; Tests
      **24 failed** | 17873 passed | 1 expected fail | 202 skipped (18100) ». Les 24 échecs, par fichier : les **5 de
      D-JT2-1** ci-dessus, et **19 sans lien avec ce chantier**, les mêmes fichiers qu'à la session précédente (composants
      ONE non préparés dans ce conteneur) : `one-wasm-component` (10), `one-wasm-parity` (2), `documents-one` (4),
      `formats-pieces` intégration (1) et unité (1), `formats-matrix` (1). Ces 19 n'ont **pas** été relancés sur le point
      de départ à cette relance (comparaison faite à la session précédente seulement).
  - **Limites** : aucun compte Trello ni Jira réel essayé ; plafond de Trello supposé (1 000) ; parcours « Modifier » d'une
    connexion Jira de version 1 non prouvé en e2e ; message « Le connecteur a changé » inchangé ; pour moins de 4 caractères,
    l'API répond « Paramètres invalides. » (motif dans le détail) ; les cinq essais de D-JT2-1 restent rouges sur cette
    branche jusqu'à l'intégration.
  - **Décisions ouvertes** : Q-JT2-2 (essai réel), Q-JT2-3 (nom de la liste) ; D-JT2-2 (genre de pagination `before`),
    D-JT2-4, D-JT2-5 (tableau d'en-tête du guide), D-JT2-6 (§ 8) ; validation par l'orchestrateur des deux écarts de chemin
    ci-dessus. Aucune décision métier prise ; aucun secret réel manipulé (valeurs fictives des fichiers d'essai seulement).
