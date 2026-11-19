# 12. Connecteurs, fournisseurs et assistants

Cas d’usage : UC-39, UC-40, UC-41. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `a7e7ec32`) |
|---|---|
| Connecteur par fichier : tableur d’échange CSV ou Excel `.xlsx` | Vérifié sous Linux (e2e `connectors.spec.ts`) |
| Connecteur par fichier : agenda ICS sortant | Vérifié sous Linux (e2e `connectors.spec.ts`) |
| Connexion directe en lecture seule : Redmine | **Simulé seulement** : testé sur serveur simulé, aucun Redmine réel essayé (e2e `connectors-sources.spec.ts`, `STATUS.md` UC-39) |
| Connexion directe en lecture seule : GitLab auto-hébergé, OpenProject | **Simulé seulement** : tests d’intégration sur serveur simulé (`connectors-gitlab.test.ts`, `connectors-openproject.test.ts`), sans e2e ; aucune instance réelle essayée |
| Connexion directe en lecture seule : Azure DevOps Server (sur site) | **Simulé seulement** : test d’intégration sur serveur simulé écrit d’après les clients publics de Microsoft (`connectors-azure-devops-server.test.ts`), sans e2e ; aucun serveur réel essayé |
| Connexion directe en lecture seule : Jira Cloud | **Simulé seulement** : testé sur serveur simulé, aucun Jira réel essayé (e2e `conn-jt-jira.spec.ts`, section « Jira et Trello ») |
| Connexion directe : Trello | **Non réalisée** : conçue seulement (authentification à trancher) |
| Connexion directe : Jira Data Center, Microsoft Project Server | **Non réalisée** |
| Connecteur sur un serveur WebDAV (dont Nextcloud) | **Simulé seulement** (serveur simulé ; e2e `connectors-webdav.spec.ts`) |
| Connecteur CalDAV (agenda sur un serveur) | décrit à la ligne UC-39 de `STATUS.md` (Connecteurs, « vérifié (Linux) » pour la ligne entière ; ce connecteur-ci : serveurs simulés) ; **simulé seulement** : testé sur serveur simulé (tests d’intégration), aucun parcours e2e|
| Messagerie (IMAP pour lire, SMTP pour envoyer) | décrite à la ligne UC-39 de `STATUS.md` (Connecteurs, « vérifié (Linux) » pour la ligne entière ; ce connecteur-ci : serveurs simulés) ; **simulé seulement** : lecture, propositions et envoi prouvés par des tests d’intégration sur serveurs simulés ; à l’écran, seule la création du compte est pilotée (e2e `connectors-mail.spec.ts`)|
| Assistant appliqué à une réunion source | UC-41 « vérifié (Linux) sur serveur simulé » dans `STATUS.md` ; **simulé seulement** (e2e `providers-meeting-source.spec.ts`, serveur d’assistant simulé)|
| Catalogue des fournisseurs, test de connexion, activation après accord | Intégré sous Linux (e2e `providers.spec.ts`) ; coffre réel du poste et fournisseurs réels non vérifiés |
| Assistant « Réunion — actions » | **Simulé seulement** (fournisseurs simulés) |
| Assistants « Projet — questions et point », « Administration — configuration » et « Réunion — résumé » | **Simulé seulement** : essais sur serveur simulé (e2e `providers-assistant-projet.spec.ts`, `providers-assistant-administration.spec.ts` ; essais d’intégration) ; aucun fournisseur réel essayé |

**Aucune IA n’est nécessaire** : les assistants sont facultatifs et désactivés par défaut.

## Synchroniser un projet avec un tableur

1. Section **Connecteurs**, **Nouvelle connexion**. Choisissez le **Projet** et donnez un **Nom de la connexion**.
2. **Nouveau fichier…** (ou **Fichier existant…**) : fichier d’échange CSV ou Excel `.xlsx`. Pour un classeur, choisissez
   la **Feuille synchronisée**.
3. Choisissez le **Type d’objet synchronisé** (par exemple les actions), les champs à synchroniser et, pour chacun,
   **qui fait foi** (colonne **Système maître**) : le projet ou le fichier.

![Nouvelle connexion](images/j01-connexion.webp)

4. **Créer la connexion**, puis **Analyser la synchronisation**. L’analyse **n’écrit rien** : elle montre les
   changements prévus des deux côtés.
5. **Appliquer la synchronisation** pour exécuter.

Lors des synchronisations suivantes, l’analyse présente :

- les modifications de chaque côté ;
- les **conflits** (même champ modifié des deux côtés), à trancher un par un (« Prendre la valeur du fichier » ou
  celle du projet) ;
- les valeurs inconnues (par exemple un statut que la méthode ne connaît pas), avec une correspondance à choisir ;
- les lignes nouvelles ou disparues.

![Analyse avec conflit](images/j02-analyse-conflit.webp)

Un fichier d’échange en UTF-16 est refusé, avec le conseil de l’enregistrer en « CSV UTF-8 ». Un tableur d’échange
de plus de 500 colonnes, ou de plus de 5 000 lignes de données (10 002 lignes lues), est refusé avec un message ; un
classeur est coupé avant l’analyse. Depuis le moment C MC21, une feuille petite (moins de 8 Mio et de 100 000
lignes) est lue en entier et réécrite fidèlement, même mise en forme bien au-delà de ses données ; au-delà, le refus
est présenté dans le plan et le fichier reste intact ; quand une politique d’application l’applique, ce refus est
inscrit à l’historique, une seule fois par état du fichier. Depuis les moments C MC22 et MC23, une feuille dont les lignes mises en forme
portent une cellule lointaine (jusqu’à la colonne XFD) est lue coupée, sans perte de valeur en silence ; sa réécriture
reste fidèle sous la borne de cellules et est refusée au-delà, avec un message qui cite la borne et la cellule où elle
est atteinte. Depuis les moments C MC24 à MC26, une feuille dont les numéros de lignes sautent est lue comme la même sans saut,
quelle que soit l’écriture interne de ces numéros, même quand un commentaire interne du fichier cite une balise de
ligne avant la ligne en cause ; aucune valeur n’est perdue en silence.

