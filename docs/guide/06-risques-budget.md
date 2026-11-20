# 6. Risques et budget

Cas d’usage : UC-17, UC-18. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `a7e7ec32`) |
|---|---|
| Risques : registre, matrice, cotation configurable — UC-17 | Vérifié sous Linux, **sur méthode configurée** (e2e `risks.spec.ts`, `view-columns.spec.ts`) |
| Budget, achats, charge et capacité — UC-18 | Vérifié sous Linux, **sur méthode configurée** (e2e `finance.spec.ts`, `finance-capacity-unit.spec.ts`) |
| Encarts Risques et Budget au tableau de bord | Vérifié sous Linux (e2e `risks.spec.ts`) |

> **Aucune méthode fournie n’active les risques ni le budget.** Aucun seuil n’est imposé. Pour les utiliser :
> configurez le module dans le Studio (onglet **Modules**, [chapitre 3](03-methodes-studio.md)), éventuellement en
> partant de l’**exemple recommandé**, marqué « Valeurs d’exemple non validées », ou importez une méthode d’exemple
> qui les active. Les échelles, seuils et catégories des captures sont des **exemples**.

## Risques

Onglet **Risques** du projet :

- **Nouvel élément : Risque** : titre, **Probabilité**, **Impact** (listes définies par la méthode), stratégie de
  traitement ;
- la **matrice** probabilité × impact et le **registre** montrent les mêmes risques ; chaque niveau est écrit et
  coloré ; un clic sur une référence ouvre la fiche ;
- un risque incomplet apparaît parmi les « non cotés » ;
- l’explication du calcul (score, seuils) est affichée.

![Registre et matrice](images/e01-risques-matrice.webp)

Un risque clos (dans la méthode d’exemple : transition **Clore**, commentaire obligatoire) sort de la sélection par
défaut (« Risques ouverts ») ; le champ **Sélection** « Tous les états (y compris terminés et annulés) »
le montre. Le niveau de risque peut aussi figurer en colonne dans une liste ou sur les cartes d’un Kanban.

![Niveau de risque dans une liste](images/ec09-liste-niveau.webp)

## Budget

Onglet **Budget** : **Nouvel élément : Ligne budgétaire** (objet de la dépense, catégorie, montants prévu, engagé,
réalisé). L’onglet affiche les totaux avec **leur règle de calcul**, les écarts, les alertes (dépassement, seuil
d’alerte de la méthode, enveloppe de la fiche projet) et les ventilations. Une ligne annulée est exclue des totaux,
et c’est écrit.

![Budget](images/e03-budget.webp)

### Graphiques du budget

Sous les alertes, un graphique en barres montre le prévu, l’engagé et le réalisé **par catégorie** (par état si les
lignes n’ont pas de catégorie), avec l’enveloppe de la fiche projet en trait pointillé quand elle est saisie ; seules
les mesures configurées par la méthode y figurent et ce sont les totaux de l’onglet, sans autre calcul (une ligne
annulée reste exclue). L’encart **Budget** du tableau de bord montre les mêmes totaux et l’enveloppe en petites barres,
sous la liste des montants, qui reste. Les tableaux ne changent pas : le graphique s’ajoute. **Voir les données du
graphique** ouvre un tableau des mêmes valeurs ; un lecteur d’écran lit une phrase de synthèse en français (« Budget
par catégorie : 2 catégories. Matériel : … ; dépassement. »). Les barres portent aussi des motifs, pour ne pas dépendre
de la couleur seule. Le graphique suit le thème clair ou sombre sans recharger ; à l’impression, il garde une largeur
fixe et le tableau des données est imprimé ouvert. Si le graphique ne peut pas s’afficher, un message le dit et le
tableau des données reste. Pas encore intégré ni vérifié sur le produit assemblé ; essayé sous Linux par le chantier
(e2e `bao-6-graphiques.spec.ts`) ; Windows non vérifié.

## Charge et capacité

Onglet **Charge** : charge par ressource et par période (semaine ou mois, selon la méthode), à partir des éléments (responsable, dates, charge). Saisissez
une **capacité** par ressource ; une surcharge est signalée avec son calcul. L’onglet indique toujours **quelle
capacité est appliquée** : celle du projet ici ; la capacité partagée du portefeuille est rappelée sans être
appliquée. Une capacité saisie dans une autre unité est signalée, jamais convertie.

