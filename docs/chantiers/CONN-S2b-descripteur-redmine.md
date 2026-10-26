# CONN-S2b — Premier outil par connexion directe : Redmine (auto-hébergé, lecture seule)

- **Branche** : `claude/conn-s2b-redmine-reprise` (reprise de la session bloquée ; depuis `claude/scr-integration` (tête `0f0b2a9d` ou plus récente))
- **UC** : UC-39
- **État** : ARRÊTÉ à l'étape 0 le 2026-10-26 — pages primaires de Redmine inaccessibles depuis la session (voir journal) ; aucun code écrit
- **Source** : décision D-39 et réponse du propriétaire du 2026-10-26 (« Redmine » en premier, sur site) ; `docs/conception/CONNECTEURS_LEADERS_MARCHE_2026-10-26.md` ; `docs/revue/cadrages/REVUE_CONN-L1.md` (constats 1, 5, 7, 9, 10 ; session S2b) ; CONN-S2a (garde « compte partiel », intégrée)
- **Estimation** [H] : 5 à 9 $.

## Mission

Livre **un** descripteur de source REST fourni pour **Redmine** (logiciel libre, GPL v2, **auto-hébergé : l'adresse de l'instance est propre à chaque client**), en **lecture seule** (`direction: 'incoming'`), avec le moteur existant `src/backend/modules/connectors/sources/rest.ts` **sans le modifier**. **Étape 0 obligatoire (O-1 de la fiche CF) — amendée par ORCH le 2026-10-26** : la première session a constaté que `www.redmine.org` est refusé par la politique réseau (403) ; **la source primaire de remplacement est le code de Redmine lui-même**, lisible sur `https://raw.githubusercontent.com/redmine/redmine/master/<chemin>` (accessible depuis la session, vérifié par ORCH) : `app/controllers/application_controller.rb` (authentification : `api_key_from_request`, Basic avec la clé d'API comme identifiant), `app/controllers/issues_controller.rb`, `app/views/issues/index.api.rsb` (forme JSON : `issues` avec `total_count`, `offset`, `limit`, `project`, `tracker`, `status`, `priority`, `author`, `assigned_to`, dates…), `config/routes.rb`, les essais d'intégration `test/integration/api_test/*.rb`, `lib/redmine/...` selon besoin. **Cite dans la fiche chaque chemin lu, la date de consultation et ce que tu en retiens** ; ce qui ne se lit pas dans le code (limites d'appels d'une installation, conditions d'hébergement) est marqué [N] ; si même ces fichiers ne sont pas accessibles, **arrête-toi et écris-le** (n'écris pas le descripteur de mémoire) ; Redmine est libre : aucune condition d'usage d'éditeur à valider, mais note la licence et la version testée. **Contraintes du descripteur** (`src/core/connectors/descriptor.ts`) : `auth` ∈ {bearer, basic, oauth2 refusé}, jamais un en-tête `Authorization`/`Cookie`/`Host` fixe ; la clé d'API reste dans le **coffre du poste**, jamais dans le descripteur ; pagination `offset-total` (`totalPointer: /total_count`) ; **l'adresse de base est saisie par la personne** (`baseUrl: { suggested, hint }`) : vérifie qu'elle se valide (https recommandé, http toléré pour un réseau interne avec avertissement ? — suis ce que le service `descriptor-source.ts` et `usable.ts` font déjà, ne change rien à leur règle) et que le message d'écran explique « adresse de votre Redmine (par exemple https://redmine.mon-organisation.fr) ». Si l'authentification par clé d'API ne tient pas dans `basic` ou `bearer` sans élargir le descripteur : **arrête-toi et remonte**, ne modifie pas `descriptor.ts`. Entrée de catalogue `src/core/connectors/catalog/redmine.ts` (nouvelle) passée à `simulated` (« testé sur serveur simulé », **jamais** « vérifié »), enregistrée comme les autres (`catalog.ts`) ; profil de serveur simulé `tests/helpers/simulated/rest-profiles/redmine.ts` (liste de demandes avec pagination, statut, priorité, auteur, assigné, dates) ; une ligne dans `descriptors/index.ts` ; jeton dans le coffre ; message d'écran « lecture seule : rien n'est renvoyé à Redmine ». Corrige les essais qui épinglent l'état « aucun descripteur » : `tests/e2e/connectors-sources.spec.ts` (R-12 inversé : le choix « Depuis un outil » apparaît), `tests/unit-web/connectors-source-form.test.ts:57-64` (R-11a), `tests/unit/connectors-verification.test.ts:145`, `tests/unit/connectors-contract.test.ts`. Mise à jour du guide `docs/guide/12-connecteurs-assistants.md` (pas de `STATUS.md` : tenu par DOC). Respecte CONN-S2a (aucune création pour un compte partiel) : un essai le prouve sur ce descripteur.

**Passage dans la zone CF accordé par ORCH** (moment B, dérogation écrite dans `docs/conception/propositions-2026-10-17/connecteurs-familles.md` ; CF en arrêt général, aucun commit non intégré sur ces fichiers ; session CF non réveillée).

**Hors mission** : écriture vers Redmine (CF-W), OAuth, CF-S, CF-Tb (limite écrite : coffre illisible → recréer la connexion), autres outils (GitLab, OpenProject, Azure DevOps, Jira DC : tranches suivantes), `src/core/contracts/api/connectors.ts`, `sources/rest.ts`, `usable.ts`, `recovery-fields.ts`, `src/core/access/catalog.ts`.

**Preuve exigée** : essai d'intégration R-1 de l'outil (création, test de connexion, analyse, application confirmée, relance sans doublon, pagination sur 2 pages, jeton absent / refusé = message clair) ; e2e « Depuis un outil » de bout en bout ; libellé « testé sur serveur simulé » affiché ; essais ciblés des connecteurs verts (`tests/integration/connectors*.test.ts`, `tests/unit/connectors-*.test.ts`, `tests/unit-web/connectors-*.test.ts`, `tests/e2e/connectors*.spec.ts` après `node scripts/build.mjs`) ; `typecheck`, `lint:boundaries`. Pas de suite complète.

## Fichiers attribués (seuls modifiables)

- `src/core/connectors/descriptors/redmine.ts` (uniquement ce fichier nouveau ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/core/connectors/descriptors/index.ts` (uniquement une ligne ; passage accordé le 2026-10-26 par ORCH, P-6 ; CF en arrêt général)
- `src/core/connectors/catalog/redmine.ts` (uniquement ce fichier nouveau), `src/core/connectors/catalog.ts` (uniquement son enregistrement ; passage accordé le 2026-10-26 par ORCH, P-6 ; CF en arrêt général)
- `tests/helpers/simulated/rest-profiles/redmine.ts` (uniquement ce fichier nouveau)
- `tests/integration/connectors-redmine.test.ts` (uniquement ce fichier nouveau)
- `tests/e2e/connectors-sources.spec.ts`, `tests/unit-web/connectors-source-form.test.ts`, `tests/unit/connectors-verification.test.ts`, `tests/unit/connectors-contract.test.ts` (uniquement l'adaptation à un premier descripteur fourni ; passage accordé le 2026-10-26 par ORCH, P-6 ; CF en arrêt général)
- `docs/guide/12-connecteurs-assistants.md` (uniquement une section Redmine ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/chantiers/CONN-S2b-descripteur-redmine.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B), sur validation du propriétaire (« Redmine en premier »). CONN-S2a intégrée. Parallèle à CONN-S1a (zone imports, fichiers disjoints).

2026-10-26 — Session CONN-S2b : base 6025c44 vérifiée, `npm ci --ignore-scripts` exécuté. **Étape 0 impossible** : consultation tentée le 2026-10-26 de `https://www.redmine.org/projects/redmine/wiki/Rest_api`, `Rest_Issues` et `Rest_Authentication` (curl et outil WebFetch). Résultat : `CONNECT tunnel failed, response 403` (passerelle de la session, hôte `www.redmine.org:443` refusé par la politique réseau) et `ENOTFOUND` côté WebFetch. Rien n'a été lu de ces pages ; rien n'est retenu de mémoire (la mission interdit d'écrire le descripteur de mémoire). Aucun fichier de code ou d'essai modifié.

## Demandes au coordinateur

- *(Traité par ORCH le 2026-10-26 : étape 0 amendée, source primaire de remplacement = code de Redmine sur `raw.githubusercontent.com` ; branche de reprise `claude/conn-s2b-redmine-reprise`.)* **Débloquer l'étape 0** : autoriser `www.redmine.org` (HTTPS) dans la politique réseau de l'environnement de la session, ou fournir le texte des trois pages (Rest_api, Rest_Issues, Rest_Authentication) dans le dépôt ; puis relancer CONN-S2b depuis cette branche.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes pour prouver la stabilité).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module (incident de P4C avec `tests/unit/migrations-frozen.test.ts`).
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle sauf si la mission le dit.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