Si l’écriture échoue, **rien n’est modifié** et le message le dit ; relancez l’analyse.

![Échec sans modification](images/j02b-echec.webp)

Une cellule contenant une **formule n’est jamais remplacée** : la synchronisation est alors refusée avec la cellule
en cause.

![Formule protégée](images/ec30-02-formule.webp)

Les objets créés par la synchronisation indiquent leur provenance (connexion, fichier, ligne). Chaque synchronisation
est inscrite à l’historique du projet et au détail de la connexion.

![Après redémarrage](images/j04-apres-redemarrage.webp)

## Publier un agenda

**Nouvelle connexion**, **Agenda (ICS)**, choisissez le fichier et le **Nom de l’agenda**. Les échéances et réunions
du projet sont écrites dans un fichier `.ics` que votre agenda peut lire (sens unique : du projet vers le fichier).

![Agenda ICS](images/j03-agenda.webp)

## Fichier sur un serveur WebDAV — simulé seulement

Une connexion peut viser un fichier sur un serveur WebDAV (case « Sur un serveur WebDAV (dont Nextcloud) »), avec
**Tester la connexion** en lecture seule, puis le même cycle analyse et application. Une **politique** peut autoriser
l’application sans confirmation de certains changements ; les créations d’objets restent refusées par défaut.

![WebDAV : politique](images/m05-webdav-politique.webp)

> Testé uniquement contre un **serveur simulé**, sans authentification réelle. Aucun vrai serveur n’a été essayé.

## Redmine (auto-hébergé) — simulé seulement

**Redmine** est le premier outil lu par connexion directe (« Depuis un outil »), en **lecture seule** : les demandes de votre
instance (`/issues.json`) deviennent des objets du projet ; **rien n’est jamais renvoyé à Redmine**. État : **testé sur
serveur simulé** — aucun Redmine réel n’a été essayé.

1. **Prérequis côté Redmine** : l’administrateur de l’instance active « Activer l’API REST » (Administration, Configuration,
   API) ; vous relevez votre **clé d’API** (Mon compte, Clé d’accès API).
2. **Connecteurs, Nouvelle connexion**, genre « Tableur d’échange », emplacement **Depuis un outil** : saisissez l’**adresse de votre
   Redmine** (par exemple `https://redmine.mon-organisation.fr`, sans `/issues.json`), authentification **Jeton**. Filtres
   facultatifs : projet Redmine (identifiant) et statuts (`*` tous — valeur de départ, `o` ouverts, `c` fermés).
3. Après la création, saisissez la **clé d’API** dans « Jeton » puis « Enregistrer dans le coffre » : elle reste dans le coffre
   du poste (elle part dans l’en-tête `X-Redmine-API-Key`, jamais dans l’adresse). **Tester la connexion** fait un seul `GET`.
4. **Analyser** puis **Appliquer** : les colonnes lues sont Titre, Statut, Priorité, Auteur, Responsable (la personne assignée),
   Projet, Début, Échéance, Avancement (%), Mis à jour. Les **noms de statut sont ceux de votre instance** (modifiables par son
   administrateur) : associez-les aux états du projet dans l’analyse ; rien n’est supposé.

Un compte qui ne voit pas tous les objets du projet ne crée rien par une synchronisation (garde « compte partiel »). Un refus
(clé inconnue ou API non activée) est rendu comme « accès refusé par l’outil (401 ou 403) » : vérifiez la clé, puis le réglage
de l’API sur l’instance.

## GitLab (auto-hébergé) — simulé seulement

**GitLab** (Community ou Enterprise, installé chez vous) se lit par connexion directe (« Depuis un outil »), en **lecture seule** : les
tickets d’**un projet** (`/api/v4/projects/<projet>/issues`) deviennent des objets du projet ; **rien n’est jamais renvoyé à
GitLab**. État : **testé sur serveur simulé** — aucun GitLab réel n’a été essayé.

1. **Prérequis côté GitLab** : créez un jeton d’accès (personnel, de projet ou de groupe) avec la portée **`read_api`**.
2. **Connecteurs, Nouvelle connexion**, genre « Tableur d’échange », emplacement **Depuis un outil** : saisissez l’**adresse de votre
   GitLab** (par exemple `https://gitlab.mon-organisation.fr`, sans `/api/v4`), authentification **Jeton**, puis le **projet** : son
   numéro ou son chemin complet (`groupe/projet`). Filtre facultatif : états (`all` tous — valeur de départ, `opened`, `closed`).
3. Après la création, saisissez le **jeton** dans « Jeton » puis « Enregistrer dans le coffre » : il reste dans le coffre du poste (il
   part dans l’en-tête `PRIVATE-TOKEN`, jamais dans l’adresse). **Tester la connexion** fait un seul `GET`.
