# Lecture automatique des tickets de GLPI — conception (CF-FINALISATION T7, étape 0)

- Chantier **CF-FINALISATION**, tranche **T7**, étape 0 : **conception seule** (aucun code, aucun essai, aucun serveur simulé, aucune
  fixture). Consigne : `docs/chantiers/CF-FINALISATION.md`, sections « Suite D-284… T7 » et « Corrections de la relecture du moment A
  de T6 et T7 » (qui prévalent). Passage **CH-315**. **UC-39** (fonction `UC39.glpi`, « prévu » au registre, non touché).
- Rédigée le 2026-12-05 sur la branche `claude/cf-fin-t7`, partie de `4bff5b1`. Lecture seule partout ailleurs.
- Point de départ : `docs/chantiers/CONN-GLPI.md` (T4, écarts E1 à E6), qui reste valable ; cette note le complète.
- **Repères.** [V] vu (code du dépôt, ou documentation et code officiels de GLPI, source et date citées) · [D] décision du
  propriétaire · [H] hypothèse · [P] proposition · [O] point ouvert · [Q] question au propriétaire.

## 0. La demande, mot pour mot, et ce qu'en fait cette note

Décision **D-284 (5)** du propriétaire, mot pour mot [D] : « bas la méthode pour la dernière version de glpi et surtout que ce soit
compatible avec les autres versions ».

Lecture de la coordination (D-284) : base la méthode sur la dernière version de GLPI, et surtout qu'elle reste compatible avec les
autres versions ; « les autres versions » = 9.5 et 10 (**lecture de la coordination**, pas une parole du propriétaire), un seul
connecteur `glpi`.

**Ce que la vérification change** (détail au § 1) :

1. **La dernière version publiée n'est pas la 11.** À la date de la note, c'est **GLPI 12.0.3, publiée le 2026-12-02** [V]. La
   consigne attendait « 11.x [H] » : cette hypothèse est **réfutée**. La 11 reste soutenue (11.0.14, même jour) [V].
2. **9.5 et 10 ne sont plus soutenues par l'éditeur** : la politique de sécurité de GLPI ne soutient que 12.0.x et 11.0.x (« < 11.0 :
   ❌ ») [V]. La compatibilité avec elles reste voulue (D-284) ; elle ne coûte rien de plus (§ 2).
3. **L'API historique est encore servie par GLPI 11 et 12**, identique pour la lecture des tickets [V]. Elle est donc la voie
   **compatible avec toutes les versions** (9.5 → 12) ; l'API de haut niveau (OAuth2) est la voie **de la dernière version** (11 et 12).

Comment chaque choix répond aux deux mots de D-284 (5) :

| Choix proposé | « dernière version » | « compatible avec les autres versions » |
|---|---|---|
| Voie **v2** (API de haut niveau, OAuth2), proposée d'abord quand le serveur l'offre (§ 3) | Méthode recommandée par GLPI 11 et 12 pour une application tournée vers une personne (« Authorization Code… recommended method for user-facing applications ») [V] | Le chemin `api.php/v2` est servi tel quel par GLPI 11 et 12 (2.3 dans les deux, depuis 11.0.6) [V] ; v3 (12 seulement) écartée pour l'instant [P] |
| Voie **historique** (`apirest.php`, clé d'accès distant) dans le **même** connecteur | Encore servie par GLPI 12 [V] (aussi sous `api.php/v1`) | Même échange de 9.5 à 12 [V] : seule voie possible pour 9.5 et 10 |
| Choix de la voie **par la personne**, détection sans secret qui ne fait que proposer (§ 3) | La v2 est proposée en premier quand elle répond | Rien ne bascule seul d'une voie à l'autre |

## 1. Ce que demande GLPI, vérifié à la source

### 1.1 Sources lues (toutes le 2026-12-05)

Code et documentation du dépôt officiel `github.com/glpi-project/glpi`, lus **en texte brut** (`raw.githubusercontent.com`) sur les
branches `12.0/bugfixes`, `11.0/bugfixes`, `10.0/bugfixes`, `9.5/bugfixes` et `main`, et page des versions
`github.com/glpi-project/glpi/releases`. Fichiers : `CHANGELOG.md`, `SECURITY.md`, `LICENSE` / `COPYING.txt`, `apirest.md`
(documentation de l'API historique), `resources/api_doc.MD` (documentation de l'API de haut niveau, servie par GLPI sous
`/api.php/getting-started`), `src/Glpi/Api/API.php`, `src/Glpi/Api/APIRest.php`, `src/Glpi/Controller/ApiController.php`,
`src/Glpi/Controller/ApiRestController.php`, `src/Glpi/Api/HL/Router.php`, `…/HL/Controller/CoreController.php`,
`…/HL/Controller/ITILController.php`, `…/HL/ResourceAccessor.php`, `…/HL/Search.php`, `…/HL/Doc/SearchRoute.php`,
`…/HL/OpenAPIGenerator.php`, `src/Glpi/OAuth/Server.php`, `src/Glpi/OAuth/ClientRepository.php`, `src/Glpi/OAuth/Client.php`,
`src/OAuthClient.php`, `composer.lock`. Bibliothèque OAuth2 employée par GLPI : `thephpleague/oauth2-server` (licence MIT), étiquettes
`9.2.0` (GLPI 11) et `9.4.1` (GLPI 12), fichiers `src/RedirectUriValidators/RedirectUriValidator.php`, `src/Grant/AuthCodeGrant.php`,
`src/Grant/AbstractGrant.php`, `src/Grant/RefreshTokenGrant.php`, `src/Grant/PasswordGrant.php`.

**Injoignables depuis la session** (refus du réseau) : `glpi-project.org`, `help.glpi-project.org`, les documentations
`glpi-*.readthedocs.io`. Les points qui n'en dépendaient que sont marqués [H] (aucun n'est bloquant pour la conception : la même
documentation est livrée dans le dépôt). **Aucune instance de démonstration, aucun vrai serveur ni compte** n'a été joint. Lire le
code de GLPI (GPL) pour connaître un échange est permis ; **aucune ligne n'en est recopiée** ici (noms d'adresses, d'en-têtes et de
paramètres seulement).

