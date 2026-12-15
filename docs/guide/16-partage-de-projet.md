# 16. Partage de projet par le dossier partagé

Cas d’usage : UC-42 (en partie), UC-03 (en partie), UC-37. [Retour au sommaire](README.md)

**Signature des fichiers (chantier F1B-SIGNATURE-FICHIER, ajouté à ce chapitre)** : **intégré sous Linux, postes simulés** (deux applications
Electron réelles sur la même machine, un coffre chacune). **Jamais essayé** : Windows, un vrai dossier réseau, deux ordinateurs
réels, un vrai trousseau du système. Les décisions D-87 (4), D-88 et D-94 sont celles du propriétaire ; les points marqués
« recommandation » ne sont pas confirmés. UC-42 et UC-03 restent **en partie** couverts.

**État (source : `STATUS.md`, commit `a7e7ec32`)** : livré par le chantier F2-DEPOT-DOSSIER, **intégré sous Linux, postes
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

La rubrique **Partage de projets** se trouve dans la partie **Paramètres**, groupe **Fichiers**, juste après **Types de fichiers lus**.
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
avertissements. **Reprendre** crée le projet (ou le met à jour, voir plus bas) ; **Ouvrir le projet** y mène. L’application ne lance aucun
programme et n’ouvre aucun fichier avec un autre logiciel.

- **Un projet déjà présent n’est mis à jour que par un fichier plus récent qui passe les contrôles** (voir « Pendant votre absence »), repris avec un motif s’il ne vous est pas adressé. **Sur une copie rendue depuis ce poste** (voir « Rendre le projet »), seul un **nouveau prêt ou don** de ce projet se reprend ; tout autre fichier — un simple « Enregistrer », le retour d’une autre personne — est refusé dès l’aperçu, et rien n’est modifié.
- **Versions différentes.** Un fichier n’est ouvert que si les deux postes ont les **mêmes versions de structure**. La liste dit
  avant d’ouvrir lequel est en retard : mettez Project OS à jour de ce côté, puis — si c’est le fichier qui est en retard —
  **enregistrez de nouveau** le projet (un nouveau fichier, l’ancien reste). C’est aussi le cas d’un fichier enregistré avant
  l’arrivée de la coche « Terminé » des cartes : il ne s’applique pas après, il se refait.
- Chaque refus est dit en phrase simple, avec « Rien n’a été modifié » seulement là où c’est vrai.
- La lecture est bornée : les en-têtes seuls, 200 fichiers au plus (les plus récents), un délai de 8 secondes ; un dossier qui
  ne répond pas est dit **injoignable**, jamais vide ; un dossier trop rempli est dit tel. Les liens, dossiers, tubes nommés,
  programmes et noms non portables sont ignorés et comptés.

## Donner un projet

Dans la rubrique « Partage de projets », **Donner un projet** passe un projet à une personne. Choisissez le projet, la personne
(facultatif : son nom n’est qu’une indication écrite dans le fichier) et la date **Jusqu’au** (facultatif : **sans date, le don est
définitif**). **Voir ce qui voyage** montre, avant tout geste, ce que contient le fichier : les documents qui ne sont que sur ce
poste et les pièces jointes qui restent. Le fichier est en clair, comme pour « Enregistrer » ; **Donner le projet** vaut accord. Le
fichier est rangé dans le dossier partagé, et la liste **Prêts en cours** note : « Chez Marie ».

- **Les jours de travail voyagent avec un prêt** (jamais avec un don définitif). **Voir ce qui voyage** montre, avant le prêt, les dates : les jours de travail de votre équipe
  (rythme, fermetures, jours travaillés quand même, fériés retirés) et, pour chaque personne **nommée dans le projet** qui a des jours notés, son rythme, ses jours
  non travaillés et ses jours travaillés — **dates seules, sans motif, sans compte, sans qui ni quand**. Sans date de fin, l’aperçu dit qu’aucun jour de travail ne voyage.
  La copie est un **instantané du jour du prêt** : un changement fait ensuite chez vous ne parvient à l’autre personne qu’avec un nouveau prêt (« Prolonger », « Enregistrer »
  et « Exporter » ne la mettent pas à jour et ne la portent pas). Le fichier est rangé dans le dossier partagé, signé mais pas chiffré : **toute personne qui lit ce dossier
  peut lire ces dates**, et elles restent dans la copie de l’emprunteur après le retour.