4. **Analyser** puis **Appliquer** : colonnes lues Titre, Statut (`opened` ou `closed`), Auteur, Responsable, Étiquettes, Jalon,
   Début, Échéance, Mis à jour. L’identifiant retenu est le **numéro du ticket dans le projet** (`iid`, « #12 ») ; un ticket
   déplacé vers un autre projet change de numéro et se lirait comme un nouveau ticket.

Un refus (jeton inconnu ou accès au projet interdit) est rendu comme « accès refusé par l’outil (401 ou 403) ».

## OpenProject (auto-hébergé) — simulé seulement

**OpenProject** se lit comme Redmine par connexion directe (« Depuis un outil »), en **lecture seule** : les **lots de travaux**
de votre instance (`/api/v3/work_packages`) deviennent des objets du projet ; **rien n’est jamais renvoyé à OpenProject**.
État : **testé sur serveur simulé** — jamais essayé sur une instance réelle.

1. **Prérequis côté OpenProject** : l’administrateur autorise l’authentification **Basic** de l’API ; vous créez votre **clé
   d’API** (Mon compte, Jetons d’accès).
2. **Connecteurs, Nouvelle connexion**, genre « Tableur d’échange », emplacement **Depuis un outil** : saisissez l’**adresse de votre
   OpenProject** (par exemple `https://openproject.mon-organisation.fr`, sans `/api/v3`), authentification **Identifiant et
   mot de passe d’application**, identifiant : le mot **`apikey`**, tel quel.
3. Après la création, saisissez votre **clé d’API** dans « Jeton d’accès ou clé d’API » (fiche « Accès à l’outil ») puis « Enregistrer dans le coffre » : elle reste
   dans le coffre du poste. **Tester la connexion** fait un seul `GET`.
4. **Analyser** puis **Appliquer** : les colonnes lues sont Titre, Statut, Type, Priorité, Auteur, Responsable (la personne
   assignée), Projet, Début, Échéance, Avancement (%), Mis à jour. Par défaut **tous les statuts** sont lus (OpenProject ne rend
   que les lots ouverts sans filtre) ; le champ facultatif « Filtres OpenProject » prend le JSON d’OpenProject, par exemple
   `[{"status":{"operator":"o","values":[]}}]` pour les lots ouverts seulement. Les **noms de statut, de type et de priorité
   sont ceux de votre instance** : associez-les aux états du projet dans l’analyse ; rien n’est supposé.

Les pages sont lues en suivant le lien « page suivante » que donne OpenProject (son paramètre `offset` est un numéro de page).
Un refus est rendu comme « accès refusé par l’outil (401 ou 403) » : vérifiez l’identifiant `apikey` et la clé, puis le réglage
Basic de l’API et vos droits de voir les lots de travaux. Un compte Project OS qui ne voit pas tous les objets du projet ne
crée rien par une synchronisation (garde « compte partiel »). Le secret se saisit dans le champ « Jeton d’accès ou clé d’API ».

## Azure DevOps Server (sur site) — simulé seulement

**Azure DevOps Server** se lit comme Redmine par connexion directe (« Depuis un outil »), en **lecture seule** : les **éléments de
travail** d'un projet de votre collection deviennent des objets du projet ; **rien n'est jamais renvoyé à Azure DevOps**.
État : **testé sur serveur simulé, jamais essayé sur une instance réelle**. Le serveur simulé a été écrit d'après les clients
publics de Microsoft (Rust, Python, Go, MCP) lus sur GitHub, pas d'après un Azure DevOps Server réel : le chemin, les
paramètres et les noms de champs sont ceux de ces clients ; ce qu'ils ne disent pas est **non établi**.

1. **Prérequis côté Azure DevOps** : vous créez un **jeton d'accès personnel** (Paramètres utilisateur, Jetons d'accès personnels)
   qui permet de lire les éléments de travail ; le droit de lire le flux de rapport des éléments de travail est propre au
   serveur et n'a pas été vérifié.
2. **Connecteurs, Nouvelle connexion**, genre « Tableur d'échange », emplacement **Depuis un outil** : saisissez l'**adresse de
   votre collection** (par exemple `https://devops.mon-organisation.fr/tfs/MaCollection`, sans le projet ni `/_apis`),
   authentification **Identifiant et mot de passe d'application**, identifiant : **un mot quelconque non vide** (par exemple
   `pat` ; le moteur l'exige, le jeton seul compte), puis le **nom exact du projet**.
3. Après la création, saisissez votre **jeton** dans « Jeton d’accès ou clé d’API » (fiche « Accès à l’outil ») puis « Enregistrer dans le coffre » : il reste
   dans le coffre du poste. **Tester la connexion** fait un seul `GET`.
4. **Analyser** puis **Appliquer** : colonnes lues Titre, Statut, Type, Responsable, Auteur, Étiquettes, Zone, Itération, Projet.
   Une seule ligne par élément (dernière révision). Aucune colonne de date : les noms de ces champs n'ont pas été lus dans les
   sources. Les **noms d'état et de type sont ceux de votre processus** : associez-les aux états du projet dans l'analyse.

Réglages facultatifs : « Version de l’API » (7.0 par défaut ; **la correspondance entre votre version d'Azure DevOps Server et la
version d'API n'est pas établie** : en cas de refus 400, essayez une autre version ; les valeurs 6.0 et 5.0 ne sont pas vérifiées) et « Types d’éléments » (par exemple `Task,Bug`).
Les pages sont lues avec le jeton de reprise rendu par le serveur. Le projet est dans l'adresse : une collection de plusieurs
projets demande une connexion par projet. Un refus est rendu comme « accès refusé par l'outil (401 ou 403) » : vérifiez le jeton,
sa durée de validité, ses droits et le nom du projet. Un compte Project OS qui ne voit pas tous les objets du projet ne crée rien
par une synchronisation (garde « compte partiel »). Les messages « mot de passe d'application » désignent ici votre jeton.

## Jira et Trello

### Jira Cloud — simulé seulement

**Jira Cloud** se lit comme Redmine par connexion directe (« Depuis un outil », connecteur « Jira Cloud : tickets »), en
**lecture seule** : les tickets de votre site deviennent des objets du projet ; **rien n’est jamais renvoyé à Jira**. État :
**testé sur serveur simulé** (essai d’intégration `conn-jt-jira.test.ts`, parcours e2e `conn-jt-jira.spec.ts`) ; **aucun site
Jira réel n’a été essayé**, et la documentation d’Atlassian n’a pas pu être ouverte pendant la construction : le chemin, la
pagination et la règle « JQL bornée » viennent d’extraits et sont **à confirmer** lors du premier essai sur un compte réel.