### 1.2 Versions, dates et soutien

| Branche | Dernière publication (journal de la branche) | Soutien par l'éditeur (`SECURITY.md`, `main` et `12.0/bugfixes`) | Licence |
|---|---|---|---|
| **12.0** | **12.0.3 — 2026-12-02** (12.0.0 : 2026-10-07) [V] ; marquée « Latest » sur la page des versions [V] | ✔ [V] | GPL v3 (`LICENSE`) [V] |
| 11.0 | 11.0.14 — 2026-12-02 (11.0.0 : 2025-10-01) [V] | ✔ [V] | GPL v3 [V] |
| 10.0 | 10.0.28 — 2026-09-30 [V] | ✘ (« < 11.0 ») [V] ; date de fin non lue (site injoignable) [H] | GPL v3 [V] |
| 9.5 | 9.5.5 — 2021-04-13 d'après le journal de la branche [V] ; publications plus tardives possibles, non portées au journal [H] | ✘ [V] | GPL v2 (`COPYING.txt`) [V] |

`SECURITY.md` : « Only the latest patch release of each supported branch is in scope » [V] — rien de plus sur les dates de fin.

### 1.3 API historique (`apirest.php`) — 9.5, 10, 11, 12 [V]

Documentation `apirest.md`, présente et identique pour la lecture sur les quatre branches (11 et 12 ne diffèrent que par un exemple de
session) ; servie en 11 et 12 par une route `/apirest.php…` (`ApiRestController.php`) et par `/api.php/v1/…` (`ApiController.php`).

- **Ouverture** : `GET apirest.php/initSession/`, avec `Authorization: user_token <clé>` (« clé d'accès distant » des préférences de
  la personne) **ou** `Authorization: Basic <identifiant:mot de passe>` ; en-tête `App-Token` si l'administrateur en a fixé un
  (« if not empty, you should pass this parameter in all of your API calls »). Réponse `200` `{ "session_token": "…" }`.
- **Réglages côté GLPI** (`API.php`) : API activée (`enable_api`, sinon « API disabled ») ; connexion par clé permise
  (`enable_api_login_external_token`, sinon `400 ERROR_LOGIN_WITH_TOKEN_DISABLED`) ; connexion par identifiant et mot de passe
  réglée à part (`enable_api_login_credentials`) ; filtre facultatif par adresse IP du client.
