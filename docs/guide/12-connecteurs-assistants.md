# 12. Connecteurs, fournisseurs et assistants

Cas d’usage : UC-39, UC-40, UC-41. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `a7e7ec32`) |
|---|---|
| Connecteur par fichier : tableur d’échange CSV ou Excel `.xlsx` | Vérifié sous Linux (e2e `connectors.spec.ts`) |
| Connecteur par fichier : agenda ICS sortant | Vérifié sous Linux (e2e `connectors.spec.ts`) |
| Connexion directe en lecture seule : Redmine | **Simulé seulement** : testé sur serveur simulé, aucun Redmine réel essayé (e2e `connectors-sources.spec.ts`, `STATUS.md` UC-39) |
| Connexion directe en lecture seule : GLPI (versions 10 à 12), tickets d’un projet | **Simulé seulement** : testé sur GLPI simulé écrit d’après le code de GLPI (test d’intégration `connectors-glpi.test.ts`, e2e `conn-glpi.spec.ts`) ; aucun GLPI réel essayé (D-347) |
| Connexion directe en lecture seule : GitLab auto-hébergé, OpenProject | **Simulé seulement** : tests d’intégration sur serveur simulé (`connectors-gitlab.test.ts`, `connectors-openproject.test.ts`), sans e2e ; aucune instance réelle essayée |
| Connexion directe en lecture seule : GitHub (github.com et GitHub Enterprise Server), tickets d’un dépôt | **Simulé seulement** : testé sur serveur simulé (test d’intégration `connectors-github.test.ts`, e2e `conn-github.spec.ts`), demandes de fusion écartées ; aucun GitHub réel essayé |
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

