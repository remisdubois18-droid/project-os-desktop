# 12. Connecteurs, fournisseurs et assistants

[Retour au sommaire](README.md)

Ce chapitre explique comment relier Project OS à vos autres outils. Tout est facultatif : l’application fonctionne sans aucune
connexion. **Aucune IA n’est nécessaire** : les assistants sont désactivés par défaut.

Pour créer une connexion, ouvrez **Paramètres**, groupe **Services branchés**, puis **Connecteurs**. Cliquez sur **Nouvelle connexion**.
L’écran demande « Que voulez-vous relier ? ».

| Vous voulez | Choisissez |
|---|---|
| Échanger un tableau, publier un agenda, lire les tickets d’un outil | **Un fichier** ou **Un outil** |
| Garder un projet et un agenda à jour des deux côtés | **Un agenda, dans les deux sens** |
| Lire et envoyer des courriels | **Un compte de messagerie** |
| Utiliser Outlook, OneDrive ou Planner | **Un compte Microsoft 365** |
| Utiliser Google Agenda ou Google Drive | **Un compte Google** |
| Déposer ou reprendre des documents | **Un dossier Nextcloud ou WebDAV** |
| Prévenir une équipe | **Un canal de discussion** |

Un fichier et un outil sont décrits ci-dessous, les autres plus loin dans ce chapitre.

![Page Connecteurs : ce qu’on peut relier, et le début d’un nouvel agenda](images/img-connecteurs.webp)

Une fois un projet relié à un fichier, à un outil ou à un agenda, ouvrez son volet **Fiche projet**, rubrique **Connecteurs**,
au besoin sous **Voir … de plus**. Vous y lancez un échange et y lisez son historique.

Microsoft Project Server, Notion, ClickUp et monday n’ont pas de connexion directe. Exportez un fichier depuis ces outils, puis
importez-le (voir le [chapitre 10](10-import.md)).

## Synchroniser un projet avec un tableur

Gardez les mêmes informations dans un projet et dans un fichier CSV ou Excel, que d’autres personnes peuvent remplir.

### Créer la connexion

1. Dans **Nouvelle connexion**, choisissez le **Projet** et donnez un **Nom de la connexion**.
2. Laissez **Tableur d’échange (CSV ou Excel)** et **Sur ce poste**.
3. Cliquez sur **Nouveau fichier…**, ou sur **Fichier existant…** pour un tableau déjà commencé.
4. Choisissez le **Type d’élément synchronisé** : les actions, par exemple.
5. Pour un classeur Excel, vérifiez la **Feuille synchronisée**.
6. Cochez les champs à échanger. Dans **Système maître**, dites qui fait foi pour chacun : **Project OS** ou **Fichier**.
7. Cliquez sur **Créer la connexion**.

![Connexion à un tableur : colonnes et système maître de chaque champ](images/img-echange-colonnes.webp)

**À savoir :**

- Gardez la colonne « Référence » dans le fichier : elle relie chaque ligne à son élément.
- Au premier échange, un tableau déjà rempli est rapproché du projet par la référence, puis par le titre. Vérifiez chaque ligne.
- Rangez le fichier hors du dossier de l’Espace de travail. Un fichier ne sert qu’à une seule connexion.
- Le type d’élément ne se change plus après la première synchronisation.

### Analyser, puis appliquer

1. Cliquez sur **Synchroniser** dans la liste, ou sur **Analyser la synchronisation** dans le détail de la connexion.
2. Lisez les changements prévus des deux côtés. Rien n’est encore écrit.
3. Faites les choix demandés, puis cliquez sur **Appliquer la synchronisation**.

| L’analyse montre | Ce que vous faites |
|---|---|
| Un champ changé d’un seul côté | Rien : la valeur du système maître remplace l’autre. Lisez la ligne avant d’appliquer |
| Un **conflit** : le champ a changé des deux côtés | Gardez la valeur de Project OS, prenez celle du fichier, ou ignorez |
| Une valeur que la méthode ne connaît pas | Dans **Correspondances de valeurs**, choisissez la valeur équivalente. Ce choix est gardé |
| Une ligne nouvelle dans le fichier | Laissez **Créer l’objet dans Project OS**, ou choisissez **Ignorer pour cette fois** |
| Un élément nouveau dans le projet | Laissez **Ajouter la ligne au fichier**, ou choisissez **Ignorer pour cette fois** |
| Une ligne disparue du fichier | Remettez-la, supprimez l’élément, ou ne le synchronisez plus. Sans choix, rien ne change |
| Un élément supprimé du projet | Choisissez **Retirer la ligne du fichier** si elle ne sert plus. Sans choix, elle reste |

![Analyse avant l’échange : un conflit, un changement et un ajout](images/img-echange-conflit.webp)

**À savoir :**

- Un conflit sans réponse ne bloque que sa ligne. Le reste s’applique.
- Une cellule vide efface la valeur du projet si le fichier est maître de ce champ.
- Si une décision passe à un statut terminé, cochez la confirmation demandée sous le tableau.
- La version précédente du fichier est gardée. L’écran indique où, après l’application.

### Si la synchronisation est refusée

Quand le fichier ne peut pas être écrit, **rien n’est modifié** et le message le dit. Fermez le fichier s’il est ouvert dans Excel,
puis cliquez sur **Relancer l’analyse**.

Une cellule qui contient une **formule n’est jamais remplacée**. La synchronisation est refusée et le message cite la cellule.
Remplacez la formule par une valeur, ou choisissez **Fichier** comme système maître de cette colonne.

**À savoir :**

- **Taille.** 10 Mo, 5 000 lignes et 500 colonnes au plus.
- **Fichier CSV refusé.** Enregistrez-le depuis Excel au format « CSV UTF-8 ».
- **Feuille très étendue.** Si l’écriture est refusée, supprimez les lignes vides et la mise en forme inutile sous vos données.
- **Classeur Excel.** Les autres feuilles, les styles et les formules sont conservés.

### Suivre et modifier une connexion

Le bouton **Détail** ouvre une connexion. L’**Historique des synchronisations** dit ce qui a changé. Après un échec, il donne la cause
et dit si vous pouvez réessayer plus tard.

La fiche d’un élément repris indique d’où il vient, et quand. Chaque échange figure aussi dans la rubrique **Historique** du projet.

- **Modifier** change le nom, les champs ou l’adresse. Pour un autre projet, créez une autre connexion.
- **Retirer…** arrête la connexion, avec un motif. Les éléments, le fichier et l’historique restent.

Une connexion reste sur le poste où vous la créez. Les autres personnes du projet ne la reçoivent pas.

### Voir si vos connexions marchent

En haut de **Connecteurs**, **État des connexions** dit pour chacune la dernière réussite, la dernière erreur et ce qu’il y a à faire.
Le tableau s’ouvre seul quand une connexion demande un geste.

![État des connexions : pour chacune, la dernière réussite, la dernière erreur et les gestes](images/img-etat-connexions.webp)

- **Vérifier** relit la connexion, sans rien changer dans le projet ni dans l’outil.
- **Fin du jeton** garde la date de fin du jeton ou du mot de passe : Project OS vous prévient quatorze jours avant.
- **Me prévenir d’un changement** relit la connexion à l’ouverture de Project OS, puis environ toutes les trente minutes, coffre
  déverrouillé. Si elle a changé, un avis s’affiche dans **Rappels**. Rien n’est appliqué : c’est vous qui comparez, ou cliquez **J’ai vu**.
- **Me prévenir d’un nouveau message**, pour une messagerie, compte de la même façon les messages arrivés et pas encore lus. L’avis donne leur
  nombre dans **Rappels**, sous **Nouveaux messages**. Un message lu ailleurs ne compte plus. Rien n’est ouvert ni marqué comme lu.
- **Pas encore enregistrée sur cet ordinateur** : Project OS ne contacte un fichier ou un serveur que si vous l’avez choisi sur ce poste. C’est le
  cas d’un Espace de travail venu d’un autre ordinateur, et de vos connexions d’avant la version 0.10.11. Cliquez **Modifier**, vérifiez que
  l’adresse est bien la vôtre, puis **Enregistrer la connexion**.
- **Connexions à reconnecter**, dans **Rappels** : le mot de passe ou le jeton est refusé. Project OS ne le redonne plus tout seul, pour
  ne pas bloquer votre compte. Saisissez le nouveau : la surveillance reprend, et ce qui a changé entre-temps est annoncé. **Ne plus surveiller**
  écarte l’avis.
- **Un agenda surveillé qui ne se lit plus** est annoncé au même endroit, avec ce qu’il faut faire. Il a pu être supprimé, ne plus être
  partagé, ou contenir trop d’événements. Project OS continue d’essayer : l’avis disparaît dès que l’agenda se lit de nouveau.

Quand un élément ne peut pas être lu, il est nommé avec la raison et les autres sont lus quand même.

### Appliquer sans confirmer chaque ligne

Pour un tableur ou un agenda publié, vous pouvez accepter d’avance certains changements.

1. Ouvrez la connexion avec **Détail**. Dans **Politique d’écriture**, choisissez **Appliquer selon une politique**.
2. Cochez ce que vous acceptez d’avance, puis cliquez sur **Enregistrer la politique**.
3. À chaque échange, cliquez sur **Appliquer selon la politique**.

**À savoir :**

- La création d’éléments n’est pas cochée au départ.
- La première synchronisation, les conflits, les suppressions et les décisions terminées demandent toujours votre accord.
- Après une modification de la connexion, enregistrez de nouveau la politique.

## Publier un agenda

Affichez les dates d’un projet dans votre agenda habituel. Project OS écrit un fichier `.ics` que votre agenda peut lire.

1. Dans **Nouvelle connexion**, choisissez le projet, donnez un nom, puis choisissez **Agenda (ICS)**.
2. Gardez **Agenda sortant (Project OS vers fichier)**.
3. Dites où écrire : **Sur ce poste**, **Sur un serveur WebDAV (dont Nextcloud)** ou **Dans un agenda CalDAV**.
4. Choisissez le fichier avec **Nouveau fichier…**, ou saisissez l’adresse du serveur et votre identifiant.
5. Vérifiez le **Nom de l’agenda** : au départ, c’est celui du projet.
6. Décochez ce que vous ne publiez pas : **Échéances des actions**, **Dates prévues des jalons d’étape** ou **Réunions**.
7. Cliquez sur **Créer la connexion**, puis analysez et appliquez, comme pour un tableur.

**À savoir :**

- L’agenda ne se met pas à jour tout seul. Synchronisez de nouveau après un changement de date.
- Réservez le fichier à cette connexion : son contenu est remplacé à chaque échange.
- Une réunion qui a des heures les garde, avec leur fuseau horaire. Sans heures, elle occupe la journée entière, comme une échéance.
- Une réunion déplacée remplace l’ancienne, sans doublon. Un élément annulé ou sans date sort de l’agenda.
- Un changement fait dans l’agenda ne revient pas dans le projet. Pour cela, reliez l’agenda dans les deux sens.
- Un agenda CalDAV est tenu sur un serveur, comme Nextcloud. Réservez-en un à cette connexion : son adresse se termine par « / ».
- Pour un serveur, enregistrez votre mot de passe après la création, comme pour un fichier WebDAV (plus bas).

## Reprendre les événements d’un fichier d’agenda

Transformez les événements d’un fichier `.ics` en réunions ou en actions, puis suivez leurs changements. Pour une reprise unique,
l’import suffit (voir le [chapitre 10](10-import.md)).

1. Dans **Nouvelle connexion**, choisissez le projet, donnez un nom, puis choisissez **Agenda (ICS)**.
2. Choisissez **Agenda entrant (fichier vers Project OS)**, puis le fichier avec **Fichier existant…**.
3. Choisissez le type d’élément à créer. Vérifiez les champs à remplir : titre, date, description.
4. Cliquez sur **Créer la connexion**, puis analysez et appliquez comme pour un tableur.

Pour une mise à jour, remplacez le fichier par sa nouvelle version, puis synchronisez : aucun doublon n’est créé.

**À savoir :**

- Le fichier est sur ce poste. Il n’est jamais modifié.
- **Le fichier fait foi.** Sa valeur remplace la vôtre. Si les deux ont changé, prenez celle du fichier ou ignorez.
- Les heures ne remplissent pas l’horaire de la réunion. Pour les reprendre, reliez l’agenda dans les deux sens.
- Un fichier qui contient un événement répété est refusé en entier.
- Un événement annulé ou disparu est signalé. L’élément du projet reste.

## Fichier sur un serveur WebDAV

Partagez le tableur ou l’agenda par un serveur de fichiers, comme Nextcloud.

1. Dans **Nouvelle connexion**, choisissez **Tableur d’échange (CSV ou Excel)** ou **Agenda (ICS)**.
2. Choisissez **Sur un serveur WebDAV (dont Nextcloud)**.
3. Saisissez l’adresse complète du fichier, avec son nom, puis votre **Identifiant**.
4. Réglez le reste comme pour un fichier de ce poste, puis cliquez sur **Créer la connexion**.
5. Dans **Serveur WebDAV**, saisissez votre **Mot de passe d’application**, puis cliquez sur **Enregistrer dans le coffre**.
6. Cliquez sur **Tester la connexion** : rien n’est écrit.
7. Analysez, puis appliquez.

Un mot de passe d’application se crée dans votre compte, sur le serveur. Il ne sert qu’à Project OS.

**À savoir :**

- Le dossier doit déjà exister sur le serveur. Le fichier est créé s’il manque.
- Le mot de passe reste dans le coffre de ce poste. Il n’est ni dans l’Espace de travail, ni dans ses sauvegardes.
- Après un changement de serveur ou d’identifiant, ressaisissez le mot de passe.
- Si quelqu’un a modifié le fichier entre-temps, rien n’est écrasé. Relancez l’analyse.
- Préférez une adresse en `https`. En `http`, cochez « Liaison non chiffrée (http) vers un autre poste acceptée ».

## Lire les tickets ou les tâches d’un outil

Suivez dans un projet les tickets, demandes ou tâches tenus dans un autre outil. Une synchronisation n’écrit rien dans l’outil.

| Outil | Choix dans la liste **Connecteur** | Renvoi possible |
|---|---|---|
| Redmine | Redmine : demandes | Oui |
| GLPI 10 à 12, avec une clé | GLPI : tickets d’un projet | Non |
| GLPI 11 et suivants, sans clé | GLPI 11 : tickets d’un projet, par sa page de connexion | Non |
| GitLab | GitLab : tickets d’un projet | Oui |
| GitHub | GitHub : tickets d’un dépôt | Oui |
| OpenProject | OpenProject : lots de travaux | Oui |
| Azure DevOps Server | Azure DevOps Server : éléments de travail | Oui |
| Azure DevOps en ligne | Azure DevOps en ligne : éléments de travail | Non |
| Asana | Asana : tâches d’un projet | Non |
| Todoist | Todoist : tâches en cours d’un projet | Non |
| Jira Cloud | Jira Cloud : tickets d’un projet | Oui |
| Jira Data Center | Jira Data Center : tickets d’un projet | Non |
| Trello | Trello : cartes d’un tableau | Oui |

