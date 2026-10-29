# 16. Partage de projet par le dossier partagé

Cas d’usage : UC-42 (en partie), UC-03 (en partie), UC-37. [Retour au sommaire](README.md)

**État (source : `STATUS.md`, commit `dfb816a9`)** : livré par le chantier F2-DEPOT-DOSSIER, **intégré sous Linux, postes
simulés** — deux applications dans un même processus et deux applications Electron réelles sur la même machine, avec un
dossier local. **Jamais essayé** : Windows, un vrai dossier réseau, deux ordinateurs réels, une personne devant l’écran. Le
tableau d’état du dépôt n’est pas encore mis à jour pour cette tranche : rien n’est annoncé ici comme terminé. UC-42 et
UC-03 ne sont couverts qu’**en partie** : un projet à la fois, à la main.

## À quoi ça sert

Vous voulez passer un projet à une autre personne, ou le reprendre sur un autre poste, sans serveur ni compte. Vous
**enregistrez** le projet dans le **dossier partagé** (un dossier que vous et l’autre personne voyez, par exemple sur un lecteur
réseau) ; l’autre personne l’**ouvre** depuis son poste. Le dossier partagé est celui des documents : le réglage existe déjà
(rubrique **Dossier des documents**), il n’y en a pas un second à régler.

Ce n’est **pas** une synchronisation : rien ne se met à jour tout seul, aucun projet déjà présent n’est remplacé, deux personnes
ne travaillent pas en même temps sur le même projet. C’est un passage de main, à la main.

## Où le trouver

La rubrique **Partage de projets** se trouve sous **Plus**, juste après **Dossier des documents** (menu « Personne seule »).
Elle a trois blocs, de haut en bas : **Dossier partagé**, les deux gestes (**Enregistrer un projet dans le dossier partagé**
et **Ouvrir un projet du dossier partagé**), puis **Mon nom**. Si vous ne partagez rien, vous ne voyez aucun mot nouveau
ailleurs : ni dans l’écran d’un projet, ni sur l’accueil, ni dans le menu principal.

Dans un **espace d’équipe**, la rubrique reste visible mais n’offre pas les deux gestes : « Dans un espace d’équipe, les projets
se partagent par les droits et le point de synchronisation. » et « Dans un espace d’équipe, votre nom est celui de votre
compte. »

## Dossier partagé

Le bloc dit « Aucun dossier partagé n’est choisi sur ce poste. », ou le dossier choisi et son état (**joignable** ou
**injoignable**). Le bouton **Choisir le dossier partagé** (ou **Changer le dossier partagé**) mène à la rubrique **Dossier des
documents**, qui reste le seul endroit où le dossier se règle. Les fichiers de projet sont rangés dans un sous-dossier réservé,
`projets-partages`, créé au premier enregistrement.

- **Les fichiers de projet ne suivent pas un changement de dossier** : si vous changez de dossier partagé, ils restent dans
  l’ancien. Ils ne sont pas non plus dans la sauvegarde de l’espace : le dossier est sauvegardé par l’organisation, comme les
  documents.
- Un second poste peut choisir un dossier **déjà rempli** par un autre poste (dossiers des documents, modèles,
  `projets-partages`). Un dossier qui contient autre chose reste refusé.

## Enregistrer un projet

Choisissez le projet dans la liste, lisez l’avertissement, puis **Enregistrer le projet**.

- **Le fichier est en clair** : « Ce fichier est en clair : toute personne qui a accès au dossier partagé peut lire tout le
  projet. » Les éléments supprimés et les anciens textes voyagent aussi dans le fichier. L’avertissement est affiché **avant** le
  clic ; le clic vaut accord.
- **Les documents ne voyagent pas** : ils restent dans le dossier partagé, où l’autre personne les retrouve. Un document qui
  n’est que sur ce poste est signalé, avec le conseil de le ranger dans le Dossier des documents partagé. Les **pièces jointes**
  des réunions et des cartes ne sont **jamais** dans le dossier partagé : elles restent sur ce poste, et l’écran le dit sans
  donner de conseil impossible.
- **Premier geste de partage : le nom** (voir plus bas). Si vous annulez la fenêtre, rien n’est écrit.
- **Jamais d’écrasement.** Le fichier a un nom lisible (date, nom du projet, huit signes du code de contrôle). Si le projet est
  déjà enregistré **tel quel**, rien n’est écrit et l’écran nomme le fichier existant : « Ce projet est déjà enregistré tel quel
  dans le fichier … : rien n’a été écrit. » Cette phrase n’est dite qu’après avoir relu le fichier entier. Après une modification
  du projet, un **nouveau fichier** s’ajoute ; **les anciens restent** : pour en retirer un, supprimez-le vous-même dans le
  dossier partagé.
- Le dossier réservé n’est créé qu’au dernier moment : un refus avant l’écriture n’en laisse aucun.
- **Droits du fichier** : le fichier est créé lisible par son propriétaire et son groupe (droits 0640) sur un système qui les
  applique ; **cela dépend du système, des droits du dossier et du groupe de l’autre personne**, et n’a pas d’effet sous
  Windows. Si l’autre personne n’a pas le droit de le lire, sa liste le dit (« Illisible avec vos droits »).