**La charge se compte en jours de travail.** La charge d’un élément est répartie entre son début et sa fin au prorata des jours de travail de sa ressource
(une journée compte 1, une demi-journée 0,5, un jour non travaillé 0) : 10 jours du vendredi 7 au lundi 10 août se répartissent 5 et 5 en lundi-vendredi, et non
7,5 et 2,5. Les jours qui servent sont ceux de la personne du même nom (voir « Mes jours de travail »), sinon ceux de l’équipe, sinon lundi à vendredi hors fériés, jours de départ. L’écran
dit, sous le nom de chaque ressource, quels jours ont servi. Les périodes (semaine du lundi au dimanche, mois) restent en jours du calendrier.

**La capacité d’une période est réduite des jours non travaillés.** La capacité que vous saisissez vaut pour une période pleine, selon le rythme habituel de la
personne. Quand la ressource ne travaille pas certains jours (jours notés, fermetures de l’équipe, jours fériés), la cellule de la période le dit — « capacité de la
période : 3 j » pour 5 j saisis — et la surcharge se juge sur cette capacité. Une période sans aucun jour de travail a une capacité de 0 ; un jour travaillé en plus
ne porte jamais la capacité au-dessus de celle que vous avez saisie. Un temps partiel ou un après-midi habituellement non travaillé ne réduit pas la capacité : il
définit la période pleine.

Un élément dont la ressource n’a aucun jour de travail entre le début et la fin (ou dont les dates sortent des années 2000 à 2999) est réparti en jours du
calendrier, et une phrase le dit : sa charge n’est jamais perdue. Une date antérieure à l’an 1001 ou postérieure à 9998 (faute de frappe) ne sert pas à placer
la charge : une phrase le dit, et la charge reste « non planifiée » si aucune autre date ne la place. Une ressource sans aucun élément compté (capacité saisie
seule), ou dont votre compte ne lit aucun élément, ne montre que sa capacité saisie, sans la capacité de la période ni l’origine de ses jours, quel que soit le
compte ; jamais une date.

![Charge et surcharge](images/e04-charge.webp)

Limite : une ressource est un **nom libre** (champ personne) ; deux noms proches sont traités comme deux ressources. Changer des jours de travail (une fermeture, une
absence, la case « Alsace-Moselle ») sur une date passée recompte aussi la charge et la capacité de cette période passée.

## Personnes : liste, choix et fusion confirmée

*Paragraphe du chantier RES-PERS (UC-18, UC-16) : fonction livrée sur la branche du chantier, pas encore intégrée ni vérifiée sur le produit assemblé
(l’état fait foi dans `STATUS.md`).*

La fenêtre **Liste des personnes** (lien « Liste des personnes… », au-dessus de la charge du projet et de la charge partagée du portefeuille) garde les
personnes proposées dans les champs « personne » : en équipe, les comptes actifs
comme auparavant, plus les **personnes sans compte** que vous y inscrivez (un prestataire, par exemple). Une personne n’a qu’un nom, un compte lié s’il y en a
un, et ses autres écritures : rien d’autre n’est gardé. Dans un champ « personne », choisissez le nom dans la liste proposée ; la saisie libre reste permise.

Quand un même nom est écrit de deux façons (« J. Martin » et « Jean Martin », ou une différence de casse, d’accents, de ponctuation), Project OS **propose**
de les fusionner : au-dessus de la charge du projet, de la charge partagée du portefeuille, et dans la liste des personnes. **Rien n’est jamais fusionné
d’office** : cliquez « Fusionner… », choisissez le nom gardé, puis confirmez ; « Ne rien fusionner » ne change rien. Une initiale ambiguë (« J. Martin »
devant « Jean Martin » et « Jacques Martin ») propose chaque paire : c’est vous qui savez.

*Paragraphes du chantier RES-PERS2 (UC-18, UC-16) : fonction livrée sur la branche du chantier, pas encore intégrée ni vérifiée sur le produit assemblé
(l’état fait foi dans `STATUS.md`).*