1. **Prérequis côté Atlassian** : créez un **jeton d’API** dans les réglages de sécurité de votre compte Atlassian (ce n’est pas
   votre mot de passe). Le jeton voit ce que votre compte voit dans Jira.
2. **Connecteurs, Nouvelle connexion**, genre « Tableur d’échange », emplacement **Depuis un outil**, connecteur **Jira Cloud :
   tickets** : adresse de votre site (par exemple `https://mon-organisation.atlassian.net`, sans `/rest/api/3`),
   authentification **Identifiant et mot de passe d’application** (la seule offerte), identifiant : **l’adresse électronique de
   votre compte Atlassian**.
3. Filtre facultatif **Requête JQL** : par exemple `project = ABC ORDER BY created ASC` pour un seul projet. Laissé vide, la
   connexion lit tous les tickets que votre compte voit (requête `created >= "1970-01-01"`). **Hypothèse, à confirmer sur un
   site réel** (documentation d’Atlassian non ouverte) : Jira refuserait une requête sans restriction (par exemple
   `ORDER BY created` seul) ; l’analyse afficherait alors « réponse inattendue de l’outil (400) ».
4. Après la création, saisissez le **jeton d’API** dans « Jeton d’accès ou clé d’API » puis « Enregistrer dans le coffre » : il
   reste dans le coffre du poste et part dans l’en-tête `Authorization` (Basic), jamais dans l’adresse. Les messages
   « mot de passe d’application » désignent ici ce jeton. **Tester la connexion** fait un seul `GET`.
5. **Analyser** (aperçu exact : rien n’est écrit) puis **Appliquer** (accord explicite). Colonnes lues : Clé (« ABC-12 »), Titre,
   Statut, Catégorie de statut (`new`, `indeterminate`, `done`, fixées par Jira), Type, Priorité Jira, Auteur, Responsable, Projet,
   Étiquettes, Échéance, Mis à jour. La description n’est pas lue (format riche d’Atlassian). Les **noms de statut, de type et de
   priorité sont ceux de votre site** : associez les statuts aux états du projet dans l’analyse. La colonne « Priorité Jira »
   n’est **pas** reliée d’office à la priorité de l’action : une priorité de Jira (« Moyenne », « Highest »…) n’est pas une
   valeur de la méthode et refuserait la ligne ; ne la reliez qu’avec une correspondance de valeurs.

Un ticket est retrouvé par son numéro interne : il reste le même ticket s’il change de projet ou de clé. Un compte Project OS
qui ne voit pas tous les objets du projet ne crée rien par une synchronisation (garde « compte partiel »).

### Trello — non réalisé

Trello n’est **pas encore lisible** : son API attend deux secrets (une clé d’API et un jeton) dans l’adresse ou dans un en-tête
`Authorization: OAuth …`, que les connexions actuelles ne savent pas porter sans mettre un secret hors du coffre. L’entrée
« Trello » du catalogue reste **« Conçu »**, jamais activable. Aucun profil d’import par fichier n’est fourni pour Trello.

## Messagerie — simulé seulement

> `STATUS.md` décrit la messagerie à la ligne UC-39 (Connecteurs). Elle n’a été essayée qu’avec des **serveurs de messagerie
> simulés** : aucun vrai serveur. Le chiffrement TLS est exigé par l’application, mais n’a jamais été essayé avec un vrai
> serveur ; pas d’OAuth, pas de pièces jointes. Un mot de passe renvoyé par le serveur est masqué dans les messages
> d’erreur (MC16-M-1 levé) ; un mot de passe de moins de 4 caractères est refusé au réglage. `STATUS.md` garde le
> mineur MC17-M-2 : « mot de passe de 3 caractères jamais masqué ; mot de passe coupé par le serveur sur deux lignes ». Ne la considérez pas comme fonctionnelle avec votre messagerie.

Section **Connecteurs**, région **Messagerie** : **Nouveau compte de messagerie** (nom du compte, serveur et port IMAP,
sécurité, identifiant), puis **Créer le compte**. La boîte est lue **en lecture seule** ; rien n’est lu ni envoyé par
défaut. Le mot de passe (d’application) est gardé dans le **coffre du poste** : si le coffre n’est pas disponible,
l’application refuse de l’enregistrer et le dit, et **Tester** l’indique aussi.

![Compte de messagerie : coffre indisponible, test refusé](images/m09-messagerie.webp)

Lire des messages pour en tirer des propositions, et envoyer un message après accord, sont prouvés seulement par des
tests d’intégration : ces écrans ne sont pas montrés ici.

## Outlook et Microsoft 365 — simulé seulement

**État (chantiers CONN-M365 et CONN-M365-2, 2026-11-18)** : connexion, lecture de l’agenda, invitation, courriel et
compte rendu joint sont construits et essayés contre un faux service de connexion et un faux serveur Microsoft Graph,
par des tests d’intégration (`tests/integration/conn-m365-*.test.ts`) et par un parcours à l’écran dans l’application
construite (`tests/e2e/conn-m365-ecrans.spec.ts`). Le catalogue des connecteurs dit « testé sur serveur simulé ».
**Aucun compte Microsoft réel n’a été essayé** : le service de Microsoft lui-même n’est pas prouvé. Project OS n’ouvre
pas encore votre navigateur (demande M365-D1 de la fiche `docs/chantiers/CONN-M365-2-ECRANS.md`) : l’adresse de connexion
est affichée pour être ouverte ou copiée.