Le **renvoi** envoie vos changements dans l’outil, après votre accord. Il se règle à part : voyez « Renvoyer vos changements vers
l’outil », à la fin de ce chapitre.

### Créer la connexion à l’outil

Il vous faut une clé ou un jeton : un long code, créé dans l’outil, qui remplace votre mot de passe. Les sections suivantes disent où le
trouver. Seul GLPI 11 permet de s’en passer.

1. Dans **Nouvelle connexion**, choisissez le projet et donnez un nom.
2. Sous **Que voulez-vous relier ?**, choisissez **Un outil**.
3. Choisissez l’outil dans la liste **Connecteur**. L’authentification est alors déjà choisie.
4. Remplissez l’**Adresse de base de l’outil (API)** et les champs demandés.
5. Choisissez le type d’élément à créer et cochez les champs utiles.
6. Pour suivre l’avancement, cochez aussi le **Statut** : il n’est pas coché au départ.
7. Cliquez sur **Créer la connexion**.
8. Dans **Accès à l’outil**, saisissez la clé ou le jeton, puis cliquez sur **Enregistrer dans le coffre**.
9. Cliquez sur **Tester la connexion**.

Les liaisons avec ces outils n’ont pas encore été essayées avec un vrai compte. Commencez par un projet d’essai.

### Reprendre et mettre à jour les tickets

1. Cliquez sur **Analyser la synchronisation**.
2. Dans **Correspondances de valeurs**, associez chaque statut ou priorité de l’outil à une valeur du projet. Ce choix est gardé.
3. Relisez les lignes, puis cliquez sur **Appliquer la synchronisation**.

Une ligne dont une valeur n’a pas de correspondance n’est pas reprise. Les autres le sont. Recommencez quand vous voulez des nouvelles de
l’outil : rien ne se met à jour tout seul.

**À savoir :**

- **L’outil fait foi.** Sa valeur remplace la vôtre dans les champs cochés. Avec le renvoi, envoyez d’abord vos changements.
- **Conflit.** Si les deux côtés ont changé, choisissez **Prendre la valeur de la source** ou **Ignorer (rien n’est écrit)**.
- **Ticket disparu de l’outil.** Il est signalé. L’élément du projet reste.
- **Filtre.** Si vous ne lisez que les tickets ouverts, un ticket fermé ensuite est signalé comme disparu.
- **Quantité.** 5 000 enregistrements au plus par lecture. Au-delà, rien n’est repris : utilisez un filtre s’il y en a un.
- **Clé et jeton.** Ils donnent vos droits dans l’outil et restent dans le coffre de ce poste. **Effacer le secret** les retire.
- **Accès refusé (401 ou 403).** Vérifiez la clé, sa durée de validité, puis vos droits dans l’outil.
- **Outil lent.** Cliquez sur **Modifier** et augmentez le **Délai maximal d’un échange (secondes)**, jusqu’à 600.
- **Plusieurs projets.** Créez une connexion par projet de l’outil.

### Passer d’un outil à un autre

Vous changez d’outil ? Vos éléments déjà repris peuvent suivre, sans doublon.

1. Retirez l’ancienne connexion avec **Retirer…**. Sinon, rien n’est rapproché.
2. Créez la nouvelle connexion avec le même type d’élément, puis lancez l’analyse.
3. Vérifiez les lignes : les éléments déjà repris sont retrouvés par leur titre.
4. Si ce n’est pas le même élément, choisissez **Créer l’objet dans Project OS**.

La fiche dit ensuite « suivi aujourd’hui par … », avec le nouveau numéro.

**À savoir :**

- Ce rapprochement n’a lieu qu’au premier échange. Il ne concerne pas les éléments que vous avez saisis vous-même.
- Un titre porté par plusieurs éléments n’est pas rapproché. Sa ligne est ignorée, sauf si vous choisissez de créer l’élément.

### Après un changement de poste

Ressaisissez la clé ou le jeton. Si l’analyse dit que les liens « ne peuvent plus être comparés sur ce poste » :

1. Cliquez sur **Réinitialiser la comparaison de cette connexion…**, puis sur **Confirmer la réinitialisation**.
2. Relisez la nouvelle analyse. Les champs différents entre l’outil et le projet deviennent des conflits à trancher.

Aucun lien n’est supprimé et aucun élément ne change.

## Redmine

Reprenez les demandes de votre Redmine.

- **À demander à l’administrateur** : activer l’API REST, dans Administration, Configuration, API.
- **Votre clé** : dans Redmine, Mon compte, Clé d’accès API.
- **Adresse** : celle de votre Redmine, par exemple `https://redmine.mon-organisation.fr`.
- **Filtres facultatifs** : l’identifiant d’un projet Redmine, et les statuts (`o` ouverts, `c` fermés). Sans filtre, tout est lu.

**Colonnes lues** : Titre, Statut, Priorité, Auteur, Responsable, Projet, Début, Échéance, Avancement (%), Mis à jour.

## GLPI

Reprenez les tickets d’un projet GLPI. Avec GLPI 11, préférez la page de connexion : vous n’avez aucune clé à recopier. Vous pouvez
aussi importer un fichier CSV exporté de GLPI (voir le [chapitre 10](10-import.md)).

**Colonnes lues** : Titre, Statut, Priorité, Urgence, Type, Catégorie, Ouverture, Échéance, Résolution, Clôture, Mis à jour, Entité.

**À savoir :**

- Il faut le **numéro du projet GLPI** : c’est l’« ID » affiché sur sa fiche.
- Une lecture reprend 2 500 tickets au plus par projet.
- Le demandeur, le technicien et les textes libres ne sont pas lus.

### GLPI 11 et suivants : par la page de connexion

**À demander à l’administrateur** : un client OAuth, dans Configuration, Clients OAuth. Il lui donne le droit « api » et l’adresse de
retour `http://127.0.0.1/project-os`. Il vous remet l’identifiant et le secret de ce client.

1. Choisissez le connecteur **GLPI 11 : tickets d’un projet, par sa page de connexion**.
2. Saisissez l’adresse de GLPI, en `https`, le numéro du projet et l’**Identifiant du client**.
3. Cliquez sur **Créer la connexion**.
4. Dans **Accès à l’outil**, saisissez le **Secret du client**, puis cliquez sur **Enregistrer dans le coffre**.
5. Cliquez sur **Se connecter à l’outil**. Votre navigateur s’ouvre sur GLPI : connectez-vous avec votre compte habituel, puis acceptez si la page
   le demande.
6. Revenez dans Project OS et cliquez sur **Tester la connexion**.

**À savoir :**

- La connexion se renouvelle seule. Si GLPI y met fin, Project OS vous demande de vous reconnecter.
- Si le navigateur ne s’ouvre pas, copiez l’adresse affichée et collez-la dans votre navigateur.
- **Se déconnecter** efface votre accès de ce poste.
- **Ressource introuvable (404).** Vérifiez le numéro du projet. L’API de GLPI doit être en version 2.3 ou plus.

### GLPI 10 à 12 : avec une clé d’accès

- **À demander à l’administrateur** : activer l’API REST et la connexion avec un jeton externe, dans Configuration, Générale, API.
- **À lui demander aussi** : un client d’API qui accepte l’adresse de votre poste, et son jeton d’application s’il en existe un.
- **Votre clé** : dans GLPI, Mes préférences, onglet « Clés d’accès distant », « Jeton d’API ».
- **Adresse** : celle de GLPI dans votre navigateur, par exemple `https://glpi.mon-organisation.fr`. Une page copiée avec elle est retirée.

**À savoir :**

- La clé et le jeton d’application se saisissent ensemble, après la création. Pour changer l’un, ressaisissez les deux.
- **« Rien n’a été trouvé ».** Vérifiez le numéro du projet : pour GLPI, un numéro inconnu n’est pas une erreur.
- GLPI 9.5 ne convient pas : passez par l’import d’un fichier.

## GitLab

Reprenez les tickets d’un projet GitLab, installé chez vous ou en ligne.

- **Votre jeton** : dans GitLab, Préférences, Jetons d’accès, avec la portée `read_api`. Un jeton de projet ou de groupe convient aussi.
- **Adresse** : celle de votre GitLab, par exemple `https://gitlab.mon-organisation.fr`, ou `https://gitlab.com`.
- **Projet** : son numéro ou son chemin complet, par exemple `groupe/projet`.
- **Filtre facultatif** : `opened` ne prend que les tickets ouverts, `closed` les fermés. Sans filtre, tous sont lus.

**Colonnes lues** : Titre, Statut (`opened` ou `closed`), Auteur, Responsable, Étiquettes, Jalon, Début, Échéance, Mis à jour.

Un ticket déplacé vers un autre projet GitLab change de numéro. Il est alors lu comme un nouveau ticket.

## GitHub

Reprenez les tickets (« issues ») d’un dépôt GitHub.

- **Votre jeton** : un jeton d’accès personnel, créé dans Settings, Developer settings. Il doit pouvoir lire les tickets du dépôt.
- **Adresse** : `https://api.github.com`. Pour un GitHub installé chez vous : `https://votre-instance/api/v3`.
- **Dépôt** : son propriétaire, compte ou organisation, et son nom.
- **Filtre facultatif** : `open` ne prend que les tickets ouverts, `closed` les fermés. Sans filtre, tous sont lus.

**Colonnes lues** : Titre, Statut (`open` ou `closed`), Auteur, Responsable, Étiquettes, Jalon, Mis à jour, Fermé le, Adresse.
Aucune échéance n’est lue.

**À savoir :**

- Les demandes de fusion (« pull requests ») ne sont pas reprises, mais elles comptent dans la limite de 5 000.
- Un ticket transféré vers un autre dépôt est lu comme un nouveau ticket.

## OpenProject

Reprenez les lots de travaux de votre OpenProject.

- **À demander à l’administrateur** : autoriser l’authentification « Basic » de l’API.
- **Votre clé** : dans OpenProject, Mon compte, Jetons d’accès, Clé d’API.
- **Adresse** : celle de votre OpenProject, par exemple `https://openproject.mon-organisation.fr`.
- **Identifiant** : le mot `apikey`, tel quel. La clé se saisit après la création.

**Colonnes lues** : Titre, Statut, Type, Priorité, Auteur, Responsable, Projet, Début, Échéance, Avancement (%), Mis à jour.

Tous les statuts sont lus. Pour les lots ouverts seulement, saisissez `[{"status":{"operator":"o","values":[]}}]` dans
**Filtres OpenProject**.

## Azure DevOps

Reprenez les éléments de travail d’un projet Azure DevOps, installé chez vous ou en ligne.

- **Votre jeton** : dans Azure DevOps, Paramètres utilisateur, Jetons d’accès personnels, avec la lecture des éléments de travail.
- **Adresse, installé chez vous** : celle de la collection, comme `https://devops.mon-organisation.fr/tfs/MaCollection`.
- **Adresse, en ligne** : celle de l’organisation, comme `https://dev.azure.com/mon-organisation`.
- **Projet** : son nom exact, dans son propre champ et non dans l’adresse.
- **Identifiant** : un mot de votre choix, par exemple `pat`. Il ne peut pas rester vide.

**Colonnes lues** : Titre, Statut, Type, Responsable, Auteur, Étiquettes, Zone, Itération, Projet. Aucune date n’est lue.

**À savoir :**

- **Refus 400.** Changez la **Version de l’API**, par exemple 6.0 ou 5.0 sur un serveur plus ancien.
- **Accès refusé.** Vérifiez aussi le nom du projet. L’administrateur peut devoir vous ouvrir la lecture des éléments de travail.
- **Types d’éléments.** Pour n’en lire que certains, séparez-les par une virgule : `Task,Bug`.

## Asana et Todoist

Reprenez les tâches d’un projet Asana ou Todoist.

| | Asana | Todoist |
|---|---|---|
| Adresse | `https://app.asana.com` | `https://api.todoist.com` |
| Projet à saisir | Le numéro dans l’adresse de la page du projet | L’identifiant à la fin de l’adresse de la page du projet |
| Jeton | Jeton d’accès personnel, dans la console des développeurs | Jeton d’API, dans Paramètres, Intégrations, Développeur |

**Colonnes lues dans Asana** : Titre, Statut, Section, Responsable, Début, Échéance, Étiquettes, Mis à jour, Adresse.

**Colonnes lues dans Todoist** : Titre, Priorité Todoist, Échéance, Date limite, Étiquettes, Mis à jour.

**À savoir :**

- **Asana.** Le statut est « À faire » ou « Terminée ». Les sous-tâches ne sont pas reprises.
- **Jeton Asana.** Votre organisation peut interdire ces jetons.
- **Todoist.** Seules les tâches en cours sont lues, sans statut : laissez **Statut** décoché.
- **Tâche Todoist terminée.** Elle est signalée comme absente. Changez alors son statut dans le projet.

## Jira

Reprenez les tickets d’un projet Jira, en ligne ou installé chez vous.

| | Jira Cloud, en ligne | Jira Data Center, installé chez vous |
|---|---|---|
| Adresse | Celle de votre site, comme `https://mon-organisation.atlassian.net` | Celle de votre Jira, comme `https://jira.mon-organisation.fr` |
| **Identifiant** | L’adresse électronique de votre compte Atlassian | Aucun |
| Jeton | Jeton d’API, dans la sécurité de votre compte Atlassian | Jeton d’accès personnel, dans votre profil Jira (8.14 ou plus) |

Le **projet** est la clé qui précède le numéro des tickets : `ABC` pour le ticket ABC-12. Écrivez-la en majuscules.

**Colonnes lues** : Clé, Titre, Statut, Catégorie de statut, Type, Priorité Jira, Auteur, Responsable, Projet, Étiquettes, Échéance,
Mis à jour. La description n’est pas lue.

**À savoir :**

- **Priorité Jira.** Elle n’est pas reliée au départ à la priorité de vos actions. Si vous la reliez, associez ses valeurs dans l’analyse.
- **Ticket déplacé.** Il reste le même ticket s’il change de projet ou de clé.

### Ne lire qu’une partie des tickets

Avec Jira Cloud, choisissez **Jira Cloud : tickets d’un projet, filtrés par une requête JQL**. JQL est le langage de recherche de Jira.
Votre requête s’ajoute au projet choisi, par exemple `status = "En cours"` ou `labels in (web, urgent)`.

Si la requête est refusée, vérifiez ces règles :