**Ce sont deux personnes différentes.** Si les deux noms proposés ne sont pas la même personne, la fenêtre de fusion offre « Ce sont deux personnes
différentes » : rien n’est fusionné, et la fusion **n’est plus proposée** pour ces deux noms — ni au-dessus de la charge du projet, ni au-dessus de la charge
partagée (le signalement « Écritures voisines » de cette paire se tait aussi), ni dans la liste. Les deux noms restent deux ressources à part. La liste des
personnes garde ces choix dans la section **Personnes distinctes**, avec qui l’a noté et quand ; « Proposer à nouveau » lève le choix, et la proposition
peut revenir. Ce choix n’empêche pas de fusionner plus tard ces deux noms, volontairement, depuis la liste (« Fusionner… », toujours avec confirmation).
Il vaut pour ces deux noms **écrits ainsi** : si l’un est renommé, ou fusionné sous un autre nom, une proposition nouvelle peut apparaître. Le signalement
« Homonymie possible » du portefeuille (un même nom dans plusieurs projets) n’en dépend pas.

**Qui tient la liste.** En équipe, tout compte qui lit un projet lit la liste : les noms, le compte lié, les autres écritures avec qui a confirmé chaque
fusion, et la section « Personnes distinctes » avec les deux noms de chaque paire et le nom de qui l’a noté — même si ces noms viennent d’un projet que ce
compte ne lit pas. L’**Administrateur** et les **responsables de projet** l’écrivent : inscrire une personne, la renommer, la lier à un compte ou la
délier, la **retirer**, confirmer une fusion, la défaire, noter « deux personnes différentes » et lever ce choix. Le Contributeur, le Valideur et
l’Observateur la consultent. Avoir le droit ne dispense jamais de confirmer une fusion, et retirer une personne passe toujours par une fenêtre de confirmation.

La liste est **commune à l’espace**, pas à un projet. Sachez donc ce que cela permet :

- un compte qui tient le rôle « Responsable de projet » sur **un seul projet** tient la liste de **tout l’espace** : il peut renommer, fusionner ou retirer
  une personne qui ne travaille sur aucun de ses projets, y compris une personne liée à un compte ;
- un rôle fait par vous tient aussi la liste dès qu’il accorde, sans condition, « toutes les écritures », ou les écritures du groupe « Comptes et droits »,
  sur une portée quelconque — **même limitée à un seul projet, à un seul type d’élément ou à un seul objet**. Une écriture accordée seulement sous
  condition ne compte pas. Un rôle peut aussi n’accorder qu’un geste nommé (« Retirer une personne de la liste », par exemple) : seul ce geste est alors
  permis par le serveur, mais la fenêtre n’offre ses boutons d’écriture qu’aux comptes qui peuvent fusionner ;
- **retirer** une personne efface aussi ses autres écritures, avec le nom de qui avait confirmé chaque fusion et la date : **rien n’en garde la trace**
  (aucune ligne au Journal, aucun historique), et cela ne se défait pas — il faut réinscrire la personne et refaire chaque fusion, qui portera alors une
  nouvelle date et le nom de qui la refait. Le compte lié, lui, n’est pas touché : il reste proposé dans les champs « personne ». Les éléments des
  projets, les capacités, les jours de travail et les « personnes distinctes » ne sont pas modifiés.

Si cela ne vous convient pas pour un compte, ne lui donnez ni le rôle « Responsable de projet » ni un rôle qui accorde ces écritures.

Une fusion ne déplace **qu’une écriture à la fois**, celle que la fenêtre de confirmation cite : la fenêtre dit aussi si la personne gardée sera inscrite
dans la liste et si l’écriture absorbée, quand c’était une personne inscrite, quitte la liste. Une « autre écriture » ne peut être ni gardée ni absorbée
(gardez le nom de la personne, ou défaites d’abord la fusion) ; une personne qui a elle-même d’autres écritures, ou un compte lié, n’est pas absorbée d’un
bloc : chaque écriture se fusionne et se confirme une à une.

Après une fusion confirmée :

- les éléments des projets **ne sont pas modifiés** : ils gardent le nom saisi ; l’autre écriture devient une « autre écriture » de la personne, avec le nom
  de qui a confirmé et la date ;
- la **charge du projet** et la **charge partagée** comptent les deux écritures avec la personne, sur une seule ligne ; une phrase le dit sous « Comment la
  charge est calculée » ;
- la **capacité** saisie sous le nom de la personne vaut pour toute sa charge ; une capacité saisie seulement sous une autre écriture vaut pour la personne,
  et une phrase dit sous quelle écriture elle est saisie (l’effacer sur la ligne de la personne est alors sans effet : saisissez-en une sous son nom, ou
  défaites la fusion) ; si des capacités existent sous plusieurs écritures, celle du nom de la personne s’applique et les autres sont dites non appliquées
  (jamais additionnées) — *règle provisoire, en attente de la décision du propriétaire* ;
