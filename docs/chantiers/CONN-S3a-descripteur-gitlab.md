# CONN-S3a — Connexion directe en lecture seule à GitLab auto-hébergé (descripteur)

- **Branche** : `claude/conn-s3a-gitlab` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-39
- **État** : fait le 2026-10-26, branche `claude/conn-s3a-gitlab` poussée ; testé sur serveur simulé (jamais essayé sur une instance réelle)
- **Source** : décision D-44 (propriétaire, 2026-10-26 : GitLab auto-hébergé, OpenProject et Azure DevOps Server en connexion directe après Redmine) ; `docs/conception/CONNECTEURS_LEADERS_MARCHE_2026-10-26.md` (rang 5, jeton `PRIVATE-TOKEN`) ; `docs/chantiers/CONN-S2b-descripteur-redmine.md` et `CONN-S2c-jeton-en-tete.md` (modèle et mécanisme d'en-tête)
- **Estimation** [H] : 3 à 5 $.

## Mission

Fournis un **descripteur de source REST pour GitLab auto-hébergé** (Community et Enterprise, paquet Linux ; adresse d'instance saisie par le client, jamais une adresse de gitlab.com codée), en lecture seule : liste des tickets (« issues ») d'**un projet** désigné par son chemin ou son numéro (paramètre du descripteur). Pistes à confirmer à l'étape 0 : `GET <instance>/api/v4/projects/{id}/issues` ; jeton d'accès personnel, de projet ou de groupe (préfixe `glpat-`) envoyé par l'en-tête **`PRIVATE-TOKEN`** (`tokenHeader`, mécanisme déjà intégré par CONN-S2c) ; pagination par l'en-tête `x-next-page` (`next-page-header`) ou par `Link` (`link-header`) ; `per_page` plafonné à 100 ; la réponse est un **tableau à la racine** (vérifie que `records.at` sait le désigner) ; numéro de ticket de l'utilisateur = `iid` (propre au projet), `id` = identifiant global — justifie ton choix pour la colonne d'identifiant ; filtre d'état (`state` : ouverts, fermés, tous, valeurs lues à la source). Colonnes nommées comme les champs d'une action de Project OS (Titre, Statut, Responsable, Échéance, Étiquettes…). Aucun nom d'état ni de priorité codé que l'instance puisse changer.

**Modèle à suivre** : `src/core/connectors/descriptors/redmine.ts` (CONN-S2b, intégré), son profil simulé `tests/helpers/simulated/rest-profiles/redmine.ts`, son essai `tests/integration/connectors-redmine.test.ts` et la section Redmine du guide `docs/guide/12-connecteurs-assistants.md`. Le moteur est **fixé** : un descripteur déclare chemin, paramètres, requête, pagination (`link-header`, `next-page-header`, `offset-total`, `body-cursor`, `odata-next-link`), colonnes ; lecture seule, requêtes `GET` ; jeton du coffre soit par `Authorization: Bearer`, soit par un en-tête nommé (`tokenHeader`), soit `Basic <identifiant de la connexion>:<secret>` ; redirections jamais suivies ; adresse d'instance saisie par le client. **Tu ne modifies ni `descriptor.ts`, ni `remote.ts`, ni `rest.ts`** : si l'outil ne peut pas s'exprimer avec ce moteur, c'est un résultat de l'étape 0, pas un défaut à contourner.

**Étape 0 obligatoire (faisabilité, bornée à 1 $)** : établis à la source — le web est bloqué sauf `raw.githubusercontent.com`, donc **lis le code ou les clients publics sur GitHub** — (a) l'URL de liste et le format de réponse, (b) la pagination, (c) l'authentification, (d) les noms de champs, et consigne dans la fiche ce que tu as réellement lu (dépôt, chemin, branche, date). Ce que tu n'as pas pu lire est marqué [N] et n'est pas supposé. Conclus par **réalisable avec le moteur actuel** (tu poursuis) ou **non réalisable sans étendre le moteur** (tu t'arrêtes, tu commits la note de conception, tu la pousses, tu rends la main : ORCH décidera). Aucun serveur réel n'est essayé : la preuve est « **testé sur serveur simulé** » (profil simulé écrit d'après ce que tu as lu, jamais d'après ton descripteur).

**Preuve exigée** : profil simulé et `tests/integration/connectors-<outil>.test.ts` écrits d'abord et constatés **rouges** puis verts : création de la connexion, clé au coffre, test de connexion (un seul `GET`), analyse sur au moins 2 pages, application, relance sans doublon, **jeton absent de toute sortie, journal et message d'erreur**, refus 401 / 403 rendu clairement, aucune écriture (seulement des `GET`) ; essais existants qui épinglaient « aucun descripteur » pour cet outil adaptés (`connectors-verification.test.ts`, `connectors-contract.test.ts`, `connectors-source-form.test.ts`, catalogue) ; guide `12-connecteurs-assistants.md` (section de l'outil, avec la mention « testé sur serveur simulé, jamais essayé sur une instance réelle ») ; `typecheck`, `lint:boundaries`. L'écran étant générique et déjà prouvé en e2e par Redmine, **aucun e2e n'est exigé** sauf si l'outil demande un élément d'écran propre. Pas de suite complète.

**Hors mission** : OAuth, écriture, `descriptor.ts`, `remote.ts`, `sources/rest.ts`, `RestSourceForm.tsx`, `ConnectionForm.tsx` (CONN-S2d les corrige en parallèle), le descripteur de tout autre outil, les profils d'import par fichier (CONN-S1a2), `usable.ts`, `recovery-fields.ts`, `src/core/access/catalog.ts`.

## Fichiers attribués (seuls modifiables)

- `src/core/connectors/descriptors/gitlab.ts` (nouveau), `src/core/connectors/descriptors/index.ts` (uniquement la ligne de gitlab ; passage accordé le 2026-10-26 par ORCH, P-6 ; CF en arrêt général)
- `src/core/connectors/catalog.ts` (uniquement la ligne de gitlab), `src/core/connectors/catalog/gitlab.ts` (uniquement l'état de l'entrée de gitlab : « simulé » avec descripteur ; passage accordé le 2026-10-26 par ORCH, P-6 ; CF en arrêt général)
- `tests/helpers/simulated/rest-profiles/gitlab.ts` (nouveau), `tests/integration/connectors-gitlab.test.ts` (nouveau)
- `tests/integration/connectors-verification.test.ts`, `tests/integration/connectors-contract.test.ts`, `tests/unit-web/connectors-source-form.test.ts` (uniquement les cas qui épinglent l'absence de descripteur pour gitlab, et la ligne de gitlab)
- `docs/guide/12-connecteurs-assistants.md` (uniquement la section de gitlab ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/chantiers/CONN-S3a-descripteur-gitlab.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B), sur validation du propriétaire (D-44). Parallèle à CONN-S3b, CONN-S3c, CONN-S2d, CONN-S1a2 : mêmes lignes d'enregistrement (`index.ts`, `catalog.ts`) ajoutées en ajout seulement, ORCH résout les conflits d'ajout.
2026-10-26 — Étape 0 : lu sur raw.githubusercontent.com (gitlabhq/gitlabhq, `master`) `lib/api/issues.rb` (route `GET projects/:id/issues`, `:id` numéro ou chemin encodé ; `state` ∈ opened/closed/all, défaut all ; `order_by` ∈ created_at…), `lib/gitlab/pagination/offset_header_builder.rb` (`X-Next-Page` vide en dernière page, `Link`, `X-Total*`), `config/initializers/kaminari_config.rb` (`default_per_page` 20, `max_per_page` 100), `lib/api/entities/issue_basic.rb` et `issuable_entity.rb` (id, iid, title, state, labels, milestone, assignee(s), author, due_date, start_date, updated_at), `lib/gitlab/auth/auth_finders.rb` (en-tête `PRIVATE-TOKEN`). [N] : préfixe `glpat-` seulement cité en commentaire ; 401/403 exacts non lus (`api_guard.rb` seulement parcouru) ; plafond réel sur une instance réglée autrement. Conclusion : **réalisable avec le moteur actuel** (`tokenHeader`, `next-page-header`, tableau à la racine via `records.at: ''`).
2026-10-26 — Profil simulé et essai écrits d'abord ; essai constaté **rouge** (module `descriptors/gitlab` absent), puis descripteur `gitlab-project-issues` v1 et entrée de catalogue `gitlab` (« simulé ») ; essai vert (9 essais). Id du descripteur choisi `gitlab-project-issues` (et non `gitlab-issues`) car `connectors-usage-guard.test.ts` (hors fichiers attribués) épingle `gitlab-issues` comme descripteur absent. Colonne d'identifiant = `iid` (numéro vu par l'utilisateur, unique dans le projet unique de la source ; `id` global écarté ; limite : ticket déplacé).
2026-10-26 — Essais existants adaptés : `tests/unit/connectors-verification.test.ts` (ligne `gitlab`), `tests/unit-web/connectors-source-form.test.ts` (descripteurs offerts). Note : les fichiers de la fiche `tests/integration/connectors-verification.test.ts` et `connectors-contract.test.ts` sont en réalité sous `tests/unit/` ; `connectors-contract.test.ts` n'a pas eu à changer. Guide : section GitLab ajoutée. typecheck et lint:boundaries verts.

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