- elle ne contient pas `ORDER BY` ;
- un texte s’écrit entre guillemets doubles, jamais entre apostrophes, et sans parenthèse ;
- chaque parenthèse ouverte est refermée.

## Trello

Reprenez les cartes d’un tableau Trello.

Pour reprendre une seule fois un tableau entier, sans clé ni jeton, un fichier suffit : voir le [chapitre 10](10-import.md).

- **Votre clé et votre jeton** : ils se créent sur la page d’administration de vos « Power-Ups » Trello. Un jeton en lecture suffit.
- **Adresse** : `https://api.trello.com`.
- **Tableau** : l’identifiant qui figure dans son adresse, `https://trello.com/b/IDENTIFIANT/nom-du-tableau`.
- **Après la création** : remplissez **Clé d’API Trello** et **Jeton Trello**, puis enregistrez. Pour changer l’un, ressaisissez les deux.

**Colonnes lues** : Titre, Description, Liste (identifiant), Échéance, Échéance tenue, Début, Étiquettes, Adresse, Dernière activité.

Pour suivre vos tableaux plutôt que des cartes, choisissez **Trello : tableaux du compte**. Pour reprendre les listes d’un tableau,
choisissez **Trello : listes d’un tableau**.

### Suivre l’état des cartes

Dans Trello, l’état d’une carte est sa liste. Trello ne donne que l’identifiant de cette liste, pas son nom.

1. Dans la connexion, cochez le **Statut** et écrivez « Liste (identifiant) » dans sa **Colonne de l’outil**.
2. Lancez l’analyse. Chaque carte cite l’identifiant de sa liste : ouvrez-la dans Trello pour savoir laquelle.
3. Dans **Correspondances de valeurs**, associez chaque identifiant à un statut du projet.

**À savoir :**

- **Tableau très fourni.** À partir de 1 000 cartes, la lecture est refusée. Archivez des cartes ou séparez le tableau en deux.
- **Cartes archivées.** Elles ne sont pas lues. Une carte archivée après coup est signalée comme disparue.
- **Dates.** L’heure n’est pas lue. Une échéance tard le soir ou tôt le matin peut se décaler d’un jour.
- **Étiquettes.** Seules celles qui ont un nom sont lues.
- **Non repris.** Les membres, les commentaires, les listes de contrôle et les pièces jointes.

## Messagerie

Reliez une boîte de messagerie à un projet pour lire ses messages, en tirer des actions et envoyer des comptes rendus.
Rien n’est lu ni envoyé sans un geste de votre part.

1. Dans **Connecteurs**, choisissez **Nouvelle connexion**, puis « Un compte de messagerie ».
2. Choisissez le **Projet** et donnez un **Nom du compte**.
3. Remplissez **Serveur IMAP**, **Port IMAP**, **Sécurité IMAP** et **Identifiant**. Votre service informatique connaît ces valeurs.
   Laissez **Boîte lue** telle quelle pour lire la boîte de réception.
4. Pour envoyer aussi, cochez **Envoi de messages (SMTP), chaque envoi confirmé**. Indiquez le serveur d’envoi et l’**Adresse d’expéditeur**.
5. Cliquez sur **Créer le compte**.
6. Sur la carte du compte, saisissez le **Mot de passe (d’application)**, puis **Enregistrer dans le coffre**.
7. Cliquez sur **Tester** : la connexion est vérifiée, sans rien lire ni envoyer.

Vous pouvez aussi vous connecter avec un compte Google ou Microsoft, sans mot de passe. Voir plus loin
« Messagerie : compte Google ou Microsoft, pièces reçues, réponses des invités ».

**À savoir :**

- Le mot de passe reste dans le coffre de ce poste. Si vous n’avez pas encore de coffre, Project OS vous propose de le créer.
- La liaison avec un serveur extérieur est toujours chiffrée (TLS ou STARTTLS).
- Un message d’erreur dit la cause : certificat non reconnu, identifiant ou mot de passe refusé, destinataire refusé par le serveur.
- Si la **Sécurité IMAP** ou **SMTP** choisie n’est pas la bonne, le message dit laquelle prendre. Elle se choisit à la création : retirez le
  compte, puis recréez-le.

### Lire les messages et en tirer une action

1. Sur la carte du compte, cliquez sur **Lire les derniers messages** : les 30 derniers s’affichent, avec le début du texte.
2. Sur un message, cliquez sur **Proposer une action**. Son texte rejoint la description de l’action. Pour ne garder que l’objet, décochez
   d’abord **Reprendre le texte du courriel dans la description de l’action proposée**.
3. Dans le projet, ouvrez la rubrique **Propositions** du volet **Tableau de bord**. Choisissez **Accepter** ou **Rejeter**.

![Boîte du projet : derniers messages, dont un déjà proposé](images/img-messagerie.webp)

Dans **Propositions**, un texte long est replié : **Tout lire** le montre en entier avant votre choix. 20 000 caractères au plus sont repris ;
si le texte n’est pas complet, la description le dit.

La boîte est ouverte en lecture seule : aucun message n’est marqué lu, déplacé ni supprimé. Le texte des messages n’est pas gardé,
sauf dans l’action proposée. **Changer de dossier…** et **Pièces jointes** sont expliqués plus loin, avec le compte Google ou Microsoft.

### Envoyer un message

1. Sur la carte du compte, remplissez **Destinataires**, **Objet** et **Texte**.
2. Cliquez sur **Voir le message exact** et relisez.
3. Cochez l’accord, puis **Envoyer**.

**À savoir :**

- 50 destinataires au plus par envoi.
- Le texte part sans mise en forme ni pièce jointe. Pour joindre un compte rendu, voyez « Envoyer le compte rendu d’une réunion ».
- L’aperçu sert pendant dix minutes, tant que Project OS reste ouvert, et pour un seul envoi. Si vous changez quoi que ce soit, il faut le refaire.
- Cette règle vaut aussi pour une invitation et pour un dépôt dans Microsoft 365.
- Le dépliant **Envois** de la carte garde la date, l’auteur, les destinataires et l’objet, jamais le texte.

### Vérifier l’envoi

**M’envoyer un courriel de test** envoie un court message à votre propre adresse d’envoi, et à personne d’autre. Vérifiez ensuite qu’il
arrive dans votre boîte.

### Envoyer sans boîte à lire

Votre organisation a peut-être un serveur qui sert seulement à envoyer, appelé relais. À la création du compte, cochez
**Envoi seul (relais de l’organisation, sans boîte à lire)** : les champs de lecture disparaissent.

Si le relais ne demande pas d’identifiant, laissez **Identifiant** vide : aucun mot de passe n’est demandé. **Tester** vérifie alors
le relais seul. Si le relais refuse une adresse, parlez-en au service informatique.

## Envoyer le compte rendu d’une réunion

Vous envoyez un compte rendu publié depuis l’écran de la réunion, par la messagerie du projet ou par Outlook.

1. Publiez le compte rendu : un brouillon ne se joint pas.
2. Tout en bas de la réunion, ouvrez **Enregistrement, transcription, sondages et envois**.
3. Allez à **Envoyer le compte rendu (messagerie du projet)**. Si le projet a plusieurs comptes, choisissez le bon dans **Envoyer par**.
4. Cliquez sur **Ajouter les participants**. Les adresses connues s’ajoutent aux destinataires, et l’écran nomme les participants
   sans adresse.
5. Vérifiez l’**Objet**, le **Texte**, le **Compte rendu à joindre** et le **Format de la pièce jointe** (Word, PDF ou page web).
6. Cliquez sur **Voir le message exact**, cochez l’accord, puis **Envoyer**.

**À savoir :**

- Ce cadre paraît si une messagerie du projet a un serveur d’envoi et, s’il en faut un, son mot de passe.
- La pièce jointe pèse 2 Mo au plus.
- Si vous venez de publier une version, cliquez sur **Relire les versions publiées**.
- Si le compte rendu est publié de nouveau après l’aperçu, l’envoi est refusé : refaites l’aperçu.
- Une réunion annulée ne propose aucun envoi de compte rendu.

### Retrouver les envois d’une réunion

Plus bas dans l’écran de la réunion, le cadre **Envois** réunit ses courriels et ses invitations, par la messagerie comme par Outlook.
Il paraît dès le premier envoi. Les plus récents sont en haut.

| Issue | Ce que cela veut dire |
|---|---|
| **Envoyé** | Le serveur a accepté le message. |
| **Échec** | Rien n’est parti ; la cause est écrite. |
| **Issue inconnue** | Le message a peut-être été remis : vérifiez avant de recommencer. |

**Reprendre ces destinataires** recopie les adresses d’un envoi dans les formulaires de la réunion.

### Régler la phrase d’envoi

Le champ **Texte** est déjà rempli par une phrase type, avec le nom du projet, la réunion et la version jointe. Vous pouvez la modifier à
chaque envoi. **Reprendre la phrase type** la remet.

Pour changer la phrase de tous les projets :

1. Dans **Connecteurs**, ouvrez **Texte d’envoi des comptes rendus**.
2. Écrivez votre phrase. Les boutons à côté de **Insérer une valeur :** ajoutent le projet, la réunion, la version ou la date.
3. Cliquez sur **Régler pour l’Espace de travail**.

Un projet peut avoir sa propre phrase, dans sa rubrique **Communications** : elle passe avant celle de l’Espace de travail. Voir
[Communications](15-communications.md).

**À savoir :**

- 1 000 caractères au plus. Seules `{{projet}}`, `{{reunion}}`, `{{version_compte_rendu}}` et `{{date}}` sont acceptées.
- Un passage entre crochets disparaît si sa valeur manque. Exemple : `[ « {{reunion}} »]` pour une réunion sans titre.
- Sans pièce jointe, c’est toujours la phrase d’origine de l’application qui sert.
- **Revenir à la phrase du produit** retire votre réglage.
- Si la phrase change dans une autre fenêtre pendant que vous écrivez, votre texte est gardé. **Reprendre la version reçue** prend l’autre.

## Outlook et Microsoft 365

Reliez votre compte Microsoft 365 à ce poste pour travailler avec Outlook, OneDrive, SharePoint et Planner. Vous pouvez :

- proposer à un projet les réunions de votre agenda ;
- inviter à une réunion, avec ou sans Teams ;
- envoyer un courriel ou un compte rendu depuis votre adresse ;
- déposer ou reprendre un document dans OneDrive ou SharePoint ;
- reprendre des tâches Planner comme actions ;
- garder l’agenda à jour des deux côtés : voir « Relier un agenda dans les deux sens », plus loin.

Le compte ne sert qu’à vous, sur ce poste. Rien n’est lu sans connexion, et rien ne part ni n’entre dans un projet sans votre accord.

### Ce que le service informatique doit déclarer

Votre organisation inscrit Project OS dans Microsoft Entra, puis vous donne deux valeurs. Transmettez cette liste au service informatique.
Le formulaire de création affiche la même, réduite aux usages que vous cochez.

| À déclarer | Valeur |
|---|---|
| Plateforme | Applications mobiles et de bureau (client public, sans secret d’application) |
| Adresse de retour (URI de redirection) | `http://localhost`, sans port |
| Comptes pris en charge | Ceux de l’annuaire de l’organisation (locataire unique), sauf choix contraire |
| Permissions, toujours | `offline_access`, `User.Read` |
| Lire l’agenda, toujours | `Calendars.Read` |
| Inviter, ou agenda dans les deux sens | `Calendars.ReadWrite`, à la place de `Calendars.Read` |
| Envoyer un courriel | `Mail.Send` |
| Documents OneDrive et SharePoint | `Files.ReadWrite.All`, `Sites.Read.All` |
| Tâches Planner | `Tasks.Read` |
| À vous donner en retour | Identifiant d’application (client) et identifiant de l’annuaire (locataire) |

Toutes ces permissions Microsoft Graph sont **déléguées** : Project OS agit en votre nom, avec vos seuls droits. Un administrateur doit
parfois donner son consentement. Pour les réunions Teams, l’organisation doit autoriser Teams dans les agendas.
Aucune permission de plus n’est alors demandée.

### Créer le compte et se connecter

1. Dans **Connecteurs**, choisissez **Nouvelle connexion**, puis « Un compte Microsoft 365 ».
2. Saisissez le **Nom du compte**, l’**Identifiant d’application (client)** et l’**Annuaire (locataire)**.
3. Cochez les usages voulus. L’invitation et le courriel sont cochés d’avance. La lecture de l’agenda est toujours comprise.
4. Cliquez sur **Créer le compte**, puis sur **Se connecter**.
5. Project OS demande s’il peut ouvrir la page de Microsoft. Vérifiez l’adresse, puis cliquez sur **Ouvrir**.
6. Identifiez-vous dans le navigateur et acceptez les permissions. Vous avez 5 minutes.
7. Quand le navigateur affiche « Connexion réussie », revenez dans Project OS : le compte est marqué **Connecté**.

**Tester** vérifie ensuite la liaison, sans rien écrire ni envoyer.

**À savoir :**

- Si vous préférez ne pas ouvrir la page tout de suite, l’adresse reste affichée : copiez-la dans votre navigateur.
- Si le navigateur affiche « connexion refusée » au retour, recommencez avec un autre navigateur.
- Votre mot de passe Microsoft n’est jamais saisi dans Project OS. L’accès est gardé dans le coffre de ce poste, jamais dans une sauvegarde.
- **Reconnexion nécessaire** : plus rien n’est lu ni envoyé tant que vous ne vous êtes pas reconnecté.
- **Déconnecter**, dans le menu « … » du compte, efface l’accès de ce poste. Pour retirer aussi l’autorisation chez Microsoft, voyez votre service informatique.
- **Retirer le compte…**, au même endroit, l’enlève de la liste. Les traces de vos envois restent.
- Pour un nuage national, saisissez les deux adresses sous **Adresses (nuage national ou souverain)**.

### Proposer des réunions de son agenda à un projet

1. Sur le compte connecté, allez à **Proposer des réunions de mon agenda à un projet**.
2. Choisissez le **Projet** et les dates **Du** et **Au**, 366 jours au plus.
3. Cliquez sur **Choisir le fichier du relevé…** et enregistrez ce fichier d’agenda où vous voulez, hors de l’Espace de travail.
4. Cliquez sur **Lire mon agenda**. Rien n’est modifié dans Outlook.
5. Cochez **Retenir** sur chaque réunion du projet. Rien n’est coché d’avance.
6. Cochez l’accord, puis **Ajouter au projet**.

**À savoir :**