- **Toute autre adresse** : en-tête `Session-Token` (et `App-Token` s'il est exigé). Les jetons « could be provided in query string » :
  **jamais retenu ici** (un secret ne va jamais dans une adresse).
- **Sessions en lecture seule par défaut** (appels parallèles possibles) ; `session_write=true` non employé.
- **Fermeture** : `GET apirest.php/killSession/` avec `Session-Token`.
- **Liste** : `GET apirest.php/Ticket/` ; paramètres `range=<début>-<fin>` (défaut `0-49` en 10, 11, 12 ; `0-50` dans la doc 9.5),
  `sort` (défaut : champ 1, l'identifiant), `order`, `expand_dropdowns`, `get_hateoas`, `is_deleted` (défaut : faux). Réponse : tableau
  JSON à la racine ; `200`, ou **`206`** quand la page ne couvre pas tout ; en-têtes `Content-Range: <début>-<fin>/<total>` (absent
  quand le total vaut 0, `APIRest.php`) et `Accept-Range: Ticket <max>` (max = réglage PHP `max_input_vars`) ; un début au-delà du
  total → **`400 ERROR_RANGE_EXCEED_TOTAL`** (`API.php`).
- Les champs d'un ticket historique (`id`, `name`, `status` entier, `date`, `date_mod`, `solvedate`, `closedate`, `priority`,
  `urgency`, `itilcategories_id`, `type`…) n'ont pas été relus un à un dans le code : **[H]**, à lire à l'étape 1 (sans instance).

### 1.4 API de haut niveau (`api.php/v2`, OAuth2) — 11 et 12 [V]

Documentation `resources/api_doc.MD` (identique en 11 et 12) et code cité au § 1.1.

- **Absente de 9.5 et 10** (aucun `src/Glpi/Api/HL/Router.php`, aucun `src/OAuthClient.php` sur ces branches) [V].
- **Versions** : GLPI 11 sert v2.0 à v2.3 (2.3 ajoutée et v2.0 à v2.2 déclarées dépréciées en 11.0.6, « will be removed in a future
  major version ») ; GLPI 12 sert en plus **v3.0** (12.0.0) [V]. `/api.php/v2/…` = dernière 2.x du serveur (« specifying only the major version is
  sufficient ») [V].
- **Réglage propre** : l'API de haut niveau s'active à part (`Config::isHlApiEnabled()`) ; désactivée, seules `/token` et
  `/status/all` restent permises et le reste répond « The High-Level API is disabled » (`Router.php`) [V].
- **Octrois** (« Authentication for the API is all done via OAuth2 ») [V] :
  - **par code d'autorisation** (« recommended method for user-facing applications ») : `GET api.php/authorize` (navigateur), puis
    `POST api.php/token` avec `grant_type=authorization_code`, `client_id`, **`client_secret`**, `code` ; rend `access_token`,
    `token_type: Bearer`, `expires_in`, **`refresh_token`** ;
  - **par mot de passe** (« recommended method for automated scripts ») : `POST api.php/token` avec `client_id`, `client_secret`,
    **`username` et `password` de la personne** ;
  - **par identifiants du client** : « only supported for the `inventory` scope » — **inutilisable pour lire des tickets** ;
  - **renouvellement** (`refresh_token`) toujours permis à un client déclaré (`ClientRepository.php`).
- **Client** : déclaré par un administrateur (« Setup > OAuth Clients ») ; identifiant et secret **générés par GLPI** ; **toujours
  « confidentiel »** (`Client.php`) : le **secret du client est exigé** à chaque demande de jeton, y compris le renouvellement
  (`ClientRepository::validateClient`) ; accepté dans le corps ou en `Basic` (`AbstractGrant.php`) ; octrois et portées limités par
  client ; adresses de retour déclarées (défaut : `/api.php/oauth2/redirection`).
- **Adresse de retour en boucle locale** : la bibliothèque traite `http://127.0.0.1:{port}/…` et `http://[::1]:{port}/…` comme
  boucle locale et **compare sans le port** (RFC 8252 § 7.3) ; **`localhost` n'en fait pas partie** (comparaison exacte) — même règle
  en 9.2.0 et 9.4.1 [V].
- **PKCE** : facultatif pour un client confidentiel ; S256 vérifié s'il est envoyé (`AuthCodeGrant.php`) [V]. `state` rendu tel quel.
- **Durées** : jeton d'accès 1 h par défaut (`GLPI_OAUTH_ACCESS_TOKEN_EXPIRES`) ; code d'autorisation 10 min (`Server.php`) ; jeton
  de renouvellement **1 mois**, **révoqué à chaque usage et remplacé** (rotation, valeurs par défaut de la bibliothèque non changées
  par GLPI d'après `Server.php`) [V ; durée effective sur une installation donnée : H].
- **Portées** : `api` (tout point non couvert par une autre portée : **celle qu'il faut pour les tickets**), `user`, `email`, `status`,
  `inventory`, `graphql` [V].
- **Découverte sans secret** : `GET api.php/` (« API Homepage »), sans authentification, rend `api_versions` (numéros et adresses)
  [V]. Les adresses rendues sont bâties sur l'**adresse publique configurée dans GLPI** (`url_base`), qui peut différer de celle
  saisie : **jamais suivies** [P].
- **Tickets** : `GET api.php/v2/Assistance/Ticket` (`ITILController.php`) ; paramètres `start`, `limit` (**défaut 100**,
  `OpenAPIGenerator.php`), `sort`, `filter` (RSQL) ; tableau JSON à la racine ; `200`, ou **`206`** s'il reste des tickets ; en-tête
  `Content-Range: <début>-<fin>/<total>` [V]. En 12, une pagination par curseur existe en plus (`cursor`, en-têtes
  `GLPI-Next-Cursor`…) ; **sans** `cursor`, `Content-Range` est toujours rendu [V]. Total nul : le code compose `0--1/0` [V] (à lire
  comme « vide »). Propriétés lues dans le code 12 : `id`, `name`, `content`, `status`, `category`, `urgency`, `priority`, `date`,
  `date_mod`, `date_solve`, `date_close`, `is_deleted`… [V] ; forme exacte de `status` et `category` en v2.3 : **[H]**, à lire à
  l'étape 1 dans `ITILController.php` (aucune instance).

## 2. Matrice de compatibilité

| | 9.5 | 10.0 | 11.0 | **12.0 (dernière)** |
|---|---|---|---|---|
| API historique `apirest.php` (lecture des tickets) | ✔ [V] | ✔ [V] | ✔ [V] | ✔ [V] |
| … aussi sous `api.php/v1` | ✘ [V] | ✘ [V] | ✔ [V] | ✔ [V] |
| API de haut niveau `api.php/v2` (2.3) | ✘ [V] | ✘ [V] | ✔ (2.3 depuis 11.0.6 ; 2.0–2.2 dépréciées) [V] | ✔ [V] |
| API `api.php/v3` | ✘ | ✘ | ✘ [V] | ✔ [V] |
| OAuth2 par code d'autorisation / mot de passe | ✘ | ✘ | ✔ / ✔ [V] | ✔ / ✔ [V] |
| Pagination | `range`, `Content-Range`, 206 [V] | idem [V] | historique : idem ; v2 : `start`/`limit`, `Content-Range`, 206 [V] | idem [V] |
| Soutien par l'éditeur | ✘ [V] | ✘ [V] | ✔ [V] | ✔ [V] |
| Voie proposée | historique | historique | **v2** (historique possible) | **v2** (historique possible) |

Conséquence [P] : deux voies suffisent pour 9.5 → 12 ; la voie historique couvre tout ; la v2 couvre 11 et 12 avec la méthode de la
dernière version. **v3 n'est pas retenue pour l'instant** : elle exclurait GLPI 11, encore soutenue ; à reprendre quand GLPI retirera
la v2 (point ouvert O-T7-3).

## 3. Choix de la voie au branchement [P]

1. **La personne choisit la voie** dans le formulaire de la connexion, en clair :
   « GLPI 11 ou plus récent — connexion par la page de GLPI dans le navigateur » (v2) ou « GLPI 9.5 à 12 — clé d'accès distant »
   (historique). Libellés à relire par l'ergonomie.
2. **Détection facultative, sans aucun secret** : un bouton « Reconnaître la version » envoie **un seul** `GET <adresse>/api.php/`,
   sans en-tête d'authentification ni cookie, sous la même origine et le même chemin de base que l'adresse saisie, sans suivre de
   redirection. Réponse JSON avec `api_versions` contenant une version 2 → la voie v2 est **proposée** (présélectionnée, modifiable) ;
   toute autre issue (404, refus « API disabled », redirection, délai) → la voie historique est proposée, avec la phrase « l'API de haut
   niveau n'a pas répondu : GLPI antérieur à 11, ou API de haut niveau désactivée par l'administrateur ». Les adresses rendues par GLPI
   ne sont **ni suivies ni reprises**.
3. **Les secrets saisis fixent la voie** : la voie est rangée avec la connexion (`remote.source`, valeur non secrète) ; les secrets
   d'une voie ne sont jamais envoyés par l'autre (formes de coffre distinctes, § 5).
4. **Aucun changement de voie après un échec** (401, 403, 400 d'OAuth, réglage désactivé, délai) : refus lisible qui nomme le réglage
   probable côté GLPI, et rien d'autre. Pour changer de voie, la personne modifie la connexion et ressaisit les secrets de l'autre voie ;
   les liens de la connexion sont gardés (mêmes colonnes, § 4.1).
5. **Jamais de repli silencieux vers une autre adresse** : toutes les requêtes des deux voies (ouverture, lecture, fermeture,
   autorisation, jetons, détection) partent sous **l'origine et le chemin de base saisis** (contrôle `allowedUrl` de `remote.ts`
   l. 82-101, déjà en place), sans redirection suivie (`httpProblem`, `statusProblem`).

## 4. Contrat proposé du descripteur (noyau, `src/core/connectors/descriptor.ts`) [P]

Le contrat **n'est pas modifié par cette note** ; il le sera par une seule tranche (E7-0, § 8), après la relecture du moment A de
l'étape 1. Tout reste **donnée** validée par schéma (aucune expression, aucun code), lecture seule, `formatVersion` inchangé (ajouts
facultatifs).

### 4.1 Un connecteur, deux voies : `variants`

- Bloc facultatif `variants` : 2 entrées au plus, clés fermées (`v2`, `historique`) [P]. Chaque variante porte ce qui diffère :
  `auth`, `resource` (chemin et requête), `pagination`, `records` (pointeurs), et son bloc d'accès (`session` ou `oauth`, ci-dessous).
- **Les libellés de colonnes sont communs** et le schéma l'exige (même liste, même ordre, mêmes genres) : une connexion qui change de
  voie garde ses correspondances ; seul le pointeur change (par exemple `Statut` : `/status` en historique, `/status/id` en v2 [H]).
- Choix de la variante : valeur non secrète `remote.source.variant` (contrat `connectors.ts`, `remoteConfigSchema` l. 156-185),
  contrôlée par la règle 6 (`sourceValuesProblem`) ; inconnue ou absente pour un descripteur à variantes → connexion inutilisable.
- Alternative écartée [P] : deux entrées de catalogue (comme Trello). Elle ferait deux connecteurs pour un même outil, contre la
  consigne (« un seul connecteur `glpi` »), et perdrait les correspondances à chaque changement de voie. À trancher par la relecture.

### 4.2 Bloc `session` (voie historique)

```text
session: {
  open:  { path: "apirest.php/initSession/", credential: "user-token" },  // genre fermé : seul « user-token » existe
  token: { pointer: "/session_token", header: "Session-Token" },
  appTokenHeader: "App-Token",                                           // envoyé seulement si le coffre en porte un
  close: { path: "apirest.php/killSession/" }
}
```

- `path` : mêmes règles que `resource.path` (relatif, ni `://`, ni `.`/`..`, ni `?#\`), donc **sous l'origine et le chemin de base**
  de la connexion ; contrôlé de nouveau par `allowedUrl` avant chaque envoi.
- `credential: "user-token"` : l'échange compose `Authorization: user_token <clé>` **pour l'ouverture seulement** ; jamais `Basic`
  avec un mot de passe (D-JT-4 ; `enable_api_login_credentials` n'est pas employé).
- `token.header` : nom d'en-tête validé comme `tokenHeader` (`forbiddenTokenHeader`) ; pointeur borné (RFC 6901).
- **Jeton de session** : relu dans la réponse d'ouverture (chaîne de 8 à 200 caractères ASCII visibles, sinon refus), gardé **en
  mémoire pour la durée d'une lecture ou d'un test**, envoyé seulement aux adresses acceptées par `allowedUrl` ; **jamais rangé**
  (coffre, espace, sauvegarde, historique, trace), **jamais affiché, jamais journalisé** ; ajouté à la liste des secrets masqués du
  message (`scrubSecrets`, comme `secretsToMask` de `key-token.ts` l. 362-366). **Fermeture dans tous les cas** (`finally`), y compris
  après un échec ou un dépassement ; un échec de fermeture est tu (la session expire côté GLPI) mais compté pour l'essai.
- `App-Token` : envoyé à l'ouverture, à chaque lecture et à la fermeture quand il est présent (exigence de la doc) ; jamais dans
  l'adresse.

### 4.3 Bloc `oauth` (voie v2)

```text
oauth: {
  grant: "authorization-code",          // genre fermé ; « password » seulement si le propriétaire le décide (Q-T7-1)
  authorizePath: "api.php/authorize",
  tokenPath: "api.php/token",
  scopes: ["api"],
  redirectPath: "/project-os-glpi",      // adresse de retour : http://127.0.0.1:<port libre>/project-os-glpi
  clientAuth: "secret-in-body"
}
```

- Lève le refus `oauth2` du schéma (`descriptor.ts` l. 99-103) **seulement** pour une variante qui porte ce bloc ; le reste du refus
  demeure (un descripteur sans bloc `oauth` ne peut pas dire `oauth2`).
- Chemins relatifs, mêmes règles qu'au § 4.2 : point d'autorisation et point de jetons **sous l'origine et le chemin de base** de la
  connexion (`oauth.ts`, `assertEndpoint`, plus le contrôle d'origine d'`allowedUrl`).
- Réemploi évalué (§ 6.2) : `startAuthorization`, `refreshTokens`, `oauth-store.ts`, `oauth-browser.ts`.

### 4.4 Pagination `content-range`

- Genre nouveau `content-range` (`paging.ts`, `PAGINATION_KINDS` de `descriptor.ts` l. 86), avec `request: "range-param"`
  (`range=<début>-<fin>`, historique) ou `request: "start-limit"` (`start`, `limit`, v2) ; noms de paramètres fixés par le genre.
- Page suivante : total lu dans `Content-Range` (`<début>-<fin>/<total>`, nombres entiers ; `0--1/0` ou en-tête absent avec 0
  enregistrement = vide) ; suivante si `fin + 1 < total` ; **jamais un début au-delà du total** (GLPI rend alors 400). En-tête
  illisible avec des enregistrements → **motif**, jamais « fin ».
- **`206` accepté** comme `200` pour ce genre seulement (écart E7 : `readRest` et `probeRest` refusent tout statut autre que 200,
  `sources/rest.ts` l. 229 et 263).
- **Total annoncé > `CONNECTOR_MAX_ROWS`** (5 000, `contracts/api/imports.ts` l. 42) → refus dès la première page, sans lire la suite.
- **`MAX_PAGES` = 50** (`paging.ts` l. 17) **inchangé** : avec `pageSize` = 100 (défaut v2 ; sous `max_input_vars` de l'historique),
  50 × 100 = 5 000 = `CONNECTOR_MAX_ROWS` : les deux bornes coïncident. La boucle anti-rebouclage (`seen`) s'applique telle quelle.
- **`fullPageIsNotEnd` inutile** ici (le total est connu) : absent des descripteurs GLPI ; le drapeau reste pour les autres genres.
- Tri stable demandé explicitement (`sort` sur l'identifiant) pour qu'un ticket créé pendant la lecture ne décale pas les pages
  [H : forme exacte du paramètre `sort` en v2, à lire].

### 4.5 Même origine, même chemin de base

- **Adresse de la connexion = racine de GLPI** saisie par la personne (celle de son navigateur, par exemple
  `https://glpi.exemple.fr/` ou `https://intranet.exemple.fr/glpi/`). Tous les chemins des deux voies (`apirest.php/…`, `api.php/…`)
  sont **sous** cette racine ; `allowedUrl` (`remote.ts` l. 82-101) refuse avant l'envoi une autre origine ou un chemin hors de la
  racine (comparaison sur une limite de segment, après résolution de `..` et `%2e%2e`).
- L'adresse d'autorisation ouverte dans le navigateur est sous la même origine (`openAuthorization`, hôtes permis = celui de la
  racine) ; la page de connexion de GLPI peut ensuite rediriger le **navigateur** vers `url_base` : sans effet sur les secrets du poste
  (aucun ne passe par le navigateur ; le secret du client n'apparaît jamais dans l'adresse d'autorisation).
- Redirections jamais suivies par l'échange ; HTTP sans chiffrement seulement avec l'accord explicite existant (`allowInsecure`).

## 5. Coffre : le moins de secrets possible [P]

| Voie | Gardé au coffre (une entrée par connexion, liée à l'origine par `bindSecret`) | Jamais gardé | Saisi par |
|---|---|---|---|
| Historique | **clé d'accès distant** (`user_token` : jeton personnel, révocable dans GLPI, **pas un mot de passe**) ; **jeton d'application** (`App-Token`) **seulement si** l'installation en exige un | jeton de session (mémoire, une lecture) ; mot de passe | la personne (clé, dans ses préférences GLPI) ; l'administrateur de GLPI (jeton d'application) |
| v2 | **secret du client** et identifiant du client (non secret, gardé pour la liaison) ; **jeton de renouvellement** (1 mois, remplacé à chaque usage) | jeton d'accès (mémoire, ≤ 1 h) [P] ; code d'autorisation ; vérificateur PKCE ; **mot de passe** | l'administrateur de GLPI (déclare le client, donne identifiant et secret) ; la personne (se connecte dans son navigateur) |

- **Forme de coffre de la voie historique** : sur le modèle de `key-token.ts` (une seule entrée, valeur `project-os/glpi-cle` v1 portant
  la clé et le jeton d'application facultatif ; refus lisibles sans citer de valeur ; plancher de 4 caractères ; caractères envoyables
  dans un en-tête ; `secretsToMask` rend chaque partie). **Pas** la forme `key-token` elle-même : son en-tête `OAuth …` est propre à
  Trello, et un secret d'une forme ne doit jamais être envoyé par l'autre.
- **Forme de coffre de la voie v2** : `OAuthRecord` v2 de `oauth-store.ts` (l. 54-66 : `apiOrigin`, `tokenOrigin`, `clientId`,
  jetons), lu **seulement** pour la même application et les mêmes origines (`readOAuthRecord`) ; plus le secret du client [P :
  champ ajouté à l'enregistrement, ou seconde partie d'une entrée unique, à trancher en E7-0]. Le jeton d'accès n'est **pas** gardé
  [P] : chaque lecture renouvelle (rotation) ; le nouveau jeton de renouvellement est **écrit au coffre avant** toute lecture ; écriture
  impossible ou `invalid_grant` → « reconnexion nécessaire », rien d'autre. Garder aussi le jeton d'accès (comme Microsoft 365)
  épargnerait des renouvellements, au prix d'un secret de plus : écarté par défaut.
- **Contrat de saisie** (`connectors.setSecret`, `contracts/api/connectors.ts` l. 326-331) : noms de champs neufs pour la clé d'accès
  distant, le jeton d'application, l'identifiant et le secret du client [P, règle de nommage des secrets de `capture.ts`] ; genres
  d'authentification neufs dans `WEBDAV_AUTHS` (l. 137) : `glpi-cle` et `oauth2-client` [P, noms à confirmer]. **Aucun repli** : une
  connexion dont le coffre ne porte pas la forme de sa voie est refusée avant tout envoi.
- **Effacement** : effacer l'entrée efface tout ; pour la v2, révocation non disponible (GLPI ne déclare pas de point de révocation
  dans la doc lue [H]) : l'effacement local suffit et le guide dit comment retirer la session côté GLPI (onglet « Sessions » des
  clients OAuth, GLPI 12.0.0 [V]).
- **Mot de passe d'une personne** : jamais gardé par défaut. L'octroi par mot de passe l'exigerait au moins en transit : **question au
  propriétaire Q-T7-1** (§ 9).

## 6. Moteur : écarts et réemploi

### 6.1 Écarts (suite de E1 à E6 de `CONN-GLPI.md`)

| # | Écart | Où | Traité par |
|---|---|---|---|
| E1, E2, E3, E4 | Ouverture et fermeture de session, `user_token`, `App-Token`, `Session-Token` | `descriptor.ts`, `remote.ts` (`headers` l. 51-71), `sources/rest.ts` | § 4.2, E7-1 |
| E5 | Pagination `range` et `Content-Range` | `paging.ts` | § 4.4, E7-0 et E7-1 |
| E6 | `oauth2` refusé ; OAuth propre à Microsoft 365 | `descriptor.ts` l. 99-103, `oauth.ts` | § 4.3, § 6.2, E7-2 |
| **E7** | `206` refusé (`res.status !== 200`) | `sources/rest.ts` l. 229, 263 | § 4.4 |
| **E8** | Point de jetons sans `client_secret` (échange et renouvellement) ; adresse de retour `localhost` pour M365 | `oauth.ts` l. 112-145, 279-282 ; `microsoft/service.ts` l. 242 | § 6.2 |
| **E9** | Un seul secret du coffre passe à l'échange ; aucun secret produit pendant la lecture (jeton de session, jeton d'accès renouvelé) | `exchangeTyped` (`remote.ts` l. 167-199), `SourceReadContext` | E7-1, E7-2 : un « accès » ouvert avant la lecture et fermé après, qui fournit les en-têtes |
| **E10** | Variante choisie par connexion | `remoteConfigSchema`, `usable.ts`, `sourceValuesProblem` | § 4.1, E7-0 |

### 6.2 Réemploi d'OAuth (`oauth.ts`, `oauth-browser.ts`, `oauth-store.ts`)

- `startAuthorization` : **réemployable** — boucle locale sur 127.0.0.1, port libre, `state` comparé en temps constant, PKCE S256
  (accepté par GLPI pour un client confidentiel [V]), échéance 5 min, un seul passage. À **ajouter** : le `client_secret` dans la
  demande de jeton (corps `application/x-www-form-urlencoded`), **jamais** dans l'adresse d'autorisation ; `redirect.host` =
  **`127.0.0.1`** (déjà permis par le type, l. 36) et un chemin fixe, car GLPI ne compare sans le port que `127.0.0.1` et `[::1]`
  [V]. `response_mode=query` : sans effet attendu [H, à essayer sur serveur simulé seulement].
- `refreshTokens` : à étendre du même `client_secret` (GLPI l'exige, § 1.4) ; rotation déjà gérée (le jeton rendu remplace l'ancien).
- `tokenRequest` : contrôle `token_type: Bearer` et `expires_in` compatible avec GLPI [V] ; messages déjà bornés et masqués ; le
  secret du client est à ajouter aux secrets masqués.
- `oauth-browser.ts` : réemployable tel quel ; tant que l'interface du navigateur n'est pas installée (demande M365-D1), l'adresse est
  montrée à la personne, qui l'ouvre ou la copie (comportement existant, l. 1-9).
- `oauth-store.ts` : `OAuthRecord` v2 et lecture liée réemployables ; ajout du secret du client (§ 5).
- `revokeToken` : non employé (aucun point de révocation lu [H]).

## 7. Serveurs simulés et essais rouges — **décrits pour l'étape 1, aucun fichier créé**

### 7.1 Serveurs simulés (écrits d'après la documentation, sans une ligne de GLPI)

Sur le modèle de `tests/helpers/simulated/rest-profiles/*.ts` :

- **GLPI 10, historique** : `initSession` (`user_token` ; `App-Token` exigé ou non selon un réglage ; connexion par clé désactivable),
  `Session-Token` exigé partout ailleurs, `killSession` (compteur de sessions ouvertes), `Ticket/` avec `range`, `Content-Range`,
  `206`, `400 ERROR_RANGE_EXCEED_TOTAL`, session expirée (401), redirection vers une autre origine.
- **GLPI 12, historique** : le même, aussi sous `api.php/v1/`.
- **GLPI 12, v2** : `api.php/` (versions 1, 2.3, 3.0), `authorize` (redirection vers l'adresse de retour avec `code` et `state` ;
  adresse de retour comparée sans le port pour `127.0.0.1` seulement), `token` (secret du client exigé ; `authorization_code` et
  `refresh_token` ; rotation : l'ancien jeton de renouvellement refusé après usage), `Assistance/Ticket` avec `start`, `limit`,
  `Content-Range`, `206`, total nul `0--1/0` ; réglage « API de haut niveau désactivée ».
- **GLPI 11, v2** : versions 2.0 à 2.3, pas de v3.

### 7.2 Essais rouges d'abord (défaut nommé pour chacun)

Intégration (serveurs simulés) :
1. Lecture historique sans `Session-Token` renvoyé → défaut « jeton de session non renvoyé ».
2. `killSession` absent après un échec en cours de lecture → « session laissée ouverte ».
3. Jeton de session, clé, jeton d'application, secret du client ou jeton de renouvellement présent dans un message, la trace,
   l'historique, l'espace ou une sauvegarde → « fuite d'un secret ».
4. Ouverture de session ou point de jetons sur une autre origine, ou redirection suivie → « secret envoyé ailleurs » (aucune requête
   ne doit partir).
5. `user_token` envoyé à une autre adresse que `initSession` → « clé envoyée sans besoin ».
6. `App-Token` absent alors qu'exigé → refus lisible nommant le réglage.
7. Réponse `206` traitée comme une erreur → « E7 ».
8. Deuxième page ignorée ; début au-delà du total demandé → « pagination ».
9. `Content-Range` illisible avec des tickets → « fin supposée » (doit être un motif).
10. Total annoncé > 5 000 → refus dès la première page.
11. v2 : `client_secret` dans l'adresse d'autorisation → « secret dans une adresse ».
12. v2 : nouveau jeton de renouvellement non écrit au coffre → deuxième lecture refusée (« rotation perdue »).
13. v2 : échec 401 ou `invalid_grant` suivi d'un essai par la voie historique → « repli silencieux ».
14. Détection envoyant un en-tête d'authentification ou un cookie → « secret pendant la détection » ; adresse rendue par `api.php/`
    suivie → « adresse de GLPI suivie ».
15. Adresse de retour en `localhost` → refus du serveur simulé (« boucle locale non reconnue par GLPI »).
16. Colonnes de personnes (demandeur, technicien, groupe, rédacteur) et texte libre (`content`) reliés par défaut → « données
    personnelles » (même règle que T6, choix de la coordination).

Unit-web : choix de la voie, détection qui ne fait que présélectionner, champs de secrets de chaque voie, aucun secret réaffiché.
E2E : branchement historique de bout en bout sur GLPI 10 simulé ; branchement v2 sur GLPI 12 simulé avec adresse d'autorisation
ouverte par l'essai ; changement de voie par la personne avec correspondances gardées.
**Mutations** : `206` refusé ; `finally` de fermeture retiré ; contrôle d'origine du point de jetons retiré ; `client_secret` retiré
du renouvellement ; repli vers l'historique ajouté.

## 8. Découpage en tranches [P] — tailles [H] en unités de la fiche CF (comme `CONN-GLPI.md`)

Ordre : **contrat d'abord, un seul responsable du contrat**, puis les voies l'une après l'autre (elles touchent les mêmes fichiers
du moteur). Toutes de **niveau 3** (secrets). Toutes : `check-overlaps` statique au début et à la fin, typecheck, `lint:boundaries`,
vitest par fichier, construction, e2e ciblés.

| Tranche | Contenu | Fichiers principaux | Taille [H] |
|---|---|---|---|
| **E7-0 — contrat** (seul responsable du contrat) | Schéma : `variants`, blocs `session` et `oauth`, genre `content-range`, `206` ; `remote.source.variant` ; genres d'authentification et champs de `setSecret` ; essais unitaires du schéma (refus compris) ; ligne de `docs/CONTRACTS.md` écrite par la coordination | `src/core/connectors/descriptor.ts`, `src/core/connectors/paging.ts`, `src/core/contracts/api/connectors.ts`, `tests/unit/connectors-*.test.ts` | 0,4 à 0,6 |
| **E7-1 — voie historique** (9.5 → 12) | Forme de coffre `glpi-cle` ; accès ouvert et fermé autour de la lecture et du test ; pagination `range-param` ; descripteur `glpi` (variante `historique`) et entrée de catalogue « simulé » ; serveurs simulés GLPI 10 et 12 historiques ; essais 1-10, 14, 16 | `src/core/connectors/glpi-cle.ts` (nouveau), `remote.ts`, `sources/rest.ts`, `usable.ts`, `descriptors/glpi.ts`, `catalog/glpi.ts`, formulaire des sources | 0,8 à 1,2 |
| **E7-2 — voie v2** (11, 12) | `client_secret` et `127.0.0.1` dans `oauth.ts` ; enregistrement au coffre ; renouvellement avant lecture ; pagination `start-limit` ; variante `v2` ; serveurs simulés GLPI 11 et 12 v2 ; essais 3, 4, 11-13, 15 | `oauth.ts`, `oauth-store.ts`, `remote.ts`, `sources/rest.ts`, `descriptors/glpi.ts`, formulaire | 1,0 à 1,5 |
| **E7-3 — choix et guide** | Détection sans secret, choix de la voie à l'écran, guide 12 (réglages à demander à l'administrateur de GLPI), catalogue | formulaire, `docs/guide/12-connecteurs-assistants.md` | 0,3 à 0,5 |

- Ordre proposé : E7-0, puis **E7-2 d'abord si Q-T7-1 est répondue** (méthode de la dernière version, lecture de D-284), sinon
  **E7-1 d'abord** (aucune question ouverte, couvre aussi GLPI 12) ; E7-3 en dernier. Total [H] : 2,5 à 3,8 unités.
- Statut visé à la fin : « testé sur serveur simulé » ; **recette sur un vrai GLPI à faire par le propriétaire** (version installée
  inconnue, D-284 ; aucun vrai serveur ni compte dans les sessions).
- Fichiers à attribuer par la coordination au moment A de l'étape 1 (le formulaire, `usable.ts` et `oauth*.ts` ont peut-être d'autres
  responsables : contrôle des chevauchements à refaire).

## 9. Licences

- **Aucune bibliothèque ajoutée** : HTTP, `node:crypto` et `node:http` suffisent (déjà employés par `remote.ts` et `oauth.ts`).
- GLPI : **GPL v3** pour 10, 11, 12 (`LICENSE`) et **GPL v2** pour 9.5 (`COPYING.txt`) [V]. GLPI n'est qu'un serveur appelé par
  HTTP ; **aucune ligne** de son code n'entre dans le produit ni dans les essais ; les serveurs simulés sont écrits d'après la
  documentation des échanges.
- `thephpleague/oauth2-server` (MIT) : **lu** pour connaître la règle de l'adresse de retour, **pas** employé.

## 10. Questions au propriétaire et points ouverts

**Q-T7-1 [Q] — Comment une personne se connecte-t-elle à GLPI 11 ou 12 (voie v2) ?** La v2 n'offre que deux façons qui
désignent une personne : par le navigateur, ou par son mot de passe GLPI.

1. **Par la page de GLPI dans le navigateur (Recommandé)**. Exemple : Camille, technicienne, branche GLPI dans Project OS ; la page
   de connexion de GLPI s'ouvre dans son navigateur ; elle s'identifie comme d'habitude (double authentification comprise) et
   accepte « Project OS » ; Project OS **ne voit jamais son mot de passe** et garde un jeton de renouvellement valable un mois,
   remplacé à chaque lecture. Si Camille ne lit rien pendant un mois, elle se reconnecte. Demande à l'administrateur de GLPI de
   déclarer une fois « Project OS » comme client (voir Q-T7-2).
2. **Mot de passe tapé à chaque branchement, jamais gardé**. Exemple : Bruno tape son mot de passe GLPI dans Project OS ; il part une
   fois vers GLPI, puis est oublié ; seul le jeton de renouvellement est gardé. Le mot de passe passe par Project OS ; incompatible
   avec une double authentification [H].
3. **Mot de passe gardé dans le coffre**. Exemple : le mot de passe de Bruno reste sur le poste pour se reconnecter seul. Déconseillé :
   le coffre garderait le mot de passe d'une personne.
4. **Pas de v2 : voie historique seulement** (clé d'accès distant), y compris pour GLPI 11 et 12.

**Q-T7-2 [Q] — L'administrateur de GLPI de la structure peut-il déclarer un client OAuth** (« Setup > OAuth Clients » de la doc
[V], libellé français non relu [H] :
octroi « code d'autorisation », portée `api`, adresse de retour `http://127.0.0.1/project-os-glpi`) et donner son identifiant et
son secret aux postes ? Sinon la voie historique s'impose (clé d'accès distant de chaque personne, API et « connexion par jeton
externe » activées dans l'onglet API de la configuration générale [V], libellés français non relus [H]).

Points ouverts [O] :
- **O-G1** (repris) — version de GLPI installée à la structure : inconnue (D-284) ; la conception n'en dépend plus (deux voies, choix au
  branchement).
- **O-G2** (repris) — réglages de l'API côté GLPI (API activée, connexion par clé, jeton d'application, API de haut niveau, filtre par
  adresse IP du poste).