- **Un prêt n’interdit pas d’ouvrir le projet, mais la modification demande une confirmation, valable 2 minutes pour ce projet** (voir « Quand vous avez donné un
  projet »). Si vous le modifiez, le retour de l’autre personne peut ne plus pouvoir s’appliquer (« Le projet a changé sur ce poste
  depuis qu’il a été donné »), sans rien écraser : gardez votre version.
- La fiche du projet porte un bandeau : « Chez Marie jusqu’au 14/11/2026 ». Il n’y a **pas de verrou** chez celui qui a prêté ; chez lui, le bandeau rappelle qu’une confirmation est demandée avant de modifier ce projet (elle vaut 2 minutes). Chez celui qui a **rendu** le projet, la copie se lit mais ne se modifie plus (voir « Rendre le projet »). Le rappel de fin de prêt est dit dans ce bandeau et dans la liste, avec des mots (« À rendre aujourd’hui »,
  « En retard de 3 jours de travail (jours de l’équipe) »). L’échéance se compte en jours de travail : « En retard » commence le lendemain de la date de fin, et s’écrit « En retard » sans nombre tant qu’aucun jour de travail n’est passé depuis la date de fin. Pour autant, la date n’est jamais déplacée : quand elle tombe un jour non travaillé, l’écran le dit (« tombe un jour non travaillé »). Il n’y a pas de notification.
- Un projet que l’on vous a **prêté** ne se redonne pas : rendez-le d’abord. Un projet donné **définitivement** (ou repris) peut se donner à son tour. Une fois le projet **rendu**, c’est la personne qui le tient maintenant qui le donne : depuis la copie rendue, « Donner » est refusé (l’aperçu le dit avant le clic).
- Donner deux fois le même projet est refusé tant que le premier don est ouvert. Si l’écriture du fichier a échoué après la note du
  don (arrêt de l’ordinateur), la liste dit « Fichier non écrit » : **Reprendre la main** permet de recommencer. Pour un **retour** dont le fichier n’a pas été écrit, la liste dit : « Le fichier de retour n’a pas été écrit : choisissez « Rendre le projet » pour le refaire » ; le geste écrit un nouveau fichier de retour, du même état (si le projet n’est plus dans l’état du rendu, rien n’est écrit).

## Reprendre

Dans « Ouvrir un projet du dossier partagé », le détail d’un fichier montre son offre (« Don de Paul à Marie, prêt jusqu’au … »).
**Reprendre** crée le projet sur ce poste. Si le fichier **vous est adressé**, aucun motif n’est demandé ; sinon — un fichier
« Enregistrer » ordinaire, un don à quelqu’un d’autre, un retour qui ne répond pas à un prêt de ce poste — un **motif** de 2 à 500
caractères est **obligatoire**. C’est une reprise **sans l’accord** de la personne qui tenait le projet : le motif est écrit dans
l’historique du projet, qui voyage avec lui. La personne qui l’avait ne le voit qu’après un geste de la nouvelle détentrice
(enregistrer ou donner le projet) : l’application n’écrit rien dans le dossier de sa propre initiative. Un don déjà repris ne se
reprend pas deux fois.

Quand le fichier est un **prêt qui vous est adressé** (ou un retour), les jours de travail qu’il porte sont reçus avec lui. **Une reprise sans l’accord** de la personne qui
tenait le projet — y compris d’un prêt sans destinataire ou adressé à quelqu’un d’autre — reçoit la copie mais **l’ignore** : ce poste compte alors avec ses propres jours, puisque
ce projet repris peut se donner à son tour.

## Rendre le projet

Un projet **prêté** se rend par **Rendre le projet** (dans « Prêts en cours ») : un fichier de retour est rangé dans le dossier
partagé, à l’adresse de la personne qui a prêté. La liste dit « Rendu ».