- Les événements privés, personnels ou confidentiels sont écartés : seul leur nombre est dit. Une case permet de les lire aussi.
- Un second relevé de la même période, dans le même fichier, ne crée pas de doublon.
- Une réunion du projet que vous avez vous-même envoyée par Outlook n’est pas proposée une seconde fois.
- Un événement annulé est signalé, sans rien créer ni supprimer.
- Les heures sont celles de ce poste. Le lieu est ajouté à la description, et les participants ne sont pas repris.
- La méthode du projet doit avoir un type de réunion.
- La connexion d’agenda créée pour ce fichier apparaît dans la liste des connexions, avec son historique.

### Inviter par Outlook, envoyer un courriel

Dans l’écran d’une réunion, ouvrez **Enregistrement, transcription, sondages et envois**. Le cadre **Outlook** y paraît si votre compte est
connecté sur ce poste avec l’un de ces deux usages.

Pour inviter :

1. Dans **Inviter par Outlook**, vérifiez l’objet et la date, repris de la réunion. Saisissez le début et la fin.
2. Ajoutez le lieu, les invités et le texte.
3. Cochez **Réunion Teams** pour que Microsoft ajoute le lien de la visioconférence.
4. Cliquez sur **Voir l’invitation exacte**, cochez l’accord, puis **Envoyer l’invitation**.

Outlook crée l’événement dans votre agenda et envoie l’invitation. Avec Teams, le lien à copier s’affiche ensuite.

Pour écrire un courriel :

1. Dans **Envoyer un courriel depuis mon compte**, remplissez les destinataires, l’objet et le texte.
2. Choisissez le **Compte rendu à joindre** et son format, ou **Ne rien joindre**.
3. Cliquez sur **Voir le message exact**, cochez l’accord, puis **Envoyer**.

**À savoir :**

- Les règles de la pièce jointe sont celles de « Envoyer le compte rendu d’une réunion », plus haut.
- Une heure de fin plus tôt que le début veut dire le lendemain : l’écran le signale.
- Les réponses des invités se lisent dans Outlook. C’est aussi là que vous annulez l’invitation.
- Si l’issue d’un envoi est inconnue, regardez dans Outlook avant de recommencer.
- Pour inviter sans Outlook, voyez « Messagerie : compte Google ou Microsoft, pièces reçues, réponses des invités », plus loin.

### Déposer ou reprendre un document (OneDrive, SharePoint)

Ce cadre paraît sur la carte du compte si vous avez coché l’usage des documents.

1. Cliquez sur **Mon OneDrive**, ou écrivez un nom dans **Chercher un site SharePoint** puis cliquez sur **Chercher**.
2. Ouvrez la bibliothèque affichée, puis le dossier voulu. **Remonter** revient au dossier du dessus.
3. Pour déposer, allez à **Déposer un document du projet dans ce dossier**. Choisissez le projet et le document, puis
   **Voir ce qui sera déposé**.
4. Cochez l’accord, puis **Déposer**. La dernière version du document part.
5. Pour reprendre un fichier, cliquez sur **Reprendre sur ce poste…** et choisissez où l’enregistrer.

**À savoir :**

- Un dépôt ne remplace jamais un fichier existant. Si le nom est pris, écrivez-en un autre dans **Nom du fichier dans Microsoft 365**.
- 50 Mo au plus par fichier, dans les deux sens.
- Vous ne voyez que les dossiers qui vous sont déjà ouverts.
- Pour ajouter à un projet un fichier repris, importez-le dans les documents du projet. Voir [Documents et modèles](08-documents-modeles.md).

### Reprendre des tâches Planner

1. Dans **Reprendre des tâches Planner comme actions d’un projet**, cliquez sur **Voir mes plans**.
2. Choisissez le **Plan Planner** et le **Projet**, puis **Lire les tâches**.
3. Cochez **Reprendre** sur les tâches voulues, cochez l’accord, puis **Ajouter au projet**.

Le titre, le début et l’échéance sont repris. Rien n’est modifié dans Planner, et une tâche déjà reprise n’est pas créée deux fois.
Les tâches terminées sont cachées, sauf si vous cochez **Montrer aussi les tâches terminées**.

### Ce qui est gardé de vos envois

Un envoi fait pour un projet entre dans l’historique du projet : date, auteur, adresses, objet et nom de la pièce jointe. Le texte et le contenu
de la pièce n’y sont jamais. La vie du compte (connexion, retrait) reste sur ce poste.

Dans le **Journal**, le filtre **Type d’élément** propose **Compte Microsoft 365**, **Envoi par Microsoft 365** et
**Dépôt sur Microsoft 365**.

L’export anonymisé remplace les noms, les adresses et le nom donné au compte. Donnez au compte un nom distinctif : un mot courant
comme « Outlook » serait remplacé dans tout le document exporté.

## Assistant IA : brancher Claude, ChatGPT ou une autre IA

L’assistant répond à vos questions sur vos projets et propose des changements. Il est facultatif et reste éteint tant que vous ne l’avez pas
branché. Ouvrez **Assistant IA**, dans la partie **Ma journée**, puis choisissez sous **Brancher l’assistant avec** :

| Choix | Ce qu’il vous faut | Coût |
|---|---|---|
| **Mon compte Claude (abonnement Pro ou Max)** | Claude Code, le programme d’Anthropic, installé sur ce poste | Compris dans l’abonnement |
| **Mon compte ChatGPT (abonnement Plus ou Pro)** | Votre compte ChatGPT | Compris dans l’abonnement |
| **Une clé API (Claude, OpenAI, Gemini, Mistral)** | Une clé créée sur le site du service | Facturé à l’usage : un abonnement ne suffit pas |
| **Une IA installée sur ce poste (Ollama, LM Studio)** | Le logiciel et un modèle déjà téléchargé | Aucune facture, et rien ne sort du poste |

**Compte Claude.** L’écran donne deux lignes à copier dans PowerShell, une seule fois. La première installe Claude Code, la seconde ouvre
la page de connexion d’Anthropic. Choisissez ensuite le **Modèle** (Sonnet est recommandé), puis cliquez sur **Vérifier Claude Code**.

**Compte ChatGPT.** Cliquez sur **Continuer avec ChatGPT**, puis sur **Ouvrir** quand Project OS demande s’il peut ouvrir la page d’OpenAI.
Acceptez dans cette page. Un modèle est choisi et essayé tout seul.
**Gérer l’usage** ouvre la page qui montre votre consommation. **Se déconnecter** efface l’accès de ce poste et demande son retrait à OpenAI.

**Clé API.** Choisissez le **Service**, collez la clé, puis **Vérifier la clé**. Un modèle est proposé, que vous pouvez changer.
Avec une clé gratuite, Google peut réutiliser vos textes.

**IA du poste.** Choisissez le **Logiciel**, démarrez-le, puis cliquez sur **Détecter**. Le premier essai peut prendre quelques minutes, le
temps que le modèle se charge. Si l’écran dit « Trop de texte pour ce modèle », choisissez moins de types d’éléments, ou agrandissez le
contexte du modèle dans Ollama ou LM Studio. La section « Choisir une IA pour votre poste » aide à trouver le bon modèle.

Les clés et l’accès ChatGPT restent dans le coffre de ce poste. Project OS ne voit jamais vos identifiants Claude.
Ne donnez jamais une clé ou un mot de passe à quelqu’un, ni dans une conversation.

### Choisir une IA pour votre poste

Une IA installée sur votre poste est gratuite et garde vos données chez vous. Sa vitesse dépend de l’ordinateur.

1. Cliquez sur **Quel modèle choisir ?**. L’écran lit la mémoire de votre poste et conseille un modèle à télécharger.
2. Téléchargez ce modèle dans Ollama ou LM Studio, puis cliquez sur **Détecter** et activez l’assistant.
3. Cliquez sur **Mesurer cette IA**. Le résultat dit quand vient le premier mot, et quand la réponse est entière, pour un de vos projets.

![Conseil de modèle et temps de réponse mesuré sur ce poste](images/img-choisir-ia-poste.webp)

**À savoir :**

- La mesure envoie un texte inventé, pas votre projet. Fermez les gros logiciels avant : un poste occupé fausse le résultat.
- Si l’écran dit que le **contexte** est trop petit, agrandissez-le dans le logiciel. C’est la longueur de texte que l’IA lit d’un coup.
- Un petit modèle convient aux questions simples. Relisez ses réponses de près.
- Certains modèles d’Ollama s’exécutent sur ses serveurs, même enregistrés chez vous sous un autre nom. L’écran les traite comme une IA en
  ligne : il le dit, redemande votre accord et masque les noms.
- Un autre logiciel de votre poste peut aussi envoyer vos textes ailleurs sans le dire. Dans le doute, demandez à votre service informatique.

### Choisir ce qui peut partir et activer

1. Lisez le minimum qui part toujours : votre question, le nom et l’étape du projet, les titres, les états et les dates.
2. Gardez ou décochez les textes longs et les personnes, cochés d’avance. Cochez les montants si vous le voulez.
3. Cochez l’accord, puis **Activer l’assistant**.

**Vérifier les réponses** envoie trois petites questions inventées, pour voir si le modèle répond comme il faut.
La consommation du mois s’affiche aussi, en jetons, l’unité de mesure des services d’IA. Aucun prix n’est calculé.

Si vous changez de modèle, l’accord est redemandé. **Désactiver l’assistant** arrête les envois à ce service.

### Poser une question

1. Dans **Interroger**, choisissez **Tous mes projets** ou **Un projet**.
2. Écrivez dans **Votre question**, puis cliquez sur **Envoyer** ou tapez Ctrl + Entrée. Vous pouvez aussi cliquer sur une question
   toute prête : elle est prise aussitôt.
3. À la première question, relisez l’aperçu exact de ce qui part, puis cliquez sur **Envoyer à …**.

Une IA de votre poste, ou un compte ChatGPT, écrit sa réponse sous vos yeux, avec la mention « pas encore vérifiée ». Quand elle est finie,
Project OS la contrôle et montre la réponse vérifiée à la place. Les autres services donnent leur réponse d’un coup.

Pour « combien », Project OS compte lui-même les éléments, par état, par retard et par responsable, et donne ces nombres à l’IA. Elle n’a
plus à compter.

Les questions toutes prêtes dépendent de votre choix. Pour un projet : **Faire le point sur le projet**, **Actions en retard**,
**Préparer la prochaine réunion** et d’autres. Pour tous : **Ce qui est en retard**, **Préparer mon point hebdomadaire** et d’autres.

Les questions suivantes partent directement, avec les échanges précédents. **Voir ce qui est parti** reste sous chaque question.
L’aperçu revient si vous changez de service, de modèle ou de données autorisées. **Nouvelle conversation** repart de zéro et le
redemande aussi.

**À savoir :**

- **Tous mes projets** cherche dans les projets en cours, les comptes rendus et les documents, sans rien modifier.
- La rubrique **Assistant IA** d’un projet ouvre la même conversation sur ce projet.
- Une question tapée dans « Rechercher ou demander » est reprise dans le champ. Elle ne part pas toute seule.
- Si plusieurs services sont branchés, choisissez celui qui répond dans **Connexion de l’assistant**.
- Si la question sort du poste, des étiquettes remplacent les noms de personnes, les coordonnées et les montants reconnus.
  La réponse les remet. Voir « Noms et montants remplacés avant l’envoi », plus loin.
- Sous chaque question partie en ligne, une ligne compte les valeurs masquées.

### Protéger un projet sensible

Ouvrez la **Fiche projet**. En bas, dépliez **Autres réglages du projet**, puis allez à la carte **Ce que l’IA peut recevoir**. Chaque choix est enregistré aussitôt.

- **Interdire ce projet aux IA en ligne** : l’assistant, la transcription en ligne, Claude et ChatGPT n’en reçoivent plus rien.
  Une IA installée sur ce poste reste possible. Ce qui est déjà parti n’est pas rappelé.
- **Montrer ce qui part à chaque question** : l’aperçu revient avant chaque envoi, et plus seulement au début.
- **Mots toujours masqués** : écrivez un nom de code, un client ou un lieu, puis cliquez sur **Ajouter**. Il part sous la forme
  « Masqué 1 », depuis tous vos projets. Ajoutez aussi son pluriel ou ses autres écritures.

Dans un projet d’équipe, seule la personne responsable du projet change ces choix. Les autres les voient.

![La carte « Ce que l’IA peut recevoir » dans la fiche d’un projet](images/d1010-fiche-regles-ia.webp)

### Accepter un changement proposé

Sur un projet, demandez par exemple « Crée une action pour relancer Camille Martin ». L’assistant peut proposer de créer une action,
une décision ou un risque, ou de changer un état ou une échéance. Il peut aussi désigner un responsable, si vous laissez partir
les personnes.

Chaque proposition paraît sous **Changements proposés**, avec **Accepter** et **Rejeter**. Rien ne change dans le projet sans votre accord.
Vous retrouvez les propositions en attente dans la rubrique **Propositions** du projet, volet **Tableau de bord**.
Avec **Tous mes projets**, l’assistant ne propose aucun changement : choisissez **Un projet**.

### Vérifier les sources

Sous **Sources citées**, chaque réponse donne les éléments sur lesquels elle s’appuie, marqués « vérifiée » ou « non vérifiée ».
À côté d’une source vérifiée, **Voir** ouvre la fiche de l’élément. Si la source est un projet, le bouton est **Ouvrir le projet**.

![Assistant IA d’un projet : question, réponse et sources vérifiées](images/img-assistant.webp)

Project OS compare aussi la réponse à vos éléments : état, retard, date et montant. Si elle dit autre chose, **1 écart** paraît en
tête de la réponse, et l’explication sous la source. Sans écart signalé, relisez quand même : tout n’est pas comparé.

Si aucune source n’est reconnue, l’assistant **refuse de répondre**. Le texte reçu reste lisible sous
**Voir quand même la réponse non sourcée**. Si l’IA refuse elle-même une demande, l’écran le dit et rien n’est créé.

### Arrêter, copier, reprendre

- **Arrêter** interrompt une réponse trop longue. Le texte déjà parti reste chez le service.
- **Copier la réponse** la met dans le presse-papiers.
- **Réponses gardées sur ce poste** liste vos échanges passés. Vous pouvez **Reprendre la conversation**, **Reposer cette question** ou
  **Effacer cette réponse**.

Quand vous reprenez une conversation, l’aperçu de ce qui part revient à la première question.

## Services d’IA : les réglages fins

Dans **Paramètres**, groupe **Services branchés**, la rubrique **Services d’IA** relie la transcription ou un autre service : Azure, xAI, DeepSeek.
Elle règle aussi une connexion en détail. Pour Claude, ChatGPT, Gemini, Mistral ou une IA du poste, la rubrique **Assistant IA** suffit.

![Services d’IA : une connexion activée et les services à configurer](images/img-services-ia.webp)