- **O-T7-3** — v3 (GLPI 12 seulement) : à reprendre quand GLPI annoncera le retrait de la v2 ; la v2 « majeure » reste servie par 12.
- **O-T7-4** — Contrat : `variants` dans un descripteur (proposé) ou deux entrées de catalogue (écarté) : choix de la relecture.
- **O-T7-5** — Forme exacte de `status`, `category` et du paramètre `sort` en v2.3, et champs d'un ticket historique : à lire dans le
  code de GLPI à l'étape 1 (aucune instance).
- **O-T7-6** — Pages de `glpi-project.org` et des documentations `readthedocs` injoignables depuis la session : dates de fin de soutien
  de 9.5 et 10 non lues ; rien dans la conception n'en dépend.

## 11. Vérifications faites

- Lecture du moteur sur `4bff5b1` : `descriptor.ts`, `paging.ts`, `remote.ts`, `sources/rest.ts`, `key-token.ts`, `oauth.ts`,
  `oauth-browser.ts`, `oauth-store.ts`, `contracts/api/connectors.ts` (l. 128-185, 320-345), `usable.ts` (genres d'authentification),
  `microsoft/service.ts` (réglage de l'adresse de retour).
- Sources de GLPI du § 1.1, lues le 2026-12-05 ; deux sites injoignables (O-T7-6) ; aucune instance jointe.
- Recherche de travaux existants : branches distantes `claude/cf-fin-t1`, `t3`, `t4` seulement ; commits citant GLPI : la note T4 et
  D-284 ; aucun code GLPI dans `src/`.
- `node scripts/controle/check-overlaps.mjs --statique --chantier CF-FINALISATION` au début : « aucun chevauchement trouvé ».
- Aucun essai, aucune construction : aucun code écrit (étape 0).
