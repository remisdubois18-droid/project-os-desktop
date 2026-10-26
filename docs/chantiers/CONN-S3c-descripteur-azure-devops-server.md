# CONN-S3c — Connexion directe en lecture seule à Azure DevOps Server (descripteur) — faisabilité d'abord

- **Branche** : `claude/conn-s3c-azure-devops-server` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-39
- **État** : lancé le 2026-10-26 par ORCH (vague 22)
- **Source** : décision D-44 (propriétaire, 2026-10-26) ; `docs/conception/CONNECTEURS_LEADERS_MARCHE_2026-10-26.md` (omission corrigée par la contre-revue : Azure DevOps Server, Microsoft, sur site) ; `docs/chantiers/CONN-S2b-descripteur-redmine.md` (modèle)
- **Estimation** [H] : 1 à 3 $ si l'étape 0 conclut « non réalisable » (arrêt), 4 à 7 $ sinon.

## Mission

Fournis, **si le moteur actuel le permet**, un **descripteur de source REST pour Azure DevOps Server** (sur site, Microsoft ; adresse de la collection saisie par le client), en lecture seule : éléments de travail (« work items »). **Point dur connu d'avance, à trancher à l'étape 0** : l'API ne propose pas de simple liste en `GET` des éléments de travail avec leurs champs — il faut soit une requête **WIQL en `POST`** (`_apis/wit/wiql`) suivie d'une lecture groupée par identifiants (`_apis/wit/workitems?ids=…`), soit le résultat d'une requête enregistrée en `GET` (qui ne rend que des identifiants et des liens, pas les champs). Le moteur actuel ne fait que des `GET` d'une seule ressource. Le code d'Azure DevOps Server est fermé : la source de l'étape 0 est le client public `microsoft/azure-devops-node-api` (routes, versions d'API, formats) lu sur `raw.githubusercontent.com`, avec la version d'API réellement prise en charge par un serveur sur site à nommer [N] si elle n'est pas lisible. Authentification : jeton d'accès personnel (PAT) en **Basic avec identifiant quelconque ou vide** et le PAT comme secret — vérifie ce que le moteur accepte pour un identifiant vide. **Si l'étape 0 conclut que la lecture exige deux requêtes dépendantes ou un `POST`, ne construis rien** : consigne la note de conception (ce qu'il faudrait ajouter au moteur : par exemple une ressource « liste d'identifiants puis lecture groupée », son coût estimé, ses risques de sécurité), pousse la fiche et rends la main.

**Modèle à suivre** : `src/core/connectors/descriptors/redmine.ts` (CONN-S2b, intégré), son profil simulé `tests/helpers/simulated/rest-profiles/redmine.ts`, son essai `tests/integration/connectors-redmine.test.ts` et la section Redmine du guide `docs/guide/12-connecteurs-assistants.md`. Le moteur est **fixé** : un descripteur déclare chemin, paramètres, requête, pagination (`link-header`, `next-page-header`, `offset-total`, `body-cursor`, `odata-next-link`), colonnes ; lecture seule, requêtes `GET` ; jeton du coffre soit par `Authorization: Bearer`, soit par un en-tête nommé (`tokenHeader`), soit `Basic <identifiant de la connexion>:<secret>` ; redirections jamais suivies ; adresse d'instance saisie par le client. **Tu ne modifies ni `descriptor.ts`, ni `remote.ts`, ni `rest.ts`** : si l'outil ne peut pas s'exprimer avec ce moteur, c'est un résultat de l'étape 0, pas un défaut à contourner.

**Étape 0 obligatoire (faisabilité, bornée à 1 $)** : établis à la source — le web est bloqué sauf `raw.githubusercontent.com`, donc **lis le code ou les clients publics sur GitHub** — (a) l'URL de liste et le format de réponse, (b) la pagination, (c) l'authentification, (d) les noms de champs, et consigne dans la fiche ce que tu as réellement lu (dépôt, chemin, branche, date). Ce que tu n'as pas pu lire est marqué [N] et n'est pas supposé. Conclus par **réalisable avec le moteur actuel** (tu poursuis) ou **non réalisable sans étendre le moteur** (tu t'arrêtes, tu commits la note de conception, tu la pousses, tu rends la main : ORCH décidera). Aucun serveur réel n'est essayé : la preuve est « **testé sur serveur simulé** » (profil simulé écrit d'après ce que tu as lu, jamais d'après ton descripteur).

**Preuve exigée** : profil simulé et `tests/integration/connectors-<outil>.test.ts` écrits d'abord et constatés **rouges** puis verts : création de la connexion, clé au coffre, test de connexion (un seul `GET`), analyse sur au moins 2 pages, application, relance sans doublon, **jeton absent de toute sortie, journal et message d'erreur**, refus 401 / 403 rendu clairement, aucune écriture (seulement des `GET`) ; essais existants qui épinglaient « aucun descripteur » pour cet outil adaptés (`connectors-verification.test.ts`, `connectors-contract.test.ts`, `connectors-source-form.test.ts`, catalogue) ; guide `12-connecteurs-assistants.md` (section de l'outil, avec la mention « testé sur serveur simulé, jamais essayé sur une instance réelle ») ; `typecheck`, `lint:boundaries`. L'écran étant générique et déjà prouvé en e2e par Redmine, **aucun e2e n'est exigé** sauf si l'outil demande un élément d'écran propre. Pas de suite complète.

**Hors mission** : OAuth, écriture, `descriptor.ts`, `remote.ts`, `sources/rest.ts`, `RestSourceForm.tsx`, `ConnectionForm.tsx` (CONN-S2d les corrige en parallèle), le descripteur de tout autre outil, les profils d'import par fichier (CONN-S1a2), `usable.ts`, `recovery-fields.ts`, `src/core/access/catalog.ts`.

## Fichiers attribués (seuls modifiables)

- `src/core/connectors/descriptors/azure-devops-server.ts` (nouveau), `src/core/connectors/descriptors/index.ts` (uniquement la ligne de azure-devops-server ; passage accordé le 2026-10-26 par ORCH, P-6 ; CF en arrêt général)
- `src/core/connectors/catalog.ts` (uniquement la ligne de azure-devops-server), `src/core/connectors/catalog/azure-devops-server.ts` (nouveau : entrée « simulé » avec descripteur ; passage accordé le 2026-10-26 par ORCH, P-6 ; CF en arrêt général)
- `tests/helpers/simulated/rest-profiles/azure-devops-server.ts` (nouveau), `tests/integration/connectors-azure-devops-server.test.ts` (nouveau)
- `tests/integration/connectors-verification.test.ts`, `tests/integration/connectors-contract.test.ts`, `tests/unit-web/connectors-source-form.test.ts` (uniquement les cas qui épinglent l'absence de descripteur pour azure-devops-server, et la ligne de azure-devops-server)
- `docs/guide/12-connecteurs-assistants.md` (uniquement la section de azure-devops-server ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/chantiers/CONN-S3c-descripteur-azure-devops-server.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B), sur validation du propriétaire (D-44). Parallèle à CONN-S3a, CONN-S3b, CONN-S2d, CONN-S1a2. Sortie attendue la plus probable : note de faisabilité (arrêt après l'étape 0).

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes pour prouver la stabilité).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module (incident de P4C avec `tests/unit/migrations-frozen.test.ts`).
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle sauf si la mission le dit.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
