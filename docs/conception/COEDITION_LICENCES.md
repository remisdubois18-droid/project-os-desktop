# ADR — Licences et coût des services de coédition (tranche T12, D-SD-7)

Statut : **évaluation partielle, approuvée par la relecture adverse du tour 4** (2026-10-19, sans défaut bloquant ni majeur ; réserves mineures au §8). Rédigée le 2026-10-19 par la coordination (tranche `sd-T12`, tour 1 ; reprise aux tours 2, 3 et 4 après relecture).
Aucun code. Cette note ne lève **aucun** service pour T13 : elle dit ce qui est établi, ce qui ne l'est pas, et ce qu'il faut
encore vérifier à la source.

Légende : **[V]** vérifié à une source publique citée (consultée le 2026-10-19) ; **[S]** source secondaire (résultat de
recherche web, extrait d'un tiers ou d'un moteur) à confirmer à la source primaire ; **[N]** non vérifié ; **[H]** hypothèse ;
**[C]** code du dépôt, cité en `fichier:ligne` ; **[P]** proposition de la coordination, non décidée.

## 0. Limite de l'évaluation (à lire d'abord)

Le poste d'exécution n'a joint, le 2026-10-19, que les pages hébergées sur `github.com` (« CONNECT tunnel failed, response
403 » ou « getaddrinfo ENOTFOUND » pour `onlyoffice.com`, `api.onlyoffice.com`, `learn.microsoft.com`, `collaboraoffice.com`,
`collaboraonline.com`, `sdk.collaboraonline.com`). Conséquences :

- les pages officielles de **prix** et les conditions commerciales de Microsoft 365, de Collabora et d'ONLYOFFICE n'ont
  **pas** pu être lues (WebFetch sur `www.onlyoffice.com` : « getaddrinfo ENOTFOUND »). Les seuls chiffres de prix du §3 viennent
  d'**extraits de résultats de recherche web** (WebSearch, 2026-10-19), donc **[S]**, jamais [V] : ils servent d'ordre de
  grandeur, pas de tarif. Recherches faites : « ONLYOFFICE Docs Enterprise Edition price per server connections »,
  « Collabora Online commercial price per user per year Collabora Productivity », « Microsoft 365 Business Standard price per
  user per month Office for the web co-authoring » ; pour la licence et l'éligibilité, restreintes à `learn.microsoft.com` :
  « Microsoft 365 user licenses Cloud Storage Partner Program WOPI editing Office for the web license required » et « Managing
  Microsoft 365 user licenses cloud storage partner program SHAREPOINTWAC edit license » ; pour la voie sur site : « Office
  Online Server end of support December 31 2026 » et « Office Online Server licensing requires Office Professional Plus volume
  license edit documents on-premises WOPI host » ; pour Collabora : « Collabora Online Business 99 users price per user per
  year 20.80 » ;
- les pages GitHub citées sont celles de la branche principale à la date de consultation, sans date de publication par page.
  Têtes relevées par `git ls-remote` le 2026-10-19 : `ONLYOFFICE/server` master `f037d2c42fab6ef627f323bd8f8f73b4f99b0cd0` ;
  `ONLYOFFICE/DocumentServer` master `ef39256f5f058ca8d24ec2bd2cd3ac834b0793e7` ; `CollaboraOnline/online` main
  `b76eddb352f05faa6896e8600f401b2ba13beb26`. Dépôts lus mais non épinglés au tour 3, relevés au tour 4 : `ONLYOFFICE/api.onlyoffice.com` master
  `f3d5102f44e81ed4a46d6c6f3b7ea4c78bb0e791` ; `CollaboraOnline/online.mirror` main `ee249a180e8b9725df1f68906223929e4dabc1e2` (la lecture
  de `configure.ac` du §3.2 date du 2026-10-19 ; la tête du miroir a pu bouger depuis la lecture de la licence au tour 3). Les lectures [V] de cette note portent sur des branches mobiles : elles ne sont
  pas prouvées identiques à ces têtes.

Ce qui manque est listé au §6. Une relecture qui a accès au réseau complet doit le combler avant toute levée de T13.

## 1. Question et décision à respecter

D-SD-7 (`docs/DECISIONS.md:110`, texte repris de la fiche `sync-documents.md:2908`) : « Le choix est laissé à l'administrateur
de l'équipe entre la présence en direct […] et la coédition en direct par un connecteur facultatif (Microsoft 365, ONLYOFFICE
ou Collabora), **après évaluation des licences et du coût** ; sans ce service, la présence en direct s'applique. »
Contenu demandé à T12 : `sync-documents.md:2536-2546`. Règle du dépôt : « ne présume pas qu'un projet gratuit est librement
redistribuable » (`CLAUDE.md`, section Construction).