**Après le rendu, la copie de ce poste se lit mais ne se modifie plus.** Le bandeau de la fiche dit « Rendu à Paul le 04/11/2026 : ce projet se consulte ici mais ne se modifie plus. » Toute modification (élément, projet, clôture, archivage, suppression, document, changement de méthode, règle, automatisation, import, connecteur) est refusée en entier, sans fenêtre de confirmation et sans ligne au Journal ; le tableau n’offre plus de glisser-déposer ni d’ajout, et la copie sort des rappels, de leurs notifications et de « Mon travail » (elle reste dans la liste des projets). **Restent permis** : lire, chercher, imprimer, exporter la Liste ou le Journal, « Enregistrer le projet » et « Exporter le projet ». **Ce qui rend l’écriture** : un nouveau prêt ou don de ce projet (de la personne qui avait prêté, ou de celle qui le tient maintenant), repris ici — adressé à vous ou avec un motif. Si la personne qui avait prêté a « repris la main » puis reprête, la mise à jour est refusée (« historique plus ancien » ou « chacun a des modifications ») et la copie reste en lecture seule : son travail reste dans le fichier de retour. **Prolonger** change la
date de fin **de ce poste seulement** : l’autre personne garde la date qu’elle a lue.

## Pendant votre absence

Quand la personne vous rend le projet, son fichier de retour **met à jour** le projet que vous avez gardé. L’aperçu dit ce qui change
(lignes ajoutées, modifiées, retirées) et **Pendant votre absence** : par jour et par personne, le nombre de modifications, de
commentaires, de décisions…, la reprise de l’autre à part — **jamais le texte de ce qu’elle a écrit**. **Reprendre** applique la
mise à jour, tout ou rien. Chaque action garde le nom de la personne qui l’a faite.

La mise à jour n’a lieu que si le projet **n’a pas changé ici depuis qu’il a été donné** (Project OS compare les lignes, pas
seulement l’historique) ; sinon le fichier est refusé et reste dans le dossier. Sont aussi refusés : un fichier dont l’historique
est plus ancien, déjà appliqué, ou qui ne contient pas tout l’historique d’ici ; un fichier forgé qui touche un autre projet. Ce qui
ne voyage pas (documents, pièces jointes, lots d’import, messagerie, textes parlés) n’est jamais retiré ni écrasé.

## Jours de travail portés par un prêt

Chez la personne qui **tient** un projet prêté, la fiche du projet dit : « Ce projet compte avec les jours de travail portés par le prêt de Paul, en lecture seule. », avec une
liste repliable **Dates portées par ce prêt** (équipe, puis chaque personne ; rien ne s’y modifie). Pour **ce projet seulement**, les règles d’échéance, les boutons « échéance dans N
jours », les cartes qui se répètent, l’échéance qui se répète, les rappels, les messages, la charge du projet, le planning (en-tête, colonnes et barres) et les écarts des références
comptent avec **ces jours-là et eux seuls** : les jours que vous avez notés pour vous
ne servent pas pour ce projet (« vous comptez comme Paul »). Vos autres projets gardent vos jours. Le centre de rappels le dit, projet par projet.

L’échéance d’un prêt et son retard se comptent aussi en jours de travail : avec les jours de l’équipe de son poste chez celui qui prête, avec les jours portés par le prêt chez celui qui le tient, et jamais avec les jours d’une personne.

- **Copie illisible** : l’écran dit « Les jours de travail portés par ce prêt ne se lisent pas : ce poste ne compte avec aucun autre jour à leur place. » Les règles n’agissent pas, l’échéance
  d’un bouton n’est pas posée, le planning n’est ni grisé ni hachuré, les écarts des références restent en jours du calendrier, de même que les rappels et la charge de ce
  projet — jamais un repli silencieux sur vos jours. Dans la liste des prêts, le retard d’un prêt se compte alors en jours du calendrier, et la ligne le dit (« En retard de 4 jours (jours du calendrier) ») ; « tombe un jour non travaillé » n’y est pas dit.
- **Un prêt fait avant la mise à jour ne porte aucun jour** : l’emprunteur compte avec les siens jusqu’au prochain prêt. Mettez les deux postes à jour avant le retour : un poste en
  retard refuse le fichier (« Ce fichier et votre logiciel ne sont pas à la même version »).