Ce connecteur relie **votre** compte Microsoft 365 à ce poste, pour trois gestes : proposer à un projet les réunions de
votre agenda Outlook, inviter à une réunion par Outlook, envoyer un courriel depuis votre compte. Rien n’est lu sans
connexion, rien n’entre dans un projet et rien n’est envoyé sans votre accord. Le compte et ses jetons de connexion
restent sur ce poste : ils ne sont pas partagés avec l’équipe. L’historique de la vie du compte (création, connexion,
déconnexion, retrait) reste lui aussi sur ce poste et ne cite que le **libellé** du compte : ni votre adresse, ni
l’application, ni l’annuaire (ils se lisent dans la liste des comptes, par vous et par qui administre les connecteurs).
Dans le Journal, ces événements ne sont rendus qu’à l’Administrateur. Seul le résumé d’un envoi fait pour un projet
entre dans l’historique de ce projet ; il garde les adresses complètes.

### Qui peut relier un compte et envoyer

- Un **Administrateur** et un **Responsable de projet** peuvent relier **leur propre** compte Microsoft 365 (réponse du
  propriétaire du 2026-11-18). Dans le préréglage, ce sont les modifications du groupe « Connecteurs ». Un Contributeur,
  un Valideur ou un Observateur ne le peuvent pas.
- **Un compte Microsoft 365 ne sert qu’à la personne qui l’a relié** : elle seule se connecte, lit l’agenda et envoie
  avec lui. Personne d’autre, même administrateur, n’agit en son nom chez Microsoft.
- Un Responsable de projet lit l’agenda et envoie **pour ses projets seulement** : pas pour un projet où il n’a pas ce
  rôle, et pas le compte rendu d’une réunion d’un autre projet.
- Dans la liste, chacun ne voit que **ses propres** comptes. Seule une personne qui administre les connecteurs sur tout
  l’espace (le rôle Administrateur) voit ceux des autres ; elle peut les **déconnecter** ou les **retirer**, jamais s’en
  servir. Un Responsable de projet ne déconnecte ni ne retire le compte d’un autre.
- Dans un espace individuel (sans équipe), ces distinctions n’existent pas : il n’y a qu’une personne.

### Ce que le service informatique doit déclarer

Project OS ne fournit **aucun identifiant d’application** : votre organisation inscrit sa propre application dans
Microsoft Entra, puis vous communique deux valeurs. Liste exacte à transmettre au service informatique :

| À déclarer | Valeur |
|---|---|
| Plateforme | Applications mobiles et de bureau (client public, **sans secret d’application**) |
| Adresse de retour (URI de redirection) | `http://localhost` — sans port : Microsoft ignore le port d’une adresse `localhost` ; Project OS écoute sur un port libre de ce poste seulement, le temps de la connexion |
| Comptes pris en charge | Comptes de l’annuaire de l’organisation (locataire unique), sauf choix contraire du service informatique |
| Permissions **déléguées** de Microsoft Graph, toujours | `offline_access` (rester connecté sans redemander le mot de passe), `User.Read` (nom et adresse du compte connecté) |
| Permission pour l’agenda | `Calendars.Read` si vous ne faites que lire l’agenda ; `Calendars.ReadWrite` à la place si vous cochez l’invitation (créer l’événement de l’invitation ; Project OS ne modifie ni ne supprime aucun événement) |
| Permission pour le courriel | `Mail.Send`, seulement si vous cochez l’envoi de courriels |
| À communiquer en retour | l’**identifiant d’application (client)** et l’**identifiant de l’annuaire (locataire)** |

Aucune permission d’application (sans utilisateur) n’est demandée : Project OS agit en votre nom, avec vos seuls droits.
Selon les réglages de l’organisation, un administrateur peut devoir accorder le consentement pour ces permissions. Une
organisation sur un nuage national saisit en plus ses deux adresses (connexion et Microsoft Graph), en `https`.

### Créer le compte et se connecter

1. Section **Connecteurs**, région **Outlook et Microsoft 365** : **Ajouter un compte Microsoft 365**. Saisissez le **Nom du
   compte**, l’**Identifiant d’application (client)** et l’**Annuaire (locataire)** reçus du service informatique, puis cochez
   les usages voulus (**Inviter à une réunion par Outlook**, **Envoyer un courriel depuis mon compte**). La liste à déclarer
   se met à jour sous le formulaire. Une organisation sur un nuage national ouvre **Adresses (nuage national ou
   souverain)** pour saisir ses deux adresses. **Créer le compte**.
2. **Se connecter** : Project OS affiche l’adresse de connexion sous **Connexion en cours**. Vérifiez qu’elle commence
   par l’adresse de connexion de votre organisation, copiez-la et ouvrez-la dans votre navigateur, identifiez-vous chez
   Microsoft et acceptez les permissions. Votre mot de passe n’est jamais saisi dans Project OS. Vous avez 5 minutes.
   Limite connue : le retour se fait sur l’adresse locale `127.0.0.1` de ce poste ; si votre navigateur affiche « connexion
   refusée » au retour (il a joint `localhost` par l’adresse `::1` seulement), rien n’a fuité : recommencez avec un autre
   navigateur et signalez-le.
3. Le navigateur affiche « Connexion réussie » ; de retour dans Project OS, le compte est marqué **Connecté**, avec votre
   nom et votre adresse. **Tester** vérifie la liaison sans rien écrire ni envoyer.

Les jetons de connexion sont gardés dans le **coffre des secrets de ce poste**, jamais dans l’espace, une sauvegarde,
l’historique ni un message d’erreur. Sans coffre utilisable, la connexion est refusée. Si le compte passe à
**Reconnexion nécessaire** (jeton refusé ou expiré, coffre en échec), plus rien n’est lu ni envoyé tant que vous ne vous
êtes pas reconnecté. **Déconnecter** efface les jetons de ce poste ; pour retirer aussi l’autorisation donnée à
l’application du côté de Microsoft, adressez-vous au service informatique ou à la page de votre compte Microsoft
(Microsoft ne propose pas de retrait jeton par jeton). **Retirer le compte** l’enlève de la liste et efface ses jetons ;
les traces d’envoi sont conservées.