Cette note **ne décide pas** à la place du propriétaire. Si un coût ou une condition change la portée de D-SD-7, la
coordination le présente (fiche, `sync-documents.md:2981-2983`) ; la présence en direct ne dépend pas du résultat.

## 2. Ce que le produit fait aujourd'hui (faits du code) et ce qui est seulement prévu

- Aucun code de coédition n'existe : la recherche de `coedition` et `CoeditProvider` dans `src/` ne rend rien (vérifié le
  2026-10-19 par `git grep` à la tête `4a291a08` et dans les 24 branches non intégrées ; `47bfdf1b`, cité aux tours précédents, est un commit et non la tête). Le contrat est prévu en T13 (`sync-documents.md:2549-2550`).
- Les connexions sortantes des extensions exigent HTTPS : `src/backend/modules/extensions/network.ts:43-44`
  (« HTTPS seulement »). Un service de coédition sur un serveur interne en HTTP simple serait donc refusé par ce chemin ; le
  chemin des connecteurs accepte `http` avec un réglage explicite (`src/backend/modules/connectors/remote.ts:36`, option
  `allowInsecure` ; règle dans `src/core/providers/endpoint.ts:47`). Le chemin de T13 est déjà fixé par origine dans la fiche (D-CF-10 et D-CF-11 [D], `sync-documents.md:2557-2561`) : un adaptateur livré
  avec l'application ne passe pas par les extensions (famille connecteurs) ; un connecteur qui exige du code passe par les
  extensions à code, après la validation de l'isolement Windows X4. Reste à établir quel cas s'applique au premier service.
- Aujourd'hui, **aucun octet de document ne part vers le point d'équipe** : le module documents ne déclare aucune
  `replication` (`src/backend/modules/documents/index.ts:200-201`) et la fiche écrit « module sans `replication` aujourd'hui :
  rien n'est rejoué avant T3 » (`sync-documents.md:807`). Le départ des octets des versions vers le point est une **proposition
  [P]** de T3 (`sync-documents.md` §2.14, « Sécurité [P] », lignes 1760 et 1773-1774). Si T3 est retenue, un service de
  coédition ajouterait une **seconde destination** des octets : T13 exige « aucun octet ne sort sans le choix de
  l'administrateur » (`sync-documents.md:2556`) [P].
- Licence du produit : propriétaire, aucune licence open source appliquée (D-16 et D-29, `docs/DECISIONS.md:24` et `:37` ;
  `docs/juridique/POINTS_A_VALIDER_LICENCE.md`). Deux positions du dépôt sont à concilier avec cette note :
  `docs/DEPENDENCIES.md:182` classe l'éditeur Office intégré (UC-26) « OnlyOffice (AGPL), Collabora (MPL) » comme « licence
  incompatible avec une distribution fermée », et `docs/chantiers/D-documents.md:244-245` écrit « OnlyOffice AGPL écarté ». Ces
  lignes visent un éditeur **embarqué** dans le produit. Le cas évalué ici est différent [H] : un serveur **externe**,
  installé et exploité par l'administrateur, que le produit appelle par le réseau ; le produit ne l'embarque ni ne le
  redistribue. Que ce second cas soit admissible avec une licence propriétaire est une question juridique, non tranchée ici.
  La phrase de DEPENDENCIES.md sur la MPL est par ailleurs discutable : la MPL 2.0 est une licence à copyleft limité aux
  fichiers modifiés [H, à faire confirmer] ; elle n'est pas, par nature, incompatible avec une distribution fermée. Aucune
  des deux lignes n'est modifiée ici (hors périmètre).
- Exigence [P] de T13 (non implémentée) : le fichier rendu par le service est enregistré comme **nouvelle version** avec
  `baseVersionId` (`sync-documents.md:2554-2555`) ; la coédition n'écrit jamais dans une version existante.

## 3. Constats par service

### 3.1 ONLYOFFICE Docs