Les objets créés par la synchronisation indiquent leur provenance (connexion, fichier, ligne). La fiche dit « Repris de <connexion ou outil> le <date> » et l'issue de la dernière synchronisation de la connexion. Après un échec, l'historique de la connexion dit la cause en mots (connexion à l'outil, accès refusé, format, limite, modification faite en même temps ailleurs, ou cause non reconnue) et si elle est temporaire (« réessayez plus tard ») ou demande une action. Une lecture impossible de l'outil au moment d'appliquer y est aussi inscrite. Chaque synchronisation
est inscrite à l’historique du projet et au détail de la connexion.

![Après redémarrage](images/j04-apres-redemarrage.webp)

## Publier un agenda

**Nouvelle connexion**, **Agenda (ICS)**, choisissez le fichier et le **Nom de l’agenda**. Les échéances et réunions
du projet sont écrites dans un fichier `.ics` que votre agenda peut lire (sens unique : du projet vers le fichier).

**Heures des réunions.** Une réunion qui a une heure de début et de fin (dialogue **Planifier une réunion**, ou bloc
**Horaire** d’**Avant la séance**) est écrite de son début à sa fin, dans le fuseau horaire du poste où les heures ont été
posées (par exemple Europe/Paris) ; une réunion sans heures, une échéance et un jalon restent en **journée entière**. Quand
vous déplacez une réunion (autre jour ou autres heures), le prochain export garde le même événement et en monte le numéro
de révision : l’agenda qui relit le fichier, ou la collection CalDAV, remplace l’ancienne entrée, sans doublon. Vérifié sous
Linux sur fichier ICS (e2e `mandat-heures.spec.ts`) et sur serveur CalDAV simulé ; aucun import dans un vrai Outlook,
Exchange ou Google Agenda n’a été joué.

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
de l’API sur l’instance. Si l’analyse d’une connexion « Depuis un outil » est refusée parce que sa **clé de comparaison** manque
ou est illisible sur ce poste (coffre des secrets remplacé, autre session, poste restauré), une personne qui administre l’espace
peut choisir **Réinitialiser la comparaison de cette connexion…** puis confirmer : aucun lien n’est supprimé ni aucun objet
modifié, et les champs dont la valeur diffère entre l’outil et le projet sont rendus en conflit, à arbitrer.

## GLPI (auto-hébergé, versions 10 à 12) — simulé seulement

Les **tickets d’un projet GLPI** deviennent des objets du projet, sans export de fichier, en **lecture seule** : rien n’est
jamais renvoyé à GLPI. État : **testé sur GLPI simulé** (écrit d’après le code de GLPI 10, 11 et 12) ; aucun GLPI réel
essayé (D-347). L’import d’un fichier CSV exporté de GLPI reste possible (guide 10).

1. **À demander à l’administrateur de GLPI** (Configuration, Générale, onglet API) : « Activer l’API Rest » et « Activer la
   connexion avec un jeton externe » ; un client d’API qui accepte l’adresse de votre poste ; s’il a fixé un **jeton
   d’application** pour ce client, demandez-le.
2. **Votre clé** : dans GLPI, Mes préférences, onglet « Clés d’accès distant », « Jeton d’API » (Régénérer, puis copier). Elle
   donne **les droits de votre compte GLPI** : gardez-la comme un mot de passe.
3. **Connecteurs, Nouvelle connexion**, « Depuis un outil », connecteur **GLPI : tickets d’un projet** : numéro du projet GLPI
   (l’« ID » de sa fiche), adresse de GLPI telle qu’elle s’ouvre dans le navigateur (par exemple
   `https://glpi.mon-organisation.fr`), authentification **Clé d’accès personnelle**.
4. Après la création, saisissez la clé et, s’il en faut un, le jeton d’application, puis « Enregistrer dans le coffre » : ils
   sont gardés ensemble (en ressaisissant la clé, ressaisissez aussi le jeton d’application). **Tester la connexion** ouvre une
   session GLPI, lit la première page, puis ferme la session.
5. **Analyser** puis **Appliquer** : colonnes Titre, Statut, Priorité, Urgence, Type, Catégorie, Ouverture, Échéance,
   Résolution, Clôture, Mis à jour, Entité. Statut, priorité, urgence et type sont écrits avec les mots de GLPI (« Nouveau »,
   « En cours (Attribué) », « En attente », « Résolu », « Clos »…). Aucune colonne de personne (demandeur, technicien) ni de
   texte libre n’est lue.

À chaque lecture, une session GLPI est ouverte avec la clé puis **fermée**, même en cas d’échec ; la clé ne part qu’à
l’ouverture, jamais dans une adresse ; le jeton de session n’est jamais gardé. Un refus de GLPI est expliqué par un texte de
Project OS (connexion par jeton désactivée, clé non reconnue, jeton d’application exigé, droit manquant…). Limites : GLPI 9.5
ne permet pas de chercher les tickets par projet (refus qui le dit) ; un numéro de projet inconnu donne 0 ticket ; 2 500 tickets
au plus par projet (50 pages de 50) ; si l’administrateur a baissé le nombre de lignes par page sous 50, la lecture s’arrête
avec un message qui le dit. La connexion par la page de GLPI dans le navigateur (GLPI 11 et suivants, D-285) n’est pas encore
réalisée.

**Changer d’outil** : retirez l’ancienne connexion, puis créez la nouvelle. À son premier échange, les éléments déjà repris sont retrouvés par leur titre (ligne « rapprochée … par son titre ») : ni doublon ni perte ; ils sont ensuite suivis par le numéro du nouvel outil, et leur fiche dit « suivi aujourd’hui par <outil>, numéro … ». Ce n’est pas le même élément ? Choisissez « Créer l’objet dans Project OS » sur la ligne. Un titre porté par plusieurs éléments ou enregistrements n’est rapproché de rien : la ligne le dit et est ignorée, sauf si vous choisissez de créer l’élément. Si l’ancienne connexion n’est pas retirée, rien n’est rapproché. Ce rapprochement n’a lieu qu’au premier échange. État : **testé sur outils simulés** (Redmine puis OpenProject).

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
par une synchronisation (garde « compte partiel »). Le choix d'authentification « Identifiant et mot de passe d'application » désigne ici votre jeton ; la fiche d'accès et les
messages du coffre le nomment « jeton d'accès ou clé d'API » (par exemple « Aucun jeton d'accès ni clé d'API enregistré dans
le coffre du poste »).

## Jira et Trello

### Jira Cloud — simulé seulement

**Jira Cloud** se lit comme Redmine par connexion directe (« Depuis un outil »), en **lecture seule** : les tickets d’**un
projet** de votre site deviennent des objets du projet ; **rien n’est jamais renvoyé à Jira**. État : **testé sur serveur
simulé** (essai d’intégration `conn-jt-jira.test.ts`, parcours e2e `conn-jt-jira.spec.ts`) ; **aucun site Jira réel n’a été
essayé**, et la documentation d’Atlassian n’a pas pu être ouverte pendant la construction : le chemin, la pagination, la
forme d’une clé de projet et les règles de la requête JQL viennent d’extraits et sont **à confirmer** lors du premier essai
sur un compte réel.

1. **Prérequis côté Atlassian** : créez un **jeton d’API** dans les réglages de sécurité de votre compte Atlassian (ce n’est pas
   votre mot de passe). Le jeton voit ce que votre compte voit dans Jira.
2. **Connecteurs, Nouvelle connexion**, genre « Tableur d’échange », emplacement **Depuis un outil**, connecteur **Jira Cloud :
   tickets d’un projet** : adresse de votre site (par exemple `https://mon-organisation.atlassian.net`, sans `/rest/api/3`),
   authentification **Identifiant et mot de passe d’application** (la seule offerte ; toute autre est refusée), identifiant :
   **l’adresse électronique de votre compte Atlassian**.
3. **Projet Jira** (obligatoire) : la **clé** du projet (par exemple `ABC` : les lettres qui précèdent le numéro d’un ticket
   « ABC-12 »), en majuscules, chiffres et « _ » admis après la première lettre, 2 à 10 caractères. **Sans projet, la connexion
   n’est pas créée** et aucune requête ne part. La connexion lit les tickets de ce projet seulement
   (`project = "ABC" ORDER BY created ASC`) ; pour plusieurs projets, créez une connexion par projet.
4. **Requête JQL facultative** : choisissez à la place le connecteur **Jira Cloud : tickets d’un projet, filtrés par une requête
   JQL**. La requête saisie **s’ajoute** au projet, entre parenthèses (`project = "ABC" AND (votre requête) ORDER BY created
   ASC`) : elle ne peut pas lire hors du projet choisi (réponse du propriétaire du 2026-11-18 : « Reste dans le projet »).
   Exemples : `status = "En cours"`, `labels in (web, urgent)`, `summary ~ "l'intranet"`. La règle exacte de la requête saisie :
   - elle ne contient pas les mots `ORDER BY` (majuscules ou minuscules, un ou plusieurs blancs entre les deux), **même dans
     un texte entre guillemets** : le tri est fixé. Un mot qui se termine seulement par « order » (« border by ») est admis ;
   - ses parenthèses sont équilibrées, sur trois niveaux d’imbrication au plus ;
   - un texte se cite entre **guillemets doubles** ; dedans, tout caractère est admis (apostrophe comprise) sauf le guillemet
     double, la parenthèse et la barre oblique inverse ;
   - hors des guillemets doubles, ni apostrophe ni barre oblique inverse (`summary ~ 'intranet'` est refusé : écrivez
     `summary ~ "intranet"`).
   Toute autre requête est refusée avec le message « hors de la forme attendue », avant toute requête vers Jira.
5. Après la création, saisissez le **jeton d’API** dans « Jeton d’accès ou clé d’API » puis « Enregistrer dans le coffre » : il
   reste dans le coffre du poste et part dans l’en-tête `Authorization` (Basic), jamais dans l’adresse. Sans jeton enregistré,
   le message est « Aucun jeton d’accès ni clé d’API enregistré dans le coffre du poste ». **Tester la connexion** fait un
   seul `GET`.
6. **Analyser** (aperçu exact : rien n’est écrit) puis **Appliquer** (accord explicite). Colonnes lues : Clé (« ABC-12 »), Titre,
   Statut, Catégorie de statut (`new`, `indeterminate`, `done`, fixées par Jira), Type, Priorité Jira, Auteur, Responsable, Projet,
   Étiquettes, Échéance, Mis à jour. La description n’est pas lue (format riche d’Atlassian). Les **noms de statut, de type et de
   priorité sont ceux de votre site** : associez les statuts aux états du projet dans l’analyse. La colonne « Priorité Jira »
   n’est **pas** reliée d’office à la priorité de l’action : une priorité de Jira (« Moyenne », « Highest »…) n’est pas une
   valeur de la méthode et refuserait la ligne ; ne la reliez qu’avec une correspondance de valeurs.

**Connexion Jira créée avant cette version** (sans projet) : elle affiche « Le connecteur a changé : vérifiez les
correspondances » et ne lit plus rien tant qu’elle n’est pas réglée de nouveau : ouvrez-la, **Modifier**, saisissez le projet,
enregistrez. Si cette connexion portait une requête dans l’ancien filtre « Requête JQL », ce filtre **n’est pas repris** : le
formulaire n’envoie que ce que le connecteur demande aujourd’hui (le projet). Pour garder une requête, choisissez dans
« Modifier » le connecteur « Jira Cloud : tickets d’un projet, filtrés par une requête JQL » et saisissez-la de nouveau.
Les objets déjà créés restent en place ; **non essayé** : ce que la connexion réglée de nouveau propose pour eux — lisez
l’aperçu avant d’appliquer, pour ne pas créer de doublons.

Un ticket est retrouvé par son numéro interne : il reste le même ticket s’il change de projet ou de clé. Un compte Project OS
qui ne voit pas tous les objets du projet ne crée rien par une synchronisation (garde « compte partiel »).

### Trello — simulé seulement

**Trello** se lit par connexion directe (« Depuis un outil »), en **lecture seule** : **rien n’est jamais renvoyé à Trello**.
État : **testé sur serveur simulé** (essai d’intégration `conn-jt2-trello.test.ts`, parcours e2e `conn-jt2-trello.spec.ts`) ;
**aucun compte Trello réel n’a été essayé**, et la documentation d’Atlassian n’a pas pu être ouverte pendant la construction :
les chemins, les champs, la forme de l’en-tête d’authentification et le comportement des tableaux très fournis sont des
**hypothèses à confirmer** lors du premier essai sur un compte réel.

Trois connecteurs, un par ressource :

| Connecteur | Ce qu’il lit | Paramètre |
|---|---|---|
| **Trello : cartes d’un tableau** | les cartes ouvertes d’un tableau : Titre, Description, Liste (identifiant), Échéance, Échéance tenue, Début, Étiquettes, Adresse, Dernière activité | Tableau Trello |
| **Trello : listes d’un tableau** | les listes ouvertes d’un tableau : Titre (nom de la liste), Tableau (identifiant), Position | Tableau Trello |
| **Trello : tableaux du compte** | les tableaux ouverts du compte : Titre, Description, Adresse, Identifiant court, Dernière activité | aucun |

1. **Prérequis côté Trello** : Trello attend **deux secrets** : une **clé d’API** (celle d’un « Power-Up » de votre espace de
   travail Trello, page d’administration des Power-Ups) et un **jeton** créé depuis cette même page pour votre compte. Le
   jeton voit ce que votre compte voit ; un jeton en lecture suffit.
2. **Connecteurs, Nouvelle connexion**, genre « Tableur d’échange », emplacement **Depuis un outil**, connecteur **Trello : cartes
   d’un tableau** : adresse `https://api.trello.com` (sans `/1`), authentification **Clé d’API et jeton** (la seule offerte ;
   aucun identifiant n’est demandé).
3. **Tableau Trello** : l’identifiant qui figure dans l’adresse du tableau (`https://trello.com/b/IDENTIFIANT/nom-du-tableau`),
   lettres et chiffres seulement. Le connecteur « Trello : tableaux du compte » en donne la liste (colonne « Identifiant court »).
4. Après la création, saisissez la clé dans **Clé d’API Trello** et le jeton dans **Jeton Trello** (deux champs masqués), puis
   « Enregistrer dans le coffre » : les deux sont exigés ensemble. Ils sont gardés **ensemble, dans une seule entrée du coffre
   du poste**, liée à l’adresse de l’API : « Effacer le secret » efface la clé et le jeton ; un changement d’adresse demande de
   les ressaisir. Ils partent **dans un en-tête** de la requête (`Authorization`), **jamais dans l’adresse**, et ne sont jamais
   écrits dans l’espace, ses sauvegardes, l’historique ni un message d’erreur. Une valeur de moins de 4 caractères, ou qui
   contient un espace, un retour à la ligne, un guillemet, une barre oblique inverse ou un caractère accentué, est refusée (les
   blancs d’un copier-coller en début et en fin sont retirés par l’écran). Si la fiche affiche « Secret à ressaisir », la
   valeur gardée n’est pas une clé et un jeton valables pour cette adresse : saisissez les deux de nouveau.
5. **Tester la connexion** (un seul `GET`), **Analyser** (aperçu exact : rien n’est écrit), puis **Appliquer** (accord explicite).
   Un refus de Trello est rendu comme « accès refusé par l’outil (401) » : vérifiez la clé, le jeton et sa durée de validité.

Limites connues :

- **Liste d’une carte** : une carte ne porte que l’**identifiant** de sa liste, pas son nom. Pour suivre l’état, reliez la colonne
  « Liste (identifiant) » au statut et associez chaque identifiant à un état du projet dans l’analyse. Le connecteur « Trello :
  listes d’un tableau » lit le nom et l’identifiant de chaque liste ; **non vérifié à l’écran** : que l’aperçu montre cet
  identifiant en face du nom. Les noms de liste ne sont donc pas encore lisibles directement sur une carte.
- **Tableau très fourni** : la lecture tient en **une seule réponse** de Trello, sans pagination. Le plafond supposé de Trello
  est de **1 000** cartes, listes ou tableaux par réponse (hypothèse non vérifiée sur un compte réel). Une réponse qui atteint
  ce plafond (cartes archivées comprises, si Trello les rend) est **refusée** : « La source a rendu le plafond de 1 000
  enregistrements sans annoncer de page suivante : la lecture est peut-être incomplète. » Rien n’est alors conclu ni écrit :
  un tel tableau n’est pas lisible par cette connexion (archivez des cartes ou scindez le tableau). **Limite** : si le plafond
  réel de Trello était inférieur à 1 000, une lecture tronquée ne serait pas détectée ; l’essai réel doit le relever.
- **Cartes, listes et tableaux archivés** : jamais lus. Une carte archivée après avoir été lue apparaît donc comme disparue à
  l’analyse suivante.
- **Échéance et début** : le jour retenu est celui de la date en temps universel ; une échéance tard le soir ou tôt le matin
  (heure de Paris) peut être décalée d’un jour. L’heure n’est pas lue.
- **Étiquettes** : les noms seulement ; une étiquette sans nom (couleur seule) n’est pas lue. Membres, commentaires, listes de
  contrôle et pièces jointes ne sont pas lus.
- Aucun profil d’import par fichier n’est fourni pour Trello.

## Messagerie — simulé seulement

> `STATUS.md` décrit la messagerie à la ligne UC-39 (Connecteurs). Elle n’a été essayée qu’avec des **serveurs de messagerie
> simulés** : aucun vrai serveur. Le chiffrement TLS est exigé par l’application, mais n’a jamais été essayé avec un vrai
> serveur ; pas d’OAuth ; une seule pièce jointe possible, le compte rendu publié d’une réunion (voir la fin de cette
> section). Un mot de passe renvoyé par le serveur est masqué dans les messages
> d’erreur (MC16-M-1 levé) ; un mot de passe de moins de 4 caractères est refusé au réglage. `STATUS.md` garde le
> mineur MC17-M-2 : « mot de passe de 3 caractères jamais masqué ; mot de passe coupé par le serveur sur deux lignes ». Ne la considérez pas comme fonctionnelle avec votre messagerie.

Section **Connecteurs**, région **Messagerie** : **Nouveau compte de messagerie** (nom du compte, serveur et port IMAP,
sécurité, identifiant), puis **Créer le compte**. La boîte est lue **en lecture seule** ; rien n’est lu ni envoyé par
défaut. Le mot de passe (d’application) est gardé dans le **coffre du poste** : si le coffre n’est pas disponible,
l’application refuse de l’enregistrer et le dit, et **Tester** l’indique aussi.

![Compte de messagerie : coffre indisponible, test refusé](images/m09-messagerie.webp)

**Messagerie d’envoi seul (mandat D-288, tranche envois).** Pour envoyer par le relais de messagerie de votre organisation,
sans boîte à lire, cochez **Envoi seul (relais de l’organisation, sans boîte à lire)** : les champs IMAP disparaissent ;
indiquez le serveur, le port et la sécurité SMTP, l’adresse d’expéditeur et, si le relais en demande un, l’identifiant.
Laissez l’identifiant vide pour un relais ouvert à ce poste : aucun mot de passe n’est alors demandé. **Tester** ne joint
que le relais ; **Lire les derniers messages** n’est pas proposé. L’identification se fait en `AUTH PLAIN` quand le
serveur la propose, sinon en `AUTH LOGIN` (relais qui n’offre que lui) ; un serveur qui ne propose ni l’une ni l’autre est
refusé avec la liste de ce qu’il annonce. Les refus sont nommés : certificat du serveur non reconnu, identifiant ou mot de
passe refusé, relais refusé pour une adresse (le serveur n’accepte pas d’acheminer le message : à voir avec le service
informatique) ; dans tous ces cas, rien n’est remis. Essayé contre un relais simulé seulement, jamais contre un relais
réel.

Lire des messages pour en tirer des propositions est prouvé seulement par des tests d’intégration. Envoyer un message
après accord est prouvé par des tests d’intégration et par des parcours à l’écran dans l’application assemblée, toujours
contre un serveur simulé : ces écrans ne sont pas montrés ici.

**Compte rendu en pièce jointe (chantier BAO-9, étape 2).** Sur l’écran d’une réunion, le panneau **Envoyer le compte
rendu (messagerie du projet)** joint une version **publiée** du compte rendu, en document Word ou en page web, à un
message envoyé par la messagerie du projet. Il ne paraît que si une messagerie avec serveur d’envoi et mot de passe est
reliée au projet et si votre compte a le droit d’envoyer par elle. Le fichier joint est celui de l’export du compte
rendu ; la même règle vaut pour Outlook : seule une version publiée, 2 Mo au plus, Word ou page web. Vous voyez d’abord
le **message exact**, pièce nommée (nom, version, taille, empreinte) ; rien ne part sans la case d’accord. L’accord porte
sur la pièce : si le compte rendu est republié entre l’aperçu et l’envoi, l’envoi est refusé et il faut revoir le message.
La réunion doit être une réunion du projet de la messagerie. Limites : la liste des envois de la messagerie ne nomme pas
la pièce (le Journal du projet, lui, garde son nom, sa version, son format et son empreinte, jamais son contenu) ; le même
texte renvoyé dans la minute aux mêmes destinataires est refusé, même avec une autre pièce ; essayé contre un serveur
simulé seulement.

**Envois de la réunion (mandat D-288, tranche envois).** Sous les panneaux d’envoi, le bloc **Envois** de l’écran d’une
réunion réunit en une seule liste tous les envois rattachés à la réunion, par la messagerie du projet comme par Outlook
(courriels et invitations), du plus récent au plus ancien : date, voie, objet, auteur, destinataires, version du compte
rendu jointe, et issue (**Envoyé**, **Échec** avec sa cause, ou **Issue inconnue** quand le message a pu être remis). Le
panneau **Outlook** n’a plus sa propre liste. **Reprendre ces destinataires** recopie les destinataires d’un envoi dans
les formulaires d’envoi ouverts de la réunion ; rien ne part sans l’aperçu exact et votre accord, et aucune adresse n’est
gardée ailleurs que dans la trace de l’envoi (ni sur la fiche d’une personne, ni dans l’écran). Un envoi fait avant cette
version par la messagerie du projet n’est pas rattaché à sa réunion et ne paraît pas dans ce bloc.

**Texte prérempli (relance D-264, étape R-1).** Dans ce panneau comme dans le panneau **Outlook**, le champ **Texte**
est prérempli d’une **phrase type, modifiable** : « Bonjour, Vous trouverez ci-joint le compte rendu de la réunion « … »
(version n publiée le …), projet …. Bonne lecture. », aux valeurs réelles du projet et de la version jointe. Tant que vous
n’y touchez pas, la phrase suit la version choisie ; une fois modifié, votre texte n’est plus remplacé, et **Reprendre la
phrase type** la rétablit. Avec **Ne rien joindre** (Outlook), la phrase ne parle pas de pièce jointe. Une valeur absente
(réunion sans titre) est retirée de la phrase, jamais écrite « à compléter ». Rien n’est envoyé au remplissage : le texte
passe, comme tout texte, par l’aperçu exact et l’accord.

**Phrase réglée par l’espace et par le projet (relance D-265, étape R-2).** La section **Phrase d’envoi du compte rendu
(espace)**, sur cette page, règle la phrase par défaut de tous les projets ; la rubrique **Communications** d’un projet règle
la sienne, qui l’emporte. Ordre : phrase du projet, sinon de l’espace, sinon celle du produit. La phrase choisie est
préremplie dans les deux panneaux (messagerie du projet et Outlook) et reste modifiable à chaque envoi. Quand rien n’est
joint (**Ne rien joindre**), c’est toujours la phrase du produit sans pièce jointe qui sert, même si une phrase est réglée.
Variables permises : `{{projet}}`, `{{reunion}}`, `{{version_compte_rendu}}`, `{{date}}` ; toute autre variable est refusée à
l’enregistrement, avec la liste des variables permises ; 1 000 caractères au plus. Un morceau entre crochets, par exemple
`[ « {{reunion}} »]`, disparaît quand une de ses variables n’a pas de valeur, et les crochets qui entourent une variable ne
sont jamais envoyés ; hors crochets, une variable sans valeur est retirée seule (les mots autour restent), jamais écrite
« à compléter ». Régler la phrase de l’espace demande l’administration de l’espace ; sans ce droit, la section montre la
phrase employée, en lecture seule. **Revenir à la phrase du produit** retire le réglage de l’espace. La phrase réglée est
gardée dans l’espace et suit l’équipe par la synchronisation (deux réglages concurrents : le second est refusé par le point
et son poste garde sa propre phrase jusqu’à un nouveau réglage, règle commune des écritures non retenues) ; l’export
anonymisé y remplace les noms connus et les adresses. Si une phrase réglée ailleurs (autre poste, autre fenêtre) arrive
pendant que vous modifiez le champ du réglage, votre modification est gardée : l’écran dit qu’une version plus récente est
arrivée et propose **Reprendre la version reçue** ; **Régler pour l’espace** enregistre alors votre texte à sa place.
À l’ouverture d’un panneau d’envoi, le temps de lire les réglages, le champ « Texte » reste vide et inactif, puis montre la
phrase réglée ; sans droit de lire les réglages, il montre la phrase du produit (un texte déjà modifié n’est jamais remplacé).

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
le libellé du compte Microsoft 365 d’une autre personne : le nom devient « Personne N », l’adresse devient l’adresse
fictive de même numéro (`personne-N@anonyme.invalid`). Les adresses des destinataires sont remplacées une à une par des
adresses fictives, dans la trace de l’envoi (la liste garde sa longueur et son ordre) comme dans le résumé de l’envoi
(historique du projet) ; la même adresse reçoit partout la même adresse fictive. Le libellé d’un compte est remplacé
partout où il est écrit dans l’export (choix prudent, en attendant la réponse du propriétaire) : un libellé fait d’un
mot courant (« Outlook ») fait remplacer ce mot dans tout le document ; préférez un libellé distinctif.

## Services d’IA

La rubrique **Services d’IA** (partie **Paramètres**, ancien nom « Fournisseurs ») liste les fournisseurs possibles (stockage, transcription, assistants) avec leur état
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

Si un assistant est activé, le projet affiche une rubrique **Assistant IA**. Collez le texte d’un compte rendu, puis :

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

## Assistant IA avec Claude

La rubrique **Assistant IA** du menu branche Claude en une fois, puis ouvre une conversation sur un projet.

**Brancher Claude.** Il faut une **clé API Anthropic**, créée sur la console d’Anthropic
(<https://platform.claude.com>) : l’abonnement Claude (Pro, Max) **ne donne pas** cet accès, l’usage de l’API est
facturé à part par Anthropic. Collez la clé, puis **Vérifier la clé** : la clé est gardée dans le **coffre du poste**,
la liste des modèles est lue, le plus récent des modèles Opus est choisi (modifiable dans **Modèle**), puis une demande
d’essai est faite. Cochez ensuite ce qui peut partir en plus du minimum (textes longs, noms de personnes ; les montants
restent à cocher dans **Services d’IA**) et l’accord, puis **Activer l’assistant**. **Changer de clé** et **Désactiver
l’assistant** restent sous **Réglages de la connexion**.

**Converser.** Choisissez le projet (ou ouvrez la rubrique **Assistant IA** du projet), posez une question ou cliquez sur
**Faire le point sur le projet**, **Actions en retard** ou **Décisions en attente**. À la **première question d’une
conversation**, l’aperçu exact de ce qui part s’affiche et attend **Envoyer à …** ; les questions suivantes de la même
conversation partent directement, avec les échanges précédents, et **Voir ce qui est parti** reste sous chaque
question. **Nouvelle conversation** repart de zéro (et redemande l’aperçu). Les noms de personnes sont remplacés par
des étiquettes avant l’envoi et remis dans la réponse.

**Réponses citées, ou pas de réponse.** Chaque réponse cite les éléments du projet sur lesquels elle s’appuie (avec
leur titre) ; une source reconnue ouvre la fiche. Si aucune source n’est reconnue, l’assistant **refuse de répondre** ;
le texte reçu reste lisible sous **Voir quand même la réponse non sourcée**. Si Claude refuse lui-même une demande,
l’écran le dit, sans rien créer.

> **Limite.** Parcours essayé sur un **serveur Claude simulé** (même format de requête et de réponse) ; aucune clé
> réelle n’a été essayée par les essais automatiques.

## Assistants de projet, d’administration et « Réunion — résumé »

Trois assistants s’ajoutent à « Réunion — actions ». Tous sont facultatifs, **simulés seulement** (voir les limites
plus bas) et sans aucun effet sur vos données : leur réponse n’est jamais officielle et ne modifie rien.

| Assistant | Où le trouver | Ce qu’il fait |
|---|---|---|
| **Projet — questions et point** | Rubrique **Assistant IA** du menu, ou onglet **Assistant IA** du projet | Conversation sur le projet : questions de suite, **Faire le point sur le projet**, réponses citées |
| **Administration — configuration** | Section **Services d’IA** | Répond sur la configuration des méthodes publiées de l’espace : ni comptes, ni rôles, ni journal |
| **Réunion — résumé** | Compte rendu d’une réunion, choix « Un résumé rédigé par une IA » | Rédige un résumé de la transcription de la réunion |

**Pour commencer.** Dans **Services d’IA**, configurez une connexion, testez-la, puis **Activer…** en cochant les
assistants autorisés. Un assistant n’apparaît que si une connexion activée lui est accordée. Une connexion déjà
activée sans l’accord voulu se désactive, puis se réactive en cochant l’assistant. Quand un genre de données est
ajouté après l’accord, **Renouveler l’accord** apparaît.

**Chaque envoi suit les mêmes pas.** Saisissez votre question (ou, pour le résumé, ouvrez la réunion), puis **Voir les
données envoyées** (pour le résumé : **Voir ce qui serait envoyé**). L’aperçu montre la destination, le modèle, si les
données quittent ce poste, les éléments qui partent et ceux qui ne partent pas, les coûts et limites saisis (sinon
« inconnu ») et le contenu exact de la requête. Rien ne part avant **Envoyer à …** (pour le résumé : **Envoyer**).
Pour Administration, un aperçu ne sert qu’une fois : un nouvel envoi demande un nouvel aperçu. Pour Projet, l’aperçu
est montré à la première question de chaque conversation (voir plus haut).

**La réponse.** Elle s’affiche en texte brut. Les sources citées n’ouvrent une fiche que si l’application les reconnaît
dans le projet affiché ; une réponse sans aucune source reconnue porte un avertissement (pour Projet, elle est refusée, voir plus haut). Une source reconnue prouve que
la référence a été envoyée, pas que l’affirmation est exacte : relisez toujours. Pour Projet et Administration, la
question et la réponse sont gardées **sur ce poste, pour vous seul** (dépli « Réponses gardées sur ce poste ») ; **Effacer cette réponse** les efface après confirmation, la trace de l’envoi reste, sans contenu. Elles se
retrouvent dans les sauvegardes de ce poste. Le résumé n’est **pas gardé** tant que vous ne cliquez pas sur **Reprendre
dans le compte rendu** : il est alors écrit dans la section « Résumé proposé par une IA », avec le nom de l’assistant,
le modèle, la destination, qui l’a repris et la date.

**Choisir les données envoyées à l’IA (administrateur).** Par défaut, l’assistant « Projet » n’envoie que le
minimum : le nom du projet et son étape ; pour chaque élément des types choisis, sa référence, son type, son titre, son
état, son étape et ses dates. Dans **Services d’IA**, le panneau **Données envoyées à l’IA** permet à un administrateur
de cocher ce qui peut partir **en plus** — aucune case n’est cochée d’avance :

| Donnée | Ce qui part quand elle est cochée |
|---|---|
| **Textes longs** | Le contenu des champs de texte long des éléments envoyés (description, commentaire…), coupé à 1 500 caractères par champ |
| **Personnes** | Les noms saisis dans les champs « personne » des éléments envoyés (responsable, demandeur…). Décochée, cette case ne retire que ces champs : voir la mise en garde sous le tableau |
| **Montants** | Les montants prévu, commandé et payé des lignes budgétaires que la méthode du projet désigne ; aucun autre nombre |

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

**Ce qui part vers l’IA en ligne.** Quand la connexion est **hors de ce poste**, avant l’envoi, ce poste remplace
**ceux qu’il reconnaît** parmi les noms, les coordonnées et les montants par des **étiquettes** — « Personne 1 »,
« Courriel 1 », « Téléphone 1 », « Montant A », « Adresse 1 », « IBAN 1 ». Ce qu’il ne reconnaît pas part tel quel : l’aperçu est
là pour le voir avant d’envoyer. La même personne garde la même étiquette
dans toute la demande, y compris sous une autre écriture fusionnée dans la liste des personnes. L’aperçu montre, sous
« Texte exact qui part vers l’IA en ligne », **mot pour mot** ce qui partira, étiquettes comprises, et dit combien de
personnes, de courriels, de téléphones, de montants, d’adresses et d’IBAN ont été remplacés. La réponse est **retraduite sur ce
poste** : elle s’affiche et se garde avec les vrais noms. La correspondance entre étiquettes et vraies valeurs reste
dans la mémoire de ce poste le temps de la demande : elle n’est ni envoyée, ni enregistrée. Rien ne part sans cet aperçu : un envoi
n’est accepté que pour un aperçu fait par ce poste sur ces données exactes, il y a moins de quinze minutes, et une seule
fois (D-344). Une IA d’un autre poste du réseau (adresse 192.168.…, nom de machine) est traitée comme un service en
ligne et reçoit le texte masqué ; seule une IA de ce poste (localhost, 127.0.0.1) le reçoit tel quel.

- **Ce qui est reconnu.** Les noms connus de ce poste (liste des personnes et leurs autres écritures, comptes, profil du
  poste, champs « personne » du projet et de ses éléments, auteurs des éléments), quelle que soit la casse, écrits en
  entier — y compris nom avant prénom (« MARTIN Jean », « Martin, Jean ») — ou par leur **nom de famille seul** de quatre
  lettres ou plus (« Martin » est remplacé ; « Roy » ne l’est pas). Le nom de famille est le **dernier mot** du nom
  inscrit (ou ce qui suit le premier mot : « de La Tour »), sauf si l’écriture inscrite le marque autrement : mots tout
  en capitales (« MARTIN Jean ») ou partie avant une virgule (« Martin, Jean »). Le **prénom écrit seul** (« Sophie »,
  « jean-pierre ») et chaque partie d’un nom composé ou élidé (« Lefèvre » pour « Dubois-Lefèvre », « Ormesson » pour
  « Anne d’Ormesson ») sont remplacés aussi, à partir de quatre lettres et quelle que soit la casse : un nom inscrit
  « Martin Jean », nom avant prénom sans marque, ne laisse donc plus partir « Martin » seul. Un **nom annoncé par une
  civilité** (« M. Dupont », « madame Durand », « MME ROUX », « M.Morel », « M. J. Dupont », « Mme de Villiers »,
  « M. le Maire Jean Dupont », « MM. Faure et Girard ») est remplacé même s’il n’est pas dans la liste des personnes, puis
  partout où il revient dans le texte **écrit avec une capitale** (« Dupont » seul plus loin) ; un titre seul (« M. le
  Maire », « Madame la Directrice ») n’est pas un nom.
  Un mot écrit seul reçoit **sa propre étiquette**, et la réponse le rend **tel qu’il était écrit**, sans jamais le
  compléter par le nom entier d’une personne : « Mme Martin » ne revient pas « Mme Jean Martin ». **Sur-masquage
  accepté** : un mot d’un nom qui est aussi un mot courant (« Blanc », « Petit », « claire » pour « Claire Dupuis »,
  « technique » pour un compte « Service Technique », « chef » et « projet » pour un compte « Chef Projet ») est remplacé
  partout où il apparaît, puis rendu tel quel. Sont aussi reconnus les adresses de
  courriel ; les téléphones français quel que soit le groupement des chiffres (« 06 12 34 56 78 », « 0612 345 678 »,
  « 0 800 123 456 ») et internationaux (« +32 4 123 45 67 », « +44 (0)20 7946 0958 », « +1 (555) 123-4567 ») ; les
  nombres suivis ou précédés d’une devise, quelle que soit leur écriture (« 12 500 € », « 12.500,00 € »,
  « 1,234.56 $ », « 12 500 Euros », « 12'500 CHF », « 12 Md€ », « 1,2 million d’euros », « 500 dollars »,
  « 300 francs ») et les montants des lignes budgétaires du projet ; les **IBAN** (« FR76 3000 6000 0112 3456 7890 189 »,
  collé ou par groupes séparés d’une espace, insécable ou non, d’un tiret ou d’un point ; en capitales ou en
  minuscules — une référence de même forme, « AB12-3456-7890 », peut donc être remplacée aussi) ; les adresses postales de forme courante (« 12 rue de la Paix, 01234 Exempleville »), y compris
  une voie qui porte une date (« 12 rue du 8 Mai 1945 »), un code postal écrit après un tiret ou à la ligne suivante,
  une voie sans numéro quand son code postal la suit (« rue Victor Hugo, 01234 Exempleville ») et une voie écrite sans
  capitales (quatre mots au plus après « rue » : un mot de trop peut alors être remplacé). Un mot comme « Téléphone » ou
  « Adresse » écrit juste avant la donnée n’empêche pas de la masquer. Depuis D-378, sous l’étiquette « Identifiant 1 » :
  les **numéros de sécurité sociale** (« 2 85 03 03 185 123 45 », groupes collés ou séparés, Corse comprise), les
  **plaques d’immatriculation** au format actuel (« AB-123-CD », « AB 123 CD »), les **numéros de poste** (« poste
  4512 ») et les **dates de naissance annoncées** (« né le 14/03/1985 », « date de naissance : … », « DDN … » ; une
  autre date reste en clair). Une suite de 13 ou 15 chiffres qui a la forme d’un numéro de sécurité sociale est
  remplacée aussi.
- **Ce qui ne l’est pas — relisez l’aperçu.** Un prénom ou un nom de famille de moins de quatre lettres écrit seul
  (« Léa », « Roy » : votre règle des quatre lettres, confirmée le 17/12/2026), un nom inconnu sans civilité (« Kevin a
  appelé »), un nom pris après une civilité puis repris en minuscules, un nom mal orthographié, un surnom, une mention de
  santé (« arrêt maladie »), un matricule, un nom d’une ou deux lettres,
  une voie sans numéro ni code postal (« place de la Structure »), une adresse de forme inhabituelle. **Formes connues pour
  ne pas être reconnues** : les téléphones « 0044 … », « 001 … », « (04) 65 71 55 00 » et un numéro collé à un mot ; les
  montants « 3 millions € », « 2 milliards € » et « 3 millions » sans devise ; les adresses « 12B rue… » sans code
  postal et « 12345 rue… » ; après une voie dont le nom prend sa capitale derrière une élision (« 12 rue de l’Église
  demain »), le mot qui suit est remplacé avec l’adresse. Si un nom figure encore dans le texte de
  l’aperçu, n’envoyez pas : inscrivez la personne dans la liste des personnes, ou reformulez. Pour vous aider, l’aperçu
  d’un envoi en ligne **surligne les mots à majuscule restés en clair** et les compte (« 3 mots à majuscule restés en
  clair sont surlignés : vérifiez qu’aucun n’est le nom d’une personne avant d’envoyer. ») ; un mot ordinaire en tête de
  phrase peut être surligné à tort. Ce masquage réduit ce qui part ; il ne garantit pas qu’aucune donnée personnelle ne
  parte.
- **Ce qui ne change pas.** Les références citées (« [A-12] ») et les dates partent telles quelles. Une donnée que
  l’administrateur n’a pas cochée (« Choisir les données envoyées à l’IA ») ne part toujours pas, et l’accord de la
  connexion reste exigé : les étiquettes s’ajoutent à ce réglage, elles ne le remplacent pas.
- **Connexion sur ce poste** (Ollama, LM Studio à une adresse locale) : rien n’est remplacé, les données ne quittent pas
  le poste ; l’aperçu le dit.
- **Assistant « Administration »** : il envoie des clés et des libellés de méthode, sans donnée de projet, **et votre
  question**. Vers une connexion hors du poste, **seule votre question** passe par le remplacement : un nom de la liste
  des personnes ou d’un compte, une adresse de courriel, un téléphone, un montant, un IBAN ou une adresse postale qui y
  sont écrits partent sous étiquette. Les clés et les libellés de méthode sont de la structure : ils partent tels quels
  (un compte « Chef Projet » ne change pas la clé `chef_projet`). Dans votre question, une clé technique écrite avec
  « _ » n’est jamais prise pour le nom entier d’une personne : `chef_projet` ne revient pas « Chef Projet ». Le nom de
  famille seul y reste remplacé (« projet » pour ce compte), puis rendu tel qu’il était écrit.
- Si la réponse cite une étiquette que ce poste n’a pas posée, elle est laissée telle quelle et la réponse le signale.
  Il en va de même d’une **écriture qui ressemble à une étiquette** sans en être une — « personne 1 », « PERSONNE 1 »,
  « Personne n°1 », « Montant a » : elle n’est pas retraduite, et elle est signalée. Une telle écriture n’est **jamais
  écrite** dans vos données : un champ à remplir n’est pas rempli, une proposition d’action de réunion n’est pas créée,
  et l’écran dit laquelle. Du français ordinaire n’est pas pris pour une étiquette : un pluriel (« personnes : 12 »),
  une liste numérotée après une fin de phrase (« …pour 3 personnes. » puis « 2. Relancer… »), un nombre après
  « montant » (« Montant : 1 200 », « le montant 2025 »), une adresse de réseau ou un nombre décimal (« à l’adresse
  192.168.1.10 »). **Limite** : le mot au singulier suivi d’un nombre entier sur la même ligne reste pris pour une
  étiquette (« 1 personne - 2 jours », « Adresse 192.168.1.10 » avec la majuscule de l’étiquette).
- Si la liste des personnes ou les données changent entre l’aperçu et l’envoi, l’envoi est refusé : refaites l’aperçu.

**Réunions : le même masquage.** « Réunion — résumé » et « Réunion — actions » suivent la même règle quand la connexion
est hors de ce poste : la transcription ou le texte du compte rendu part **sous étiquettes** (noms connus, courriels,
téléphones, montants, adresses postales reconnues), l’aperçu montre le texte exact et dit ce qui a été remplacé, puis
le résumé et les propositions d’actions — titres, responsables proposés, citations — sont retraduits sur ce poste avant
d’être affichés. Le **passage cité** d’une proposition, ses positions et l’empreinte de la partie envoyée sont ceux de
**votre texte d’origine** : une personne écrite autrement que dans la liste y garde l’écriture de la réunion. Les mêmes
limites s’appliquent : une personne absente de la liste des personnes, ou citée par son seul prénom, n’est pas
reconnue ; relisez l’aperçu. Vers une connexion de ce poste, le texte part tel quel.
**La transcription par un service en ligne n’est pas concernée** : elle envoie la **voix** elle-même, donc les noms
prononcés, et rien ne peut y être masqué. L’écran le dit **avant la case d’accord** de l’envoi : « La voix part telle
quelle : les noms prononcés ne peuvent pas être masqués. Préférez le moteur de ce poste. » Avec le moteur de
transcription de ce poste, rien ne sort et cet avertissement n’apparaît pas.

**Remplir un champ avec l’assistant.** Dans la fiche d’un élément, sous « Champs remplis par l’assistant », ouvrez
**Remplir un champ avec l’assistant** : choisissez le champ, la connexion (une connexion de ce poste est proposée
d’abord) et, si vous le voulez, une consigne. **Tous les champs** peuvent être choisis — texte court ou long, nombre,
date, oui/non, liste, personne, adresse web, **autre élément** du projet — sauf un champ **calculé** (personne ne le
saisit). **Voir ce qui serait envoyé** montre le texte
exact : le libellé du champ et la forme attendue pour son type ; puis, pour une liste, ses options, et la référence, le
type, le titre et l’état de l’élément, la valeur actuelle du champ et votre consigne — options et données sous
étiquettes pour une connexion hors du poste (une option peut porter un nom). Après **Remplir « … »**, le champ est écrit
**tout de suite**, comme si vous l’aviez saisi (la modification figure à l’historique de l’élément). La réponse est lue
**selon le type du champ**, sans rien deviner : un nombre seul (un montant retraduit comme « 12 500 euros » ou
« 12 k€ » est accepté ; « 12.500 € », qui peut se lire de deux façons, ne l’est pas), une date au format AAAA-MM-JJ,
« Oui » ou « Non », **exactement une option** de la liste. Si deux options de la liste sont parties sous la **même
étiquette** (« Jean Martin » et « MARTIN Jean », « 500 € » et « 500,00 € »), la réponse ne peut pas dire laquelle :
elle est refusée, aucune des deux n’est choisie à votre place. Pour un champ « personne », la réponse retraduite doit
désigner **une seule personne de la liste des personnes, ou un compte** : un nom inconnu, deux noms, ou un nom de
famille seul sont refusés — l’assistant ne fait pas de saisie libre dans ce champ, vous pouvez toujours le saisir à la
main. Une réponse qui ne convient pas au type, ou qui cite une étiquette que ce poste n’a pas posée ou une écriture qui
y ressemble (« personne 1 », « Montant a »), **n’est pas écrite** : l’écran dit pourquoi.

Quand l’élément **vient de l’extérieur** (ligne d’un fichier importé, enregistrement d’un outil relié, proposition tirée
d’un document, d’une réunion ou de l’assistant), l’aperçu le dit avant votre accord : « Cet élément vient de l’extérieur
(…) : son titre et ses valeurs partent avec la demande et peuvent contenir des consignes écrites pour orienter
l’assistant. » Un texte piégé peut alors influencer la valeur proposée : relisez le champ après le remplissage, et
« Annuler » si besoin. Quoi que réponde l’assistant, seul le champ choisi est écrit, et seulement avec une valeur
permise par son type (D-378, essais d’injection `tests/integration/d378-injections-assistant.test.ts`).

Pour un champ qui désigne un **autre élément**, la demande joint la **liste des éléments que le champ peut désigner** :
ceux du type prévu par la méthode, dans ce projet, que votre compte lit, sans l’élément lui-même ni élément supprimé —
pour chacun **sa référence et son titre, rien d’autre**. Au plus **200 éléments** partent, les plus récemment modifiés
d’abord ; au-delà, l’aperçu dit combien ne sont pas envoyés (ils ne peuvent alors pas être choisis par l’assistant :
choisissez-les à la main). S’il n’existe aucun élément de ce type, rien n’est envoyé et l’écran le dit. L’aperçu montre
la liste avec le reste du texte, avant votre accord. Vers une connexion hors du poste, les titres passent par le même
remplacement par étiquettes que le reste de la demande ; les références (« A-12 ») partent telles quelles, et chaque
ligne est coupée à 120 caractères après ce remplacement. L’aperçu le rappelle : « Les titres de N éléments partent ;
seuls les noms, montants et coordonnées connus de ce poste sont masqués : relisez la liste. » Un nom que ce poste ne
connaît pas, écrit dans un titre, part donc tel quel : si vous en voyez un, n’envoyez pas. Vers une connexion de ce
poste, la liste part sans étiquettes. La réponse est **contrôlée avant toute écriture** : elle doit être **une seule
référence de la liste envoyée** (« A-12 » ou « [A-12] »), d’un élément du bon type. Une référence absente de la liste,
un titre à la place d’une référence, deux références, ou une étiquette : **rien n’est écrit**, l’écran dit pourquoi.
Si la liste a changé entre l’aperçu et l’envoi (élément ajouté, renommé, modifié ou supprimé), rien n’est envoyé :
revoyez l’aperçu — la liste part dans l’ordre des dernières modifications, donc modifier un de ses éléments, même
sans toucher à son titre, la change le plus souvent. La valeur actuelle du champ part par la référence de l’élément désigné, jamais autrement.

Le champ rempli est marqué **à côté de lui**, dans la fiche : « Rempli par l’assistant », avec la connexion et la
date, et un bouton **Annuler**. La même marque figure dans la liste « Champs remplis par l’assistant » de la fiche et
de la rubrique **Assistant IA** du projet. **Annuler** rend la valeur d’avant, par une modification ordinaire elle aussi
visible à l’historique. Si le champ a été modifié depuis, la marque à côté du champ disparaît, « Annuler » n’est plus
proposé et rien n’est écrasé. La réponse de l’assistant n’est gardée nulle part ailleurs que dans le champ ; la marque
ne contient aucune valeur. Limites : **tant que la fiche a des modifications non enregistrées, le remplissage et son
annulation sont bloqués** — enregistrez d’abord, l’écran le rappelle ; la connexion doit être accordée à l’assistant
« Projet » (cet accord couvre aussi le champ qui désigne un autre élément, sans case de plus) ; si l’élément désigné
avant le remplissage a été supprimé depuis, « Annuler » est refusé et rien n’est écrit — choisissez alors la valeur à
la main ; un champ qui désigne un type d’élément **dont le titre est un nom de personne** (méthode sur mesure : contact,
fournisseur) peut envoyer jusqu’à 200 noms que ce poste ne reconnaît pas comme des noms connus, donc en clair vers une
connexion hors du poste — la mention de l’aperçu le dit (« relisez la liste »), n’envoyez pas si ces noms ne doivent
pas partir ; **en espace d’équipe, le remplissage n’est pas proposé dans cette version**.

**Formule proposée par l’assistant.** Dans **Méthodes**, sur un brouillon, onglet **Types d’éléments**, ouvrez
**Formule proposée par l’assistant** : choisissez le type, le champ à calculer, la connexion, et écrivez ce que le champ
doit calculer (« le reste à commander : prévu moins commandé »). L’assistant ne reçoit que la **structure** du type — la
clé, le libellé et le type de chaque champ — et votre phrase : **aucune valeur, aucun élément, aucun titre**. L’aperçu
le montre mot pour mot. La formule qu’il rend n’est jamais exécutée telle quelle : Project OS la lit, la fait juger par
les règles de la méthode (champs connus, pas de calcul en boucle, type calculable) et **calcule son résultat sur ce
poste** sur quelques éléments d’un projet de cette méthode, quand il y en a. Une formule refusée n’est pas applicable,
et l’écran dit pourquoi. **Appliquer au brouillon** modifie le brouillon comme vous l’auriez fait à la main ; rien
n’est enregistré ni publié sans vous. Un champ devenu calculé n’est plus obligatoire et perd sa valeur par défaut. La
connexion doit être accordée à l’assistant « Administration ». Vers une connexion hors du poste, seule **votre
phrase** passe par le remplacement par étiquettes : les clés et les libellés des champs partent tels quels, pour que la
formule rendue cite les bonnes clés. Chaque demande laisse sur ce poste une trace sans contenu (connexion, destination,
taille, date, issue). Ces traces se lisent **au même endroit**, sous l’aide, dans le tableau **Envois** : une ligne
par demande faite **depuis ce poste**, la plus récente d’abord (200 au plus) — date et auteur, connexion et modèle,
destination, taille envoyée, résultat (formule proposée, réponse illisible, ou échec et son genre). Ni votre phrase, ni
la réponse n’y figurent. Le tableau n’est montré qu’à un compte qui administre l’utilisation de l’IA, comme la demande
elle-même ; les demandes faites depuis un autre poste n’y sont pas. Limite : sur la copie d’une méthode, aucun projet
n’utilise encore le brouillon ; l’écran dit alors qu’il n’a pas d’élément pour montrer un exemple.

**IA de ce poste d’abord ; ce qui est transmis sur la conservation.** Quand plusieurs connexions sont activées, les assistants
proposent d’abord une connexion **de ce poste** (Ollama, LM Studio, ou toute adresse de ce poste) : elle est choisie
par défaut, et vous pouvez en choisir une autre dans la liste. Pour une connexion hors du poste, l’aperçu dit ce qu’il
en est de la conservation par le service :

- **OpenAI** : la requête porte le paramètre « store: false ». **Son effet est non vérifié** : la documentation
  officielle du service n’a pas été lue pour cette version, et rien n’est affirmé ici sur ce qu’il fait. Il ne change
  pas la conservation ordinaire du service, dont les conditions s’appliquent ; **ce n’est pas une garantie**, et ce
  n’est pas une demande « ne rien conserver » à laquelle le service serait tenu.
- **Anthropic** : aucun réglage par requête n’existe (<https://platform.claude.com/docs/en/api/messages/create>) ;
  l’absence de conservation se demande au fournisseur, pour toute l’organisation
  (<https://platform.claude.com/docs/en/manage-claude/api-and-data-retention>).
- **Gemini, Azure OpenAI, Mistral, xAI, DeepSeek et les services « compatibles OpenAI »** : cette version n’envoie
  aucune demande, faute d’un réglage vérifié pour eux ; l’aperçu le dit (« Aucune demande « ne rien conserver » n’est
  envoyée à ce service… »).
- Une connexion de ce poste ne reçoit jamais ce paramètre : rien ne sort.

Project OS ne promet donc jamais qu’un service en ligne ne garde rien : lisez les conditions du service choisi.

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