- les **jours de travail** notés sous une autre écriture valent pour la personne tant qu’elle n’en a pas sous son nom ; s’il y en a sous les deux, ceux
  de l’autre écriture ne sont pas comptés — *règle provisoire, en attente de la décision du propriétaire* ;
- dans un champ « personne », taper une autre écriture le signale et propose le nom de la personne.

Une fusion se **défait** dans la liste des personnes (« Défaire la fusion ») : l’écriture redevient un nom à part et une ressource à part dans la charge.
Si cette écriture était une personne inscrite avant la fusion, défaire ne la réinscrit pas : réinscrivez-la au besoin.

**Renommer** une personne ne fusionne rien : son ancien nom n’est plus compté avec elle (pour le garder, fusionnez-le ensuite, avec confirmation). En
équipe, **le nom d’un compte fait foi** : gardez-le lors d’une fusion ; deux comptes ne se fusionnent pas ; une personne inscrite sous le nom d’un compte lui
est liée ; une personne liée ne prend pas un autre nom que celui de son compte. **Lier** une personne à un compte d’un autre nom est une fusion (elle prend
le nom du compte, son ancien nom devient une autre écriture) : une fenêtre demande de la confirmer, et rien n’est lié sans cela. « Aucun compte » retire le
lien et propose de reprendre l’ancien nom, ce qui défait cette fusion.

L’export des données « sans les noms des autres » remplace aussi les noms de la liste, leurs autres écritures, le nom de qui a confirmé une fusion, et,
pour les « personnes distinctes », les deux noms et le nom de qui l’a noté.

Un compte qui ne lit qu’**une partie des éléments** d’un projet voit lui aussi la charge **regroupée par personne** (charge du projet et charge partagée),
calculée sur les seuls éléments qu’il lit.

Limites : retirer une personne, comme toute écriture de la liste, ne laisse aucune trace au Journal ; la liste n’a pas d’entrée au menu ; la liste et les « personnes distinctes » sont **gardées sur ce poste** et ne sont pas encore copiées
sur les autres postes de l’équipe ; « Mon travail » et la désignation d’une action lisent encore le nom exact, pas les autres écritures ; « deux personnes
différentes » ne vaut que pour les deux noms écrits ainsi ; pour un compte qui ne lit qu’une partie d’un projet, la phrase qui dit sous quelle autre
écriture une capacité est saisie n’est pas affichée (la capacité, elle, est appliquée) ; deux homonymes restent une seule ressource (signalé au portefeuille).

## Au tableau de bord

Les encarts « Risques principaux » et « Budget » résument la situation et ouvrent les onglets détaillés.

![Encarts Risques et Budget](images/15-cockpit-risques-budget.webp)

## Analyses du projet

L’onglet **Analyses** (groupe « Pilotage ») range des analyses du projet, dans chaque projet quelle que soit sa méthode. Une analyse est un
**instantané** saisi par une personne : rien n’y est recalculé seul, rien n’y est décidé, rien n’est écrit dans le registre des décisions.

- **Nouvelle analyse** : choisissez la sorte, puis « Créer ». Changez le titre et le contenu, puis « Enregistrer ». Si quelqu’un d’autre a modifié
  l’analyse entre-temps, l’enregistrement est refusé (« Cette analyse a été modifiée entre-temps… ») ; quand la version plus récente est arrivée sur ce poste,
  l’écran le dit et propose « Reprendre la version enregistrée ». Vous pouvez enregistrer plusieurs fois de suite sans rouvrir l’analyse : « Enregistré. » confirme chaque enregistrement.
- **Archiver** retire l’analyse de la liste ; « Afficher les archivées » la montre, « Restaurer » la remet. Une analyse ne se supprime jamais ; une
  analyse archivée ne se modifie pas.