| Sujet | Constat | Niveau | Source |
|---|---|---|---|
| Licence de l'édition communautaire | « ONLYOFFICE Docs is licensed under the GNU Affero Public License, version 3.0 » ; l'édition communautaire est listée « GNU AGPL v.3 », les éditions Enterprise et Developer « Proprietary » | [V] | [README ONLYOFFICE/DocumentServer](https://github.com/ONLYOFFICE/DocumentServer), consulté le 2026-10-19 |
| Fichier de licence | Le fichier `LICENSE` ajoute des conditions au titre de l'article 7 : conserver les mentions de droit d'auteur, de licence et d'origine ; « Modified versions of the Program must carry prominent notices stating that they have been modified » ; « the required notices shall be displayed through a clearly accessible and prominently visible user interface feature » (mentions légales dans les interfaces interactives : ONLYOFFICE comme développeur d'origine, lien vers la licence) ; aucun droit sur les marques, logos et noms ; contenus non logiciels sous CC BY-SA 4.0. Le texte vise « the Program, or any modified version thereof » (l'interface d'ONLYOFFICE elle-même) ; leur portée pour un connecteur du produit est une interprétation [H], question juridique non tranchée ici | [V] | [LICENSE](https://github.com/ONLYOFFICE/DocumentServer/blob/master/LICENSE), consulté le 2026-10-19 (relu par extraction ; texte intégral à faire relire par le juridique) |
| Limite de l'édition communautaire | Le README indique « up to 20 recommended » (utilisateurs) : limite **recommandée**. Dans le code de la branche principale, la version libre prend `connections: constants.LICENSE_CONNECTIONS_OS`, fixé à `0x7fffffff`. Aucune limite dure de 20 connexions n'est donc établie pour la branche principale ; les README des connecteurs Confluence et Nuxeo ne parlent pas de connexions. À confirmer sur la version **publiée** (image Docker) | README et code de la branche principale [V] ; version publiée [N] | [README DocumentServer](https://github.com/ONLYOFFICE/DocumentServer) ; [license.js](https://github.com/ONLYOFFICE/server/blob/master/Common/sources/license.js) ; [constants.js](https://github.com/ONLYOFFICE/server/blob/master/Common/sources/constants.js), consultés le 2026-10-19 |
| Fonctions réservées aux éditions payantes | Grappe de serveurs, panneau d'administration, éditeurs mobiles web : Enterprise et Developer ; marque blanche et générateur de documents : Developer seulement ; support inclus : un an (Developer), un ou trois ans (Enterprise), selon le README | [V] | README DocumentServer |
| Prix | Page officielle des tarifs **non lue** (hôte inaccessible). Extraits de recherche : la page Docs Enterprise afficherait « From $1500 », avec un exemple de configurateur à 50 connexions pour 2 100 $ (inclusion d'options non précisée) ; TrustRadius donne Enterprise 1 200 $ et Developer 1 500 $ « per server » et renvoie à la page officielle ; ComponentSource vend des licences à vie ou d'un an par nombre de connexions (prix non vus). Ces chiffres se contredisent ; un billet ONLYOFFICE de 2017 (200 connexions à 3 600 $) est périmé | [S] | recherche web du 2026-10-19 : [onlyoffice.com/docs-enterprise-prices.aspx](https://www.onlyoffice.com/docs-enterprise-prices.aspx), [TrustRadius](https://trustradius.com/products/onlyoffice-docs/pricing) (pages non lues) |
| Hébergement | Le guide cité décrit l'installation de l'édition **Developer** ; il n'établit donc pas à lui seul le cas de l'édition communautaire. « ONLYOFFICE Docs is available for Windows, Linux and Docker » ; vérification par `GET /healthcheck` ; le README dit « The easiest way to install ONLYOFFICE Docs is to use the Docker image » | [V] | [guide d'installation (dépôt api.onlyoffice.com)](https://github.com/ONLYOFFICE/api.onlyoffice.com/blob/master/site/docs/docs-api/get-started/installation/self-hosted.md), consulté le 2026-10-19 ; README DocumentServer |
| Protocole | Deux voies : interface propre (API : page du gestionnaire de documents + éditeur + service d'édition + rappel ; `callbackUrl` est décrit dans saving-file) et WOPI « à partir de la version 6.4 » | [V] | [how-it-works](https://github.com/ONLYOFFICE/api.onlyoffice.com/blob/master/site/docs/docs-api/get-started/how-it-works/how-it-works.md), [overview WOPI](https://github.com/ONLYOFFICE/api.onlyoffice.com/blob/master/site/docs/docs-api/using-wopi/overview.md) |
| Édition requise pour WOPI | La page WOPI **ne dit pas** quelle édition l'inclut | [N] | overview WOPI |
| Le serveur d'édition télécharge le fichier | « The document editing service downloads a document from here using the url supplied in the editor config » ; le stockage et le gestionnaire sont fournis par l'intégrateur | [V] | how-it-works |
| Enregistrement | Après la fin de l'édition de tous les utilisateurs, le service notifie `callbackUrl` avec l'adresse du fichier ; « In most cases, the save completes about 10 seconds after editing ends » ; enregistrement forcé (`forcesave`) possible ; « Document versions created by forcesave do not appear in the document history » | [V] | [saving-file](https://github.com/ONLYOFFICE/api.onlyoffice.com/blob/master/site/docs/docs-api/get-started/how-it-works/saving-file.md) |
| Jeton | Jeton JWT signé par un secret partagé ; « If the token is missing or invalid, the request is rejected » ; « Local links (URLs pointing to private or internal addresses) always require a token » | [V] | [security](https://github.com/ONLYOFFICE/api.onlyoffice.com/blob/master/site/docs/docs-api/get-started/how-it-works/security.md) |
| Filtre d'adresses WOPI | Depuis la v10.0 le service n'envoie de requêtes qu'à un hôte WOPI explicitement autorisé (adresse IP ou nom DNS) ; contourner (`wopi.requireIpFilterRule` à `false`) expose à une SSRF selon la page. Réserve (2026-10-20, relecture de T12b) : réglage absent du code de la version 10.0.0 publiée (`3e71b09`), présent dans la branche principale ; à relire sur la version livrée | [V] | overview WOPI |
| API contre WOPI | Co-édition : API « temps réel et verrouillage de paragraphe », WOPI « temps réel seulement » ; verrou : rappel de statut (API) ou Lock/RefreshLock/Unlock (WOPI) | [V] | [api-vs-wopi](https://github.com/ONLYOFFICE/api.onlyoffice.com/blob/master/site/docs/docs-api/using-wopi/api-vs-wopi.md) |
| Hors ligne | Le service est un serveur ; aucune page lue ne décrit un mode hors ligne du service. Le repli sur la présence est prévu par la fiche (T13) | [N] pour le service | — |

Conséquence d'architecture [H déduite de [V]] : le service d'édition **télécharge lui-même** le fichier à l'adresse que lui
donne l'intégrateur, puis rappelle une adresse de l'intégrateur. Un poste Windows de bureau n'a en général ni adresse
joignable depuis ce serveur, ni écouteur entrant. Il faut donc qu'une brique joignable par le service (le point d'équipe,
ou un relais) expose le fichier et reçoive le rappel. Le dépôt n'en contient pas aujourd'hui (§2) ; c'est un travail de T13,
non évalué ici.

### 3.2 Collabora Online

| Sujet | Constat | Niveau | Source |
|---|---|---|---|
| Licence du code | Le dépôt miroir dit le projet « primarily under the MPLv2 », avec d'autres licences libres pour certaines parties ; `COPYING` : « This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0 » | [V] | [CollaboraOnline/online.mirror](https://github.com/CollaboraOnline/online.mirror) ; [COPYING](https://github.com/CollaboraOnline/online/blob/main/COPYING), consultés le 2026-10-19 |
| Licence des parties tierces | Fichiers `THIRDPARTYLICENSES` présents ; contenu non lu | [N] | idem |
| CODE contre version commerciale | La page du dépôt renvoie aux deux sans les distinguer. Un article du fournisseur, retrouvé par recherche, dit que CODE n'est pas adapté à la production et que la version commerciale offre support long terme et SLA | [S] | recherche web du 2026-10-19 : [article du fournisseur](https://www.collaboraonline.com/blog/understanding-the-differences-between-code-and-collabora-online/) (page non lue : hôte inaccessible) |
| Limites de CODE | « 10 documents, 20 connexions » rapportés par des forums tiers, de date ancienne. Dans `configure.ac` du dépôt (lu), l'aide de `--with-max-connections` annonce « Def: 20, Min: 3 » et celle de `--with-max-documents` « Def: 10, Min: 2 », mais le code fixe `MAX_CONNECTIONS=9999` et `MAX_DOCUMENTS=9999` sauf option explicite à la compilation (lignes 1397-1413). Le texte d'aide et le code se contredisent : la limite effective de l'image CODE **publiée** reste à confirmer | configure.ac [V] ; image publiée [N] ; forum [S] | [configure.ac](https://github.com/CollaboraOnline/online.mirror/blob/main/configure.ac), lignes 523-529 et 1397-1413, consulté le 2026-10-19 ; [fil Nextcloud](https://help.nextcloud.com/t/collabora-document-limitation-by-purpose-10docs-20connections/4425) (non lu) |
| Prix de la version commerciale | Page officielle **non lue**. Extraits de recherche : un palier « Business » jusqu'à 99 utilisateurs avec support et SLA, 20,80 €, 23,18 $ ou 18,30 £ par utilisateur et par an (extrait de la page « Collabora Subscriptions » de l'éditeur, avec remise pluriannuelle sur demande) ; d'autres pages du fournisseur donnent 20,00 € / 22,29 $ / 17,60 £ (page de test) ou, chez un tiers, 17 € ou 18 $, probablement anciens ; palier de 100 utilisateurs et plus : remises sur mesure, sans prix publié ; TrustRadius 19,90 $, GetApp 18,82 $, Reclaimthenet environ 23 $ par utilisateur et par an ; Linuxfabrik (revendeur) reprend 20,80 EUR par utilisateur et par an dans un exemple de 25 utilisateurs (520 EUR par an), montant identique au palier officiel | [S] | recherche web du 2026-10-19 : [collaboraoffice.com/?p=9425](https://www.collaboraoffice.com/?p=9425), [collaboraonline.com/es/?p=41527](https://collaboraonline.com/es/?p=41527), [collaboraonline.com/?p=30815](https://www.collaboraonline.com/?p=30815), [TrustRadius](https://trustradius.com/products/collabora/reviews) (pages non lues) |
| Protocole | Intégration par WOPI : la FAQ du fournisseur dit qu'il faut implémenter WOPI dans l'application web (extrait de recherche) ; le dépôt mentionne aussi une API `postMessage` | FAQ [S] ; dépôt [V] | [FAQ](https://www.collaboraoffice.com/?p=5349) (non lue) ; online.mirror |
| Hébergement | Le README dit que l'image de conteneur **nightly**, le chart Helm et d'autres éléments sont publiés depuis ce dépôt ; Windows : le README d'`online` (main) ne contient aucun lien Windows ; les liens Windows du README d'`online.mirror` mènent à des guides de compilation de Collabora Office, le logiciel de bureau, et non du serveur Online, donc sans objet ici ; cette page n'établit aucune édition stable | README [V] ; Windows [N] | [CollaboraOnline/online](https://github.com/CollaboraOnline/online) |
| Console d'administration, TLS | « Token is expired after every half an hour » concerne la console d'administration (section Admin Panel), pas le jeton d'accès WOPI ; l'autorisation de l'hôte WOPI n'a pas été lue. Si le TLS est actif d'un côté il doit l'être de l'autre | [V] | online.mirror |
| Hors ligne, données qui sortent | Même architecture que §3.1 (serveur qui lit le fichier chez l'hôte WOPI) | [H] | — |

Le dépôt GitHub dit que le développement actif a lieu sur Gerrit et que les demandes de tirage y sont limitées aux dossiers
Helm et conteneur (README, consulté le 2026-10-19) : le code source de référence n'est pas sur GitHub.

### 3.3 Microsoft 365 (Office pour le web)

| Sujet | Constat | Niveau | Source |
|---|---|---|---|
| Protocole | WOPI : l'application hôte expose les points d'accès REST, la découverte WOPI et une page qui intègre l'iframe d'Office pour le web | [S] | recherche web du 2026-10-19 renvoyant [exigences WOPI](https://learn.microsoft.com/en-us/microsoft-365/cloud-storage-partner-program/online/wopi-requirements) (page non lue : hôte inaccessible) |
| Accès au programme (éligibilité CSPP) | Extraits de recherche des pages officielles : le « Microsoft 365 - Cloud Storage Partner Program » s'adresse aux éditeurs de logiciels dont l'activité est le stockage en ligne et « n'est pas ouvert directement aux clients Microsoft 365 » ; l'entrée passe par l'acceptation des conditions du programme (CSPP terms), puis un courriel d'accueil et un environnement de test. Les critères plus fins rapportés par une réponse de forum Microsoft marquée comme générée par IA (fichiers au repos dans un nuage possédé ou loué par le partenaire, domaines détenus, plus d'un client externe) ne sont **pas retenus** : seule une page primaire pourrait les confirmer. Un extrait relève une incohérence de nom sur une page (« Cloud Solution Partner Program ») et renvoie à l'équipe CSPP pour confirmer. Les extraits établissent que la condition d'éligibilité est publiée par Microsoft et qu'elle exclut un client direct ; ils n'établissent ni le texte exact des critères, ni le sort d'un éditeur qui n'hébergerait pas lui-même les fichiers. Conséquence [H] : un point d'équipe auto-hébergé ne remplit probablement pas la condition ; **cela peut changer la portée de D-SD-7** (Microsoft 365 par WOPI hors de portée pour une équipe sans nuage d'éditeur) et sera présenté par la coordination | [S] | recherche web du 2026-10-19 (limitée à learn.microsoft.com) : [overview CSPP](https://learn.microsoft.com/en-us/microsoft-365/cloud-storage-partner-program/online/overview), [CSPP terms](https://learn.microsoft.com/en-us/microsoft-365/cloud-storage-partner-program/legal/cspp-terms), [apply](https://learn.microsoft.com/en-us/microsoft-365/cloud-storage-partner-program/online/apply-for-cspp-program), [Q&R](https://learn.microsoft.com/en-us/answers/a/12695543) (pages non lues : hôte inaccessible) |
| Délai d'agrément | « une semaine ou plus » à « un mois ou plus » selon des guides de partenaires | [S] | recherche web du 2026-10-19 |
| Prix | Page officielle **non lue**. Extraits de recherche : Business Standard environ 14 $ par utilisateur et par mois en engagement annuel après une hausse du 1er juillet 2026 (de 12,50 $ à 14,00 $ selon une source), environ 20 % de plus au mois ; une source britannique donne 9,60 £, probablement antérieure à la hausse. Ce prix est celui d'un abonnement utilisateur. La ligne suivante établit (par extraits) que l'édition exige une licence Microsoft 365 valide par utilisateur, mais aucun résultat ne dit quelle formule convient : ce prix ne dit pas le coût d'un connecteur | [S] | recherche web du 2026-10-19 : [bestructured.com](https://bestructured.com/how-much-does-office-365-cost/), [aguidetocloud.com](https://www.aguidetocloud.com/licensing/microsoft-365-business-standard) (pages non lues) |
| Licence d'édition et de lecture | Extraits des pages officielles « Managing Microsoft 365 user licenses » et CSPP terms : les partenaires du programme doivent s'assurer que **chaque utilisateur qui édite** dans Office pour le web a une licence Microsoft 365 valide ; le contrôle porte sur le plan de service `SHAREPOINTWAC` (GUID `e95bec33-7c88-4a70-8e19-b10bd9d0c014`) « ou équivalent » ; l'hôte doit renvoyer `LicenseCheckForEditIsEnabled` à vrai pour les utilisateurs « business » ; **aucune licence n'est exigée pour les opérations en lecture seule**. Une réponse de forum (non officielle) va dans le même sens : une licence par utilisateur, non partageable. Établi : l'édition suppose une licence par personne qui édite. Non établi : la formule la moins chère qui contient `SHAREPOINTWAC`, le traitement des invités externes, le texte exact | [S] | [Managing Microsoft 365 user licenses](https://learn.microsoft.com/en-us/microsoft-365/cloud-storage-partner-program/online/scenarios/business), [CSPP terms](https://learn.microsoft.com/en-us/microsoft-365/cloud-storage-partner-program/legal/cspp-terms), extraits de recherche du 2026-10-19 (pages non lues) |
| Voie sur site : Office Online Server (OOS) | Serveur WOPI de Microsoft installable sur site, seule voie Microsoft hors du nuage du programme [H]. **Fin de support annoncée au 31 décembre 2026** : après cette date, ni correctifs de sécurité, ni corrections, ni support ; Microsoft oriente vers Microsoft 365 et vers des applications de bureau (Microsoft 365 Apps, Office LTSC 2024), et Exchange, SharePoint et Skype Entreprise retirent leur intégration. Licence, selon un document de licences de 2020 (ancien) : l'édition par OOS suppose une licence Office acquise en volume (par exemple Office 365 ProPlus), la lecture étant ouverte à tous ; OOS se télécharge depuis le centre des licences en volume. Les termes actuels sont à vérifier. Établi par les extraits : la date annoncée par plusieurs sources secondaires concordantes et l'absence de support après. Non établi : l'annonce officielle de Microsoft (non lue), le prix, les prérequis d'installation, un fonctionnement hors Windows Server. Conséquence [H] : une voie sans support de sécurité dans deux mois et demi est difficilement défendable pour un nouveau déploiement ; cela renforce l'effet possible sur D-SD-7 | [S] | recherche web du 2026-10-19 : [heise](https://heise.de/-10815180), [Petri](https://petri.com/microsoft-office-online-server/), [licensingschool.co.uk (2025-11-19)](https://www.licensingschool.co.uk/licensing-blog/2025/11/19/retirement-of-office-online-server/), [messageware](https://www.messageware.com/microsoft-announces-retirement-of-office-online-server/) ; licence : [Licensing Office365 ProPlus in Volume Licensing (2020)](https://www.licensingschool.co.uk/wp-content/uploads/2020/05/Licensing_Office365_ProPlus_in_Volume_Licensing-April-2020.pdf) (pages non lues) |
| Hébergement | Service hébergé par Microsoft : les octets du document **sortent** du poste et de l'équipe vers un tiers | [H] | — |
| Variante sans WOPI | Édition via un stockage Microsoft (OneDrive, SharePoint) et l'API Graph : non étudiée | [N] | — |
| Windows, hors ligne | Non lus | [N] | — |

## 4. Écarts avec la fiche

- La fiche T12 liste « WOPI ou interface propre au service [H], à vérifier à la source » (`sync-documents.md:2537-2540`).
  Pour ONLYOFFICE, les deux voies existent et leurs différences de verrouillage sont documentées (§3.1) ; pour Collabora,
  WOPI est annoncé mais les pages de l'éditeur n'ont pas été lues ; pour Microsoft, WOPI avec un programme de partenaires
  réservé aux éditeurs de stockage d'après les extraits des pages officielles [S] (§3.3), et une voie sur site (Office Online Server) dont
  la fin de support est annoncée au 2026-12-31 [S].
- Le critère « chaque affirmation sourcée et datée » n'est **pas rempli** pour les prix, les limites commerciales et
  Microsoft 365 : voir §0 et §6. Ce n'est pas masqué par des chiffres de mémoire.

## 5. Conclusion par service (provisoire)

| Service | Utilisable ? | Conditions connues | Ce qui empêche de conclure |
|---|---|---|---|
| ONLYOFFICE Docs, édition communautaire | **Possible sous conditions** [H] | AGPL v3 [V] : l'administrateur installe lui-même un serveur ; le produit ne redistribue pas le serveur s'il ne l'embarque pas (à faire confirmer par le juridique) ; 20 utilisateurs recommandés, pas de limite dure sur la branche principale [V], à confirmer sur la version publiée ; conditions de l'article 7 lues [V] (attribution, mention de modification, mentions légales visibles dans l'interface, pas de marque) ; service joignable par HTTPS depuis l'équipe | avis juridique sur le lien entre le connecteur et le serveur AGPL et sur sa compatibilité avec la licence propriétaire du produit (D-16, D-29 ; positions de DEPENDENCIES.md:182 et D-documents.md:244-245, §2) ; fonctionnement sur un poste Windows seul |
| ONLYOFFICE Docs, éditions payantes | **Non évaluable** | propriétaires [V] ; ordre de grandeur « from $1500 » [S] | page officielle des tarifs non lue |
| Collabora Online (CODE) | **À confirmer ; décrit par le fournisseur comme non destiné à la production** [S] | MPL 2.0 pour le code [V] ; CODE décrit comme non destiné à la production [S] | lecture de la page de l'éditeur ; limites actuelles |
| Collabora Online (commerciale) | **Non évaluable** | support et SLA [S] ; ordre de grandeur 20 à 24 par utilisateur et par an [S] | page officielle des tarifs non lue |
| Microsoft 365 | **Non évaluable, avec deux conditions défavorables [S]** | édition : une licence Microsoft 365 par utilisateur qui édite, lecture sans licence [S] ; programme CSPP réservé aux éditeurs de stockage, non ouvert aux clients directs [S], qu'un point d'équipe auto-hébergé ne remplit probablement pas [H] ; voie sur site (Office Online Server) : fin de support annoncée au 2026-12-31 [S], peu défendable pour un nouveau déploiement [H] ; ordre de grandeur Business Standard [S] | pages Microsoft primaires non lues ; variante Graph (OneDrive/SharePoint) [N] ; la coordination présentera au propriétaire l'effet possible sur D-SD-7, sans le décider |

Recommandation de la coordination [P] : **ne lever T13 pour aucun service tant que le §6 n'est pas fait**. Si la portée doit
être réduite, le candidat le plus plausible est ONLYOFFICE Docs communautaire (licence AGPL lue [V], aucun tarif lu pour les éditions payantes ; le guide d'hébergement lu concerne l'édition Developer et n'établit pas à lui seul le déploiement de l'édition communautaire, §3.1), avec les réserves du §2 (licence propriétaire du produit, positions antérieures du dépôt) et de l'article 7 (mentions visibles dans l'interface). Aucune décision du propriétaire
n'est demandée à ce stade ; si le §6 montre un coût ou une condition qui change la portée de D-SD-7 (par exemple l'exclusion
de Microsoft 365, que les extraits du §3.3 rendent plausible), la coordination le présente avant T13.

## 6. À vérifier avant toute levée (relecture avec accès réseau complet)

1. Tarifs officiels ONLYOFFICE Docs (Enterprise, Developer), pour remplacer les extraits [S] du §3.1 ; limite de connexions de la version communautaire **publiée** (image Docker), la branche principale étant lue.
2. Relecture juridique du texte intégral de `LICENSE` (conditions additionnelles lues, §3.1) ; avis juridique sur l'usage d'un serveur AGPL
   par un connecteur (`docs/juridique/`).
3. Collabora : pages de l'éditeur sur CODE et la version commerciale (limites actuelles, tarifs officiels, support), documentation WOPI
   de l'éditeur, licences des parties tierces.
4. Microsoft, en pages primaires et non en extraits : (a) éligibilité et conditions du programme de partenaires de stockage (CSPP terms, apply) ;
   (b) licence d'édition (`SHAREPOINTWAC`, invités externes, formule la moins chère) ; (c) Office Online Server : annonce officielle de fin de support
   au 2026-12-31, termes de licence actuels, prix, prérequis, et voie sur site restante après cette date ; (d) éventuelle voie Graph
   (OneDrive/SharePoint) ; (e) tarifs officiels.
5. Pour chacun : fonctionnement sous Windows, comportement hors ligne, flux sortants exacts (domaines à autoriser).
6. Essai réel d'un service avec un hôte de test (T13) : seul un essai de bout en bout établit que le rappel d'enregistrement
   atteint un point d'équipe (§3.1, conséquence d'architecture).

## 7. Points ouverts

- La relecture adverse de T12 « peut refuser » (`sync-documents.md:2820`) : elle devra le faire si le §6 n'est pas comblé.
- Le cas d'origine de T13 (adaptateur livré ou connecteur à code, §2) et la brique joignable par le service restent à concevoir (T13).

## 8. Réserves de la relecture du tour 4 (2026-10-19), non reprises dans le texte

La relecture adverse du tour 4 a approuvé la note avec sept défauts mineurs, inscrits ici tels quels pour la prochaine reprise (aucun
ne change une conclusion du §5) :

1. §3.3, éligibilité CSPP : trois recherches sur quatre limitées à learn.microsoft.com attribuent à la page officielle « overview » le
   critère des fichiers au repos dans un nuage possédé ou loué par le partenaire ; la page « Set up a CSPP environment » écarte une solution
   développée pour qu'un tiers la vende ou l'utilise en interne ; les CSPP Integration Terms exigent plusieurs clients commerciaux. À citer
   en [S] avec leur page ; l'entrée passe aussi par une candidature examinée au cas par cas. Cela renforce le [H] du §5.
2. §3.3, délai d'agrément : l'extrait de la page officielle « Set up a Cloud Storage Partner Program environment » donne 4 à 5 semaines
   pour chacune des étapes 5 et 9, sans accélération possible. À citer en [S].
3. §3.3, Office Online Server : l'annonce de 2016 (microsoft.com, blog Microsoft 365, 2016-05-04) réserve le serveur aux clients en
   licences en volume (hors programme Open), sans frais, lecture seule ; l'édition exige une licence Office sur site avec Software Assurance
   ou un abonnement Office 365 ProPlus. Annonce de retrait : « Announcing the retirement for Office Online Server » (techcommunity, 2025-10-21),
   billets des équipes SharePoint et Exchange, billet de Stefan Goßner du même jour. À citer ; « la lecture étant ouverte à tous » est à corriger.
4. §3.2 et §5, prix Collabora : la page d'abonnement collaboraonline.com/subscriptions donne, selon les instantanés, environ 3 € par
   utilisateur et par mois (environ 36 € par an) ; la fourchette « 20 à 24 par an » est peut-être sous-estimée. À citer ou à signaler comme contradictoire.
5. §3.3 et §5, prix Microsoft : Business Basic (versions web et mobiles) à 7 $ par utilisateur et par mois depuis le 2026-07-01 est un
   plancher plausible ; qu'il contienne `SHAREPOINTWAC` reste non établi.
6. Traçabilité : « OnlyOffice AGPL écarté » est à `docs/chantiers/D-documents.md:245-246` à la tête `4a291a08`, pas 244-245.
7. Le marqueur [D] n'est pas dans la légende ; au §5, « deux conditions défavorables » précède trois conditions ; le README d'online.mirror
   n'a qu'un lien Windows (guide de compilation de Collabora Office).

**Conséquence à présenter au propriétaire (coordination, rien n'est décidé ici)** : les extraits rendent plausible qu'une équipe sans nuage
d'éditeur ne puisse pas utiliser Microsoft 365 comme service de coédition par WOPI, et la seule voie sur site (Office Online Server) perd son
support le 2026-12-31. Cela peut changer la portée de D-SD-7 (choix laissé à l'administrateur entre présence et coédition).