- **Après « Rendre le projet »** la copie reste lisible chez celui qui a rendu, en lecture seule ; chez celui qui a prêté, le retour n’y change rien.
- **En espace d’équipe**, rien de tout cela : un espace d’équipe ne donne, ne prête, ne reprend ni ne rend aucun projet par le dossier partagé, et la copie n’est jamais envoyée au point de synchronisation ni aux autres postes.
- **La charge partagée (portefeuille)** compte la charge d’un projet emprunté avec les jours de travail portés par le prêt, comme la rubrique « Charge » du projet ; la capacité
  de chaque personne et les jours dits sous chaque nom restent ceux de votre espace (la capacité, rangée sur la fiche de la personne, ne voyage pas avec le projet).

## Reprendre la main

**Reprendre la main** met fin à un don ou à un prêt de ce poste, avec un **motif**. Il **n’efface pas le fichier donné** : il reste
dans le dossier partagé, supprimez-le à la main si vous ne voulez plus qu’on puisse l’ouvrir. Si l’autre personne rend ensuite ses
changements, le retour est refusé s’il se base sur un état ancien.

## Signature et personnes reconnues

Chaque fichier de projet que **cet ordinateur** écrit (enregistrer, donner, rendre) est **signé**. La signature dit de quel ordinateur
vient le fichier et qu’il n’a pas changé depuis. Quand vous ouvrez le fichier d’une autre personne, votre ordinateur vérifie sa
signature : il ne reprend le fichier que si cette personne est **reconnue**.

- **Rien à faire tant que vous ne partagez pas.** Une personne seule qui ne partage rien ne voit ni « Personnes reconnues » ni un
  mot de signature, et aucune clé n’est créée. Le bloc **Personnes reconnues** n’apparaît que s’il a quelque chose à dire : une
  personne déjà reconnue, un fichier non reconnu dans la liste, ou le repère de votre ordinateur déjà créé.
- **Chaque ligne de la liste dit l’état de la signature, en toutes lettres** : « Signé par vous », « Signé par Paul — reconnu »,
  « Signature d’une personne que cet ordinateur ne connaît pas », « Sans signature : fait avant la signature », « Signature
  fausse : ce fichier a été modifié ou n’est pas ce qu’il prétend être », « Personne que vous ne reconnaissez plus ».
- **Un fichier d’une personne que votre ordinateur ne connaît pas** reste visible, mais son contenu n’est pas lu et il ne se reprend
  pas. Ouvrez-le : le bouton **Reconnaître cette personne** ouvre une fenêtre qui montre le nom écrit dans le fichier (il n’est pas
  vérifié, vous pouvez le corriger) et le **repère de son ordinateur**. **Aucun code n’est à recopier.** Demandez à la personne,
  de vive voix ou par un message que vous avez reçu d’elle, le repère de son ordinateur (chez elle : **Partage de projets**,
  **Le repère de mon ordinateur**) et cliquez sur **C’est bien cette personne** seulement si c’est le même. Ne le lisez pas dans le
  fichier lui-même : un faux fichier montrerait un faux repère. Échap annule : rien n’est reconnu. Après le clic, **Reprendre**
  remplace le bouton et reçoit le focus (ou le champ du motif, s’il est demandé).
- **Le clic est le seul garde-fou** : c’est la voie la plus simple et la moins sûre des trois étudiées (D-88). Un clic distrait
  reconnaît un faux. La fenêtre le dit, et montre le nom et le repère pour que la comparaison se fasse avant de cliquer.
- **Ne plus reconnaître** (par exemple ordinateur perdu ou volé) : dans le bloc **Personnes reconnues**, avec une confirmation qui
  nomme la personne. Ses fichiers sont ensuite refusés **quelle que soit leur date** : on ne peut pas savoir quand ils ont été faits.
- **Ordinateur changé, sceau perdu, coffre vidé** : le nouvel ordinateur a un nouveau repère ; chacun clique de nouveau « C’est bien
  cette personne ». Le sceau n’est dans aucune sauvegarde ni aucun export.

### Le repère de mon ordinateur

