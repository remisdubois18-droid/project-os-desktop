# Connecteurs : outils prioritaires (tranche CF-C)

Tenu par la coordination. Créé le 2026-10-19 (tour 1), repris le même jour (tours 2, 3 et 4). Tranche documentaire CF-C de la fiche
`docs/conception/propositions-2026-10-17/connecteurs-familles.md` (§3.3, l. 2417-2442 ; CF1b : l. 2505-2511 ; CF2 : l. 2513-2514). **Aucun code n'est écrit ni modifié.**

## 0. Statut et lecture

- **Décision du propriétaire, confirmée** (`docs/DECISIONS.md`, arbitrages du 18 octobre 2026, l. 126) : D-CF-2 et D-CF-3 : « Livrer d'abord
  les connecteurs des outils les plus utilisés (choix laissé à la coordination, sur des données d'usage publiques), et permettre d'en
  ajouter facilement de spécifiques (D-CF-10). »
- **Les choix de ce document sont des choix [C]** : choix réversible de la coordination, pas du propriétaire. Ils ne sont pas une
  décision du propriétaire et ne valent pas validation métier.
- **Limite de vérification, à lire avant tout le reste.** Lors de cette rédaction (2026-10-19), l'outil de lecture de pages de
  l'environnement n'a pu résoudre aucun nom de domaine (erreur DNS, y compris pour `survey.stackoverflow.co`, `dev.to` et
  `stackoverflow.blog`) ; seul un moteur de recherche renvoyant des extraits a répondu. **Aucune page primaire n'a donc été ouverte.**
  Chaque affirmation sur un produit tiers ci-dessous cite l'adresse de la source et sa date de consultation, et porte la mention de ce
  qui a réellement été lu : **« extrait »** (texte d'un résultat de recherche, page non ouverte) ou **« reprise »** (fait déjà écrit
  dans l'annexe F de la fiche, consulté le 2026-10-16, non relu ici). Une affirmation sans source dans ce document est marquée **[H]**
  (hypothèse) ou **[À lire au lot]**. Aucun chiffre n'est donné de mémoire.
- Conséquence : le classement du §2 repose sur des chiffres lus dans des **sources secondaires**. Le choix est donc **provisoire** jusqu'à
  la relecture des pages primaires (point ouvert O-1, §9) ; il n'engage **aucune construction avant cela**, CF1b comprise (O-1, §9). Le coût d'un changement d'outil
  resterait faible (un descripteur par outil, fiche §3.3 CF2), mais la relecture passe d'abord.

## 1. Critères de départage (écrits d'avance, fiche §3.3)

1. API documentée et stable.
2. Authentification possible par jeton (OAuth reste D-CF-4 = B : chaque organisation enregistre sa propre application).
3. Licence et conditions de l'API.
4. Un profil simulé réaliste écrivable d'après la documentation.

**Non retenu comme critère** : l'hébergeabilité du logiciel par l'équipe (D-CF-1 A). Les outils les plus utilisés peuvent être
propriétaires ; CF-W dit, outil par outil, si l'écriture est possible. Le critère 3 n'a pu être lu à la source pour aucun outil
(conditions d'API non ouvertes) : **[À lire au lot]** avant d'écrire le descripteur ; il ne départage aucun choix ci-dessous.

Application aux candidats (tour 2) : les critères 1 à 4 sont évalués outil par outil au §3.1, avec ce qui a été lu et ce qui ne l'a pas été.

## 2. Données d'usage publiques consultées

Toutes consultées le **2026-10-19**, par moteur de recherche (« extrait »). Pages primaires non ouvertes.

**Édition 2026 de l'enquête (U0).** Les résultats 2026 sont publiés depuis le 2026-10-06 (<https://stackoverflow.blog/2026/10/06/the-results-of-the-2026-developer-survey-are-here/>,
extrait ; environ 30 900 réponses valides, 169 pays, relayé par IT Brief, 2026-10-06). Les extraits sur l'IA, les éditeurs et les bases de données (assistants de code 65,9 %, éditeur VS Code 70,9 % ; <https://visualstudiomagazine.com/articles/2026/10/06/stack-overflow-2026-survey-vs-code-leads-visual-studio-takes-third.aspx> et IT Brief) ne concernent pas nos outils. **Tour 4 :** le chiffre PostgreSQL 57,8 % du tour 2 est retiré : introuvable (recherche « Stack Overflow Developer Survey 2026 PostgreSQL 57.8% », 2026-10-19) ; il n'avait aucun effet sur le choix.
**Corrigé au tour 3 :** une recherche du 2026-10-19 sur « Knowledge Management Tools » renvoie, depuis <https://survey.stackoverflow.co/2026/technology/data> (extrait du moteur, page non ouverte : DNS),
un tableau 2026 : **Confluence 55,2 % (5 048 répondants), Google Workspace/Drive/Docs 41,1 %, Microsoft SharePoint 32,0 %, Notion 18,6 %, Stack Internal 7,0 %** ; 62,0 % des répondants disent utiliser une
plateforme de gestion des connaissances comme un wiki (U0b). Une page <https://survey.stackoverflow.co/2026/knowledge/data> (« Knowledge data 2026 ») est aussi renvoyée, sans extrait lu. L'énoncé du tour 2 (« aucun pourcentage 2026 pour Confluence ou Notion »)
était donc inexact. **Non trouvé :** aucun pourcentage 2026 pour GitHub, Jira, GitLab ou Trello (recherches faites : « Stack Overflow Developer Survey 2026 » avec ces outils, 2026-10-19 ; seul le tableau Connaissance a été renvoyé) ; on ne sait pas si la rubrique « documentation et collaboration » existe encore
en 2026. Pour la famille Développement et la Gestion de projet, le classement repose donc **sur les éditions 2025 et 2024**, plus anciennes que la plus récente ; pour la Connaissance, il s'appuie sur 2026 (U0b). O-1 (§9) impose de lire les pages 2026 avant toute construction.

| Réf. | Donnée | Source (lien) | Lecture |
|---|---|---|---|
| U0b | Édition 2026, « Knowledge Management Tools » : Confluence 55,2 % (5 048), Google Workspace/Drive/Docs 41,1 %, SharePoint 32,0 %, Notion 18,6 %, Stack Internal 7,0 % ; 62,0 % utilisent une plateforme de connaissances | <https://survey.stackoverflow.co/2026/technology/data> | extrait du moteur, page non ouverte ; population : répondants à cette question [H] |
| U1 | Stack Overflow Developer Survey 2025, « documentation et collaboration » : GitHub 81,1 %, Jira 46,4 %, GitLab 35,6 %, Confluence 32,8 %, Trello 13,7 % | <https://dev.to/davidshq/thoughts-on-stackoverflow-2025-developer-survey-part-1-3d5o> (reprise des tableaux de l'enquête) ; enquête : <https://survey.stackoverflow.co/2025/technology> | extrait, secondaire |
| U2 | Même enquête : GitHub devant Jira (81 %, 46 %, GitLab 36 %) ; GitHub dépasse Jira comme outil de collaboration le plus **désiré** (souhait, non usage) | Pourcentages : <https://itbrief.com.au/story/developers-adopt-ai-tools-but-trust-issues-persist-survey-finds> (extrait du 2026-10-19 : « documentation et collaboration », GitHub 81 %, Jira 46 %, GitLab 36 % ; l'extrait ne dit pas si la mesure est l'usage seul). Fait « le plus désiré » seul : <https://appdevelopermagazine.com/stack-overflow-2025-developer-survey/> (extrait ; **tour 4 :** mes recherches n'y retrouvent pas les pourcentages, ils ne lui sont plus attribués) | extrait, secondaire ; confirme l'ordre de U1 (dev.to : 81,1 / 46,4 / 35,6) |
| U3 | **Retirée au tour 2, motifs corrigés au tour 3.** Le tour 1 citait « Confluence 32,4 % l'année précédente ». Le billet <https://stackoverflow.blog/2026/10/01/a-look-back-before-we-look-forward-a-developer-survey-retrospective/> existe (relevé de la relecture, extrait : « Trello usage contracted from 29.6% down to 13.7%, while Jira remained remarkably consistent at 46.4% in 2025 compared to 47.7% in 2020 » ; non retrouvé par ma recherche du 2026-10-19, qui ne renvoie que <https://stackoverflow.blog/dev-survey>, sans chiffre). Le 32,4 % vaut pour 2020, non pour l'année précédente, et ne contredit pas U5. Le chiffre Confluence de U3 n'est pas repris ; la relecture du tour 3 signale aussi un billet du 2026-09-30 du même blog (« getting-ready-for-2026-results ») portant les chiffres Jira, Trello et Confluence 2020 : on ne sait pas lequel des deux billets porte l'extrait [H] ; l'extrait de la relecture est cité comme tel, sans confirmation personnelle. | — | non confirmé par ma recherche ; extrait rapporté par la relecture |
| U4 | Même enquête : **Notion n'a pas de pourcentage d'usage global dans les extraits obtenus** ; la page de l'enquête ne donne qu'une comparaison de sous-groupes (développeurs professionnels qui utilisent l'IA, 19 % contre 17 % pour l'ensemble des développeurs professionnels) | <https://survey.stackoverflow.co/2025/technology> | extrait ; **ne permet pas de classer Notion** ; lecture du sens des 19 % et 17 % : [H] |
| U5 | Enquête 2024, outils asynchrones : Jira 57,5 % (52,37 % en 2023), Confluence 35,3 % (34,16 % en 2023) ; autre ligne de la même source : Trello 18,9 %, Notion 18,1 % **[H : non confirmés, voir limites]** | <https://www.getint.io/blog/stack-overflow-developer-survey-2024-jira-leads-the-way> | extrait, secondaire ; **la rubrique diffère de celle de 2025** (U1) : ne pas mélanger les deux années |

Limites de ces données [P] :

- Population : développeurs répondant à l'enquête de Stack Overflow, pas des équipes de gestion de projet de toute nature ni des
  administrations. Aucune donnée d'usage n'a été consultée sur **Planner** ni sur **Google Agenda** (les deux premières ressources de CF6, §6). U0b mesure Google Workspace/Drive/Docs et SharePoint comme outils de gestion des connaissances, ce qui est une autre ressource, hors CF6 v1 (§5).
- Aucun chiffre n'a été consulté pour les outils non cités ci-dessus (Azure DevOps, Linear, Asana, etc.) : **ils ne sont ni écartés
  ni retenus faute de donnée**, pas par choix. [À lire au lot de relecture, O-1.]
- Deux rubriques différentes (2024 : outils asynchrones ; 2025 : documentation et collaboration) : l'ordre relatif est cohérent
  (Jira devant Confluence, GitHub très au-dessus) mais les pourcentages ne se comparent pas d'une année à l'autre ; **aucun argument de stabilité d'une année à l'autre
  n'est donc tiré de ces chiffres** (retiré au tour 2).
- Non confirmés au 2026-10-19 : Trello 18,9 % et Notion 18,1 % en 2024 (absents des extraits getint obtenus ; U5 les porte, **[H]**) ; le classement de Trello dans la
  rubrique « documentation et collaboration » de 2025 (un résumé le place en « gestion de projet ») : le 13,7 % de U1 est à relire à la source. Un extrait rapporté par la relecture (blog officiel, 2026-10-01, U3) donne Jira 46,4 % en 2025 et Trello 13,7 %, en accord avec U1 ; je ne l'ai pas retrouvé moi-même.
- Notion : 16,5 % en 2025 dans une reprise secondaire (<https://dev.to/davidshq/thoughts-on-stackoverflow-2025-developer-survey-part-1-3d5o>, extrait du 2026-10-19, rubrique non précisée [H]) ; ne pas l'utiliser pour classer.

## 3. Famille Développement (tickets d'une forge)

Cible : tranche CF1b (premier descripteur de forge, lecture seule par défaut, D-CF-5), puis CF7 (Git en lecture des références, facultative).
Entrée de catalogue actuelle : `src/core/connectors/catalog.ts:106` (`github-gitlab`, « conçu », `evidence: null`).
L'en-tête Bearer d'un jeton est déjà construit par `remote.ts:55-58` ; **mais** `REMOTE_KINDS` ne connaît que `webdav` et `caldav`
(`src/core/contracts/api/connectors.ts:129`) : la source REST n'existe qu'avec CF1a, et rien de ce document ne la suppose construite.

| Candidat | Usage (U1) | API et jeton (extrait) | Pagination (extrait) |
|---|---|---|---|
| **GitHub** | 81,1 % | `GET /repos/{owner}/{repo}/issues` (exemple de la page de pagination, 30 résultats par défaut) ; limite principale de 60 requêtes par heure sans authentification, liée à l'adresse IP, et 5 000 par heure avec un jeton d'accès personnel ou OAuth au nom d'un utilisateur (<https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api>, 2026-10-19, extrait du moteur, page non ouverte) ; limites secondaires distinctes. **Correction du tour 3 :** ces faits n'étaient pas dans l'annexe F de la fiche (qui ne cite que Google, MC786329, Jira, Confluence v2 et GitLab) ; ils sont maintenant portés par ces extraits. Pages lucidworks et github-action-toolkit : retirées | `per_page` (défaut 30 ; **maximum 100** d'après l'extrait de <https://docs.github.com/en/enterprise-server@3.14/rest/issues/issues>, 2026-10-19, page des tickets assignés à l'utilisateur authentifié, miroir Enterprise Server ; pour « tickets d'un dépôt » sur github.com : [H]) ; en-tête `Link` portant `rel="next"` et `rel="last"`, avec `page`, `before`/`after` ou `since` selon le point d'accès (<https://docs.github.com/en/rest/using-the-rest-api/using-pagination-in-the-rest-api>, 2026-10-19, extrait) ; paramètre `page` des tickets : repris du même extrait (« page: numéro de page ») |
| GitLab | 35,6 % | En-tête `PRIVATE-TOKEN` (exemple de la demande de fusion <https://gitlab.com/gitlab-org/gitlab/-/merge_requests/199887/>, 2026-10-19, extrait ; l'extrait de la page de documentation n'a pas repris cet en-tête : [H] pour la page) ; autorisation par appareil depuis la version 17.1, reprise de l'annexe F (<https://docs.gitlab.com/api/oauth2>, 2026-10-16) | Pagination par jeu de clés sur `GET /projects/:id/issues`, repli sur le décalage pour les tris non gérés (demande de fusion 199887). **Tour 4 : livré.** La documentation (<https://docs.gitlab.com/api/issues/> et <https://docs.gitlab.com/api/rest/>, 2026-10-19, extraits du moteur) indique la pagination par jeu de clés de la liste des tickets d'un projet « introduite dans GitLab 18.3 », avec tris `created_at`, `updated_at`, `title`, `id`, `weight`, `due_date`, `relative_position` |

**Retenu [C] : GitHub (tickets d'un dépôt)** pour CF1b. **GitLab : sous-lot de CF2** (rang dans CF2 : §7).
Raisons : usage le plus élevé de la famille (U1, U2) ; authentification par jeton d'accès simple, dont l'en-tête Bearer est déjà construit par `remote.ts:55-58`, sans attendre l'OAuth de CF5 (la source REST elle-même vient de CF1a) ; pagination par en-tête `Link` d'après la page de pagination de GitHub (extrait du 2026-10-19, voir tableau).
**Tour 4 :** les points d'accès « Issues » de GitHub renvoient à la fois tickets et demandes de fusion, qu'on distingue par la clé `pull_request` ; l'identifiant d'une demande de fusion y est un identifiant de ticket (extrait de docs.github.com/…/rest/issues/issues, miroirs Enterprise, 2026-10-19). Le descripteur devra donc filtrer. Restent **[À lire au lot]** : la page github.com de « liste des tickets d'un dépôt » elle-même ; conditions
d'utilisation de l'API (critère 3) ; en-têtes de limite.

### 3.1 Critères 1 à 4 appliqués (tour 2)

Lecture : « lu » = présent dans un extrait ou une reprise de l'annexe F ; « non lu » = à lire au lot. Le critère 3 (licence et conditions) est non lu pour **tous** les outils
de ce document (O-2). Le critère 4 est évalué par ce qu'un profil simulé exigerait et que les extraits décrivent ; la forme exacte des réponses (champs) n'a
été lue pour aucun outil : **[H]** pour chaque cellule « 4 ».

| Outil | 1 API documentée et stable | 2 Jeton | 3 Licence | 4 Profil simulé écrivable d'après la documentation |
|---|---|---|---|---|
| GitHub | lu en extrait (docs.github.com : limites, en-tête `Link`) ; point d'accès des tickets : exemple de la page de pagination | lu en extrait (jeton personnel ou OAuth) | non lu | oui pour authentification, pagination, limites ; champs non lus [H] ; mélange avec les demandes de fusion : lu en extrait (clé `pull_request`) |
| GitLab | lu (docs.gitlab.com, extraits : pagination par jeu de clés depuis 18.3) | lu (`PRIVATE-TOKEN`, demande de fusion 199887) | non lu | oui pour authentification et pagination ; champs non lus [H] |
| Jira Cloud | lu (annexe F, `nextPageToken`) | lu (courriel et jeton, Elastic) | non lu | oui pour authentification et pagination ; champs non lus [H] |
| Trello | lu en partie (limites de débit) | lu : clé et jeton en paramètres (iru) **ou** en-tête `Authorization: OAuth oauth_consumer_key="…", oauth_token="…"` (guide officiel, extrait, voir §4) ; expiration à 30 jours : non confirmée | non lu | partiel : pagination non lue [H] |
| Confluence Cloud | lu (REST v2, limites) | lu (jeton d'API, authentification de base) | non lu | partiel : point de création et identifiant d'espace non lus [H] |
| Notion | lu en extrait (3 requêtes par seconde en moyenne, par connexion, developers.notion.com, 2026-10-19) | lu (jeton d'intégration) | non lu | partiel : partage explicite par page à simuler ; champs non lus [H] |

## 4. Famille Gestion de projet par API (tickets et tâches)

Cible : la fiche couvre cette famille dans CF1b par le rang combiné de la forge (`alsoFamilies`, fiche l. 2506 ; §2.8, l. 1009), ce qui ne livre **aucun connecteur
Jira ni Trello** ; l'outil propre de la famille est livré en CF2 (ordre unique au §7). Entrées de catalogue : `catalog.ts:104` (`jira`), `catalog.ts:105` (`trello`).

| Candidat | Usage | API et authentification | Pagination |
|---|---|---|---|
| **Jira Cloud** | 46,4 % (U1) ; 57,5 % outils asynchrones en 2024 (U5) | authentification de base courriel et jeton d'API sur `/rest/api/3/` ([Elastic](https://www.elastic.co/docs/reference/kibana/connectors-kibana/jira-cloud-action-type), 2026-10-19, extrait ; la page zuplo citée au tour 1 n'a pas été retrouvée, seule une reprise sur dev.to l'a été : retirée) | `GET /rest/api/3/search/jql`, jeton `nextPageToken` (annexe F, fiche l. 3097) ; `isLast` : [H] (source resumelens retirée) ; reprise de l'annexe F (<https://confluence.atlassian.com/display/JIRAKB/Run+JQL+search+query+using+Jira+Cloud+REST+API>, 2026-10-16) |
| Trello | 13,7 % (U1) | clé d'application et jeton passés en paramètres de requête ; jetons pouvant expirer après 30 jours **[H : non confirmé]** ; 300 requêtes par 10 s par clé et 100 par 10 s par jeton, sources en désaccord sur la portée ([iru](https://docs.iru.com/en/compliance/sources/trello-source), [rollout](https://rollout.com/integration-guides/trello/api-essentials), 2026-10-19, extraits) | non lu |

**Retenu [C] : Jira Cloud** (premier sous-lot de CF2, après CF1b). **Trello : sous-lot ultérieur de CF2**, rang inférieur (U1).
Raisons : usage 3,4 fois celui de Trello d'après U1 (46,4 / 13,7) ; authentification de base par jeton d'API, que `remote.ts:51-54` sait déjà produire (en-tête `Basic`, identifiant et secret du coffre) ; pagination par jeton de page. Limite : Jira Server et Data Center ne sont pas étudiés ici [À lire au lot].
**Corrigé au tour 4 :** les deux lectures ne s'opposent pas. Le guide officiel d'autorisation (<https://developer.atlassian.com/cloud/trello/guides/rest-api/authorization>, 2026-10-19, extrait du moteur, page non ouverte) dit que l'API accepte la clé et le jeton en paramètres `key` et `token` (méthode la plus simple) **et aussi** en en-tête `Authorization: OAuth oauth_consumer_key="{clé}", oauth_token="{jeton}"`. L'hypothèse de la fiche (§2.4, l. 939-940) est donc étayée par cet extrait. Le secret n'a pas à figurer dans l'adresse : le descripteur peut utiliser l'en-tête (un secret dans l'adresse reste à écarter des traces). Ce que l'extrait n'établit pas : que `remote.ts` produise cette forme d'en-tête (il ne connaît que `basic` et `bearer`, `remote.ts:50-58`) ; c'est une pièce à ajouter par CF1a [H].

## 5. Famille Connaissance (publication vers un wiki, CF4)

Cible : CF4, publication page par page, publication seule (D-CF-5, D-CF-8 = B). Entrée de catalogue : `catalog.ts:107` (`confluence-notion`).

| Candidat | Usage | API et authentification | Remarques |
|---|---|---|---|
| **Confluence Cloud** | 55,2 % (U0b, 2026 : parmi les 9 142 répondants interrogés sur les plateformes de connaissances) ; 32,8 % (U1) ; 35,3 % (U5, 2024) : autres questions, populations plus larges, **à ne pas comparer** | l'API REST v2 accepte l'authentification de base ; les applications passent par JWT ou OAuth 2.0 ; **le trafic par jeton d'API n'est pas concerné par le nouveau modèle à points**, il reste soumis aux limites de rafale ; dépassement : HTTP 429, attendre le délai indiqué (<https://developer.atlassian.com/cloud/confluence/rest>, <https://developer.atlassian.com/cloud/confluence/rate-limiting>, 2026-10-19, extraits) | version « actuelle + 1 » et conflit 409 (reprise de l'annexe F, <https://jira.atlassian.com/browse/CONFCLOUD-76640>, 2026-10-16) : compatible avec la détection de modification de D-CF-8 ; le point de création d'une page (identifiant d'espace requis) n'a pas été lu à la source [À lire au lot] |
| Notion | 18,6 % en 2026 (U0b) ; pas de chiffre 2025 retenu (U4) ; 18,1 % en 2024 sur une autre rubrique (U5, [H]) | jeton secret d'intégration interne, ou OAuth pour les intégrations publiques ; l'intégration ne voit que les pages partagées avec elle ; moyenne de 3 requêtes par seconde, **par connexion**, avec rafales tolérées ; au-delà, HTTP 429 `rate_limited` avec en-tête `Retry-After` en secondes ([rollout](https://rollout.com/integration-guides/notion/api-essentials), 2026-10-19, extrait secondaire ; confirmé par <https://developers.notion.com/reference/request-limits>, 2026-10-19, extrait du moteur) ; **corrigé au tour 4 :** la limite n'est pas « par intégration » mais par connexion, et une limite distincte par espace de travail, partagée entre ses connexions et proportionnée au forfait, existe selon mon extrait. La relecture rapporte un extrait de la même page donnant 180 requêtes par minute (forfaits hors Business et Enterprise) et 600 par minute (Business et Enterprise) par connexion : **mes recherches ne l'ont pas retrouvé** (le seul 600 trouvé concerne un autre point d'accès), [H] ; la page resumelens du tour 1 n'a pas été retrouvée : retirée | la taille de la limite dépend du forfait de l'espace de travail (même extrait) ; valeurs par forfait : [H] |

**Autres candidats d'usage élevé en 2026 (U0b), non étudiés comme cibles de publication [C]** : Google Workspace/Drive/Docs (41,1 %) et SharePoint (32,0 %) précèdent Notion (18,6 %) dans le tableau 2026. Ils ne sont pas écartés par un
choix d'usage : SharePoint relève du connecteur Microsoft 365 déjà au catalogue (`catalog.ts:102`, « fichiers OneDrive et SharePoint ») et Google de l'entrée `google` (`catalog.ts:103`), c'est-à-dire de CF6 (CF5 ne fournit que l'OAuth), et la tranche CF4 de la fiche vise un wiki (entrée `confluence-notion`, `catalog.ts:107`). Leur place comme cible de publication de pages n'a pas été étudiée : **[À lire au lot]** et point ouvert O-6.

**Retenu [C] : Confluence Cloud** pour CF4 ; **Notion : sous-lot suivant de CF4** (§7).
Raisons : usage le plus élevé de la famille en 2026 (U0b, 55,2 %, extrait) et en 2025-2024 (U1, U5) ; jeton d'API pour la
publication sans OAuth ; version et conflit 409 déjà notés par la fiche. **Rang de Notion : par adéquation, non par usage.** Notion est le seul second outil que le catalogue nomme avec Confluence (`catalog.ts:107`) ; en 2026 il est
derrière Google Workspace et SharePoint (U0b), ce qui ne le classe pas second par l'usage. Son partage explicite par page est plus protecteur [H]. Si la coordination ou le propriétaire préfère un autre second outil, l'ordre change ici seulement. **Publication seule** : « CF-W dit si l'écriture est possible » : ici, la publication est la fonction
même de CF4 ; la lecture du texte du wiki n'est pas faite (fiche §2.9). Limite : Confluence Data Center non étudié [À lire au lot].

## 6. Microsoft 365 et Google (CF6) : première ressource, type d'objet, voie

Le choix par fournisseur ne repose pas sur un classement d'usage (aucune donnée consultée sur Planner ni sur Google Agenda, §2) mais sur l'adéquation aux objets de Project OS et aux
critères 1 à 4. U0b (SharePoint 32,0 %, Google Workspace/Drive/Docs 41,1 %) mesure les outils de connaissance, non les tâches ni les agendas : Planner (tâche) et l'agenda (événement) restent les premières ressources parce que ce sont les types d'objet que le noyau produit déjà ou que le catalogue liste, et que les fichiers sont hors CF6 v1 (§6, dernière précision) ; ce n'est pas un classement d'usage. Il est donc **plus fragile** que les trois précédents. Entrées de catalogue : `catalog.ts:102` (`microsoft-graph`), `catalog.ts:103` (`google`).
Authentification : OAuth de CF5 pour les deux (D-CF-4 = B).

| Fournisseur | Première ressource [C] | Type d'objet de Project OS | Voie | Faits sourcés |
|---|---|---|---|---|
| **Microsoft 365** | tâches **Planner** d'un plan | tâche (le catalogue liste Planner pour `microsoft-graph`, `catalog.ts:102` ; « tâches, statuts » est la formule de `jira`, `catalog.ts:104`) | API REST Graph, descripteur (CF1a) | `GET /planner/plans/{plan-id}/tasks` ; autorisation déléguée `Tasks.Read` (comptes professionnels ou scolaires) ; **comptes Microsoft personnels non pris en charge** (<https://learn.microsoft.com/en-us/graph/api/planneruser-list-tasks>, <https://learn.microsoft.com/th-th/graph/api/plannerplan-list-tasks?view=graph-rest-1.0>, 2026-10-19, extraits) |
| **Google** | **agenda** (calendrier principal) | événement (`kind: 'event'`, `src/core/connectors/calendar.ts:109`, déjà produit par `planCalendar`) | **CalDAV**, `caldav.ts` existant, sans descripteur REST | le serveur CalDAV de Google exige HTTPS et OAuth 2.0 ; l'authentification de base répond 401 ; point d'entrée `https://apidata.googleusercontent.com/caldav/v2/CALENDAR_ID/user` (<https://developers.google.com/workspace/calendar/caldav>, 2026-10-19, extrait) |

Précisions :

- Pourquoi Planner pour Microsoft : c'est la ressource du catalogue qui correspond au type tâche et réutilise le moteur de descripteur déjà conçu ; l'agenda
  Microsoft passerait par Graph et non par CalDAV, ce qu'aucune source consultée ne contredit ni n'établit [H]. Un second sous-lot pour Microsoft : agenda Graph [H].
- Pourquoi l'agenda pour Google : la voie CalDAV est déjà construite pour les agendas ; la seule pièce manquante serait l'en-tête OAuth **[H : la compatibilité de `caldav.ts` avec le service de Google (principal `/user`, collection `/events`, découverte) n'est pas vérifiée]**. **Écart à traiter
  par CF5/CF6, non par ce document** : `remote.ts:50-58` ne connaît que `basic` et `bearer` avec un secret saisi ; le jeton OAuth renouvelé relève de CF5.
  Le second sous-lot Google : Drive, hors CF6 v1. La fiche écrit « fichiers (WebDAV) » de façon générique (l. 2621) ; que Google Drive soit joignable par WebDAV n'est ni établi ni lu : **la voie Drive reste à établir** (par exemple l'API Drive par descripteur) [H].
- Hors CF6 v1 sauf décision contraire : messages (IMAP avec XOAUTH2, CF5b) et fichiers (WebDAV), comme l'écrit la fiche.
- **Fait pour Q-CF-E** (relevé de l'annexe de relecture, mineur 5, fiche l. 4142) : Microsoft Learn indique que l'authentification de base est désactivée dans tous les
  locataires d'Exchange Online, pour IMAP et POP entre autres, et qu'après le 31 décembre 2022 personne, support Microsoft compris, ne peut la rétablir
  (<https://learn.microsoft.com/nl-nl/exchange/clients-and-mobile-in-exchange-online/deprecation-of-basic-authentication-exchange-online>, 2026-10-19, extrait ;
  l'annonce de 2019 visait le 13 octobre 2020 pour IMAP et POP, sans toucher SMTP AUTH : <https://devblogs.microsoft.com/microsoft365dev/end-of-support-for-basic-authentication-access-to-exchange-online-apis-for-office-365-customers/>,
  extrait). SMTP AUTH suit un calendrier distinct (MC786329, reprise de l'annexe F : fin décembre 2026 par défaut, retrait annoncé au second semestre 2027,
  <https://www.itelio.com/en/microsoft-message-center/MC786329>, 2026-10-16 ; l'extrait du 2026-10-19 porte des dates incohérentes : à revérifier). Pour Google,
  l'annexe F relève l'exigence d'OAuth pour IMAP, SMTP, POP, CalDAV et CardDAV des comptes Workspace depuis le 14 mars 2025
  (<https://knowledge.workspace.google.com/admin/sync/transition-from-less-secure-apps-to-oauth>, 2026-10-16). **Effet sur Q-CF-E** : l'option (b) comprend CF5b (« (b) CF5 et CF5b, CF6 après », fiche l. 2832 ; « CF5 et CF5b à la sortie, CF6 après », `docs/conception/propositions-2026-10-17/DECISIONS_A_PRENDRE.md:830`) ; seule l'option **(c)** (CF5 seule) laisse CF5b de côté, et avec elle une
  messagerie Microsoft 365 ne se connecte pas par mot de passe d'application sur IMAP. Cette phrase est un constat des sources
  ci-dessus ; elle ne favorise aucune option, et la réponse à Q-CF-E reste au propriétaire.

## 7. Tableau de synthèse et ordre des sous-lots

**Ordre unique des descripteurs REST** (les sous-lots de CF2 touchent `catalog.ts` un à la fois, fiche l. 2513-2514) : **CF1b GitHub**, puis **CF2-1 Jira Cloud**, **CF2-2 GitLab**, **CF2-3 Trello**.
Raison : Jira (46,4 %) précède GitLab (35,6 %) en U1, et la famille Gestion de projet n'a, après CF1b, aucun outil propre. CF4 : **Confluence Cloud** puis **Notion**. Un changement de cet ordre se fait ici seulement. [C]

| Famille | Premier | Suivant | Tranche et rang | Sens |
|---|---|---|---|---|
| Développement | GitHub, tickets d'un dépôt (CF1b) | GitLab (CF2-2) | CF1b, CF2 ; CF7 (références Git) | lecture seule par défaut ; écriture : sous-lot REST de CF-W (D-CF-5) |
| Gestion de projet par API | Jira Cloud (CF2-1) | Trello (CF2-3) | CF2 | idem |
| Connaissance | Confluence Cloud | Notion | CF4, dans cet ordre | publication seule (D-CF-5, D-CF-8 = B) |
| Microsoft 365 (CF6) | Planner → tâche, Graph REST | agenda Graph [H] | CF6 | lecture seule |
| Google (CF6) | agenda → événement, CalDAV | Drive (hors CF6 v1 ; voie à établir) [H] | CF6 | lecture seule |

Écriture par outil (CF-W) : **aucune écriture n'est décidée ici.** Que l'écriture soit possible chez GitHub, Jira ou Confluence n'a pas été lu à la source ;
c'est l'affaire des sous-lots d'écriture de CF-W, après CF-C. Les annexes de relecture de la fiche (écriture REST sans perte, pointeurs bornés) touchent CF-W,
pas ce choix : aucun défaut de l'annexe ne change un outil retenu ici, sauf le fait de Q-CF-E repris au §6.

## 8. Ce que ce document n'établit pas

- Aucun usage n'a été mesuré par la coordination ; aucun chiffre ne vient de l'équipe ou du propriétaire (« cette fiche ne fournit aucun chiffre d'usage »).
- Aucune règle métier n'est tirée de ce choix ; il ne vaut ni validation officielle ni décision d'achat.
- Aucun outil n'est « simulé » ni « vérifié » du fait de ce choix : le statut des entrées du catalogue reste « conçu » jusqu'à une preuve exécutée (D-CF-1 A).
- Les noms d'outils sont ceux des produits tiers ; leur citation n'implique aucun partenariat.

## 9. Points ouverts

- **O-1 (à faire avant CF1b, CF2, CF4 ; aucune construction ne part avant)** : rouvrir les pages primaires listées au §2 et aux §3 à 6, **dont les pages de l'édition 2026**
  (<https://survey.stackoverflow.co/2026/technology>, <https://survey.stackoverflow.co/2026/technology/data>, <https://survey.stackoverflow.co/2026/knowledge/data> et <https://stackoverflow.blog/2026/10/06/the-results-of-the-2026-developer-survey-are-here/>) :
  dire si la rubrique « documentation et collaboration » existe encore et ce qu'elle donne ; puis reprendre les pages de 2025 et 2024 depuis un poste qui résout les noms de domaine, remplacer chaque
  « extrait » par la valeur lue, et confirmer ou corriger l'ordre. Si le classement change, ce document change ; aucun code n'est à défaire.
- **O-2** : conditions et licence de chaque API (critère 3), non lues.
- **O-3** : Data Center / Server (Jira, Confluence), non étudiés.
- **O-4** : ligne au registre des décisions : voir le §10 (fichier hors du périmètre de cette tranche).
- **O-6** : place de Google Workspace (41,1 %) et de SharePoint (32,0 %) comme cibles de publication de CF4 (U0b) ; rang de Notion en conséquence ; O-1 relit aussi la rubrique « Knowledge Management Tools » de 2026.
- **O-5** : usage de Planner et de Google Agenda : aucune donnée publique d'usage consultée ; le choix du §6 est un choix d'adéquation. (Les parts de SharePoint et de Google Workspace/Drive/Docs en gestion des connaissances sont dans U0b ; leur place est l'objet de O-6.)

## 10. Ligne proposée pour le registre des décisions (`docs/coordination/REGISTRE_DECISIONS.md`)

À inscrire par la coordination (fichier hors du périmètre de la tranche) :

> **CF-C [C], 2026-10-19** : choix des outils prioritaires par la coordination, sur données d'usage publiques (D-CF-2, D-CF-3) :
> Développement GitHub puis GitLab ; Gestion de projet Jira Cloud puis Trello ; Connaissance Confluence Cloud puis Notion (rang de Notion par adéquation, O-6) ;
> CF6 : Microsoft Planner (tâches, Graph REST) et Google Agenda (événements, CalDAV). Choix réversible, provisoire jusqu'à relecture
> des sources primaires (O-1). Détail et sources : `docs/conception/CONNECTEURS_PRIORITES.md`.

## 11. Réserves de la relecture du tour 4 (2026-10-19), non reprises dans le texte

La relecture adverse du tour 4 a approuvé ce document avec trois groupes de défauts mineurs, inscrits ici pour la prochaine reprise (aucun
ne change un choix) :

1. Trello (§4) : la forme `Authorization: OAuth oauth_consumer_key=…, oauth_token=…` demande aussi une évolution du contrat de descripteur
   partagé de la fiche (`RestSourceDescriptor` n'admet que `bearer`, `basic`, `oauth2` et ses en-têtes fixes ne sont « jamais Authorization »),
   qui a un seul responsable — pas seulement `remote.ts`. Trello reste dernier (CF2-3).
2. GitLab : docs.gitlab.com/api/rest/authentication recommande l'en-tête `PRIVATE-TOKEN` et accepte `Authorization: Bearer` pour un jeton
   personnel (déjà construit par `remote.ts:55-58`) : le [H] peut tomber. La liste des tris de la pagination par curseur ne se trouve que dans
   la demande de fusion 199887, pas dans la page de documentation.
3. Petites incohérences : renvoi « (§6, dernière précision) » qui vise la troisième précision ; « parmi les 9 142 répondants » à porter dans U0b
   avec sa source ; « repris du même extrait » ambigu (ligne GitHub) ; pour O-1, la base de répondants 2026 diffère selon les extraits (16 664
   ou environ 30 900) : noter à quelle population se rapporte chaque chiffre lors de la relecture des pages primaires.