### Proposer des réunions de son agenda à un projet

1. Sur le compte connecté, **Proposer des réunions de mon agenda à un projet** : choisissez le **Projet**, les dates
   **Du** et **Au** (comprises, 366 jours au plus), puis **Choisir le fichier du relevé…** : le relevé est un fichier
   d’agenda `.ics`, enregistré hors de l’espace, à l’endroit que vous choisissez.
2. **Lire mon agenda** : Project OS lit les événements de la période (lecture seule). **Les événements marqués « privé »,
   « personnel » ou « confidentiel » dans Outlook sont écartés par défaut** : ils ne sont ni enregistrés dans le relevé ni
   montrés, seul leur nombre est dit. La case **Lire aussi mes événements privés, personnels ou confidentiels** les fait
   lire ; ils sont alors montrés avec leur marque.
3. Le tableau montre chaque événement avec sa **date et son heure**, et ce qui serait fait. **Aucun événement n’est retenu
   d’office** : cochez **Retenir** sur chaque ligne qui concerne le projet. Un événement annulé est signalé, jamais créé ni
   supprimé.
4. Cochez l’accord — il dit le nombre de réunions retenues —, puis **Ajouter au projet**. Avant ce geste, aucun objet
   n’est créé.

La suite est celle de l’agenda entrant ordinaire : la connexion d’agenda créée pour ce fichier apparaît dans la liste des
connexions, avec son historique ; un second relevé de la même période ne crée pas de doublon. L’événement qu’Outlook a
créé pour une **invitation envoyée depuis une réunion du projet** n’est pas reproposé (le relevé dit combien). Limites :
les heures sont celles du fuseau de ce poste ; le lieu est ajouté à la description ; les participants ne sont pas
repris ; le projet doit avoir un type de réunion ; un événement dont Outlook ne dit pas la confidentialité est tenu pour
normal ; une invitation envoyée avant cette version, ou dont Microsoft n’a pas rendu l’identifiant, n’est pas reconnue
(l’événement est alors proposé : ne le retenez pas).

### Inviter par Outlook, envoyer un courriel

Dans l’écran d’une réunion, le panneau **Outlook** n’apparaît que si un compte Microsoft 365 est connecté sur ce poste.

- **Inviter par Outlook** : objet, date, début, fin, lieu, invités, texte. Le jour est celui de la réunion ; une réunion
  n’a pas d’heure dans Project OS, les heures sont donc à saisir (aucune n’est proposée d’office). **Voir l’invitation exacte** montre la demande
  telle qu’elle sera remise à Microsoft ; cochez l’accord, puis **Envoyer l’invitation**. Outlook crée l’événement dans
  votre agenda et envoie lui-même l’invitation aux invités.
- **Envoyer un courriel depuis mon compte** : destinataires, objet, texte (en texte brut). **Compte rendu à joindre**
  propose les **versions publiées** du compte rendu de cette réunion, la dernière d’abord, ou **Ne rien joindre** ;
  **Format de la pièce jointe** : **Document Word (.docx)**, proposé d’abord, ou **Page web (.html)**. Il n’y a pas de
  PDF. Le fichier joint est exactement celui du bouton d’export de l’onglet « Compte rendu » (`CR-<référence>-v<n>`).
  **Voir le message exact** montre le message et, pour la pièce, son nom, son format, la version, sa taille et son
  empreinte ; le contenu encodé de la pièce n’est pas affiché. La case d’accord vient après cet aperçu et couvre le
  message **et** sa pièce ; puis **Envoyer**.

Seule une version **publiée** se joint, jamais le brouillon. Sans version publiée, le panneau l’écrit (« Publiez le
compte rendu avant de l’envoyer en pièce jointe ») et le courriel part sans pièce ; **Relire les versions publiées**
actualise la liste après une publication. Si le compte rendu est republié entre l’aperçu et l’envoi, l’accord ne vaut
plus : l’envoi est refusé et l’aperçu, à revoir, signale qu’une version plus récente existe.

**Taille** : une pièce de plus de **2 Mo** est refusée (« Rien n’a été envoyé ») ; Project OS n’envoie pas en plusieurs
morceaux. Pourquoi 2 Mo : la pièce est encodée deux fois (dans le message, puis le message entier pour Microsoft
Graph), la demande remise à Microsoft pèse donc environ 1,8 fois la pièce — moins de 4 Mo pour une pièce de 2 Mo
(mesuré sur le serveur simulé). **Cette borne reste à confirmer sur un compte réel** : aucun envoi vers Microsoft n’a
été observé, et Microsoft pourrait refuser plus tôt ou accepter davantage. Ce qui a été lu : la documentation de
Microsoft Graph, « Attach large files to Outlook messages or events » (fichier de moins de 3 Mo : ajout direct d’une
pièce ; de 3 à 150 Mo : session d’envoi en morceaux), lue le 2026-11-18 dans le dépôt public de cette documentation
(`microsoftgraph/microsoft-graph-docs-contrib`, page datée du 2024-11-07 ; le site learn.microsoft.com n’était pas
joignable depuis le poste de construction). Les pages « Send emails with MIME content using the Outlook mail API »
(2024-11-07) et « user: sendMail » (2024-06-21) ne donnent pas de limite propre à l’envoi MIME et renvoient aux limites
d’Exchange Online.

Un accord ne sert qu’une fois : le même envoi ne peut pas partir deux fois, et si l’issue d’un envoi est inconnue
(liaison coupée), Project OS vous demande de vérifier dans Outlook avant de recommencer. Chaque envoi laisse une trace
dans l’historique du projet et sous **Envois pour cette réunion** : date, auteur, destinataires, objet, nom de la pièce
jointe, issue — **jamais le texte ni le contenu de la pièce** (la trace du poste garde aussi la taille et l’empreinte de
la pièce). Une réunion annulée ne propose aucun envoi. Limites : texte brut seulement ; une seule pièce, le compte rendu
publié de la réunion ; la réponse des invités se lit dans Outlook, pas dans Project OS.