- **SWOT** : quatre cases (forces, faiblesses, opportunités, menaces), des lignes de texte dans chacune. Les lignes vides ne sont pas gardées.
- **Pareto** : des catégories et leurs nombres, saisis à la main ou **comptés depuis les éléments du projet** (« Compter depuis les éléments du
  projet » : un type et un de ses champs à options, puis « Compter »). Le résultat est trié du plus grand au plus petit nombre, avec la part, la part
  cumulée et le **repère des 80 %** (les premières catégories qui, ensemble, atteignent 80 % du total : un repère d’usage, pas une règle). Deux
  catégories de même nombre gardent l’ordre de saisie et sont dites « à égalité ». Un total nul ne donne ni part ni repère. Un graphique montre la
  part et la part cumulée (en barres), avec ses données en tableau.
  - Le comptage prend **tous les éléments du type** dans le projet, sans le filtre des vues ; un parent et ses sous-tâches comptent chacun. Les
    cartes archivées et les éléments à la corbeille sont écartés ; un élément au champ vide compte dans « Sans valeur ». Il faut pouvoir lire les cartes
    archivées du projet pour compter. Si une valeur écrite porte déjà le libellé « Sans valeur », les champs vides sont comptés à part, dans
    « Sans valeur (champ vide) » : les deux ne sont jamais fondus.
  - Un champ qui donne **plus de 50 catégories** n’est pas recopié : l’écran le dit au moment du comptage (choisissez un autre champ, ou saisissez les
    catégories à la main). Rien n’est regroupé.
  - Un comptage fait par un compte qui ne lit qu’une partie des éléments du projet (ou dans une copie) est marqué **« Comptage partiel »**, à
    l’écran et dans l’analyse : d’autres éléments peuvent manquer.
  - Le résultat est **recopié** dans l’analyse avec la date du comptage : il ne se met pas à jour seul (« Compter à nouveau ») ; la date est celle du poste. Modifier une catégorie à
    la main remplace le comptage par une saisie à la main.
- **Ishikawa** : un effet étudié, des familles de causes (six proposées d’office : main-d’œuvre, méthodes, matériel, matières, milieu, mesure ;
  modifiables) et des causes dans chaque famille. Elle se lit en tableau (famille, causes).

Bornes (refus expliqué) : titre de 200 signes au plus ; ligne de 500 signes au plus ; 50 lignes par case d’une SWOT ; 50 catégories d’une Pareto, aux
libellés distincts, chacune avec un nombre entier de 0 à 1 000 000 000 ; 12 familles d’une Ishikawa, aux noms distincts, et 50 causes par famille ;
effet de 500 signes au plus ; contenu d’une analyse de 64 Kio au plus ; 200 analyses par projet, archivées comprises.

Droits : lire les analyses suit la lecture du projet ; créer, modifier, archiver et restaurer demandent le droit de modifier le projet (groupe
« Projets »). Un projet clos, une copie ou une copie rendue se lisent sans bouton. Une analyse voyage avec le fichier du projet (prêt). Une modification faite sur un autre poste avant la clôture du projet y
est appliquée quand elle arrive : les postes gardent la même analyse. Si deux personnes modifient la même analyse sur deux postes avant de
synchroniser, la modification arrivée la première au point est gardée **partout** ; celle de l’autre poste est refusée au point et reste
présentée sur ce poste comme opération refusée, avec son contenu. Elle **n’est pas renvoyée** : l’analyse de ce poste prend la version du point
(contenu et révision), et la personne refait sa modification sur cette version, qui est alors acceptée partout.

Limite : un **archivage** refusé ainsi (l’analyse a été modifiée ailleurs avant d’arriver au point) n’est pas défait : l’analyse reste **archivée
sur ce poste seulement**, et non archivée au point et sur les autres postes. Pour la retrouver sur ce poste : onglet « Analyses » du projet, case
« Afficher les archivées » ; elle porte la mention « archivée » et le contenu reçu du point. Pour revenir à l’état commun : ouvrez-la et choisissez
« Restaurer » ; la restauration est acceptée au point et l’analyse redevient la même partout (pour l’archiver vraiment, archivez-la ensuite de
nouveau). Le réalignement automatique de ce cas est demandé à la synchronisation.

Données : l’historique d’une modification garde le nouveau contenu, pas l’ancien (taille bornée) ; ne garder que le résumé (« Analyse SWOT modifiée »), sans le contenu, est une proposition qui attend l’accord du propriétaire. Une analyse garde les textes saisis, qui peuvent contenir des noms et des montants. Rien n’est envoyé à une IA. L’export des données « sans les
noms des autres » remplace les noms des autres comptes, y compris dans le texte d’une analyse.

Limites : l’historique du projet nomme ces événements par leur code (`analysis.created`…), avec un résumé lisible (« Analyse SWOT créée ») ; le
graphique de Pareto montre la part cumulée en barres, sans courbe ; l’Ishikawa se lit en tableau, sans dessin en arêtes de poisson ; la matrice de
décision et le dossier d’opportunité viennent dans des étapes suivantes.