Le bouton **Le repère de mon ordinateur** montre le repère de cet ordinateur (12 signes en groupes de quatre) à donner à un
collègue. **Cliquer dessus est un geste de partage** : il crée le sceau de cet ordinateur s’il n’existe pas encore (il est gardé
dans le coffre de l’ordinateur, jamais dans le projet). Coffre verrouillé : déverrouillez-le d’abord. Coffre inutilisable : la
fenêtre le dit (« choisissez un coffre dans Paramètres › Coffre ») et rien n’est écrit.

### Si un fichier est refusé

- **« Sans signature : fait avant la signature »** : le fichier a été fait avant l’arrivée de la signature et ne peut pas être
  vérifié. Demandez à la personne de l’enregistrer de nouveau. Les fichiers que **votre** ordinateur avait faits sont refaits et
  signés tout seuls à l’ouverture de la rubrique **Partage de projets** (seulement ceux dont il garde la trace de dépôt ; jamais
  celui d’une autre personne).
- **« Signature fausse »** : le fichier a été modifié ou n’est pas ce qu’il prétend être. Il n’a pas été utilisé. Redemandez-le à la
  personne.
- **« Personne que vous ne reconnaissez plus »** : vous avez décidé de ne plus la reconnaître.
- **Une personne injoignable, à remplacer** : ouvrez son fichier, cliquez **Reconnaître cette personne** (la fenêtre montre son nom
  et le repère de son ordinateur), puis **Reprendre** avec un **motif écrit**. C’est un clic de plus qu’avant (D-88 amende D-61 (4)).
- **Une mise à jour du logiciel** est nécessaire des deux côtés : un ordinateur plus ancien refuse un fichier signé (« mettez le
  logiciel à jour »), et un fichier enregistré avant la dernière version est aussi refusé comme d’une autre version de la structure.

### Ce que la signature prouve, et ne prouve pas

Elle prouve que le fichier a été fait par un ordinateur dont **vous avez reconnu** le repère, et qu’il **n’a pas été modifié**
depuis (ni l’en-tête, ni le contenu, ni l’offre de prêt). Elle ne prouve **pas** que la personne est honnête, que son ordinateur est
sain, que le fichier est récent, ni que le contenu est sûr : un fichier signé par un collègue reconnu **passe encore toute la
validation** habituelle. Elle ne **chiffre** rien : le fichier reste en clair. Elle ne remplace pas le droit d’accès au dossier
partagé.

## Exporter un projet dans un fichier

Deux entrées font la même chose : **« Exporter le projet… »** dans le menu d'un tableau (Kanban), et la rubrique **« Exporter un projet dans un fichier »** de cette page, qui s'applique à **tout** projet (pas seulement à un tableau). Vous choisissez l'emplacement du fichier sur votre ordinateur ; le nom proposé est celui du projet, avec l'extension « .posprojet ».