Dans le **Journal**, ces événements se filtrent sous les genres **Compte Microsoft 365** (vie du compte, sur ce poste)
et **Envoi par Microsoft 365** (résumé d’un envoi, dans le projet). L’**export anonymisé** remplace l’adresse, le nom et
le libellé du compte Microsoft 365 d’une autre personne, ainsi que la liste des destinataires de la trace. Limite
connue : les adresses des destinataires citées dans le résumé d’un envoi (historique du projet) y restent en clair
(demande M365-2-D2 de la fiche du chantier). Autre limite : le libellé d’un compte étant remplacé partout dans
l’export, un libellé fait d’un mot courant (« Outlook ») fait remplacer ce mot dans tout le document ; préférez un
libellé distinctif.

## Fournisseurs

La section **Fournisseurs** liste les fournisseurs possibles (stockage, transcription, assistants) avec leur état
**tel que l’application l’affiche** : « conçu », « testé sur serveur simulé »… Aucun n’est « vérifié sur un compte
réel ».

![Catalogue des fournisseurs](images/m01-fournisseurs.webp)

Pour en utiliser un : **Configurer…**, renseignez l’adresse et, si besoin, la clé, **Tester la connexion**, choisissez
le **Modèle**. Les clés sont gardées dans le **coffre du poste**, jamais dans l’espace. **Activer…** n’est possible
qu’après un test réussi et un accord explicite. Pour une connexion d’assistant, l’accord se donne **assistant par
assistant** : le dialogue « Activer … » propose une case par assistant, aucune cochée d’avance, et refuse d’activer si
aucune n’est cochée. Pour la transcription, il faut cocher « J’accepte que ces données soient envoyées à cette
destination ».

## Assistant « Réunion — actions » — simulé seulement

Si un assistant est activé, le projet affiche un onglet **Assistants**. Collez le texte d’un compte rendu, puis :

1. **Voir les données envoyées** : l’aperçu montre la destination et le contenu exact de la requête ;

![Aperçu des données envoyées](images/m02-apercu.webp)

2. **Envoyer à …** : la réponse devient des **propositions**. « Aucun élément n’a été créé » tant qu’une personne n’a
   pas validé ;
3. **Valider** ou **Rejeter** chaque proposition.

Une **Réunion source (facultatif)** peut être choisie : ses notes générales remplissent le texte à envoyer s’il est vide, et
les propositions validées apparaissent ensuite dans l’onglet **Propositions** de cette réunion (« Éléments produits par
cette réunion »).

![Assistant appliqué à une réunion](images/m08-assistant-reunion-source.webp)

![Propositions de l’assistant](images/m03-propositions.webp)

> Parcours testé avec un **serveur d’assistant simulé**. Aucun fournisseur réel (OpenAI, Anthropic, Gemini, Azure
> OpenAI, Ollama) n’a été essayé avec un vrai compte.

## Assistants de projet, d’administration et « Réunion — résumé »

Trois assistants s’ajoutent à « Réunion — actions ». Tous sont facultatifs, **simulés seulement** (voir les limites
plus bas) et sans aucun effet sur vos données : leur réponse n’est jamais officielle et ne modifie rien.

| Assistant | Où le trouver | Ce qu’il fait |
|---|---|---|
| **Projet — questions et point** | Onglet **Assistants** du projet | **Question sur le projet** ou **Point sur le projet**, à partir des éléments listés à l’aperçu |
| **Administration — configuration** | Section **Fournisseurs** | Répond sur la configuration des méthodes publiées de l’espace : ni comptes, ni rôles, ni journal |
| **Réunion — résumé** | Compte rendu d’une réunion, choix « Un résumé rédigé par une IA » | Rédige un résumé de la transcription de la réunion |

**Pour commencer.** Dans **Fournisseurs**, configurez une connexion, testez-la, puis **Activer…** en cochant les
assistants autorisés. Un assistant n’apparaît que si une connexion activée lui est accordée. Une connexion déjà
activée sans l’accord voulu se désactive, puis se réactive en cochant l’assistant. Quand un genre de données est
ajouté après l’accord, **Renouveler l’accord** apparaît.

**Chaque envoi suit les mêmes pas.** Saisissez votre question (ou, pour le résumé, ouvrez la réunion), puis **Voir les
données envoyées** (pour le résumé : **Voir ce qui serait envoyé**). L’aperçu montre la destination, le modèle, si les
données quittent ce poste, les éléments qui partent et ceux qui ne partent pas, les coûts et limites saisis (sinon
« inconnu ») et le contenu exact de la requête. Rien ne part avant **Envoyer à …** (pour le résumé : **Envoyer**).
Pour Projet et Administration, un aperçu ne sert qu’une fois : un nouvel envoi demande un nouvel aperçu.

**La réponse.** Elle s’affiche en texte brut. Les sources citées n’ouvrent une fiche que si l’application les reconnaît
dans le projet affiché ; une réponse sans aucune source reconnue porte un avertissement. Une source reconnue prouve que
la référence a été envoyée, pas que l’affirmation est exacte : relisez toujours. Pour Projet et Administration, la
question et la réponse sont gardées **sur ce poste, pour vous seul** (liste « Réponses gardées pour vous sur ce
poste ») ; **Effacer cette réponse** les efface après confirmation, la trace de l’envoi reste, sans contenu. Elles se
retrouvent dans les sauvegardes de ce poste. Le résumé n’est **pas gardé** tant que vous ne cliquez pas sur **Reprendre
dans le compte rendu** : il est alors écrit dans la section « Résumé proposé par une IA », avec le nom de l’assistant,
le modèle, la destination, qui l’a repris et la date.