- Un temporaire d’écriture (nom en `.project-os-tmp`) laissé par une coupure franche n’est jamais supprimé par l’application :
  retirez-le à la main si vous êtes sûr qu’aucune écriture n’est en cours.
- **Conséquence au portefeuille** : l’enregistrement est inscrit à l’historique comme une action propre à ce poste, et il
  devient la **dernière activité** du projet dans le portefeuille.

## Ouvrir un projet

La liste montre les fichiers du dossier réservé, le plus récent d’abord : le projet, « enregistré par … le … », les décomptes, et
un mot quand il y a lieu — **Déjà sur ce poste**, **Enregistré avec une autre version de Project OS**, **Fichier incomplet**,
**Pas un fichier de projet**, **Trop gros**, **Illisible avec vos droits**. Le nom du projet, l’auteur et les décomptes viennent
de l’en-tête du fichier, qui n’est pas protégé par le code de contrôle : ce sont des indications, recoupées quand vous ouvrez
l’aperçu. **Actualiser** relit le dossier ; un dossier partagé peut mettre un moment à montrer un nouveau fichier.

**Voir ce que contient ce fichier** ouvre l’aperçu : nom, code, méthode, auteurs, décomptes, **documents retrouvés dans le
dossier partagé** ou **seulement sur un autre poste**, **pièces qui restent sur le poste d’origine**, ce qui n’est pas repris,
avertissements. **Créer le projet sur ce poste** crée le projet ; **Ouvrir le projet** y mène. L’application ne lance aucun
programme et n’ouvre aucun fichier avec un autre logiciel.

- **Un projet déjà présent n’est pas remplacé** : « La mise à jour d’un projet déjà présent n’existe pas encore. »
- **Versions différentes.** Un fichier n’est ouvert que si les deux postes ont les **mêmes versions de structure**. La liste dit
  avant d’ouvrir lequel est en retard : mettez Project OS à jour de ce côté, puis — si c’est le fichier qui est en retard —
  **enregistrez de nouveau** le projet (un nouveau fichier, l’ancien reste). C’est aussi le cas d’un fichier enregistré avant
  l’arrivée de la coche « Terminé » des cartes : il ne s’applique pas après, il se refait.
- Chaque refus est dit en phrase simple, avec « Rien n’a été modifié » seulement là où c’est vrai.
- La lecture est bornée : les en-têtes seuls, 200 fichiers au plus (les plus récents), un délai de 8 secondes ; un dossier qui
  ne répond pas est dit **injoignable**, jamais vide ; un dossier trop rempli est dit tel. Les liens, dossiers, tubes nommés,
  programmes et noms non portables sont ignorés et comptés.

## Mon nom

Les actions que vous faites sur un projet partagé portent votre nom dans l’historique. Ce nom est **proposé** par votre poste
(le nom de session du système), il se change librement avec **Modifier mon nom** (barre de gauche) **tant que vous n’avez rien
partagé**. Au **premier geste de partage** (enregistrer un projet, ou en créer un depuis un fichier), une fenêtre vous montre
votre nom : **Garder ce nom** le confirme — sans saisie. **À partir de là, vous ne pouvez le changer qu’une seule fois**, depuis
cette rubrique : **Changer mon nom (une seule fois)** vous avertit (« Ce sera la seule fois »). Ensuite : « Votre nom a déjà
été changé une fois : il ne peut plus l’être. Les actions déjà faites gardent leur nom dans l’historique. » **Mes noms** liste
les noms adoptés.

- Ce choix interprète la consigne « proposé à la première ouverture, modifiable une fois » : le verrou commence à la
  confirmation, pas à la première ouverture. **Proposé, à ratifier par le propriétaire.**
- Après le second changement, **il n’existe aucun moyen dans l’application** de le changer : une faute de frappe y reste.
  Après une réinstallation, l’identifiant du poste change et le verrou repart de zéro.
- Le verrou protège la **traçabilité**, pas la sécurité : le fichier de réglages de ce poste reste modifiable à la main.
  Les événements d’avant un changement gardent l’ancien nom.

## Limites connues

- **Aucune authenticité.** Toute personne qui peut écrire dans le dossier partagé peut y déposer un faux fichier bien formé.
  L’attribution des actions d’un projet ouvert (« qui a fait quoi ») est **déclarative et non authentifiée** : elle reprend ce que
  le fichier dit. L’aperçu avertit seulement quand des actions portent votre nom sous un autre profil, ou votre profil sous un
  autre nom.
- **Fichier en clair, un projet à la fois, pas de mise à jour, pas de fusion.** Le relais (« Donner / Reprendre / Rendre », dates,
  rappels, synthèse « pendant votre absence ») n’existe pas encore.
- **Gros fichiers** : la lecture se fait sans barre d’avancement ni annulation.
- **Les droits du dossier sont ceux du partage** ; la liste peut montrer un nouveau fichier avec retard sur un lecteur réseau ;
  chemins longs, noms réservés et antivirus de Windows n’ont pas été essayés.
- Deux enregistrements simultanés du même projet : un seul fichier est écrit, l’autre le constate (ou dit qu’un enregistrement
  est déjà en cours) ; deux postes qui enregistrent au même instant avec une date différente peuvent chacun écrire un fichier.