1. Dans **Assistants** ou **Transcription**, cliquez sur **Configurer…** à côté du service.
2. Remplissez l’**Adresse du point d’accès** et le **Modèle**, puis **Enregistrer le réglage**.
3. Si le service demande une clé, saisissez-la dans **Nouvelle clé**, puis **Enregistrer la clé**.
4. Cliquez sur **Tester la connexion**, puis sur **Fermer**.
5. Sous **Connexions de l’Espace de travail**, cliquez sur **Activer…** à côté du service testé, puis donnez votre accord.

Pour une IA de texte, l’accord se donne assistant par assistant. Aucune case n’est cochée d’avance, et il en faut au moins une. Pour la
transcription en ligne, cochez « J’accepte que ces données soient envoyées à cette destination. »

**À savoir :**

- Si vous ne connaissez pas le nom exact du modèle, cliquez d’abord sur **Tester la connexion**. Si le service donne sa liste, choisissez
  dedans, puis testez de nouveau.
- Sous **Connexions de l’Espace de travail**, vous pouvez aussi régler, désactiver ou retirer un service.
- La transcription livrée avec Project OS travaille sur ce poste, sans adresse ni clé. Le bouton s’appelle alors **Vérifier le moteur**.
- Un service marqué « Conçu » ne peut pas être activé.
- « À essayer avec votre compte » ou « À essayer sur ce poste » : ce service n’a pas encore été vérifié en vrai. Contrôlez la liaison par
  **Tester la connexion**, puis faites un essai avant de compter dessus.
- Les clés restent dans le coffre de ce poste, jamais dans l’Espace de travail.

## Lire vos projets depuis Claude ou ChatGPT

Posez vos questions dans l’application Claude ou ChatGPT de votre ordinateur : elle lit les projets que vous avez ouverts. Elle ne
modifie rien. Tout est coupé au départ.

1. Ouvrez **Paramètres**, groupe **Services branchés**, puis **Lecture par une IA**.
2. Cliquez sur **Ouvrir la lecture à Claude…** ou sur **Ouvrir la lecture à ChatGPT…**.
3. Cochez les projets. Cochez en plus les textes longs, les personnes ou les montants, si vous le voulez.
4. Si vous le voulez, cochez **Laisser Claude proposer des changements** (ou ChatGPT).
5. Cochez votre accord, puis cliquez sur **Ouvrir la lecture**.
6. Reliez l’application, comme ci-dessous.

| Application | Ce que vous faites |
|---|---|
| **Claude** | **Enregistrer le fichier…**, puis glissez ce fichier dans « Settings », « Extensions ». Claude demande un code : cliquez sur **Copier le code** et collez-le |
| **ChatGPT** | **Ajouter à ChatGPT**, puis fermez et rouvrez ChatGPT. Ensuite, ouvrez toujours Project OS avant ChatGPT |

Posez ensuite votre question en citant Project OS : « Dans Project OS, quelles actions sont en retard ? ».

**À savoir :**

- Project OS et l’Espace de travail doivent être ouverts sur le même ordinateur. Les sites claude.ai et chatgpt.com ne peuvent pas lire Project OS.
- Jamais lus : vos notes privées, les réunions, les commentaires, le contenu des documents, les clés et les mots de passe.
- Les noms et les montants reconnus sont remplacés par « Personne 1 » ou « Montant 1 », sauf si vous cochez leur case. La reconnaissance
  peut en manquer : n’ouvrez pas un projet sensible.
- Ce que l’application a lu part chez Anthropic ou OpenAI. Couper l’accès ne le reprend pas.
- **Dernières lectures** dit quand, par quelle application et dans quels projets. Le contenu n’est pas gardé.
- Le code de ChatGPT change à chaque ouverture de Project OS. ChatGPT était déjà ouvert : fermez-le, puis rouvrez-le.
- Carte « À terminer » : cliquez de nouveau sur **Ajouter à ChatGPT**.
- **Tout couper** arrête aussitôt les deux applications.
- Un seul Espace de travail à la fois : en ajouter un autre remplace le premier.

### Laisser Claude ou ChatGPT proposer des changements

Demandez par exemple : « Dans Project OS, propose une action pour relancer le prestataire vendredi ». L’application dépose une proposition.
Votre projet ne change pas.

1. Ouvrez le projet, puis **Propositions**. **Lecture par une IA** montre aussi les projets où une proposition vous attend.
2. Relisez : ce qui change, et pourquoi selon l’application.
3. Acceptez, corrigez puis acceptez, ou refusez.

![Deux propositions à relire : une action à créer, un titre à changer](images/d1140-03-relire.webp)

- Ce qui peut être proposé : un nouvel élément, un titre, une description, une échéance, un responsable ou un état. Pas de suppression.
- Un lien aussi : « Dans Project OS, propose que A-2 attende A-1 ». L’application peut dire qu’un élément en attend un autre, le bloque, ou lui
  est simplement relié. **Lien impossible** : ils sont déjà reliés, ou le lien formerait une boucle.
- Les autres champs de la fiche aussi, dont ceux que vous avez ajoutés : « Mets la priorité de A-2 à haute ». Vous voyez la valeur d’avant et celle
  d’après. Un texte long, une personne ou un montant demande que sa case soit cochée. Ni calcul, ni fichier, ni champ qui désigne un élément.
- Pour cela, l’application lit le nom et les choix de ces champs, sans leur valeur. Si vous l’aviez déjà laissée proposer dans une version
  plus ancienne, redonnez votre accord avec **Changer ce choix…**.
- Une proposition reste sur votre ordinateur jusqu’à votre accord. L’équipe et le dossier du projet ne la reçoivent pas avant.
- « Personne 1 » redevient le vrai nom pour vous seul.
- 50 changements au plus par jour et par projet.
- Claude lit mais dit qu’il ne peut pas proposer, relier ou remplir un champ : enregistrez de nouveau le fichier pour Claude et réinstallez-le.

## Tirer des actions d’un texte, d’un fichier Word ou PDF

L’assistant « Réunion — actions » lit un texte et propose les actions à créer. Il relève aussi les décisions, les réserves et les questions
ouvertes. Tout texte convient : compte rendu, courriel, courrier, notes de visite.
Il se trouve dans la rubrique **Assistant IA** du projet, volet **Fiche projet**, sous **Tirer des actions d’un texte**, au besoin sous **Voir … de plus**. Cette rubrique existe quand un
assistant est activé.

1. Au besoin, choisissez une **Réunion source (facultatif)** : ses notes générales remplissent le texte s’il est vide.
2. Dans **Texte à lire par l’IA**, collez un texte. Ou glissez-y un fichier Word, PDF ou un courriel : son texte remplit la case.
   Le lien **choisissez-le sur l’ordinateur…** fait la même chose sans glisser. Relisez, et retirez ce qui ne doit pas partir.
3. Cliquez sur **Voir les données envoyées** : l’aperçu montre la destination et le contenu exact.
4. Cliquez sur **Envoyer à …**. La réponse devient des propositions, et rien n’est encore créé.
5. Sur chaque proposition, choisissez **Accepter** ou **Rejeter**. S’il manque un champ obligatoire, remplissez-le d’abord sur la carte.

![Propositions tirées d’un compte rendu, à accepter ou à rejeter](images/img-ia-propositions.webp)

**À savoir, pour un fichier :**

- Reprendre un fichier n’envoie rien et ne le range pas dans le projet. Seul le texte de la case part, après votre accord.
- Formats lus : Word (.docx), PDF, LibreOffice (.odt), .rtf, PowerPoint, texte simple et courriel (.eml, .msg). Un ancien fichier Word (.doc)
  s’enregistre d’abord en .docx. Un classeur Excel ne se lit pas ici.
- Un PDF scanné est une image : il n’y a pas de texte à reprendre. Un fichier protégé par un mot de passe ne se lit pas non plus.
- D’un Word, seul le corps est repris : ni en-tête, ni pied de page, ni note, ni commentaire. Une ligne de tableau reste sur une
  ligne, sauf si une de ses cases en contient plusieurs.
- Un seul fichier à la fois. S’il remplace un texte, **Remettre le texte d’avant** le rend.
- Au-delà de 200 000 caractères (20 000 pour un courriel), seul le début est repris, et l’écran le dit.

**À savoir :**

- Si une proposition ressemble à un élément existant ou le contredit, **Accepter** demande une confirmation. Vérifiez, puis cliquez
  sur **J’ai vérifié : accepter**.
- Si un point n’a pas été arrêté en séance, il est marqué « À confirmer ». Après **Accepter**, cliquez sur **Je confirme : accepter**.
- La date de la réunion choisie part avec le texte. Sans réunion, ou si l’accord ne la prévoit pas encore, c’est la date
  du jour.
- Avec une réunion source, vous pouvez aussi traiter les propositions dans l’onglet **Propositions** de la réunion, point par point.
  Voir le [chapitre 9](09-reunions-enregistrements.md).
- Les éléments créés paraissent ensuite dans ce même onglet, sous « Éléments produits par cette réunion ».
- Si la méthode a plusieurs types d’action, choisissez celui à créer dans **Type des propositions**.
- Le tableau **Envois** réunit les questions, les résumés et les demandes « Réunion — actions » du projet. Il garde la date, la destination
  et le résultat, jamais le contenu. **Tous mes projets** a sa propre liste, dans la rubrique **Assistant IA**.
- La méthode du projet doit avoir un type d’action.

## Les cinq assistants : à quoi sert chacun

Chaque assistant a son usage et son propre accord. Tous sont facultatifs.

| Assistant | Ce qu’il fait | Où le trouver |
|---|---|---|
| **Projet — questions et point** | Répond sur un projet, propose des changements | Rubrique **Assistant IA** du projet, dans le volet **Fiche projet**, au besoin sous **Voir … de plus** |
| **Tous les projets — questions** | Répond sur l’ensemble de vos projets en cours | **Assistant IA**, dans **Ma journée**, choix **Tous mes projets** |
| **Réunion — actions** | Tire les actions d’un texte, d’un fichier Word ou PDF | Rubrique **Assistant IA** du projet |
| **Réunion — résumé** | Rédige un résumé de la transcription | Compte rendu d’une réunion |
| **Administration — configuration** | Répond sur vos méthodes publiées, propose une formule | **Services d’IA**, et l’éditeur de méthode |

L’accord « Projet » permet aussi de remplir un champ. Une réponse n’est jamais officielle : relisez-la. Rien ne change dans vos données
sans un geste de votre part.

### Autoriser un assistant

Un assistant paraît quand une connexion activée lui est accordée.

- Dans **Assistant IA**, **Activer l’assistant** autorise les cinq en une fois.
- Dans **Services d’IA**, **Activer…** montre une case par assistant. Cochez ceux que vous voulez : aucune n’est cochée d’avance.
- Pour changer ensuite, cliquez sur **Modifier l’accord**, à côté de la connexion, puis sur **Enregistrer**. Un ajout demande en plus
  **Je donne mon accord pour cet ajout**.
- **Renouveler l’accord** paraît quand un assistant a besoin d’un nouveau genre de données.
- Si **Tous mes projets** n’est pas encore autorisé, l’écran le dit. Cochez l’accord, puis cliquez sur **Donner l’accord**.

### Relire l’aperçu avant l’envoi

L’aperçu montre ce qui part, avant l’envoi. Selon l’assistant, vous y lisez :

- la destination, le modèle, et si les données quittent ce poste ;
- le lieu de traitement annoncé, pour un service en ligne ;
- les éléments qui partent et ceux qui ne partent pas ;
- le contenu exact de la demande ;
- les coûts et limites que vous avez saisis, sinon « inconnu ».

Cliquez ensuite sur **Envoyer à …**. Un aperçu sert pour un seul envoi, pendant quinze minutes. Si les données ont changé entre-temps,
l’envoi est refusé : refaites l’aperçu.

Dans une conversation, l’aperçu s’affiche à la première question. Les questions suivantes partent directement, tant que la connexion, le
modèle et les données jointes restent les mêmes. Sinon, l’aperçu revient avec « Ce qui part a changé ». La conversation reste là quand vous
changez de rubrique, jusqu’à la fermeture de l’Espace de travail.

### Retrouver ses réponses et sa consommation

Vos questions et les réponses sont gardées sur ce poste, et dans ses sauvegardes. Ouvrez **Réponses gardées sur ce poste**, sous la
conversation.

- **Reposer cette question** remet la question dans le champ. Rien ne part tout seul.
- **Effacer cette réponse** efface la question et la réponse, après confirmation. La trace de l’envoi reste, sans contenu. Si une
  conversation ouverte montre cette réponse, elle se ferme.
- **Arrêter**, **Copier la réponse** et **Reprendre la conversation** sont expliqués plus haut, dans « Arrêter, copier, reprendre ».

La consommation du mois s’affiche dans **Assistant IA**, sous la connexion, dès la première demande. Elle compte les demandes et les
jetons envoyés et reçus. Un jeton vaut environ trois quarts d’un mot.

Le remplissage d’un champ, les formules et **Vérifier les réponses** n’y sont pas comptés. Si le service ne donne pas ses chiffres,
l’écran écrit « Consommation inconnue ».

### Le texte d’une IA dans vos fichiers