**Choisir les données envoyées à l’IA (administrateur).** Par défaut, l’assistant « Projet » n’envoie que le
minimum : le nom du projet et son étape ; pour chaque élément des types choisis, sa référence, son type, son titre, son
état, son étape et ses dates. Dans **Fournisseurs**, le panneau **Données envoyées à l’IA** permet à un administrateur
de cocher ce qui peut partir **en plus** — aucune case n’est cochée d’avance :

| Donnée | Ce qui part quand elle est cochée |
|---|---|
| **Textes longs** | Le contenu des champs de texte long des éléments envoyés (description, commentaire…), coupé à 1 500 caractères par champ |
| **Personnes** | Les noms saisis dans les champs « personne » des éléments envoyés (responsable, demandeur…). Décochée, cette case ne retire que ces champs : voir la mise en garde sous le tableau |
| **Montants** | Les montants prévu, engagé et réalisé des lignes budgétaires que la méthode du projet désigne ; aucun autre nombre |

**Un nom peut partir sans la case « Personnes ».** Un nom écrit dans le titre d’un élément part toujours : le titre
fait partie du minimum. Un nom écrit dans un texte long part si « Textes longs » est coché. Il en va de même d’un
montant écrit dans un titre ou dans un texte long.

1. Cochez les données voulues, puis **Enregistrer le réglage**. Le choix vaut pour tous les comptes.
2. Sous « Accord de chaque connexion pour ces données », cochez la phrase d’accord de chaque connexion concernée, puis
   **Donner l’accord**. Tant qu’une connexion n’a pas cet accord, ses demandes à l’assistant « Projet » sont **refusées**
   et rien n’est envoyé ; le message dit quelles données manquent à l’accord.
3. À chaque demande, l’aperçu dit ce qui a été ajouté et ce qui a été **retiré avant l’envoi** (par exemple « textes
   longs (3), personnes (2) »), et « Contenu exact de la requête » montre le texte qui partira.

Décocher une donnée la retire aussi des accords déjà donnés : la recocher redemande l’accord. L’accord tombe également
si la destination de la connexion change ou si son accord général est retiré ou renouvelé. Si le réglage ou l’accord
change pendant un envoi, la réponse reçue n’est ni affichée ni gardée. Chaque changement est inscrit au journal.

L’assistant « Projet » n’envoie **jamais**, quel que soit ce réglage : transcriptions, enregistrements, fichiers et
contenu des documents, historique, éléments supprimés, autres projets, secrets, cotation des risques, et tout nombre qui
n’est pas un montant de ligne budgétaire. Si trop de données sont cochées pour une seule demande, une donnée entière est
retirée (la plus volumineuse d’abord) : l’aperçu le dit, et le texte envoyé prévient l’assistant que certains éléments
ne lui ont pas été transmis.

**Ce réglage ne concerne que l’assistant « Projet » ; il ne retire rien des autres envois.** « Réunion — résumé » et
« Réunion — actions » envoient la transcription entière (ou le texte) que vous leur donnez, noms et propos compris ; la
transcription par un service extérieur envoie l’enregistrement audio. Chacun de ces envois a son propre accord, montré
avant l’envoi.

**En espace d’équipe, ce réglage n’est pas encore partagé entre les postes** : il vaut pour le poste où il a été fait.
Sur un poste où il n’a pas été fait — un poste qui vient de rejoindre l’équipe, par exemple — **aucune** de ces trois
données n’est envoyée. Le panneau le rappelle. En équipe, seul un compte qui a le droit « Lire le
réglage des données envoyées à l’IA » (groupe « Utilisation de l’IA ») voit ce réglage et le nom de qui l’a fait ; les
préréglages Contributeur, Valideur et Observateur ne l’ont pas.

**Limites.**

- **Réglages et clés par poste.** La connexion, sa clé et l’accord ne valent que pour ce poste ; ils ne suivent pas le
  compte sur un autre poste, y compris dans une équipe. L’écran le rappelle pour Projet et Administration.
- **Données minimales envoyées, selon l’assistant.** Projet : le nom du projet et son étape, et les éléments des types
  du projet (référence, type, titre, état, étape, dates). Administration : les versions publiées des méthodes (types,
  champs, états, étapes) ; les textes de configuration partent **tels que saisis** et peuvent nommer un projet.
  Résumé : des consignes fixes et la transcription de la réunion, en une seule demande. Les éléments non lisibles avec
  vos droits ne partent pas. L’aperçu liste les « classes de données autorisées » par l’accord de la connexion. Les
  textes longs, personnes et montants qu’un administrateur a cochés pour l’assistant « Projet » ne figurent pas dans cette
  liste : l’aperçu les dit dans ses mentions (« Données ajoutées par le réglage de l’espace », « Données retirées avant
  l’envoi ») et dans « Contenu exact de la requête » (« Choisir les données envoyées à l’IA », plus haut).
- **Droits.** L’assistant Projet demande de pouvoir lire le projet entier : pas d’assistant sur une copie partielle.
  En équipe, il faut avoir choisi son compte (« Choisissez votre compte pour utiliser l’assistant. »). Le résumé n’est
  proposé qu’en espace individuel et si la réunion a une transcription sur ce poste.
- **Essais sur serveur simulé seulement.** Aucun fournisseur réel n’a été essayé avec un vrai compte. Le catalogue
  affiche « testé sur serveur simulé » ; la qualité et le format de la réponse dépendent du modèle choisi.
- **Un accord distinct.** L’accord est donné assistant par assistant : accorder « Projet » n’autorise ni
  « Administration » ni « Réunion — résumé ». Il ne couvre pas la transcription audio, qui a son propre accord.
- **Sans assistant, rien ne change.** Aucune IA n’est nécessaire ; tout le reste de l’application fonctionne sans
  connexion.
