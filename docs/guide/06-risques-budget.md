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

## Marchés et achats

Le module suit les **marchés et contrats** (numéro, titulaire, montant initial, avenants, plafond, dates, préavis) et les
**achats détaillés** (devis, commandes, factures, fournisseurs). Tout est porté par des **types d’éléments de la méthode**,
désignés par le bloc « modules.procurement » : historique, équipe, vues, exports, corbeille et rappels sont ceux de tous les
éléments. Le registre des marchés est la vue liste du type « Marché ou contrat ».

**Partir de l’exemple.** L’exemple ajoute les types « Marché ou contrat », « Avenant », « Devis », « Commande »,
« Facture » et « Fournisseur », deux cycles de statuts génériques et le bloc ; il ne remplace aucun élément existant et
n’ajoute jamais le budget. Si la méthode a un budget, commandes et factures ont un champ « Ligne budgétaire ». Les options
de « Procédure » sont neutres (« Procédure 1 »…) : renommez-les selon les règles de votre organisation.

**Ce qui est calculé, pour chaque marché** (chaque nombre a son explication, faite de nombres et de noms de champs) :

- montant actuel = montant initial + avenants non annulés (un avenant négatif est une moins-value) ; part des avenants en
  % du montant initial ;
- commandé et facturé = sommes des commandes et des factures non annulées liées au marché ; consommé = le plus grand des
  deux ;
- reste sous le plafond = plafond − consommé ; sans plafond saisi, le **montant actuel** sert de plafond ;
- devis non suivis = devis liés sans commande qui les désigne ;
- date limite de préavis = date de fin − préavis, en **jours du calendrier** (terme du contrat).

Les montants sont additionnés **tels que saisis** : le logiciel ne convertit rien entre HT et TTC ; nommez vos champs en
conséquence. Une pièce liée à un objet supprimé ou d’un type non désigné est comptée dans aucun marché, et l’explication le
dit. Les éléments annulés sont exclus des sommes et des alertes.

**Alertes.** Plafond atteint (seuil d’alerte de la méthode) puis dépassé ; facturé supérieur au commandé ; facture sans
commande liée ; date limite de préavis proche (horizon de la méthode) ou passée, marché encore ouvert ; montant actuel
négatif ; montant supérieur ou égal à un **seuil saisi par la méthode** ; part des avenants au-delà d’un **ratio saisi par la
méthode**. Aucun seuil n’est fourni : sans réglage, aucune alerte de seuil. Une alerte de seuil ou de ratio dit « à vérifier
par une personne » : **le logiciel ne prend aucune décision juridique** et ne connaît aucune règle de marchés publics.

**À l’écran.** L’onglet « Marchés et achats » (groupe de pilotage) apparaît quand la méthode a le bloc. Chaque marché
montre ses montants avec leur explication, ses alertes, ses avenants et pièces, et les boutons « Ajouter : Avenant »,
« Ajouter : Commande »… qui ouvrent la fiche d’élément habituelle avec le marché déjà choisi. La date limite de préavis
est affichée « dans N jours de travail », comptée comme dans le centre « Rappels ». L’encart « Marchés et achats » du
tableau de bord reprend les marchés ouverts, le consommé et les alertes. Projet clos, archivé ou copie reçue : aucun
bouton de création. Sans le droit de lecture, l’onglet et l’encart le disent sans rien demander (aucun refus inscrit au
Journal).

**Registre, impression et export.** L’exemple ajoute la vue liste « Registre des marchés » : on l’imprime et on l’exporte
comme toute vue. Il n’existe pas d’export PDF ou Excel propre aux marchés.

**Échéances dans les rappels.** La date de fin du marché d’exemple est son « échéance » : un marché ouvert dont la fin
approche entre dans « Échéances proches » du centre « Rappels », puis « En retard ». **Passez un marché terminé à l’état
« Soldé »** : sinon il reste « en retard » au tableau de bord. La date limite de préavis n’est pas encore une ligne des
rappels ; elle est visible dans l’onglet, l’encart (alerte) et le registre.

**Au Studio.** Dans l’onglet « Types d’éléments » du brouillon, la rubrique « Marchés et achats » propose « Partir de
l’exemple recommandé », puis le choix des champs du marché, le seuil d’alerte du plafond, l’horizon du préavis, la part
des avenants signalée, la devise et vos seuils. Les avenants, pièces et fournisseurs se règlent dans « Autres blocs
conservés tels quels ».

**Raccord au budget (à venir).** Les commandes et factures liées à une ligne budgétaire seront montrées **à côté** des
montants saisis de la ligne, avec une alerte d’écart ; la saisie n’est jamais remplacée.

**Droits.** Lire les marchés et achats relève du groupe « Budget et charge » (« Lire les marchés et achats »). En équipe,
un compte ne voit que les marchés, avenants, pièces et fournisseurs qu’il a le droit de lire : un fournisseur ou un devis
illisible n’apparaît nulle part dans la réponse, et les alertes d’un objet illisible sont retirées.

**Limites.**

- Comme pour le budget, les **montants d’un marché lisible** (commandé, facturé, avenants…) restent ceux du projet entier,
  même pour un compte qui ne lit pas toutes les pièces (en attente d’une décision sur les agrégats).
- Les montants des marchés et des pièces ne sont **pas encore classés comme « montants »** pour l’envoi à une IA : seuls
  ceux désignés par le budget le sont (demande en cours). Décochez l’envoi de ces types d’éléments si besoin.
- L’assistant d’administration ne connaît pas le bloc « modules.procurement » ; au Studio, il figure parmi les « autres
  blocs conservés tels quels ».
- Export anonymisé : le **contact** d’un fournisseur (champ « personne ») est pseudonymisé, mais **le nom du fournisseur**
  (titre de l’élément, par exemple un entrepreneur individuel) et un courriel ou un téléphone saisis dans un champ texte
  restent en clair.