Un fichier Word, Excel, PowerPoint ou PDF qui reprend du texte écrit par une IA porte une marque dans ses propriétés. Le
[chapitre 8](08-documents-modeles.md#un-fichier-qui-contient-du-texte-écrit-par-une-ia) dit ce qu’elle signifie et où la voir.

### Poser une question sur les méthodes

L’assistant « Administration » répond sur vos méthodes publiées : types, champs, états et étapes. Il ne lit ni vos projets, ni le journal.

1. Dans **Services d’IA**, allez à **Assistant « Administration — configuration »**.
2. Écrivez votre question, puis cliquez sur **Voir les données envoyées**.
3. Relisez l’aperçu, puis cliquez sur **Envoyer à …**.

**À savoir :**

- Chaque question demande un nouvel aperçu.
- Les sources citées désignent des parties de vos méthodes, pas des fiches de projet.
- Les textes de vos méthodes partent tels que vous les avez saisis. Vérifiez qu’ils ne nomment pas un projet ou une personne.
- Les réponses sont sous **Réponses gardées pour vous sur ce poste**.

### Décrire son besoin et laisser l’IA proposer

Vous décrivez ce que vous voulez faire. L’IA propose un plan de projet, un schéma, une méthode, un automatisme, un formulaire ou un rapport. Vous relisez avant de créer.

Il faut un service d’IA branché, avec votre accord pour l’assistant « Administration ». Sans service, ces boutons ne paraissent pas.

| Pour | Où trouver **Décrire et laisser l’IA proposer…** |
|---|---|
| Un plan de projet | **Projets**, **Autres façons de créer** ; ou **Studio**, **Modèles**, **Projet**, carte **Avec l’IA** |
| Un schéma | La fenêtre **Nouveau schéma**, dans un projet ; ou **Studio**, **Modèles**, **Schéma** |
| Une méthode | **Studio**, **Méthodes**, **Nouvelle méthode** |
| Un automatisme | Dans un projet, **Automatismes**, sous **Modèles prêts** |
| Un formulaire | Dans un projet, **Formulaires** ; ou la page **Demandes**, sous **Faire remplir une demande par quelqu’un qui n’a pas Project OS** |
| Un rapport | **Rapports**, **Nouveau rapport** ; ou **Modifier**, pour ajouter des encarts |

1. Écrivez votre besoin : le résultat attendu, les délais, les métiers concernés. Pour un plan, choisissez la méthode.
2. Cliquez sur **Voir ce qui part** et relisez le texte exact. Rien n’est encore parti.
3. Cliquez sur **Envoyer à …**. **Arrêter** interrompt l’attente.
4. Relisez la proposition. Les remarques disent ce qui a été retiré ou limité.
5. Continuez, ou cliquez sur **Changer ma description** pour recommencer.
   - Un plan : **Créer le projet…** demande la date de début et qui tient chaque rôle. **Garder comme modèle** le range dans vos modèles.
   - Un schéma : **Partir de ce schéma**, puis **Créer le schéma**. Il se corrige dans l’éditeur.
   - Un automatisme : **Régler et essayer…** ouvre sa fenêtre. Il s’enregistre éteint : cochez **Actif dès l’enregistrement** pour qu’il agisse.
   - Un formulaire : **Relire dans l’éditeur…**, puis **Enregistrer le formulaire**.
   - Un rapport : décochez les encarts inutiles, puis **Créer ce rapport**.
   - Une méthode : **Relire page par page…**. Elle devient un brouillon, à publier vous-même.

**À savoir :**

- Partent votre description et, pour un plan, les types et les étapes de la méthode choisie. Aucune tâche ni aucun fichier de vos projets.
- Les mots de la méthode partent tels quels. Vérifiez qu’ils ne nomment personne.
- Vers un service extérieur, les noms reconnus sont remplacés par des étiquettes. Relisez l’aperçu : un nom inconnu peut y rester.
- Un plan donne des jours et des rôles, jamais des dates ni des personnes. Il n’a pas de sous-tâches.
- Le tableau blanc ne se propose pas.
- **Envois déjà faits** montre la date, le service et le résultat, sans garder le texte.
- Une IA peut se tromper. Vérifiez les durées et l’ordre avant de créer.

### Résumer une réunion

L’assistant lit la transcription et rédige un résumé. Vous décidez s’il entre dans le compte rendu.

1. Dans le compte rendu, choisissez **Un résumé rédigé par une IA**, puis créez ou régénérez le brouillon.
2. Cliquez sur **Voir ce qui serait envoyé**, relisez, puis cliquez sur **Envoyer**.
3. Cliquez sur **Reprendre dans le compte rendu**, ou sur **Ne pas le reprendre**.

**À savoir :**

- Il faut une transcription sur ce poste et un accord d’enregistrement valable.
- La transcription part en une seule demande, de 120 000 caractères au plus.
- Un résumé non repris n’est pas gardé. Repris, il porte l’assistant, le modèle, la destination, votre nom et la date.
- Le détail est dans [Réunions et enregistrements](09-reunions-enregistrements.md).

## Choisir les données envoyées à l’IA

Par défaut, l’assistant « Projet » n’envoie que le minimum :

- votre question, et les échanges précédents de la même conversation ;
- le nom du projet et son étape ;
- pour chaque élément : sa référence, son type, son titre, son statut, son étape et ses dates.

Le cadre **Données envoyées à l’IA**, dans **Services d’IA**, ajoute ce que vous cochez :

| Case | Ce qui part en plus |
|---|---|
| **Textes longs** | Le contenu des champs de texte long, comme la description, coupé à 1 500 caractères par champ. Avec « Tous les projets » : de courts extraits |
| **Personnes** | Les noms saisis dans les champs « personne » : responsable, demandeur… |
| **Montants** | Les montants prévu, commandé et payé des lignes budgétaires, et les autres montants du budget, des virements et des risques. Avec « Tous les projets » : les seuls totaux de chaque projet |

Les cases montrent le réglage en place. Il est commun à toutes les connexions.

1. Cochez les données voulues, puis cliquez sur **Enregistrer le réglage**.
2. Sous « Accord de chaque connexion pour ces données », cochez l’accord de chaque connexion.
3. Cliquez sur **Donner l’accord**. Sans cet accord, la demande est refusée et rien ne part.

![Données envoyées à l’IA : les cases cochées et l’accord donné](images/img-donnees-ia.webp)

Si vous avez branché l’assistant dans **Assistant IA**, vos choix sont déjà là. Une nouvelle activation dans cette rubrique les remplace.

**À savoir :**

- **Un nom peut partir sans la case « Personnes ».** Un nom écrit dans le titre d’un élément part toujours.
- Un nom écrit dans un texte long part avec ce texte. Il en va de même d’un montant écrit dans un titre ou un texte long.
- Vers une IA en ligne, les noms et montants reconnus sont remplacés : voir « Noms et montants remplacés avant l’envoi ».
- Le choix vaut pour tous les projets de l’Espace de travail, sur ce poste. Chaque changement est inscrit au journal.
- Pour revenir en arrière, cliquez sur **Retirer l’accord**. Décocher une donnée retire aussi son accord, et la recocher le redemande.
- L’accord est aussi à redonner si la destination change, ou si l’accord de la connexion est retiré ou renouvelé.
- Si le réglage change pendant un envoi, la réponse n’est ni affichée ni gardée.
- Dans un grand projet, tout ne tient pas dans une demande. Un genre entier est retiré, le plus volumineux d’abord, et l’aperçu le dit.

### Ce qui part, assistant par assistant

L’assistant « Projet » n’envoie **jamais** : transcriptions, enregistrements, contenu des documents, historique, éléments supprimés, autres
projets, secrets ni cotation des risques.

« Tous les projets » envoie l’état de chaque projet en cours : étape, avancement, retards, risques et décisions en attente. Il dit aussi si
le budget est dépassé, sans montant. Il ajoute le titre, l’état et les dates des éléments utiles à la question.

Pour cet assistant, le réglage ajoute seulement des extraits de textes longs et les montants. Le contenu des documents ne part jamais.

Ce réglage ne change rien aux autres envois, qui ont chacun leur accord :

- « Réunion — résumé » et « Réunion — actions » envoient la transcription entière, ou le texte que vous leur donnez.
- La transcription par un service en ligne envoie l’enregistrement audio.
- « Administration » envoie vos méthodes publiées et votre question.

L’aperçu montre aussi les « Classes de données autorisées ». Vos textes longs, personnes et montants ne figurent pas dans cette liste.
Ils sont annoncés plus bas, sous « Données ajoutées par le réglage de l’Espace de travail » et « Données retirées avant l’envoi ».

## Noms et montants remplacés avant l’envoi

Vers une IA hors de ce poste, Project OS remplace les noms, les coordonnées et les montants qu’il reconnaît par des étiquettes. La réponse est
remise en clair sur ce poste, avec les vrais noms.

| Étiquette | Ce qu’elle remplace |
|---|---|
| « Personne 1 » | Un nom connu de ce poste, un nom écrit après « M. » ou « Mme », ou un pseudonyme tiré d’un nom connu, comme « @mdurand » |
| « Courriel 1 », « Téléphone 1 », « Adresse 1 », « IBAN 1 » | Les coordonnées |
| « Montant A » | Un nombre écrit avec sa devise, ou un montant du budget |
| « Identifiant 1 » | Un numéro de sécurité sociale, une plaque d’immatriculation, un poste téléphonique, une date de naissance ou un numéro de titre d’identité annoncés |
| « Santé 1 » | Une mention de santé courante, comme « arrêt maladie » |
| « Secret 1 » | Un mot de passe, une clé ou un code de Wi-Fi annoncés ; un code de porte ou d’alarme s’il porte un chiffre |

Les noms connus sont le vôtre et ceux de la **Liste des personnes**, avec leurs autres écritures. S’y ajoutent les noms du projet : champs
« personne » et auteurs des éléments. Le titre d’une partie prenante ou d’un membre compte aussi, comme les champs longs « Participants »
ou « Contacts » : écrivez-y prénom et nom, car un prénom seul n’est pas reconnu. Un fournisseur est remplacé par son nom entier
seulement, s’il est écrit comme celui d’une personne. Les participants et les intervenants des réunions sont remplacés par leur nom entier seulement.

### Relire ce qui part

1. Lisez le « Texte exact qui part vers l’IA en ligne » : c’est mot pour mot ce qui partira. L’aperçu dit aussi combien de noms et de
   montants sont remplacés.
2. Regardez les mots surlignés. Ce sont des mots à majuscule restés en clair, parfois un simple début de phrase.
3. Si un nom figure encore, n’envoyez pas. Inscrivez la personne dans la **Liste des personnes**, ou reformulez.

![Texte exact avant l’envoi : noms remplacés, mots à vérifier surlignés](images/img-ia-envoi.webp)

Pour « Administration » et « Réunion — actions », lisez **Contenu exact de la requête**. Pour un résumé, lisez
**Texte exact qui part vers l’IA en ligne**.

**À savoir :**

- Ce que ce poste ne reconnaît pas part tel quel. Le remplacement réduit ce qui part, sans garantir qu’aucun nom ne parte.
- Un nom est reconnu en entier, ou par un seul de ses mots si ce mot a quatre lettres ou plus.
- Le nom entier d’une personne garde la même étiquette, avec toutes ses écritures de la **Liste des personnes**. Un mot seul a la sienne.
- Dans votre question, un prénom ou un nom seul désigne la personne connue qui le porte, si elle est seule à le porter. Écrivez-le avec sa
  majuscule. Dans tous les autres cas, l’aperçu et la réponse le disent : écrivez le nom entier.
- Un mot courant qui est aussi un nom connu peut être remplacé, comme « Petit ». Il revient tel qu’il était écrit.
- Les références, comme « A-12 », et les dates ordinaires partent telles quelles.
- Le lien entre étiquettes et vrais noms reste en mémoire le temps de la demande. Il n’est ni envoyé, ni enregistré.
- Si une réponse contient une étiquette inconnue, l’écran le signale. Elle n’est jamais écrite dans un champ ni dans une action proposée.
- Pour « Administration » et pour une formule, seule votre phrase est concernée. Les noms de vos champs et de vos types partent tels quels.
- La règle vaut aussi pour les comptes rendus et les transcriptions. Une proposition d’action cite toujours votre texte d’origine.

### Les cas où rien n’est remplacé

- **IA de ce poste** (Ollama, LM Studio) : rien n’est remplacé, car les données ne quittent pas le poste. Une IA installée sur un autre poste
  du réseau compte comme un service en ligne.
- **Transcription en ligne.** L’écran le dit avant l’accord : « La voix part telle quelle : les noms prononcés ne peuvent pas être masqués.
  Préférez le moteur de ce poste. »

## Remplir un champ avec l’assistant

L’assistant propose la valeur d’un champ et l’écrit dans la fiche, après votre confirmation. La connexion doit être accordée à « Projet ».

1. Ouvrez la fiche d’un élément. Juste au-dessus de **Historique**, allez à **Champs remplis par l’assistant**.
2. Ouvrez **Remplir un champ avec l’assistant**.
3. Choisissez le **Champ à remplir** et la **Connexion de l’assistant**. Ajoutez au besoin une **Consigne (facultative)**.
4. Cliquez sur **Voir ce qui serait envoyé**, puis relisez.
5. Cliquez sur **Remplir « … »**. Le champ est écrit tout de suite, comme si vous l’aviez saisi.

Le champ porte la marque **Rempli par l’assistant**, avec la connexion et la date. **Annuler** rend la valeur précédente. Le remplissage et son
annulation figurent dans l’historique de l’élément. La rubrique **Assistant IA** du projet liste tous les champs remplis.

Tous les champs peuvent être choisis, sauf un champ calculé, « Fichier ou image » et « Plusieurs éléments ». La réponse doit convenir au champ :

| Champ | Réponse acceptée |
|---|---|
| Texte | Le texte de la réponse |
| Nombre | Un seul nombre, avec ou sans unité, comme « 12 500 euros » ou « 12 k€ » |
| Date | Une date au format AAAA-MM-JJ |
| Oui ou non | « Oui » ou « Non » |
| Liste | Exactement une option de la liste |
| Liste à plusieurs choix | Des options de la liste, une par ligne |
| Lien | Une adresse web |
| Personne | Le nom complet d’une personne de la **Liste des personnes**, ou le vôtre |
| Plusieurs personnes | Les mêmes noms complets, un par ligne |
| Autre élément | Une seule référence de la liste envoyée, comme « A-12 » |

Sinon, rien n’est écrit et l’écran dit pourquoi.

**À savoir :**

- La demande contient le champ, ses options et sa valeur, votre consigne, puis la référence, le type, le titre et l’état de l’élément.
- Quittez d’abord le champ que vous êtes en train de saisir. Le remplissage et **Annuler** attendent que la fiche soit enregistrée.
- Si le champ a été modifié ensuite, **Annuler** n’est plus proposé : rien n’est écrasé.
- Si l’élément vient d’un import, d’un outil relié ou d’une proposition, l’aperçu le dit. Relisez alors la valeur écrite avec soin.

### Un champ qui désigne un autre élément

La demande joint la liste des éléments possibles du projet : leur référence et leur titre, rien d’autre.

- Au plus **200 éléments** partent, les plus récemment modifiés d’abord. L’aperçu dit combien ne partent pas : choisissez ceux-là à la main.
- L’aperçu le rappelle : « Les titres de N éléments partent ; seuls les noms, montants et coordonnées connus de ce poste sont masqués :
  relisez la liste. »
- Un type d’élément **dont le titre est un nom de personne**, comme un contact, peut faire partir jusqu’à 200 noms. N’envoyez pas si ces noms
  ne doivent pas sortir.
- Si la liste a changé après l’aperçu (élément ajouté, renommé, modifié ou supprimé), rien ne part. Refaites l’aperçu.
- S’il n’existe aucun élément possible, rien n’est envoyé et l’écran le dit.

## Faire proposer une formule

Dans un brouillon de méthode, l’assistant écrit la formule d’un champ calculé à partir de votre phrase. La connexion doit être accordée à
« Administration ».

1. Dans **Méthodes**, ouvrez un brouillon, puis **Réglages avancés** et la partie **Types d’éléments**.
2. Ouvrez **Formule proposée par l’assistant**.
3. Choisissez le **Type d’objet**, c’est-à-dire le type d’élément. Choisissez ensuite le **Champ à calculer** et la **Connexion de l’assistant**.
4. Dans **Ce que le champ doit calculer**, écrivez votre phrase.
   Exemple : « le reste à commander : prévu moins commandé ».
5. Cliquez sur **Voir ce qui serait envoyé**, relisez, puis cliquez sur **Demander la formule à …**.
6. Vérifiez le **Résultat calculé sur ce poste**, puis cliquez sur **Appliquer au brouillon**.

**À savoir :**

- Seuls les champs qui peuvent être calculés sont proposés : nombre, texte, date, oui ou non, liste à un seul choix.
- Seuls partent votre phrase, le nom du type et la liste de ses champs : nom interne, nom affiché et genre. Aucune valeur ne part.
- Le résultat est montré sur cinq éléments au plus d’un projet de cette méthode. Sans projet, l’écran dit qu’il n’a pas d’exemple.
- Une formule que la méthode refuse ne peut pas être appliquée. L’écran dit pourquoi.
- Rien n’est enregistré ni publié sans vous. Un champ devenu calculé n’est plus obligatoire et perd sa valeur par défaut.
- Chaque demande laisse une ligne dans le tableau **Envois** : date, connexion, destination, taille et résultat. Votre phrase n’y est pas.

## Avant de choisir une IA : conservation et limites

**IA de ce poste d’abord.** Si plusieurs connexions sont activées, celle de ce poste est proposée en premier. Vous pouvez en choisir une autre.

**Conservation par le service.** Pour une IA en ligne, l’aperçu dit ce qui est demandé au service :

- **OpenAI**, par clé ou par compte ChatGPT : la demande porte le paramètre « store: false », dont l’effet est non vérifié.
  Il ne change pas la conservation ordinaire du service et n’est pas une garantie.
- **Anthropic** : la conservation se règle avec le fournisseur, pour toute l’organisation. Aucun réglage ne part avec la demande.
- **xAI** : n’envoyez pas de données personnelles sans l’option « zéro conservation » de ce service. La page **Services d’IA** le rappelle.
- **Les autres services** : aucune demande de ce genre ne part, et l’aperçu le dit.

Un service en ligne peut donc garder vos textes : lisez ses conditions avant de le choisir.

**Limites.**

- La connexion, sa clé et l’accord valent pour ce poste seulement. Sur un autre poste, réglez-les de nouveau.
- L’accord d’un assistant n’autorise pas les autres. La transcription audio a aussi son propre accord.
- La qualité d’une réponse dépend du modèle choisi. Une source « vérifiée » montre d’où vient l’information, pas qu’elle est exacte.
- Sans assistant, tout le reste de l’application fonctionne.

## Relier un agenda dans les deux sens

Gardez les mêmes dates dans un projet et dans votre agenda. Vous lancez la comparaison, Project OS montre chaque changement, puis attend
votre accord. Rien ne part tout seul.

### Relier l’agenda

1. Dans **Connecteurs**, cliquez sur **Nouvelle connexion**, puis sur **Un agenda, dans les deux sens**.
2. Choisissez le **Projet** et le **Service d’agenda**, puis remplissez les champs. Le tableau ci-dessous dit ce qu’il faut.
3. Cliquez sur **Chercher les agendas**, puis choisissez le vôtre.
4. Décochez ce que vous ne voulez pas échanger : **Réunions**, **Échéances des actions** ou **Jalons**.
5. Laissez cochée **Proposer les nouveaux événements de l’agenda** si vous voulez en tirer des réunions.
6. Cliquez sur **Relier cet agenda**. La première comparaison s’ouvre.

| Service d’agenda | Ce qu’il faut |
|---|---|
| **Un serveur CalDAV (Nextcloud et autres)** | L’adresse, l’identifiant et un mot de passe d’application, ou un jeton |
| **Outlook (compte Microsoft 365)** | Un compte Microsoft 365 connecté, créé avec l’usage **Agenda dans les deux sens** |
| **Google Agenda (compte Google)** | Un compte Google connecté, créé avec **Lire mon agenda et y écrire** |

**Où créer ce mot de passe ?**, sous le champ, dit où trouver le mot de passe d’application dans Nextcloud. Il ne sert qu’à Project OS, et
vous pouvez le révoquer sans changer votre mot de passe habituel.

Votre service informatique connaît l’adresse du serveur. Pour Outlook, il doit d’abord donner son accord
([ce qu’il doit fournir](../exploitation/microsoft-365-dsi.md)). Le compte Google est expliqué dans la section suivante.

Sans autre choix, Project OS lit de 7 jours avant à 90 jours après aujourd’hui. Vous pouvez aller jusqu’à 366 jours en tout.

Quand un projet a déjà une connexion, sa rubrique **Connecteurs** montre ses agendas reliés et propose **Relier un agenda**.

### Comparer, puis appliquer

1. Cliquez sur **Comparer**, à côté de l’agenda. La ligne du haut dit ce qui est prêt et ce qui attend votre choix.
2. Lisez chaque ligne et réglez la colonne **Votre choix**.
3. Si une valeur a changé des deux côtés, choisissez la bonne dans la colonne **Ce qui change**.
4. Cochez « J’ai lu ces changements et je les accepte. », puis cliquez sur **Appliquer**.

![Comparaison avec l’agenda : conflit tranché, un changement, un nouvel événement](images/img-agenda.webp)

| Ce qui s’est passé | Ce que Project OS propose |
|---|---|
| Changé dans le projet seulement | Mettre à jour l’agenda |
| Changé dans l’agenda seulement | Mettre à jour le projet : titre, date, heures, lieu |
| La même valeur changée des deux côtés | **Garder Project OS**, **Prendre l’agenda** ou **Ne rien changer** |
| Nouvel élément daté et pas terminé dans le projet | L’envoyer dans l’agenda |
| Nouvel événement dans l’agenda | Créer la réunion, si vous cochez la case. **Tout cocher** les prend tous |
| Même réunion des deux côtés : titre, date et heures | Les relier, sans créer de doublon |
| Événement supprimé de l’agenda, ou déplacé dans un autre | L’envoyer de nouveau ou ne plus le suivre. L’élément du projet reste |
| Élément supprimé, annulé ou sans date dans le projet | Retirer l’événement de l’agenda ou ne plus le suivre |

Le résultat s’affiche ensuite. Si une ligne échoue, les autres sont quand même faites. Si l’agenda n’a pas répondu, cliquez sur
**Comparer** : Project OS retrouve l’événement, sans doublon.

Dans **Autres actions**, **Réglages** change ce qui est échangé et **Historique** montre les mises à jour passées. **Détacher…** arrête
l’échange, sans rien supprimer des deux côtés.

**À savoir :**

- **Événement privé.** Il apparaît comme « Occupé ». Project OS ne garde ni son titre ni son lieu, et ne le modifie jamais.
- **Événement illisible.** Par exemple, son fuseau horaire est inconnu. L’écran le nomme et le laisse tel quel. Les autres sont comparés.
- **Série.** Elle est lue, jamais modifiée. Vous pouvez créer une réunion pour une seule de ses dates.
- **Ne plus suivre.** L’élément passe dans le groupe **Non suivis**. **Suivre à nouveau** le remet dans l’échange.
- **Invités.** Votre agenda peut les prévenir d’un changement. Un événement créé hors de Project OS n’est donc modifié que si vous le
  demandez.
- **Outlook.** Une réunion organisée par quelqu’un d’autre ne peut pas être modifiée depuis Project OS.
- **Échéance ou jalon.** Il n’a qu’un jour. Une heure ajoutée dans l’agenda y reste, sans changer le projet.
- **Titre d’un jalon.** Il vient de la méthode. Seule sa date se change depuis l’agenda.
- **Lieu.** Il est échangé si la fiche de réunion a un champ « Lieu ». Le lien d’accès n’est jamais envoyé.
- **Agenda en lecture seule.** Vous pouvez le relier : il est lu, et rien n’y est écrit.
- **Agenda déjà publié.** Un agenda où vous publiez déjà un projet ne peut pas être relié ainsi. Choisissez-en un autre.

La liaison ne sert qu’à vous, sur ce poste, et son mot de passe reste dans le coffre. Elle n’a pas encore été essayée avec un vrai
compte : commencez par un agenda d’essai.

## Google Agenda, Google Drive et dossiers Nextcloud

Reprenez des réunions de Google Agenda. Déposez ou reprenez des documents dans Google Drive ou Nextcloud. Ces connexions restent sur ce
poste et ne servent qu’à vous.

### Relier un compte Google

Demandez d’abord à l’administrateur Google de votre organisation un identifiant d’application et son code secret. Remettez-lui
[cette fiche](../exploitation/google-administrateur.md), qui dit ce qu’il doit régler.

1. Dans **Connecteurs**, cliquez sur **Nouvelle connexion**, puis sur **Un compte Google**.
2. Donnez un nom au compte, puis saisissez l’identifiant d’application et le code secret reçus.
3. Choisissez ce que Project OS pourra faire. Le dépliant **À demander à l’administrateur Google de votre organisation** suit vos choix.
4. Cliquez sur **Créer le compte**, puis sur **Se connecter**. Votre navigateur s’ouvre chez Google.
5. Gardez cochées toutes les cases que Google montre. S’il en manque une, Project OS le dit : connectez-vous de nouveau.

| Service | Choix | À quoi il sert |
|---|---|---|
| Google Agenda | **Lire mon agenda** | Proposer des réunions à un projet |
| Google Agenda | **Lire mon agenda et y écrire** | Aussi, relier l’agenda dans les deux sens |
| Google Drive | **Seulement les fichiers que Project OS y dépose** | Déposer dans « Mon Drive », puis reprendre ces fichiers |
| Google Drive | **Tout mon Drive et mes Drive partagés** | Aussi, ouvrir vos dossiers. Votre administrateur doit souvent l’accepter |

Votre mot de passe Google n’est jamais saisi dans Project OS. Si le navigateur ne s’ouvre pas, copiez-y l’adresse affichée à l’écran.
Pour changer ces choix plus tard, créez un autre compte.

### Proposer des réunions de Google Agenda

1. Sur le compte Google, cliquez sur **Voir mes agendas** et choisissez un agenda.
2. Choisissez le projet et la période, 366 jours au plus.
3. Cliquez sur **Choisir le fichier du relevé…** et dites où garder la liste lue, hors de l’Espace de travail.
4. Cliquez sur **Lire mon agenda**, puis cochez les réunions à garder.
5. Donnez votre accord, puis cliquez sur **Ajouter au projet**. Rien n’entre dans le projet avant.

Les événements privés sont écartés, sauf si vous cochez **Lire aussi mes événements privés, personnels ou confidentiels**.

### Relier un dossier Nextcloud ou WebDAV

1. Dans Nextcloud, copiez l’adresse du dossier : **Fichiers**, puis **Paramètres**. Elle commence par `https`.
2. Toujours dans Nextcloud, créez un mot de passe d’application, page **Sécurité**.
3. Dans Project OS, cliquez sur **Nouvelle connexion**, puis sur **Un dossier Nextcloud ou WebDAV**.
4. Saisissez un nom, l’adresse, votre identifiant et ce mot de passe d’application.
5. Cliquez sur **Relier le dossier**, puis sur **Tester**.

Le mot de passe reste dans le coffre de ce poste.

### Déposer un document

1. Sur le compte ou le dossier relié, cliquez sur **Voir mes documents** et ouvrez le dossier voulu.
2. Choisissez le projet et le document. Sa dernière version sera déposée, sous le nom que vous voulez.
3. Cliquez sur **Voir ce qui sera déposé** et relisez.
4. Cochez votre accord, puis cliquez sur **Déposer**.

Un fichier du même nom n’est jamais remplacé. L’historique du projet garde le nom du fichier et du dossier.

### Reprendre un fichier

1. Dans **Voir mes documents**, cliquez sur **Reprendre sur ce poste…** à côté du fichier.
2. Choisissez où l’enregistrer, hors de l’Espace de travail.
3. Pour l’ajouter à un projet, ouvrez la rubrique **Documents** de ce projet, puis cliquez sur **Ajouter** et **Ajouter un document…**.

Pour un document Google, le bouton dit le format : « Reprendre en Word… », par exemple. Excel, PowerPoint et PDF existent aussi.

Windows traite le fichier comme venu d’Internet, et Word l’ouvre en mode protégé.

### Se déconnecter

Ces choix sont dans le menu « … » du compte. **Déconnecter** efface l’accès Google de ce poste et demande à Google de l’annuler. **Retirer le compte…** l’enlève aussi de
la liste, et dit d’abord quels agendas s’en servent.

Pour Nextcloud ou WebDAV, **Retirer le dossier** efface le mot de passe de ce poste. Dans tous les cas, vos fichiers restent en place.

**À savoir :**

- Un fichier fait 50 Mo au plus. Google limite à 10 Mo la reprise d’un de ses documents.
- La liste « Partagés avec moi » de Drive n’est pas montrée.
- Avec **Seulement les fichiers que Project OS y dépose**, vos propres fichiers et dossiers Drive ne sont pas visibles dans Project OS.
  Il ne peut donc pas dire si l’un d’eux porte déjà le même nom.
- Si votre organisation garde l’application Google en mode « Test », la connexion est à refaire tous les 7 jours.
- Ces liaisons n’ont pas encore été essayées avec un vrai compte. Commencez par un document d’essai.

## Envoyer un message dans un canal de discussion

Prévenez une équipe dans Microsoft Teams, Slack, Mattermost, Rocket.Chat, Google Chat, Discord, ou dans un autre outil. Project OS écrit
dans le canal, mais ne le lit jamais.

### Relier le canal

1. Dans **Connecteurs**, cliquez sur **Nouvelle connexion**, puis sur **Un canal de discussion**.
2. Choisissez le **Projet** et l’**Outil**, puis donnez un **Nom du canal**.
3. Dans votre outil, créez l’adresse d’un **webhook entrant** : c’est l’adresse où Project OS écrira. L’écran dit où la créer.
4. Collez-la dans **Adresse du webhook**, puis cliquez sur **Relier le canal**.

Votre service informatique doit parfois autoriser cette adresse. Dans Teams, créez-la avec « Flux de travail » : les adresses des anciens
connecteurs Office 365 sont refusées.

Pour un outil absent de la liste, choisissez **Autre outil (webhook)**. Il doit savoir recevoir un message en JSON à une adresse web.

**L’adresse est un mot de passe** : qui la connaît peut écrire dans le canal. Elle reste dans le coffre de ce poste et n’est plus montrée.
Si elle a circulé, supprimez le webhook dans l’outil, puis utilisez **Remplacer l’adresse**.

### Envoyer un message

1. Dans le projet, cliquez sur **Envoyer dans un canal…**. Ce bouton paraît quand le projet a un canal prêt sur ce poste.
2. Choisissez le canal et le contenu, s’il y en a plusieurs.
3. Cliquez sur **Voir le message** et relisez. Toutes les personnes du canal pourront le lire.
4. Cochez votre accord, puis cliquez sur **Envoyer**.

![Fenêtre « Envoyer dans un canal » : message relu et accord coché](images/img-canal.webp)

| Où est le bouton | Ce qui part |
|---|---|
| Rubrique **Communications** | Le point d’avancement (bloqué, en retard, cinq prochains jalons) ou un texte libre |
| Une réunion dont le compte rendu est publié | Le résumé, les décisions et les actions. Jamais les présences ni les notes de séance |
| La fiche d’un élément, une fois enregistrée | Son statut, son échéance et son responsable |

Dans une réunion, cherchez-le sous **Enregistrement, transcription, sondages et envois**.

**À savoir :**

- **Message trop long.** Il est raccourci, et l’aperçu le dit. Votre texte libre n’est jamais coupé : raccourcissez-le vous-même.
- **Mentions.** Un titre qui contient « @channel » ou « @everyone » ne prévient personne.
- **Issue inconnue.** La liaison a coupé pendant l’envoi. Regardez le canal avant de recommencer.
- **Trace.** Dans **Connecteurs**, **Derniers envois** garde la date, l’auteur et le résultat de chaque envoi, pas le texte.
- **Autre poste.** Le canal n’existe que sur ce poste. Chaque personne relie le sien.
- **Ne plus s’en servir.** **Retirer…** efface l’adresse de ce poste.

### Prévenir automatiquement

Un canal peut annoncer tout seul les changements de vos éléments. C’est coupé tant que vous ne l’activez pas.

1. Dans **Connecteurs**, sur la carte du canal, cliquez sur **Prévenir automatiquement…**.
2. Choisissez les changements à annoncer et les éléments à suivre.
3. Cliquez sur **Voir un exemple**, puis relisez la destination, les informations envoyées et l’exemple.
4. Cochez votre accord, puis cliquez sur **Activer les avis**.

Les changements sont réunis. Un message part 2 minutes après votre dernier geste, 10 minutes au plus après le premier.
**Envoyer maintenant** n’attend pas. **Arrêter les avis** coupe tout de suite et oublie ce qui attendait.

**À savoir :**

- **Vos gestes seulement.** Sont annoncés les changements que vous faites sur cet ordinateur, pas ceux d’un import ou d’une synchronisation.
- **Application ouverte.** Rien ne part quand Project OS est fermé. Ce qui attend part à la prochaine ouverture.
- **Geste annulé.** S’il est annulé avant l’envoi, il n’est pas annoncé.
- **Non annoncés.** Un titre modifié, et la case « Terminé » d’une carte sans statut.
- **Outil en panne.** Project OS réessaie, de moins en moins souvent. Si l’outil refuse l’adresse, les avis s’arrêtent et **Rappels** le dit.
- **Avis à vérifier.** Un outil en panne peut avoir publié un message sans le confirmer. Project OS n’insiste pas, pour ne pas le publier dix
  fois. **Rappels** compte les changements concernés, jusqu’à **J’ai vu**. Regardez le canal.
- **Accord à redonner.** Après une nouvelle adresse, ou dans un Espace de travail copié. Une sauvegarde restaurée peut aussi le demander.

Ces liaisons n’ont pas encore été essayées avec de vrais outils : commencez par un canal d’essai.

## Messagerie : compte Google ou Microsoft, pièces reçues, réponses des invités

Connectez une boîte sans donner son mot de passe, reprenez ses pièces jointes, puis invitez à une réunion. La section « Messagerie »
explique le reste.

### Se connecter par un compte

1. Dans **Nouvelle connexion**, choisissez **Un compte de messagerie**, puis le projet. Donnez un **Nom du compte**.
2. Dans **Se connecter avec**, choisissez **Un compte Microsoft** ou **Un compte Google**.
3. Saisissez l’**Identifiant d’application** et, pour Microsoft, l’**Annuaire Microsoft**. Votre service informatique donne ces valeurs.
4. Saisissez l’**Adresse de la boîte**. Pour une boîte partagée, mettez l’adresse de cette boîte.
5. Pour envoyer des messages, cochez **Envoi de messages (SMTP), chaque envoi confirmé**.
6. Cliquez sur **Créer le compte**, puis sur **Se connecter avec Microsoft** ou **Se connecter avec Google**.

Vous n’avez aucun serveur à saisir. La page de connexion s’ouvre dans votre navigateur, et votre mot de passe n’est jamais saisi dans
Project OS. La connexion reste dans le coffre de ce poste, et **Se déconnecter** l’efface.

Si Google a donné un secret d’application, saisissez-le juste avant de vous connecter.

Ce que votre service informatique doit prévoir :

- **Microsoft** : une application avec retour sur `http://localhost`, et les droits `IMAP.AccessAsUser.All` et `SMTP.Send` d’Exchange
  Online. La lecture IMAP et l’envoi SMTP identifié doivent être permis pour la boîte.
- **Google** : une application « de bureau » avec le droit `https://mail.google.com/`. Google peut demander de la faire vérifier.

### Choisir le dossier lu

Cliquez sur **Changer de dossier…**, choisissez un dossier de la boîte, puis cliquez sur **Lire ce dossier**. Rien n’y est modifié.

### Reprendre une pièce jointe

1. Cliquez sur **Lire les derniers messages**, puis sur **Pièces jointes** à côté d’un message.
2. Cliquez sur **Ajouter aux documents…**.
3. Vérifiez le titre et le type du document, puis cliquez sur **Ajouter le document**.

Le fichier devient un document du projet, marqué comme venu d’Internet. Le message reste dans la boîte. N’ajoutez que le fichier d’un
expéditeur que vous connaissez. Un programme est refusé, comme un fichier de plus de 15 Mo.

### Inviter à une réunion

Tout compte de messagerie du projet qui peut envoyer convient, même avec un mot de passe.

1. Tout en bas de la réunion, ouvrez **Enregistrement, transcription, sondages et envois**.
2. Dans **Inviter par la messagerie du projet**, saisissez les adresses ou cliquez sur **Ajouter les participants**.
3. Vérifiez l’objet et la date, puis saisissez le début et la fin. Ajoutez un lieu ou un lien de visioconférence, et un texte.
4. Cliquez sur **Voir l’invitation exacte**, cochez votre accord, puis cliquez sur **Envoyer**.

Les invités acceptent ou refusent depuis leur agenda. Un nouvel envoi par le même compte met à jour l’événement déjà reçu.

### Lire les réponses

Au même endroit, cliquez sur **Lire les réponses**. L’écran dit qui a accepté, refusé ou répondu « peut-être ».

Project OS cherche dans le dossier lu, parmi les messages récents. Les réponses arrivent à l’adresse d’expéditeur : lisez la même boîte.
Elles ne sont pas enregistrées dans le projet. Un compte qui sert seulement à envoyer n’a pas ce bouton.

### Annuler une invitation

Annuler la réunion dans Project OS ne prévient pas les invités. Faites-le ici.

1. Toujours au même endroit, cliquez sur **Annuler l’invitation…**.
2. Dans **Personnes à prévenir**, choisissez tous les invités ou une seule personne.
3. Cliquez sur **Voir l’annulation exacte** et relisez.
4. Cochez votre accord, puis cliquez sur **Envoyer**.

La réunion est retirée de leur agenda. Elle reste dans Project OS.

Si vous renvoyez une invitation sans une personne déjà invitée, elle garde la réunion dans son agenda. L’écran le dit : cliquez sur
**Les prévenir…**.

**À savoir :**

- Une invitation envoyée par Outlook s’annule dans Outlook.
- Une heure de fin plus tôt que le début est comprise comme celle du lendemain. L’écran l’écrit sous le champ.
- Ces connexions n’ont pas encore été essayées avec un vrai compte. Commencez par une boîte d’essai.

## Renvoyer vos changements vers l’outil

Un projet lit ses tickets dans un autre outil ? Vous pouvez y renvoyer ce que vous changez dans Project OS. Sans ce réglage, rien ne part.

### Activer le renvoi

1. Appliquez d’abord une première lecture de l’outil.
2. Dans **Connecteurs**, cliquez sur **Synchroniser** à côté de la connexion.
3. Cliquez sur **Activer le renvoi vers …**, suivi du nom de l’outil.
4. Décochez les champs que vous ne voulez pas renvoyer.
5. Vérifiez chaque statut proposé, ou choisissez **Ne pas renvoyer**.
6. Pour pouvoir créer dans l’outil, remplissez aussi **Pour créer dans …**, si cette partie s’affiche.
7. Cliquez de nouveau sur **Activer le renvoi vers …**. L’aperçu s’ouvre aussitôt, et rien n’est encore envoyé.

Seuls les champs repris par la connexion se renvoient. Pour renvoyer le statut, cochez-le d’abord dans la connexion, avec **Modifier**.

### Envoyer vos changements

1. Dans **Synchroniser**, cliquez sur **Renvoyer vers …**. Project OS relit l’outil et montre l’ancienne et la nouvelle valeur.
2. Si une valeur a changé des deux côtés, choisissez **Envoyer ma valeur** ou « Garder celle de … ».
3. Cliquez sur le bouton d’envoi, par exemple « Envoyer 2 éléments vers Jira ». Rien ne part avant ce clic.

Le résultat est donné ligne par ligne.

**Renvoyez avant de lire.** Appliquer une lecture remplace vos valeurs par celles de l’outil.

### Créer dans l’outil

Sous l’aperçu, un dépliant liste les éléments absents de l’outil. Cliquez sur **Ajouter à l’envoi** pour ceux que vous voulez y créer,
puis envoyez.

Si l’outil a déjà un enregistrement de même titre, choisissez de le relier ou de **Créer quand même**.

### Champs et droits, outil par outil

| Outil | Champs renvoyés | Droits à demander |
|---|---|---|
| Jira Cloud | titre, statut, échéance, étiquettes | voir le projet, modifier les tickets et leur statut, en créer |
| GitLab | titre, ouvert ou fermé, début, échéance, étiquettes | jeton avec la portée `api` |
| OpenProject | titre, statut, début, échéance | modifier les lots et leur statut, en ajouter |
| Redmine | titre, statut, début, échéance | modifier les demandes, en ajouter |
| GitHub | titre, ouvert ou fermé, étiquettes, responsable (identifiant GitHub) | « Issues » en écriture, ou un jeton classique `repo` |
| Trello (cartes) | titre, description, liste, début, échéance | jeton `read` et `write` |
| Azure DevOps Server | titre, statut, étiquettes | éléments de travail, lecture et écriture |

GLPI, Jira Data Center, Azure DevOps en ligne, Asana et Todoist se lisent seulement.

**À savoir :**

- **Droits.** Un jeton plus large se demande souvent au service informatique ou à l’administrateur de l’outil.
- **Statuts.** Un statut sans correspondance ne part jamais. Jira et Redmine n’acceptent que les changements permis pour ce ticket.
- **Responsable.** Il n’est renvoyé que vers GitHub. Il ne part pas si le ticket a plusieurs responsables.
- **Issue inconnue.** La liaison a coupé pendant l’envoi. Cliquez sur **Préparer de nouveau** : Project OS relit l’outil et dit si
  l’envoi est arrivé. Si c’était une création, la lecture suivante propose de relier l’élément de même titre trouvé dans l’outil, au lieu
  d’en créer un second. Si une valeur diffère, vous choisissez.
- **Même élément.** Évitez de le changer dans l’outil pendant que vous envoyez.
- **Quantité.** Un aperçu prend 100 éléments au plus et sert pendant 10 minutes. Le reste vient à l’aperçu suivant.
- **Réglages.** **Régler le renvoi…** change les champs et les statuts. C’est aussi là que se trouve **Désactiver le renvoi**.
- **Connexion modifiée.** Vérifiez alors les réglages du renvoi et enregistrez-les : rien ne part avant.
- **Trace.** **Envois déjà faits** garde les résultats sur ce poste, sans les valeurs envoyées.

Ces renvois n’ont pas encore été essayés avec un vrai compte : commencez par un projet d’essai de votre outil.

## Réseau d’une organisation : certificats et proxy

**Certificats.** Un serveur interne prouve qui il est par un certificat, souvent signé par votre organisation. Sous Windows, Project OS
reconnaît les certificats que le service informatique a installés dans Windows, comme Edge ou Chrome. Il les lit à son démarrage : après une
installation, quittez Project OS, puis relancez-le.

**« Certificat du serveur non reconnu ».** Rien n’a été envoyé. Donnez le message complet au service informatique. Project OS ne propose pas
de passer outre. Le certificat peut :

- ne pas être installé dans Windows ;
- être périmé ;
- porter le nom d’un autre serveur ;
- ne pas être fait pour cet usage.

**Proxy.** Certaines organisations font passer Internet par un serveur intermédiaire, le proxy. Project OS suit le proxy réglé dans Windows,
comme Edge ou Chrome. Il n’y a rien à régler. Cela vaut pour les connecteurs, les services d’IA en ligne et le téléchargement du modèle de
transcription. Les serveurs que Windows laisse sans proxy sont joints directement.

**Messagerie.** Elle passe par le proxy s’il l’accepte, et sinon directement.

**Quand le proxy ne laisse pas passer**, rien n’a été envoyé et le message en donne la raison :

- « demande une identification » ou « a refusé votre identification » : voyez ci-dessous ;
- « refuse cette adresse » : demandez au service informatique d’autoriser l’adresse ;
- « n’a pas pu joindre ce serveur » : vérifiez d’abord l’adresse saisie ;
- « ne répond pas » : vous êtes peut-être hors du réseau de l’organisation, par exemple sans le VPN.

**Quand le proxy demande une identification.** Un bandeau apparaît en haut de l’écran, une seule fois par proxy. Choisissez
« S’identifier… », puis :

- « Utiliser mon compte Windows », le plus simple. Project OS ne voit pas votre mot de passe, et Windows répond
  ensuite tout seul ;
- ou l’identifiant et le mot de passe donnés par votre organisation. Ils sont essayés une fois, puis gardés dans le coffre de votre poste.

Ne répondez que si vous reconnaissez le réseau. Certains proxys ne savent recevoir le mot de passe que lisible sur le réseau : une case vous
demande alors votre accord.

**Mot de passe changé ?** Le proxy le refuse, et Project OS ne le renvoie pas, pour ne pas bloquer votre compte. Donnez le nouveau dans
Paramètres, « Protection et mots de passe », carte « Proxy de votre réseau ». Cette carte permet aussi d’essayer de nouveau ou d’oublier votre choix.

Les extensions et le serveur d’équipe ne passent pas par le proxy.
