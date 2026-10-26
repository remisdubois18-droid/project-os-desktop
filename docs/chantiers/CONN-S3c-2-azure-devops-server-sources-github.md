# CONN-S3c-2 — Connexion directe en lecture seule à Azure DevOps Server : reprise avec les clients publics sur GitHub

- **Branche** : `claude/conn-s3c-2-azure-devops-server` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-39
- **État** : étape 0 bis conclue « réalisable avec le moteur actuel », descripteur construit, testé sur serveur simulé seulement (2026-10-26) ; lancé par ORCH (vague 31) ; **reprise de CONN-S3c** (clos le 2026-10-26 après l'étape 0, note fusionnée `21b5c3d8`)
- **Source** : décisions D-44 (connexion directe Azure DevOps Server) et D-45 (sites de documentation à autoriser par le propriétaire, **toujours refusés** par le proxy le 2026-10-26 au soir) ; note de faisabilité de `docs/chantiers/CONN-S3c-descripteur-azure-devops-server.md` ; `docs/chantiers/CONN-S2b-descripteur-redmine.md` (modèle)
- **Estimation** [H] : 4 à 7 $ si réalisable avec le moteur actuel ; 1 à 2 $ si l'étape 0 bis conclut le contraire (arrêt, note de conception).

## Pourquoi cette reprise sans attendre les sites de documentation

L'étape 0 de CONN-S3c s'était arrêtée faute de **chemin d'URL** et de **noms de champs** : elle n'avait lu que `microsoft/azure-devops-node-api`, dont le client résout les chemins par découverte sur le serveur. ORCH a constaté depuis, sur `raw.githubusercontent.com` (hôte joignable), d'autres sources publiques de Microsoft qui portent ces informations **en clair** :

- `microsoft/azure-devops-rust-api` (branche `main`, client **généré** depuis les spécifications officielles) : `azure_devops_rust_api/src/wit/mod.rs` contient les gabarits d'URL littéraux, par exemple `"{}/{}/{}/_apis/wit/reporting/workitemrevisions"` (l. 6362 : adresse, organisation, projet), `…/_apis/wit/workitems`, `…/_apis/wit/wiql`, les paramètres de requête (`continuationToken`, `includeLatestOnly`, `$maxPageSize`, `fields`, `types`…) et une version d'API par défaut ; `wit/models.rs` porte les types de réponse.
- `microsoft/azure-devops-mcp` (branche `main`) : `src/tools/work-items.ts` cite les noms de champs de référence (`System.Title`, `System.State`, `System.AssignedTo`, `System.WorkItemType`, `System.Tags`, `System.Id`, `System.Parent`…).
- `microsoft/azure-devops-python-api` (branche `dev`, dossiers par version d'API `v5_0`, `v5_1`, `v6_0`, `v7_0`, `v7_1`…) et `microsoft/azure-devops-go-api` (branche `dev`) : mêmes routes par version d'API.

Ces pistes sont à **relire par toi**, pas à croire : ORCH n'a lu que les extraits ci-dessus.

## Mission

Fournis, **si le moteur actuel le permet**, un **descripteur de source REST pour Azure DevOps Server** (sur site, Microsoft ; adresse de la collection saisie par le client), en lecture seule : éléments de travail (« work items »). **Étape 0 bis obligatoire (bornée à 1 $)** : à partir des sources ci-dessus **et de toute autre source lisible sur `raw.githubusercontent.com`**, établis (a) l'URL de liste et le format de réponse, (b) la pagination, (c) l'authentification, (d) les noms de champs, (e) la version d'API que la reprise enverra et ce qu'on peut **réellement** en dire pour un serveur sur site, et consigne dans la fiche ce que tu as réellement lu (dépôt, chemin, branche, date). Ce que tu n'as pas pu lire est marqué **[N]** et n'est pas supposé.

Pistes déjà établies par CONN-S3c (à confirmer) : il n'existe pas de liste d'éléments de travail en `GET` simple (la lecture par `ids` exige les identifiants ; la requête WIQL est un `POST`). Le flux de **rapport** `…/_apis/wit/reporting/workitemrevisions` en `GET` (avec `includeLatestOnly=true`, `fields=…`, `$maxPageSize`, pagination par `continuationToken` lu dans le corps) est **exprimable en `body-cursor`** (`cursorPointer` `/continuationToken`, `records.at` `/values`, `id` `/id`, colonnes `/fields/<nom>`). Authentification : jeton d'accès personnel (PAT) en **Basic** ; le moteur exige un identifiant non vide (`remote.ts`, l. 46) : la personne saisit un identifiant quelconque, à dire dans le guide. Points durs à trancher à la source : le **projet est dans le chemin** (`{adresse}/{projet}/_apis/…`) alors que le moteur déclare un chemin fixe et des paramètres de requête — vois s'il existe une forme sans projet (au niveau de la collection) lisible dans les sources ; sinon, c'est un résultat de l'étape 0 bis (l'adresse saisie par le client peut-elle inclure le projet ? à dire honnêtement), pas un défaut à contourner ; la forme de la dernière page (`isLastBatch`, jeton encore présent ?) ; le fait que ce flux ne restitue que les champs « rapportables » et demande des droits propres [N].

**Si l'étape 0 bis conclut « non réalisable sans étendre le moteur »** (POST nécessaire, deux requêtes dépendantes, chemin à paramètre) : ne construis rien, commit la note de conception (voie moteur : ce qu'il faudrait ajouter, coût, risques de sécurité), pousse, rends la main.

**Modèle à suivre** : `src/core/connectors/descriptors/redmine.ts` (CONN-S2b, intégré), `descriptors/gitlab.ts` et `openproject.ts` (CONN-S3a, S3b), leurs profils simulés dans `tests/helpers/simulated/rest-profiles/`, leurs essais `tests/integration/connectors-redmine.test.ts` etc. et la section Redmine du guide `docs/guide/12-connecteurs-assistants.md`. Le moteur est **fixé** : un descripteur déclare chemin, paramètres, requête, pagination (`link-header`, `next-page-header`, `offset-total`, `body-cursor`, `odata-next-link`), colonnes ; lecture seule, requêtes `GET` ; jeton du coffre par `Authorization: Bearer`, par un en-tête nommé (`tokenHeader`) ou `Basic <identifiant de la connexion>:<secret>` ; redirections jamais suivies. **Tu ne modifies ni `descriptor.ts`, ni `remote.ts`, ni `rest.ts`.**

**Honnêteté (D-40, D-44)** : aucun serveur réel n'est essayé ; la preuve est « **testé sur serveur simulé** » (profil simulé écrit d'après ce que tu as **lu** dans les clients publics, jamais d'après ton descripteur). Le statut affiché ne dit jamais « vérifié ». Les versions d'Azure DevOps Server (2019, 2020, 2022…) et leur version d'API sont **[N]** si elles ne sont pas lisibles ; ne devine pas une correspondance.

**Preuve exigée** : profil simulé et `tests/integration/connectors-azure-devops-server.test.ts` écrits d'abord et constatés **rouges** puis verts : création de la connexion, clé au coffre, test de connexion (un seul `GET`), analyse sur au moins 2 pages, application, relance sans doublon, **jeton absent de toute sortie, journal et message d'erreur**, refus 401 / 403 rendu clairement, aucune écriture (seulement des `GET`) ; essais existants qui épinglaient « aucun descripteur » pour cet outil adaptés (`connectors-verification.test.ts`, `connectors-contract.test.ts`, `connectors-source-form.test.ts`, catalogue) ; section de l'outil dans le guide `12-connecteurs-assistants.md` avec la mention « testé sur serveur simulé, jamais essayé sur une instance réelle » ; `typecheck`, `lint:boundaries`, `node docs/guide/verifier-guide.mjs`. L'écran étant générique et déjà prouvé en e2e par Redmine, **aucun e2e n'est exigé** sauf élément d'écran propre. Pas de suite complète.

**Hors mission** : OAuth, écriture, `descriptor.ts`, `remote.ts`, `sources/rest.ts`, `RestSourceForm.tsx`, `ConnectionForm.tsx`, le descripteur de tout autre outil, les profils d'import par fichier (CONN-S1a2), `usable.ts`, `recovery-fields.ts`, `src/core/access/catalog.ts`.

## Fichiers attribués (seuls modifiables)

- `src/core/connectors/descriptors/azure-devops-server.ts` (nouveau), `src/core/connectors/descriptors/index.ts` (uniquement la ligne de azure-devops-server ; passage accordé le 2026-10-26 par ORCH, P-6 ; CF en arrêt général)
- `src/core/connectors/catalog.ts` (uniquement la ligne de azure-devops-server), `src/core/connectors/catalog/azure-devops-server.ts` (nouveau : entrée « simulé » avec descripteur ; passage accordé le 2026-10-26 par ORCH, P-6 ; CF en arrêt général)
- `tests/helpers/simulated/rest-profiles/azure-devops-server.ts` (nouveau), `tests/integration/connectors-azure-devops-server.test.ts` (nouveau)
- `tests/integration/connectors-verification.test.ts`, `tests/integration/connectors-contract.test.ts`, `tests/unit-web/connectors-source-form.test.ts` (uniquement les cas qui épinglent l'absence de descripteur pour azure-devops-server, et la ligne de azure-devops-server)
- `docs/guide/12-connecteurs-assistants.md` (uniquement la section de azure-devops-server ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/chantiers/CONN-S3c-2-azure-devops-server-sources-github.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B) : les sites de documentation restant refusés, reprise de CONN-S3c avec des sources publiques lisibles sur `raw.githubusercontent.com` (clients générés de Microsoft). Fonction `UC39.descripteur-azure-devops-server` déplacée de CONN-S3c à CONN-S3c-2 au registre.

2026-10-26 — Base vérifiée : `git log -1` = 76f142c (= `origin/claude/scr-integration`, fiche présente ; la branche locale `claude/scr-integration` est en retard sur l'origine, ancêtre de la tête). `npm ci --ignore-scripts` exécuté.
2026-10-26 — Étape 0 bis : lecture des clients publics (voir ci-dessous) ; conclusion « réalisable avec le moteur actuel ». Profil simulé et essai écrits d'abord, constatés rouges (module du descripteur absent), puis verts (14/14) après le descripteur, l'entrée de catalogue et les lignes d'index.
2026-10-26 — Essais existants adaptés ; section du guide ; `typecheck`, `lint:boundaries`, `verifier-guide.mjs` verts.

## Étape 0 bis — ce qui a été lu (2026-10-26, `raw.githubusercontent.com`)

- `microsoft/azure-devops-rust-api`, branche `main` : `azure_devops_rust_api/src/wit/mod.rs` (l. 6290-6560 : `read_reporting_revisions_get` et `_post`) et `wit/models.rs` (`StreamedBatch`, `ReportingWorkItemRevisionsBatch`, `WorkItem`).
- `microsoft/azure-devops-python-api`, branche `dev` : `azure-devops/azure/devops/v7_1/work_item_tracking/work_item_tracking_client.py` et `v7_0/…` (`read_reporting_revisions_get`, l. 1729 et 1598). `v5_1` et `v6_0` : 404 sur `dev`, **200 sur `master` mais non lus**.
- `microsoft/azure-devops-go-api`, branche `dev` : `azuredevops/v7/workitemtracking/client.go` (`ReadReportingRevisionsGet`, l. 3083-3123).
- `microsoft/azure-devops-mcp`, branche `main` : `src/tools/work-items.ts` (noms de champs ; identités).
- Reprise de CONN-S3c : `microsoft/azure-devops-node-api` `master` (déjà lu alors).

### Établi (lu)
- (a) `GET {adresse}/{projet}/_apis/wit/reporting/workitemrevisions` (Rust : gabarit littéral ; Rust ne connaît que la forme avec projet) ; réponse `StreamedBatch` : `values`, `continuationToken`, `isLastBatch`, `nextLink` ; élément : `id`, `rev`, `fields` (table nom → valeur). Paramètres : `fields`, `types`, `continuationToken`, `includeLatestOnly`, `$maxPageSize`, `includeDeleted`, `includeIdentityRef`, `startDateTime`, `$expand`, `api-version`.
- (b) Pagination par `continuationToken` (paramètre de requête, lu dans le corps). (c) Authentification : **[N]** — l'en-tête construit par les clients n'a pas été lu (gestion des jetons dans `azure_core`, `msrest`, etc. non lue) ; Basic avec le PAT comme mot de passe et un identifiant quelconque est l'hypothèse de CONN-S3c, essayée seulement sur le simulateur.
- (d) Champs : `System.Title`, `System.State`, `System.WorkItemType`, `System.AssignedTo`, `System.CreatedBy`, `System.ChangedBy`, `System.Tags`, `System.AreaPath`, `System.IterationPath`, `System.TeamProject`, `System.Id`, `System.Parent`, `Microsoft.VSTS.Common.StackRank` (noms de référence cités par `azure-devops-mcp`).
- (e) Versions envoyées par les clients pour cette ressource : `7.0` (Python `v7_0`), `7.1-preview.2` (Python `v7_1`, Go), `7.1-preview` (Rust, valeur par défaut). Le descripteur envoie `7.0` par défaut et propose un filtre « Version de l'API ».
- Projet dans le chemin : exprimé par un **paramètre du chemin** du descripteur (`{project}`), obligatoire ; Python et Go le rendent facultatif (forme sans projet : modèle de route non lisible, [N]) : une connexion par projet.

### [N] — non lu, non supposé
- Ce que **fait un Azure DevOps Server sur site** de ces routes : aucune source lue ne porte le code du serveur ; l'équivalence adresse de collection (`…/tfs/Collection`) ↔ segment `{organisation}` du client Rust est une hypothèse.
- Correspondance Server 2019/2020/2022 ↔ version d'API ; routes de `v5_1`/`v6_0` (non lues).
- Forme de la dernière page (jeton conservé ou non avec `isLastBatch`) : le moteur s'arrête dans les deux cas (essayé, les deux sur le simulateur) ; coût : une page vide de plus quand le jeton reste.
- Taille de page maximale de `$maxPageSize` ; droits propres au flux de rapport ; champs « rapportables » ; **noms des champs de dates** (non lus : aucune colonne de date) ; forme d'une valeur d'identité (`System.AssignedTo`) dans ce flux sans `includeIdentityRef` (lue comme chaîne ; le type de `values` est `Vec<String>` dans `models.rs` du client Rust, divergent de `WorkItem` du client Node : le client Rust généré est peu fiable sur ce point) ; comportement d'un identifiant Basic quelconque ; code HTTP d'une version d'API non prise en charge (le simulateur répond 400 par hypothèse).

### Limites
Testé sur serveur simulé seulement, jamais sur une instance réelle ; les essais existants `connectors-verification` et `connectors-contract` sont dans `tests/unit/` (la fiche les place sous `tests/integration/`, même nom).

## Demandes au coordinateur

(aucune)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module (incident de P4C avec `tests/unit/migrations-frozen.test.ts`).
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