C'est **le même fichier du projet** que celui du dossier partagé, rien d'autre : pas de second format. Il est **signé par votre poste**. **Il est en clair** : la fenêtre le dit avant le clic, « toute personne qui ouvre ce fichier peut lire tout le projet », y compris les éléments supprimés et les anciens textes. **Les documents et les pièces jointes ne sont pas dans ce fichier** ; le résultat le redit et indique, en mots, ce qui n'est pas repris (liens vers d'autres projets, messagerie…). Pour remettre les documents et toutes leurs versions à une personne qui n’a pas Project OS, utilisez plutôt « Exporter le dossier d’un projet » (Sauvegarde et restauration) : voir le [chapitre 2](02-espace-sauvegarde.md#exporter-le-dossier-dun-projet).

- **Jamais d'écrasement** : si un fichier existe déjà à l'emplacement choisi, rien n'est remplacé et le résultat dit de choisir un autre nom.
- **Hors de l'espace** : le fichier ne s'écrit jamais dans le dossier de l'espace.
- **Pas d'espace d'équipe** : dans un espace d'équipe, un projet ne s'exporte pas dans un fichier (les projets se partagent par les droits) ; cette page le dit et ne propose aucun bouton.
- **Pas pendant un prêt** : un projet que vous avez prêté ou donné ne s'exporte pas tant que le prêt dure ou que vous ne l'avez pas repris (une **copie rendue** s'exporte : D-136) ; l'entrée du menu n'est pas offerte et cette page dit pourquoi. Un fichier signé fabriqué depuis un projet donné pourrait être repris par une autre personne : ce serait un deuxième écrivain.
- **Droit** : l'export est réservé à qui a le droit d'administration de sauvegarde (une personne seule l'a toujours). Sans lui, ni l'entrée ni la rubrique ne sont offertes, et rien n'est refusé au Journal.
- **Rien n'est écrit dans le projet** : ni ligne, ni événement. L'export n'ouvre aucun programme.

**Le reprendre sur un autre poste.** Rangez le fichier dans le dossier « projets-partages » du dossier partagé de cet autre poste : il apparaît alors dans la liste de la rubrique « Ouvrir un projet du dossier partagé », où l'autre personne le reconnaît (« C'est bien cette personne ») puis le reprend, comme tout fichier du dossier partagé. Un fichier exporté n'est pas une sauvegarde de l'espace.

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

## Quand vous avez donné un projet

Tant qu’un projet est chez quelqu’un d’autre (**prêt**, ou **don définitif** sans date de fin), l’ouvrir et le lire reste libre : rien
n’est jamais demandé pour **lire**. Pour le **modifier** sur ce poste, une fenêtre s’ouvre une première fois : « Ce projet est chez
Marie » (ou « Vous avez donné ce projet à Marie »), depuis quand, jusqu’à quand (« il devait être rendu le 14/11/2026 » si la date est
dépassée), et ce que cela change : si vous le modifiez ici, le retour de Marie **peut ne plus pouvoir s’appliquer** à ce projet, son
fichier restant dans le dossier partagé.

- **Modifier quand même** : la modification a lieu, et la confirmation est **valable 2 minutes pour ce projet**. Pendant ces 2
  minutes, vos gestes sur ce projet (ajouter une carte, la glisser, poser une étiquette, commenter…) ne redemandent rien : pour vous
  un geste, c’est un geste, pas deux confirmations. Au bout des 2 minutes, la fenêtre revient à la modification suivante.
- **Ne rien modifier** (ou Échap) : « Rien n’a été modifié. » La fenêtre s’ouvre sur ce bouton ; au clavier, Tab passe au second.
- La confirmation ne vaut **que pour ce projet** : un autre projet donné à quelqu’un d’autre demande la sienne, un projet qui n’a pas
  été donné depuis ce poste n’en demande jamais. Elle s’arrête avant les 2 minutes si vous reprenez la main ou si le projet est rendu
  ou repris, si l’état du projet change (clôture, archivage, suppression), si le compte du poste change, ou si vous fermez
  l’application.
- Chaque confirmation est **notée** dans l’historique du poste (« Modification confirmée sur un projet prêté ») ; si cette note
  ne peut pas s’écrire, la confirmation n’est pas donnée. Elle devient la dernière activité du projet au portefeuille, comme un don,
  et ne change aucun nombre ni aucun rappel.
- Ce que la personne **ne fait pas elle-même** (une écriture automatique, un import, un connecteur, une extension) n’ouvre jamais de
  fenêtre et reste refusé avec la même phrase : « Rien n’a été modifié. » Rendre, reprendre la main, prolonger et enregistrer dans le
  dossier partagé ne demandent aucune confirmation.
- Un espace d’équipe ne donne ni ne reprend ni ne rend : cette fenêtre n’y existe pas.

## Quand un prêt se termine

Au **lancement** de l’application, si vous avez un projet prêté ou donné, Project OS lit les **en-têtes** (jamais le contenu) des
fichiers du dossier partagé. Quand un fichier **dit** que le projet vous a été **rendu** ou qu’une autre personne l’a **repris**, un
bandeau s’affiche en haut de l’espace :

- « Un fichier du dossier partagé dit que Marie vous a rendu le projet « Déménagement ». Ouvrez « Partage de projets » pour le reprendre. »
- « Un fichier du dossier partagé dit que Léa a repris le projet « Déménagement » à la place de Marie. »

**Voir** ouvre « Partage de projets » ; **Fermer**, d’un clic, retire le message : il ne revient pas (le choix est un réglage de **ce
poste**, pas de l’espace). Au plus trois messages s’affichent, puis « et N autres messages dans Partage de projets ». Le message ne
**ferme pas le prêt** et ne change aucun nombre ni aucun rappel : la confirmation avant modification continue de s’appliquer jusqu’à
ce que vous appliquiez le retour ou repreniez la main. Il disparaît tout seul quand le prêt se ferme. Le **motif** d’une reprise
n’est pas cité : il se lit à l’aperçu du fichier.

Un message est ce qu’**un fichier dit**, pas un fait : voir les limites ci-dessous.

## Limites connues

- **Jours de travail portés par un prêt (CAL-i).** Les dates voyagent **en clair** dans le fichier du prêt et celui du retour (dossier partagé), et restent dans la copie de
  l’emprunteur ; elles sont aussi dans une sauvegarde ou un export de son poste. Un prêt fait avant la mise à jour n’en porte aucune. L’effacement chez les autres postes d’une
  équipe se fait au mieux (pas de garantie sur un disque SSD).
- **Échéance d’un prêt (CAL-j).** L’échéance et le retard se comptent en jours de travail. La copie des jours étant un instantané du jour du prêt, si celui qui a prêté change les
  jours de son équipe ensuite, les deux postes peuvent dire deux nombres différents jusqu’au prochain prêt (chaque poste garde aussi sa propre date de fin). Un prêt fait avant la mise à
  jour se compte avec les jours de l’équipe du poste de l’emprunteur, jamais avec les jours d’une personne. Quand les jours portés ne se lisent pas, ou pour une date hors de 2000 à 2999,
  le retard reste en jours du calendrier et la ligne le dit. La fenêtre de confirmation de celui qui a prêté ne dit aucun nombre. Les répétitions « tous les N jours de travail » d’un projet emprunté comptent avec les jours portés par le prêt ; les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois », dont celles réglées avant cette mise à jour tant qu’on ne change pas leur façon de compter, restent en jours du calendrier.

- **Authenticité limitée à la signature.** Toute personne qui peut écrire dans le dossier partagé peut y déposer un fichier, mais il
  est refusé s’il n’est pas signé par une personne que votre ordinateur a reconnue. La signature ne dit pas que la personne est
  honnête ni que le contenu est sûr. L’attribution des actions d’un projet ouvert (« qui a fait quoi ») est **déclarative et non authentifiée** : elle reprend ce que
  le fichier dit. L’aperçu avertit seulement quand des actions portent votre nom sous un autre profil, ou votre profil sous un
  autre nom.
- **Fichier en clair, un projet à la fois, pas de fusion.** Si le projet a changé des deux côtés, le retour est refusé : il n’y a
  pas de fusion, vous gardez votre version. **Un collègue reconnu peut rendre un projet qui ne lui a pas été prêté** : la signature
  lie le fichier à son auteur, pas à la personne à qui le projet a été prêté, et le nom écrit dans le fichier reste déclaratif
  (décision D-94, limite écrite ; essai `f1b-rejeu`). L’aperçu montre la synthèse avant « Reprendre ».
- **Pas de verrou chez celui qui a prêté.** Rien n’est envoyé à l’autre poste, aucune notification de bureau ni aucun son. Chez celui qui a donné, l’écran
  montre le bandeau de la fiche, la liste, la confirmation avant modification (2 minutes par projet) et, au lancement, le message de
  fin de prêt ; ce n’est **pas une frontière de sécurité** : un code qui tient déjà l’interface ou le fichier de l’espace peut la
  contourner, elle protège contre la modification par mégarde et par un appel automatique.
- **Les 2 minutes sont pour un geste, pas pour une session** : au-delà, la fenêtre revient. Quelques écritures qui ne passent pas
  par la règle commune d’écriture d’un projet (enregistrement des versions de documents, changement de version de la méthode) ne
  sont pas gardées pendant un prêt chez celui qui a prêté ; elles sont notées comme point ouvert. **Elles sont gardées pour une copie rendue** (F3D), mais pas pour la confirmation de celui qui a prêté.
- **Un seul poste est averti.** La même personne sur deux PC n’est avertie que sur celui qui a donné ; une sauvegarde faite avant le
  don n’a pas de ligne de prêt, donc pas de confirmation après sa restauration.
- **Copie rendue (F3D).** Seule la copie du poste qui a rendu passe en lecture seule ; ce n’est pas une frontière de sécurité. Restaurer une sauvegarde de l’espace faite **avant** le rendu rouvre le prêt : la copie redevient modifiable. Si la personne qui avait prêté reprend la main sans reprendre le retour, ce poste n’en sait rien et reste en lecture seule après un nouveau prêt (son travail reste dans le fichier de retour). Refaire un retour dont le fichier existait déjà en dépose un second, de même contenu : l’un est repris, l’autre est dit « déjà appliqué ». Les listes de choix d’un projet cible (import, messagerie, connexions, enregistrements) et quelques écrans proposent encore des gestes que le service refuse sans rien écrire.
- **Le message de fin de prêt est ce qu’un fichier dit, et seulement d’une personne que vous avez reconnue** : un fichier de retour ou de
  reprise n’en fait apparaître un que s’il est signé par cet ordinateur ou par une personne que vous avez reconnue (bouton « C’est bien
  cette personne », dans « Partage de projets »). **Tant que vous n’avez pas reconnu la personne, vous ne voyez aucun message de fin de prêt** (le fichier,
  lui, est dans la liste, avec le bouton pour la reconnaître) ; un faux fichier déposé par un inconnu ne fabrique donc pas de message de prêt.
  À la place, un message **neutre** s’affiche au lancement : « Un fichier d’une personne non reconnue est dans le dossier partagé. » Il ne dit ni le
  projet, ni le nom de la personne, ni le contenu, ni combien de fichiers ; son bouton ouvre « Partage de projets » pour la reconnaître. Un
  fichier non signé ou à la signature fausse ne l’affiche pas ; « Fermer » le range dans les réglages du poste, et il ne revient que si une
  autre personne non reconnue apparaît.
  Un fichier retiré du dossier fait cesser le message, un dossier
  qui ne répond pas n’en donne **aucun** (et aucune erreur) ; « Paul a repris la main » n’écrit aucun fichier, personne n’en est
  averti ; une date dépassée ne termine rien ; « remplacé » n’est pas annoncé. Le message fermé est dans les réglages du poste :
  s’ils sont effacés, il revient une fois. La liste lue au lancement est bornée (200 fichiers les plus récents).
- **Le fichier d’un don reste dans le dossier** après « Reprendre la main » ; **un projet donné ne peut plus être retourné en
  arrière dans sa méthode** chez celui qui l’a donné (le don est compté comme un changement de ce poste).
- **Une mise à jour de plusieurs jours** garde les anciennes dates telles que l’autre poste les a écrites ; deux horloges qui
  s’écartent de plus d’un jour font refuser le fichier (« horloge »). Les fichiers enregistrés avant cette version sont à refaire.
- **Une permutation de valeurs uniques** dans une table dont d’autres lignes dépendent n’est pas gérée : la mise à jour échoue
  alors en entier, sans rien écrire.
- **Gros fichiers** : la lecture se fait sans barre d’avancement ni annulation.
- **Les droits du dossier sont ceux du partage** ; la liste peut montrer un nouveau fichier avec retard sur un lecteur réseau ;
  chemins longs, noms réservés et antivirus de Windows n’ont pas été essayés.
- Deux enregistrements simultanés du même projet : un seul fichier est écrit, l’autre le constate (ou dit qu’un enregistrement
  est déjà en cours) ; deux postes qui enregistrent au même instant avec une date différente peuvent chacun écrire un fichier.
- **Signature : limites du chantier F1B.** La reconnaissance est propre à **chaque espace** (une personne reconnue dans un espace
  ne l’est pas dans un autre espace du même poste). Un clic distrait reconnaît un faux. La remise à jour automatique se fait à
  l’ouverture de la rubrique, pas au lancement de l’application, et seulement pour les enregistrements ordinaires que ce poste
  retrouve dans sa trace. Le nom confirmé d’une personne reconnue et le repère de son ordinateur sont dans les données du poste,
  donc dans une sauvegarde ou un export des données de ce poste (y compris anonymisé : demande 7 de la fiche F1B) ; la clé privée,
  jamais. Une seule vérification de signature par fichier, au plus 200 en-têtes à la liste : mesure, pas promesse. Jamais essayé :
  Windows, un vrai dossier réseau, deux ordinateurs réels, un vrai trousseau du système.
