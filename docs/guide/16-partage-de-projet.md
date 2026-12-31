# 16. Partager un projet par fichier

[Retour au sommaire](README.md)

## À quoi ça sert

Vous passez un projet à une autre personne par un fichier rangé dans un dossier commun. Elle le reprend sur son ordinateur, travaille
dessus, puis vous le rend.

**Fichier ou équipe ?** Choisissez le fichier pour confier un projet à une seule personne, qui le tient à votre place. Choisissez le
[mode équipe](17-equipe.md) quand plusieurs personnes travaillent sur le même projet en même temps.

Avec un fichier, rien ne se met à jour tout seul : chaque passage se fait à la main, un projet à la fois.

| Vous voulez | Le geste |
|---|---|
| Confier un projet et le récupérer | **Donner un projet…**, avec une date de fin : c’est un **prêt** |
| Céder un projet pour de bon | **Donner un projet…**, sans date : c’est un **don définitif** |
| Laisser une copie du projet dans le dossier commun | **Enregistrer un projet dans le dossier partagé** |
| Faire un fichier que vous transmettrez vous-même | **Exporter un projet dans un fichier** |
| Ouvrir avec un mot de passe un projet rangé dans son propre dossier | **Partager ce projet…** ([chapitre 8](08-documents-modeles.md)) |
| Remettre un projet à une personne qui n’a pas Project OS | L’archive du projet à lire ([chapitre 2](02-espace-sauvegarde.md)) |

## Où le trouver

Ouvrez la partie **Paramètres**, groupe **Avancé**, rubrique **Partage de projets**. La page montre, de haut en bas :

- le bouton **Donner un projet…** ;
- **Prêts en cours**, si vous avez prêté, donné ou reçu un projet ;
- **Ouvrir un projet du dossier partagé**, dès qu’un dossier est choisi ;
- **Personnes reconnues**, dès que vous échangez avec quelqu’un ;
- **Autres gestes**, à déplier : dossier partagé, enregistrer, exporter, **Mon nom**.

Tant qu’aucun dossier n’est choisi, **Ouvrir un projet du dossier partagé** se trouve sous **Autres gestes**.

## Préparer le dossier partagé

Les deux personnes choisissent le même dossier, par exemple sur un lecteur réseau.

1. Cliquez sur **Donner un projet…**, puis sur **Choisir le dossier partagé**. La rubrique **Dossier des documents** s’ouvre.
2. Cliquez sur **Choisir un dossier…**. Prenez un dossier vide, ou celui qu’un autre Project OS utilise déjà.
3. Revenez dans **Partage de projets**. Le dossier choisi et son état, **joignable** ou **injoignable**, sont sous **Autres gestes**.

**À savoir :**

- **Ce dossier devient celui des documents de tous vos projets**, sauf ceux qui ont leur propre dossier. Ils y sont copiés quand vous le choisissez.
- Toute personne qui a accès au dossier peut alors lire ces documents, et vos sauvegardes ne les contiennent pas. Lisez d’abord
  [ce que ce réglage change](08-documents-modeles.md#ranger-les-documents-dans-un-dossier-partagé-de-lentreprise).
- Les fichiers de projet vont dans son sous-dossier `projets-partages`.
- Si vous changez de dossier, les fichiers de projet déjà rangés restent dans l’ancien.
- Ces fichiers ne sont pas dans la sauvegarde de l’Espace de travail.
- Project OS n’efface pas les anciens fichiers. Supprimez vous-même ceux qui ne servent plus.

## Prêter ou donner un projet

1. Cliquez sur **Donner un projet…** et choisissez le **Projet à donner**.
2. Dans **À qui ?**, écrivez le nom de la personne exactement comme il apparaît dans son Project OS.
3. Dans **Jusqu’au**, mettez la date de fin du prêt. Sans date, le don est définitif.
4. Cliquez sur **Voir ce qui voyage** et lisez le résumé.
5. Cliquez sur **Donner le projet**. Le fichier est rangé dans le dossier partagé.
6. Prévenez la personne : Project OS ne lui envoie aucun message.

![Prêter un projet : la personne, la date de fin, le résumé](images/img-partage-fichier.webp)

Au premier partage, une fenêtre montre votre nom. **Garder ce nom** le confirme (voir « Mon nom »).

**Pourquoi le nom exact compte.** Si le nom manque ou diffère, la personne doit donner un motif pour reprendre le projet. Ce n’est alors plus un
prêt : elle n’a pas le bouton **Rendre le projet**.

### Ce qui voyage

| Dans le fichier | Pas dans le fichier |
|---|---|
| Les éléments du projet : actions, cartes, risques, décisions, réunions | Les documents et les pièces jointes |
| L’historique et les commentaires | Les sons, les transcriptions et les notes privées |
| Les éléments supprimés et les anciens textes | Les temps passés, les affectations et les restes à faire en heures |
| Avec un prêt seulement : les jours de travail | Le programme du projet, les messageries, les connexions et les liens vers d’autres projets |

**À savoir :**

- **Le fichier est en clair.** Toute personne qui a accès au dossier partagé peut lire tout le projet.
- La personne retrouve les documents s’ils sont rangés dans le dossier partagé. Le résumé compte ceux qui ne sont que sur votre ordinateur
  et nomme les cinq premiers.
- Un projet qui a son propre dossier y garde ses documents. Donnez aussi à la personne l’accès à ce dossier : elle les ouvrira avec l’Explorateur.
- La date de fin va d’aujourd’hui à trois ans.
- Un projet déjà prêté ou donné ne se donne pas une seconde fois : reprenez d’abord la main.
- Un projet partagé avec votre équipe ne se prête pas et ne se donne pas par un fichier. Ouvrez-le à la personne depuis **Équipe**
  ([chapitre 17](17-equipe.md)), ou arrêtez d’abord le partage.
- Un projet qu’on vous a prêté ne se prête pas à son tour : rendez-le d’abord. Un projet reçu pour de bon peut se donner.

### Suivre vos prêts

**Prêts en cours** montre une ligne par projet, avec la personne, la date de fin et le statut.

| Ce que vous lisez | Ce que cela veut dire |
|---|---|
| **Chez Nadia Leroy** | Vous lui avez prêté le projet |
| **Donné à Nadia Leroy** | Vous lui avez donné le projet pour de bon |
| **Prêté par Hugo Bernard**, **Donné par Hugo Bernard** | Vous tenez le projet qu’il vous a passé |
| **Repris** | Vous avez repris le projet en donnant un motif |
| **Rendu** | Vous avez rendu le projet qu’on vous avait prêté |
| **Rendu et repris** | Le projet que vous aviez prêté est revenu chez vous |
| **Main reprise** | Vous avez mis fin au prêt ou au don |
| **Fichier en attente** | Le dossier partagé ne répond pas. Le fichier partira tout seul ensuite, si Project OS est ouvert |
| **Fichier non écrit** | Le fichier n’existe pas. Cliquez sur **Reprendre la main**, puis donnez de nouveau le projet |

Le volet **Tableau de bord** du projet porte le même rappel, avec le bouton **Voir les prêts en cours**.

### L’échéance d’un prêt

L’échéance se compte en jours de travail. Un retard s’écrit par exemple « En retard de 3 jours de travail (jours de l’équipe) ».

- Vous pouvez compter les retards en jours du calendrier : voir [Compter un retard](13-jours-de-travail.md#compter-un-retard).
- Le retard commence le lendemain de la date de fin.
- L’écran dit « En retard » sans nombre tant qu’aucun jour de travail n’est passé depuis la date de fin.
- Si la date est un week-end ou un jour férié, l’écran ajoute « tombe un jour non travaillé » : la date n’est jamais déplacée.
- Une date dépassée ne termine pas le prêt, et aucune notification ne s’affiche.

**Prolonger** change la date de fin sur votre ordinateur seulement. L’autre personne garde la date qu’elle a lue. Elle a le même bouton : dites-lui
la nouvelle date.

## Modifier un projet que vous avez prêté

Vous pouvez toujours lire un projet prêté ou donné. Avant de le changer, Project OS vous demande de confirmer.

- **Modifier quand même** : votre changement est fait. Vous pouvez continuer sur ce projet pendant 2 minutes sans autre question.
- **Ne rien modifier**, ou la touche Échap : rien ne change.

**À savoir :**

- Si vous modifiez le projet, le retour de l’autre personne peut être refusé. Vous garderez alors votre version.
- Chaque confirmation est notée dans l’historique.
- Un import, une connexion, une extension ou un assistant ne change rien dans ce projet, même après votre accord.

## Reprendre un projet reçu

1. Dans **Partage de projets**, cherchez le fichier sous **Ouvrir un projet du dossier partagé**. Le plus récent est en haut.
2. Cliquez sur **Voir ce que contient ce fichier**.
3. Si la personne est nouvelle pour vous, cliquez sur **Reconnaître cette personne** (voir « Reconnaître une personne »).
4. Lisez ce que contient le fichier, ce qui n’est pas repris et les avertissements.
5. Donnez un motif s’il est demandé, puis cliquez sur **Reprendre**.
6. Cliquez sur **Ouvrir le projet**.

**À savoir :**

- Un lecteur réseau peut montrer un nouveau fichier avec retard : cliquez sur **Actualiser**.
- À l’ouverture, un message peut dire « Un fichier d’une personne non reconnue est dans le dossier partagé. »
  Cliquez alors sur **Voir dans Partage de projets**.
- Un don ou un prêt ne se reprend qu’une fois sur un même ordinateur.

### Quand un motif est demandé

Aucun motif n’est demandé si le projet vous est donné ou prêté à votre nom.

Sinon, vous le reprenez sans l’accord de la personne qui le tenait. Cela sert par exemple à prendre la suite d’une personne absente.
Dans ce cas :

- Votre motif, de 3 à 500 caractères, est écrit dans l’historique du projet.
- Le projet est à vous, avec le statut **Repris** : il n’a pas de bouton **Rendre le projet**.
- Pour le renvoyer, utilisez **Donner un projet…**.
- La personne qui le tenait n’est pas prévenue : dites-le-lui.

### Ce que dit l’étiquette d’un fichier

| Ce que vous lisez | Que faire |
|---|---|
| **Déjà sur ce poste** | Le projet est déjà chez vous. Si c’est un retour ou un nouveau prêt, ouvrez le fichier et cliquez sur **Reprendre** |
| **Enregistré avec une autre version de Project OS** | Lisez la phrase sous le fichier. Votre Project OS est en retard : mettez-le à jour, puis ouvrez de nouveau le fichier. Le fichier est trop ancien : la personne met son Project OS à jour et refait le fichier |
| **Plus récent que votre Project OS** | Mettez votre Project OS à jour |
| **Fichier incomplet** | Attendez la fin de la copie, puis **Actualiser**. Sinon, demandez un nouveau fichier |
| **Pas un fichier de projet** | Ce fichier n’a rien à faire ici |
| **Trop gros** | Le fichier dépasse 64 Mo |
| **Illisible sur ce poste** | Demandez le droit de lire ce fichier dans le dossier partagé |

Pour tout autre refus, l’écran dit pourquoi et quoi faire. Rien n’est changé chez vous.

## Rendre un projet

Rendez le projet quand vous avez fini : la personne qui vous l’a prêté récupère votre travail.

1. Dans **Prêts en cours**, cliquez sur **Rendre le projet**. Un fichier de retour est rangé dans le dossier partagé.
2. Prévenez la personne.

Votre copie reste chez vous, en lecture seule. Vous pouvez encore la lire, y chercher, l’imprimer et l’exporter. Elle sort de vos rappels et de
**Mon travail**, mais reste dans la liste des projets.

**À savoir :**

- Pour modifier de nouveau cette copie, il faut un nouveau prêt ou un nouveau don de ce projet, que vous reprenez.
- Si la ligne dit que le fichier de retour n’a pas été écrit, cliquez de nouveau sur **Rendre le projet**.
- L’autre personne n’a pas pu reprendre votre retour ? Cliquez sur **Refaire le retour**, sur la ligne **Rendu**. Un nouveau fichier est rangé
  dans le dossier partagé. Supprimez l’ancien à la main.

## Récupérer un projet rendu

À l’ouverture de l’Espace de travail, un message vous prévient si un fichier vous rend le projet, ou si une autre personne l’a repris.

1. Cliquez sur **Voir** pour aller dans **Partage de projets**. **Fermer** retire le message pour de bon.
2. Cliquez sur **Voir ce que contient ce fichier**.
3. Lisez **Pendant votre absence** : le nombre d’ajouts, de modifications et de décisions, par jour et par personne.
4. Si le retour efface un élément pour de bon, lisez ce qui disparaîtra aussi chez vous : temps passés, notes privées, enregistrements.
5. Cliquez sur **Reprendre**. Votre projet est mis à jour, et le prêt est fini.

**À savoir :**

- Chaque action garde le nom de la personne qui l’a faite.
- Vos documents et vos pièces jointes restent en place.
- Si vous avez changé le projet pendant le prêt, le retour est refusé. Vous gardez votre version, et le fichier reste dans le dossier.
- Tant que vous n’avez pas reconnu la personne, le message ne nomme ni le projet ni elle.

## Reprendre la main

Ce geste met fin à un prêt ou à un don sans attendre le retour.

1. Dans **Prêts en cours**, cliquez sur **Reprendre la main**.
2. Écrivez un **Motif**, de 3 à 500 caractères, et confirmez.

**À savoir :**

- L’autre personne n’est pas prévenue : dites-le-lui.
- Si vous modifiez ensuite le projet, son retour sera refusé.
- Son fichier reste dans le dossier partagé. Supprimez-le si vous ne voulez plus qu’on puisse l’ouvrir.
- Si le fichier était encore en attente, il ne part pas.

## Jours de travail portés par un prêt

Un prêt emporte les jours de travail de la personne qui prête. Le projet garde ainsi les mêmes échéances chez les deux personnes.

- Avec le prêt partent le rythme, les fermetures et les fériés de l’équipe, puis ceux des personnes nommées dans le projet.
- Seules les dates partent, jamais le motif d’une absence. **Dates qui voyagent** les montre avant l’envoi.
- Ces dates restent dans la copie de l’emprunteur après le retour. Toute personne qui lit le dossier partagé peut les lire.

Chez l’emprunteur, le volet **Tableau de bord** du projet montre la liste **Dates portées par ce prêt**, en lecture seule.
Pour ce projet seulement :

- Les rappels,
  la charge du projet, le planning (en-tête, colonnes et barres) et les écarts des références comptent avec **ces jours-là et eux seuls**.
- Les règles d’échéance, les boutons des cartes et les répétitions « tous les N jours de travail » suivent aussi ces jours.
- Les répétitions en jours, en semaines ou en mois restent en jours du calendrier.
- **La charge partagée (portefeuille)** compte ce projet avec les jours de travail portés par le prêt.
  La capacité de chaque personne reste celle de votre Espace de travail.

**À savoir :**

- Un don définitif n’emporte aucun jour de travail. Un projet repris avec un motif compte avec vos propres jours.
- L’échéance du prêt suit les jours de l’équipe de la personne qui prête, pas les jours notés pour chacun.
- Les dates sont celles du jour du prêt. Un changement fait ensuite ne part qu’avec un nouveau prêt.
- Si l’écran dit que ces jours « ne se lisent pas », rendez le projet et demandez un nouveau prêt.
- En attendant, le planning n’est ni grisé ni hachuré, les écarts des références restent en jours du calendrier
  et les règles d’échéance s’arrêtent.
- Le retard du prêt s’écrit alors « En retard de 4 jours (jours du calendrier) ».

Pour régler vos jours, voir le [chapitre 13](13-jours-de-travail.md).

## Reconnaître une personne

Project OS signe chaque fichier de projet que vous faites. La signature dit de quel ordinateur il vient, et qu’il n’a pas changé depuis. Vous ne
pouvez reprendre que le fichier d’une personne que vous avez reconnue.

1. Ouvrez le fichier reçu et cliquez sur **Reconnaître cette personne**. La fenêtre montre le **Repère de son ordinateur**, en 12 signes.
2. Appelez la personne et demandez-lui son repère. Elle le lit dans **Partage de projets**, bouton **Le repère de mon ordinateur**.
3. Si les deux repères sont les mêmes, corrigez son nom au besoin et cliquez sur **C’est bien cette personne**.
4. S’ils sont différents, appuyez sur Échap et ne reprenez pas le fichier.

**Le repère de mon ordinateur** montre le vôtre, avec **Copier le repère**.

**Si l’écran parle du coffre.** Project OS signe avec une clé gardée dans votre coffre à mots de passe. S’il est verrouillé, tapez son mot de passe :
votre geste reprend ensuite. S’il n’est pas réglé, ouvrez **Paramètres**, rubrique **Protection et mots de passe**.

**À savoir :**

- Vous reconnaissez une personne une seule fois par Espace de travail.
- Un nouvel ordinateur a un nouveau repère : il faut le reconnaître à son tour.
- **Ne plus reconnaître**, sous **Personnes reconnues**, refuse tous les fichiers de cet ordinateur, même les anciens.
  Ne le faites que s’il est perdu ou volé.
- **Vous l’avez fait par erreur ?** Ouvrez un de ses fichiers et cliquez sur **Reconnaître de nouveau cette personne**. Comparez les deux repères,
  comme la première fois : tous ses fichiers seront de nouveau acceptés.
- La signature ne cache pas le contenu : le fichier reste en clair.

| Ce que dit la ligne du fichier | Que faire |
|---|---|
| « Signé par vous », ou « Signé par … — reconnu » | Rien : vous pouvez le reprendre |
| « Signature d’une personne que cet ordinateur ne connaît pas » | Reconnaissez la personne, comme ci-dessus |
| « Personne que vous ne reconnaissez plus » | Le fichier est refusé, comme vous l’avez choisi. Si c’était une erreur, reconnaissez-la de nouveau |
| « Sans signature : fait avant la signature » | Demandez à la personne d’enregistrer de nouveau le projet |
| « Signature fausse » | N’utilisez pas ce fichier et demandez-en un autre |

## Enregistrer un projet dans le dossier partagé

Ce geste dépose une copie du projet, sans prêt ni date. Vous continuez à travailler dessus.

1. Dépliez **Autres gestes** et cherchez **Enregistrer un projet dans le dossier partagé**.
2. Choisissez le **Projet à enregistrer** et lisez l’avertissement : le fichier est en clair.
3. Cliquez sur **Enregistrer le projet**.

**À savoir :**

- Un nouveau fichier s’ajoute à chaque fois, sans remplacer les anciens. Si rien n’a changé, l’écran nomme le fichier déjà présent.
- La personne qui reprend cette copie doit donner un motif.
- La copie ne met pas à jour un projet déjà présent sur l’autre ordinateur.
- Un projet qui a son propre dossier y garde déjà une copie, sans ce geste ([chapitre 8](08-documents-modeles.md)).

## Exporter un projet dans un fichier

Ce geste fait le même fichier, à l’endroit de votre choix, par exemple sur une clé USB.

1. Dépliez **Autres gestes** et cherchez **Exporter un projet dans un fichier**.
2. Choisissez le **Projet à exporter**.
3. Cliquez sur **Choisir l’emplacement et exporter**.

Dans un tableau Kanban, l’entrée **Exporter le projet…** du menu du tableau fait la même chose.

Pour l’ouvrir, l’autre personne :

1. choisit un dossier partagé, si ce n’est pas déjà fait ;
2. range le fichier dans le sous-dossier `projets-partages` de ce dossier, et crée ce sous-dossier s’il manque ;
3. retrouve le fichier dans sa liste et le reprend, en donnant un motif.

**À savoir :**

- Le fichier est en clair et porte l’extension `.posprojet`. Il ne contient ni documents ni pièces jointes.
- Un fichier qui existe déjà n’est pas remplacé : choisissez un autre nom, hors du dossier de l’Espace de travail.
- Un projet que vous avez prêté ou donné ne s’exporte pas. Reprenez d’abord la main, ou attendez son retour.
- Ce fichier ne remplace pas une [sauvegarde](02-espace-sauvegarde.md).

## Mon nom

Vos actions sur un projet partagé portent votre nom dans l’historique.

- **Avant votre premier partage**, changez-le librement avec **Modifier mon nom**, en bas de la barre de gauche.
- **Au premier partage**, **Garder ce nom** le confirme. Vérifiez bien l’orthographe.
- **Ensuite**, vous pouvez le changer une seule fois : **Autres gestes**, **Mon nom**, **Changer mon nom (une seule fois)**.

Les actions déjà faites gardent l’ancien nom. **Mes noms** montre le nom confirmé, puis le nouveau si vous l’avez changé.

## Limites connues

- **Une seule personne à la fois.** Si le projet a changé des deux côtés, Project OS ne réunit pas les deux versions.
- **Versions différentes.** Un fichier fait par une version plus ancienne, à partir de la 0.9.1, se reprend. Un fichier fait par une version plus
  récente que la vôtre est refusé : mettez votre Project OS à jour, puis ouvrez-le de nouveau.
- **Horloges à l’heure.** Un fichier est refusé si l’ordinateur qui l’a fait avance de plus d’un jour sur le vôtre.
- **Retard d’un prêt.** Si la personne qui prête change ses jours après le prêt, les deux postes peuvent dire deux nombres différents.
- **Sauvegarde plus ancienne qu’un prêt.** Si vous la restaurez, Project OS ne connaît plus ce prêt, et ne demande plus de confirmation.
- **Deux ordinateurs pour une même personne.** Les prêts et les messages ne s’affichent que sur l’ordinateur qui a fait le geste.
- **Méthode du projet.** Le changement de version de la méthode ne s’annule plus une fois le projet donné, prêté ou enregistré dans le
  dossier partagé.
- **Dossier très rempli.** La liste montre les 200 fichiers les plus récents.
